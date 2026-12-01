import { OFFICE_FORMATS } from './office-formats.js';
import { isOfficeName, isRScriptName, isTableName } from './text-types.js';
import { R_KIND, openWith, rOpenWith } from './open-with-pref.js';

export const OPENER_LABELS = { text: 'Text view (Markdown)', 'euro-office': 'Euro-Office', 'r-studio': 'R Commander Studio' };
export const KIND_NAMES = { documents: 'documents', spreadsheets: 'spreadsheets', presentations: 'presentations', [R_KIND]: 'R scripts', pdf: 'PDF files', other: 'these files' };
const TYPE_KIND = { word: 'documents', cell: 'spreadsheets', slide: 'presentations', pdf: 'pdf', diagram: 'other' };
const NATIVE = new Set(['pdf', 'txt', 'md', 'xml', 'html', 'htm']);

export const extensionOf = (name) => (String(name || '').match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();

const tables = new WeakMap();
export function formatTable(list = OFFICE_FORMATS) {
  if (tables.has(list)) return tables.get(list);
  const table = new Map();
  for (const row of list || []) {
    const [name, type, actions, mime] = Array.isArray(row) ? row : [row?.name, row?.type, row?.actions, row?.mime];
    if (!name || !type) continue;
    table.set(String(name).toLowerCase(), { type, actions: new Set(Array.isArray(actions) ? actions : String(actions || '').split(/\s+/).filter(Boolean)), mime: mime || [] });
  }
  tables.set(list, table);
  return table;
}

export function fileKindOf(name, formats = OFFICE_FORMATS) {
  if (isRScriptName(name)) return R_KIND;
  const ext = extensionOf(name);
  if (ext === 'csv' || ext === 'tsv') return 'spreadsheets';
  return TYPE_KIND[formatTable(formats).get(ext)?.type] || 'other';
}

export const textViewOpens = (name) => isOfficeName(name) || isTableName(name);

export function euroOfficeMode(name, formats = OFFICE_FORMATS) {
  const ext = extensionOf(name);
  const format = !NATIVE.has(ext) && formatTable(formats).get(ext);
  if (!format) return null;
  const a = format.actions;
  return a.has('edit') ? 'edit' : a.has('lossy-edit') && !a.has('auto-convert') ? 'lossy-edit' : a.has('auto-convert') ? 'convert' : a.has('view') ? 'view' : null;
}

export const onlyEuroOffice = (name, formats = OFFICE_FORMATS) => !textViewOpens(name) && euroOfficeMode(name, formats) !== null;
export const hasOpenWith = (name, formats = OFFICE_FORMATS) => isRScriptName(name) || textViewOpens(name) || euroOfficeMode(name, formats) !== null;

export function openersFor(name, { installed = false, rStudioInstalled = false, formats = OFFICE_FORMATS } = {}) {
  if (isRScriptName(name)) {
    return [
      { id: 'text', label: 'Text view (code editor)', available: true },
      { id: 'r-studio', label: OPENER_LABELS['r-studio'], available: Boolean(rStudioInstalled), mode: 'edit' },
    ];
  }
  const list = [];
  if (textViewOpens(name)) list.push({ id: 'text', label: OPENER_LABELS.text, available: true });
  const mode = euroOfficeMode(name, formats);
  if (mode) list.push({ id: 'euro-office', label: OPENER_LABELS['euro-office'], available: installed, mode });
  return list;
}

export function decideOpener(name, { installed = false, rStudioInstalled = false, formats = OFFICE_FORMATS, pref = null, storage } = {}) {
  const kind = fileKindOf(name, formats);
  const openers = openersFor(name, { installed, rStudioInstalled, formats });
  const usable = openers.filter((o) => o.available);
  const chosen = pref ?? (kind === R_KIND ? rOpenWith(storage) : ['documents', 'spreadsheets', 'presentations'].includes(kind) ? openWith(kind, storage) : 'text');
  if (!usable.length) return { kind, openers, opener: null, ask: false };
  const ask = chosen === 'ask' && openers.length > 1;
  const opener = (usable.find((o) => o.id === chosen) || usable[0]).id;
  return { kind, openers, opener, ask };
}

export const needsOfficeMessage = (name) =>
  `${extensionOf(name) ? `.${extensionOf(name)} files open` : 'This file opens'} in the Office suite (Euro-Office), a module not installed yet: see Help ▸ Setup wizard ▸ Modules.`;

const once = new Map();
const onceKey = (name) => String(name || '').split(/[\\/]/).pop().toLowerCase();
export function openOnceWith(name, opener, now = Date.now()) { once.set(onceKey(name), { opener, at: now }); }
export function takeOpenOnce(name, now = Date.now()) {
  const key = onceKey(name), hit = once.get(key);
  once.delete(key);
  return hit && now - hit.at < 600000 ? hit.opener : null;
}
