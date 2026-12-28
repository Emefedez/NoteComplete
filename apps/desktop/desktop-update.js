import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assetPath } from './asset-path.js';
import { newer } from './updater.js';

const base = 'https://emefedez.github.io/NoteComplete/';
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const manifestAt = async root => JSON.parse(await readFile(path.join(root, 'desktop-manifest.json'), 'utf8'));

export async function desktopUpdater({ bundled, storage, version, fetcher = fetch }) {
  const original = await manifestAt(bundled).catch(() => null);
  const marker = path.join(storage, 'current.json');
  const compatible = manifest => original?.native?.desktopShell &&
    manifest?.native?.desktopShell === original.native.desktopShell &&
    /^\d+\.\d+\.\d+$/.test(manifest.version) &&
    (manifest.version === version || newer(manifest.version, version));

  let root = bundled, current = original;
  if (original?.version === version && /^\d+\.\d+\.\d+$/.test(version)) {
    try {
      const saved = JSON.parse(await readFile(marker, 'utf8'));
      if (saved.bundle === version && /^desktop-[a-zA-Z0-9]+$/.test(saved.directory)) {
        const candidate = path.join(storage, saved.directory);
        const manifest = await manifestAt(candidate);
        if (compatible(manifest)) { root = candidate; current = manifest; }
      }
    } catch { }
  }

  for (const entry of await readdir(storage).catch(() => [])) {
    const directory = path.join(storage, entry);
    if (/^desktop-[a-zA-Z0-9]+$/.test(entry) && directory !== root) {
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
    const bytes = await get('desktop-update.json');
    const remote = JSON.parse(bytes);
    if (!compatible(remote) || newer(current.version, remote.version) || !remote.files?.['main.js']) return null;
    const entries = Object.entries(remote.files);
    for (const [name, hash] of entries) {
      if (!/^[a-f0-9]{16}$/.test(hash) || name.includes('\\') || name.split('/').some(part => !part || part.startsWith('.')) || name === 'desktop-manifest.json' || name === 'package.json') {
        throw Error('Invalid desktop update manifest.');
      }
      assetPath(bundled, `notecomplete://reader/${name.split('/').map(encodeURIComponent).join('/')}`);
    }
    if (entries.length === Object.keys(current.files || {}).length && entries.every(([name, hash]) => current.files?.[name] === hash)) return null;

    await mkdir(storage, { recursive: true });
    const staging = await mkdtemp(path.join(storage, 'desktop-'));
    try {
      await writeFile(path.join(staging, 'package.json'), JSON.stringify({ type: 'module' }) + '\n');
      for (const [name, hash] of entries) {
        let data;
        if (current.files?.[name] === hash) data = await readFile(path.join(root, name)).catch(() => null);
        if (!data || digest(data) !== hash) data = await get(`desktop-files/${name}`, hash);
        if (digest(data) !== hash) throw Error(`Desktop update checksum mismatch for ${name}.`);
        const target = path.join(staging, name);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, data);
      }
      await writeFile(path.join(staging, 'desktop-manifest.json'), bytes);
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
    shell: original?.native?.desktopShell || null,
    check() {
      checking ??= check().finally(() => { checking = null; });
      return checking;
    },
  };
}
