import { execFile as nodeExecFile, spawn as nodeSpawn } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(nodeExecFile);

export const ALTSTORE_SOURCE_URL = 'https://emefedez.github.io/NoteComplete/altstore-source.json';
export const GITHUB_LATEST_RELEASE_URL = 'https://api.github.com/repos/Emefedez/NoteComplete/releases/latest';
export const GITHUB_RELEASES_LIST_URL = 'https://api.github.com/repos/Emefedez/NoteComplete/releases?per_page=15';
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_THRESHOLD_MS = 5 * 24 * 60 * 60 * 1000; // > 5 days since last sign (within 48h of 7-day expiry)

export const IOS_SIGNER_TOOLS = [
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

export function createIosSigner({
  stateDir,
  execFile = null,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  platform = process.platform,
} = {}) {
  if (!stateDir) throw Error('createIosSigner requires stateDir.');

  const signerDir = path.join(path.resolve(stateDir), 'ios-signer');
  const historyFile = path.join(signerDir, 'signing-history.json');
  const metaFile = path.join(signerDir, 'ipa-meta.json');

  // On-demand netmuxd + AltServer lifecycle: starts only when checking/refreshing
  // or when the user explicitly toggles AltServer for AltStore sync, and shuts down
  // automatically so nothing runs permanently in the background.
  let onDemandMuxProc = null;
  let onDemandMuxTimer = null;
  let onDemandMuxSock = '';
  let onDemandAltProc = null;

  function stopAltServer() {
    if (onDemandAltProc) {
      try { onDemandAltProc.kill('SIGTERM'); } catch {}
      onDemandAltProc = null;
    }
    stopOnDemandNetmuxd();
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
    const anisette = process.env.ALTSERVER_ANISETTE_SERVER
      || (tools['anisette-v3-server']?.installed ? 'http://127.0.0.1:6969' : 'https://ani.sidestore.io');
    const env = buildToolEnv(platform, { ALTSERVER_ANISETTE_SERVER: anisette });
    try {
      const child = nodeSpawn(altBin, [], { stdio: 'ignore', env });
      onDemandAltProc = child;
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
        return { ok: false, running: false, message: 'AltServer exited immediately after starting.' };
      }
      return {
        ok: true,
        running: true,
        message: 'AltServer is running on demand. Open AltStore on your iPad now to sync the NoteComplete source.',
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
    if (existsSync(sock)) return; // already provided externally
    try {
      const bin = tools.netmuxd.path || 'netmuxd';
      const child = nodeSpawn(
        bin,
        ['--socket-path', sock, '--upstream-usbmuxd', '--plist-storage', '/var/lib/lockdown', '--disable-heartbeat'],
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
    const [devices, cachedIpa, rawHistory] = await Promise.all([
      listDevices(tools),
      getCachedIpa(),
      readHistory(),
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
      const version = String(release?.tag_name || extractVersionFromIpaName(safeName));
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

  async function refreshDevice(udid = '', { appleId = '', password = '' } = {}) {
    try {
      const tools = await detectTools();
      const altBin = tools.altserver?.installed
        ? (tools.altserver.path || 'altserver')
        : (tools.AltServer?.installed ? (tools.AltServer.path || 'AltServer') : null);

      if (!altBin) {
        return {
          ok: false,
          message: 'AltServer CLI was not found on this computer.',
          installHint: `Install AltServer / altserver-linux (or use SideStore on iPad with ${ALTSTORE_SOURCE_URL}) to refresh NoteComplete every 7 days for free.`,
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

      if (!appleId || !password) {
        return {
          ok: false,
          needsCredentials: true,
          udid: targetUdid,
          ipaPath: cachedIpa.path,
          message: 'Apple ID and password are required for non-interactive AltServer refresh.',
          installHint: `Provide appleId and password, or refresh on-device in SideStore / AltStore using ${ALTSTORE_SOURCE_URL}.`,
        };
      }

      await ensureOnDemandNetmuxd(tools);
      const altEnv = !process.env.ALTSERVER_ANISETTE_SERVER
        ? {
            ALTSERVER_ANISETTE_SERVER: tools['anisette-v3-server']?.installed
              ? 'http://127.0.0.1:6969'
              : 'https://ani.sidestore.io',
          }
        : undefined;
      const { stdout, stderr } = await runExec(altBin, [
        '-u', targetUdid,
        '-a', String(appleId),
        '-p', String(password),
        cachedIpa.path,
      ], { timeout: 120_000, ...(altEnv ? { env: altEnv } : {}) });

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
    } catch (err) {
      return {
        ok: false,
        udid: String(udid || '').trim() || null,
        message: err?.stderr?.trim?.() || err?.message || String(err),
        installHint: 'Check that your iPad is unlocked, trusted, and your Apple ID / app-specific password is valid.',
      };
    }
  }

  return {
    detectTools,
    listDevices,
    status,
    fetchLatestIpa,
    recordSign,
    refreshDevice,
    startAltServer,
    stopAltServer,
    stopOnDemandNetmuxd,
  };
}
