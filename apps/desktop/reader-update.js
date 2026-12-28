import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assetPath } from './asset-path.js';
import { newer } from './updater.js';

const base = 'https://emefedez.github.io/NoteComplete/';
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const manifestAt = async root => JSON.parse(await readFile(path.join(root, 'precache.json'), 'utf8'));

export async function readerUpdater({ bundled, storage, version, fetcher = fetch, allowDesktopShell = false }) {
  const original = await manifestAt(bundled).catch(() => null);
  const marker = path.join(storage, 'current.json');
  const nativeMatches = manifest =>
    (original?.native?.desktop && manifest?.native?.desktop === original.native.desktop) ||
    (allowDesktopShell && original?.native?.desktopShell && manifest?.native?.desktopShell === original.native.desktopShell);
  const compatible = manifest => nativeMatches(manifest) &&
    /^\d+\.\d+\.\d+$/.test(manifest.version) &&
    (manifest.version === version || newer(manifest.version, version));
  let root = bundled, current = original;
  if (original?.version === version && /^\d+\.\d+\.\d+$/.test(version)) {
    try {
      const saved = JSON.parse(await readFile(marker, 'utf8'));
      if (saved.bundle === version && /^reader-[a-zA-Z0-9]+$/.test(saved.directory)) {
        const candidate = path.join(storage, saved.directory);
        const manifest = await manifestAt(candidate);
        if (compatible(manifest)) { root = candidate; current = manifest; }
      }
    } catch { }
  }
  // The primary instance can retire old generations before serving any reader windows.
  for (const entry of await readdir(storage).catch(() => [])) {
    const directory = path.join(storage, entry);
    if (/^reader-[a-zA-Z0-9]+$/.test(entry) && directory !== root) {
      await rm(directory, { recursive: true, force: true }).catch(() => {});
    }
  }
  async function get(name, hash) {
    const url = new URL(name.split('/').map(encodeURIComponent).join('/'), base);
    if (hash) url.searchParams.set('v', hash);
    const response = await fetcher(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw Error(`Could not fetch ${name} (HTTP ${response.status}).`);
    return Buffer.from(await response.arrayBuffer());
  }
  let pending, checking;
  async function check() {
    if (original?.version !== version || !/^\d+\.\d+\.\d+$/.test(version)) return null;
    if (pending) return pending;
    const bytes = await get('reader-update.json');
    const remote = JSON.parse(bytes);
    if (!compatible(remote) || newer(current.version, remote.version) || !remote.files?.['index.html']) return null;
    const entries = Object.entries(remote.files);
    for (const [name, hash] of entries) {
      if (!/^[a-f0-9]{16}$/.test(hash) || name.includes('\\') || name.split('/').some(part => !part || part.startsWith('.')) || name === 'precache.json') {
        throw Error('Invalid reader update manifest.');
      }
      assetPath(bundled, `notecomplete://reader/${name.split('/').map(encodeURIComponent).join('/')}`);
    }
    if (entries.length === Object.keys(current.files).length && entries.every(([name, hash]) => current.files[name] === hash)) return null;

    await mkdir(storage, { recursive: true });
    const staging = await mkdtemp(path.join(storage, 'reader-'));
    try {
      for (const [name, hash] of entries) {
        let data;
        if (current.files[name] === hash) data = await readFile(path.join(root, name)).catch(() => null);
        if (!data || digest(data) !== hash) data = await get(name === 'index.html' ? 'app.html' : name, hash);
        if (digest(data) !== hash) throw Error(`Reader update checksum mismatch for ${name}.`);
        const target = path.join(staging, name);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, data);
      }
      await writeFile(path.join(staging, 'precache.json'), bytes);
      await writeFile(marker + '.tmp', JSON.stringify({ bundle: version, directory: path.basename(staging) }));
      await rename(marker + '.tmp', marker);
      pending = remote.version;
      return pending;
    } catch (error) {
      await rm(staging, { recursive: true, force: true });
      throw error;
    }
  }
  return {
    root,
    version: current?.version || version,
    check() {
      checking ??= check().finally(() => { checking = null; });
      return checking;
    },
  };
}
