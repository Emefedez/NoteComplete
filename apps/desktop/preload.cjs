const { contextBridge, ipcRenderer, webFrame } = require('electron');
function officePaintHook(activeMs = 1000) {
  try {
    if (window.__ncOfficePaint) return;
    window.__ncOfficePaint = true;
    let lastInput = -Infinity;
    const now = () => (typeof performance === 'object' ? performance.now() : Date.now());
    const mark = (e) => { if (e?.type !== 'pointermove' || e.buttons) lastInput = now(); };
    for (const type of ['wheel', 'keydown', 'pointerdown', 'pointermove', 'touchmove']) {
      window.addEventListener?.(type, mark, { capture: true, passive: true });
    }
    const patch = (loop) => {
      if (typeof loop !== 'function' || !loop.prototype || loop.__ncPatched) return;
      loop.__ncPatched = true;
      Object.defineProperty(loop.prototype, 'isUseInterval', {
        configurable: true,
        get() { return this.__ncInterval !== false && now() - lastInput > activeMs; },
        set(value) { this.__ncInterval = Boolean(value); },
      });
    };
    const hook = (common) => {
      if (!common || (typeof common !== 'object' && typeof common !== 'function')) return;
      if (common.PaintMessageLoop) { patch(common.PaintMessageLoop); return; }
      let loop;
      Object.defineProperty(common, 'PaintMessageLoop', { configurable: true, enumerable: true, get() { return loop; }, set(value) { loop = value; patch(value); } });
    };
    let common = window.AscCommon;
    if (common) hook(common);
    else Object.defineProperty(window, 'AscCommon', { configurable: true, enumerable: true, get() { return common; }, set(value) { common = value; hook(value); } });
  } catch {   }
}
const OFFICE_APP_KEYS = /^(KeyS|KeyO|KeyN|Digit[1-9])$/;
function officeKeyTarget(e) {
  if (!e || e.type !== 'keydown' || !(e.ctrlKey || e.metaKey) || e.altKey || !OFFICE_APP_KEYS.test(e.code || '')) return null;
  if (/^Digit/.test(e.code) && e.shiftKey) return null;
  return { type: 'nc-office-key', key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey };
}
function officeKeyHook(win = globalThis) {
  win.addEventListener?.('keydown', (e) => {
    const data = officeKeyTarget(e);
    if (!data) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    try { win.top.postMessage(data, '*'); } catch {   }
  }, true);
}
function parseOfficePrefabMeta(descr = '', title = '') {
  for (const candidate of [descr, title]) {
    const raw = String(candidate || '').trim();
    if (!raw) continue;
    const idx = raw.indexOf('notecomplete-prefab:');
    if (idx >= 0) {
      const jsonText = raw.slice(idx + 'notecomplete-prefab:'.length).trim();
      try {
        const spec = JSON.parse(jsonText);
        if (spec && typeof spec === 'object' && !Array.isArray(spec)) {
          return { spec, descr: raw, title: String(title || spec.title || spec.type || 'Prefab') };
        }
      } catch {   }
    }
  }
  return null;
}
function officePrefabHook() {
  try {
    if (window.__ncOfficePrefab) return;
    window.__ncOfficePrefab = true;
    const parseMeta = (descr, title) => {
      for (const candidate of [descr, title]) {
        const raw = String(candidate || '').trim();
        if (!raw) continue;
        const idx = raw.indexOf('notecomplete-prefab:');
        if (idx >= 0) {
          try {
            const spec = JSON.parse(raw.slice(idx + 'notecomplete-prefab:'.length).trim());
            if (spec && typeof spec === 'object' && !Array.isArray(spec)) {
              return { spec, descr: raw, title: String(title || spec.title || spec.type || 'Prefab') };
            }
          } catch {}
        }
      }
      return null;
    };
    const activeController = () => {
      for (const ns of [window.DE, window.PE, window.SSE]) {
        try {
          const ctrl = ns?.getController?.('Main');
          if (ctrl?.api) return ctrl;
        } catch {}
      }
      return null;
    };
    const readSelectedPrefab = () => {
      const ctrl = activeController();
      const candidates = [];
      try {
        const rm = ctrl?.rightMenu || window.DE?.getController?.('RightMenu') || window.PE?.getController?.('RightMenu');
        if (rm?.imageSettings?._originalProps) candidates.push(rm.imageSettings._originalProps);
        if (rm?.shapeSettings?._originalProps) candidates.push(rm.shapeSettings._originalProps);
      } catch {}
      try {
        const sel = ctrl?.api?.getSelectedElements?.();
        if (Array.isArray(sel)) candidates.push(...sel);
        else if (sel) candidates.push(sel);
      } catch {}
      for (const obj of candidates) {
        if (!obj || typeof obj !== 'object') continue;
        const descr = obj.get_Description?.() ?? obj.asc_getDescription?.() ?? obj.description ?? '';
        const title = obj.get_Title?.() ?? obj.asc_getTitle?.() ?? obj.get_Name?.() ?? obj.title ?? obj.name ?? '';
        const hit = parseMeta(descr, title);
        if (hit) return hit;
      }
      return null;
    };
    const isImageContextMenu = (ul) => {
      const text = (ul.textContent || '').toLowerCase();
      return /replace image|image advanced|save as picture|reemplazar imagen|guardar como imagen|actual size|tama[ñn]o real/.test(text);
    };
    const injectIntoMenu = (ul) => {
      if (!ul || ul.querySelector('.nc-edit-prefab-item')) return;
      const meta = readSelectedPrefab();
      if (!meta && !isImageContextMenu(ul)) return;
      if (!meta) return;
      const li = document.createElement('li');
      li.className = 'nc-edit-prefab-item';
      const a = document.createElement('a');
      a.href = '#';
      a.tabIndex = -1;
      a.textContent = 'Edit prefab…';
      a.style.fontWeight = '600';
      a.addEventListener('mousedown', (ev) => ev.stopPropagation());
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        try { window.Common?.UI?.Menu?.Manager?.hideAll?.(); } catch {}
        try { window.top.postMessage({ type: 'nc-office-edit-prefab', spec: meta.spec, descr: meta.descr, title: meta.title }, '*'); } catch {}
      });
      li.appendChild(a);
      const sep = document.createElement('li');
      sep.className = 'divider nc-edit-prefab-sep';
      ul.insertBefore(sep, ul.firstChild);
      ul.insertBefore(li, ul.firstChild);
    };
    const scanMenus = () => {
      for (const ul of document.querySelectorAll('ul.dropdown-menu')) {
        const style = getComputedStyle(ul);
        if (style.display !== 'none' && style.visibility !== 'hidden') injectIntoMenu(ul);
      }
    };
    // Office edits can mutate hundreds of nodes before a single paint.
    let scanFrame = 0;
    const obs = new MutationObserver(() => {
      if (scanFrame) return;
      scanFrame = requestAnimationFrame(() => {
        scanFrame = 0;
        scanMenus();
      });
    });
    const startObserver = () => {
      if (document.body) obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    };
    if (document.body) startObserver();
    else window.addEventListener('DOMContentLoaded', startObserver, { once: true });
    window.addEventListener('contextmenu', () => setTimeout(scanMenus, 60), true);
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (d?.type !== 'nc-office-apply-prefab' || !d.dataUrl) return;
      const ctrl = activeController();
      const api = ctrl?.api;
      if (!api || !window.Asc?.asc_CImgProperty) return;
      try {
        const props = new window.Asc.asc_CImgProperty();
        props.put_ImageUrl(String(d.dataUrl));
        if (d.descr && typeof props.put_Description === 'function') props.put_Description(String(d.descr));
        if (d.title && typeof props.put_Title === 'function') props.put_Title(String(d.title));
        api.ImgApply(props);
      } catch (err) {
        console.warn('NoteComplete prefab apply in Euro-Office:', err);
      }
    });
  } catch {   }
}
const isOfficeFrame = (origin) => /^http:\/\/127\.0\.0\.1:\d+$/.test(String(origin || ''));
const isMainFrame = typeof process?.isMainFrame === 'boolean' ? process.isMainFrame : globalThis.top === globalThis;
if (!isMainFrame) {
  if (isOfficeFrame(globalThis.location?.origin)) {
    try { officeKeyHook(); } catch {   }
    try {
      if (typeof contextBridge.executeInMainWorld === 'function') {
        contextBridge.executeInMainWorld({ func: officePaintHook });
        contextBridge.executeInMainWorld({ func: officePrefabHook });
      } else {
        webFrame.executeJavaScript(`(${officePaintHook})()`);
        webFrame.executeJavaScript(`(${officePrefabHook})()`);
      }
    } catch {   }
  }
} else exposeReaderBridges();
if (typeof module === 'object' && module) module.exports = { officePaintHook, officePrefabHook, parseOfficePrefabMeta, isOfficeFrame, officeKeyTarget };
function exposeReaderBridges() {
contextBridge.exposeInMainWorld('notecompleteFiles', {
  folder: () => ipcRenderer.invoke('files:folder'),
  choose: () => ipcRenderer.invoke('files:choose'),
  read: name => ipcRenderer.invoke('files:read', name),
  write: (name, bytes) => ipcRenderer.invoke('files:write', name, bytes),
  remove: name => ipcRenderer.invoke('files:remove', name),
  openFile: () => ipcRenderer.invoke('files:open'),
  pickAiFiles: () => ipcRenderer.invoke('files:pick-ai'),
  onLaunchPending: callback => {
    ipcRenderer.once('files:launch-pending', () => callback());
    return ipcRenderer.invoke('files:launch-ready');
  },
  launched: () => ipcRenderer.invoke('files:launched'),
  readRecent: file => ipcRenderer.invoke('files:read-recent', file),
  openExternalPath: file => ipcRenderer.invoke('files:open-external-path', file),
  openImageExternal: (info) => ipcRenderer.invoke('files:open-image-external', info),
  openWithSystem: file => ipcRenderer.invoke('files:open-with-system', file),
  showInFolder: file => ipcRenderer.invoke('files:show-in-folder', file),
  readLocalNote: file => ipcRenderer.invoke('files:read-local-note', file),
  statLocalNote: file => ipcRenderer.invoke('files:stat-local-note', file),
  openFolder: (options) => ipcRenderer.invoke('files:open-folder', options),
  listFolder: (folder, options) => ipcRenderer.invoke('files:list-folder', folder, options),
  pickFiles: () => ipcRenderer.invoke('files:pick'),
  writeOpened: (file, bytes) => ipcRenderer.invoke('files:write-opened', file, bytes),
  saveFile: (defaultName, bytes, filters) => ipcRenderer.invoke('files:save', defaultName, bytes, filters),
  saveEntry: (name, bytes) => ipcRenderer.invoke('files:save-entry', name, bytes),
  readSibling: (file, relative) => ipcRenderer.invoke('files:read-sibling', file, relative),
  saveCopy: (file, options) => ipcRenderer.invoke('files:save-copy', file, options),
  renderHtmlPdf: html => ipcRenderer.invoke('files:render-html-pdf', html),
  printHtml: html => ipcRenderer.invoke('files:print-html', html),
  renameOpened: (file, name) => ipcRenderer.invoke('files:rename-opened', file, name),
  trashOpened: (file) => ipcRenderer.invoke('files:trash-opened', file),
  downloadUrl: (url, onProgress, onCancel) => {
    const streamId = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const listener = (_event, data) => onProgress?.(data.received, data.total);
    ipcRenderer.on(`download:progress:${streamId}`, listener);
    const result = ipcRenderer.invoke('files:download-url', url, streamId).finally(() => {
      ipcRenderer.removeListener(`download:progress:${streamId}`, listener);
    });
    if (typeof onCancel === 'function') onCancel(() => ipcRenderer.send('files:download-cancel', streamId));
    return result;
  },
});
contextBridge.exposeInMainWorld('notecompleteDiagrams', {
  readVpp: bytes => ipcRenderer.invoke('diagrams:vpp', bytes),
  plantuml: (text, file) => ipcRenderer.invoke('diagrams:plantuml', text, file),
});
contextBridge.exposeInMainWorld('notecompleteTypst', {
  status: () => ipcRenderer.invoke('typst:status'),
  compileSvg: request => ipcRenderer.invoke('typst:compile-svg', request || {}),
  compilePdf: request => ipcRenderer.invoke('typst:compile-pdf', request || {}),
});
contextBridge.exposeInMainWorld('notecompleteClipboard', {
  writePng: (bytes, text) => ipcRenderer.invoke('clipboard:write-png', bytes, text),
});
contextBridge.exposeInMainWorld('notecompleteAgents', {
  status: () => ipcRenderer.invoke('agents:status'),
  connect: id => ipcRenderer.invoke('agents:connect', id),
  installSkills: id => ipcRenderer.invoke('agents:install-skills', id),
  settings: () => ipcRenderer.invoke('agents:settings'),
  setSettings: patch => ipcRenderer.invoke('agents:set-settings', patch),
});
contextBridge.exposeInMainWorld('notecompleteMoodle', {
  presets: () => ipcRenderer.invoke('moodle:presets'),
  session: () => ipcRenderer.invoke('moodle:session'),
  signIn: options => ipcRenderer.invoke('moodle:sign-in', options),
  disconnect: () => ipcRenderer.invoke('moodle:disconnect'),
  courses: () => ipcRenderer.invoke('moodle:courses'),
  courseContents: courseId => ipcRenderer.invoke('moodle:course-contents', courseId),
  folderFiles: url => ipcRenderer.invoke('moodle:folder-files', url),
  download: (url, name) => ipcRenderer.invoke('moodle:download', url, name),
  image: url => ipcRenderer.invoke('moodle:image', url),
  deadlines: options => ipcRenderer.invoke('moodle:deadlines', options),
  grades: courseId => ipcRenderer.invoke('moodle:grades', courseId),
  announcements: courseId => ipcRenderer.invoke('moodle:announcements', courseId),
  mcpConfig: () => ipcRenderer.invoke('moodle:mcp-config'),
  openExternal: url => ipcRenderer.invoke('moodle:open-external', url),
});
contextBridge.exposeInMainWorld('notecompleteAppleNotes', {
  detectMac: () => ipcRenderer.invoke('apple-notes:detect-mac'),
  importMac: () => ipcRenderer.invoke('apple-notes:import-mac'),
  pickSqlite: () => ipcRenderer.invoke('apple-notes:pick-sqlite'),
  importLink: url => ipcRenderer.invoke('apple-notes:import-link', url),
});
contextBridge.exposeInMainWorld('notecompleteGoogleDocs', {
  downloadLink: (url, format = 'auto') => ipcRenderer.invoke('google-docs:download-link', { url, format }),
});
contextBridge.exposeInMainWorld('notecompleteWindows', {
  zoom: step => ipcRenderer.invoke('ui:zoom', step),
  open: () => ipcRenderer.invoke('windows:new'),
  list: () => ipcRenderer.invoke('windows:list'),
  focus: id => ipcRenderer.invoke('windows:focus', id),
  onReloadDocument: callback => ipcRenderer.on('app:reload-document', () => callback()),
  onSetupWizard: callback => ipcRenderer.on('app:setup-wizard', () => callback()),
  onEuroOfficeLaunch: callback => ipcRenderer.on('app:euro-office-launch', () => callback()),
});
contextBridge.exposeInMainWorld('notecompleteSend', {
  state: state => ipcRenderer.invoke('send:state', state),
  recent: list => ipcRenderer.invoke('send:recent', list),
  take: () => ipcRenderer.invoke('send:take'),
  targets: () => ipcRenderer.invoke('send:targets'),
  route: (token, target) => ipcRenderer.invoke('send:route', String(token), String(target)),
  done: (token, result) => ipcRenderer.invoke('send:done', String(token), result),
  onFiles: callback => ipcRenderer.on('send:files', (_event, delivery) => callback(delivery)),
});
contextBridge.exposeInMainWorld('notecompleteBrowserSend', {
  status: () => ipcRenderer.invoke('browserSend:status'),
  install: onProgress => {
    const listener = (_event, p) => onProgress?.(p);
    ipcRenderer.on('browserSend:progress', listener);
    return ipcRenderer.invoke('browserSend:install').finally(() => ipcRenderer.removeListener('browserSend:progress', listener));
  },
  uninstall: () => ipcRenderer.invoke('browserSend:uninstall'),
  openFolder: () => ipcRenderer.invoke('browserSend:openFolder'),
});
contextBridge.exposeInMainWorld('notecompleteTabs', {
  list: () => ipcRenderer.invoke('tabs:list'),
  open: (filePath, options) => ipcRenderer.invoke('tabs:new', typeof filePath === 'string' ? filePath : '', { background: options?.background === true }),
  activate: id => ipcRenderer.invoke('tabs:activate', id),
  close: id => ipcRenderer.invoke('tabs:close', id),
  closeSelf: () => ipcRenderer.invoke('tabs:close-self'),
  move: (id, index) => ipcRenderer.invoke('tabs:move', id, index),
  detach: (id, point) => ipcRenderer.invoke('tabs:detach', id, point && typeof point === 'object' ? {
    screenX: Number(point.screenX),
    screenY: Number(point.screenY),
    clientX: Number(point.clientX),
    clientY: Number(point.clientY),
  } : null),
  update: state => ipcRenderer.invoke('tabs:update', { title: String(state?.title ?? ''), dirty: state?.dirty === true }),
  onList: callback => ipcRenderer.on('tabs:list', (_event, list) => callback(list)),
  onCloseRequest: callback => ipcRenderer.on('tabs:close-request', () => callback()),
  busy: busy => ipcRenderer.invoke('tabs:busy', busy === true),
});
contextBridge.exposeInMainWorld('notecompleteTranscribe', {
  backends: () => ipcRenderer.invoke('asr:backends'),
  run: (request, onProgress) => {
    const listener = (_event, value) => onProgress?.(value);
    ipcRenderer.on('asr:progress', listener);
    return ipcRenderer.invoke('asr:run', request).finally(() => ipcRenderer.removeListener('asr:progress', listener));
  },
  cancel: () => ipcRenderer.send('asr:cancel'),
});
contextBridge.exposeInMainWorld('notecompleteAI', {
  providers: () => ipcRenderer.invoke('ai:providers'),
  models: (provider, options) => ipcRenderer.invoke('ai:models', provider, { fresh: options?.fresh === true }),
  run: (request, onDelta, onActivity) => {
    if (typeof onDelta !== 'function') return ipcRenderer.invoke('ai:run', request);
    const stream = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const listener = (_event, id, text) => { if (id === stream) onDelta(text); };
    const activity = (_event, id, text) => { if (id === stream && typeof onActivity === 'function') onActivity(text); };
    ipcRenderer.on('ai:delta', listener);
    ipcRenderer.on('ai:activity', activity);
    return ipcRenderer.invoke('ai:run', { ...request, stream }).finally(() => { ipcRenderer.removeListener('ai:delta', listener); ipcRenderer.removeListener('ai:activity', activity); });
  },
  cancel: tag => ipcRenderer.send('ai:cancel', typeof tag === 'string' ? tag : ''),
  t3Status: () => ipcRenderer.invoke('t3:status'),
  t3Start: () => ipcRenderer.invoke('t3:start'),
  t3Stop: () => ipcRenderer.invoke('t3:stop'),
  t3Install: (opts = {}, onProgress = null) => {
    if (typeof onProgress !== 'function') return ipcRenderer.invoke('t3:install', opts);
    const listener = (_event, p) => onProgress(p);
    ipcRenderer.on('t3:install-progress', listener);
    return ipcRenderer.invoke('t3:install', opts).finally(() => ipcRenderer.removeListener('t3:install-progress', listener));
  },
});
contextBridge.exposeInMainWorld('notecompleteBridge', {
  status: () => ipcRenderer.invoke('bridge:status'),
  environment: (opts = {}) => ipcRenderer.invoke('bridge:environment', opts),
  providers: () => ipcRenderer.invoke('bridge:providers'),
  setWslDistro: (distro) => ipcRenderer.invoke('bridge:set-wsl-distro', distro),
  start: (opts = {}) => ipcRenderer.invoke('bridge:start', opts),
  stop: () => ipcRenderer.invoke('bridge:stop'),
  pairCode: (opts = {}) => ipcRenderer.invoke('bridge:pair-code', opts),
  revoke: (deviceId) => ipcRenderer.invoke('bridge:revoke', deviceId),
  bluetooth: () => ipcRenderer.invoke('bridge:bluetooth'),
});
contextBridge.exposeInMainWorld('notecompleteIosSigner', {
  status: () => ipcRenderer.invoke('ios-signer:status'),
  devices: () => ipcRenderer.invoke('ios-signer:devices'),
  fetchLatestIpa: () => ipcRenderer.invoke('ios-signer:fetch-ipa'),
  refreshDevice: (udid = '', opts = {}) => ipcRenderer.invoke('ios-signer:refresh', String(udid || ''), opts && typeof opts === 'object' ? opts : {}),
  installStoreApp: (kind = 'sidestore', udid = '', opts = {}) => ipcRenderer.invoke('ios-signer:install-store', String(kind || 'sidestore'), String(udid || ''), opts && typeof opts === 'object' ? opts : {}),
  submitTwoFactor: (code = '') => ipcRenderer.invoke('ios-signer:two-factor', String(code || '')),
  loginAppleAccount: (appleId = '', password = '') => ipcRenderer.invoke('ios-signer:login', String(appleId || ''), String(password || '')),
  saveCredentials: (appleId = '', password = '') => ipcRenderer.invoke('ios-signer:save-creds', String(appleId || ''), String(password || '')),
  clearSavedCredentials: () => ipcRenderer.invoke('ios-signer:clear-creds'),
  startWebPortal: () => ipcRenderer.invoke('ios-signer:portal-start'),
  stopWebPortal: () => ipcRenderer.invoke('ios-signer:portal-stop'),
  startAltServer: () => ipcRenderer.invoke('ios-signer:altserver-start'),
  stopAltServer: () => ipcRenderer.invoke('ios-signer:altserver-stop'),
});
contextBridge.exposeInMainWorld('notecompleteLog', {
  get: () => ipcRenderer.invoke('log:get'),
  set: on => ipcRenderer.invoke('log:set', on === true),
  open: () => ipcRenderer.invoke('log:open'),
});
contextBridge.exposeInMainWorld('notecompletePrefabs', {
  list: () => ipcRenderer.invoke('prefabs:list'),
  copyTo: () => ipcRenderer.invoke('prefabs:copy-to'),
  use: () => ipcRenderer.invoke('prefabs:use'),
  reset: () => ipcRenderer.invoke('prefabs:reset'),
  open: () => ipcRenderer.invoke('prefabs:open'),
});
contextBridge.exposeInMainWorld('notecompleteRestore', {
  take: () => ipcRenderer.invoke('session:take'),
  last: () => ipcRenderer.invoke('session:last'),
  restoreLast: () => ipcRenderer.invoke('session:restore-last'),
  dismissLast: () => ipcRenderer.invoke('session:dismiss-last'),
  onLastChanged: callback => { const l = (_event, count) => callback(count); ipcRenderer.on('session:last-changed', l); return () => ipcRenderer.removeListener('session:last-changed', l); },
});
contextBridge.exposeInMainWorld('notecompleteUpdates', {
  check: (manual = false) => ipcRenderer.invoke('update:check', manual === true),
  install: onProgress => {
    const listener = (_event, value) => onProgress?.(value);
    ipcRenderer.on('update:progress', listener);
    return ipcRenderer.invoke('update:install').finally(() => ipcRenderer.removeListener('update:progress', listener));
  },
  reveal: version => ipcRenderer.invoke('update:reveal', version),
  skip: version => ipcRenderer.invoke('update:skip', version),
  settings: () => ipcRenderer.invoke('update:settings'),
  setCheckOnOpen: on => ipcRenderer.invoke('update:check-on-open', on === true),
  openPage: url => ipcRenderer.invoke('update:page', url),
  restart: () => ipcRenderer.invoke('update:restart'),
  stable: () => ipcRenderer.invoke('update:stable'),
  branch: {
    info: () => ipcRenderer.invoke('branch:info'),
    list: () => ipcRenderer.invoke('branch:list'),
    status: name => ipcRenderer.invoke('branch:status', String(name ?? '')),
    missing: () => ipcRenderer.invoke('branch:missing'),
    build: name => ipcRenderer.invoke('branch:build', String(name ?? '')),
    cancel: () => ipcRenderer.invoke('branch:cancel'),
    openLog: () => ipcRenderer.invoke('branch:log'),
    onLine: callback => { const l = (_e, lines) => callback(lines); ipcRenderer.on('branch:line', l); return () => ipcRenderer.removeListener('branch:line', l); },
    onStep: callback => { const l = (_e, step) => callback(step); ipcRenderer.on('branch:step', l); return () => ipcRenderer.removeListener('branch:step', l); },
  },
});
contextBridge.exposeInMainWorld('notecompleteDrive', {
  signIn: (options = {}) => ipcRenderer.invoke('drive:sign-in', { write: options.write === true, silent: options.silent === true }),
  refresh: (options = {}) => ipcRenderer.invoke('drive:refresh', { write: options.write === true, force: options.force === true }),
  cancel: () => ipcRenderer.send('drive:cancel'),
  session: () => ipcRenderer.invoke('drive:session'),
  onSession: callback => { ipcRenderer.on('drive:session', (_event, session) => callback(session)); },
  disconnect: () => ipcRenderer.send('drive:forget'),
});
contextBridge.exposeInMainWorld('notecompleteDropbox', {
  signIn: (options = {}) => ipcRenderer.invoke('dropbox:sign-in', { appKey: typeof options.appKey === 'string' ? options.appKey : '' }),
  refresh: (options = {}) => ipcRenderer.invoke('dropbox:refresh', { force: options.force === true }),
  cancel: () => ipcRenderer.send('dropbox:cancel'),
  session: () => ipcRenderer.invoke('dropbox:session'),
  onSession: callback => { ipcRenderer.on('dropbox:session', (_event, session) => callback(session)); },
  disconnect: () => ipcRenderer.send('dropbox:forget'),
});
contextBridge.exposeInMainWorld('notecompleteCollab', {
  start: (options = {}) => ipcRenderer.invoke('collab:start', { notes: ['edit', 'view'].includes(options.notes) ? options.notes : null }),
  stop: () => ipcRenderer.invoke('collab:stop'),
  info: () => ipcRenderer.invoke('collab:info'),
  shareFile: (options = {}) => ipcRenderer.invoke('collab:share-file', { name: String(options.name || 'note.nfedit'), mime: String(options.mime || 'application/octet-stream'), bytes: options.bytes }),
  shareLinks: id => ipcRenderer.invoke('collab:share-links', String(id || '')),
  unshareFile: id => ipcRenderer.invoke('collab:unshare-file', String(id || '')),
  useAddress: address => ipcRenderer.invoke('collab:address', String(address)),
  online: on => ipcRenderer.invoke('collab:online', on === true),
  onOnlineProgress: callback => ipcRenderer.on('collab:online-progress', (_event, p) => callback(Number(p) || 0)),
  onOnlineEnded: callback => ipcRenderer.on('collab:online-ended', () => callback()),
  minimize: () => ipcRenderer.invoke('collab:minimize'),
  onEnded: callback => ipcRenderer.on('collab:ended', (_event, detail) => callback(detail)),
});
contextBridge.exposeInMainWorld('notecompleteCode', {
  run: (language, source) => ipcRenderer.invoke('code:run', language, source),
});
contextBridge.exposeInMainWorld('notecompleteRBridge', {
  status: () => ipcRenderer.invoke('rbridge:status'),
  evalFigure: request => ipcRenderer.invoke('rbridge:eval-figure', request || {}),
  evalCode: request => ipcRenderer.invoke('rbridge:eval-code', request || {}),
  openInStudio: request => ipcRenderer.invoke('rbridge:open-studio', request || {}),
  installStudio: onProgress => {
    const listener = (_event, p) => { if (typeof onProgress === 'function') onProgress(p); };
    ipcRenderer.on('rbridge:install-progress', listener);
    return ipcRenderer.invoke('rbridge:install-studio').finally(() => ipcRenderer.removeListener('rbridge:install-progress', listener));
  },
  pickFolder: defaultPath => ipcRenderer.invoke('rbridge:pick-folder', typeof defaultPath === 'string' ? defaultPath : ''),
  createItem: request => ipcRenderer.invoke('rbridge:create-item', request || {}),
});
contextBridge.exposeInMainWorld('notecompleteOffice', {
  status: () => ipcRenderer.invoke('office:status'),
  setupPrereqs: onProgress => {
    const listener = (_e, p) => { if (typeof onProgress === 'function') onProgress(p); };
    ipcRenderer.on('office:progress', listener);
    return ipcRenderer.invoke('office:setup-prereqs').finally(() => ipcRenderer.removeListener('office:progress', listener));
  },
  install: onProgress => {
    const listener = (_event, p) => { if (typeof onProgress === 'function') onProgress(p); };
    ipcRenderer.on('office:progress', listener);
    return ipcRenderer.invoke('office:install').finally(() => ipcRenderer.removeListener('office:progress', listener));
  },
  uninstall: options => ipcRenderer.invoke('office:uninstall', options || {}),
  open: request => ipcRenderer.invoke('office:open', request || {}),
  blankTemplate: (ext, lang) => ipcRenderer.invoke('office:template', ext, lang),
  forcesave: sessionId => ipcRenderer.invoke('office:forcesave', String(sessionId || '')),
  close: (sessionId, options) => ipcRenderer.invoke('office:close', String(sessionId || ''), options || {}),
  onSaved: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('office:saved', listener);
    return () => ipcRenderer.removeListener('office:saved', listener);
  },
});
}
