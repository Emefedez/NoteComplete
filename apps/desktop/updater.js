import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { chmod, lstat, mkdir, mkdtemp, readdir, rename, rm, stat, writeFile, readFile } from 'node:fs/promises';
import { spawn as spawnProcess } from 'node:child_process';
import { homedir } from 'node:os';

const { REPOSITORY, parseVersion, newer, latestRelease, releasesFromWeb } = await import(
  process.versions.electron ? './reader/release-feed.js' : '../reader/release-feed.js'
);
export { REPOSITORY, parseVersion, newer, latestRelease };
export const CHECK_EVERY = 60 * 60 * 1000;

export function pickAsset(release, platform, arch) {
  const assets = release?.assets || [];
  if (platform === 'linux') return assets.find(a => new RegExp(`-linux-${arch === 'x64' ? '(x64|x86_64)' : arch}\\.AppImage$`).test(a.name)) || null;
  const version = String(release?.tag_name || '').replace(/^v/i, '');
  if (!parseVersion(version) || !/^[a-z0-9.+-]+$/i.test(version)) return null;
  if (platform === 'darwin' && ['arm64', 'x64'].includes(arch))
    return assets.find(a => a.name === `NoteComplete-${version}-mac-${arch}.dmg`) || null;
  if (platform === 'win32' && ['arm64', 'x64', 'ia32'].includes(arch))
    return assets.find(a => a.name === `NoteComplete-${version}-win-${arch}.exe`)
      || (arch === 'x64' && assets.find(a => a.name === `NoteComplete Setup ${version}.exe`)) || null;
  return null;
}

export function parseSums(text) {
  const sums = new Map();
  for (const line of String(text).split('\n')) {
    const m = line.trim().match(/^([0-9a-f]{64})\s+\*?(?:\.\/)?(.+)$/i);
    if (m) sums.set(m[2], m[1].toLowerCase());
  }
  return sums;
}

