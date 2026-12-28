import { app, BaseWindow, BrowserWindow, ClipboardItem, Menu, WebContentsView, clipboard, dialog, nativeTheme, net, protocol, safeStorage, screen, session, ipcMain, shell } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { desktopCredentials, desktopSignIn, refreshDesktopToken } from './google-auth.js';
import { dropboxDesktopSignIn, refreshDropboxDesktopToken } from './dropbox-auth.js';
import { createMoodleService, parseMobileTokenUrl } from './moodle-service.js';
import { detectMacAppleNotesDb, readAppleNotesSqlite } from './apple-notes-db.js';
import { importAppleNoteFromUrl } from './apple-notes-link.js';
import { downloadGoogleDocFromLink } from './google-doc-link.js';
import { assetPath } from './asset-path.js';
import { archiveDownload, downloadRegistry } from './archive-download.js';
import { libraryFiles, withExtension, readFileBytes } from './library-files.js';
import { launchFiles, openablePath } from './open-with.js';
import { integrateLinux, setEuroOfficeMenuEntry } from './linux-integration.js';
import { aiRunner } from './ai-runner.js';
import { T3CodeService } from './t3code-service.js';
import { agentSetup, readMcpSettings, stableBinary, writeMcpSettings } from './agent-setup.js';
import { transcriber } from './transcriber.js';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { tabStore, findDropTarget } from './tabs.js';
import { readerUpdater } from './reader-update.js';
import { desktopUpdater } from './desktop-update.js';
import { newer, updater } from './updater.js';
import { branchBuilder } from './branch-build.js';
import { saveSession, takeSession, sessionOf, readLastDocuments, writeLastDocuments } from './session.js';
import { prefabFolder, userPrefabPath } from './prefab-folder.js';
import { menuTemplate, uiZoomStep, ownPage } from './app-menu.js';
export { uiZoomStep };
import { readerPermissionAllowed } from './permissions.js';
import { renderHtmlToPdfWithTapes, printHtmlToPrinter } from './html-pdf.js';
import { appLog } from './app-log.js';
import { diagramRenderer } from './diagrams.js';
import { createTypstBridge } from './typst.js';
import { runCode } from './code-runner.js';
import { createRBridge } from './r-bridge.js';
import { createOfficeBridge } from './office-bridge.js';
import { createIosSigner } from './ios-signer.js';
import { systemOpenWith } from './system-open-with.js';
import { pngClipboard, processRunner } from './png-clipboard.js';
import { spawn } from 'node:child_process';
import { sendMain } from './send-main.js';
const collabServer = () => import('./collab-server.js');

