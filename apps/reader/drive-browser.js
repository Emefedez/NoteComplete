import { DriveClient, DRIVE_SCOPE, FOLDER_MIME, folderReference, supportedDriveFile, DRIVE_WRITE_SCOPE } from './drive-client.js';
import { loadGoogleIdentity, requestDriveAccess } from './drive-auth.js';
import { driveThumbnails } from './drive-thumbs.js';
import { addExportMenu, exportable } from './download-queue.js';
import { attachOpenWithMenu } from './open-with-ui.js';
import { hideDuplicates, copyKey, copyGroups, copyCount, chooseCopy } from './duplicate-copies.js';
import { onlyEuroOffice } from './open-with.js';
import { queueButton, markQueueDone, selectionCheck, updateQueueControls as queueControls } from './queue-controls.js';

// The Drive section of the home screen. show()/hide() follow the home screen:
// hiding cancels listings, downloads, previews and a pending sign-in.
export function driveBrowser({ open, client = new DriveClient(), identityLoader = loadGoogleIdentity, authorize = requestDriveAccess, thumbs = null, library = null, onCards = () => {}, queue = null, exportRequest = null }) {
  const $ = id => document.getElementById(id);
  const copies = copyGroups();
  const previews = thumbs || driveThumbnails(client, { library });
  const configKey = 'notecomplete-drive-config-v1', folderKey = 'notecomplete-drive-folder-v1', sessionKey = 'notecomplete-drive-session-v1';
  const stored = key => { try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ } };
  const config = stored(configKey) || {};
  let identity, controller, generation = 0, loading = false, importing = false, visible = false;
  let everywhere = config.everywhere === true, folder = null, trail = [], nextPage = '', search = 'Noteful', filter = '';
  // Views to go back to: entering a folder, searching or filtering pushes the view it leaves.
  // `box` is the search text that produced the current view.
  let history = [], forwardHistory = [], box = '';
  const view = () => ({ trail: [...trail], folder, search, filter, box });
  const push = () => { history.push(view()); if (history.length > 50) history.shift(); forwardHistory = []; };
  $('driveClientId').value = (typeof config.clientId === 'string' ? config.clientId : '') || document.querySelector('meta[name="google-drive-client-id"]')?.content || '';
  // The site's shared key is the default; a personal key typed here overrides it on this device.
  const siteApiKey = document.querySelector('meta[name="google-drive-api-key"]')?.content?.trim() || '';
  const applyApiKey = () => { client.apiKey = $('driveApiKey').value.trim() || siteApiKey; };
  $('driveApiKey').value = typeof config.apiKey === 'string' ? config.apiKey : '';
  if (siteApiKey) $('driveApiKey').placeholder = "Using this site's key. Paste your own to override.";
  applyApiKey();
  $('driveOrigin').textContent = `Register this Authorized JavaScript origin: ${location.origin}`;
  $('driveApiKey').oninput = () => { applyApiKey(); if (client.publicAccess) $('driveLinkSetup').open = true; controls(); };
  $('driveFolderLink').value = typeof config.folderLink === 'string' ? config.folderLink : '';
  function saveConfig() {
    applyApiKey();
    store(configKey, { ...config, clientId: $('driveClientId').value.trim(), apiKey: $('driveApiKey').value.trim(), folderLink: $('driveFolderLink').value.trim(), connected: config.connected, email: config.email || '', everywhere });
  }
  function persistSession(response) {
    const seconds = Number(response?.expires_in);
    if (!response?.access_token || !Number.isFinite(seconds) || seconds <= 60) return;
    store(sessionKey, { access_token: response.access_token, scope: response.scope || DRIVE_SCOPE, expires: Date.now() + seconds * 1000 });
  }
  function clearStoredSession() { store(sessionKey, null); }
  function restoreSession() {
    const saved = stored(sessionKey);
    if (!saved?.access_token || !saved?.expires) return false;
    const remaining = Math.floor((saved.expires - Date.now()) / 1000);
    if (remaining <= 60) { clearStoredSession(); return false; }
    try {
      client.authorize({ access_token: saved.access_token, scope: saved.scope || DRIVE_SCOPE, expires_in: remaining });
      config.connected = true;
      return true;
    } catch { clearStoredSession(); return false; }
  }
  function rememberEmail() {
    if (config.email || typeof client.userEmail !== 'function') return;
    client.userEmail().then(email => {
      if (email && email !== config.email) { config.email = email; saveConfig(); }
    }).catch(() => {});
  }
  let refreshTask = null;
  async function silentRefresh({ force = false, clearToken = '' } = {}) {
    if (refreshTask) return refreshTask;
    refreshTask = (async () => {
      try {
        identity ||= await identityLoader();
        if (!identity?.native || typeof identity.refresh !== 'function') return false;
        const token = await identity.refresh({ force, clearToken });
        if (!token?.access_token) return false;
        client.authorize(token);
        config.connected = true;
        saveConfig();
        persistSession(token);
        controls();
        return true;
      } catch {
        return false;
      } finally {
        refreshTask = null;
      }
    })();
    return refreshTask;
  }
  client.onRefresh = silentRefresh;
  client.onClear = clearStoredSession;
  const message = text => { $('driveStatus').textContent = text; };
  function controls() {
    $('driveConnect').disabled = !identity || loading;
    $('driveConnect').textContent = config.connected ? 'Reconnect Google Drive' : 'Connect Google Drive';
    $('driveSignin').hidden = client.connected;
    // While a public folder is open, the instructions shrink to the connect button.
    $('driveSignin').classList?.toggle('compact', !!folder);
    $('driveScope').hidden = !folder;
    $('driveScope').setAttribute('aria-pressed', String(everywhere));
    $('driveScope').classList?.toggle('active', everywhere);
    $('driveSearch').placeholder = folder ? (everywhere ? 'Search all of Drive (folders and notes)' : 'Filter this folder') : 'Search names; clear to list the top level';
    $('driveBrowse').hidden = !client.ready;
    $('driveDisconnect').hidden = !client.connected && !loading;
    $('driveDisconnect').disabled = importing || (!client.token && !loading);
    $('driveFind').disabled = loading || !(folder ? client.ready : client.connected);
    $('driveUseFolder').disabled = !client.ready || loading;
    // Public access can only browse from a folder link, not search the Drive.
    $('driveRefresh').disabled = !client.ready || loading || (client.publicAccess && !folder);
    const canBack = Boolean(client.ready && (history.length || (folder && !(client.publicAccess && trail.length <= 1))));
    $('driveBack').hidden = !canBack;
    $('driveBack').disabled = loading || !canBack;
    $('driveRefresh').hidden = !client.ready;
    $('driveMore').hidden = !nextPage;
    $('driveMore').disabled = loading || !client.ready;
    $('driveList').setAttribute('aria-busy', String(loading));
    for (const button of $('driveList').querySelectorAll('button')) button.disabled = loading || !client.ready || button.dataset.unavailable === 'true';
    $('drivePath').textContent = folder ? trail.map(item => item.name).join(' / ') : 'Find your Noteful folder';
  }
  function stop() { generation++; identity?.cancel?.(); controller?.abort(); loading = false; controls(); }
  async function run(task) {
    if (loading) return;
    const version = ++generation;
    controller = new AbortController();
    loading = true; controls();
    try { await task(controller.signal, () => version === generation && visible); }
    catch (error) { if (version === generation && error.name !== 'AbortError') message(error.message); }
    finally { if (version === generation) { loading = false; controls(); } }
  }
  let currentFiles = [];
  let selectingQueue = false;
  const selectedFiles = new Set();
  function resetList() {
    nextPage = '';
    copies.clear();
    cards.clear();
    pending.clear();
    currentFiles = [];
    selectedFiles.clear();
    selectingQueue = false;
    updateQueueControls();
    $('driveList').replaceChildren();
  }
  function updateQueueControls() {
    const downloadable = currentFiles.filter(f => f.mimeType !== FOLDER_MIME && supportedDriveFile(f) && f.capabilities?.canDownload !== false);
    queueControls(
      { mode: $('driveQueueMode'), download: $('driveQueueDownload'), cancel: $('driveQueueCancel'), all: $('driveQueueAll'), list: $('driveList') },
      { available: !!queue, count: downloadable.length, selecting: selectingQueue, selected: selectedFiles.size },
    );
  }

  const qMode = $('driveQueueMode');
  if (qMode) {
    qMode.onclick = () => {
      selectingQueue = true;
      selectedFiles.clear();
      updateQueueControls();
      for (const card of $('driveList').querySelectorAll('button')) {
        card.classList?.remove?.('is-selected');
      }
    };
  }
  const qDl = $('driveQueueDownload');
  if (qDl) {
    qDl.onclick = () => {
      const downloadable = currentFiles.filter(f => f.mimeType !== FOLDER_MIME && supportedDriveFile(f) && f.capabilities?.canDownload !== false);
      const toEnqueue = downloadable.filter(f => selectedFiles.has(f.id));
      if (toEnqueue.length) {
        queue?.enqueue(toEnqueue.map(f => ({
          source: 'drive',
          id: `drive:${f.id}`,
          name: f.name,
          size: Number(f.size) || 0,
          doc: f,
          client
        })));
      }
      selectingQueue = false;
      selectedFiles.clear();
      updateQueueControls();
      for (const card of $('driveList').querySelectorAll('button')) {
        card.classList?.remove?.('is-selected');
      }
    };
  }
  const qCancel = $('driveQueueCancel');
  if (qCancel) {
    qCancel.onclick = () => {
      selectingQueue = false;
      selectedFiles.clear();
      updateQueueControls();
      for (const card of $('driveList').querySelectorAll('button')) {
        card.classList?.remove?.('is-selected');
      }
    };
  }
  const qAll = $('driveQueueAll');
  if (qAll) {
    qAll.onclick = () => {
      const downloadable = currentFiles.filter(f => f.mimeType !== FOLDER_MIME && supportedDriveFile(f) && f.capabilities?.canDownload !== false);
      queue?.enqueue(downloadable.map(f => ({
        source: 'drive',
        id: `drive:${f.id}`,
        name: f.name,
        size: Number(f.size) || 0,
        doc: f,
        client
      })));
    };
  }

  const megabytes = size => `${(Number(size) / 1048576).toFixed(1)} MB`;
  // Cards whose note has a current copy in the library say so.
  const cards = new Map();
  function badge(entry, file) {
    library?.cached(file).then(hit => {
      if (!hit || entry.querySelector?.('.note-badge')) return;
      const label = document.createElement('span');
      label.className = 'note-badge';
      label.textContent = 'On this device';
      entry.append(label);
    }, () => {});
  }
  // Covers and facts still to load. One that was cancelled (leaving Home) or failed
  // stays here and is asked for again the next time Home is shown.
  const pending = new Map();
  // Quick list: covers and facts are not read until cards are shown again.
  let quick = false;
  function load(preview) {
    const job = pending.get(preview);
    if (!job || job.busy) return;
    job.busy = 2;
    const settle = () => { if (--job.busy) return; if (job.cover && job.facts) pending.delete(preview); };
    if (job.cover) settle();
    else previews.get(job.file).then(url => {
      job.cover = url !== null;
      if (url) { preview.src = url; preview.classList?.remove('missing'); } else preview.classList?.add('missing');
      settle();
    });
    if (job.facts) settle();
    else (previews.facts?.(job.file) || Promise.resolve(null)).then(facts => {
      job.facts = !!facts || !/\.noteful$/i.test(job.file.name || '');
      if (facts) { job.button.note.facts = facts; onCards(); }
      settle();
    });
  }
  // Same-named items share one card when "One of each" is on (duplicate-copies.js).
  const copyWhere = '';
  globalThis.addEventListener?.('notecomplete:duplicates', () => {
    if (!currentFiles.length) return;
    const files = [...currentFiles], more = nextPage;
    resetList(); nextPage = more;
    addFiles(files); controls();
  });
  function addFiles(files) {
    currentFiles.push(...files);
    const fragment = document.createDocumentFragment();
    const oneOfEach = hideDuplicates();
    for (const file of files) {
      const isFolder = file.mimeType === FOLDER_MIME;
      const group = oneOfEach ? copies.add(copyKey(file.name, isFolder), file) : { copies: [file] };
      if (!group) continue;
      const item = document.createElement('li'), button = document.createElement('button');
      button.type = 'button';
      button.className = isFolder ? 'folder-chip' : 'note-card';
      const name = document.createElement('strong'), detail = document.createElement('span');
      name.textContent = file.name.replace(/\.noteful$/i, '');
      name.title = file.name;
      const supported = isFolder || supportedDriveFile(file);
      const allowed = supported && (isFolder || file.capabilities?.canDownload !== false);
      button.dataset.unavailable = String(!allowed);
      const loc = folder?.name ? `Drive / ${folder.name}` : 'Google Drive';
      detail.textContent = isFolder ? `${loc} · Folder` : !supported ? (onlyEuroOffice(file.name) ? 'Needs the Office suite module' : 'Unsupported format') : !allowed ? 'Download restricted' : [loc, file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : '', file.size ? megabytes(file.size) : ''].filter(Boolean).join(' · ');
      const entry = document.createElement('div');
      entry.className = 'note-meta';
      entry.append(name, detail);
      if (isFolder || !allowed) button.append(entry);
      else {
        const preview = document.createElement('img');
        preview.className = 'note-cover';
        preview.alt = '';
        preview.loading = 'lazy';
        button.append(preview, entry);
        // What the home filters look at; facts arrive after the cover.
        button.note = { name: file.name, modified: Date.parse(file.modifiedTime) || 0, size: Number(file.size) || 0, facts: null };
        pending.set(preview, { file, button, cover: false, facts: false, busy: 0 });
        if (!quick) load(preview);
        cards.set(entry, file);
        badge(entry, file);
      }
      if (!isFolder && allowed) {
        const check = selectionCheck();
        button.append(check);
        if (selectedFiles.has(file.id)) button.classList?.add?.('is-selected');
      }
      button.onclick = () => {
        if (!isFolder && selectingQueue) {
          if (selectedFiles.has(file.id)) {
            selectedFiles.delete(file.id);
            button.classList?.remove?.('is-selected');
          } else {
            selectedFiles.add(file.id);
            button.classList?.add?.('is-selected');
          }
          updateQueueControls();
          return;
        }
        return chooseCopy(group, button, (picked) => (isFolder ? enter(picked) : choose(picked)), { name: file.name, where: copyWhere });
      };
      if (oneOfEach) copyCount(group, entry);
      item.append(button);
      if (!isFolder && allowed) attachOpenWithMenu(button, file.name, () => choose(file));
      if (!isFolder && allowed && exportRequest && exportable(file.name)) addExportMenu(item, { label: file.name, pick: (kind) => { Object.assign(exportRequest, { kind, key: `drive:${file.id}` }); choose(file); } });

      if (!isFolder && allowed && queue) {
        const fileId = `drive:${file.id}`;
        const qBtn = queueButton({
          queue,
          id: fileId,
          item: () => ({ source: 'drive', id: fileId, name: file.name, size: Number(file.size) || 0, doc: file, client }),
          kept: library?.cached(file),
        });
        item.append(qBtn);
      }

      fragment.append(item);
    }
    $('driveList').append(fragment);

    updateQueueControls();

    onCards();
  }
  async function fetchList(signal, valid, append = false) {
    const page = folder
      ? await client.children(folder, append ? nextPage : '', signal, filter)
      : search
        ? await client.search(search, append ? nextPage : '', signal)
        : await client.roots(append ? nextPage : '', signal);
    if (!valid()) return;
    if (!append) resetList();
    addFiles(page.files || []);
    nextPage = page.nextPageToken || '';
    const count = $('driveList').children.length;
    const context = folder ? filter ? 'matching items' : 'items' : 'folders and notes';
    message(page.incompleteSearch ? 'Some results are missing. Paste an exact folder link to open it.'
      : count ? `${count} ${context}. ${nextPage ? 'More results available.' : ''}`
      : nextPage ? 'No items on this page. Load more results.'
      : folder ? filter ? `Nothing matches “${filter}” in this folder.` : 'This folder is empty.'
      : search ? 'No folders or notes match. Try another name, or clear the box to list the top level of Drive.'
      : 'This level of Drive is empty.');
  }
  // The folder trail is remembered so the next visit opens straight into it.
  const remember = () => store(folderKey, trail.map(({ id, name, resourceKey, mimeType }) => ({ id, name, resourceKey, mimeType })));
  function enter(file) {
    if (loading) return;
    push(); trail.push(file); folder = file; filter = ''; box = ''; $('driveSearch').value = ''; resetList(); remember();
    run((signal, valid) => { message('Loading folder…'); return fetchList(signal, valid); });
  }
  async function resume(signal, valid) {
    const saved = stored(folderKey);
    if (Array.isArray(saved) && saved.length) {
      try {
        const last = await client.folder(saved.at(-1), signal);
        if (!valid()) return;
        trail = [...saved.slice(0, -1), last]; folder = last; filter = ''; box = ''; $('driveSearch').value = '';
        return fetchList(signal, valid);
      } catch (error) { if (error.name === 'AbortError') throw error; /* Moved or deleted: search instead. */ }
    }
    folder = null; trail = [];
    return fetchList(signal, valid);
  }
  // The kept copy, or a download kept for next time. onProgress(received, total).
  async function fetchFile(file, signal, onProgress = () => {}) {
    let local = await library?.cached(file).catch(() => null);
    if (local) { await library.touch(library.key(file)); return local; }
    local = await client.download(file, signal, onProgress);
    try { await library?.keep(file, local); }
    catch (error) { message(`Opening without keeping a copy: ${error.message}`); }
    return local;
  }
  function choose(file) {
    run(async (signal, valid) => {
      let local = await library?.cached(file).catch(() => null);
      if (!local) {
        message(`Downloading ${file.name}${file.size ? ` (${megabytes(file.size)})` : ''}…`);
        const bar = $('driveProgress');
        if (bar) { bar.hidden = false; bar.value = 0; }
        let shown = 0;
        try {
          local = await client.download(file, signal, (received, total) => {
            if (Date.now() - shown < 150) return;
            shown = Date.now();
            if (bar && total) bar.value = received / total;
            message(`Downloading ${file.name}: ${total ? `${Math.round((received / total) * 100)} % · ` : ''}${megabytes(received)}${total ? ` of ${megabytes(total)}` : ''}`);
          });
        } finally { if (bar) bar.hidden = true; }
        if (!valid()) return;
        try { await library?.keep({ ...file, folderName: folder?.name || '' }, local); }
        catch (error) { message(`Opening without keeping a copy: ${error.message}`); }
      } else await library.touch(library.key(file));
      if (!valid()) return;
      importing = true; controls();
      try {
        if (await open(local, file)) message('Document opened.');
        else message('Open cancelled. Your current document is unchanged.');
      } finally { importing = false; controls(); }
    });
  }
  async function show() {
    visible = true; controls();
    if (!window.isSecureContext && !window.ReactNativeWebView && !window.notecompleteDrive) { message('Open NoteComplete over HTTPS or localhost to connect Google Drive.'); return; }
    for (const [entry, file] of cards) badge(entry, file);
    if (!quick) for (const preview of [...pending.keys()]) load(preview);
    if (!client.connected) restoreSession();
    if (client.connected) { if (!$('driveList').children.length) run(resume); return; }
    if (client.publicAccess) $('driveLinkSetup').open = true;
    message(client.publicAccess ? 'Paste a folder shared as "Anyone with the link" to browse it without signing in, or connect Google Drive.' : '');
    try {
      identity ||= await identityLoader();
      $('driveClientId').closest('details').hidden = !!identity.native;
      controls();
      if (config.connected && identity?.native && typeof identity.refresh === 'function') {
        const version = generation;
        const ok = await silentRefresh();
        if (ok && visible && version === generation && !$('driveList').children.length) run(resume);
      }
    }
    catch (error) { message(error.message); }
  }
  function hide() { visible = false; stop(); previews.cancel(); }
  $('driveConnect').onclick = () => {
    const authOpts = config.connected ? { scope: DRIVE_SCOPE, prompt: config.email ? '' : 'select_account', hint: config.email || '' } : { scope: DRIVE_SCOPE, prompt: 'select_account' };
    saveConfig(); stop(); client.clear(); clearStoredSession(); resetList(); trail = []; folder = null;
    try {
      const version = generation;
      loading = true; controls(); message('Complete sign-in in the Google window…');
      authorize(identity, $('driveClientId').value.trim(), response => {
        if (version !== generation || !visible) return;
        loading = false;
        try {
          client.authorize(response);
          persistSession(response);
          config.connected = true; saveConfig(); rememberEmail();
          search = $('driveSearch').value.trim() || 'Noteful'; filter = '';
          run(resume);
        }
        catch (error) { message(error.message); controls(); }
      }, error => {
        if (version !== generation) return;
        loading = false;
        if (authOpts.prompt === '') { config.email = ''; saveConfig(); }
        message(error.message); controls();
      }, authOpts);
    } catch (error) {
      loading = false; message(error.message); controls();
      // Missing configuration: reveal the setup fields the message points to.
      if (!$('driveClientId').value.trim()) { $('driveClientId').closest('details').open = true; $('driveClientId').focus?.(); }
    }
  };
  $('driveDisconnect').onclick = () => {
    stop(); identity?.disconnect?.(); client.clear(); clearStoredSession(); previews.cancel(); resetList(); trail = []; folder = null; filter = ''; history = []; forwardHistory = []; box = '';
    config.connected = false; config.email = ''; saveConfig();
    message('Disconnected on this device. No files were changed in Drive. Notes kept on this device stay available under Recent.'); controls();
  };
  $('driveSearch').onkeydown = event => {
    if (event.key === 'Enter') { event.preventDefault(); if (!$('driveFind').disabled) $('driveFind').click(); }
  };
  $('driveScope').onclick = () => {
    everywhere = !everywhere; $('driveScope').setAttribute('aria-pressed', String(everywhere));
    $('driveScope').classList.toggle('active', everywhere); saveConfig(); controls();
  };
  $('driveFind').onclick = () => {
    const value = $('driveSearch').value.trim();
    // "All Drive" from inside a folder: search names everywhere, folders and notes alike.
    if (folder && everywhere && value) {
      push(); box = value; search = value; filter = ''; trail = []; folder = null; resetList();
      return run((signal, valid) => fetchList(signal, valid));
    }
    // Inside a folder the same box filters its children; at the top it searches names, or lists the top level when cleared.
    if (value === (folder ? filter : search)) return run((signal, valid) => fetchList(signal, valid));
    push(); box = value;
    if (folder) { filter = value; run((signal, valid) => fetchList(signal, valid)); return; }
    search = value; filter = ''; trail = []; folder = null; resetList();
    run((signal, valid) => fetchList(signal, valid));
  };
  $('driveUseFolder').onclick = () => run(async (signal, valid) => {
    saveConfig(); const selected = await client.folder(folderReference($('driveFolderLink').value), signal);
    if (!valid()) return;
    if (folder || client.connected) push(); folder = selected; trail = [selected]; filter = ''; box = ''; $('driveSearch').value = ''; resetList(); remember(); await fetchList(signal, valid);
  });
  const canGoBack = () => !loading && Boolean(history.length || (folder && !(client.publicAccess && trail.length <= 1)));
  const canGoForward = () => !loading && forwardHistory.length > 0;
  function back() {
    if (!canGoBack()) return false;
    forwardHistory.push(view());
    const previous = history.pop();
    if (previous) ({ trail, folder, search, filter, box } = { ...previous, trail: [...previous.trail] });
    else { trail.pop(); folder = trail.at(-1) || null; filter = ''; box = ''; }
    $('driveSearch').value = box;
    resetList(); remember(); run((signal, valid) => fetchList(signal, valid));
    return true;
  }
  function forward() {
    if (!canGoForward()) return false;
    history.push(view());
    const next = forwardHistory.pop();
    ({ trail, folder, search, filter, box } = { ...next, trail: [...next.trail] });
    $('driveSearch').value = box;
    resetList(); remember(); run((signal, valid) => fetchList(signal, valid));
    return true;
  }
  // Back returns to the previous view (before a search, filter or folder); without one it goes up a folder.
  $('driveBack').onclick = back;
  $('driveRefresh').onclick = () => run((signal, valid) => fetchList(signal, valid));
  $('driveMore').onclick = () => run((signal, valid) => fetchList(signal, valid, true));
  controls();
  // Upload an exported note over its Drive file, asking for write access first.
  async function writeAccess() {
    if (client.canWrite) return;
    identity ||= await identityLoader();
    if (window.ReactNativeWebView) throw Error('Changing Drive files is available in the desktop and web apps.');
    await new Promise((resolve, reject) => {
      try {
        authorize(identity, $('driveClientId').value.trim(), response => {
          try { client.authorizeWrite(response); resolve(); } catch (error) { reject(error); }
        }, reject, DRIVE_WRITE_SCOPE);
      } catch (error) { reject(error); }
    });
  }
  async function trash(entry) {
    await writeAccess();
    await client.trash({ id: entry.driveId, resourceKey: entry.resourceKey });
    resetList();
  }
  async function update(entry, blob, report = () => {}) {
    if (!client.canWrite) {
      identity ||= await identityLoader();
      if (window.ReactNativeWebView) throw Error('Updating Drive files is available in the desktop and web apps.');
      await new Promise((resolve, reject) => {
        try {
          authorize(identity, $('driveClientId').value.trim(), response => {
            try { client.authorizeWrite(response); resolve(); } catch (error) { reject(error); }
          }, reject, DRIVE_WRITE_SCOPE);
        } catch (error) { reject(error); }
      });
    }
    report('Uploading to Drive…');
    return client.upload({ id: entry.driveId, resourceKey: entry.resourceKey }, blob);
  }
  function setQuick(on) {
    quick = on;
    if (on) previews.cancel();
    else if (visible) for (const preview of [...pending.keys()]) load(preview);
  }
  // For Recent: the newest Drive files with an entry's name in its folder, and fetching one.
  async function newest(entry) {
    const parent = entry.parent || (client.connected ? await client.parentOf(entry.driveId).catch(() => null) : null) || (client.publicAccess ? folder?.id : null);
    if (!parent && !client.connected) return [];
    if (parent && !entry.parent) { entry.parent = parent; await library?.store.set('entries', entry.key, entry).catch(() => { /* Optional. */ }); }
    return (await client.sameName(entry.name, parent)).filter(f => supportedDriveFile(f));
  }
  function onQueueItemDone(item) {
    if (item.source !== 'drive') return;
    for (const [entry, file] of cards) {
      if (file.id === item.doc?.id || `drive:${file.id}` === item.id) {
        badge(entry, file);
        markQueueDone(entry.closest('li')?.querySelector('.card-queue-btn'));
      }
    }
  }
  // Desktop: the app keeps one Drive session for every tab, so a new tab starts signed in and
  // signing in or out in one tab applies to all (the tokens live in the main process only).
  function adopt(session) {
    try {
      if (session?.read?.access_token) {
        if (client.token !== session.read.access_token) {
          client.authorize(session.read);
          config.connected = true; saveConfig();
          controls();
          if (visible && !$('driveList').children.length) run(resume);
        }
      } else if (client.token) {
        client.clear(); config.connected = false; saveConfig(); controls();
      }
      if (session?.write?.access_token && client.writeToken !== session.write.access_token) client.authorizeWrite(session.write);
    } catch { /* A stale or malformed session just means signing in again. */ }
  }
  // Restore an active web/PWA token on launch, or silently refresh the native mobile/desktop session.
  restoreSession();
  const shared = window.notecompleteDrive;
  if (shared?.session) {
    shared.onSession?.(adopt);
    shared.session().then(adopt, () => {});
  } else if (!client.connected && config.connected && window.ReactNativeWebView) {
    silentRefresh().catch(() => {});
  }
  return {
    show, hide, update, trash, setQuick, newest, onQueueItemDone, back, forward, canGoBack, canGoForward,
    fetch: (file, onProgress) => fetchFile(file, undefined, onProgress),
    // Saving to cloud: the folder trail, write permission and create/upload are reused here.
    writeAccess,
    get client() { return client; },
    get currentFolder() { return folder; },
    children: (pageToken, signal) => folder ? client.children(folder, pageToken, signal) : client.roots(pageToken, signal),
    create: (name, blob, parent = folder, signal) => client.create(name, blob, parent, signal),
    createFolder: (name, parent = folder, signal) => client.createFolder(name, parent, signal),
    get ready() { return client.ready; }, get busy() { return importing; },
  };
}
