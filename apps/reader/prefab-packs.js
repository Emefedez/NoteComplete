import { packs, packById, packOf, loadModule, packsChanged, cards, moduleOf } from './prefab-registry.js';
import { readPackState, writePackState, withPack, withCard, packOn } from './prefab-pack-state.js';

const base = new URL('./', import.meta.url);
const local = () => typeof location === 'undefined' || !/^https?:$/.test(location.protocol);
let manifest = null;
async function precache() {
  if (manifest) return manifest;
  try {
    const r = await fetch(new URL('precache.json', base), { cache: 'no-cache' });
    manifest = r.ok ? await r.json() : {};
  } catch { manifest = {}; }
  return manifest;
}
export async function packFiles(id) {
  const m = await precache();
  if (m.packs?.[id]?.files) return m.packs[id].files;
  const out = {};
  for (const mod of packById(id)?.modules || []) {
    if (mod.load) out[`prefabs/${mod.folder}/render.js`] = 0;
    if (/\.js$/.test(mod.manifest.editor || '')) out[`prefabs/${mod.folder}/${mod.manifest.editor}`] = 0;
  }
  return out;
}
export async function packSizes() {
  const m = await precache();
  return Object.fromEntries(packs().map((p) => [p.id, m.packs?.[p.id]?.bytes || 0]));
}
export const formatSize = (bytes) => (!bytes ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export function packList(state = readPackState()) {
  const all = packs();
  return all.map((p) => ({ ...p, installed: packOn(state, p), neededBy: all.filter((q) => q.requires.includes(p.id) && packOn(state, q)).map((q) => q.id) }));
}
export const isInstalled = (id) => packOn(readPackState(), packById(id));
export function missingPackFor(spec) {
  const p = packOf(moduleOf(spec));
  return p && !packOn(readPackState(), p) ? packById(p.id) : null;
}
export function missingPackMessage(spec) {
  const missing = missingPackFor(spec);
  if (missing) return `The "${missing.label}" prefab pack is not installed on this device. Install it from Insert prefab or Help ▸ Setup wizard ▸ Prefabs.`;
  const m = moduleOf(spec);
  if (m && !m.ready) {
    const p = packOf(m);
    return `The "${p?.label || m.manifest.label || m.manifest.id}" prefab pack is not installed or its files are missing.`;
  }
  if (!m && spec?.module) return `Prefab module "${spec.module}" is not installed.`;
  if (!m && spec?.type) return `No installed prefab pack provides "${spec.type}".`;
  return null;
}
const listeners = new Set();
export const onPacks = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => { packsChanged(); for (const fn of listeners) fn(); };

async function download(files, onProgress, label) {
  const names = Object.keys(files);
  const total = names.reduce((n, f) => n + (files[f] || 0), 0);
  let done = 0, count = 0;
  const report = () => onProgress?.({ fraction: total ? done / total : count / Math.max(1, names.length), text: total ? `Downloading ${label}: ${formatSize(done) || '0 KB'} of ${formatSize(total)}` : `Downloading ${label}: ${count} of ${names.length} files` });
  report();
  const queue = [...names];
  const worker = async () => {
    for (let name; (name = queue.shift());) {
      const r = await fetch(new URL(name, base), { cache: 'no-cache' });
      if (!r.ok) throw Error(`${name} could not be downloaded (${r.status})`);
      await r.arrayBuffer();
      done += files[name] || 0; count++;
      report();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}
export async function installPack(id, onProgress = () => {}) {
  const pack = packById(id);
  if (!pack) throw Error(`There is no prefab pack "${id}".`);
  for (const need of pack.requires) if (!isInstalled(need)) await installPack(need, onProgress);
  if (!local()) await download(await packFiles(id), onProgress, pack.label);
  onProgress({ fraction: 1, text: `Starting ${pack.label}…` });
  for (const m of pack.modules) if (!(await loadModule(m))) throw Error(`The ${pack.label} pack could not start (${m.manifest.id}).`);
  const ids = cards({ all: true }).filter((c) => c.pack === id).map((c) => c.id);
  writePackState(withPack(readPackState(), id, true, ids));
  changed();
  return pack;
}
export async function removePack(id) {
  const pack = packById(id);
  if (!pack) return;
  if (pack.core) throw Error(`${pack.label} is always installed.`);
  const needs = packList().find((p) => p.id === id)?.neededBy || [];
  if (needs.length) throw Error(`${pack.label} is needed by ${needs.map((n) => packById(n)?.label || n).join(', ')}: remove that first.`);
  writePackState(withPack(readPackState(), id, false));
  changed();
  if (!local()) await forget(Object.keys(await packFiles(id))).catch(() => {});
}
export function setPrefabOn(cardId, on) {
  writePackState(withCard(readPackState(), cardId, on));
  changed();
}
export const hideMissing = () => readPackState().hideMissing;
export function setHideMissing(on) { writePackState({ ...readPackState(), hideMissing: !!on }); }
export async function applyPlan(plan, onProgress = () => {}) {
  const errors = [], packsNow = { ...plan.state.packs };
  for (const id of plan.install) { try { await installPack(id, onProgress); } catch (e) { errors.push(e.message); packsNow[id] = false; } }
  for (const id of plan.remove) { try { await removePack(id); } catch (e) { errors.push(e.message); packsNow[id] = true; } }
  writePackState({ ...plan.state, packs: packsNow, all: plan.state.all && !errors.length, hideMissing: readPackState().hideMissing });
  changed();
  return errors;
}

async function forget(names) {
  if (typeof caches === 'undefined') return;
  for (const key of await caches.keys()) {
    if (!key.startsWith('noteful-reader-')) continue;
    const cache = await caches.open(key);
    for (const request of await cache.keys()) {
      const name = decodeURIComponent(new URL(request.url).pathname.slice(base.pathname.length));
      if (names.includes(name)) await cache.delete(request);
    }
  }
}
export async function topUp() {
  if (local() || typeof caches === 'undefined' || !navigator.serviceWorker?.controller) return 0;
  const m = await precache();
  if (!m.packs || !m.files) return 0;
  const state = readPackState();
  let fetched = 0;
  for (const p of packs()) {
    if (p.core || !packOn(state, p) || !m.packs[p.id]) continue;
    for (const name of Object.keys(m.packs[p.id].files)) {
      if (await caches.match(new URL(`${name}?v=${m.files[name]}`, base).href)) continue;
      try { const r = await fetch(new URL(name, base), { cache: 'no-cache' }); if (r.ok) { await r.arrayBuffer(); fetched++; } } catch { return fetched; }
    }
  }
  return fetched;
}