export function updater({ app, fetch = globalThis.fetch, stateFile, appImage = process.env.APPIMAGE || '', platform = process.platform, arch = process.arch, now = () => Date.now(), spawn = spawnProcess, pid = process.pid, env = process.env }) {
  let found = null;
  const state = async () => { try { return JSON.parse(await readFile(stateFile, 'utf8')); } catch { return {}; } };
  const remember = async patch => { await writeFile(stateFile, JSON.stringify({ ...(await state()), ...patch })).catch(() => {}); };
  const api = async path => {
    const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/${path}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NoteComplete' } });
    if (!response.ok) throw Error(`GitHub answered ${response.status}`);
    return response.json();
  };
  const fetchReleases = () => api('releases?per_page=10').catch(async (err) => {
    try { return await releasesFromWeb(fetch, {
      atomHeaders: { Accept: 'application/atom+xml, text/xml', 'User-Agent': 'NoteComplete' },
      assetHeaders: { 'User-Agent': 'NoteComplete' },
    }); } catch { throw err; }
  });
  function installMode(release, asset) {
    if (platform === 'linux' && appImage && asset) return 'appimage';
    if (asset && ['win32', 'darwin'].includes(platform) && release.assets.some(a => a.name === 'SHA256SUMS.txt')) return 'download';
    return 'page';
  }
  async function check({ manual = false } = {}) {
    const s = await state();
    if (!manual && s.checkOnOpen === false) return { current: app.getVersion(), disabled: true };
    if (!manual && s.lastCheck && now() - s.lastCheck < CHECK_EVERY && !s.available) return { current: app.getVersion(), recent: true };
    const release = latestRelease(await fetchReleases());
    await remember({ lastCheck: now() });
    const current = app.getVersion();
    const beta = parseVersion(current)?.pre.startsWith('branch.') ? parseVersion(current).parts.join('.') : null;
    if (!release || !newer(release.tag_name, beta || current)) { found = null; await remember({ available: null }); return { current }; }
    const asset = pickAsset(release, platform, arch);
    const version = release.tag_name.replace(/^v/i, '');
    found = { release, asset };
    await remember({ available: version });
    return {
      current, version, page: release.html_url, skipped: !manual && s.skip === version,
      install: installMode(release, asset),
    };
  }
  async function stable() {
    const release = latestRelease(await fetchReleases());
    if (!release) throw Error('GitHub lists no release.');
    const asset = pickAsset(release, platform, arch);
    found = { release, asset };
    return { current: app.getVersion(), version: release.tag_name.replace(/^v/i, ''), page: release.html_url, install: installMode(release, asset) };
  }
  let downloading;
  async function download(progress = () => {}) {
    if (!found?.asset || installMode(found.release, found.asset) === 'page') throw Error('This copy cannot update itself; download the new version from the release page.');
    const { release, asset } = found;
    const sumsAsset = release.assets.find(a => a.name === 'SHA256SUMS.txt');
    if (!sumsAsset) throw Error('The release has no checksums; not installing it.');
    const manifest = await fetch(sumsAsset.browser_download_url, { headers: { 'User-Agent': 'NoteComplete' } });
    if (!manifest.ok) throw Error(`Checksum download failed (${manifest.status}).`);
    const sums = parseSums(await manifest.text());
    const expected = sums.get(asset.name);
    if (!expected) throw Error(`The checksums do not list ${asset.name}; not installing it.`);
    const isInstaller = platform !== 'linux';
    const parent = isInstaller ? app.getPath('downloads') : path.dirname(appImage);
    const updateDir = isInstaller ? path.join(parent, 'NoteComplete-update') : null;
    if (isInstaller) {
      const cached = (await state()).download;
      const candidateDir = cached?.directory === 'NoteComplete-update' || /^NoteComplete-update-[a-zA-Z0-9]{6}$/.test(cached?.directory || '')
        ? path.join(parent, cached.directory)
        : updateDir;
      if (cached?.asset === asset.name) {
        const file = path.join(candidateDir, asset.name);
        try {
          if ((await lstat(candidateDir)).isDirectory() && (await lstat(file)).isFile()) {
            const hash = createHash('sha256');
            for await (const chunk of createReadStream(file)) hash.update(chunk);
            if (hash.digest('hex') === expected) return { version: release.tag_name.replace(/^v/i, ''), path: file };
          }
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
    const response = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'NoteComplete' } });
    if (!response.ok || !response.body) throw Error(`Download failed (${response.status}).`);
    if (isInstaller) await mkdir(updateDir, { recursive: true });
    const staging = isInstaller ? updateDir : await mkdtemp(path.join(parent, 'NoteComplete-update-'));
    const partial = path.join(staging, `download-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.partial`);
    const version = release.tag_name.replace(/^v/i, '');
    let saved = false;
    let outStream = null;
    try {
      const total = Number(response.headers.get('content-length')) || asset.size || 0;
      const hash = createHash('sha256');
      let received = 0;
      outStream = createWriteStream(partial, { flags: 'wx', mode: 0o600 });
      await pipeline(response.body, async function* (chunks) {
        for await (const chunk of chunks) {
          hash.update(chunk);
          received += chunk.length;
          progress(total ? received / total : 0);
          yield chunk;
        }
      }, outStream);
      if (hash.digest('hex') !== expected) throw Error('The download does not match its checksum; not installing it.');
      if (isInstaller) {
        // Remove previous installer copies inside NoteComplete-update and any legacy random folders.
        for (const entry of await readdir(updateDir).catch(() => [])) {
          const full = path.join(updateDir, entry);
          if (full !== partial) await rm(full, { recursive: true, force: true }).catch(() => {});
        }
        for (const entry of await readdir(parent).catch(() => [])) {
          if (/^NoteComplete-update-[a-zA-Z0-9]{6}$/.test(entry)) {
            await rm(path.join(parent, entry), { recursive: true, force: true }).catch(() => {});
          }
        }
        const destination = path.join(updateDir, asset.name);
        await rename(partial, destination);
        saved = true;
        await remember({ download: { asset: asset.name, directory: 'NoteComplete-update' } });
        return { version, path: destination };
      }
      const previous = `${appImage}.previous`;
      await chmod(partial, (await stat(appImage)).mode | 0o755);
      await rm(previous, { force: true });
      await rename(appImage, previous);
      try { await rename(partial, appImage); } catch (error) { await rename(previous, appImage); throw error; }
      await remember({ available: null, installed: release.tag_name });
      return { version };
    } finally {
      if (!saved) {
        if (outStream && !outStream.closed) {
          outStream.destroy();
          await new Promise(r => outStream.once('close', r));
        }
        if (isInstaller) {
          await rm(partial, { force: true, maxRetries: 5, retryDelay: 20 }).catch(() => {});
          const leftover = await readdir(updateDir).catch(() => []);
          if (!leftover.length) await rm(updateDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 }).catch(() => {});
        } else {
          await rm(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
        }
      }
    }
  }
  return {
    check, stable,
    install(progress) {
      downloading ??= download(progress).finally(() => { downloading = null; });
      return downloading;
    },
    skip: version => remember({ skip: version }),
    setCheckOnOpen: on => remember({ checkOnOpen: !!on }),
    settings: async () => ({ checkOnOpen: (await state()).checkOnOpen !== false, current: app.getVersion() }),
    restart: () => {
      app.releaseSingleInstanceLock?.();
      if (platform === 'linux' && appImage) {
        const clean = { ...env };
        for (const name of ['APPDIR', 'APPIMAGE', 'ARGV0', 'OWD']) delete clean[name];
        const wait = 'i=0; while kill -0 "$1" 2>/dev/null && [ $i -lt 50 ]; do sleep 0.2; i=$((i+1)); done; exec "$0"';
        spawn('/bin/sh', ['-c', wait, appImage, String(pid)], { detached: true, stdio: 'ignore', env: clean, cwd: homedir() }).unref();
      } else app.relaunch();
      app.exit(0);
    },
  };
}
