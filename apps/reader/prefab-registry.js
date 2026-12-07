import { MODULES as SHIPPED, PACKS as PACK_INFO } from './prefabs/index.js';
import { readPackState, packOn } from './prefab-pack-state.js';

export const API = 1;
const modules = [];
let cardCache = null;

const GROUP_LABELS = { basic: 'Tables and graphs', exam: 'Exam figures', diagram: 'Diagrams' };

export function addModule(manifest, code = {}, { folder = manifest?.id, source = 'added', base = '', load = null, cards = null } = {}) {
  const problem = manifestProblem(manifest);
  if (problem) throw Error(`Prefab module ${manifest?.id || folder}: ${problem}`);
  const at = modules.findIndex((m) => m.manifest.id === manifest.id);
  const entry = {
    manifest,
    code: code || {},
    folder,
    source,
    base,
    load,
    lightCards: cards,
    loaded: !load,
    loadFailed: false,
    _loading: null,
    get ready() { return this.loaded || (!!this.load && !this.loadFailed); },
    set ready(value) { this.loaded = !!value; if (value) this.loadFailed = false; },
  };
  if (at >= 0) modules[at] = entry;
  else modules.push(entry);
  cardCache = null;
  for (const listener of listeners) listener();
  return entry;
}
export function manifestProblem(m) {
  if (!m || typeof m !== 'object') return 'no module.json';
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(m.id || '')) return 'its id must be lower-case letters, digits and dashes';
  if (m.api !== API) return `it was written for api ${m.api}, this app has api ${API}`;
  if (!['type', 'custom', 'window'].includes(m.kind)) return 'its kind must be "type", "custom" or "window"';
  if (m.prefabs !== 'code' && !Array.isArray(m.prefabs)) return 'it lists no prefabs';
  return '';
}
const listeners = new Set();
export const onModules = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const listModules = () => [...modules];
export const moduleBase = (m) => m.base || new URL(`./prefabs/${m.folder}/`, import.meta.url).href;
export const moduleById = (id) => modules.find((m) => m.manifest.id === id) || null;

export function packOf(m) {
  if (!m || m.source === 'folder' || m.source === 'added') return null;
  const id = String(m.manifest.pack || m.manifest.id);
  const info = PACK_INFO[id] || {};
  return { id, label: info.label || m.manifest.label || id, summary: info.summary || '', icon: info.icon || 'graph', order: info.order ?? 1000, core: !!info.core, requires: info.requires || [] };
}
export function packs() {
  const out = new Map();
  for (const m of modules) {
    const p = packOf(m);
    if (!p) continue;
    if (!out.has(p.id)) out.set(p.id, { ...p, modules: [] });
    out.get(p.id).modules.push(m);
  }
  return [...out.values()].sort((a, b) => a.order - b.order);
}
export const packById = (id) => packs().find((p) => p.id === id) || null;
export function packInstalled(packOrId, state = readPackState()) {
  const p = typeof packOrId === 'string' ? packById(packOrId) : packOrId;
  return !p || packOn(state, p);
}
const moduleInstalled = (m, state) => packInstalled(packOf(m), state);
export async function loadModule(m) {
  if (!m) return false;
  if (m.loaded) return true;
  if (!m.load) { m.loaded = true; return true; }
  if (m._loading) return m._loading;
  m._loading = (async () => {
    try {
      m.code = { ...(await m.load()) };
      m.loaded = true;
      m.loadFailed = false;
    } catch (e) {
      m.loadFailed = true;
      console.warn(`Prefab module ${m.manifest.id}:`, e);
      return false;
    } finally {
      m._loading = null;
    }
    cardCache = null;
    for (const listener of listeners) listener();
    return true;
  })();
  return m._loading;
}
export async function ensureModuleLoaded(target) {
  if (!target) return false;
  let m = null;
  if (typeof target === 'string') {
    m = modules.find((q) => q.manifest.id === target) || null;
  } else if (typeof target === 'object') {
    m = moduleOf(target)
      || modules.find((q) => q.manifest.id === target.module)
      || modules.find((q) => (q.manifest.types || []).includes(target.type))
      || null;
  }
  if (!m) return false;
  if (m.loaded) return true;
  return loadModule(m);
}
export function packsChanged() {
  cardCache = null;
  for (const listener of listeners) listener();
}

