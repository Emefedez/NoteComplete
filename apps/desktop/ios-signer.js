import { execFile as nodeExecFile, spawn as nodeSpawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { homedir, networkInterfaces } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(nodeExecFile);

export const ALTSTORE_SOURCE_URL = 'https://emefedez.github.io/NoteComplete/altstore-source.json';
export const GITHUB_LATEST_RELEASE_URL = 'https://api.github.com/repos/Emefedez/NoteComplete/releases/latest';
export const GITHUB_RELEASES_LIST_URL = 'https://api.github.com/repos/Emefedez/NoteComplete/releases?per_page=15';
export const SIDESTORE_LATEST_RELEASE_URL = 'https://api.github.com/repos/SideStore/SideStore/releases/latest';
export const ALTSTORE_APPS_FEED_URL = 'https://apps.altstore.io/';
export const PUBLIC_ANISETTE_SERVERS = [
  'https://mac-ani.jkcoxson.com',
  'https://ani.846969.xyz',
  'https://ani.sidestore.io',
];
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_THRESHOLD_MS = 5 * 24 * 60 * 60 * 1000; // > 5 days since last sign (within 48h of 7-day expiry)
const NOTE_COMPLETE_BUNDLE_ID = 'com.notecomplete.viewer';

export const IOS_SIGNER_TOOLS = [
  'plumesign',
  'pymobiledevice3',
  'idevice_id',
  'ideviceinfo',
  'altserver',
  'AltServer',
  'anisette-v3-server',
  'netmuxd',
  'usbmuxd',
  'SideServer',
];

function defaultNetmuxdSockPath(env = process.env) {
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  const runtimeDir = env.XDG_RUNTIME_DIR || (uid != null ? `/run/user/${uid}` : '');
  return runtimeDir ? path.join(runtimeDir, 'notecomplete-netmuxd.sock') : '';
}

export async function findDisableHeartbeatNetmuxdPids(sockPath, procRoot = '/proc') {
  if (!sockPath) return [];
  const pids = [];
  let entries;
  try {
    entries = await readdir(procRoot);
  } catch {
    return [];
  }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    if (!Number.isFinite(pid) || pid === process.pid) continue;
    try {
      const raw = await readFile(path.join(procRoot, name, 'cmdline'), 'utf8');
      const argv = raw.split('\0').filter(Boolean);
      if (!argv.length) continue;
      const isNetmuxd = path.basename(argv[0]) === 'netmuxd';
      if (isNetmuxd && argv.includes(sockPath) && argv.includes('--disable-heartbeat')) {
        pids.push(pid);
      }
    } catch {
      // process exited or unreadable
    }
  }
  return pids;
}

