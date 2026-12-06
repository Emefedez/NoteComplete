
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

export function quickColours(defaults, palette, pinned, usage) {
  const defaultRank = (hex) => {
    const index = defaults.indexOf(hex);
    return index < 0 ? defaults.length : index;
  };
  const ranked = Object.entries(usage)
    .filter(([hex, count]) => /^#[0-9a-f]{6}$/.test(hex) && Number.isFinite(count) && count > 0)
    .sort((a, b) => b[1] - a[1] || defaultRank(a[0]) - defaultRank(b[0]) || a[0].localeCompare(b[0]));
  const reserved = new Set(palette.slice(0, 3).filter((_, i) => pinned[i]));
  const choices = [...new Set([...ranked.map(([hex]) => hex), ...defaults, ...palette])].filter(hex => !reserved.has(hex));
  return palette.map((value, i) => i < 3 && !pinned[i] ? choices.shift() ?? value : value);
}