for (const m of SHIPPED) addModule(m.manifest, m.code, { folder: m.folder, source: 'shipped', load: m.load || null, cards: m.cards || null });

const kindOf = (m) => m.manifest.legacyKind || (m.manifest.output === 'items' ? m.manifest.id : 'prefab');

export function cards({ all = false } = {}) {
  if (!cardCache) {
    const state = readPackState();
    const out = [];
    for (const m of modules) {
      let list = m.manifest.prefabs;
      if (list === 'code') {
        if (!m.loaded) list = m.lightCards || [];
        else { try { list = m.code.prefabs?.() || []; } catch (e) { console.warn(`Prefab module ${m.manifest.id}:`, e); list = []; } }
      }
      const pack = packOf(m);
      const missing = m.loadFailed || !moduleInstalled(m, state);
      for (const card of list) {
        if (!card?.id || out.some((c) => c.id === card.id)) continue;
        out.push({ ...card, kind: kindOf(m), module: m.manifest.id, pack: pack?.id || '', group: card.group || m.manifest.id, ...(card.spec ? { spec: structuredClone(card.spec) } : {}), missing, off: !missing && state.off.includes(card.id) });
      }
    }
    cardCache = { all: out, usable: out.filter((c) => !c.missing && !c.off) };
  }
  return all ? cardCache.all : cardCache.usable;
}

export function groups({ all = false } = {}) {
  const seen = [];
  const list = cards({ all });
  for (const id of ['basic', 'exam', 'diagram', ...list.map((c) => c.group)]) if (!seen.includes(id)) seen.push(id);
  return seen.filter((id) => list.some((c) => c.group === id)).map((id) => [id, GROUP_LABELS[id] || modules.map((m) => m.manifest.groups?.[id]).find(Boolean) || id]);
}

export function moduleOf(spec) {
  if (!spec || typeof spec !== 'object') return null;
  if (spec.module) { const m = moduleById(spec.module); if (m) return m; }
  return modules.find((m) => (m.manifest.types || []).includes(spec.type)) || null;
}
export function stamp(spec) {
  const m = moduleOf(spec);
  return m && spec && !spec.module ? { module: m.manifest.id, ...spec } : spec;
}
export function renderSpec(spec) {
  let m = moduleOf(spec);
  if (m && !m.code.render) {
    if (!m.loaded && m.load) loadModule(m);
    const fallback = modules.find((q) => q.code.render && (q.manifest.types || []).includes(spec.type)) || null;
    if (fallback) m = fallback;
    else {
      const owner = modules.find((q) => q !== m && !q.loaded && q.load && (q.manifest.types || []).includes(spec.type));
      if (owner) loadModule(owner);
    }
  }
  if (!m?.code.render) return null;
  const out = m.code.render(spec);
  return out?.svg ? out : null;
}
export function nameOf(spec) {
  const m = moduleOf(spec);
  const own = (m?.code.name && m.code.name(spec)) || m?.manifest.names?.[spec?.type];
  if (own || !m) return own || 'Prefab';
  const owner = modules.find((q) => q !== m && (q.manifest.types || []).includes(spec?.type));
  return (owner?.code.name && owner.code.name(spec)) || owner?.manifest.names?.[spec?.type] || 'Prefab';
}

export const EDITORS = ['chart-editor', 'uml-editor', 'graph', 'table', 'data'];
const BASES = { 'grid-paint': 'chart-editor', bars: 'chart-editor', plot: 'chart-editor', diagram: 'uml-editor', json: 'data' };
export function editorOf(spec) {
  let m = moduleOf(spec);
  const seen = new Set();
  while (m && !seen.has(m)) {
    seen.add(m);
    const { kind, base, editor } = m.manifest;
    const name = String((kind === 'type' && base) || editor || '');
    if (!name) break;
    if (/\.js$/.test(name)) return { editor: 'module', module: m };
    if (EDITORS.includes(name)) return { editor: name, module: m };
    if (BASES[name]) return { editor: BASES[name], module: m };
    m = moduleById(name);
  }
  return { editor: '', module: m || moduleOf(spec) };
}
