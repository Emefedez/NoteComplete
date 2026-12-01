
const PREFIX = 'notecomplete.palette.';
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export function orderedIds(name, ids, storage = store()) {
  let kept = [];
  try { kept = JSON.parse(storage?.getItem(PREFIX + name) || '[]'); } catch {   }
  if (!Array.isArray(kept)) kept = [];
  const known = kept.filter((id) => ids.includes(id));
  const out = [...known];
  ids.forEach((id, i) => {
    if (out.includes(id)) return;
    const before = ids.slice(0, i).reverse().find((q) => out.includes(q));
    out.splice(before == null ? 0 : out.indexOf(before) + 1, 0, id);
  });
  return out;
}
export function saveOrder(name, ids, storage = store()) {
  try { storage?.setItem(PREFIX + name, JSON.stringify(ids)); } catch {   }
}

export const keyFor = (index) => (index < 9 ? String(index + 1) : index === 9 ? '0' : '');
export const indexOfKey = (key) => (/^[1-9]$/.test(key) ? Number(key) - 1 : key === '0' ? 9 : -1);
