export const OPEN_WITH_KEY = 'notecomplete-open-with';
export const OFFICE_KINDS = ['documents', 'spreadsheets', 'presentations'];
export const OPENERS = ['text', 'euro-office', 'ask'];
export const R_KIND = 'r-scripts';
export const R_OPENERS = ['text', 'r-studio', 'ask'];
const DEFAULT = 'text';

function readRaw(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(OPEN_WITH_KEY) || 'null');
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
}

export function openWithPrefs(storage = globalThis.localStorage) {
  const saved = readRaw(storage);
  return Object.fromEntries(OFFICE_KINDS.map((kind) => [kind, OPENERS.includes(saved?.[kind]) ? saved[kind] : DEFAULT]));
}

export const openWith = (kind, storage = globalThis.localStorage) => openWithPrefs(storage)[kind] || DEFAULT;

export function setOpenWith(kind, opener, storage = globalThis.localStorage) {
  if (!OFFICE_KINDS.includes(kind) || !OPENERS.includes(opener)) return openWithPrefs(storage);
  const raw = readRaw(storage);
  const next = { ...openWithPrefs(storage), [kind]: opener };
  const stored = R_OPENERS.includes(raw[R_KIND]) ? { ...next, [R_KIND]: raw[R_KIND] } : next;
  try { storage?.setItem(OPEN_WITH_KEY, JSON.stringify(stored)); } catch {   }
  return next;
}

export function rOpenWith(storage = globalThis.localStorage) {
  const saved = readRaw(storage);
  return R_OPENERS.includes(saved?.[R_KIND]) ? saved[R_KIND] : DEFAULT;
}

export function setROpenWith(opener, storage = globalThis.localStorage) {
  if (!R_OPENERS.includes(opener)) return rOpenWith(storage);
  const stored = { ...openWithPrefs(storage), [R_KIND]: opener };
  try { storage?.setItem(OPEN_WITH_KEY, JSON.stringify(stored)); } catch {   }
  return opener;
}
