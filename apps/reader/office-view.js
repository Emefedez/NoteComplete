import { extensionOf, textViewOpens } from './open-with.js';

const OOXML_BY_TYPE = { word: 'docx', cell: 'xlsx', slide: 'pptx' };
const OOXML_BY_EXT = {
  doc: 'docx', dot: 'docx', odt: 'docx', ott: 'docx', fodt: 'docx', rtf: 'docx', epub: 'docx', fb2: 'docx', pages: 'docx', wps: 'docx', hwp: 'docx', hwpx: 'docx',
  xls: 'xlsx', xlt: 'xlsx', ods: 'xlsx', ots: 'xlsx', fods: 'xlsx', csv: 'xlsx', tsv: 'xlsx', numbers: 'xlsx', et: 'xlsx',
  ppt: 'pptx', pot: 'pptx', pps: 'pptx', odp: 'pptx', otp: 'pptx', fodp: 'pptx', odg: 'pptx', key: 'pptx', dps: 'pptx',
};

export function ooxmlTargetExt(ext, documentType = '') {
  const clean = String(ext || '').replace(/^\./, '').toLowerCase();
  return OOXML_BY_EXT[clean] || OOXML_BY_TYPE[documentType] || 'docx';
}

export function convertedCopyName(name, targetExt) {
  const base = String(name || 'Document').replace(/\.[^.]+$/, '');
  const ext = String(targetExt || 'docx').replace(/^\./, '').toLowerCase();
  return `${base}.${ext}`;
}

export function savePlanFor({ mode = 'view', name = '', documentType = '', lossyChoice = '' } = {}) {
  if (mode === 'view') return { kind: 'none', name };
  const ext = extensionOf(name);
  const copyName = convertedCopyName(name, ooxmlTargetExt(ext, documentType));
  if (mode === 'edit') return { kind: 'in-place', name };
  if (mode === 'lossy-edit') {
    if (lossyChoice === 'in-place') return { kind: 'in-place', name };
    if (lossyChoice === 'copy') return { kind: 'copy', name: copyName };
    return { kind: 'ask-lossy', inPlaceName: name, copyName };
  }
  return { kind: 'copy', name: copyName };
}

let loadedApiUrl = '';
function loadingPanel(host, file, fromMarkdown) {
  if (!host?.ownerDocument) return null;
  const doc = host.ownerDocument;
  const panel = doc.createElement('div');
  panel.className = 'office-loading';
  const step = doc.createElement('strong');
  step.setAttribute('role', 'status');
  step.textContent = 'Starting Euro-Office…';
  const timer = doc.createElement('span');
  const hint = doc.createElement('p');
  const origin = fromMarkdown ? 'Euro-Office opens your Markdown as ' + file.name + '. Saving creates a Word copy and leaves the Markdown unchanged. ' : '';
  hint.textContent = origin + 'Checking the local server…';
  const meter = doc.createElement('progress');
  meter.setAttribute('aria-label', 'Opening document');
  panel.append(step, timer, meter, hint);
  host.replaceChildren(panel);
  const start = Date.now();
  const interval = setInterval(() => { timer.textContent = Math.floor((Date.now() - start) / 1000) + ' s'; }, 1000);
  return {
    update(text, detail = '') {
      step.textContent = text;
      hint.textContent = origin + detail;
    },
    remove() { clearInterval(interval); panel.remove(); },
  };
}

export async function loadDocsApi(apiUrl, doc = globalThis.document) {
  if (globalThis.DocsAPI?.DocEditor && loadedApiUrl === apiUrl) return globalThis.DocsAPI;
  const old = doc.querySelector('script[data-euro-office-api]');
  if (old) old.remove();
  await new Promise((resolve, reject) => {
    const s = doc.createElement('script');
    s.src = apiUrl;
    s.async = true;
    s.dataset.euroOfficeApi = apiUrl;
    s.onload = () => resolve();
    s.onerror = () => reject(Error('Could not load Euro-Office editor script (api.js).'));
    doc.head.append(s);
  });
  if (!globalThis.DocsAPI?.DocEditor) throw Error('Euro-Office DocsAPI did not initialize.');
  loadedApiUrl = apiUrl;
  return globalThis.DocsAPI;
}

