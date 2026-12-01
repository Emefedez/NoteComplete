import path from 'node:path';
import { readFile, writeFile, readdir, mkdir, stat } from 'node:fs/promises';

export const USER_PREFIX = 'prefabs-user/';

export function prefabFolder({ settingsFile, shipped }) {
  async function settings() {
    try { return JSON.parse(await readFile(settingsFile, 'utf8')); } catch { return {}; }
  }
  async function save(next) {
    await writeFile(settingsFile, JSON.stringify(next));
  }
  async function folder() {
    const s = await settings();
    if (!s.folder) return null;
    try { if ((await stat(s.folder)).isDirectory()) return s.folder; } catch {   }
    return null;
  }
  return {
    folder,
    async use(dir) { await save({ ...(await settings()), folder: dir ? path.resolve(dir) : null }); return folder(); },
    async copyTo(dir) {
      let target = path.resolve(dir);
      if ((await readdir(target).catch(() => [])).length) target = path.join(target, 'prefabs');
      await copyTree(shipped, target, { skip: (rel) => rel.split(path.sep)[0] === 'kit' || rel === 'index.js' });
      await save({ ...(await settings()), folder: target });
      return target;
    },
    async list() {
      const dir = await folder();
      return { folder: dir, shipped: await manifests(shipped), modules: dir ? await manifests(dir) : [] };
    },
  };
}

async function manifests(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.') || entry.name === 'kit') continue;
    try {
      const manifest = JSON.parse(await readFile(path.join(dir, entry.name, 'module.json'), 'utf8'));
      let render = false;
      try { render = (await stat(path.join(dir, entry.name, 'render.js'))).isFile(); } catch {   }
      out.push({ folder: entry.name, manifest, render });
    } catch {   }
  }
  return out;
}

async function copyTree(from, to, { skip = () => false } = {}, rel = '') {
  await mkdir(path.join(to, rel), { recursive: true });
  for (const entry of await readdir(path.join(from, rel), { withFileTypes: true })) {
    const child = path.join(rel, entry.name);
    if (skip(child)) continue;
    if (entry.isDirectory()) await copyTree(from, to, { skip }, child);
    else {
      const target = path.join(to, child);
      try { await stat(target); continue; } catch {   }
      await writeFile(target, await readFile(path.join(from, child)));
    }
  }
}

export function userPrefabPath(relative, { folder, shipped }) {
  if (!relative.startsWith(USER_PREFIX)) return null;
  const rest = relative.slice(USER_PREFIX.length);
  if (rest.split(/[\\/]/).some((part) => part.startsWith('.') || part === '')) return null;
  const base = rest.split('/')[0] === 'kit' ? shipped : folder;
  if (!base) return null;
  const file = path.resolve(base, rest);
  return file.startsWith(path.resolve(base) + path.sep) ? file : null;
}
