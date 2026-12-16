export const POSITIONS_KEY = 'notecomplete-reading-positions';
const MAX_ENTRIES = 200;

function readAll(storage = globalThis.localStorage) {
  if (!storage) return {};
  try {
    const raw = JSON.parse(storage.getItem(POSITIONS_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function readPosition(key, storage = globalThis.localStorage) {
  if (!key) return null;
  const entry = readAll(storage)[String(key)];
  return entry && typeof entry === 'object' ? entry : null;
}

export function savePosition(key, pos, storage = globalThis.localStorage) {
  if (!key || !pos || !storage) return false;
  const all = readAll(storage);
  const next = { at: Date.now() };
  if (Number.isInteger(pos.page) && pos.page >= 0) next.page = pos.page;
  if (Number.isFinite(pos.pageOffset)) next.pageOffset = pos.pageOffset;
  if (Number.isFinite(pos.scrollTop) && pos.scrollTop >= 0) next.scrollTop = Math.round(pos.scrollTop);
  if (Number.isFinite(pos.textScroll) && pos.textScroll >= 0) next.textScroll = Math.round(pos.textScroll);
  all[String(key)] = next;
  const keys = Object.keys(all);
  if (keys.length > MAX_ENTRIES) {
    keys.sort((a, b) => (all[b]?.at || 0) - (all[a]?.at || 0));
    for (const k of keys.slice(MAX_ENTRIES)) delete all[k];
  }
  try {
    storage.setItem(POSITIONS_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

// The active page is sampled 80px below the viewport top. Legacy positions
// store only absolute pixels, which can refer to another page after resizing.
export function restoredScrollTop(pos, top, height) {
  if (Number.isFinite(pos.pageOffset) && height > 0) {
    return Math.max(0, top + Math.max(-79, Math.min(height - 81, pos.pageOffset * height)));
  }
  const old = pos.scrollTop;
  if (Number.isFinite(old) && old + 80 >= top && old + 80 < top + height) return old;
  return pos.page ? Math.max(0, top - 24) : 0;
}
