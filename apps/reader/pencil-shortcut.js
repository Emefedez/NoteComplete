const key = 'notecomplete-pencil-shortcut';
const tokenPattern = /^[a-f0-9]{32}$/;
export const SHORTCUT_ICLOUD_URL = '';
export const SHORTCUT_FILE_NAME = 'NoteComplete Quick Menu.shortcut';
export const SHORTCUT_ACTIONS = ['Get Contents of URL', 'URL: the copied shortcut URL', 'Method: POST'];
const endpoint = (token) => new URL(`./pen-shortcut/${token}`, location.href).href;

export function isStandalone({ matchMedia, navigator: nav } = {}) {
  try { if (nav?.standalone === true) return true; } catch {}
  try { return !!matchMedia?.('(display-mode: standalone)')?.matches; } catch { return false; }
}

// 'icloud' opens a pre-signed share link; 'share' uses the share sheet with a file; otherwise 'download'.
export function shareMethod({ icloudUrl = '', nav, file } = {}) {
  if (/^https:\/\/www\.icloud\.com\/shortcuts\//.test(icloudUrl)) return 'icloud';
  try { if (file && typeof nav?.share === 'function' && nav.canShare?.({ files: [file] })) return 'share'; } catch {}
  return 'download';
}

export function shortcutPlist(url) {
  const escaped = url.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>WFWorkflowMinimumClientVersion</key><integer>900</integer>
  <key>WFWorkflowInputContentItemClasses</key><array/>
  <key>WFWorkflowTypes</key><array/>
  <key>WFWorkflowIcon</key>
  <dict>
    <key>WFWorkflowIconStartColor</key><integer>946986751</integer>
    <key>WFWorkflowIconGlyphNumber</key><integer>59728</integer>
  </dict>
  <key>WFWorkflowActions</key>
  <array>
    <dict>
      <key>WFWorkflowActionIdentifier</key><string>is.workflow.actions.downloadurl</string>
      <key>WFWorkflowActionParameters</key>
      <dict>
        <key>WFURL</key><string>${escaped}</string>
        <key>WFHTTPMethod</key><string>POST</string>
        <key>WFHTTPBodyType</key><string>JSON</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
}

export function pencilShortcut({ dialog, toggle, address, copy, template, status, openMenu, share, openApp, hint, icloudUrl = SHORTCUT_ICLOUD_URL }) {
  let reachable = false, token = '', stream = null, pendingUntil = 0, checking = false, lastMessage = '';
  const views = new Set();
  try { token = localStorage.getItem(key) || ''; } catch {}
  if (!tokenPattern.test(token)) token = '';

  function hintText() {
    const where = isStandalone({ matchMedia: globalThis.matchMedia?.bind(globalThis), navigator }) ? 'installed app' : 'browser tab';
    return `Status: ${reachable ? 'ready' : 'not reachable right now'}. Keep NoteComplete open in this ${where} (it can stay in the background briefly; reopen it if status says not reachable). To add the shortcut in Shortcuts: tap “Add to Shortcuts”. iOS only imports Apple-signed files, so if it refuses, tap “Open Shortcuts app” and add: ${SHORTCUT_ACTIONS.join(' → ')}, name it “NoteComplete Quick Menu”, then choose it in Settings → Apple Pencil.`;
  }

  function syncView(v) {
    v.address.value = token ? endpoint(token) : '';
    v.address.parentElement.hidden = !token;
    v.copy.hidden = !token;
    v.template.hidden = false;
    if (v.share) v.share.hidden = false;
    if (v.openApp) v.openApp.hidden = false;
    if (v.hint) v.hint.textContent = token ? hintText() : '';
    v.toggle.textContent = token ? 'Turn off quick menu' : 'Turn on quick menu';
    v.toggle.disabled = checking;
    v.status.textContent = lastMessage;
  }

  function update(message) {
    lastMessage = message;
    for (const v of views) {
      if (v.toggle.isConnected === false && v !== primary) { views.delete(v); continue; }
      syncView(v);
    }
  }

  function connect() {
    stream?.close();
    const source = new EventSource(endpoint(token));
    stream = source;
    source.onopen = () => { if (stream === source) { reachable = true; update('Ready. The shortcut can open the quick menu in this app.'); } };
    source.onerror = () => { if (stream === source) { reachable = false; update('Connection interrupted. Reconnecting…'); } };
    source.addEventListener('open-menu', () => {
      if (stream !== source) return;
      if (document.visibilityState === 'visible') openMenu();
      else pendingUntil = performance.now() + 5000;
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (token && (!stream || stream.readyState === 2)) connect();
    if (performance.now() < pendingUntil) openMenu();
    pendingUntil = 0;
  });

  async function enable() {
    checking = true;
    update('Checking this reader server…');
    try {
      if (!/^https?:$/.test(location.protocol)) throw Error('Unsupported address');
      const next = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      const response = await fetch(endpoint(next), { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (response.status !== 204 || response.headers.get('X-NoteComplete-Shortcut') !== 'open-menu') throw Error('Relay unavailable');
      token = next;
      reachable = false;
      try { localStorage.setItem(key, token); } catch {}
      checking = false;
      update('Connecting…');
      connect();
    } catch {
      checking = false;
      update('This reader has no shortcut relay. Open NoteComplete from a NoteComplete Desktop tablet link or a self-hosted reader (the installed app must be installed from that address).');
    }
  }

  function handleToggle() {
    if (!token) return enable();
    stream?.close();
    stream = null;
    pendingUntil = 0;
    token = '';
    reachable = false;
    try { localStorage.removeItem(key); } catch {}
    update('Disconnected.');
  }

  async function handleCopy(v) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(v.address.value);
      else {
        v.address.select();
        if (!document.execCommand('copy')) throw Error('Clipboard unavailable');
      }
      update('Shortcut URL copied.');
    } catch {
      v.address.select();
      update('Use Copy to copy the selected URL.');
    }
  }

  function currentShortcutUrl(v) {
    return v.address.value || endpoint(token || 'REPLACE_WITH_TOKEN');
  }

  function handleTemplate(v, name = SHORTCUT_FILE_NAME) {
    const url = URL.createObjectURL(new Blob([shortcutPlist(currentShortcutUrl(v))], { type: 'application/octet-stream' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    update(token
      ? 'Shortcut file downloaded. Open it in Files or Shortcuts (sign on Mac if iOS refuses unsigned shortcuts).'
      : 'Shortcut file downloaded. Turn on quick menu on a NoteComplete Desktop link / self-hosted reader to get your live URL.');
  }

  async function handleShare(v) {
    const file = new File([shortcutPlist(currentShortcutUrl(v))], SHORTCUT_FILE_NAME, { type: 'application/octet-stream' });
    const how = shareMethod({ icloudUrl, nav: navigator, file });
    if (how === 'icloud') { window.open(icloudUrl, '_blank', 'noopener'); update('Opening the pre-signed shortcut in Shortcuts…'); return; }
    if (how === 'share') {
      try { await navigator.share({ files: [file], title: 'NoteComplete Quick Menu' }); update('Shared. If Shortcuts refused the file (unsigned), use “Open Shortcuts app” and add the action manually.'); return; }
      catch (e) { if (e?.name === 'AbortError') return; }
    }
    handleTemplate(v, SHORTCUT_FILE_NAME);
    update('Downloaded. iOS may refuse unsigned shortcuts; if so, use “Open Shortcuts app” and add the action manually.');
  }

  async function handleOpenApp(v) {
    try { await navigator.clipboard?.writeText(v.address.value); } catch {}
    update(`URL copied. In Shortcuts add: ${SHORTCUT_ACTIONS.join(' → ')}.`);
    location.href = 'shortcuts://create-shortcut';
  }

  function bind(view) {
    views.add(view);
    view.toggle.onclick = handleToggle;
    view.copy.onclick = () => handleCopy(view);
    view.template.onclick = () => handleTemplate(view);
    if (view.share) view.share.onclick = () => handleShare(view);
    if (view.openApp) view.openApp.onclick = () => handleOpenApp(view);
    syncView(view);
    return () => views.delete(view);
  }

  const primary = { toggle, address, copy, template, status, share, openApp, hint };
  lastMessage = token ? 'Connecting…' : 'Turn on the quick menu to get your shortcut URL.';
  bind(primary);
  if (token) connect();
  const open = () => dialog.showModal();
  open.bind = bind;
  return open;
}