export function isUnixSocketAlive(sockPath, timeoutMs = 300) {
  return new Promise((resolve) => {
    if (!sockPath || !existsSync(sockPath)) {
      resolve(false);
      return;
    }
    let settled = false;
    const finish = (alive) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch {}
      resolve(alive);
    };
    const socket = net.createConnection({ path: sockPath });
    const timer = setTimeout(() => finish(false), timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

function buildToolEnv(platform, extraEnv = null) {
  const env = { ...process.env, ...(extraEnv || {}) };
  if (platform !== 'win32') {
    const home = homedir();
    const extra = [
      path.join(home, '.local', 'bin'),
      '/usr/local/bin',
      '/opt/homebrew/bin',
      '/usr/sbin',
      '/sbin',
    ];
    const current = String(env.PATH || '').split(':').filter(Boolean);
    const merged = [...new Set([...current, ...extra])];
    env.PATH = merged.join(':');
    if (platform === 'linux' && !env.USBMUXD_SOCKET_ADDRESS) {
      const netmuxdSock = defaultNetmuxdSockPath(env);
      if (netmuxdSock && existsSync(netmuxdSock)) {
        env.USBMUXD_SOCKET_ADDRESS = `UNIX:${netmuxdSock}`;
      }
    }
  }
  return env;
}

function extractVersionFromIpaName(fileName) {
  const m = /^NoteComplete-iPad-(.+)\.ipa$/i.exec(String(fileName || ''));
  return m ? m[1] : 'unknown';
}

export async function installNoteCompleteWithPymobiledevice(runExec, bin, connection, signedPath, version, {
  env,
  wait = (ms) => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  const expectedVersion = String(version).replace(/^v/i, '');
  const readApps = async () => {
    try {
      const { stdout } = await runExec(bin, ['apps', 'list', '--type', 'User', ...connection], {
        env, timeout: 8000, maxBuffer: 8 * 1024 * 1024,
      });
      const apps = JSON.parse(stdout);
      if (apps && typeof apps === 'object' && !Array.isArray(apps)) return apps;
    } catch {
      // The device can temporarily disappear while installation_proxy is reconnecting.
    }
    return null;
  };
  const before = await readApps();
  let output;
  try {
    const result = await runExec(bin, ['apps', 'install', ...connection, signedPath], { env, timeout: 240_000 });
    return { ok: true, ...result };
  } catch (error) {
    const stdout = String(error.stdout || '');
    const stderr = String(error.stderr || '');
    const detail = `${stdout}\n${stderr}`;
    if (!/upload complete/i.test(detail) || !/connection was terminated abruptly/i.test(detail)) {
      const message = (stderr.trim() || stdout.trim() || error.message).split(/\r?\n/)
        .filter(line => !/run again with -v/i.test(line)).at(-1) || 'Check the iPad connection and try again.';
      return { ok: false, message: `Could not install NoteComplete. ${message}`, stdout, stderr };
    }
    output = { stdout, stderr };
  }
  for (let attempt = 0; before && attempt < 3; attempt++) {
    if (attempt) await wait(1000);
    const after = await readApps();
    const matching = Object.entries(after || {}).filter(([id, app]) =>
      (id === NOTE_COMPLETE_BUNDLE_ID || id.startsWith(`${NOTE_COMPLETE_BUNDLE_ID}.`)) &&
      app?.CFBundleShortVersionString === expectedVersion && !app.IsPlaceholder && app.ProfileValidated === true
    );
    if (matching.some(([id, app]) => {
      const previous = before[id];
      return !previous || previous.IsPlaceholder ||
        previous.CFBundleShortVersionString !== expectedVersion ||
        (Number.isInteger(app.SequenceNumber) && Number.isInteger(previous.SequenceNumber) &&
          app.SequenceNumber > previous.SequenceNumber);
    })) {
      return { ok: true, recovered: true, ...output };
    }
  }
  return {
    ok: false,
    message: 'The iPad connection dropped after the IPA uploaded. The refresh could not be confirmed. Open NoteComplete on the iPad to check it, then retry with the iPad unlocked if needed.',
    ...output,
  };
}

export function isTransientAppleGsaError(text) {
  const s = String(text || '');
  return /(?:HTTP\s+(?:request|status(?:\s+server)?)\s+error\s+50[234]|503\s+Service\s+Temporarily\s+Unavailable)/i.test(s)
    && /gsa\.apple\.com|grandslam\/GsService2/i.test(s);
}

export function isExpiredAppleSessionError(text) {
  return /Developer API error 1100|session has expired/i.test(String(text || ''));
}

export function isTwoFactorPrompt(text) {
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim() || /\bDEBUG\b/.test(line)) continue;
    if (/\b(?:2fa|two[- ]factor|verification code|authentication code|security code|sms code)\b|\benter\s+(?:the\s+)?(?:6[- ]digit\s+)?(?:verification|security|authentication|2fa|two[- ]factor|sms)?\s*code\b/i.test(line)) {
      return true;
    }
  }
  return false;
}

export function createIosSigner({
  stateDir,
  execFile = null,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  platform = process.platform,
  secretStore = null,
} = {}) {
  if (!stateDir) throw Error('createIosSigner requires stateDir.');

  const signerDir = path.join(path.resolve(stateDir), 'ios-signer');
  const historyFile = path.join(signerDir, 'signing-history.json');
  const metaFile = path.join(signerDir, 'ipa-meta.json');
  const credFile = path.join(signerDir, 'apple-cred.enc');
  const vaultKeyFile = path.join(signerDir, '.vault-key');

  async function probeAnisette(url) {
    if (!url || typeof fetchImpl !== 'function') return false;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4500);
      try {
        const res = await fetchImpl(url, { signal: ctrl.signal });
        if (!res.ok) return false;
        const text = await res.text();
        return text.includes('X-Apple-I-MD');
      } finally {
        clearTimeout(t);
      }
    } catch {
      return false;
    }
  }

  let onDemandAnisetteProc = null;
  let onDemandAnisetteTimer = null;

  function stopOnDemandAnisette() {
    if (onDemandAnisetteTimer) {
      clearTimeout(onDemandAnisetteTimer);
      onDemandAnisetteTimer = null;
    }
    if (onDemandAnisetteProc) {
      try { onDemandAnisetteProc.kill('SIGTERM'); } catch {}
      onDemandAnisetteProc = null;
    }
  }

  function touchOnDemandAnisette(idleMs = 90_000) {
    if (!onDemandAnisetteProc) return;
    if (onDemandAnisetteTimer) clearTimeout(onDemandAnisetteTimer);
    if (onDemandAltProc) return;
    onDemandAnisetteTimer = setTimeout(stopOnDemandAnisette, idleMs);
    onDemandAnisetteTimer.unref?.();
  }

  async function ensureOnDemandAnisette(tools) {
    if (typeof execFile === 'function') return false; // unit tests mock execFile
    const bin = tools?.['anisette-v3-server']?.installed
      ? (tools['anisette-v3-server'].path || 'anisette-v3-server')
      : null;
    if (!bin) return false;
    const localUrl = 'http://127.0.0.1:6969';
    if (await probeAnisette(localUrl)) {
      touchOnDemandAnisette();
      return true;
    }
    if (!onDemandAnisetteProc) {
      try {
        const child = nodeSpawn(bin, ['-n', '127.0.0.1', '-p', '6969'], {
          stdio: 'ignore',
          env: buildToolEnv(platform),
        });
        onDemandAnisetteProc = child;
        child.once('exit', () => {
          if (onDemandAnisetteProc === child) onDemandAnisetteProc = null;
        });
        process.once('exit', stopOnDemandAnisette);
      } catch {
        onDemandAnisetteProc = null;
        return false;
      }
    }
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (!onDemandAnisetteProc) return false;
      if (await probeAnisette(localUrl)) {
        touchOnDemandAnisette();
        return true;
      }
    }
    return false;
  }

  async function resolveAnisetteServer(tools) {
    if (process.env.ALTSERVER_ANISETTE_SERVER) return process.env.ALTSERVER_ANISETTE_SERVER;
    const candidates = [];
    if (tools?.['anisette-v3-server']?.installed) {
      await ensureOnDemandAnisette(tools);
      candidates.push('http://127.0.0.1:6969');
    }
    candidates.push(...PUBLIC_ANISETTE_SERVERS);
    for (const url of candidates) {
      if (await probeAnisette(url)) return url;
    }
    return PUBLIC_ANISETTE_SERVERS[0];
  }

  function hasSecureStore() {
    return Boolean(secretStore && typeof secretStore.isAvailable === 'function' && secretStore.isAvailable());
  }

  async function getOrCreateVaultKey() {
    try {
      const existing = await readFile(vaultKeyFile);
      if (existing.length === 32) return existing;
    } catch {}
    const key = randomBytes(32);
    await mkdir(signerDir, { recursive: true });
    await writeFile(vaultKeyFile, key, { mode: 0o600 });
    return key;
  }

  async function encryptLocal(plaintext) {
    const key = await getOrCreateVaultKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      scheme: 'aes-256-gcm',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      passwordEnc: enc.toString('base64'),
    };
  }

  async function decryptLocal(raw) {
    const key = await readFile(vaultKeyFile);
    if (key.length !== 32) return null;
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(raw.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(raw.tag, 'base64'));
    const dec = Buffer.concat([decipher.update(Buffer.from(raw.passwordEnc, 'base64')), decipher.final()]);
    return dec.toString('utf8');
  }

  async function getSavedCredentials() {
    try {
      const raw = JSON.parse(await readFile(credFile, 'utf8'));
      if (raw?.appleId && raw?.passwordEnc) {
        if (raw.scheme === 'aes-256-gcm' && raw.iv && raw.tag) {
          return { saved: true, appleId: String(raw.appleId), secure: true, scheme: 'aes-256-gcm' };
        }
        if (hasSecureStore()) {
          return { saved: true, appleId: String(raw.appleId), secure: true, scheme: 'keychain' };
        }
      }
    } catch {}
    return { saved: false, appleId: '', secure: true, scheme: hasSecureStore() ? 'keychain' : 'aes-256-gcm' };
  }

  async function readSavedPassword() {
    try {
      const raw = JSON.parse(await readFile(credFile, 'utf8'));
      if (!raw?.appleId || !raw?.passwordEnc) return null;
      if (raw.scheme === 'aes-256-gcm' && raw.iv && raw.tag) {
        const password = await decryptLocal(raw);
        return password ? { appleId: String(raw.appleId), password } : null;
      }
      if (!hasSecureStore()) return null;
      const password = secretStore.decrypt(Buffer.from(raw.passwordEnc, 'base64'));
      return { appleId: String(raw.appleId), password: String(password || '') };
    } catch {
      return null;
    }
  }

  async function saveCredentials(appleId, password) {
    const cleanId = String(appleId || '').trim();
    const cleanPw = String(password || '');
    if (!cleanId || !cleanPw) return false;
    await mkdir(signerDir, { recursive: true });
    let payload;
    if (hasSecureStore()) {
      const encrypted = secretStore.encrypt(cleanPw);
      payload = { appleId: cleanId, scheme: 'keychain', passwordEnc: Buffer.from(encrypted).toString('base64') };
    } else {
      payload = { appleId: cleanId, ...(await encryptLocal(cleanPw)) };
    }
    await writeFile(
      credFile,
      JSON.stringify(payload, null, 2),
      { encoding: 'utf8', mode: 0o600 },
    );
    return true;
  }

  async function clearSavedCredentials() {
    try { unlinkSync(credFile); } catch {}
    return { ok: true, saved: false };
  }

  // On-demand netmuxd + AltServer lifecycle: starts only when checking/refreshing
  // or when the user explicitly toggles AltServer for AltStore sync, and shuts down
  // automatically so nothing runs permanently in the background.
  let onDemandMuxProc = null;
  let onDemandMuxTimer = null;
  let onDemandMuxSock = '';
  let onDemandAltProc = null;
  let portalServer = null;
  let portalUrl = '';
  let altServerLog = [];
  let activeAnisetteUrl = '';
  let pendingTwoFactor = null;

  function getLanIp() {
    const nets = networkInterfaces();
    for (const entries of Object.values(nets)) {
      for (const info of entries || []) {
        if (info.family === 'IPv4' && !info.internal) return info.address;
      }
    }
    return '127.0.0.1';
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function portalHtml({ version, hasIpa, lanUrl }) {
    const sourceUrl = ALTSTORE_SOURCE_URL;
    const encodedSource = encodeURIComponent(sourceUrl);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>NoteComplete iPad Portal</title>
<style>
  :root { color-scheme: light dark; font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif; }
  body { margin: 0; padding: 24px 16px; background: #0f1117; color: #f3f5f8; display: flex; justify-content: center; }
  .card { width: min(520px, 100%); background: #181c24; border: 1px solid #2b3240; border-radius: 16px; padding: 22px; display: grid; gap: 14px; }
  h1 { margin: 0; font-size: 22px; }
  p { margin: 0; color: #a7b0be; font-size: 14px; line-height: 1.5; }
  .btn { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 16px; border-radius: 10px; font-weight: 600; font-size: 15px; text-decoration: none; border: 1px solid #30394a; background: #222836; color: #f3f5f8; }
  .btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
  .btn:active { opacity: 0.85; }
  .meta { font-size: 12px; color: #8c96a6; word-break: break-all; }
  code { background: #10141c; padding: 2px 6px; border-radius: 5px; font-size: 12px; }
</style>
</head>
<body>
  <main class="card">
    <h1>NoteComplete iPad Portal</h1>
    <p>Install or update NoteComplete (${escapeHtml(version || 'latest')}) on your iPad over local Wi-Fi.</p>
    <a class="btn primary" href="sidestore://source?url=${encodedSource}">Add to SideStore (1-Tap)</a>
    <a class="btn" href="altstore://source?url=${encodedSource}">Add to AltStore (1-Tap)</a>
    ${hasIpa ? `<a class="btn" href="/notecomplete.ipa">Download NoteComplete .ipa (${escapeHtml(version || 'latest')})</a>` : ''}
    <a class="btn" href="https://emefedez.github.io/NoteComplete/">Open NoteComplete Web App</a>
    <p class="meta">Source URL: <code>${escapeHtml(sourceUrl)}</code><br/>Portal: <code>${escapeHtml(lanUrl)}</code></p>
  </main>
</body>
</html>`;
  }

  async function startWebPortal() {
    if (portalServer && portalUrl) {
      return { ok: true, running: true, url: portalUrl, message: `iPad Web Portal running at ${portalUrl}` };
    }
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = (req.url || '/').split('?')[0];
        const cachedIpa = await getCachedIpa();
        if (reqPath === '/notecomplete.ipa' && cachedIpa?.path && existsSync(cachedIpa.path)) {
          const bytes = await readFile(cachedIpa.path);
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${cachedIpa.fileName}"`,
            'Content-Length': bytes.length,
          });
          res.end(bytes);
          return;
        }
        if (reqPath === '/altstore-source.json') {
          res.writeHead(302, { Location: ALTSTORE_SOURCE_URL });
          res.end();
          return;
        }
        const html = portalHtml({
          version: cachedIpa?.version || 'latest',
          hasIpa: Boolean(cachedIpa?.path && existsSync(cachedIpa.path)),
          lanUrl: portalUrl,
        });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(err?.message || 'Portal error');
      }
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '0.0.0.0', resolve);
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    portalServer = server;
    portalUrl = `http://${getLanIp()}:${port}`;
    process.once('exit', stopWebPortal);
    return { ok: true, running: true, url: portalUrl, message: `Open ${portalUrl} on your iPad Safari.` };
  }

  function stopWebPortal() {
    if (portalServer) {
      try { portalServer.close(); } catch {}
      portalServer = null;
    }
    portalUrl = '';
    return { ok: true, running: false, url: '', message: 'iPad Web Portal stopped.' };
  }

  function appendAltLog(chunk) {
    const lines = String(chunk || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      altServerLog.push(line);
      if (altServerLog.length > 20) altServerLog.shift();
    }
  }

  function stopAltServer() {
    if (onDemandAltProc) {
      try {
        if (platform !== 'win32' && onDemandAltProc.pid) process.kill(-onDemandAltProc.pid, 'SIGTERM');
        else onDemandAltProc.kill('SIGTERM');
      } catch {
        try { onDemandAltProc.kill('SIGTERM'); } catch {}
      }
      onDemandAltProc = null;
    }
    stopWebPortal();
    stopOnDemandNetmuxd();
    stopOnDemandAnisette();
    return { ok: true, running: false, message: 'AltServer stopped.' };
  }

  function stopOnDemandNetmuxd() {
    if (onDemandAltProc) return; // keep netmuxd alive while on-demand AltServer is active
    if (onDemandMuxTimer) {
      clearTimeout(onDemandMuxTimer);
      onDemandMuxTimer = null;
    }
    if (onDemandMuxProc) {
      try { onDemandMuxProc.kill('SIGTERM'); } catch {}
      onDemandMuxProc = null;
    }
    if (onDemandMuxSock) {
      try { unlinkSync(onDemandMuxSock); } catch {}
      onDemandMuxSock = '';
    }
  }

  function touchOnDemandNetmuxd(idleMs = 45_000) {
    if (!onDemandMuxProc) return;
    if (onDemandMuxTimer) clearTimeout(onDemandMuxTimer);
    if (onDemandAltProc) return; // don't auto-stop while AltServer session is active
    onDemandMuxTimer = setTimeout(stopOnDemandNetmuxd, idleMs);
    onDemandMuxTimer.unref?.();
  }

  async function startAltServer() {
    if (onDemandAltProc) {
      return { ok: true, running: true, message: 'AltServer is already running for AltStore sync.' };
    }
    const tools = await detectTools();
    const altBin = tools.altserver?.installed
      ? (tools.altserver.path || 'altserver')
      : (tools.AltServer?.installed ? (tools.AltServer.path || 'AltServer') : null);
    if (!altBin) {
      return {
        ok: false,
        running: false,
        message: 'AltServer was not found on this computer. Run the Linux setup command first.',
      };
    }
    await ensureOnDemandNetmuxd(tools);
    const anisette = await resolveAnisetteServer(tools);
    activeAnisetteUrl = anisette;
    const env = buildToolEnv(platform, { ALTSERVER_ANISETTE_SERVER: anisette });
    altServerLog = [];
    try {
      const child = nodeSpawn(altBin, [], { stdio: ['ignore', 'pipe', 'pipe'], env, detached: platform !== 'win32' });
      onDemandAltProc = child;
      child.stdout?.on('data', appendAltLog);
      child.stderr?.on('data', appendAltLog);
      if (onDemandMuxTimer) { clearTimeout(onDemandMuxTimer); onDemandMuxTimer = null; }
      child.once('exit', () => {
        if (onDemandAltProc === child) {
          onDemandAltProc = null;
          touchOnDemandNetmuxd();
        }
      });
      process.once('exit', stopAltServer);
      await new Promise((r) => setTimeout(r, 600));
      if (!onDemandAltProc) {
        const errTail = altServerLog.slice(-3).join(' · ');
        return { ok: false, running: false, message: errTail || 'AltServer exited immediately after starting.' };
      }
      return {
        ok: true,
        running: true,
        anisetteUrl: anisette,
        message: `AltServer is running on demand (Anisette: ${anisette}). Open AltStore on your iPad now to log in or sync the NoteComplete source.`,
      };
    } catch (err) {
      onDemandAltProc = null;
      return { ok: false, running: false, message: err?.message || String(err) };
    }
  }

  async function ensureOnDemandNetmuxd(tools) {
    if (typeof execFile === 'function') return; // unit tests mock execFile
    if (platform !== 'linux' || process.env.USBMUXD_SOCKET_ADDRESS) return;
    if (!tools?.netmuxd?.installed) return;
    const sock = defaultNetmuxdSockPath(process.env);
    if (!sock) return;
    if (onDemandMuxProc && existsSync(sock)) {
      touchOnDemandNetmuxd();
      return;
    }
    if (existsSync(sock)) {
      // Guardrail: never reuse an orphaned netmuxd launched with --disable-heartbeat
      // (causes iPadOS Wi-Fi AFC connections to fail with "Connection was terminated abruptly")
      // or a dead/stale socket file left behind after a crash.
      const stalePids = await findDisableHeartbeatNetmuxdPids(sock);
      if (stalePids.length > 0) {
        for (const pid of stalePids) {
          try { process.kill(pid, 'SIGTERM'); } catch {}
        }
        await new Promise((r) => setTimeout(r, 350));
        for (const pid of stalePids) {
          try { process.kill(pid, 'SIGKILL'); } catch {}
        }
        try { unlinkSync(sock); } catch {}
      } else if (await isUnixSocketAlive(sock)) {
        return; // already provided externally and healthy
      } else {
        try { unlinkSync(sock); } catch {}
      }
    }
    try {
      const bin = tools.netmuxd.path || 'netmuxd';
      const child = nodeSpawn(
        bin,
        ['--socket-path', sock, '--upstream-usbmuxd', '--plist-storage', '/var/lib/lockdown'],
        { stdio: 'ignore', env: buildToolEnv(platform) },
      );
      onDemandMuxProc = child;
      onDemandMuxSock = sock;
      child.once('exit', () => {
        if (onDemandMuxProc === child) {
          onDemandMuxProc = null;
          if (onDemandMuxTimer) { clearTimeout(onDemandMuxTimer); onDemandMuxTimer = null; }
        }
      });
      process.once('exit', stopOnDemandNetmuxd);
      touchOnDemandNetmuxd();
      // Wait for Unix socket to appear + brief mDNS discovery window
      const deadline = Date.now() + 2500;
      while (!existsSync(sock) && Date.now() < deadline && onDemandMuxProc === child) {
        await new Promise((r) => setTimeout(r, 80));
      }
      if (existsSync(sock)) {
        await new Promise((r) => setTimeout(r, 1400));
      }
    } catch {
      stopOnDemandNetmuxd();
    }
  }

  async function runExec(cmd, args = [], opts = {}) {
    if (typeof execFile === 'function') {
      const out = await execFile(cmd, args, { timeout: 60_000, ...opts });
      if (typeof out === 'string') return { stdout: out, stderr: '' };
      return { stdout: String(out?.stdout || ''), stderr: String(out?.stderr || '') };
    }
    const env = buildToolEnv(platform, opts.env);
    const res = await execFileAsync(cmd, args, { timeout: 60_000, ...opts, env });
    return { stdout: String(res?.stdout || ''), stderr: String(res?.stderr || '') };
  }

  async function detectTools() {
    const lookupCmd = platform === 'win32' ? 'where' : 'which';
    const entries = await Promise.all(
      IOS_SIGNER_TOOLS.map(async (tool) => {
        try {
          const { stdout } = await runExec(lookupCmd, [tool], { timeout: 5000 });
          const firstLine = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
          return [tool, { installed: Boolean(firstLine), path: firstLine || null }];
        } catch {
          return [tool, { installed: false, path: null }];
        }
      }),
    );
    return Object.fromEntries(entries);
  }

  async function listDevices(existingTools = null) {
    const tools = existingTools || await detectTools();
    if (!tools.idevice_id?.installed) return [];
    await ensureOnDemandNetmuxd(tools);
    const bin = tools.idevice_id.path || 'idevice_id';
    const usbUdids = new Set();
    const netUdids = new Set();
    try {
      const { stdout } = await runExec(bin, ['-l'], { timeout: 10_000 });
      for (const line of stdout.split(/\r?\n/)) {
        const u = line.trim();
        if (u) usbUdids.add(u);
      }
    } catch {
      // USB lookup failed (e.g. usbmuxd inactive); still try network devices
    }
    try {
      const { stdout } = await runExec(bin, ['-n'], { timeout: 10_000 });
      for (const line of stdout.split(/\r?\n/)) {
        const u = line.trim();
        if (u) netUdids.add(u);
      }
    } catch {
      // Network lookup unsupported or no Wi-Fi muxer running
    }
    const allUdids = [...new Set([...usbUdids, ...netUdids])];
    if (!allUdids.length) return [];
    const devices = await Promise.all(
      allUdids.map(async (udid) => {
        let name = '';
        if (tools.ideviceinfo?.installed) {
          const infoBin = tools.ideviceinfo.path || 'ideviceinfo';
          const isNetOnly = !usbUdids.has(udid) && netUdids.has(udid);
          const attempts = isNetOnly
            ? [['-n', '-u', udid, '-k', 'DeviceName'], ['-u', udid, '-k', 'DeviceName']]
            : [['-u', udid, '-k', 'DeviceName'], ['-n', '-u', udid, '-k', 'DeviceName']];
          for (const args of attempts) {
            try {
              const info = await runExec(infoBin, args, { timeout: 5000 });
              name = info.stdout.trim();
              if (name) break;
            } catch {
              // Try next transport
            }
          }
        }
        return { udid, name: name || 'iOS / iPadOS Device' };
      }),
    );
    return devices;
  }

  async function readHistory() {
    try {
      const parsed = JSON.parse(await readFile(historyFile, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (err?.code === 'ENOENT') return [];
      return [];
    }
  }

  async function writeHistory(items) {
    await mkdir(signerDir, { recursive: true });
    await writeFile(historyFile, JSON.stringify(items, null, 2), 'utf8');
  }

  async function recordSign(udid, version = 'unknown') {
    const cleanUdid = String(udid || '').trim();
    if (!cleanUdid) throw Error('recordSign requires a non-empty device UDID.');
    const signedAt = Number(now());
    const entry = {
      udid: cleanUdid,
      version: String(version || 'unknown'),
      signedAt,
      expiresAt: signedAt + SEVEN_DAYS_MS,
    };
    const list = await readHistory();
    const filtered = list.filter((item) => item?.udid !== cleanUdid);
    filtered.push(entry);
    await writeHistory(filtered);
    return entry;
  }

  async function getCachedIpa() {
    let entries;
    try {
      entries = await readdir(signerDir, { withFileTypes: true });
    } catch (err) {
      if (err?.code === 'ENOENT') return null;
      throw err;
    }
    const ipaFiles = [];
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      if (!/^NoteComplete-iPad-.*\.ipa$/i.test(ent.name)) continue;
      const full = path.join(signerDir, ent.name);
      const st = await stat(full).catch(() => null);
      if (st) ipaFiles.push({ fileName: ent.name, path: full, size: st.size, mtimeMs: Math.round(st.mtimeMs) });
    }
    if (!ipaFiles.length) return null;
    ipaFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
    const newest = ipaFiles[0];
    let meta = null;
    try {
      meta = JSON.parse(await readFile(metaFile, 'utf8'));
    } catch {
      meta = null;
    }
    return {
      fileName: newest.fileName,
      path: newest.path,
      size: newest.size,
      version: (meta?.fileName === newest.fileName && meta?.version) || extractVersionFromIpaName(newest.fileName),
      downloadedAt: (meta?.fileName === newest.fileName && meta?.downloadedAt) || newest.mtimeMs,
    };
  }

  async function status() {
    const tools = await detectTools();
    const plumeBin = tools.plumesign?.installed ? (tools.plumesign.path || 'plumesign') : null;
    const [devices, cachedIpa, rawHistory, savedCreds, plumeSignedIn] = await Promise.all([
      listDevices(tools),
      getCachedIpa(),
      readHistory(),
      getSavedCredentials(),
      plumeBin && typeof execFile !== 'function' ? plumesignHasAccount(plumeBin) : Promise.resolve(false),
    ]);
    const currentMs = Number(now());
    const signingHistory = rawHistory.map((entry) => {
      const signedAt = Number(entry.signedAt) || 0;
      const expiresAt = Number(entry.expiresAt) || (signedAt + SEVEN_DAYS_MS);
      const ageMs = currentMs - signedAt;
      const remainingMs = Math.max(0, expiresAt - currentMs);
      const needsRefresh = ageMs > REFRESH_THRESHOLD_MS || remainingMs < (SEVEN_DAYS_MS - REFRESH_THRESHOLD_MS);
      return {
        udid: entry.udid,
        version: entry.version || 'unknown',
        signedAt,
        expiresAt,
        hoursRemaining: Math.round(remainingMs / (60 * 60 * 1000)),
        needsRefresh,
      };
    });
    const needsRefresh = signingHistory.some((entry) => entry.needsRefresh);
    return {
      tools,
      devices,
      cachedIpa,
      signingHistory,
      needsRefresh,
      altServerRunning: Boolean(onDemandAltProc),
      portalRunning: Boolean(portalServer),
      portalUrl: portalUrl || null,
      anisetteUrl: activeAnisetteUrl || null,
      altServerLog: altServerLog.slice(-6),
      savedCredentials: savedCreds,
      plumesignLoggedIn: Boolean(plumeSignedIn),
      altStoreSourceUrl: ALTSTORE_SOURCE_URL,
    };
  }

  async function fetchLatestIpa() {
    if (typeof fetchImpl !== 'function') {
      return { ok: false, message: 'Fetch is not available in this runtime.' };
    }
    try {
      const relRes = await fetchImpl(GITHUB_LATEST_RELEASE_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'NoteComplete-Desktop',
        },
      });
      if (!relRes.ok) {
        return { ok: false, message: `GitHub Releases API returned HTTP ${relRes.status}.` };
      }
      let release = await relRes.json();
      const findIpa = (rel) => {
        const assets = Array.isArray(rel?.assets) ? rel.assets : [];
        return assets.find((a) => /^NoteComplete-iPad-.*\.ipa$/i.test(String(a?.name || '')) && a?.browser_download_url);
      };
      let ipaAsset = findIpa(release);
      if (!ipaAsset) {
        // Fallback: latest release may not have finished building its macOS/iOS .ipa yet
        const listRes = await fetchImpl(GITHUB_RELEASES_LIST_URL, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'NoteComplete-Desktop',
          },
        }).catch(() => null);
        if (listRes?.ok) {
          const list = await listRes.json().catch(() => []);
          if (Array.isArray(list)) {
            for (const rel of list) {
              const found = findIpa(rel);
              if (found) {
                release = rel;
                ipaAsset = found;
                break;
              }
            }
          }
        }
      }
      if (!ipaAsset || !ipaAsset.browser_download_url) {
        return { ok: false, message: 'No NoteComplete-iPad-*.ipa asset found in recent releases.' };
      }

      const safeName = path.basename(String(ipaAsset.name)).replace(/[^a-zA-Z0-9._-]/g, '_');
      const version = String(release?.tag_name || extractVersionFromIpaName(safeName));
      const existing = await getCachedIpa();
      if (existing && existing.version === version && existing.fileName === safeName && existsSync(existing.path)) {
        return {
          ok: true,
          alreadyLatest: true,
          version,
          fileName: safeName,
          path: existing.path,
          message: `Already have latest ${safeName} (${version}).`,
        };
      }
      const dlRes = await fetchImpl(ipaAsset.browser_download_url, {
        headers: { 'User-Agent': 'NoteComplete-Desktop' },
      });
      if (!dlRes.ok) {
        return { ok: false, message: `Failed to download ${safeName} (HTTP ${dlRes.status}).` };
      }
      const bytes = Buffer.from(await dlRes.arrayBuffer());
      await mkdir(signerDir, { recursive: true });
      const destPath = path.join(signerDir, safeName);
      await writeFile(destPath, bytes);
      const downloadedAt = Number(now());
      await writeFile(metaFile, JSON.stringify({ fileName: safeName, version, downloadedAt }, null, 2), 'utf8');
      return {
        ok: true,
        fileName: safeName,
        path: destPath,
        size: bytes.length,
        version,
        downloadedAt,
      };
    } catch (err) {
      return { ok: false, message: err?.message || String(err) };
    }
  }

  function runInteractiveProcess(bin, args, env, { onSuccess, label = 'Signer' } = {}) {
    return new Promise((resolve) => {
      if (pendingTwoFactor) {
        try { pendingTwoFactor.child.kill('SIGTERM'); } catch {}
        clearTimeout(pendingTwoFactor.timer);
        pendingTwoFactor = null;
      }
      const child = nodeSpawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], env });
      let out = '';
      let err = '';
      let settled = false;
      let finishResolver = null;

      const finish = (res) => {
        if (settled) {
          if (finishResolver) { const r = finishResolver; finishResolver = null; r(res); }
          return;
        }
        settled = true;
        resolve(res);
      };

      const timeout = setTimeout(() => {
        try { child.kill('SIGTERM'); } catch {}
        finish({
          ok: false,
          message: (err || out).trim() || `${label} timed out after 240s.`,
        });
      }, 240_000);

      const checkPrompts = (text) => {
        if (/press any key to continue/i.test(text)) {
          try { child.stdin.write('\n'); } catch {}
        }
        if (settled) return;
        if (isTwoFactorPrompt(text)) {
          const timer = setTimeout(() => {
            if (pendingTwoFactor?.child === child) {
              try { child.kill('SIGTERM'); } catch {}
              pendingTwoFactor = null;
            }
          }, 90_000);
          pendingTwoFactor = {
            child,
            timer,
            submit(code) {
              return new Promise((res2) => {
                finishResolver = res2;
                clearTimeout(timer);
                try {
                  child.stdin.write(`${String(code).trim()}\n`);
                } catch (e) {
                  res2({ ok: false, message: e?.message || `Failed to send 2FA code to ${label}.` });
                }
              });
            },
          };
          settled = true;
          resolve({
            ok: false,
            needsTwoFactor: true,
            message: 'Apple requested a 6-digit Two-Factor Authentication code. Check your iPad/iPhone and enter it below.',
          });
        }
      };

      child.stdout?.on('data', (chunk) => {
        out += String(chunk);
        checkPrompts(out + '\n' + err);
      });
      child.stderr?.on('data', (chunk) => {
        err += String(chunk);
        checkPrompts(out + '\n' + err);
      });
      child.on('error', (e) => {
        clearTimeout(timeout);
        if (pendingTwoFactor?.child === child) { clearTimeout(pendingTwoFactor.timer); pendingTwoFactor = null; }
        finish({ ok: false, message: e?.message || String(e) });
      });
      child.on('close', async (code) => {
        clearTimeout(timeout);
        if (pendingTwoFactor?.child === child) { clearTimeout(pendingTwoFactor.timer); pendingTwoFactor = null; }
        if (code === 0) {
          finish(await onSuccess({ stdout: out.trim(), stderr: err.trim() }));
        } else {
          const detail = (err || out).trim().split(/\r?\n/).filter((l) => !/press any key/i.test(l)).slice(-4).join(' · ');
          const gsa503 = isTransientAppleGsaError(detail);
          finish({
            ok: false,
            transientGsaError: gsa503,
            sessionExpired: isExpiredAppleSessionError(detail),
            message: detail || `${label} exited with code ${code}.`,
            installHint: gsa503
              ? 'Apple\'s authentication server (gsa.apple.com) temporarily rejected the request with HTTP 503. Wait a moment and retry, or switch networks/VPN if Apple is rate-limiting your IP.'
              : 'Check that your iPad is unlocked, trusted, and your Apple ID / password is valid.',
          });
        }
      });
    });
  }

  async function runPlumesignLogin(plumeBin, cleanId, cleanPw, env, { onSuccess, maxRetries = 2, retryDelayMs = 1500 } = {}) {
    let lastRes = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
      }
      lastRes = await runInteractiveProcess(
        plumeBin,
        ['account', 'login', '-u', cleanId, '-p', cleanPw],
        env,
        { label: 'plumesign', onSuccess },
      );
      if (lastRes?.ok || lastRes?.needsTwoFactor || !lastRes?.transientGsaError) {
        return lastRes;
      }
    }
    return lastRes;
  }

  async function plumesignHasAccount(plumeBin) {
    try {
      const { stdout, stderr } = await runExec(plumeBin, ['account', 'list'], { timeout: 10_000 });
      const combined = `${stdout}\n${stderr}`;
      return Boolean(combined.trim()) && !/no accounts found/i.test(combined);
    } catch {
      return false;
    }
  }

  async function loginAppleAccount(appleId, password) {
    const tools = await detectTools();
    const plumeBin = tools.plumesign?.installed ? (tools.plumesign.path || 'plumesign') : null;
    const cleanId = String(appleId || '').trim();
    const cleanPw = String(password || '');
    if (!cleanId || !cleanPw) {
      return { ok: false, message: 'Enter both your Apple ID and password.' };
    }
    await saveCredentials(cleanId, cleanPw).catch(() => {});
    if (!plumeBin) {
      return { ok: true, message: 'Apple ID login saved securely (encrypted local vault).' };
    }
    const env = buildToolEnv(platform, { TZ: 'UTC', RUST_LOG: 'info' });
    return await runPlumesignLogin(
      plumeBin,
      cleanId,
      cleanPw,
      env,
      {
        onSuccess: async () => ({
          ok: true,
          message: `Signed in to Apple Developer account (${cleanId}) via plumesign & saved securely.`,
        }),
      },
    );
  }

  async function submitTwoFactor(code) {
    if (!pendingTwoFactor) {
      return { ok: false, message: 'No active 2FA prompt right now.' };
    }
    const clean = String(code || '').replace(/\s+/g, '');
    if (!clean) return { ok: false, message: 'Enter the 6-digit Apple verification code.' };
    const active = pendingTwoFactor;
    pendingTwoFactor = null;
    return active.submit(clean);
  }

  async function refreshDevice(udid = '', { appleId = '', password = '', remember = false, useSaved = false } = {}) {
    try {
      const tools = await detectTools();
      const plumeBin = tools.plumesign?.installed ? (tools.plumesign.path || 'plumesign') : null;
      const altBin = tools.altserver?.installed
        ? (tools.altserver.path || 'altserver')
        : (tools.AltServer?.installed ? (tools.AltServer.path || 'AltServer') : null);

      if (!plumeBin && !altBin) {
        return {
          ok: false,
          message: 'No iOS signer CLI (plumesign or AltServer) was found on this computer.',
          installHint: `Run the Linux setup script to install plumesign (Impactor CLI), or use SideStore on iPad with ${ALTSTORE_SOURCE_URL}.`,
        };
      }

      const cachedIpa = await getCachedIpa();
      if (!cachedIpa) {
        return {
          ok: false,
          message: 'No cached NoteComplete-iPad-*.ipa found locally.',
          installHint: 'Download the latest iPad IPA first using fetchLatestIpa() or from GitHub Releases.',
        };
      }

      let targetUdid = String(udid || '').trim();
      if (!targetUdid) {
        const devices = await listDevices(tools);
        targetUdid = devices[0]?.udid || '';
      }
      if (!targetUdid) {
        return {
          ok: false,
          message: 'No iOS/iPadOS device UDID provided or detected.',
          installHint: 'Connect your iPad via USB (or enable Wi-Fi sync with usbmuxd/netmuxd) and trust this computer.',
        };
      }

      // Preferred modern signer: plumesign (Impactor CLI with modern Apple GSA + Anisette v3)
      if (plumeBin && typeof execFile !== 'function') {
        await ensureOnDemandNetmuxd(tools);
        const env = buildToolEnv(platform, { TZ: 'UTC', RUST_LOG: 'info' });
        const resolvePlumeCreds = async () => {
          let id = String(appleId || '').trim();
          let pw = String(password || '');
          if ((!id || !pw) && (useSaved || !pw)) {
            const saved = await readSavedPassword();
            if (saved && (!id || id === saved.appleId)) {
              id = saved.appleId;
              pw = saved.password;
            }
          }
          return { id, pw };
        };
        const ensurePlumeLogin = async () => {
          const { id, pw } = await resolvePlumeCreds();
          if (!id || !pw) {
            return {
              ok: false,
              needsCredentials: true,
              udid: targetUdid,
              ipaPath: cachedIpa.path,
              message: 'Sign in with your Apple ID first (enter Apple ID + password and click Save & Sign In).',
            };
          }
          if (remember) await saveCredentials(id, pw).catch(() => {});
          return await runPlumesignLogin(plumeBin, id, pw, env, { onSuccess: async () => ({ ok: true }) });
        };

        const alreadyLoggedIn = await plumesignHasAccount(plumeBin);
        if (!alreadyLoggedIn) {
          const loginRes = await ensurePlumeLogin();
          if (!loginRes?.ok) return loginRes;
        }

        const pymdBin = tools.pymobiledevice3?.installed ? (tools.pymobiledevice3.path || 'pymobiledevice3') : null;
        const netmuxdSock = defaultNetmuxdSockPath(env);
        const useNetmuxdInstall = Boolean(pymdBin && netmuxdSock && existsSync(netmuxdSock));

        if (useNetmuxdInstall) {
          // 1. Register iPad UDID with Apple Developer account (idempotent; ignore if already registered)
          await runExec(plumeBin, ['account', 'register-device', '--udid', targetUdid, '--name', 'NoteComplete iPad'], { timeout: 30_000, env }).catch(() => {});
          // 2. Sign IPA offline with plumesign (no /var/run/usbmuxd needed)
          const signedPath = path.join(signerDir, `NoteComplete-signed-${cachedIpa.version}.ipa`);
          let signRes = await runInteractiveProcess(
            plumeBin,
            ['sign', '--package', cachedIpa.path, '--apple-id', '--output', signedPath],
            env,
            { label: 'plumesign', onSuccess: async () => ({ ok: true }) },
          );
          if (!signRes?.ok && signRes?.sessionExpired) {
            const relogin = await ensurePlumeLogin();
            if (!relogin?.ok) return relogin;
            await runExec(plumeBin, ['account', 'register-device', '--udid', targetUdid, '--name', 'NoteComplete iPad'], { timeout: 30_000, env }).catch(() => {});
            signRes = await runInteractiveProcess(
              plumeBin,
              ['sign', '--package', cachedIpa.path, '--apple-id', '--output', signedPath],
              env,
              { label: 'plumesign', onSuccess: async () => ({ ok: true }) },
            );
          }
          if (!signRes?.ok) return signRes;
          const result = await installNoteCompleteWithPymobiledevice(
            runExec, pymdBin, ['--usbmux', netmuxdSock, '--udid', targetUdid], signedPath, cachedIpa.version, { env },
          );
          if (!result.ok) return result;
          const record = await recordSign(targetUdid, cachedIpa.version);
          return {
            ...result,
            udid: targetUdid,
            version: cachedIpa.version,
            signedAt: record.signedAt,
            expiresAt: record.expiresAt,
            message: `NoteComplete ${cachedIpa.version} is installed on your iPad.` +
              (result.recovered ? ' The iPad confirmed the update after reconnecting.' : ''),
          };
        }

        return await runInteractiveProcess(
          plumeBin,
          ['sign', '--package', cachedIpa.path, '--apple-id', '--register-and-install', '--udid', targetUdid],
          env,
          {
            label: 'plumesign',
            onSuccess: async ({ stdout, stderr }) => {
              const record = await recordSign(targetUdid, cachedIpa.version);
              return {
                ok: true,
                udid: targetUdid,
                version: cachedIpa.version,
                signedAt: record.signedAt,
                expiresAt: record.expiresAt,
                message: `Signed and installed NoteComplete (${cachedIpa.version}) on device ${targetUdid} via plumesign.`,
                stdout,
                stderr,
              };
            },
          },
        );
      }

      // Fallback legacy signer: AltServer CLI
      let finalAppleId = String(appleId || '').trim();
      let finalPassword = String(password || '');
      if ((!finalAppleId || !finalPassword) && (useSaved || !finalPassword)) {
        const saved = await readSavedPassword();
        if (saved && (!finalAppleId || finalAppleId === saved.appleId)) {
          finalAppleId = saved.appleId;
          finalPassword = saved.password;
        }
      }

      if (!finalAppleId || !finalPassword) {
        return {
          ok: false,
          needsCredentials: true,
          udid: targetUdid,
          ipaPath: cachedIpa.path,
          message: 'Apple ID and password are required for AltServer refresh.',
          installHint: `Provide appleId and password, or refresh on-device in SideStore / AltStore using ${ALTSTORE_SOURCE_URL}.`,
        };
      }

      if (remember && appleId && password) {
        await saveCredentials(finalAppleId, finalPassword).catch(() => {});
      }

      await ensureOnDemandNetmuxd(tools);
      const anisette = await resolveAnisetteServer(tools);
      activeAnisetteUrl = anisette;
      const altEnv = { ALTSERVER_ANISETTE_SERVER: anisette, TZ: 'UTC' };
      const altArgs = [
        '-u', targetUdid,
        '-a', finalAppleId,
        '-p', finalPassword,
        cachedIpa.path,
      ];

      if (typeof execFile === 'function') {
        const { stdout, stderr } = await runExec(altBin, altArgs, { timeout: 120_000, env: altEnv });
        const record = await recordSign(targetUdid, cachedIpa.version);
        return {
          ok: true,
          udid: targetUdid,
          version: cachedIpa.version,
          signedAt: record.signedAt,
          expiresAt: record.expiresAt,
          message: `Refreshed NoteComplete (${cachedIpa.version}) on device ${targetUdid}.`,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
        };
      }

      return await runInteractiveProcess(
        altBin,
        altArgs,
        buildToolEnv(platform, altEnv),
        {
          label: 'AltServer',
          onSuccess: async ({ stdout, stderr }) => {
            const record = await recordSign(targetUdid, cachedIpa.version);
            return {
              ok: true,
              udid: targetUdid,
              version: cachedIpa.version,
              signedAt: record.signedAt,
              expiresAt: record.expiresAt,
              message: `Installed / refreshed NoteComplete (${cachedIpa.version}) on device ${targetUdid}.`,
              stdout,
              stderr,
            };
          },
        },
      );
    } catch (err) {
      return {
        ok: false,
        udid: String(udid || '').trim() || null,
        message: err?.stderr?.trim?.() || err?.message || String(err),
        installHint: 'Check that your iPad is unlocked, trusted, and your Apple ID / app-specific password is valid.',
      };
    }
  }

  async function fetchStoreIpa(kind = 'sidestore') {
    if (typeof fetchImpl !== 'function') {
      return { ok: false, message: 'Fetch is not available in this runtime.' };
    }
    const cleanKind = String(kind || 'sidestore').toLowerCase() === 'altstore' ? 'altstore' : 'sidestore';
    try {
      let dlUrl = '';
      let version = 'latest';
      if (cleanKind === 'sidestore') {
        const res = await fetchImpl(SIDESTORE_LATEST_RELEASE_URL, {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NoteComplete-Desktop' },
        });
        if (!res.ok) return { ok: false, message: `SideStore GitHub API returned HTTP ${res.status}.` };
        const rel = await res.json();
        const asset = (rel?.assets || []).find((a) => /^SideStore.*\.ipa$/i.test(String(a?.name || '')) && a?.browser_download_url);
        if (!asset) return { ok: false, message: 'No SideStore.ipa asset found on latest release.' };
        dlUrl = asset.browser_download_url;
        version = String(rel?.tag_name || 'latest');
      } else {
        const res = await fetchImpl(ALTSTORE_APPS_FEED_URL, { headers: { 'User-Agent': 'NoteComplete-Desktop' } });
        if (!res.ok) return { ok: false, message: `AltStore feed returned HTTP ${res.status}.` };
        const feed = await res.json();
        const app = (feed?.apps || []).find((a) => /altstore/i.test(String(a?.name || '')) || String(a?.bundleIdentifier || '').includes('AltStore'));
        const ver = app?.versions?.[0];
        dlUrl = ver?.downloadURL || app?.downloadURL || '';
        version = String(ver?.version || app?.version || 'latest');
        if (!dlUrl) return { ok: false, message: 'Could not locate AltStore .ipa download URL in apps.altstore.io.' };
      }
      const dlRes = await fetchImpl(dlUrl, { headers: { 'User-Agent': 'NoteComplete-Desktop' } });
      if (!dlRes.ok) return { ok: false, message: `Failed to download ${cleanKind} IPA (HTTP ${dlRes.status}).` };
      const bytes = Buffer.from(await dlRes.arrayBuffer());
      await mkdir(signerDir, { recursive: true });
      const fileName = `${cleanKind === 'sidestore' ? 'SideStore' : 'AltStore'}-${version.replace(/[^a-zA-Z0-9._-]/g, '_')}.ipa`;
      const destPath = path.join(signerDir, fileName);
      await writeFile(destPath, bytes);
      return { ok: true, kind: cleanKind, fileName, path: destPath, version };
    } catch (err) {
      return { ok: false, message: err?.message || String(err) };
    }
  }

  async function installStoreApp(kind = 'sidestore', udid = '', opts = {}) {
    const cleanKind = String(kind || 'sidestore').toLowerCase() === 'altstore' ? 'altstore' : 'sidestore';
    const label = cleanKind === 'sidestore' ? 'SideStore' : 'AltStore';
    try {
      const tools = await detectTools();
      const plumeBin = tools.plumesign?.installed ? (tools.plumesign.path || 'plumesign') : null;
      if (!plumeBin) {
        return { ok: false, message: 'plumesign is required to sign & renew SideStore / AltStore. Run the Linux setup command first.' };
      }
      await ensureOnDemandNetmuxd(tools);
      let targetUdid = String(udid || '').trim();
      if (!targetUdid) {
        const devices = await listDevices(tools);
        targetUdid = devices[0]?.udid || '';
      }
      if (!targetUdid) {
        return { ok: false, message: 'No iPad detected over USB or Wi-Fi.' };
      }
      const dl = await fetchStoreIpa(cleanKind);
      if (!dl.ok) return dl;

      const env = buildToolEnv(platform, { TZ: 'UTC', RUST_LOG: 'info' });
      const alreadyLoggedIn = await plumesignHasAccount(plumeBin);
      if (!alreadyLoggedIn) {
        let finalAppleId = String(opts.appleId || '').trim();
        let finalPassword = String(opts.password || '');
        if (!finalAppleId || !finalPassword) {
          const saved = await readSavedPassword();
          if (saved) { finalAppleId = saved.appleId; finalPassword = saved.password; }
        }
        if (!finalAppleId || !finalPassword) {
          return { ok: false, needsCredentials: true, message: `Sign in with your Apple ID first to install/renew ${label}.` };
        }
        const loginRes = await runPlumesignLogin(
          plumeBin,
          finalAppleId,
          finalPassword,
          env,
          { onSuccess: async () => ({ ok: true }) },
        );
        if (!loginRes?.ok) return loginRes;
      }

      await runExec(plumeBin, ['account', 'register-device', '--udid', targetUdid, '--name', 'NoteComplete iPad'], { timeout: 30_000, env }).catch(() => {});
      const signedPath = path.join(signerDir, `${label}-signed-${dl.version.replace(/[^a-zA-Z0-9._-]/g, '_')}.ipa`);
      const signRes = await runInteractiveProcess(
        plumeBin,
        ['sign', '--package', dl.path, '--apple-id', '--output', signedPath],
        env,
        { label: 'plumesign', onSuccess: async () => ({ ok: true }) },
      );
      if (!signRes?.ok) return signRes;

      const pymdBin = tools.pymobiledevice3?.installed ? (tools.pymobiledevice3.path || 'pymobiledevice3') : null;
      const netmuxdSock = defaultNetmuxdSockPath(env);
      if (pymdBin && netmuxdSock && existsSync(netmuxdSock)) {
        return await runInteractiveProcess(
          pymdBin,
          ['apps', 'install', '--usbmux', netmuxdSock, '--udid', targetUdid, signedPath],
          env,
          {
            label: 'pymobiledevice3',
            onSuccess: async ({ stdout, stderr }) => ({
              ok: true,
              udid: targetUdid,
              version: dl.version,
              message: `Installed / renewed ${label} (${dl.version}) on your iPad.`,
              stdout,
              stderr,
            }),
          },
        );
      }
      return await runInteractiveProcess(
        plumeBin,
        ['device', '-u', targetUdid, '-i', signedPath],
        env,
        {
          label: 'plumesign',
          onSuccess: async ({ stdout, stderr }) => ({
            ok: true,
            udid: targetUdid,
            version: dl.version,
            message: `Installed / renewed ${label} (${dl.version}) on your iPad.`,
            stdout,
            stderr,
          }),
        },
      );
    } catch (err) {
      return { ok: false, message: err?.stderr?.trim?.() || err?.message || String(err) };
    }
  }

  return {
    detectTools,
    listDevices,
    status,
    fetchLatestIpa,
    recordSign,
    refreshDevice,
    installStoreApp,
    loginAppleAccount,
    submitTwoFactor,
    getSavedCredentials,
    saveCredentials,
    clearSavedCredentials,
    startWebPortal,
    stopWebPortal,
    startAltServer,
    stopAltServer,
    stopOnDemandNetmuxd,
  };
}
