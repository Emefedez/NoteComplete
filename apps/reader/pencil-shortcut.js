const key = 'notecomplete-pencil-shortcut';
const tokenPattern = /^[a-f0-9]{32}$/;
export const SHORTCUT_ICLOUD_URL = '';
export const SHORTCUT_FILE_NAME = 'NoteComplete Quick Menu.shortcut';
export const SHORTCUT_ACTIONS = ['Get Contents of URL', 'URL: the copied shortcut URL', 'Method: POST'];
export const WEB_APP_UNSUPPORTED_MESSAGE =
  'Apple Pencil Shortcut is not supported in the standalone web app. iPadOS web apps cannot handle Apple Pencil squeeze/double-tap directly and have no shortcut relay server. Open NoteComplete from a NoteComplete Desktop tablet link or a self-hosted server to use it.';
const endpoint = (token) => new URL(`./pen-shortcut/${token}`, location.href).href;

export function isStandalone({ matchMedia, navigator: nav } = {}) {
  try { if (nav?.standalone === true) return true; } catch {}
  try { return !!matchMedia?.('(display-mode: standalone)')?.matches; } catch { return false; }
}

// Only a pre-signed Apple iCloud Shortcuts URL works for direct import on iOS 15+.
// Unsigned .shortcut files are rejected by iOS/iPadOS, so otherwise guide manual creation in Shortcuts.
export function shareMethod({ icloudUrl = '' } = {}) {
  if (/^https:\/\/www\.icloud\.com\/shortcuts\//.test(icloudUrl)) return 'icloud';
  return 'manual';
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
  let relaySupported = null; // null = unchecked, true = relay found, false = static web app / unsupported
  const views = new Set();
  try { token = localStorage.getItem(key) || ''; } catch {}
  if (!tokenPattern.test(token)) token = '';

  function hintText() {
    if (relaySupported === false) return '';
    const where = isStandalone({ matchMedia: globalThis.matchMedia?.bind(globalThis), navigator }) ? 'installed app' : 'browser tab';
    return `Status: ${reachable ? 'ready' : 'not reachable right now'}. Keep NoteComplete open in this ${where}. Tap “Open Shortcuts app” (copies your URL), add one action: ${SHORTCUT_ACTIONS.join(' → ')}, name it “NoteComplete Quick Menu”, then choose it in Settings → Apple Pencil → Squeeze → Shortcut.`;
  }

  function syncView(v) {
    const hasIcloud = shareMethod({ icloudUrl }) === 'icloud';
    const unsupported = relaySupported === false;
    v.address.value = token ? endpoint(token) : '';
    v.address.parentElement.hidden = !token || unsupported;
    v.copy.hidden = !token || unsupported;
    // Unsigned .shortcut downloads are rejected by iOS 15+, so never offer a broken file download on web/iPadOS.
    if (v.template) v.template.hidden = true;
    if (v.share) v.share.hidden = !hasIcloud || !token || unsupported;
    if (v.openApp) v.openApp.hidden = !token || unsupported;
    if (v.hint) v.hint.textContent = token && !unsupported ? hintText() : '';
    v.toggle.textContent = unsupported
      ? 'Unsupported in web app'
      : (token ? 'Turn off quick menu' : 'Turn on quick menu');
    v.toggle.disabled = checking || unsupported;
    v.status.textContent = unsupported ? WEB_APP_UNSUPPORTED_MESSAGE : lastMessage;
  }

  function update(message) {
    lastMessage = message;
    for (const v of views) {
      if (v.toggle.isConnected === false && v !== primary) { views.delete(v); continue; }
      syncView(v);
    }
  }

  async function probeRelay() {
    if (relaySupported !== null) return relaySupported;
    try {
      if (!/^https?:$/.test(location.protocol)) throw Error('Unsupported address');
      const probe = '0'.repeat(32);
      const response = await fetch(endpoint(probe), { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
      relaySupported = response.status === 204 && response.headers.get('X-NoteComplete-Shortcut') === 'open-menu';
    } catch {
      relaySupported = false;
    }
    if (!relaySupported) {
      stream?.close();
      stream = null;
      reachable = false;
    }
    update(relaySupported ? lastMessage : WEB_APP_UNSUPPORTED_MESSAGE);
    return relaySupported;
  }

  function connect() {
    stream?.close();
    const source = new EventSource(endpoint(token));
    stream = source;
    source.onopen = () => { if (stream === source) { relaySupported = true; reachable = true; update('Ready. The shortcut can open the quick menu in this app.'); } };
    source.onerror = () => { if (stream === source) { reachable = false; update('Connection interrupted. Reconnecting…'); } };
    source.addEventListener('open-menu', () => {
      if (stream !== source) return;
      if (document.visibilityState === 'visible') openMenu();
      else pendingUntil = performance.now() + 5000;
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (token && relaySupported !== false && (!stream || stream.readyState === 2)) connect();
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
      relaySupported = true;
      token = next;
      reachable = false;
      try { localStorage.setItem(key, token); } catch {}
      checking = false;
      update('Connecting…');
      connect();
    } catch {
      checking = false;
      relaySupported = false;
      update(WEB_APP_UNSUPPORTED_MESSAGE);
    }
  }

  function handleToggle() {
    if (relaySupported === false) return;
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

  function handleShare() {
    if (shareMethod({ icloudUrl }) === 'icloud') {
      window.open(icloudUrl, '_blank', 'noopener');
      update('Opening the signed shortcut in Shortcuts…');
    }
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
    if (view.share) view.share.onclick = () => handleShare(view);
    if (view.openApp) view.openApp.onclick = () => handleOpenApp(view);
    syncView(view);
    probeRelay();
    return () => views.delete(view);
  }

  const primary = { toggle, address, copy, template, status, share, openApp, hint };
  lastMessage = token ? 'Connecting…' : 'Turn on the quick menu to get your shortcut URL (requires Desktop tablet link or self-hosted server).';
  bind(primary);
  if (token) probeRelay().then((ok) => { if (ok && token) connect(); });
  const open = () => { probeRelay(); dialog.showModal(); };
  open.bind = bind;
  open.probeRelay = probeRelay;
  return open;
}