export function officeViewer({
  root,
  host,
  title,
  stateEl,
  saveBtn,
  textBtn,
  getBridge = () => globalThis.notecompleteOffice,
  getTheme = () => (globalThis.document?.documentElement?.dataset?.theme === 'dark' ? 'dark' : 'light'),
  getLang = () => globalThis.navigator?.language || 'en',
  confirmLossy = (name, copyName) => (globalThis.confirm?.(`Editing "${name}" in place may lose some formatting.\n\nOK: save in place\nCancel: save as a new ${copyName} copy beside it`) ? 'in-place' : 'copy'),
  onSaveBytes = async () => ({ savedName: '' }),
  onOpenAsText = () => {},
  canOpenAsText = () => false,
  onEditPrefab = null,
  onDirtyChange = () => {},
  onStatus = () => {},
} = {}) {
  let active = null;

  function setState(text) {
    if (stateEl) stateEl.textContent = text;
  }

  async function open(file, { mode = 'edit' } = {}) {
    const bridge = getBridge();
    if (!bridge?.open) throw Error('Euro-Office needs the desktop app.');
    if (active) await close({ save: true });

    let lossyChoice = '';
    const plan = savePlanFor({ mode, name: file.name });
    if (plan.kind === 'ask-lossy') {
      lossyChoice = await Promise.resolve(confirmLossy(plan.inPlaceName, plan.copyName));
      if (!lossyChoice) return false;
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const state = {
      file,
      sessionId: '',
      mode,
      documentType: '',
      lossyChoice,
      copyTarget: null,
      editor: null,
      dirty: false,
      unsub: null,
    };
    active = state;

    if (title) title.textContent = file.name;
    setState('Starting Euro-Office…');
    if (textBtn) {
      textBtn.hidden = !(textViewOpens(file.name) || canOpenAsText(file));
      textBtn.onclick = async () => {
        const currentFile = active?.file || file;
        await close({ save: true });
        onOpenAsText(currentFile);
      };
    }
    if (saveBtn) {
      saveBtn.hidden = mode === 'view';
      saveBtn.onclick = () => void forcesave();
    }
    if (root) root.hidden = false;
    const loading = state.loading = loadingPanel(host, file, canOpenAsText(file));

    let firstLaunch = false;
    if (typeof bridge.status === 'function') {
      try {
        const st = await bridge.status();
        firstLaunch = Boolean(st?.installed && st.fontsGenerated === false);
        if (st?.running) loading?.update('Opening ' + file.name + '…');
        else if (firstLaunch) loading?.update('Starting Euro-Office…', 'The first launch also prepares fonts and themes. This can take several minutes.');
        else if (st?.runner === 'wsl') loading?.update('Starting Euro-Office in WSL…', 'This can take a minute. The document will open automatically.');
        else loading?.update('Starting Euro-Office…', 'The document will open automatically.');
      } catch {   }
    }
    if (active !== state) return false;
    const slowHint = firstLaunch ? setTimeout(() => {
      if (active === state && stateEl?.textContent === 'Starting Euro-Office…') {
        setState('Starting Euro-Office… (preparing fonts and themes)');
      }
    }, 4000) : null;
    let session;
    try {
      session = await bridge.open({
        bytes,
        name: file.name,
        mode,
        theme: getTheme(),
        lang: getLang(),
      });
    } catch (err) {
      loading?.remove();
      if (active === state) { active = null; if (root) root.hidden = true; }
      throw err;
    } finally {
      if (slowHint) clearTimeout(slowHint);
    }
    if (active !== state) {
      await bridge.close?.(session.sessionId, { save: false });
      return false;
    }
    loading?.update('Loading the editor…', 'The local server is ready.');
    state.sessionId = session.sessionId;
    state.documentType = session.config?.documentType || '';

    const mountId = `eoMount_${Date.now()}`;
    if (host) {
      const div = host.ownerDocument.createElement('div');
      div.id = mountId;
      div.className = 'office-editor-mount';
      host.append(div);
    }

    if (typeof bridge.onSaved === 'function') {
      state.unsub = bridge.onSaved(async (ev) => {
        if (!active || ev?.sessionId !== state.sessionId) return;
        setState('Saving…');
        try {
          const finalPlan = savePlanFor({ mode: state.mode, name: state.file.name, documentType: state.documentType, lossyChoice: state.lossyChoice });
          const res = await onSaveBytes({
            file: state.file,
            bytes: ev.bytes instanceof Uint8Array ? ev.bytes : new Uint8Array(ev.bytes),
            ext: ev.ext,
            plan: finalPlan,
            copyTarget: state.copyTarget,
            status: ev.status,
          });
          if (res?.copyTarget) state.copyTarget = res.copyTarget;
          state.file = new File([ev.bytes], res?.savedName || state.file.name, { type: state.file.type });
          state.dirty = false;
          onDirtyChange(false, state.file.name);
          setState(res?.savedName ? `Saved (${res.savedName})` : 'Saved');
          onStatus(res?.message || `Saved ${res?.savedName || state.file.name}.`);
        } catch (err) {
          setState('Save failed');
          onStatus(`Could not save ${state.file.name}: ${err.message}`, true);
        }
      });
    }

    let DocsAPI;
    try { DocsAPI = await loadDocsApi(session.apiUrl, host?.ownerDocument || globalThis.document); }
    catch (err) {
      if (active === state) await close({ save: false });
      throw err;
    }
    if (active !== state) return false;

    const cfg = {
      ...session.config,
      width: '100%',
      height: '100%',
      events: {
        onAppReady: () => {
          loading?.update('Loading ' + file.name + '…');
          setState('Loading document…');
        },
        onDocumentReady: () => {
          loading?.remove();
          const badge = mode === 'view' ? 'Read-only' : savePlanFor({ mode, name: file.name, documentType: state.documentType, lossyChoice }).kind === 'copy' ? `Saves as ${convertedCopyName(file.name, ooxmlTargetExt(extensionOf(file.name), state.documentType))}` : 'Ready';
          setState(badge.startsWith('Saves as ') ? 'Ready · ' + badge : badge);
        },
        onDocumentStateChange: (e) => {
          state.dirty = Boolean(e?.data);
          onDirtyChange(state.dirty, state.file.name);
          setState(state.dirty ? 'Unsaved changes' : 'Saved');
        },
        onError: (e) => {
          loading?.remove();
          const msg = e?.data?.errorDescription || JSON.stringify(e?.data || 'Editor error');
          setState(`Error: ${msg}`);
          onStatus(`Euro-Office: ${msg}`, true);
        },
      },
    };
    try { state.editor = new DocsAPI.DocEditor(mountId, cfg); }
    catch (err) { await close({ save: false }); throw err; }
    return true;
  }

  async function forcesave() {
    if (!active) return { ok: false };
    const bridge = getBridge();
    if (!bridge?.forcesave) return { ok: false };
    setState('Saving…');
    const res = await bridge.forcesave(active.sessionId);
    if (!res?.ok && res?.error === 4) setState('No changes to save');
    return res;
  }

  globalThis.addEventListener?.('message', (e) => {
    const d = e.data;
    if (!active || !/^http:\/\/127\.0\.0\.1:\d+$/.test(String(e.origin || ''))) return;
    if (d?.type === 'nc-office-key') {
      const doc = host?.ownerDocument || globalThis.document;
      doc?.dispatchEvent(new KeyboardEvent('keydown', { key: String(d.key || ''), code: String(d.code || ''), ctrlKey: Boolean(d.ctrlKey), metaKey: Boolean(d.metaKey), shiftKey: Boolean(d.shiftKey), bubbles: true, cancelable: true }));
      return;
    }
    if (d?.type === 'nc-office-edit-prefab' && typeof onEditPrefab === 'function' && d.spec && typeof d.spec === 'object') {
      const replyTarget = e.source;
      const replyOrigin = e.origin;
      Promise.resolve(onEditPrefab({ spec: d.spec, descr: d.descr || '', title: d.title || '' }))
        .then((res) => {
          if (res?.dataUrl && replyTarget?.postMessage) {
            replyTarget.postMessage({ type: 'nc-office-apply-prefab', dataUrl: res.dataUrl, descr: res.descr || '', title: res.title || '' }, replyOrigin);
          }
        })
        .catch((err) => onStatus(`Could not edit prefab: ${err?.message || err}`, true));
    }
  });

  async function close({ save = true } = {}) {
    if (!active) return;
    const state = active;
    active = null;
    state.loading?.remove();
    try { state.editor?.destroyEditor?.(); } catch {}
    const bridge = getBridge();
    if (bridge?.close && state.sessionId) {
      await bridge.close(state.sessionId, { save: save && state.dirty && state.mode !== 'view' }).catch(() => {});
    }
    state.unsub?.();
    if (host) host.replaceChildren();
    if (root) root.hidden = true;
    onDirtyChange(false, '');
  }

  return {
    open,
    forcesave,
    close,
    show() { if (root) root.hidden = false; },
    hide() { if (root) root.hidden = true; },
    get hasDocument() { return Boolean(active); },
    get visible() { return Boolean(root && !root.hidden && active); },
    get name() { return active?.file?.name || ''; },
    get file() { return active?.file || null; },
    get dirty() { return Boolean(active?.dirty); },
    get sessionId() { return active?.sessionId || ''; },
  };
}
