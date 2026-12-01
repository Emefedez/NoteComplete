import { createHash } from 'node:crypto';
import { chmod, rename, rm, stat, writeFile, readFile } from 'node:fs/promises';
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
  if (platform === 'darwin') return assets.find(a => new RegExp(`-mac-${arch}\\.dmg$`).test(a.name)) || null;
  if (platform === 'win32') return assets.find(a => /\.exe$/.test(a.name)) || null;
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
      install: platform === 'linux' && !!appImage && !!asset ? 'appimage' : 'page',
    };
  }
  async function stable() {
    const release = latestRelease(await fetchReleases());
    if (!release) throw Error('GitHub lists no release.');
    const asset = pickAsset(release, platform, arch);
    found = { release, asset };
    return { current: app.getVersion(), version: release.tag_name.replace(/^v/i, ''), page: release.html_url, install: platform === 'linux' && !!appImage && !!asset ? 'appimage' : 'page' };
  }
  async function install(progress = () => {}) {
    if (!found?.asset || !appImage) throw Error('This copy cannot update itself; download the new version from the release page.');
    const { release, asset } = found;
    const sumsAsset = release.assets.find(a => a.name === 'SHA256SUMS.txt');
    if (!sumsAsset) throw Error('The release has no checksums; not installing it.');
    const sums = parseSums(await (await fetch(sumsAsset.browser_download_url, { headers: { 'User-Agent': 'NoteComplete' } })).text());
    const expected = sums.get(asset.name);
    if (!expected) throw Error(`The checksums do not list ${asset.name}; not installing it.`);
    const response = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'NoteComplete' } });
    if (!response.ok || !response.body) throw Error(`Download failed (${response.status}).`);
    const total = Number(response.headers.get('content-length')) || asset.size || 0, chunks = [];
    let received = 0;
    for await (const chunk of response.body) { chunks.push(chunk); received += chunk.length; progress(total ? received / total : 0); }
    const bytes = Buffer.concat(chunks);
    if (createHash('sha256').update(bytes).digest('hex') !== expected) throw Error('The download does not match its checksum; not installing it.');
    const next = `${appImage}.download`, previous = `${appImage}.previous`;
    await writeFile(next, bytes);
    await chmod(next, (await stat(appImage)).mode | 0o755);
    await rm(previous, { force: true });
    await rename(appImage, previous);
    await rename(next, appImage);
    await remember({ available: null, installed: release.tag_name });
    return { version: release.tag_name.replace(/^v/i, '') };
  }
  return {
    check, install, stable,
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
