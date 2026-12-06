const key = 'notecomplete-pencil-shortcut';
const tokenPattern = /^[a-f0-9]{32}$/;
const endpoint = (token) => new URL(`./pen-shortcut/${token}`, location.href).href;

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

export function pencilShortcut({ dialog, toggle, address, copy, template, status, openMenu }) {
  let token = '', stream = null, pendingUntil = 0, checking = false;
  try { token = sessionStorage.getItem(key) || ''; } catch {}
  if (!tokenPattern.test(token)) token = '';

  function update(message) {
    address.value = token ? endpoint(token) : '';
    address.parentElement.hidden = !token;
    copy.hidden = template.hidden = !token;
    toggle.textContent = token ? 'Disconnect' : 'Connect this tab';
    toggle.disabled = checking;
    status.textContent = message;
  }

  function connect() {
    const source = new EventSource(endpoint(token));
    stream = source;
    source.onopen = () => { if (stream === source) update('Connected. The shortcut opens the quick menu in this tab.'); };
    source.onerror = () => { if (stream === source) update('Connection interrupted. Reconnecting…'); };
    source.addEventListener('open-menu', () => {
      if (stream !== source) return;
      if (document.visibilityState === 'visible') openMenu();
      else pendingUntil = performance.now() + 5000;
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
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
      try { sessionStorage.setItem(key, token); } catch {}
      checking = false;
      update('Connecting…');
      connect();
    } catch {
      checking = false;
      update('Open the notebook from a NoteComplete tablet link or a self-hosted NoteComplete reader.');
    }
  }

  toggle.onclick = () => {
    if (!token) return enable();
    stream?.close();
    stream = null;
    pendingUntil = 0;
    token = '';
    try { sessionStorage.removeItem(key); } catch {}
    update('Disconnected.');
  };
  copy.onclick = async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(address.value);
      else {
        address.select();
        if (!document.execCommand('copy')) throw Error('Clipboard unavailable');
      }
      status.textContent = 'Shortcut URL copied.';
    } catch {
      address.select();
      status.textContent = 'Use Copy to copy the selected URL.';
    }
  };
  template.onclick = () => {
    const url = URL.createObjectURL(new Blob([shortcutPlist(address.value)], { type: 'application/octet-stream' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'NoteComplete Quick Menu.unsigned.shortcut' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (token) connect();
  update(token ? 'Connecting…' : 'Connect to get a shortcut URL for this tab.');
  return () => dialog.showModal();
}