const home = 'notecomplete://reader/';
const log = appLog(path.join(app.getPath('userData'), 'logs'));
log.write(`[NC] start ${app.getVersion()} pid ${process.pid}`);
const bundledDir = process.env.NOTECOMPLETE_BUNDLED_DIR || path.dirname(fileURLToPath(import.meta.url));
const root = path.join(bundledDir, 'reader');
const appIcon = path.join(root, 'icon-512.png');
const windowIcon = process.platform === 'darwin' ? undefined : appIcon;
if (process.platform === 'win32') app.setAppUserModelId('com.notecomplete.desktop');
let prefabs = prefabFolder({ settingsFile: path.join(app.getPath('userData'), 'prefab-modules.json'), shipped: path.join(root, 'prefabs') });
protocol.registerSchemesAsPrivileged([{ scheme: 'notecomplete', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true,
} }]);
const tabs = tabStore();
const driveSession = { read: null, write: null };
const refreshingDrive = new Map();
const driveSessionPath = () => path.join(app.getPath('userData'), 'drive-session.json');
async function readDesktopCredentials() {
  const saved = path.join(app.getPath('userData'), 'google-desktop-client.json');
  for (const filename of [fileURLToPath(new URL('./google-desktop-client.json', import.meta.url)), saved]) {
    try { return desktopCredentials(JSON.parse(await readFile(filename, 'utf8'))); } catch {   }
  }
  return null;
}
async function saveDriveSession() {
  try {
    const payload = {};
    for (const kind of ['read', 'write']) {
      const s = driveSession[kind];
      if (s?.refreshToken || (s?.access_token && s.expires - Date.now() > 10000)) payload[kind] = s;
    }
    if (!payload.read && !payload.write) { await rm(driveSessionPath(), { force: true }); return; }
    const raw = JSON.stringify(payload);
    const wrapped = safeStorage.isEncryptionAvailable()
      ? JSON.stringify({ encrypted: true, data: safeStorage.encryptString(raw).toString('base64') })
      : raw;
    await writeFile(driveSessionPath(), wrapped, { mode: 0o600 });
  } catch {   }
}
async function loadDriveSession() {
  try {
    const parsed = JSON.parse(await readFile(driveSessionPath(), 'utf8'));
    const data = parsed?.encrypted
      ? (safeStorage.isEncryptionAvailable() ? JSON.parse(safeStorage.decryptString(Buffer.from(parsed.data, 'base64'))) : null)
      : parsed;
    if (!data || typeof data !== 'object') return;
    for (const kind of ['read', 'write']) {
      if (data[kind] && typeof data[kind] === 'object') driveSession[kind] = data[kind];
    }
  } catch {   }
}
function currentDriveSession() {
  const out = {};
  for (const kind of ['read', 'write']) {
    const t = driveSession[kind];
    if (t && t.expires - Date.now() > 10000) out[kind] = { access_token: t.access_token, scope: t.scope, expires_in: Math.floor((t.expires - Date.now()) / 1000) };
  }
  return out;
}
function sendDriveSession() {
  const session = currentDriveSession();
  for (const view of views.values()) if (!view.webContents.isDestroyed()) view.webContents.send('drive:session', session);
}
function shareDriveSession(kind, token, refreshToken = driveSession[kind]?.refreshToken || '') {
  driveSession[kind] = { access_token: token.access_token, scope: token.scope, expires: Date.now() + Number(token.expires_in || 0) * 1000, ...(refreshToken ? { refreshToken } : {}) };
  void saveDriveSession();
  sendDriveSession();
}
async function refreshDriveKind(kind, { force = false } = {}) {
  const current = driveSession[kind];
  if (!force && current?.access_token && current.expires - Date.now() > 60000) {
    return { access_token: current.access_token, scope: current.scope, expires_in: Math.floor((current.expires - Date.now()) / 1000) };
  }
  if (!current?.refreshToken) throw Error('Connect to Google Drive to continue.');
  if (refreshingDrive.has(kind)) return refreshingDrive.get(kind);
  const task = (async () => {
    const credentials = await readDesktopCredentials();
    if (!credentials) throw Error('Google OAuth client configuration is missing.');
    try {
      let nextRefresh = current.refreshToken;
      const scope = current.scope || (kind === 'write' ? 'https://www.googleapis.com/auth/drive' : 'https://www.googleapis.com/auth/drive.readonly');
      const token = await refreshDesktopToken({ credentials, refreshToken: current.refreshToken, scope, onRefreshToken: rt => { nextRefresh = rt; } });
      shareDriveSession(kind, token, nextRefresh);
      return token;
    } catch (error) {
      if (error.code === 'invalid_grant') {
        driveSession[kind] = null;
        await saveDriveSession();
        sendDriveSession();
      }
      throw error;
    } finally {
      refreshingDrive.delete(kind);
    }
  })();
  refreshingDrive.set(kind, task);
  return task;
}
let dropboxSession = null;
let refreshingDropbox = null;
const dropboxSessionPath = () => path.join(app.getPath('userData'), 'dropbox-session.json');
async function saveDropboxSession() {
  try {
    const s = dropboxSession;
    if (!s || (!s.refreshToken && !(s.access_token && s.expires - Date.now() > 10000))) {
      await rm(dropboxSessionPath(), { force: true });
      return;
    }
    const raw = JSON.stringify(s);
    const wrapped = safeStorage.isEncryptionAvailable()
      ? JSON.stringify({ encrypted: true, data: safeStorage.encryptString(raw).toString('base64') })
      : raw;
    await writeFile(dropboxSessionPath(), wrapped, { mode: 0o600 });
  } catch {   }
}
async function loadDropboxSession() {
  try {
    const parsed = JSON.parse(await readFile(dropboxSessionPath(), 'utf8'));
    const data = parsed?.encrypted
      ? (safeStorage.isEncryptionAvailable() ? JSON.parse(safeStorage.decryptString(Buffer.from(parsed.data, 'base64'))) : null)
      : parsed;
    if (data && typeof data === 'object') dropboxSession = data;
  } catch {   }
}
function currentDropboxSession() {
  const t = dropboxSession;
  if (t && t.expires - Date.now() > 10000) return { access_token: t.access_token, scope: t.scope, expires_in: Math.floor((t.expires - Date.now()) / 1000) };
  return null;
}
function sendDropboxSession() {
  const session = currentDropboxSession();
  for (const view of views.values()) if (!view.webContents.isDestroyed()) view.webContents.send('dropbox:session', session);
}
function shareDropboxSession(token, refreshToken = dropboxSession?.refreshToken || '', appKey = dropboxSession?.appKey || '') {
  dropboxSession = {
    access_token: token.access_token,
    scope: token.scope,
    expires: Date.now() + Number(token.expires_in || 0) * 1000,
    ...(refreshToken ? { refreshToken } : {}),
    ...(appKey ? { appKey } : {}),
  };
  void saveDropboxSession();
  sendDropboxSession();
}
async function refreshDropboxSession({ force = false } = {}) {
  const current = dropboxSession;
  if (!force && current?.access_token && current.expires - Date.now() > 60000) {
    return { access_token: current.access_token, scope: current.scope, expires_in: Math.floor((current.expires - Date.now()) / 1000) };
  }
  if (!current?.refreshToken || !current?.appKey) throw Error('Connect to Dropbox to continue.');
  if (refreshingDropbox) return refreshingDropbox;
  const task = (async () => {
    try {
      let nextRefresh = current.refreshToken;
      const token = await refreshDropboxDesktopToken({ appKey: current.appKey, refreshToken: current.refreshToken, onRefreshToken: rt => { nextRefresh = rt; } });
      shareDropboxSession(token, nextRefresh, current.appKey);
      return token;
    } catch (error) {
      if (error.code === 'invalid_grant') {
        dropboxSession = null;
        await saveDropboxSession();
        sendDropboxSession();
      }
      throw error;
    } finally {
      refreshingDropbox = null;
    }
  })();
  refreshingDropbox = task;
  return task;
}
const views = new Map(), windows = new Map(), focusOrder = [];
const markFocused = (id) => { const i = focusOrder.indexOf(id); if (i >= 0) focusOrder.splice(i, 1); focusOrder.unshift(id); };
let tabGone = () => {};
const launchPending = new Map();
const restorePending = new Map();
const sessionFile = () => path.join(app.getPath('userData'), 'session.json');
const lastDocumentsFile = () => path.join(app.getPath('userData'), 'last-documents.json');
let lastDocuments = null, quitSnapshot = null, collectingQuit = false, updating = false;
const launchQueue = launchFiles(process.argv, { packaged: app.isPackaged });
let started = false;
let sendBridge = null;
const OPENABLE = ['ncstudy', 'noteful', 'notepart', 'notecomplete', 'notecomp', 'nfedit', 'goodnotes', 'ntb', 'rnote', 'sdocx', 'vpp', 'zip', 'tar', 'tgz', 'gz', '7z', 'rar', 'html', 'htm', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'jfif', 'apng', 'ico', 'svg', 'mp3', 'm4a', 'wav', 'ogg', 'oga', 'opus', 'flac', 'aac', 'weba', 'mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'ogv', 'docx', 'docm', 'dotx', 'doc', 'rtf', 'odt', 'fodt', 'xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods', 'pptx', 'pptm', 'ppt', 'odp', 'epub', 'ipynb', 'rdata', 'rda', 'rds', 'txt', 'md', 'markdown', 'rst', 'adoc', 'asciidoc', 'org', 'rmd', 'qmd', 'csv', 'tsv', 'log', 'json', 'yaml', 'yml', 'toml', 'xml', 'ini', 'conf', 'cfg', 'sh', 'py', 'c', 'h', 'cpp', 'hpp', 'java', 'js', 'ts', 'rs', 'go', 'sql', 'tex', 'typ', 'r', 'm', 'asm', 's', 'lua', 'vhd', 'vhdl', 'v', 'puml', 'plantuml', 'pu', 'iuml', 'wsd'];
const webPreferences = { nodeIntegration: false, nodeIntegrationInSubFrames: true, contextIsolation: true, sandbox: true, spellcheck: false, webviewTag: true, preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)) };
const WEB_SESSION = 'persist:notecomplete-web';
const isWeb = url => /^https?:\/\//i.test(String(url || ''));
const windowOf = contents => windows.get(tabs.windowOf(contents.id)) ?? null;
const backdrop = () => nativeTheme.shouldUseDarkColors ? '#202328' : '#f7f8fa';
const UI_SIZES = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
let uiZoom = 1;
const uiFile = () => path.join(app.getPath('userData'), 'interface.json');
function setUiZoom(step) {
  const at = UI_SIZES.findIndex(z => z >= uiZoom - 0.001);
  uiZoom = step === 0 ? 1 : UI_SIZES[Math.max(0, Math.min(UI_SIZES.length - 1, (at < 0 ? 4 : at) + step))];
  for (const view of views.values()) if (!view.webContents.isDestroyed()) view.webContents.setZoomFactor(uiZoom);
  writeFile(uiFile(), JSON.stringify({ zoom: uiZoom })).catch(() => {});
  return uiZoom;
}
function layout(win) {
  const { width, height } = win.getContentBounds();
  for (const tab of tabs.list(win.id)) views.get(tab.id)?.setBounds({ x: 0, y: 0, width, height });
}
function broadcast(win) {
  const list = tabs.list(win.id);
  for (const tab of list) {
    const contents = views.get(tab.id)?.webContents;
    if (contents && !contents.isDestroyed()) contents.send('tabs:list', list.map(t => ({ ...t, current: t.id === tab.id })));
  }
  const active = list.find(t => t.active);
  if (active) win.setTitle(`${active.title} — NoteComplete`);
}
function activate(win, id) {
  if (!tabs.activate(id)) return;
  for (const tab of tabs.list(win.id)) views.get(tab.id)?.setVisible(tab.id === id);
  views.get(id)?.webContents.focus();
  broadcast(win);
}
async function collectSession(openWindows, update) {
  async function snapshot(tab) {
    const contents = views.get(tab.id)?.webContents;
    if (!contents || contents.isDestroyed()) return null;
    let timer;
    try {
      return await Promise.race([
        contents.executeJavaScript(`window.notecompleteSession?.(${update}) ?? null`),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), update ? 8000 : 2000); }),
      ]);
    } catch { return null; }
    finally { clearTimeout(timer); }
  }
  return Promise.all(openWindows.map(async win => ({
    tabs: await Promise.all(tabs.list(win.id).map(async tab => ({ active: tab.active, state: await snapshot(tab) }))),
  })));
}
const lastCount = () => lastDocuments?.windows.reduce((count, win) => count + win.tabs.length, 0) || 0;
function setLastDocuments(session) {
  if (!session && !lastDocuments) return;
  lastDocuments = session;
  try { writeLastDocuments(lastDocumentsFile(), session); }
  catch (error) { log.write?.(`session: ${error.message}`); }
  for (const view of views.values()) {
    if (!view.webContents.isDestroyed()) view.webContents.send('session:last-changed', lastCount());
  }
}
function rememberClosedDocuments(windows) {
  const saved = sessionOf(windows);
  if (saved.windows.some(win => win.tabs.length)) setLastDocuments({ windows: saved.windows });
}
function restoreDocuments(session, firstWindow = null, homeTab = null) {
  session.windows.filter(win => win.tabs.length).forEach((saved, index) => {
    const win = index === 0 && firstWindow ? firstWindow : createWindow({ tab: false });
    const offset = tabs.list(win.id).length;
    const ids = saved.tabs.map(state => openTab(win, null, { ...state, manual: Boolean(firstWindow) }, { background: true }));
    ids.forEach((id, i) => tabs.move(id, offset + i));
    activate(win, ids[saved.active]);
    if (index === 0 && homeTab != null) closeTab(homeTab);
  });
}
export function editMenu(params, contents) {
  const f = params?.editFlags || {};
  if (params?.isEditable) {
    return [
      { label: 'Undo', accelerator: 'CmdOrCtrl+Z', enabled: !!f.canUndo, click: () => contents.undo() },
      { label: 'Redo', accelerator: 'CmdOrCtrl+Shift+Z', enabled: !!f.canRedo, click: () => contents.redo() },
      { type: 'separator' },
      { label: 'Cut', accelerator: 'CmdOrCtrl+X', enabled: !!f.canCut, click: () => contents.cut() },
      { label: 'Copy', accelerator: 'CmdOrCtrl+C', enabled: !!f.canCopy, click: () => contents.copy() },
      { label: 'Paste', accelerator: 'CmdOrCtrl+V', enabled: !!f.canPaste, click: () => contents.paste() },
      { label: 'Paste as plain text', accelerator: 'CmdOrCtrl+Shift+V', enabled: !!f.canPaste, click: () => contents.pasteAndMatchStyle() },
      { type: 'separator' },
      { label: 'Select all', accelerator: 'CmdOrCtrl+A', enabled: f.canSelectAll !== false, click: () => contents.selectAll() },
    ];
  }
  if (String(params?.selectionText || '').trim()) {
    return [{ label: 'Copy', accelerator: 'CmdOrCtrl+C', enabled: f.canCopy !== false, click: () => contents.copy() }];
  }
  return [];
}
let spareTab = null, spareTabTimer = 0;
function makeTabView() {
  const view = new WebContentsView({ webPreferences });
  view.setBackgroundColor(backdrop());
  const contents = view.webContents, id = contents.id;
  views.set(id, view);
  log.attach(contents, id);
  contents.setWindowOpenHandler(({ url }) => {
    if (ownPage(url, home)) { openPage(url.slice(home.length)); return { action: 'deny' }; }
    if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  contents.on('will-attach-webview', (event, prefs, params) => {
    if (!isWeb(params.src)) return event.preventDefault();
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration: false, nodeIntegrationInSubFrames: false, contextIsolation: true, sandbox: true, webSecurity: true });
    params.partition = WEB_SESSION;
  });
  contents.on('will-navigate', (event, url) => {
    if (url.startsWith(home)) return;
    event.preventDefault();
    if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url).catch(() => {});
  });
  contents.on('did-finish-load', () => contents.setZoomFactor(uiZoom));
  contents.on('context-menu', (_event, params) => {
    const items = editMenu(params, contents);
    if (items.length) Menu.buildFromTemplate(items).popup({ window: windowOf(contents) ?? undefined });
  });
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const size = uiZoomStep(input);
    if (size !== null) { setUiZoom(size); event.preventDefault(); return; }
    const key = input.key.toLowerCase(), here = windowOf(contents);
    const step = key === 'tab' ? (input.shift ? -1 : 1) : key === 'pagedown' ? 1 : key === 'pageup' ? -1 : 0;
    if (!here) return;
    if (key === 't' && !input.shift) openTab(here);
    else if (key === 'w' && !input.shift) requestClose(id);
    else if (step) activate(here, tabs.neighbour(here.id, step));
    else return;
    event.preventDefault();
  });
  contents.on('destroyed', () => {
    if (spareTab?.id === id) spareTab = null;
    views.delete(id);
    launchPending.delete(id);
    restorePending.delete(id);
    tabGone(id);
    sendBridge?.tabGone(id);
    if (sharing?.owner === id) { sharing.server.stop(); sharing = null; }
  });
  view.setVisible(false);
  return { view, contents, id };
}
function scheduleSpareTab() {
  if (spareTab || spareTabTimer || !windows.size) return;
  spareTabTimer = setTimeout(() => {
    spareTabTimer = 0;
    if (spareTab || !windows.size) return;
    const entry = makeTabView();
    entry.ready = false;
    entry.contents.once('dom-ready', () => { entry.ready = true; });
    entry.contents.loadURL(home).catch(() => {
      if (spareTab?.id === entry.id) spareTab = null;
      try { entry.contents.destroy(); } catch {}
    });
    spareTab = entry;
  }, 1200);
  spareTabTimer.unref?.();
}
function openTab(win, file = null, restore = null, { background = false } = {}) {
  if (file) setLastDocuments(null);
  // A file needs the engine and launch listener, not just a loaded DOM.
  const useSpare = !restore && spareTab && (!file || spareTab.acceptsLaunch)
    && !spareTab.contents.isDestroyed() && !spareTab.contents.isCrashed();
  const { view, contents, id, ready } = useSpare ? (() => { const s = spareTab; spareTab = null; return s; })() : makeTabView();
  if (file) launchPending.set(id, file);
  if (restore) restorePending.set(id, restore);
  tabs.add(win.id, id, { activate: !background });
  view.setVisible(false);
  win.contentView.addChildView(view);
  layout(win);
  if (useSpare) {
    contents.setZoomFactor(uiZoom);
    if (background) broadcast(win);
    else if (ready) activate(win, id);
    else {
      let shown = false;
      const show = () => { const here = windowOf(contents); if (shown || !here) return; shown = true; activate(here, id); };
      contents.once('dom-ready', show);
      setTimeout(show, 300);
    }
    if (file) contents.send('files:launch-pending');
    scheduleSpareTab();
    return id;
  }
  if (background) broadcast(win);
  else {
    let shown = false;
    const show = () => { const here = windowOf(contents); if (shown || !here) return; shown = true; activate(here, id); };
    contents.once('dom-ready', show);
    setTimeout(show, 700);
  }
  contents.loadURL(home).catch(error => dialog.showErrorBox('Could not open NoteComplete', error.message));
  scheduleSpareTab();
  return id;
}
function findDropWindow(from, point = null) {
  let cursor = null;
  try { cursor = screen.getCursorScreenPoint(); } catch { /* headless / Wayland fallback */ }
  const sourceBounds = !from.isDestroyed() ? from.getBounds() : null;
  const sourceContentBounds = !from.isDestroyed() ? from.getContentBounds() : null;
  const candidates = [...windows.values()].map((win) => ({
    id: win.id,
    win,
    destroyed: win.isDestroyed(),
    closing: Boolean(win.closing),
    minimized: !win.isDestroyed() && win.isMinimized(),
    visible: !win.isDestroyed() && win.isVisible(),
    bounds: !win.isDestroyed() ? win.getBounds() : null,
  }));
  const hit = findDropTarget(candidates, {
    sourceId: from.id,
    sourceBounds,
    sourceContentBounds,
    cursor,
    eventPoint: point && typeof point === 'object' ? point : null,
    focusOrder,
  });
  return hit?.win ?? null;
}
function mergeTab(id, target) {
  const from = windows.get(tabs.windowOf(id)), view = views.get(id);
  if (!from || !target || !view || from.id === target.id || target.isDestroyed()) return false;
  from.contentView.removeChildView(view);
  const result = tabs.transfer(id, target.id);
  if (!result) return false;
  target.contentView.addChildView(view);
  layout(target);
  if (!result.left) {
    from.closing = true;
    from.close();
  } else {
    activate(from, result.active);
  }
  if (target.isMinimized()) target.restore();
  target.show();
  target.focus();
  markFocused(target.id);
  activate(target, id);
  return true;
}
function detachTab(id, point = null) {
  const from = windows.get(tabs.windowOf(id)), view = views.get(id);
  if (!from || !view) return false;
  const target = point !== false ? findDropWindow(from, point) : null;
  if (target) return mergeTab(id, target);
  if (tabs.list(from.id).length < 2) return false;
  const win = createWindow({ tab: false });
  from.contentView.removeChildView(view);
  const result = tabs.transfer(id, win.id);
  win.contentView.addChildView(view);
  layout(win);
  activate(from, result.active);
  win.show();
  win.focus();
  markFocused(win.id);
  activate(win, id);
  return true;
}
let sharing = null;
function sharingPrompt(win) {
  if (!sharing || win.closing || tabs.windowOf(sharing.owner) !== win.id) return 'close';
  const others = sharing.server.hub.members().filter((p) => p.role !== 'host').length;
  if (!others) return 'end';
  const answer = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Minimize', 'End session and close', 'Cancel'], defaultId: 0, cancelId: 2,
    message: others === 1 ? 'Notes are shared with 1 person. Closing ends the session for everyone.' : `Notes are shared with ${others} people. Closing ends the session for everyone.`,
    detail: 'Minimize keeps the session running.' });
  return ['minimize', 'end', 'cancel'][answer];
}
function endSharing() {
  if (!sharing) return Promise.resolve();
  const { server } = sharing;
  return new Promise((resolve) => {
    sharing.closed = resolve;
    server.hub.end();
    setTimeout(resolve, 4000);
  }).then(() => new Promise((resolve) => setTimeout(resolve, 300)));
}
function requestClose(id) {
  const win = windows.get(tabs.windowOf(id)), contents = views.get(id)?.webContents;
  if (!win || !contents) return;
  activate(win, id);
  contents.send('tabs:close-request');
}
function closeTab(id) {
  const view = views.get(id), result = tabs.remove(id);
  if (!view || !result) return;
  const win = windows.get(result.window);
  win?.contentView.removeChildView(view);
  view.webContents.close();
  views.delete(id);
  if (!win) return;
  if (!result.left) {
    win.closing = true;
    win.close();
  } else activate(win, result.active);
}
function openPage(page) {
  const win = new BrowserWindow({ width: 1280, height: 860, minWidth: 360, minHeight: 420, backgroundColor: backdrop(), autoHideMenuBar: true, title: 'NoteComplete', icon: windowIcon, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false } });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => { if (!ownPage(url, home)) event.preventDefault(); });
  win.loadURL(home + page);
}
function sendToActiveReader(channel) {
  const focused = BaseWindow.getFocusedWindow();
  const win = (focused && windows.get(focused.id)) || [...windows.values()].at(-1);
  const view = win && views.get(tabs.active(win.id));
  if (view && !view.webContents.isDestroyed()) view.webContents.send(channel);
}
function createWindow({ tab = true, files = [] } = {}) {
  const win = new BaseWindow({ width: 1280, height: 900, minWidth: 360, minHeight: 480, backgroundColor: backdrop(),
    title: 'NoteComplete', icon: windowIcon, autoHideMenuBar: true });
  const id = win.id;
  windows.set(id, win);
  markFocused(id);
  win.on('resize', () => layout(win));
  win.on('focus', () => { markFocused(id); sendBridge?.focused(id); });
  sendBridge?.focused(id);
  win.on('app-command', (event, cmd) => {
    if (cmd !== 'browser-backward' && cmd !== 'browser-forward') return;
    event.preventDefault();
    const activeId = tabs.active(id), view = views.get(activeId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.sendInputEvent({ type: 'keyDown', keyCode: cmd === 'browser-backward' ? 'BrowserBack' : 'BrowserForward' });
    }
  });
  win.on('close', event => {
    const choice = sharingPrompt(win);
    if (choice !== 'close') {
      event.preventDefault();
      if (choice === 'minimize') win.minimize();
      if (choice === 'end') endSharing().then(() => { if (!win.isDestroyed()) win.close(); });
      return;
    }
    const unsaved = tabs.list(win.id).filter(t => t.dirty);
    if (win.closing || !unsaved.length) return;
    const answer = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Cancel', 'Close without saving'], defaultId: 0, cancelId: 0,
      message: unsaved.length === 1 ? `“${unsaved[0].title}” has unsaved changes.` : `${unsaved.length} tabs have unsaved changes.`,
      detail: 'Closing the window discards them.' });
    if (answer === 1) win.closing = true;
    else event.preventDefault();
  });
  win.on('closed', () => {
    for (const tab of tabs.list(id)) {
      tabs.remove(tab.id);
      const contents = views.get(tab.id)?.webContents;
      if (contents && !contents.isDestroyed()) contents.close();
      views.delete(tab.id);
    }
    windows.delete(id);
    const fi = focusOrder.indexOf(id);
    if (fi >= 0) focusOrder.splice(fi, 1);
  });
  if (tab) for (const file of files.length ? files : [null]) openTab(win, file);
  return win;
}
function openSystemFiles(list) {
  const wanted = list.filter(openablePath);
  if (!wanted.length) return false;
  if (!started) { launchQueue.push(...wanted.filter(f => !launchQueue.includes(f))); return true; }
  const focused = BaseWindow.getFocusedWindow();
  const win = (focused && windows.get(focused.id)) || [...windows.values()].at(-1);
  if (!win) { createWindow({ files: wanted }); return true; }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  for (const file of wanted) openTab(win, file);
  return true;
}
app.on('open-file', (event, file) => {
  event.preventDefault();
  openSystemFiles([file]);
});
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();
function openEuroOfficeLauncher() {
  const focused = BaseWindow.getFocusedWindow();
  const win = (focused && windows.get(focused.id)) || [...windows.values()].at(-1) || createWindow({ tab: true });
  const view = win && views.get(tabs.active(win.id));
  if (win.isMinimized()) win.restore();
  win.focus();
  if (view && !view.webContents.isDestroyed()) {
    if (view.webContents.isLoading()) view.webContents.once('did-finish-load', () => { if (!view.webContents.isDestroyed()) view.webContents.send('app:euro-office-launch'); });
    else view.webContents.send('app:euro-office-launch');
  }
}
app.on('second-instance', (_event, argv, workingDirectory) => {
  const euro = Array.isArray(argv) && argv.includes('--euro-office');
  const opened = openSystemFiles(launchFiles(argv, { cwd: workingDirectory, packaged: app.isPackaged }));
  if (!opened && started) {
    if (euro) openEuroOfficeLauncher();
    else createWindow();
  }
});
app.whenReady().then(async () => {
  if (!primary) return;
  const desktopUp = app.isPackaged ? await desktopUpdater({
    bundled: bundledDir, storage: path.join(app.getPath('userData'), 'desktop-updates'), version: app.getVersion(),
  }) : null;
  const reader = app.isPackaged ? await readerUpdater({
    bundled: root, storage: path.join(app.getPath('userData'), 'reader-updates'), version: app.getVersion(),
    allowDesktopShell: !!desktopUp?.shell,
  }) : null;
  if (reader?.root && reader.root !== root) {
    prefabs = prefabFolder({ settingsFile: path.join(app.getPath('userData'), 'prefab-modules.json'), shipped: path.join(reader.root, 'prefabs') });
  }
  integrateLinux({ iconPath: appIcon }).catch(() => {   });
  try { const z = Number(JSON.parse(await readFile(uiFile(), 'utf8')).zoom); if (UI_SIZES.includes(z)) uiZoom = z; } catch {   }
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => callback(readerPermissionAllowed(home, permission, details?.requestingUrl || contents?.getURL?.(), details?.mediaTypes || [])));
  session.defaultSession.setPermissionCheckHandler((_contents, permission, origin, details) => readerPermissionAllowed(home, permission, origin, details?.mediaType ? [details.mediaType] : []));
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['*://*.archive.org/*', '*://archive.org/*'] }, (details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    responseHeaders['access-control-allow-origin'] = ['*'];
    responseHeaders['access-control-allow-headers'] = ['*'];
    responseHeaders['cross-origin-resource-policy'] = ['cross-origin'];
    callback({ responseHeaders });
  });
  session.defaultSession.webRequest.onHeadersReceived({ urls: ['http://127.0.0.1:*/*'] }, (details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    delete responseHeaders['x-frame-options'];
    delete responseHeaders['X-Frame-Options'];
    responseHeaders['cross-origin-resource-policy'] = ['cross-origin'];
    responseHeaders['cross-origin-embedder-policy'] = ['credentialless'];
    responseHeaders['access-control-allow-origin'] = ['*'];
    callback({ responseHeaders });
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate(process.platform, {
    openPage,
    openSetup: () => sendToActiveReader('app:setup-wizard'),
    reloadDocument: () => sendToActiveReader('app:reload-document'),
  })));
  const web = session.fromPartition(WEB_SESSION);
  web.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write' || permission === 'fullscreen'));
  web.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write' || permission === 'fullscreen');
  app.on('web-contents-created', (_event, guest) => {
    if (guest.session !== web) return;
    guest.setWindowOpenHandler(({ url }) => isWeb(url)
      ? { action: 'allow', overrideBrowserWindowOptions: { icon: windowIcon, autoHideMenuBar: true, backgroundColor: backdrop(), webPreferences: { partition: WEB_SESSION, sandbox: true, contextIsolation: true, nodeIntegration: false } } }
      : { action: 'deny' });
    guest.on('will-navigate', (event, url) => { if (!isWeb(url)) event.preventDefault(); });
  });
  protocol.handle('notecomplete', async request => {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('', { status: 405 });
    try {
      const relative = decodeURIComponent(new URL(request.url).pathname).replace(/^\//, '');
      const user = relative.startsWith('prefabs-user/') ? userPrefabPath(relative, { folder: await prefabs.folder(), shipped: path.join(reader?.root || root, 'prefabs') }) : null;
      if (relative.startsWith('prefabs-user/') && !user) return new Response('Not found', { status: 404 });
      const file = user || assetPath(reader?.root || root, request.url);
      // Avoid a second Chromium request per module during startup. Keep
      // streaming for large vendor bundles, media and range requests.
      const isolation = {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'credentialless',
        'Cache-Control': 'no-store',
      };
      if (!user && request.method === 'GET' && !request.headers.has('range')
          && /^(?:(?:math|chinese|pkg)\/)?[\w-]+\.js$/.test(relative)) {
        return new Response(await readFile(file), { headers: { ...isolation, 'Content-Type': 'text/javascript' } });
      }
      const response = await net.fetch(pathToFileURL(file).href);
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(isolation)) headers.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    catch { return new Response('Not found', { status: 404 }); }
  });
  const pendingAuth = new Map();
  const pendingDropboxAuth = new Map();
  const trusted = event => event.senderFrame === event.sender.mainFrame && event.senderFrame.url.startsWith(home);
  const files = libraryFiles({ settingsFile: path.join(app.getPath('userData'), 'library.json'), defaultFolder: path.join(app.getPath('documents'), 'NoteComplete'), trash: (file) => shell.trashItem(file) });
  const guarded = handler => async (event, ...args) => {
    if (!trusted(event)) throw Error('Unexpected reader origin.');
    return handler(event, ...args);
  };
  ipcMain.handle('files:folder', guarded(() => files.folder()));
  sendBridge = sendMain({ app, ipcMain, guarded, shell, windows, views, tabs, activate, openTab, createWindow });
  ipcMain.handle('prefabs:list', guarded(() => prefabs.list()));
  ipcMain.handle('prefabs:copy-to', guarded(async (event) => {
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), { title: 'Copy the prefab modules to…', properties: ['openDirectory', 'createDirectory'] });
    return chosen.canceled ? null : prefabs.copyTo(chosen.filePaths[0]);
  }));
  ipcMain.handle('prefabs:use', guarded(async (event) => {
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), { title: 'Use this folder of prefab modules', properties: ['openDirectory'] });
    return chosen.canceled ? null : prefabs.use(chosen.filePaths[0]);
  }));
  ipcMain.handle('prefabs:reset', guarded(() => prefabs.use(null)));
  ipcMain.handle('prefabs:open', guarded(async () => { const dir = await prefabs.folder(); if (dir) await shell.openPath(dir); return !!dir; }));
  ipcMain.handle('files:choose', guarded(async event => {
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), { title: 'Keep downloaded notes in…', defaultPath: await files.folder(), properties: ['openDirectory', 'createDirectory'] });
    return chosen.canceled ? null : files.setFolder(chosen.filePaths[0]);
  }));
  ipcMain.handle('files:read', guarded((_event, name) => files.read(name)));
  ipcMain.handle('files:write', guarded((_event, name, bytes) => files.write(name, bytes)));
  ipcMain.handle('files:remove', guarded((_event, name) => files.remove(name)));
  ipcMain.handle('files:open', guarded(async event => {
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), { title: 'Open a note', properties: ['openFile'], filters: [{ name: 'Notes, PDFs, HTML pages, text, media, diagrams, Office files, images and archives', extensions: OPENABLE }, { name: 'All files', extensions: ['*'] }] });
    if (chosen.canceled) return null;
    const file = chosen.filePaths[0];
    await files.remember(file);
    if (/\.(mp4|m4v|webm|mkv|mov|avi|ogv)$/i.test(file)) return { path: file, name: path.basename(file), bytes: new Uint8Array(0), external: true };
    return { path: file, name: path.basename(file), bytes: await readFileBytes(file) };
  }));
  ipcMain.handle('files:pick-ai', guarded(async event => {
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), {
      title: 'Attach files to Ask AI',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Notes, PDFs, Markdown, Office & Images', extensions: OPENABLE },
        { name: 'All files', extensions: ['*'] },
      ],
    });
    if (chosen.canceled || !chosen.filePaths?.length) return [];
    const out = [];
    for (const file of chosen.filePaths.slice(0, 12)) {
      const name = path.basename(file);
      const isImg = /\.(png|jpe?g|webp|gif)$/i.test(name);
      if (isImg) {
        const buf = await readFile(file);
        const mime = /\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : /\.gif$/i.test(name) ? 'image/gif' : 'image/jpeg';
        out.push({ path: file, name, kind: 'image', url: `data:${mime};base64,${buf.toString('base64')}` });
      } else {
        out.push({ path: file, name, kind: 'file' });
      }
    }
    return out;
  }));
  ipcMain.handle('files:launch-ready', guarded(event => {
    if (spareTab?.id === event.sender.id) spareTab.acceptsLaunch = true;
  }));
  ipcMain.handle('files:launched', guarded(async event => {
    const file = launchPending.get(event.sender.id);
    launchPending.delete(event.sender.id);
    if (typeof file !== 'string' || !file) return null;
    if (!openablePath(file) && file !== log.file && !(path.isAbsolute(file) && existsSync(file))) return null;
    const bytes = await readFileBytes(file);
    await files.remember(file);
    return { path: file, name: path.basename(file), bytes };
  }));
  ipcMain.handle('files:read-recent', guarded((_event, file) => files.readRecent(file)));
  ipcMain.handle('files:open-image-external', guarded(async (_event, { name, bytes, mime }) => {
    const safe = String(name || 'image').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 80);
    const ext = /svg/i.test(String(mime)) ? '.svg' : /png/i.test(String(mime)) ? '.png' : /jpe?g/i.test(String(mime)) ? '.jpg' : '.img';
    const folder = path.join(tmpdir(), `notecomplete-image-${Date.now().toString(36)}`);
    await (await import('node:fs/promises')).mkdir(folder, { recursive: true });
    const file = path.join(folder, safe.endsWith(ext) ? safe : `${safe}${ext}`);
    await writeFile(file, new Uint8Array(bytes || []));
    const err = await shell.openPath(file);
    if (err) throw Error(err);
    return file;
  }));
  ipcMain.handle('files:open-external-path', guarded(async (_event, file) => {
    await files.assertOpened(file, { any: true });
    const err = await shell.openPath(file);
    if (err) throw Error(err);
    return true;
  }));
  ipcMain.handle('files:open-with-system', guarded(async (_event, file) => {
    await files.assertOpened(file, { any: true });
    if (await systemOpenWith(file)) return 'chooser';
    const err = await shell.openPath(file);
    if (err) throw Error(err);
    return 'default';
  }));
  ipcMain.handle('files:show-in-folder', guarded(async (_event, file) => {
    const resolved = await files.assertRevealable(file);
    shell.showItemInFolder(resolved);
    return true;
  }));
  ipcMain.handle('files:read-local-note', guarded((_event, file) => files.readLocalNote(file)));
  ipcMain.handle('files:stat-local-note', guarded((_event, file) => files.statLocalNote(file)));
  ipcMain.handle('files:open-folder', guarded(async (event, options) => {
    const skipRecent = options?.skipRecent === true;
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), {
      title: skipRecent ? 'Browse a folder (without adding to Recent)' : 'Open a folder of notes',
      properties: ['openDirectory'],
    });
    if (chosen.canceled) return null;
    const folder = chosen.filePaths[0];
    await files.rememberFolder(folder);
    return { folder, name: path.basename(folder), files: await files.listFolder(folder), ...(skipRecent ? { skipRecent: true } : {}) };
  }));
  ipcMain.handle('files:list-folder', guarded((_event, folder, options) => files.listFolder(folder, { all: options?.all === true })));
  ipcMain.handle('files:read-sibling', guarded((_event, file, relative) => files.readSibling(file, relative)));
  ipcMain.handle('files:save-copy', guarded((_event, file, options) => files.saveCopy(file, options)));
  ipcMain.handle('files:render-html-pdf', guarded((_event, html) => renderHtmlToPdfWithTapes({ BrowserWindow, html })));
  ipcMain.handle('files:print-html', guarded((event, html) => printHtmlToPrinter({
    BrowserWindow, html, parent: BrowserWindow.fromWebContents(event.sender),
  })));
  ipcMain.handle('files:write-opened', guarded((_event, file, bytes) => files.writeOpened(file, bytes)));
  ipcMain.handle('files:save', guarded(async (event, defaultName, bytes, filters) => {
    const chosen = await dialog.showSaveDialog(windowOf(event.sender), {
      title: 'Save note',
      defaultPath: typeof defaultName === 'string' && defaultName ? path.basename(defaultName) : 'Untitled.nfedit',
      ...(Array.isArray(filters) && filters.length ? { filters } : {}),
    });
    if (chosen.canceled || !chosen.filePath) return null;
    return files.saveChosen(withExtension(chosen.filePath, filters), bytes);
  }));
  ipcMain.handle('files:save-entry', guarded(async (event, name, bytes) => {
    const base = typeof name === 'string' ? path.basename(name.replace(/\\/g, '/')) : '';
    if (!base || base.startsWith('.') || /[\x00-\x1f]/.test(base) || !(bytes instanceof Uint8Array)) throw Error('Invalid file.');
    const chosen = await dialog.showSaveDialog(windowOf(event.sender), { title: 'Save file from the archive', defaultPath: base });
    if (chosen.canceled || !chosen.filePath) return null;
    await writeFile(chosen.filePath, bytes);
    return { path: chosen.filePath, name: path.basename(chosen.filePath), size: bytes.byteLength };
  }));
  ipcMain.handle('files:rename-opened', guarded((_event, file, name) => files.renameOpened(file, name)));
  ipcMain.handle('files:trash-opened', guarded((_event, file) => files.trashOpened(file)));
  const diagrams = diagramRenderer({ folderOf: file => files.documentFolder(file) });
  const typstBridge = createTypstBridge({ files });
  const rBridge = createRBridge({ openPath: (p) => shell.openPath(p) });
  const officeBridge = createOfficeBridge({
    onSaved: (ev) => {
      const contents = views.get(ev.ownerId)?.webContents;
      if (contents && !contents.isDestroyed()) {
        contents.send('office:saved', { sessionId: ev.sessionId, status: ev.status, bytes: new Uint8Array(ev.bytes), ext: ev.ext, name: ev.name, key: ev.key });
      }
    },
    onLog: (line) => log.write(line),
  });
  let officeQuitting = false;
  app.on('before-quit', (event) => {
    if (officeBridge.running && !officeQuitting) {
      event.preventDefault();
      officeQuitting = true;
      officeBridge.stop().finally(() => app.quit());
    }
  });
  const pictures = pngClipboard({ clipboard, ClipboardItem, run: processRunner(spawn) });
  ipcMain.handle('clipboard:write-png', guarded((_event, bytes, text) => pictures.write(bytes, typeof text === 'string' ? text : '')));
  ipcMain.handle('diagrams:vpp', guarded(async (_event, bytes) => {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 16 || Buffer.from(bytes.subarray(0, 16)).toString() !== 'SQLite format 3\0')
      throw Error('Expected a SQLite Visual Paradigm project.');
    const { readVppProject } = await import('./vpp-project.js');
    const folder = await mkdtemp(path.join(tmpdir(), 'notecomplete-vpp-'));
    try {
      const file = path.join(folder, 'project.vpp');
      await writeFile(file, bytes);
      return readVppProject(file);
    } finally { await rm(folder, { recursive: true, force: true }); }
  }));
  ipcMain.handle('diagrams:plantuml', guarded((_event, text, file) => diagrams.plantuml(text, typeof file === 'string' ? file : '')));
  ipcMain.handle('typst:status', guarded(() => typstBridge.status()));
  ipcMain.handle('typst:compile-svg', guarded((_event, request) => typstBridge.compileSvg(request || {})));
  ipcMain.handle('typst:compile-pdf', guarded((_event, request) => typstBridge.compilePdf(request || {})));
  ipcMain.handle('code:run', guarded(async (event, language, source) => {
    const answer = await dialog.showMessageBox(windowOf(event.sender), {
      type: 'question', buttons: ['Cancel', 'Run code'], cancelId: 0, defaultId: 0,
      message: 'Run this code on your computer?',
      detail: 'Code from this document will run with your account’s access to files and programs.',
    });
    return answer.response === 1 ? runCode(language, source, rBridge) : null;
  }));
  ipcMain.handle('rbridge:status', guarded(() => rBridge.status()));
  ipcMain.handle('rbridge:eval-figure', guarded((_event, request) => rBridge.evalFigure(request || {})));
  ipcMain.handle('rbridge:eval-code', guarded((_event, request) => rBridge.evalCode(request || {})));
  ipcMain.handle('rbridge:open-studio', guarded((_event, request) => rBridge.openInStudio(request || {})));
  ipcMain.handle('rbridge:install-studio', guarded((event) => rBridge.installStudio({
    onProgress: (p) => { if (!event.sender.isDestroyed()) event.sender.send('rbridge:install-progress', p); },
  })));
  ipcMain.handle('rbridge:pick-folder', guarded(async (event, defaultPath) => {
    const startDir = typeof defaultPath === 'string' && defaultPath ? defaultPath : await files.folder();
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), {
      title: 'Choose folder for R file or workspace',
      defaultPath: startDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    return chosen.canceled ? null : chosen.filePaths[0];
  }));
  ipcMain.handle('rbridge:create-item', guarded(async (_event, request) => {
    const parentDir = request?.parentDir || await files.folder();
    const created = await rBridge.createRItem({ ...(request || {}), parentDir });
    if (created?.mode === 'workspace' && created.folderPath) {
      await files.rememberFolder(created.folderPath);
      for (const f of created.files || []) await files.remember(f);
      return { ...created, folderListing: await files.listFolder(created.folderPath) };
    }
    if (created?.filePath) await files.remember(created.filePath);
    return created;
  }));
  void officeBridge.cleanupStale?.().catch(() => {});
  void officeBridge.status().then((s) => setEuroOfficeMenuEntry(Boolean(s?.installed))).catch(() => {});
  ipcMain.handle('office:status', guarded(() => officeBridge.status()));
  ipcMain.handle('office:setup-prereqs', guarded(async (event) => {
    return officeBridge.setupPrereqs((p) => {
      if (!event.sender.isDestroyed()) event.sender.send('office:progress', p);
    });
  }));
  ipcMain.handle('office:install', guarded(async (event) => {
    const res = await officeBridge.install((p) => {
      if (!event.sender.isDestroyed()) event.sender.send('office:progress', p);
    });
    if (res?.ok) void setEuroOfficeMenuEntry(true).catch(() => {});
    return res;
  }));
  ipcMain.handle('office:uninstall', guarded(async (_event, options) => {
    const res = await officeBridge.uninstall(options || {});
    void setEuroOfficeMenuEntry(false).catch(() => {});
    return res;
  }));
  ipcMain.handle('office:open', guarded((event, request) => {
    const ownerId = event.sender.id;
    event.sender.once('destroyed', () => { void officeBridge.closeOwner(ownerId); });
    return officeBridge.openDocument({ ...(request || {}), ownerId });
  }));
  ipcMain.handle('office:template', guarded((_event, ext, lang) => officeBridge.blankTemplate(ext, lang)));
  ipcMain.handle('office:forcesave', guarded((_event, sessionId) => officeBridge.forcesave(String(sessionId || ''))));
  ipcMain.handle('office:close', guarded((_event, sessionId, options) => officeBridge.closeDocument(String(sessionId || ''), options || {})));
  const downloads = downloadRegistry();
  ipcMain.handle('files:download-url', guarded(async (event, url, streamId) => {
    const tab = event.sender.id, id = typeof streamId === 'string' && /^[\w-]{1,60}$/.test(streamId) ? streamId : null;
    const controller = id ? downloads.open(tab, id) : new AbortController();
    try {
      return await archiveDownload({
        request: options => net.request(options), url, signal: controller.signal,
        onProgress: (received, total) => { if (id && !event.sender.isDestroyed()) event.sender.send(`download:progress:${id}`, { received, total }); },
      });
    } finally { if (id) downloads.close(tab, id); }
  }));
  ipcMain.on('files:download-cancel', (event, streamId) => { if (trusted(event) && typeof streamId === 'string') downloads.cancel(event.sender.id, streamId); });
  ipcMain.handle('files:pick', guarded(async event => {
    const chosen = await dialog.showOpenDialog(windowOf(event.sender), { title: 'Add documents', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Notes, PDFs, HTML pages, text, diagrams, Office files, images and archives', extensions: OPENABLE }, { name: 'All files', extensions: ['*'] }] });
    if (chosen.canceled) return [];
    for (const file of [...chosen.filePaths].reverse()) await files.remember(file);
    return chosen.filePaths.map(file => ({ path: file, name: path.basename(file) }));
  }));
  const serverName = process.platform === 'win32' ? 'noteful.exe' : 'noteful';
  const bundled = app.isPackaged ? path.join(process.resourcesPath, serverName) : fileURLToPath(new URL(`../../target/release/${serverName}`, import.meta.url));
  const t3 = new T3CodeService();
  const ai = aiRunner({ mcpBinary: existsSync(bundled) ? bundled : null, t3, museWorkspace: path.join(app.getPath('userData'), 'muse-workspaces') });
  ipcMain.handle('t3:status', guarded(() => t3.getStatus()));
  ipcMain.handle('t3:start', guarded(() => t3.startBackend()));
  ipcMain.handle('t3:stop', guarded(() => t3.stopBackendIfOwned()));
  ipcMain.handle('t3:install', guarded((event, opts = {}) => t3.installT3Code({
    preferWsl: opts?.preferWsl !== false,
    onProgress: (p) => { if (!event.sender.isDestroyed()) event.sender.send('t3:install-progress', p); },
  })));
  let t3Closing = false;
  app.on('before-quit', (event) => {
    if (!t3.owned || t3Closing) return;
    t3Closing = true;
    event.preventDefault();
    t3.stopBackendIfOwned().catch(() => {}).finally(() => app.quit());
  });
  let stableServer = null;
  const serverReady = existsSync(bundled)
    ? stableBinary({ bundled, folder: path.join(app.getPath('userData'), 'mcp') }).then(p => { stableServer = p; }, () => { stableServer = bundled; })
    : Promise.resolve();
  const skillsDir = app.isPackaged ? path.join(process.resourcesPath, 'skills') : fileURLToPath(new URL('../../skills', import.meta.url));
  const agents = agentSetup({ tools: () => ai.tools(), server: () => stableServer, skillsDir: existsSync(skillsDir) ? skillsDir : null });
  const mcpSettingsFile = path.join(app.getPath('userData'), 'mcp-settings.json');
  ipcMain.handle('agents:status', guarded(async () => { await serverReady; return { server: stableServer, tools: await agents.status() }; }));
  ipcMain.handle('agents:connect', guarded(async (_event, id) => { await serverReady; return agents.connect(String(id)); }));
  ipcMain.handle('agents:install-skills', guarded(async (_event, id) => agents.installSkills(String(id))));
  ipcMain.handle('agents:settings', guarded(() => readMcpSettings(mcpSettingsFile)));
  ipcMain.handle('agents:set-settings', guarded((_event, patch) => writeMcpSettings(mcpSettingsFile, patch && typeof patch === 'object' ? patch : {})));

  let agentBridge = null;
  let agentRuntime = null;
  const iosSigner = createIosSigner({
    stateDir: app.getPath('userData'),
    secretStore: {
      isAvailable: () => safeStorage.isEncryptionAvailable(),
      encrypt: (str) => safeStorage.encryptString(String(str)),
      decrypt: (buf) => safeStorage.decryptString(buf),
    },
  });
  ipcMain.handle('ios-signer:status', guarded(() => iosSigner.status()));
  ipcMain.handle('ios-signer:devices', guarded(() => iosSigner.listDevices()));
  ipcMain.handle('ios-signer:fetch-ipa', guarded(() => iosSigner.fetchLatestIpa()));
  ipcMain.handle('ios-signer:refresh', guarded((_event, udid, opts = {}) => iosSigner.refreshDevice(String(udid || ''), opts && typeof opts === 'object' ? opts : {})));
  ipcMain.handle('ios-signer:install-store', guarded((_event, kind, udid, opts = {}) => iosSigner.installStoreApp(String(kind || 'sidestore'), String(udid || ''), opts && typeof opts === 'object' ? opts : {})));
  ipcMain.handle('ios-signer:two-factor', guarded((_event, code) => iosSigner.submitTwoFactor(String(code || ''))));
  ipcMain.handle('ios-signer:login', guarded((_event, appleId, password) => iosSigner.loginAppleAccount(String(appleId || ''), String(password || ''))));
  ipcMain.handle('ios-signer:save-creds', guarded(async (_event, appleId, password) => {
    const saved = await iosSigner.saveCredentials(String(appleId || ''), String(password || ''));
    return saved
      ? { ok: true, message: 'Apple ID login saved securely.' }
      : { ok: false, message: 'Enter both Apple ID and password to save.' };
  }));
  ipcMain.handle('ios-signer:clear-creds', guarded(() => iosSigner.clearSavedCredentials()));
  ipcMain.handle('ios-signer:portal-start', guarded(() => iosSigner.startWebPortal()));
  ipcMain.handle('ios-signer:portal-stop', guarded(() => iosSigner.stopWebPortal()));
  ipcMain.handle('ios-signer:altserver-start', guarded(() => iosSigner.startAltServer()));
  ipcMain.handle('ios-signer:altserver-stop', guarded(() => iosSigner.stopAltServer()));
  app.on('will-quit', () => { try { iosSigner.stopAltServer(); } catch {} });
  const importAgentRuntime = (rel) => app.isPackaged
    ? import(`./agent-runtime/${rel}`)
    : import(`../../agent-runtime/${rel}`);
  async function ensureAgentRuntime(opts = {}) {
    if (!agentRuntime || (opts.kind && opts.kind !== agentRuntime.kind)) {
      const { createAgentRuntime } = await importAgentRuntime('runtimes/index.js');
      agentRuntime = createAgentRuntime({
        kind: opts.kind || 'auto',
        workspace: opts.workspace || path.join(app.getPath('documents'), 'NoteComplete'),
        aiRunner: ai,
        distro: opts.distro || '',
      });
    }
    return agentRuntime;
  }
  ipcMain.handle('bridge:environment', guarded(async (_event, opts = {}) => {
    const rt = await ensureAgentRuntime(opts);
    return rt.getEnvironment();
  }));
  ipcMain.handle('bridge:providers', guarded(async () => {
    const rt = await ensureAgentRuntime();
    return rt.listProviders();
  }));
  ipcMain.handle('bridge:set-wsl-distro', guarded(async (_event, distro) => {
    const rt = await ensureAgentRuntime({ kind: 'wsl' });
    rt.setDistro?.(String(distro || ''));
    return rt.getEnvironment();
  }));
  ipcMain.handle('bridge:status', guarded(async () => {
    const rt = await ensureAgentRuntime();
    const env = await rt.getEnvironment();
    return {
      running: Boolean(agentBridge),
      bridgeId: agentBridge?.bridgeId || null,
      port: agentBridge?.port || 41239,
      origin: agentBridge?.origin || null,
      lanUrls: agentBridge ? agentBridge.lanUrls() : [],
      pairCode: agentBridge?.pairing?.currentCode() || null,
      devices: agentBridge ? agentBridge.pairing.listDevices() : [],
      environment: env,
    };
  }));
  ipcMain.handle('bridge:start', guarded(async (_event, opts = {}) => {
    const rt = await ensureAgentRuntime(opts);
    if (!agentBridge) {
      const [{ startAgentBridgeServer }, { createDeviceSync }] = await Promise.all([
        importAgentRuntime('api/bridge-server.js'),
        importAgentRuntime('api/device-sync.js'),
      ]);
      const deviceSync = createDeviceSync({
        notesDir: () => files.folder(),
        stateDir: app.getPath('userData'),
      });
      agentBridge = await startAgentBridgeServer({
        runtime: rt,
        port: Number(opts?.port) || 41239,
        deviceSync,
        iosSigner,
        onCodeRun: async ({ language, source } = {}) => {
          const output = await runCode(language, source, rBridge);
          return { ok: true, output: output ?? '' };
        },
        onRStatus: () => rBridge.status(),
        onREval: (req = {}) => {
          if (req?.figure || req?.mode === 'figure' || req?.width || req?.height) {
            return rBridge.evalFigure(req);
          }
          return rBridge.evalCode(req);
        },
        onOfficeStatus: () => officeBridge.status(),
        onOfficeTemplate: ({ ext = 'docx', lang = 'es-ES' } = {}) => officeBridge.blankTemplate(ext, lang),
        onOfficeConvert: typeof officeBridge.convert === 'function' ? (req) => officeBridge.convert(req) : null,
      });
    }
    const pairCode = agentBridge.pairing.currentCode() || agentBridge.pairing.createPairingCode();
    return {
      running: true,
      bridgeId: agentBridge.bridgeId,
      port: agentBridge.port,
      origin: agentBridge.origin,
      lanUrls: agentBridge.lanUrls(),
      pairCode,
      devices: agentBridge.pairing.listDevices(),
      environment: await rt.getEnvironment(),
      bluetooth: await agentBridge.bluetoothDescriptor(),
    };
  }));
  ipcMain.handle('bridge:stop', guarded(async () => {
    if (agentBridge) {
      await agentBridge.stop();
      agentBridge = null;
    }
    return { running: false };
  }));
  ipcMain.handle('bridge:pair-code', guarded(async (_event, opts = {}) => {
    if (!agentBridge) throw Error('Start the AI Harness Bridge first.');
    return agentBridge.pairing.createPairingCode(opts);
  }));
  ipcMain.handle('bridge:revoke', guarded(async (_event, deviceId) => {
    if (!agentBridge) return false;
    return agentBridge.pairing.revoke(String(deviceId));
  }));
  ipcMain.handle('bridge:bluetooth', guarded(async () => {
    if (!agentBridge) throw Error('Start the AI Harness Bridge first.');
    return agentBridge.bluetoothDescriptor();
  }));
  app.on('will-quit', () => { agentBridge?.stop?.().catch(() => {}); });
  ipcMain.handle('log:get', guarded(() => ({ on: log.on, file: log.file })));
  ipcMain.handle('log:set', guarded((_event, on) => ({ on: log.setOn(on === true), file: log.file })));
  ipcMain.handle('log:open', guarded(async event => {
    if (!existsSync(log.file)) return false;
    const win = windowOf(event.sender);
    if (win) openTab(win, log.file);
    return true;
  }));
  ipcMain.handle('ai:providers', guarded(() => ai.providers()));
  ipcMain.handle('ai:models', guarded((_event, provider, options) => ai.models(String(provider), { fresh: options?.fresh === true })));
  ipcMain.handle('ai:run', guarded((event, request) => {
    const id = typeof request?.stream === 'string' && /^[\w-]{1,40}$/.test(request.stream) ? request.stream : null;
    const { stream: _stream, ...rest } = request || {};
    const send = (channel) => (text) => { if (!event.sender.isDestroyed()) event.sender.send(channel, id, text); };
    const begun = Date.now(), what = `[NC] ai ${rest.provider || '?'}${rest.model ? '/' + rest.model : ''} tag=${rest.tag || '-'} tab ${event.sender.id}`;
    log.write(`${what} start prompt=${String(rest.prompt || '').length} chars images=${(rest.images || []).length}`);
    return ai.run(event.sender.id, rest, id ? send('ai:delta') : null, id ? send('ai:activity') : null).then(
      (out) => { log.write(`${what} done in ${Math.round((Date.now() - begun) / 1000)} s, ${String(out?.text ?? out ?? '').length} chars`); return out; },
      (error) => { log.write(`${what} failed in ${Math.round((Date.now() - begun) / 1000)} s: ${error?.message}`); throw error; });
  }));
  ipcMain.on('ai:cancel', (event, tag) => { if (trusted(event)) ai.cancel(event.sender.id, typeof tag === 'string' ? tag : ''); });
  const asr = transcriber({ tools: () => ai.tools() });
  tabGone = id => { ai.cancel(id); asr.cancel(id); downloads.cancelTab(id); };
  ipcMain.handle('asr:backends', guarded(() => asr.backends()));
  ipcMain.handle('asr:run', guarded((event, request) => asr.run(event.sender.id, request, (done, total, segments, skipped) => {
    if (!event.sender.isDestroyed()) event.sender.send('asr:progress', { done, total, segments, skipped });
  })));
  ipcMain.on('asr:cancel', event => { if (trusted(event)) asr.cancel(event.sender.id); });
  ipcMain.handle('windows:new', guarded(() => { createWindow(); }));
  const updates = updater({ app, stateFile: path.join(app.getPath('userData'), 'updates.json') });
  let opening = null, openedAt = 0, downloaded = null;
  async function checkRelease(manual) {
    const settings = await updates.settings();
    const activeVersion = [reader?.version, desktopUp?.version, app.getVersion()]
      .filter(Boolean)
      .sort((a, b) => (newer(a, b) ? -1 : newer(b, a) ? 1 : 0))[0] || app.getVersion();
    if ((reader || desktopUp) && (manual || settings.checkOnOpen)) {
      const [readerVer, desktopVer] = await Promise.all([
        reader ? reader.check().catch(error => { log.write?.(`reader update: ${error.message}`); return null; }) : null,
        desktopUp ? desktopUp.check().catch(error => { log.write?.(`desktop update: ${error.message}`); return null; }) : null,
      ]);
      const version = readerVer && desktopVer
        ? (newer(desktopVer, readerVer) ? desktopVer : readerVer)
        : (readerVer || desktopVer);
      if (version) return { current: activeVersion, version, install: 'reader' };
    }
    const result = await updates.check({ manual });
    if (reader || desktopUp) {
      result.current = activeVersion;
      if (result.version && !newer(result.version, activeVersion)) return { current: activeVersion };
    }
    if (result.install !== 'download' || result.skipped) return result;
    try {
      const file = await updates.install();
      downloaded = file;
      return { ...result, version: file.version, install: 'downloaded' };
    } catch (error) {
      return { ...result, install: 'page', error: error.message };
    }
  }
  ipcMain.handle('update:check', guarded(async (_event, manual) => {
    try {
      if (manual) return await checkRelease(true);
      if (!opening || Date.now() - openedAt > 60_000) {
        openedAt = Date.now();
        opening = checkRelease(false);
      }
      return await opening;
    } catch (error) { return { current: app.getVersion(), error: error.message }; }
  }));
  ipcMain.handle('update:reveal', guarded((_event, version) => {
    if (!downloaded || version !== downloaded.version || !existsSync(downloaded.path)) throw Error('Check for updates again to locate this installer.');
    shell.showItemInFolder(downloaded.path);
  }));
  ipcMain.handle('update:install', guarded(event => updates.install(p => { if (!event.sender.isDestroyed()) event.sender.send('update:progress', p); })));
  const branches = branchBuilder({ app, stateFile: path.join(app.getPath('userData'), 'branch-build.json') });
  const toReaders = (channel, value) => { for (const view of views.values()) if (!view.webContents.isDestroyed()) view.webContents.send(channel, value); };
  ipcMain.handle('update:stable', guarded(() => updates.stable()));
  ipcMain.handle('branch:info', guarded(() => branches.info()));
  ipcMain.handle('branch:list', guarded(() => branches.branches()));
  ipcMain.handle('branch:status', guarded((_event, name) => branches.status(String(name ?? ''))));
  ipcMain.handle('branch:missing', guarded(() => branches.missing()));
  ipcMain.handle('branch:build', guarded(async (_event, name) => {
    const lines = [];
    let flush = null;
    const onLine = (line) => {
      lines.push(String(line).slice(0, 400));
      flush ??= setTimeout(() => { flush = null; toReaders('branch:line', lines.splice(0)); }, 100);
    };
    try {
      return await branches.build(String(name ?? ''), { onLine, onStep: (step) => toReaders('branch:step', String(step)) });
    } finally {
      clearTimeout(flush);
      if (lines.length) toReaders('branch:line', lines.splice(0));
    }
  }));
  ipcMain.handle('branch:cancel', guarded(() => branches.cancel()));
  ipcMain.handle('branch:log', guarded(async () => { const err = await shell.openPath(branches.logFile); return !err; }));
  app.on('will-quit', () => { branches.cancel(); sendBridge?.stop().catch(() => {}); });
  ipcMain.handle('update:skip', guarded(async (_event, version) => { await updates.skip(String(version)); opening = null; }));
  ipcMain.handle('update:settings', guarded(async () => ({ ...await updates.settings(), current: reader?.version || app.getVersion() })));
  ipcMain.handle('update:check-on-open', guarded(async (_event, on) => { await updates.setCheckOnOpen(on); opening = null; }));
  ipcMain.handle('update:page', guarded((_event, url) => shell.openExternal(/^https:\/\/github\.com\/Emefedez\/NoteComplete\/releases\/[\w./-]+$/.test(String(url)) ? String(url) : 'https://github.com/Emefedez/NoteComplete/releases')));
  ipcMain.handle('update:restart', guarded(async () => {
    updating = true;
    const open = await collectSession([...windows.values()], true);
    await saveSession(sessionFile(), open).catch((error) => log.write?.(`session: ${error.message}`));
    updates.restart();
  }));
  ipcMain.handle('session:take', guarded(event => {
    const state = restorePending.get(event.sender.id) ?? null;
    restorePending.delete(event.sender.id);
    return state;
  }));
  ipcMain.handle('session:last', guarded(() => ({ count: lastCount() })));
  ipcMain.handle('session:restore-last', guarded(event => {
    const session = lastDocuments;
    if (!session) return { ok: false };
    const count = lastCount();
    setLastDocuments(null);
    restoreDocuments(session, windowOf(event.sender), event.sender.id);
    return { ok: true, count };
  }));
  ipcMain.handle('session:dismiss-last', guarded(() => { setLastDocuments(null); }));
  app.on('before-quit', (event) => {
    if (collectingQuit || updating) return;
    if (!windows.size) return;
    event.preventDefault();
    collectingQuit = true;
    collectSession([...windows.values()], true).then((collected) => rememberClosedDocuments(collected)).catch(() => {}).finally(() => app.quit());
  });
  ipcMain.handle('windows:list', guarded(event => tabs.all().map(t => ({ id: t.id, title: t.title, current: t.id === event.sender.id }))));
  ipcMain.handle('windows:focus', guarded((_event, id) => {
    const win = windows.get(tabs.windowOf(id));
    if (!win) return false;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    activate(win, id);
    return true;
  }));
  ipcMain.handle('tabs:list', guarded(event => tabs.list(tabs.windowOf(event.sender.id)).map(t => ({ ...t, current: t.id === event.sender.id }))));
  ipcMain.handle('tabs:new', guarded((event, filePath, options) => {
    const win = windowOf(event.sender);
    if (!win) return;
    const trimmed = typeof filePath === 'string' ? filePath.trim() : '';
    const target = trimmed && path.isAbsolute(trimmed) && existsSync(trimmed) ? trimmed : null;
    openTab(win, target, null, { background: options?.background === true });
  }));
  ipcMain.handle('tabs:activate', guarded((event, id) => { const win = windowOf(event.sender); if (win && tabs.windowOf(id) === win.id) activate(win, id); }));
  ipcMain.handle('tabs:close', guarded((event, id) => { if (tabs.windowOf(id) === tabs.windowOf(event.sender.id)) requestClose(id); }));
  ipcMain.handle('tabs:close-self', guarded(event => closeTab(event.sender.id)));
  ipcMain.handle('collab:start', guarded(async (event, options = {}) => {
    const owner = event.sender.id;
    if (sharing && sharing.owner !== owner) throw Error('Another tab is already sharing. Stop sharing there first.');
    if (!sharing) {
      const notes = ['edit', 'view'].includes(options.notes) ? options.notes : null;
      const server = await (await collabServer()).startServer({
        root, notes,
        onEnded: (result) => {
          const contents = views.get(owner)?.webContents;
          if (contents && !contents.isDestroyed()) contents.send('collab:ended', { reason: result.reason });
          const done = sharing?.closed;
          sharing = null;
          done?.();
        },
      });
      sharing = { owner, server };
      sharing.firewall = await (await collabServer()).firewallHint(server.port).catch(() => null);
    }
    return sharingInfo(sharing.server);
  }));
  const sharingInfo = (server) => ({ hostUrl: server.hostUrl, hostToken: server.hostToken, guestLink: server.guestLink, tabletLink: server.tabletLink(), sendLink: server.sendLink(), onlineSendLink: server.onlineSendLink, address: server.address, addresses: server.addresses, port: server.port, onlineLink: server.onlineLink, onlineTabletLink: server.onlineTabletLink, online: server.online, firewall: sharing?.firewall || null, ...server.code() });
  ipcMain.handle('collab:address', guarded((event, address) => {
    if (sharing?.owner !== event.sender.id) return null;
    sharing.server.useAddress(String(address));
    return sharingInfo(sharing.server);
  }));
  ipcMain.handle('collab:online', guarded(async (event, on) => {
    if (sharing?.owner !== event.sender.id) return null;
    const { server } = sharing, sender = event.sender;
    if (!on) { server.stopOnline(); return sharingInfo(server); }
    await server.goOnline({
      dir: path.join(app.getPath('userData'), 'bin'),
      progress: (p) => { if (!sender.isDestroyed()) sender.send('collab:online-progress', p); },
      onExit: () => { if (!sender.isDestroyed()) sender.send('collab:online-ended'); },
    });
    return sharingInfo(server);
  }));
  ipcMain.handle('collab:stop', guarded(async (event) => {
    if (sharing?.owner !== event.sender.id) return;
    await endSharing();
    await sharing?.server.stop();
    sharing = null;
  }));
  ipcMain.handle('collab:info', guarded((event) => (sharing?.owner === event.sender.id ? { tabletLink: sharing.server.tabletLink(), sendLink: sharing.server.sendLink(), onlineSendLink: sharing.server.onlineSendLink, address: sharing.server.address, ...sharing.server.code() } : null)));
  ipcMain.handle('collab:share-file', guarded(async (event, options = {}) => {
    const owner = event.sender.id;
    if (sharing && sharing.owner !== owner) throw Error('Another tab is already sharing. Stop sharing there first.');
    if (!sharing) {
      const server = await (await collabServer()).startServer({
        root, notes: null,
        onEnded: (result) => {
          const contents = views.get(owner)?.webContents;
          if (contents && !contents.isDestroyed()) contents.send('collab:ended', { reason: result.reason });
          const done = sharing?.closed;
          sharing = null;
          done?.();
        },
      });
      sharing = { owner, server };
      sharing.firewall = await (await collabServer()).firewallHint(server.port).catch(() => null);
    }
    const shared = sharing.server.shareFile({ name: options.name, mime: options.mime, bytes: options.bytes });
    return { ...shared, ...sharingInfo(sharing.server) };
  }));
  ipcMain.handle('collab:share-links', guarded((event, id) => {
    if (sharing?.owner !== event.sender.id) return null;
    const links = sharing.server.shareLinks(id);
    return links ? { ...links, ...sharingInfo(sharing.server) } : null;
  }));
  ipcMain.handle('collab:unshare-file', guarded((event, id) => (sharing?.owner === event.sender.id ? sharing.server.unshareFile(id) : false)));
  ipcMain.handle('collab:minimize', guarded((event) => windowOf(event.sender)?.minimize()));
  ipcMain.handle('ui:zoom', guarded((_event, step) => setUiZoom([-1, 0, 1].includes(step) ? step : 0)));
  ipcMain.handle('tabs:detach', guarded((event, id, point = null) => tabs.windowOf(id) === tabs.windowOf(event.sender.id) && detachTab(id, point)));
  nativeTheme.on('updated', () => {
    for (const win of windows.values()) win.setBackgroundColor(backdrop());
    for (const view of views.values()) view.setBackgroundColor(backdrop());
  });
  ipcMain.handle('tabs:move', guarded((event, id, index) => {
    const win = windowOf(event.sender);
    if (win && tabs.windowOf(id) === win.id && tabs.move(id, index)) broadcast(win);
  }));
  ipcMain.handle('tabs:busy', guarded((event, busy) => {
    if (!event.sender.isDestroyed()) event.sender.setBackgroundThrottling(busy !== true);
  }));
  ipcMain.handle('tabs:update', guarded((event, state = {}) => {
    const win = windowOf(event.sender);
    if (win && tabs.update(event.sender.id, { title: state.title, dirty: state.dirty })) broadcast(win);
  }));
  await loadDriveSession();
  await loadDropboxSession();
  ipcMain.handle('drive:session', async event => {
    if (!trusted(event)) return null;
    if (!currentDriveSession().read && driveSession.read?.refreshToken) await refreshDriveKind('read').catch(() => {});
    return currentDriveSession();
  });
  ipcMain.handle('drive:refresh', async (event, options = {}) => {
    if (!trusted(event)) throw Error('Unexpected authentication origin.');
    const kind = options?.write === true ? 'write' : 'read';
    return refreshDriveKind(kind, { force: options?.force === true });
  });
  ipcMain.on('drive:forget', event => { if (trusted(event)) { driveSession.read = driveSession.write = null; void saveDriveSession(); sendDriveSession(); } });
  ipcMain.on('drive:cancel', event => { if (trusted(event)) pendingAuth.get(event.sender.id)?.abort(); });
  ipcMain.handle('drive:sign-in', async (event, options = {}) => {
    if (!trusted(event)) throw Error('Unexpected authentication origin.');
    const kind = options?.write === true ? 'write' : 'read';
    if (options?.silent === true) return refreshDriveKind(kind);
    if (pendingAuth.has(event.sender.id)) throw Error('Finish the current Google sign-in first.');
    const abort = new AbortController(), sender = event.sender;
    pendingAuth.set(sender.id, abort);
    const cancelled = () => abort.abort();
    sender.once('destroyed', cancelled);
    try {
      const saved = path.join(app.getPath('userData'), 'google-desktop-client.json');
      let config = await readDesktopCredentials();
      if (!config) {
        const chosen = await dialog.showOpenDialog(windowOf(sender), { title: 'Choose Google Desktop OAuth client JSON', filters: [{ name: 'Google OAuth client', extensions: ['json'] }], properties: ['openFile'] });
        if (chosen.canceled) throw Error('Google sign-in cancelled.');
        const value = JSON.parse(await readFile(chosen.filePaths[0], 'utf8'));
        config = desktopCredentials(value);
        await writeFile(saved, JSON.stringify({ installed: { client_id: config.clientId, client_secret: config.clientSecret } }), { mode: 0o600 });
      }
      let refreshToken = '';
      const token = await desktopSignIn({ credentials: config, signal: abort.signal, openExternal: url => shell.openExternal(url), write: options?.write === true, onRefreshToken: rt => { refreshToken = rt; } });
      shareDriveSession(kind, token, refreshToken);
      return token;
    } finally { pendingAuth.delete(sender.id); sender.removeListener('destroyed', cancelled); }
  });
  ipcMain.handle('dropbox:session', async event => {
    if (!trusted(event)) return null;
    if (!currentDropboxSession() && dropboxSession?.refreshToken && dropboxSession?.appKey) await refreshDropboxSession().catch(() => {});
    return currentDropboxSession();
  });
  ipcMain.handle('dropbox:refresh', async (event, options = {}) => {
    if (!trusted(event)) throw Error('Unexpected authentication origin.');
    return refreshDropboxSession({ force: options?.force === true });
  });
  ipcMain.on('dropbox:forget', event => { if (trusted(event)) { dropboxSession = null; void saveDropboxSession(); sendDropboxSession(); } });
  ipcMain.on('dropbox:cancel', event => { if (trusted(event)) pendingDropboxAuth.get(event.sender.id)?.abort(); });
  ipcMain.handle('dropbox:sign-in', async (event, options = {}) => {
    if (!trusted(event)) throw Error('Unexpected authentication origin.');
    if (pendingDropboxAuth.has(event.sender.id)) throw Error('Finish the current Dropbox sign-in first.');
    const abort = new AbortController(), sender = event.sender;
    pendingDropboxAuth.set(sender.id, abort);
    const cancelled = () => abort.abort();
    sender.once('destroyed', cancelled);
    try {
      let refreshToken = '';
      const appKey = String(options?.appKey || '').trim();
      const token = await dropboxDesktopSignIn({ appKey, signal: abort.signal, openExternal: url => shell.openExternal(url), onRefreshToken: rt => { refreshToken = rt; } });
      shareDropboxSession(token, refreshToken, appKey);
      return token;
    } finally { pendingDropboxAuth.delete(sender.id); sender.removeListener('destroyed', cancelled); }
  });
  const moodleCredsFile = path.join(app.getPath('userData'), 'moodle-creds.json');
  async function readMoodleCreds() {
    try {
      const raw = await readFile(moodleCredsFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed?.encrypted && safeStorage?.isEncryptionAvailable?.()) {
        return JSON.parse(safeStorage.decryptString(Buffer.from(parsed.encrypted, 'base64')));
      }
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch { return {}; }
  }
  async function writeMoodleCreds(map) {
    const serialized = JSON.stringify(map || {});
    const payload = safeStorage?.isEncryptionAvailable?.()
      ? JSON.stringify({ encrypted: safeStorage.encryptString(serialized).toString('base64') })
      : serialized;
    await writeFile(moodleCredsFile, payload, { mode: 0o600 });
  }
  const moodle = createMoodleService({
    sessionFile: path.join(app.getPath('userData'), 'moodle-session.json'),
    safeStorage,
    clearSsoCookies: async () => {
      const ses = session.fromPartition('persist:moodle');
      await ses.clearStorageData({ storages: ['cookies'] });
    },
    openSsoWindow: ({ baseUrl, ssoUrl, mobileLaunchUrl = '', label }) => new Promise((resolve, reject) => {
      const baseOrigin = new URL(baseUrl).origin;
      const win = new BrowserWindow({
        width: 920,
        height: 740,
        title: `Sign in to ${label || 'Moodle'}`,
        icon: windowIcon,
        autoHideMenuBar: true,
        webPreferences: {
          partition: 'persist:moodle',
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
        },
      });
      let settled = false;
      let pendingCred = null;
      let triedMobileFallback = false;
      const finish = (err, val) => {
        if (settled) return;
        settled = true;
        if (!win.isDestroyed()) win.close();
        if (err) reject(err);
        else resolve(val);
      };
      const savePendingCred = async () => {
        if (pendingCred && !pendingCred.forget && pendingCred.remember && pendingCred.username && pendingCred.password) {
          const map = await readMoodleCreds();
          map[baseOrigin] = { username: pendingCred.username, password: pendingCred.password, savedAt: Date.now() };
          await writeMoodleCreds(map).catch(() => {});
        }
      };
      const handleMobileRedirect = async (targetUrl) => {
        const parsed = parseMobileTokenUrl(targetUrl);
        if (!parsed?.token || settled) return false;
        await savePendingCred();
        let cookieStr = '';
        try {
          const cookies = await win.webContents.session.cookies.get({ url: baseUrl });
          cookieStr = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
        } catch {   }
        finish(null, { token: parsed.token, privateToken: parsed.privateToken || '', cookies: cookieStr, sesskey: '', userName: '', userId: 0 });
        return true;
      };
      win.webContents.on('console-message', (e, _level, legacyMessage) => {
        const message = typeof legacyMessage === 'string' ? legacyMessage : (typeof e?.message === 'string' ? e.message : '');
        if (!message) return;
        if (message === '__NC_SSO_FORGET__') {
          pendingCred = { forget: true };
          readMoodleCreds().then((m) => { delete m[baseOrigin]; return writeMoodleCreds(m); }).catch(() => {});
          return;
        }
        if (message.startsWith('__NC_SSO_CRED__:')) {
          try { pendingCred = JSON.parse(message.slice('__NC_SSO_CRED__:'.length)); } catch {   }
        }
      });
      const injectAutofillAndSaveBar = async () => {
        if (settled || win.isDestroyed()) return;
        const allCreds = await readMoodleCreds();
        const saved = allCreds[baseOrigin] || null;
        await win.webContents.executeJavaScript(`(() => {
          const passEl = document.querySelector('input[type="password"]');
          if (!passEl || document.getElementById('__ncSsoBar')) return;
          const form = passEl.form || passEl.closest('form') || document;
          const userEl = form.querySelector('input[type="text"], input[type="email"], input[name*="user" i], input[id*="user" i], input:not([type])');
          const saved = ${JSON.stringify(saved ? { username: saved.username || '', password: saved.password || '' } : null)};
          const setVal = (el, val) => {
            if (!el || !val) return;
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
            if (setter) setter.call(el, val);
            else el.value = val;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          if (saved && saved.username && saved.password) {
            setVal(userEl, saved.username);
            setVal(passEl, saved.password);
          }
          const bar = document.createElement('div');
          bar.id = '__ncSsoBar';
          bar.style.cssText = 'position:sticky;top:0;z-index:2147483647;display:flex;align-items:center;gap:10px;padding:7px 14px;background:#1e293b;color:#f8fafc;font:13px/1.3 system-ui,sans-serif;border-bottom:1px solid #334155;';
          bar.innerHTML = '<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin:0;"><input id="__ncSsoRemember" type="checkbox" checked /><span>Remember login in NoteComplete (encrypted)</span></label>';
          if (saved) {
            const note = document.createElement('span');
            note.style.cssText = 'opacity:.8;font-size:12px;';
            note.textContent = 'Autofilled saved credentials';
            const forget = document.createElement('button');
            forget.type = 'button';
            forget.textContent = 'Forget saved';
            forget.style.cssText = 'margin-left:auto;padding:3px 9px;border-radius:6px;border:1px solid #475569;background:#334155;color:#f8fafc;cursor:pointer;font-size:12px;';
            forget.onclick = () => {
              console.debug('__NC_SSO_FORGET__');
              if (userEl) setVal(userEl, '');
              setVal(passEl, '');
              note.textContent = 'Saved login removed';
              forget.remove();
            };
            bar.append(note, forget);
          }
          document.body?.prepend(bar);
          const emit = () => {
            const remember = Boolean(document.getElementById('__ncSsoRemember')?.checked);
            console.debug('__NC_SSO_CRED__:' + JSON.stringify({
              remember,
              username: userEl ? String(userEl.value || '') : '',
              password: String(passEl.value || ''),
            }));
          };
          userEl?.addEventListener('input', emit);
          passEl.addEventListener('input', emit);
          document.getElementById('__ncSsoRemember')?.addEventListener('change', emit);
          if (form && form.addEventListener) form.addEventListener('submit', emit, true);
        })()`, true).catch(() => {});
      };
      const checkLoggedIn = async () => {
        if (settled || win.isDestroyed()) return;
        const curUrl = win.webContents.getURL();
        let u;
        try { u = new URL(curUrl); } catch { return; }
        if (u.origin !== baseOrigin || /\/(login|auth\/saml2)\//i.test(u.pathname)) {
          void injectAutofillAndSaveBar();
          return;
        }
        try {
          const info = await win.webContents.executeJavaScript(`(() => {
            const sesskey = (window.M && window.M.cfg && window.M.cfg.sesskey) || '';
            const bodyNotLoggedIn = Boolean(document.body && document.body.classList && document.body.classList.contains('notloggedin'));
            const hasLogout = Boolean(document.querySelector('a[href*="/login/logout.php"]'));
            const userEl = document.querySelector('.usertext, .usermenu .userbutton, [data-userid]');
            const userName = userEl ? (userEl.textContent || '').trim().slice(0, 80) : '';
            const userId = Number(document.querySelector('[data-userid]')?.getAttribute('data-userid') || (window.M && window.M.cfg && window.M.cfg.userId) || 0);
            const hasUserMenu = Boolean(document.querySelector('.usertext, .usermenu .userbutton, .usermenu .avatar'));
            const isLoggedIn = !bodyNotLoggedIn && (hasLogout || userId > 1 || (hasUserMenu && /\\/(my|course|user)/i.test(location.pathname)));
            return { sesskey, userName, userId, isLoggedIn };
          })()`, true);
          if (!info?.isLoggedIn) {
            void injectAutofillAndSaveBar();
            return;
          }
          const cookies = await win.webContents.session.cookies.get({ url: baseUrl });
          const hasMoodleCookie = cookies.some((c) => /moodlesession/i.test(c.name) && c.value);
          if (hasMoodleCookie && (info?.sesskey || /\/(my|course|user)/i.test(u.pathname))) {
            await savePendingCred();
            const cookieStr = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
            finish(null, { cookies: cookieStr, sesskey: info?.sesskey || '', userName: info?.userName || '', userId: info?.userId || 0 });
          }
        } catch {   }
      };
      win.webContents.on('will-redirect', (event, targetUrl) => {
        if (/^moodlemobile:\/\//i.test(String(targetUrl || ''))) {
          event.preventDefault();
          void handleMobileRedirect(targetUrl);
        }
      });
      win.webContents.on('will-navigate', (event, targetUrl) => {
        if (/^moodlemobile:\/\//i.test(String(targetUrl || ''))) {
          event.preventDefault();
          void handleMobileRedirect(targetUrl);
        }
      });
      win.webContents.on('did-fail-load', (_event, _code, _desc, validatedUrl) => {
        if (/^moodlemobile:\/\//i.test(String(validatedUrl || ''))) {
          void handleMobileRedirect(validatedUrl);
          return;
        }
        if (mobileLaunchUrl && !triedMobileFallback && String(validatedUrl || '').includes('/admin/tool/mobile/launch.php')) {
          triedMobileFallback = true;
          win.loadURL(ssoUrl).catch((e) => finish(e));
        }
      });
      win.webContents.on('did-finish-load', checkLoggedIn);
      win.webContents.on('did-navigate', checkLoggedIn);
      win.on('closed', () => finish(Error('Moodle sign-in window was closed before completing login.')));
      win.loadURL(mobileLaunchUrl || ssoUrl).catch((e) => {
        if (mobileLaunchUrl && !triedMobileFallback) {
          triedMobileFallback = true;
          win.loadURL(ssoUrl).catch((err) => finish(err));
        } else {
          finish(e);
        }
      });
    }),
  });
  ipcMain.handle('moodle:presets', guarded(() => moodle.presets()));
  ipcMain.handle('moodle:session', guarded(() => moodle.getSession()));
  ipcMain.handle('moodle:sign-in', guarded((_event, opts) => moodle.signIn(opts || {})));
  ipcMain.handle('moodle:disconnect', guarded(() => moodle.disconnect()));
  ipcMain.handle('moodle:courses', guarded(() => moodle.listCourses()));
  ipcMain.handle('moodle:course-contents', guarded((_event, courseId) => moodle.getCourseContents(courseId)));
  ipcMain.handle('moodle:folder-files', guarded((_event, folderUrl) => moodle.getFolderFiles(String(folderUrl || ''))));
  ipcMain.handle('moodle:download', guarded((_event, url, name) => moodle.downloadFile(String(url || ''), String(name || 'document'))));
  ipcMain.handle('moodle:image', guarded((_event, url) => moodle.fetchImageDataUrl(String(url || ''))));
  ipcMain.handle('moodle:deadlines', guarded((_event, opts) => moodle.getUpcomingDeadlines(opts || {})));
  ipcMain.handle('moodle:grades', guarded((_event, courseId) => moodle.getGrades(courseId)));
  ipcMain.handle('moodle:announcements', guarded((_event, courseId) => moodle.getAnnouncements(courseId)));
  ipcMain.handle('moodle:mcp-config', guarded(() => moodle.getMcpConfig()));
  ipcMain.handle('moodle:open-external', guarded((_event, url) => {
    const raw = String(url || '').trim();
    if (!/^https?:\/\//i.test(raw)) throw Error('Invalid Moodle URL.');
    return shell.openExternal(raw);
  }));
  ipcMain.handle('apple-notes:detect-mac', guarded(() => detectMacAppleNotesDb()));
  ipcMain.handle('apple-notes:import-mac', guarded(async () => {
    const det = await detectMacAppleNotesDb();
    if (!det.available) throw Error('Apple Notes database not found on this Mac (check Full Disk Access permissions).');
    return readAppleNotesSqlite(det.path);
  }));
  ipcMain.handle('apple-notes:pick-sqlite', guarded(async (event) => {
    const win = windowOf(event.sender);
    const chosen = await dialog.showOpenDialog(win, {
      title: 'Select Apple Notes NoteStore.sqlite',
      properties: ['openFile'],
      filters: [{ name: 'Apple Notes SQLite (NoteStore.sqlite)', extensions: ['sqlite', 'sqlite3', 'db'] }, { name: 'All files', extensions: ['*'] }],
    });
    if (chosen.canceled || !chosen.filePaths?.[0]) return null;
    return readAppleNotesSqlite(chosen.filePaths[0]);
  }));
  ipcMain.handle('apple-notes:import-link', guarded(async (event, url) => {
    const win = windowOf(event.sender);
    return importAppleNoteFromUrl({ BrowserWindow, url: String(url || ''), parent: win });
  }));
  ipcMain.handle('google-docs:download-link', guarded(async (_event, { url, format } = {}) => (
    downloadGoogleDocFromLink({ url: String(url || ''), format: String(format || 'auto') })
  )));
  started = true;
  sendBridge?.start();
  const launchedEuroOffice = process.argv.includes('--euro-office');
  const [restored, previous] = await Promise.all([
    takeSession(sessionFile()).catch(() => null),
    readLastDocuments(lastDocumentsFile()).catch(() => null),
  ]);
  lastDocuments = previous;
  if (restored) setLastDocuments(null);
  const initialFiles = launchQueue.splice(0);
  if (restored) {
    restored.windows.forEach((w, i) => {
      const win = createWindow({ tab: false });
      const ids = w.tabs.map((state) => { openTab(win, null, state); return tabs.list(win.id).at(-1)?.id; });
      if (!ids.length) openTab(win);
      if (i === 0) for (const file of initialFiles) openTab(win, file);
      if (ids[w.active] != null) activate(win, ids[w.active]);
    });
  } else createWindow({ files: initialFiles });
  if (launchedEuroOffice && !initialFiles.length) openEuroOfficeLauncher();
  app.on('activate', () => { if (!windows.size) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
