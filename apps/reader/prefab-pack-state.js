export const PACKS_KEY = 'notecomplete-prefab-packs';
const DEFAULT = { v: 1, all: true, packs: {}, off: [], hideMissing: false };

const browserStorage = () => {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage; } catch { return null; }
};
export function readPackState(storage = browserStorage()) {
  let saved = null;
  try { saved = JSON.parse(storage?.getItem(PACKS_KEY) || 'null'); } catch {   }
  if (!saved || typeof saved !== 'object') return structuredClone(DEFAULT);
  return {
    v: 1,
    all: saved.all !== false,
    packs: saved.packs && typeof saved.packs === 'object' ? { ...saved.packs } : {},
    off: Array.isArray(saved.off) ? saved.off.filter((id) => typeof id === 'string') : [],
    hideMissing: !!saved.hideMissing,
  };
}
export function writePackState(state, storage = browserStorage()) {
  try { storage?.setItem(PACKS_KEY, JSON.stringify(state)); } catch {   }
  return state;
}
export const packOn = (state, pack) => !!pack && (!!pack.core || (state.packs[pack.id] ?? state.all) === true);
export function withPack(state, packId, on, cardIds = []) {
  const next = { ...state, packs: { ...state.packs, [packId]: !!on } };
  if (on) next.off = state.off.filter((id) => !cardIds.includes(id));
  return next;
}
export const withCard = (state, cardId, on) => ({ ...state, off: on ? state.off.filter((id) => id !== cardId) : [...new Set([...state.off, cardId])] });

const leaves = (pack) => (pack.cards?.length ? pack.cards : [pack.id]);
export function treeState(packs, selected) {
  const out = { packs: {} };
  let on = 0, total = 0;
  for (const pack of packs) {
    const list = leaves(pack);
    const n = list.filter((id) => selected.has(id)).length;
    on += n; total += list.length;
    out.packs[pack.id] = n === 0 ? 'off' : n === list.length ? 'on' : 'some';
  }
  out.all = on === 0 ? 'off' : on === total ? 'on' : 'some';
  return out;
}
export function toggleNode(packs, selected, node, on) {
  const next = new Set(selected);
  const set = (ids, value) => { for (const id of ids) value ? next.add(id) : next.delete(id); };
  if (node === 'all') for (const p of packs) set(leaves(p), on);
  else {
    const pack = packs.find((p) => p.id === node);
    if (pack) set(leaves(pack), on);
    else next[on ? 'add' : 'delete'](node);
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const p of packs) {
      const any = leaves(p).some((id) => next.has(id));
      for (const need of p.requires || []) {
        const dep = packs.find((q) => q.id === need);
        if (!dep) continue;
        const depAny = leaves(dep).some((id) => next.has(id));
        if (any && !depAny) {
          if (!on && (node === dep.id || leaves(dep).includes(node))) set(leaves(p), false);
          else set(leaves(dep), true);
          changed = true;
        }
      }
    }
  }
  return next;
}
export function selectionFrom(packs, state) {
  const out = new Set();
  for (const p of packs) if (packOn(state, p)) for (const id of leaves(p)) if (!state.off.includes(id)) out.add(id);
  return out;
}
export function planFrom(packs, selected, state) {
  const tree = treeState(packs, selected);
  const install = [], remove = [];
  const keep = new Set(packs.filter((p) => p.core || tree.packs[p.id] !== 'off').map((p) => p.id));
  const next = { ...state, all: tree.all === 'on', packs: {}, off: [] };
  for (const p of packs) {
    const wanted = keep.has(p.id);
    if (!p.core) next.packs[p.id] = wanted;
    if (wanted && !packOn(state, p)) install.push(p.id);
    if (!wanted && packOn(state, p)) remove.push(p.id);
    if (wanted && p.cards?.length) for (const id of p.cards) if (!selected.has(id)) next.off.push(id);
  }
  return { install, remove, state: next };
}
