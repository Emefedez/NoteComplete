import { execFile as nodeExecFile } from 'node:child_process';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(nodeExecFile);

export const ALTSTORE_SOURCE_URL = 'https://emefedez.github.io/NoteComplete/altstore-source.json';
export const GITHUB_LATEST_RELEASE_URL = 'https://api.github.com/repos/Emefedez/NoteComplete/releases/latest';
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_THRESHOLD_MS = 5 * 24 * 60 * 60 * 1000; // > 5 days since last sign (within 48h of 7-day expiry)

export const IOS_SIGNER_TOOLS = [
  'idevice_id',
  'ideviceinfo',
  'altserver',
  'AltServer',
  'netmuxd',
  'usbmuxd',
  'SideServer',
];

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

  async function runExec(cmd, args = [], opts = {}) {
    if (typeof execFile === 'function') {
      const out = await execFile(cmd, args, { timeout: 60_000, ...opts });
      if (typeof out === 'string') return { stdout: out, stderr: '' };
      return { stdout: String(out?.stdout || ''), stderr: String(out?.stderr || '') };
    }
    const res = await execFileAsync(cmd, args, { timeout: 60_000, ...opts });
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
    try {
      const { stdout } = await runExec(tools.idevice_id.path || 'idevice_id', ['-l'], { timeout: 10_000 });
      const udids = [...new Set(stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
      const devices = await Promise.all(
        udids.map(async (udid) => {
          let name = '';
          if (tools.ideviceinfo?.installed) {
            try {
              const info = await runExec(tools.ideviceinfo.path || 'ideviceinfo', ['-u', udid, '-k', 'DeviceName'], { timeout: 5000 });
              name = info.stdout.trim();
            } catch {
              // Optional device name lookup failed; keep fallback label
            }
          }
          return { udid, name: name || 'iOS / iPadOS Device' };
        }),
      );
      return devices;
    } catch {
      return [];
    }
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
      const release = await relRes.json();
      const assets = Array.isArray(release?.assets) ? release.assets : [];
      const ipaAsset = assets.find((a) => /^NoteComplete-iPad-.*\.ipa$/i.test(String(a?.name || '')));
      if (!ipaAsset || !ipaAsset.browser_download_url) {
        return { ok: false, message: 'No NoteComplete-iPad-*.ipa asset found in the latest release.' };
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

      const { stdout, stderr } = await runExec(altBin, [
        '-u', targetUdid,
        '-a', String(appleId),
        '-p', String(password),
        cachedIpa.path,
      ], { timeout: 120_000 });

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
  };
}
