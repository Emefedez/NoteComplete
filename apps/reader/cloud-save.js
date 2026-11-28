// "Saving to cloud" in the Export menu: pick one of the clouds already connected in the app,
// browse its folders (or make a new one), and save the exported file there. A browser button
// opens the provider's own website in NoteComplete's internal browser for anything the API
// cannot do (for example a provider that only allows uploads through its web interface).
// Only the chosen destination is remembered — never credentials.
const KEY = 'notecomplete-cloud-save-v1';
const $ = (selector, root = document) => root.querySelector(/^[.#\[]/.test(selector) ? selector : `#${selector}`);

export function readCloudSaveSetting(store = globalThis.localStorage) {
  try { return JSON.parse(store?.getItem(KEY) || '{}') || {}; } catch { return {}; }
}
export function writeCloudSaveSetting(value, store = globalThis.localStorage) {
  try { store?.setItem(KEY, JSON.stringify(value)); } catch { /* Storage is optional. */ }
}

export function cloudSaveController({ providers = [], status = () => {}, openBrowser = () => {}, store = globalThis.localStorage, doc = globalThis.document }) {
  let dialog = null, file = null, provider = null, folder = null, folders = [];
  const setting = readCloudSaveSetting(store);

  function build() {
    dialog = doc.createElement('dialog');
    dialog.id = 'cloudSaveDialog';
    dialog.className = 'ocr-dialog cloud-save-dialog';
    dialog.setAttribute('aria-label', 'Saving to cloud');
    dialog.innerHTML = `
      <div class="cloud-save-head"><h2>Saving to cloud</h2><button type="button" class="icon-button" data-act="close" aria-label="Close">×</button></div>
      <p class="muted">Choose a connected cloud, then a folder. The file being exported is uploaded there.</p>
      <div class="cloud-save-providers" role="group" aria-label="Cloud"></div>
      <div class="cloud-save-place"><div class="cloud-save-crumb"></div><div class="cloud-save-folders" role="list"></div></div>
      <div class="cloud-save-row"><input id="cloudNewFolder" type="text" placeholder="New folder name" aria-label="New folder name" /><button type="button" data-act="new">New folder</button></div>
      <div class="cloud-save-row"><label for="cloudFileName">File name</label><input id="cloudFileName" type="text" aria-label="File name" /></div>
      <label class="cloud-save-remember"><input id="cloudRemember" type="checkbox" ${setting.remember ? 'checked' : ''} /> Remember this destination</label>
      <div class="cloud-save-actions"><button type="button" data-act="browser">Use browser</button><button type="button" data-act="cancel">Cancel</button><button type="button" class="primary" data-act="save">Save here</button></div>`;
    doc.body.append(dialog);
    dialog.addEventListener('click', (event) => {
      const act = event.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'close' || act === 'cancel') dialog.close();
      if (act === 'new') newFolder();
      if (act === 'save') save();
      if (act === 'browser') browser();
    });
  }

  function choose(id) {
    provider = providers.find((p) => p.id === id) || null;
    folder = null;
    render();
    if (provider) list();
  }
  function render() {
    const chips = $('.cloud-save-providers', dialog);
    chips.replaceChildren(...providers.map((p) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.dataset.provider = p.id;
      b.setAttribute('aria-pressed', String(provider?.id === p.id));
      b.textContent = p.label;
      b.onclick = () => choose(p.id);
      return b;
    }));
    const crumb = $('.cloud-save-crumb', dialog);
    crumb.textContent = provider ? `${provider.label} · ${folder?.name || provider.rootName || 'root'}` : 'No cloud chosen';
    const listEl = $('.cloud-save-folders', dialog);
    listEl.replaceChildren(...folders.map((f) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.dataset.folder = f.id || f.path || '';
      b.textContent = `📁 ${f.name || 'Folder'}`;
      b.onclick = () => { folder = f; list(); };
      return b;
    }));
    const name = $('#cloudFileName', dialog);
    if (name && !name.value) name.value = file?.name || '';
  }
  async function list() {
    if (!provider) return;
    try {
      folders = (await provider.list(folder)).filter((f) => provider.isFolder ? provider.isFolder(f) : true);
      render();
    } catch (error) { status(error.message, true); }
  }
  async function newFolder() {
    if (!provider) return status('Choose a cloud first.', true);
    const input = $('#cloudNewFolder', dialog), name = input.value.trim();
    if (!name) return status('Type a name for the new folder.', true);
    try {
      const made = await provider.createFolder(name, folder);
      input.value = '';
      folder = made;
      status(`Folder ${name} created.`);
      await list();
    } catch (error) { status(error.message, true); }
  }
  async function save() {
    if (!provider || !file) return status('Choose a cloud and a file to save.', true);
    const name = $('#cloudFileName', dialog).value.trim() || file.name;
    const remember = $('#cloudRemember', dialog).checked;
    try {
      status(`Uploading ${name} to ${provider.label}…`);
      const result = await provider.upload(name, file, folder);
      status(`Saved to ${provider.label}${result?.path ? ` · ${result.path}` : ''}.`);
      writeCloudSaveSetting({ ...readCloudSaveSetting(store), ...(remember ? { provider: provider.id, folder: folder?.id || folder?.path || '' } : {}) }, store);
      dialog.close();
    } catch (error) { status(error.message, true); }
  }
  function browser() {
    const url = provider?.browserUrl || 'https://drive.google.com/drive/u/0/my-drive';
    openBrowser(url);
    dialog.close();
  }
  return {
    async open(nextFile) {
      file = nextFile;
      if (!file) return status('Nothing to save: open a file or note first.', true);
      if (!dialog) build();
      const remembered = readCloudSaveSetting(store);
      provider = providers.find((p) => p.id === remembered.provider) || providers[0] || null;
      folder = null;
      folders = [];
      $('#cloudFileName', dialog).value = file.name || '';
      render();
      dialog.showModal();
      if (provider) await list();
    },
    get visible() { return Boolean(dialog?.open); },
  };
}
