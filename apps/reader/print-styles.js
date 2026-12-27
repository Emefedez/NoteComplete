// Print styles & validated theme definitions (v1 bitmasks + v2 structured themes).
// Persist only validated structured tokens or legacy group masks — NEVER raw CSS.

export const STORAGE_V1 = 'notecomplete-print-styles-v1';
export const STORAGE_V2 = 'notecomplete-print-styles-v2';
const STORAGE = STORAGE_V1;

export const STYLE_GROUPS = ['Typography', 'Spacing', 'Headings & tables', 'Two columns'];
export const CHEAT_SHEET = (1 << STYLE_GROUPS.length) - 1;

const validMask = (n) => Number.isInteger(n) && n >= 0 && n <= CHEAT_SHEET;

const FONT_STACKS = Object.freeze({
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: 'ui-monospace, "JetBrains Mono", Menlo, monospace',
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;
const SAFE_FONT_RE = /^[a-zA-Z0-9 ,'"-]{1,120}$/;
const CSS_INJECTION_RE = /[;{}<>]|url\s*\(|@import|expression\s*\(|\/\*|\*\//i;
const SECTION_KEY_RE = /^(?:\d+|notes)$/;

// Pure declarative built-in presets (structured tokens only — zero raw CSS strings).
export const BUILTIN_PRESETS = Object.freeze({
  default: Object.freeze({
    schemaVersion: 1,
    id: 'default',
    name: 'Default',
    builtin: true,
    mask: 0,
  }),
  cheatsheet: Object.freeze({
    schemaVersion: 1,
    id: 'cheatsheet',
    name: 'Cheat Sheet',
    builtin: true,
    mask: CHEAT_SHEET,
    typography: Object.freeze({ fontFamily: 'sans', fontSizePt: 9, lineHeight: 1.28, codeSizePt: 8, textAlign: 'left' }),
    spacing: Object.freeze({ sectionGapMm: 1.8, paragraphGapMm: 0.35, headingTopMm: 1.5, headingBottomMm: 0.7, listIndentMm: 4, tableCellPadMm: 0.35, codePadMm: 0.8 }),
    headings: Object.freeze({ style: 'banner', h1SizePt: 13, h2SizePt: 10.5, h3SizePt: 9.5, h4SizePt: 9.5, tableStyle: 'compact' }),
    layout: Object.freeze({ columns: 2, columnGapMm: 8, columnRule: true }),
    palette: Object.freeze({ accent: '#1f4e79', text: '#111827', muted: '#475569', border: '#cbd5e1', surface: '#f8fafc' }),
  }),
  academic: Object.freeze({
    schemaVersion: 1,
    id: 'academic',
    name: 'Academic',
    builtin: true,
    typography: Object.freeze({ fontFamily: 'serif', fontSizePt: 10.5, lineHeight: 1.45, codeSizePt: 8.5, textAlign: 'justify' }),
    spacing: Object.freeze({ sectionGapMm: 4.5, paragraphGapMm: 1.8, headingTopMm: 4.5, headingBottomMm: 1.8, listIndentMm: 6, listItemGapMm: 0.8, tableCellPadMm: 1.4, codePadMm: 2.2, pageMarginMm: 14 }),
    headings: Object.freeze({ style: 'underline', h1SizePt: 16, h2SizePt: 13, h3SizePt: 11.5, h4SizePt: 10.5, blockquoteStyle: 'rule', tableStyle: 'rules' }),
    layout: Object.freeze({ columns: 1 }),
    palette: Object.freeze({ accent: '#1e3a5f', text: '#111827', muted: '#4b5563', border: '#9ca3af', surface: '#f8fafc' }),
  }),
  'lecture-notes': Object.freeze({
    schemaVersion: 1,
    id: 'lecture-notes',
    name: 'Lecture Notes',
    builtin: true,
    typography: Object.freeze({ fontFamily: 'sans', fontSizePt: 10, lineHeight: 1.38, codeSizePt: 8.5, textAlign: 'left' }),
    spacing: Object.freeze({ sectionGapMm: 3.8, paragraphGapMm: 1.4, headingTopMm: 3.5, headingBottomMm: 1.4, listIndentMm: 5.5, listItemGapMm: 1.3, tableCellPadMm: 1.2, codePadMm: 2 }),
    headings: Object.freeze({ style: 'accent-bar', h1SizePt: 15, h2SizePt: 12, h3SizePt: 10.5, h4SizePt: 10, blockquoteStyle: 'callout', tableStyle: 'default' }),
    layout: Object.freeze({ columns: 1 }),
    palette: Object.freeze({ accent: '#2563eb', text: '#0f172a', muted: '#475569', border: '#cbd5e1', surface: '#eff6ff' }),
  }),
  'slides-handout': Object.freeze({
    schemaVersion: 1,
    id: 'slides-handout',
    name: 'Slides Handout',
    builtin: true,
    typography: Object.freeze({ fontFamily: 'sans', fontSizePt: 9.5, lineHeight: 1.32, codeSizePt: 8, textAlign: 'left' }),
    spacing: Object.freeze({ sectionGapMm: 3.5, paragraphGapMm: 1, headingTopMm: 0, headingBottomMm: 1.5, listIndentMm: 4.5, listItemGapMm: 0.7, tableCellPadMm: 1, codePadMm: 1.5 }),
    headings: Object.freeze({ style: 'card-band', h1SizePt: 12, h2SizePt: 10.5, h3SizePt: 9.5, h4SizePt: 9, blockquoteStyle: 'minimal', tableStyle: 'compact' }),
    layout: Object.freeze({ columns: 1, cardSections: true, breakInsideAvoid: true }),
    palette: Object.freeze({ accent: '#0f766e', text: '#0f172a', muted: '#64748b', border: '#94a3b8', surface: '#f0fdfa' }),
  }),
  'minimal-ink': Object.freeze({
    schemaVersion: 1,
    id: 'minimal-ink',
    name: 'Minimal Ink',
    builtin: true,
    typography: Object.freeze({ fontFamily: 'sans', fontSizePt: 9.5, lineHeight: 1.35, codeSizePt: 8, textAlign: 'left' }),
    spacing: Object.freeze({ sectionGapMm: 3, paragraphGapMm: 1.1, headingTopMm: 3, headingBottomMm: 1.1, listIndentMm: 4.5, listItemGapMm: 0.6, tableCellPadMm: 0.9, codePadMm: 1.4 }),
    headings: Object.freeze({ style: 'minimal', h1SizePt: 14, h2SizePt: 11.5, h3SizePt: 10, h4SizePt: 9.5, blockquoteStyle: 'minimal', tableStyle: 'hairline' }),
    layout: Object.freeze({ columns: 1 }),
    palette: Object.freeze({ accent: '#111111', text: '#000000', muted: '#333333', border: '#555555', surface: '#ffffff', zeroFills: true }),
  }),
});

export const BUILTIN_PRESET_LIST = Object.freeze([
  BUILTIN_PRESETS.default,
  BUILTIN_PRESETS.cheatsheet,
  BUILTIN_PRESETS.academic,
  BUILTIN_PRESETS['lecture-notes'],
  BUILTIN_PRESETS['slides-handout'],
  BUILTIN_PRESETS['minimal-ink'],
]);

const RESERVED_NAMES = new Set([
  'default',
  'cheat sheet',
  'cheatsheet',
  'custom',
  ...BUILTIN_PRESET_LIST.map((p) => p.name.toLowerCase()),
  ...BUILTIN_PRESET_LIST.map((p) => p.id.toLowerCase()),
]);

const reserved = (name) => RESERVED_NAMES.has(String(name || '').trim().toLowerCase());

// Legacy v1 parser: keep 100% backward compatible for notecomplete-print-styles-v1.
export function savedPrintStyles(value) {
  try {
    const list = JSON.parse(value);
    if (!Array.isArray(list)) return [];
    return list.filter((item) => validMask(item?.mask) && typeof item.name === 'string'
      && item.name.length <= 48 && item.name.trim() && !reserved(item.name));
  } catch { return []; }
}

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const hasInjection = (s) => typeof s === 'string' && CSS_INJECTION_RE.test(s);

function checkNumber(errors, path, val, min, max, integer = false) {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    errors.push(`${path} must be a finite number.`);
    return false;
  }
  if (integer && !Number.isInteger(val)) {
    errors.push(`${path} must be an integer.`);
    return false;
  }
  if (val < min || val > max) {
    errors.push(`${path} must be between ${min} and ${max}.`);
    return false;
  }
  return true;
}

function checkEnum(errors, path, val, allowed) {
  if (typeof val !== 'string' || !allowed.includes(val)) {
    errors.push(`${path} must be one of: ${allowed.join(', ')}.`);
    return false;
  }
  return true;
}

function checkBoolean(errors, path, val) {
  if (typeof val !== 'boolean') {
    errors.push(`${path} must be a boolean.`);
    return false;
  }
  return true;
}

function checkHex(errors, path, val) {
  if (typeof val !== 'string' || !HEX_COLOR_RE.test(val)) {
    errors.push(`${path} must be a #RRGGBB hex color.`);
    return false;
  }
  return true;
}

const TOP_LEVEL_KEYS = new Set([
  'schemaVersion', 'id', 'name', 'description', 'extends', 'mask',
  'typography', 'spacing', 'headings', 'layout', 'palette',
]);

const GROUP_KEYS = {
  typography: new Set(['fontFamily', 'fontSizePt', 'lineHeight', 'codeSizePt', 'textAlign']),
  spacing: new Set(['sectionGapMm', 'paragraphGapMm', 'headingTopMm', 'headingBottomMm', 'listIndentMm', 'listItemGapMm', 'tableCellPadMm', 'codePadMm', 'pageMarginMm']),
  headings: new Set(['style', 'h1SizePt', 'h2SizePt', 'h3SizePt', 'h4SizePt', 'blockquoteStyle', 'tableStyle']),
  layout: new Set(['columns', 'columnGapMm', 'columnRule', 'cardSections', 'breakInsideAvoid']),
  palette: new Set(['accent', 'text', 'muted', 'border', 'surface', 'zeroFills']),
};

export function defineTheme(def) {
  const errors = [];
  if (!isPlainObject(def)) {
    return { ok: false, theme: null, errors: ['Theme definition must be an object.'] };
  }
  for (const key of Object.keys(def)) {
    if (!TOP_LEVEL_KEYS.has(key)) {
      errors.push(`Unknown top-level property "${key}".`);
    }
  }
  if (def.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1.');
  }
  if (typeof def.id !== 'string' || !SLUG_RE.test(def.id.trim())) {
    errors.push('id must be a 1–48 character slug (letters, digits, hyphens, underscores).');
  } else if (hasInjection(def.id)) {
    errors.push('id contains disallowed characters.');
  }
  if (typeof def.name !== 'string' || !def.name.trim() || def.name.trim().length > 48) {
    errors.push('name must be a non-empty string up to 48 characters.');
  } else if (hasInjection(def.name)) {
    errors.push('name contains disallowed CSS characters.');
  }
  if (def.description !== undefined) {
    if (typeof def.description !== 'string' || def.description.length > 200 || hasInjection(def.description)) {
      errors.push('description must be a safe string up to 200 characters.');
    }
  }
  if (def.extends !== undefined) {
    if (typeof def.extends !== 'string' || !SLUG_RE.test(def.extends.trim()) || hasInjection(def.extends)) {
      errors.push('extends must be a valid preset or theme id.');
    }
  }
  if (def.mask !== undefined && !validMask(def.mask)) {
    errors.push(`mask must be an integer between 0 and ${CHEAT_SHEET}.`);
  }

  const out = {
    schemaVersion: 1,
    id: typeof def.id === 'string' ? def.id.trim().toLowerCase() : '',
    name: typeof def.name === 'string' ? def.name.trim() : '',
  };
  if (typeof def.description === 'string' && def.description.trim()) out.description = def.description.trim();
  if (typeof def.extends === 'string' && def.extends.trim()) out.extends = def.extends.trim().toLowerCase();
  if (validMask(def.mask)) out.mask = def.mask;

  if (def.typography !== undefined) {
    if (!isPlainObject(def.typography)) {
      errors.push('typography must be an object.');
    } else {
      const t = {};
      for (const [k, v] of Object.entries(def.typography)) {
        if (!GROUP_KEYS.typography.has(k)) { errors.push(`Unknown typography token "${k}".`); continue; }
        if (k === 'fontFamily') {
          if (typeof v !== 'string' || hasInjection(v) || (!FONT_STACKS[v] && !SAFE_FONT_RE.test(v.trim()))) {
            errors.push('typography.fontFamily must be "sans", "serif", "mono", or a safe font family list.');
          } else t.fontFamily = v.trim();
        } else if (k === 'fontSizePt' && checkNumber(errors, 'typography.fontSizePt', v, 6, 18)) t.fontSizePt = v;
        else if (k === 'lineHeight' && checkNumber(errors, 'typography.lineHeight', v, 1.0, 2.2)) t.lineHeight = v;
        else if (k === 'codeSizePt' && checkNumber(errors, 'typography.codeSizePt', v, 6, 14)) t.codeSizePt = v;
        else if (k === 'textAlign' && checkEnum(errors, 'typography.textAlign', v, ['left', 'justify'])) t.textAlign = v;
      }
      if (Object.keys(t).length) out.typography = t;
    }
  }

  if (def.spacing !== undefined) {
    if (!isPlainObject(def.spacing)) {
      errors.push('spacing must be an object.');
    } else {
      const s = {};
      const ranges = {
        sectionGapMm: [0, 15],
        paragraphGapMm: [0, 8],
        headingTopMm: [0, 12],
        headingBottomMm: [0, 8],
        listIndentMm: [2, 12],
        listItemGapMm: [0, 5],
        tableCellPadMm: [0.2, 4],
        codePadMm: [0.5, 6],
        pageMarginMm: [4, 30],
      };
      for (const [k, v] of Object.entries(def.spacing)) {
        if (!GROUP_KEYS.spacing.has(k)) { errors.push(`Unknown spacing token "${k}".`); continue; }
        const [min, max] = ranges[k];
        if (checkNumber(errors, `spacing.${k}`, v, min, max)) s[k] = v;
      }
      if (Object.keys(s).length) out.spacing = s;
    }
  }

  if (def.headings !== undefined) {
    if (!isPlainObject(def.headings)) {
      errors.push('headings must be an object.');
    } else {
      const h = {};
      for (const [k, v] of Object.entries(def.headings)) {
        if (!GROUP_KEYS.headings.has(k)) { errors.push(`Unknown headings token "${k}".`); continue; }
        if (k === 'style' && checkEnum(errors, 'headings.style', v, ['plain', 'banner', 'underline', 'accent-bar', 'card-band', 'minimal'])) h.style = v;
        else if (k === 'h1SizePt' && checkNumber(errors, 'headings.h1SizePt', v, 10, 28)) h.h1SizePt = v;
        else if (k === 'h2SizePt' && checkNumber(errors, 'headings.h2SizePt', v, 9, 22)) h.h2SizePt = v;
        else if (k === 'h3SizePt' && checkNumber(errors, 'headings.h3SizePt', v, 8, 18)) h.h3SizePt = v;
        else if (k === 'h4SizePt' && checkNumber(errors, 'headings.h4SizePt', v, 8, 16)) h.h4SizePt = v;
        else if (k === 'blockquoteStyle' && checkEnum(errors, 'headings.blockquoteStyle', v, ['default', 'callout', 'minimal', 'rule'])) h.blockquoteStyle = v;
        else if (k === 'tableStyle' && checkEnum(errors, 'headings.tableStyle', v, ['default', 'compact', 'rules', 'hairline'])) h.tableStyle = v;
      }
      if (Object.keys(h).length) out.headings = h;
    }
  }

  if (def.layout !== undefined) {
    if (!isPlainObject(def.layout)) {
      errors.push('layout must be an object.');
    } else {
      const l = {};
      for (const [k, v] of Object.entries(def.layout)) {
        if (!GROUP_KEYS.layout.has(k)) { errors.push(`Unknown layout token "${k}".`); continue; }
        if (k === 'columns' && checkNumber(errors, 'layout.columns', v, 1, 3, true)) l.columns = v;
        else if (k === 'columnGapMm' && checkNumber(errors, 'layout.columnGapMm', v, 2, 16)) l.columnGapMm = v;
        else if (k === 'columnRule' && checkBoolean(errors, 'layout.columnRule', v)) l.columnRule = v;
        else if (k === 'cardSections' && checkBoolean(errors, 'layout.cardSections', v)) l.cardSections = v;
        else if (k === 'breakInsideAvoid' && checkBoolean(errors, 'layout.breakInsideAvoid', v)) l.breakInsideAvoid = v;
      }
      if (Object.keys(l).length) out.layout = l;
    }
  }

  if (def.palette !== undefined) {
    if (!isPlainObject(def.palette)) {
      errors.push('palette must be an object.');
    } else {
      const p = {};
      for (const [k, v] of Object.entries(def.palette)) {
        if (!GROUP_KEYS.palette.has(k)) { errors.push(`Unknown palette token "${k}".`); continue; }
        if (k === 'zeroFills') {
          if (checkBoolean(errors, 'palette.zeroFills', v)) p.zeroFills = v;
        } else if (checkHex(errors, `palette.${k}`, v)) {
          p[k] = v.toLowerCase();
        }
      }
      if (Object.keys(p).length) out.palette = p;
    }
  }

  if (errors.length) return { ok: false, theme: null, errors };
  return { ok: true, theme: out, errors: [] };
}

function slugifyName(name) {
  const s = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'style';
}

function parseV2List(raw) {
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      const res = defineTheme(item);
      if (res.ok && !BUILTIN_PRESETS[res.theme.id]) out.push(res.theme);
    }
    return out;
  } catch { return []; }
}

function getStorage(storage) {
  if (storage) return storage;
  if (typeof globalThis.window === 'undefined') return null;
  try { return globalThis.localStorage || null; } catch { return null; }
}

// Seamlessly loads v2 themes and migrates/merges legacy v1 mask entries without losing data.
export function loadSavedStyles(storage = null) {
  const store = getStorage(storage);
  if (!store?.getItem) return [];
  let v2 = [];
  let v1 = [];
  try { v2 = parseV2List(store.getItem(STORAGE_V2)); } catch { v2 = []; }
  try { v1 = savedPrintStyles(store.getItem(STORAGE_V1)); } catch { v1 = []; }
  const seenNames = new Set(v2.map((t) => t.name.toLowerCase()));
  const seenIds = new Set(v2.map((t) => t.id.toLowerCase()));
  const merged = [...v2];
  for (const item of v1) {
    if (seenNames.has(item.name.toLowerCase())) continue;
    let id = `v1-${slugifyName(item.name)}`;
    let n = 2;
    while (seenIds.has(id) || BUILTIN_PRESETS[id]) { id = `v1-${slugifyName(item.name)}-${n++}`; }
    seenIds.add(id);
    seenNames.add(item.name.toLowerCase());
    merged.push({
      schemaVersion: 1,
      id,
      name: item.name,
      mask: item.mask,
      legacyV1: true,
    });
  }
  return merged;
}

export function importStyle(jsonOrString, opts = {}) {
  const { storage = null, persist = false, onCollision = 'rename' } = opts || {};
  let parsed = jsonOrString;
  if (typeof jsonOrString === 'string') {
    try { parsed = JSON.parse(jsonOrString); }
    catch (err) { return { ok: false, theme: null, errors: [`Invalid JSON: ${err.message}`], collided: false, persisted: false }; }
  }
  const validated = defineTheme(parsed);
  if (!validated.ok) {
    return { ok: false, theme: null, errors: validated.errors, collided: false, persisted: false };
  }
  const store = getStorage(storage);
  const existing = store ? loadSavedStyles(store) : [];
  let theme = { ...validated.theme };

  const collidesBuiltin = () => Boolean(BUILTIN_PRESETS[theme.id]) || reserved(theme.name);
  const collidesExisting = () => existing.some(
    (item) => item.id.toLowerCase() === theme.id.toLowerCase() || item.name.toLowerCase() === theme.name.toLowerCase(),
  );

  let collided = collidesBuiltin() || collidesExisting();
  if (collided) {
    if (onCollision === 'reject') {
      return { ok: false, theme: null, errors: [`Style "${theme.id}" / "${theme.name}" already exists.`], collided: true, persisted: false };
    }
    if (onCollision === 'overwrite' && !collidesBuiltin()) {
      // Will replace matching custom theme below if persisting.
    } else {
      const baseId = theme.id.slice(0, 42);
      const baseName = theme.name.slice(0, 42);
      let suffix = 2;
      while (collidesBuiltin() || collidesExisting()) {
        theme = { ...theme, id: `${baseId}-${suffix}`, name: `${baseName} (${suffix})` };
        suffix += 1;
      }
    }
  }

  let persisted = false;
  if (persist && store?.setItem) {
    const currentV2 = parseV2List(store.getItem?.(STORAGE_V2));
    const filtered = onCollision === 'overwrite'
      ? currentV2.filter((item) => item.id.toLowerCase() !== theme.id.toLowerCase() && item.name.toLowerCase() !== theme.name.toLowerCase())
      : currentV2;
    try {
      store.setItem(STORAGE_V2, JSON.stringify([...filtered, theme]));
      persisted = true;
    } catch (err) {
      return { ok: false, theme: null, errors: [`Could not persist style: ${err.message}`], collided, persisted: false };
    }
  }
  return { ok: true, theme, errors: [], collided, persisted };
}

function stripInternalFields(theme) {
  const out = { schemaVersion: 1, id: theme.id, name: theme.name };
  if (theme.description) out.description = theme.description;
  if (theme.extends) out.extends = theme.extends;
  if (validMask(theme.mask) && theme.mask > 0) out.mask = theme.mask;
  for (const group of ['typography', 'spacing', 'headings', 'layout', 'palette']) {
    if (isPlainObject(theme[group]) && Object.keys(theme[group]).length) {
      out[group] = { ...theme[group] };
    }
  }
  return out;
}

export function exportStyle(themeOrId, storage = null) {
  let target = null;
  if (typeof themeOrId === 'string') {
    const key = themeOrId.trim().toLowerCase();
    const alias = key === 'sheet' ? 'cheatsheet' : key;
    target = BUILTIN_PRESETS[alias] || null;
    if (!target) {
      const saved = loadSavedStyles(storage);
      target = saved.find((t) => t.id.toLowerCase() === key || t.name.toLowerCase() === key) || null;
    }
  } else if (validMask(themeOrId)) {
    target = themeOrId === 0
      ? BUILTIN_PRESETS.default
      : themeOrId === CHEAT_SHEET
        ? BUILTIN_PRESETS.cheatsheet
        : { schemaVersion: 1, id: `custom-mask-${themeOrId}`, name: `Custom (${themeOrId})`, extends: 'default', mask: themeOrId };
  } else if (isPlainObject(themeOrId)) {
    if (themeOrId.schemaVersion === 1 && themeOrId.id && themeOrId.name) {
      const res = defineTheme(stripInternalFields(themeOrId));
      target = res.ok ? res.theme : null;
    } else if (themeOrId.customTheme) {
      const res = defineTheme(stripInternalFields(themeOrId.customTheme));
      target = res.ok ? res.theme : null;
    } else if (themeOrId.base) {
      const baseKey = String(themeOrId.base).trim().toLowerCase();
      const baseTheme = BUILTIN_PRESETS[baseKey === 'sheet' ? 'cheatsheet' : baseKey];
      if (baseTheme) {
        target = {
          ...stripInternalFields(baseTheme),
          ...(validMask(themeOrId.mask) && themeOrId.mask > 0 ? { mask: themeOrId.mask } : {}),
        };
      }
    }
  }
  if (!target) return null;
  return JSON.stringify(stripInternalFields(target), null, 2);
}

// --- CSS Compilation ---

function maskFromGroups(groups) {
  if (!isPlainObject(groups)) return 0;
  let m = 0;
  if (groups.typography) m |= 1;
  if (groups.spacing) m |= 2;
  if (groups.headings || groups.headingsAndTables) m |= 4;
  if (groups.columns || groups.twoColumns) m |= 8;
  return m;
}

function compileLegacyMaskCss(mask, reduced, prefix = '.md-doc') {
  if (!validMask(mask) || !mask) return '';
  const css = [];
  if (mask & 1) css.push(`
    ${prefix} { font-size: 9pt; line-height: 1.28; }
    ${prefix} h1 { font-size: 13pt; } ${prefix} h2 { font-size: 10.5pt; }
    ${prefix} h3, ${prefix} h4 { font-size: 9.5pt; }
    ${prefix} :is(pre, code, td, th) { font-size: 8pt; }`);
  if (mask & 2) css.push(`
    ${prefix} { margin-bottom: 1.8mm; }
    ${prefix} :is(h1,h2,h3,h4) { margin: 1.5mm 0 .7mm; }
    ${prefix} :is(p,ul,ol,table,.math-display) { margin: .35mm 0; }
    ${prefix} :is(ul,ol) { padding-left: 4mm; }
    ${prefix} :is(th,td) { padding: .35mm .75mm; }
    ${prefix} pre { margin: .55mm 0 .8mm; padding: .8mm 1.1mm; }`);
  if (mask & 4) {
    css.push(`
      ${prefix} :is(h1,h2) { padding: .55mm 1.2mm !important; border-radius: .6mm !important;
        border-left: 3pt solid currentColor; print-color-adjust: exact; }
      ${prefix} :is(h3,h4) { text-decoration: underline; }
      ${prefix} table { table-layout: fixed; }`);
    if (!reduced) css.push(`
      ${prefix} { --sheet-accent: #1f4e79; }
      ${prefix} :is(h1,h2) { color: white !important; background: var(--sheet-accent) !important; border-color: var(--sheet-accent); }
      ${prefix} :is(h3,h4,th) { color: var(--sheet-accent) !important; }
      ${prefix} th { background: color-mix(in srgb, var(--sheet-accent) 10%, white); print-color-adjust: exact; }
      ${prefix} pre { border-left: 1.3pt solid var(--sheet-accent); }`);
  }
  // Flow each section independently so exclusions and the raster fallback keep
  // their original boundaries. The gap also accommodates a 24px copy tab.
  if (mask & 8) css.push(`
    ${prefix} { column-count: 2; column-gap: 8mm; column-rule: .4pt solid #cbd5e1; overflow-wrap: anywhere; }
    ${prefix} > :is(h1,h2,figure,.math-display,.md-prefab,table) { column-span: all; }
    ${prefix} :is(pre,code,td,th) { white-space: pre-wrap; overflow-wrap: anywhere; }
`);
  return css.join('\n');
}

function mergeThemeChain(theme, themeLookup, depth = 0) {
  if (!theme || depth > 4) return theme;
  if (!theme.extends) return theme;
  const parent = themeLookup(theme.extends);
  if (!parent || parent.id === theme.id) return theme;
  const resolvedParent = mergeThemeChain(parent, themeLookup, depth + 1);
  return {
    ...resolvedParent,
    ...theme,
    typography: { ...(resolvedParent.typography || {}), ...(theme.typography || {}) },
    spacing: { ...(resolvedParent.spacing || {}), ...(theme.spacing || {}) },
    headings: { ...(resolvedParent.headings || {}), ...(theme.headings || {}) },
    layout: { ...(resolvedParent.layout || {}), ...(theme.layout || {}) },
    palette: { ...(resolvedParent.palette || {}), ...(theme.palette || {}) },
  };
}

function compileThemeCss(theme, reduced, prefix = '.md-doc', isSectionOverride = false) {
  if (!theme || theme.id === 'default') return '';
  // Built-in Cheat Sheet uses the canonical v1 mask CSS for 100% compatibility.
  if (theme.id === 'cheatsheet' && theme.builtin) {
    return compileLegacyMaskCss(CHEAT_SHEET, reduced, prefix);
  }
  if (theme.legacyV1 && validMask(theme.mask)) {
    return compileLegacyMaskCss(theme.mask, reduced, prefix);
  }

  const t = theme.typography || {};
  const s = theme.spacing || {};
  const h = theme.headings || {};
  const l = theme.layout || {};
  const p = theme.palette || {};

  const noFills = Boolean(reduced || p.zeroFills);
  const accent = noFills ? '#111111' : (p.accent || '#1f4e79');
  const text = noFills ? '#000000' : (p.text || '#111827');
  const muted = noFills ? '#333333' : (p.muted || '#4b5563');
  const border = noFills ? '#555555' : (p.border || '#cbd5e1');
  const surface = noFills ? 'transparent' : (p.surface || '#f8fafc');

  const css = [];

  if (!isSectionOverride && typeof s.pageMarginMm === 'number') {
    css.push(`@page { margin: ${s.pageMarginMm}mm; }`);
  }

  // Typography
  const docDecl = [];
  if (t.fontFamily) docDecl.push(`font-family: ${FONT_STACKS[t.fontFamily] || t.fontFamily};`);
  if (typeof t.fontSizePt === 'number') docDecl.push(`font-size: ${t.fontSizePt}pt;`);
  if (typeof t.lineHeight === 'number') docDecl.push(`line-height: ${t.lineHeight};`);
  if (t.textAlign) docDecl.push(`text-align: ${t.textAlign};`);
  if (p.text || noFills) docDecl.push(`color: ${text};`);
  if (typeof s.sectionGapMm === 'number') docDecl.push(`margin-bottom: ${s.sectionGapMm}mm;`);
  if (docDecl.length) css.push(`${prefix} { ${docDecl.join(' ')} }`);

  if (typeof t.codeSizePt === 'number') {
    css.push(`${prefix} :is(pre, code, td, th) { font-size: ${t.codeSizePt}pt; }`);
  }

  // Spacing
  if (typeof s.headingTopMm === 'number' || typeof s.headingBottomMm === 'number') {
    const top = typeof s.headingTopMm === 'number' ? `${s.headingTopMm}mm` : '.8em';
    const bot = typeof s.headingBottomMm === 'number' ? `${s.headingBottomMm}mm` : '.35em';
    css.push(`${prefix} :is(h1,h2,h3,h4) { margin: ${top} 0 ${bot}; }`);
  }
  if (typeof s.paragraphGapMm === 'number') {
    css.push(`${prefix} :is(p,ul,ol,table,.math-display) { margin: ${s.paragraphGapMm}mm 0; }`);
  }
  if (typeof s.listIndentMm === 'number') {
    css.push(`${prefix} :is(ul,ol) { padding-left: ${s.listIndentMm}mm; }`);
  }
  if (typeof s.listItemGapMm === 'number') {
    css.push(`${prefix} li { margin-bottom: ${s.listItemGapMm}mm; }`);
  }
  if (typeof s.tableCellPadMm === 'number') {
    css.push(`${prefix} :is(th,td) { padding: ${s.tableCellPadMm}mm ${(s.tableCellPadMm * 1.4).toFixed(2)}mm; }`);
  }
  if (typeof s.codePadMm === 'number') {
    css.push(`${prefix} pre { padding: ${s.codePadMm}mm; }`);
  }

  // Heading sizes
  if (typeof h.h1SizePt === 'number') css.push(`${prefix} h1 { font-size: ${h.h1SizePt}pt; }`);
  if (typeof h.h2SizePt === 'number') css.push(`${prefix} h2 { font-size: ${h.h2SizePt}pt; }`);
  if (typeof h.h3SizePt === 'number') css.push(`${prefix} h3 { font-size: ${h.h3SizePt}pt; }`);
  if (typeof h.h4SizePt === 'number') css.push(`${prefix} h4 { font-size: ${h.h4SizePt}pt; }`);

  // Heading styles
  if (h.style === 'underline') {
    css.push(`${prefix} h1 { border-bottom: 1.2pt solid ${border}; padding-bottom: 1mm !important; }`);
    css.push(`${prefix} h2 { border-bottom: 0.6pt solid ${border}; padding-bottom: 0.6mm !important; }`);
    if (!noFills) css.push(`${prefix} :is(h1,h2) { color: ${accent} !important; }`);
  } else if (h.style === 'accent-bar') {
    css.push(`${prefix} :is(h1,h2) { border-left: 3pt solid ${accent}; padding-left: 2.5mm !important; }`);
    if (!noFills) css.push(`${prefix} :is(h1,h2) { color: ${accent} !important; }`);
  } else if (h.style === 'banner') {
    css.push(`${prefix} :is(h1,h2) { padding: .55mm 1.2mm !important; border-radius: .6mm !important; border-left: 3pt solid ${accent}; print-color-adjust: exact; }`);
    if (!noFills) {
      css.push(`${prefix} :is(h1,h2) { color: #ffffff !important; background: ${accent} !important; border-color: ${accent}; }`);
    }
  } else if (h.style === 'card-band') {
    css.push(`${prefix} :is(h1,h2) { margin: -3mm -4mm 2mm; padding: 1.8mm 4mm !important; border-bottom: 0.6pt solid ${border}; print-color-adjust: exact; }`);
    if (!noFills) {
      css.push(`${prefix} :is(h1,h2) { color: ${accent} !important; background: ${surface} !important; }`);
    }
  } else if (h.style === 'minimal') {
    css.push(`${prefix} :is(h1,h2) { border-bottom: 0.5pt solid ${border}; padding-bottom: 0.6mm !important; background: transparent !important; }`);
  }

  // Blockquote styles
  if (h.blockquoteStyle === 'callout') {
    css.push(`${prefix} blockquote { margin-left: 2mm; padding: 1.5mm 3mm; border-left: 2.5pt solid ${accent}; color: ${muted}; ${noFills ? 'background: transparent;' : `background: ${surface}; print-color-adjust: exact;`} }`);
  } else if (h.blockquoteStyle === 'rule') {
    css.push(`${prefix} blockquote { padding-left: 3mm; border-left: 1.5pt solid ${border}; color: ${muted}; font-style: italic; background: transparent; }`);
  } else if (h.blockquoteStyle === 'minimal') {
    css.push(`${prefix} blockquote { padding-left: 2.5mm; border-left: 0.75pt solid ${border}; color: ${muted}; background: transparent; }`);
  }

  // Table styles
  if (h.tableStyle === 'rules') {
    css.push(`${prefix} table { border-collapse: collapse; border-top: 1.2pt solid ${text}; border-bottom: 1.2pt solid ${text}; }`);
    css.push(`${prefix} :is(th,td) { border: none; border-bottom: 0.4pt solid ${border}; }`);
    css.push(`${prefix} th { border-bottom: 0.9pt solid ${text}; font-weight: 600; background: transparent; }`);
  } else if (h.tableStyle === 'hairline') {
    css.push(`${prefix} table { border-collapse: collapse; }`);
    css.push(`${prefix} :is(th,td) { border: 0.5pt solid ${border}; background: transparent !important; }`);
    css.push(`${prefix} th { border-bottom: 1pt solid ${text}; font-weight: 600; }`);
  } else if (h.tableStyle === 'compact') {
    css.push(`${prefix} table { table-layout: fixed; }`);
    if (!noFills) css.push(`${prefix} th { background: ${surface}; color: ${accent}; print-color-adjust: exact; }`);
  }

  // Zero-fills guard for minimal-ink (even when reduced = false)
  if (p.zeroFills) {
    css.push(`${prefix} :is(pre, code, th, td, blockquote) { background: transparent !important; }`);
    css.push(`${prefix} pre { border: 0.5pt solid ${border}; }`);
    css.push(`${prefix} :not(pre) > code { border: 0.4pt solid ${border}; }`);
  }

  // Layout: cards & columns
  if (l.cardSections) {
    css.push(`${prefix} { border: 0.75pt solid ${border}; border-radius: 2mm; padding: 3mm 4mm; overflow: hidden; }`);
    css.push(`${prefix} :is(small, figcaption, .md-page) { color: ${muted}; font-size: 8pt; }`);
  }
  if (l.breakInsideAvoid) {
    css.push(`${prefix} { break-inside: avoid; page-break-inside: avoid; }`);
  }
  if (typeof l.columns === 'number' && l.columns > 1) {
    const gap = typeof l.columnGapMm === 'number' ? `${l.columnGapMm}mm` : '8mm';
    const rule = l.columnRule === false ? 'none' : `.4pt solid ${border}`;
    css.push(`${prefix} { column-count: ${l.columns}; column-gap: ${gap}; column-rule: ${rule}; overflow-wrap: anywhere; }`);
    css.push(`${prefix} > :is(h1,h2,figure,.math-display,.md-prefab,table) { column-span: all; }`);
    css.push(`${prefix} :is(pre,code,td,th) { white-space: pre-wrap; overflow-wrap: anywhere; }`);
  }

  if (validMask(theme.mask) && theme.mask > 0 && !theme.builtin) {
    css.push(compileLegacyMaskCss(theme.mask, reduced || Boolean(p.zeroFills), prefix));
  }

  return css.filter(Boolean).join('\n');
}

function buildThemeLookup(spec) {
  const customMap = new Map();
  if (Array.isArray(spec?.themes)) {
    for (const item of spec.themes) {
      if (item?.id) customMap.set(String(item.id).toLowerCase(), item);
      if (item?.name) customMap.set(String(item.name).toLowerCase(), item);
    }
  } else if (isPlainObject(spec?.themes)) {
    for (const [k, v] of Object.entries(spec.themes)) {
      if (v) customMap.set(k.toLowerCase(), v);
    }
  }
  return (idOrName) => {
    if (typeof idOrName !== 'string') return null;
    const key = idOrName.trim().toLowerCase();
    if (!key) return null;
    if (key === 'sheet') return BUILTIN_PRESETS.cheatsheet;
    if (BUILTIN_PRESETS[key]) return BUILTIN_PRESETS[key];
    for (const p of BUILTIN_PRESET_LIST) {
      if (p.name.toLowerCase() === key) return p;
    }
    if (customMap.has(key)) return customMap.get(key);
    const saved = loadSavedStyles();
    return saved.find((t) => t.id.toLowerCase() === key || t.name.toLowerCase() === key) || null;
  };
}

function resolveStyleEntry(entry, lookup) {
  if (validMask(entry)) {
    return {
      theme: entry === CHEAT_SHEET ? BUILTIN_PRESETS.cheatsheet : BUILTIN_PRESETS.default,
      mask: entry,
      columns: (entry & 8) ? 2 : 1,
      isDefault: entry === 0,
    };
  }
  if (typeof entry === 'string') {
    const theme = lookup(entry);
    if (!theme) return null;
    const resolved = mergeThemeChain(theme, lookup);
    const cols = resolved.layout?.columns || ((resolved.mask & 8) ? 2 : 1);
    return {
      theme: resolved,
      mask: resolved.id === 'cheatsheet' ? CHEAT_SHEET : (validMask(resolved.mask) ? resolved.mask : 0),
      columns: cols,
      isDefault: resolved.id === 'default' && !(resolved.mask > 0),
    };
  }
  if (isPlainObject(entry)) {
    let theme = null;
    if (entry.customTheme) {
      const res = defineTheme(entry.customTheme);
      if (res.ok) theme = mergeThemeChain(res.theme, lookup);
    } else if (entry.schemaVersion === 1 && entry.id && entry.name) {
      const res = defineTheme(entry);
      if (res.ok) theme = mergeThemeChain(res.theme, lookup);
    } else if (entry.base) {
      const found = lookup(entry.base);
      if (found) theme = mergeThemeChain(found, lookup);
    }
    const mask = validMask(entry.mask) ? entry.mask : maskFromGroups(entry.groups);
    const baseCols = theme?.layout?.columns || ((theme?.mask & 8) ? 2 : 1);
    const cols = (mask & 8) ? 2 : baseCols;
    const isDefault = (!theme || theme.id === 'default') && mask === 0;
    return { theme: theme || BUILTIN_PRESETS.default, mask, columns: cols, isDefault };
  }
  return null;
}

export function printStyleCss(spec, reduced = false) {
  // 1. Legacy numeric mask path (100% backward compatible).
  if (typeof spec === 'number') {
    return compileLegacyMaskCss(spec, reduced);
  }
  if (spec === null || spec === undefined || typeof spec === 'boolean') return '';

  // 2. String preset ID path (unknown strings like '1' return '').
  if (typeof spec === 'string') {
    const lookup = buildThemeLookup(null);
    const resolved = resolveStyleEntry(spec, lookup);
    if (!resolved || resolved.isDefault) return '';
    return compileThemeCss(resolved.theme, reduced, '.md-doc', false);
  }

  // 3. Structured StyleSpec path.
  if (!isPlainObject(spec)) return '';
  const lookup = buildThemeLookup(spec);
  const docResolved = resolveStyleEntry(spec, lookup);
  const chunks = [];

  if (docResolved && !docResolved.isDefault) {
    const isDefaultBase = !docResolved.theme || docResolved.theme.id === 'default';
    if (isDefaultBase) {
      const maskCss = compileLegacyMaskCss(docResolved.mask, reduced, '.md-doc');
      if (maskCss) chunks.push(maskCss);
    } else {
      const themeCss = compileThemeCss(docResolved.theme, reduced, '.md-doc', false);
      if (themeCss) chunks.push(themeCss);
      // Overlay additional Cheat Sheet groups when mixing onto a non-default preset.
      if (docResolved.mask > 0 && !(docResolved.theme.id === 'cheatsheet' && docResolved.theme.builtin)) {
        const mixMask = docResolved.mask;
        const mixCss = compileLegacyMaskCss(mixMask, reduced || Boolean(docResolved.theme.palette?.zeroFills), '.md-doc');
        if (mixCss) chunks.push(mixCss);
      }
    }
  }

  // 4. Scoped section-level overrides.
  if (isPlainObject(spec.sectionOverrides)) {
    const docCols = docResolved?.columns || 1;
    const docNonDefault = Boolean(docResolved && !docResolved.isDefault);
    for (const [rawKey, overrideVal] of Object.entries(spec.sectionOverrides)) {
      if (!SECTION_KEY_RE.test(rawKey)) continue;
      if (overrideVal === null || overrideVal === undefined || overrideVal === '' || overrideVal === 'inherit') continue;
      const prefix = `.md-doc[data-nc-section="${rawKey}"]`;
      const ov = resolveStyleEntry(overrideVal, lookup);
      if (!ov) continue;

      const ovChunks = [];
      if (docCols > 1 && ov.columns <= 1) {
        ovChunks.push(`${prefix} { column-count: 1; column-gap: normal; column-rule: none; }`);
      }
      if (ov.isDefault) {
        if (docNonDefault) {
          ovChunks.push(`${prefix} { font-family: inherit; font-size: 11.5pt; line-height: 1.52; text-align: left; border: none; padding: 0; border-radius: 0; break-inside: auto; }`);
        }
      } else {
        const isDefaultBase = !ov.theme || ov.theme.id === 'default';
        if (isDefaultBase) {
          const mCss = compileLegacyMaskCss(ov.mask, reduced, prefix);
          if (mCss) ovChunks.push(mCss);
        } else {
          const tCss = compileThemeCss(ov.theme, reduced, prefix, true);
          if (tCss) ovChunks.push(tCss);
          if (ov.mask > 0 && !(ov.theme.id === 'cheatsheet' && ov.theme.builtin)) {
            const mixCss = compileLegacyMaskCss(ov.mask, reduced || Boolean(ov.theme.palette?.zeroFills), prefix);
            if (mixCss) ovChunks.push(mixCss);
          }
        }
      }
      if (ovChunks.length) chunks.push(ovChunks.join('\n'));
    }
  }

  return chunks.join('\n');
}

function makeOption(label, value, doc) {
  if (typeof Option === 'function') return new Option(label, value);
  const opt = doc.createElement('option');
  opt.textContent = label;
  opt.value = value;
  return opt;
}

const PRESET_DESCRIPTIONS = Object.freeze({
  default: 'Clean A4 flow',
  cheatsheet: '2-column dense',
  academic: 'Serif · justified',
  'lecture-notes': 'Accent bars',
  'slides-handout': 'Framed cards',
  'minimal-ink': 'Zero-fill B&W',
});

export function stylePreviewSvg(theme = BUILTIN_PRESETS.default) {
  const t = theme || BUILTIN_PRESETS.default;
  const p = t.palette || {};
  const h = t.headings || {};
  const l = t.layout || {};
  const accent = p.accent || '#2563eb';
  const text = p.text || '#1f2937';
  const muted = p.muted || '#64748b';
  const border = p.border || '#cbd5e1';
  const surface = p.zeroFills ? '#ffffff' : (p.surface || '#f8fafc');
  const cols = l.columns > 1 || ((t.mask || 0) & 8) ? 2 : 1;
  const card = Boolean(l.cardSections);
  const style = h.style || (t.id === 'default' ? 'plain' : 'banner');
  const header = style === 'banner'
    ? `<rect x="8" y="8" width="84" height="10" rx="2" fill="${accent}"/><rect x="12" y="11.5" width="38" height="3" rx="1" fill="#fff"/>`
    : style === 'accent-bar'
      ? `<rect x="8" y="8" width="3" height="11" rx="1" fill="${accent}"/><rect x="14" y="10" width="44" height="3.5" rx="1" fill="${text}"/><rect x="14" y="15.5" width="28" height="2" rx="1" fill="${muted}"/>`
      : style === 'underline'
        ? `<rect x="8" y="10" width="46" height="3.5" rx="1" fill="${text}"/><line x1="8" y1="16.5" x2="92" y2="16.5" stroke="${accent}" stroke-width="1.2"/>`
        : style === 'card-band'
          ? `<rect x="8" y="8" width="84" height="8" rx="1.5" fill="${surface}" stroke="${border}" stroke-width="0.7"/><rect x="12" y="10.5" width="34" height="3" rx="1" fill="${accent}"/>`
          : `<rect x="8" y="10" width="42" height="3.5" rx="1" fill="${text}"/><rect x="8" y="15.5" width="26" height="2" rx="1" fill="${muted}" opacity="0.65"/>`;
  const body = cols === 2
    ? `<line x1="50" y1="22" x2="50" y2="70" stroke="${border}" stroke-width="0.6"/>`
      + `<rect x="8" y="23" width="38" height="2.4" rx="1" fill="${text}" opacity="0.78"/>`
      + `<rect x="8" y="28" width="35" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="8" y="32.5" width="37" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="8" y="39" width="38" height="11" rx="1.5" fill="${surface}" stroke="${border}" stroke-width="0.6"/>`
      + `<rect x="8" y="54" width="34" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="8" y="58.5" width="37" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="54" y="23" width="38" height="2.4" rx="1" fill="${text}" opacity="0.78"/>`
      + `<rect x="54" y="28" width="36" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="54" y="32.5" width="33" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="54" y="39" width="38" height="2.4" rx="1" fill="${accent}" opacity="0.8"/>`
      + `<rect x="54" y="44" width="36" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="54" y="48.5" width="35" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      + `<rect x="54" y="54" width="38" height="11" rx="1.5" fill="${surface}" stroke="${border}" stroke-width="0.6"/>`
    : card
      ? `<rect x="8" y="21" width="84" height="21" rx="2" fill="#fff" stroke="${border}" stroke-width="0.8"/>`
        + `<rect x="12" y="25" width="34" height="2.6" rx="1" fill="${accent}"/>`
        + `<rect x="12" y="30" width="72" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
        + `<rect x="12" y="34.5" width="60" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
        + `<rect x="8" y="46" width="84" height="22" rx="2" fill="#fff" stroke="${border}" stroke-width="0.8"/>`
        + `<rect x="12" y="50" width="30" height="2.6" rx="1" fill="${accent}"/>`
        + `<rect x="12" y="55" width="70" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
        + `<rect x="12" y="59.5" width="54" height="2" rx="1" fill="${muted}" opacity="0.55"/>`
      : `<rect x="8" y="23" width="80" height="2.2" rx="1" fill="${muted}" opacity="0.65"/>`
        + `<rect x="8" y="28" width="84" height="2.2" rx="1" fill="${muted}" opacity="0.55"/>`
        + `<rect x="8" y="33" width="68" height="2.2" rx="1" fill="${muted}" opacity="0.55"/>`
        + `<rect x="8" y="40" width="84" height="14" rx="1.5" fill="${surface}" stroke="${border}" stroke-width="0.6"/>`
        + `<line x1="8" y1="45" x2="92" y2="45" stroke="${border}" stroke-width="0.6"/>`
        + `<rect x="12" y="41.5" width="24" height="2" rx="0.8" fill="${accent}"/>`
        + `<rect x="8" y="59" width="78" height="2.2" rx="1" fill="${muted}" opacity="0.55"/>`
        + `<rect x="8" y="64" width="62" height="2.2" rx="1" fill="${muted}" opacity="0.55"/>`;
  return `<svg viewBox="0 0 100 76" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="100" height="76" fill="#ffffff"/>${header}${body}</svg>`;
}

export function setupPrintStyles($, onChange, onStepChange = null) {
  const panel = $('printStyles');
  if (!panel?.querySelector) return null;
  const preset = $('printStylePreset'), name = $('printStyleName'), message = $('printStyleMessage');
  const cardsHost = $('printStyleCards');
  const boxes = [...panel.querySelectorAll('input[type=checkbox]')];
  let styles = [], base = 'default', mask = 0, selected = 'default', history = [];

  function tab(show) {
    panel.hidden = !show;
    $('printSectionList').hidden = show;
    $('printSectionCount').hidden = show;
    for (const [id, active] of [['printStylesTab', show], ['printSectionsTab', !show]]) {
      const button = $(id);
      if (!button) continue;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    }
    onStepChange?.(show ? 'styles' : 'sections');
  }

  function currentSpec() {
    if (base === 'default') return mask;
    if (base === 'cheatsheet' && mask === CHEAT_SHEET) return CHEAT_SHEET;
    const saved = styles.find((item) => item.id === base);
    if (saved) {
      if (saved.legacyV1) return saved.mask;
      return { base: saved.id, mask, customTheme: saved };
    }
    return { base, mask };
  }

  const pdfPreset = $('pdfStylePreset');
  function syncPdfStyles() {
    if (!pdfPreset) return;
    const prior = pdfPreset.selectedOptions?.[0]?.textContent;
    const doc = pdfPreset.ownerDocument || globalThis.document;
    pdfPreset.replaceChildren(
      ...BUILTIN_PRESET_LIST.map((p) => makeOption(p.name, p.id === 'default' ? '0' : p.id === 'cheatsheet' ? String(CHEAT_SHEET) : p.id, doc)),
      ...styles.map((item) => makeOption(item.name, item.legacyV1 ? String(item.mask) : `theme:${item.id}`, doc)),
    );
    const match = [...(pdfPreset.options || [])].find((option) => option.textContent === prior);
    if (match) match.selected = true;
  }

  function readStyles() {
    try { return loadSavedStyles(localStorage); } catch { return styles; }
  }

  function load() {
    styles = readStyles();
    syncPdfStyles();
  }
  load();

  function renderCards() {
    if (!cardsHost?.replaceChildren) return;
    const doc = cardsHost.ownerDocument || globalThis.document;
    const items = [
      ...BUILTIN_PRESET_LIST.map((p) => ({
        value: p.id,
        name: p.name,
        desc: PRESET_DESCRIPTIONS[p.id] || 'Built-in style',
        theme: p,
      })),
      ...styles.map((item, i) => ({
        value: `saved:${i}`,
        name: item.name,
        desc: item.legacyV1 ? 'Saved custom' : `Based on ${BUILTIN_PRESETS[item.extends]?.name || 'Custom'}`,
        theme: item.legacyV1 ? { ...BUILTIN_PRESETS.default, mask: item.mask } : { ...(BUILTIN_PRESETS[item.extends] || BUILTIN_PRESETS.default), ...item },
      })),
    ];
    cardsHost.replaceChildren(...items.map((item) => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'print-style-card';
      btn.setAttribute('role', 'option');
      btn.dataset.styleValue = item.value;
      btn.setAttribute('aria-selected', String(selected === item.value));
      const thumb = doc.createElement('span');
      thumb.className = 'print-style-thumb';
      thumb.innerHTML = stylePreviewSvg(item.theme);
      const meta = doc.createElement('span');
      meta.className = 'print-style-card-meta';
      const title = doc.createElement('span');
      title.className = 'print-style-card-name';
      title.textContent = item.name;
      const desc = doc.createElement('span');
      desc.className = 'print-style-card-desc';
      desc.textContent = item.desc;
      meta.append(title, desc);
      btn.append(thumb, meta);
      btn.onclick = () => {
        preset.value = item.value;
        preset.onchange?.();
      };
      return btn;
    }));
  }

  function options() {
    const doc = preset.ownerDocument || globalThis.document;
    preset.replaceChildren(
      ...BUILTIN_PRESET_LIST.map((p) => makeOption(p.name, p.id, doc)),
      ...styles.map((item, i) => makeOption(item.name, `saved:${i}`, doc)),
      makeOption('Custom', 'custom', doc),
    );
    if (preset.lastElementChild) preset.lastElementChild.disabled = true;
    renderCards();
  }

  function selectedSavedIndex() {
    if (!String(selected).startsWith('saved:')) return -1;
    return Number(String(selected).slice(6));
  }

  function sync() {
    boxes.forEach((box, i) => { box.checked = Boolean(mask & (1 << i)); });
    preset.value = selected;
    if (cardsHost?.querySelectorAll) {
      for (const card of cardsHost.querySelectorAll('.print-style-card')) {
        card.setAttribute('aria-selected', String(card.dataset.styleValue === selected));
      }
    }
    const idx = selectedSavedIndex();
    $('printStyleRemove').disabled = !(idx >= 0 && styles[idx]);
    $('printStyleUndo').disabled = !history.length;
  }

  function apply(nextBase, nextMask, choice, record = true) {
    if (record && (base !== nextBase || mask !== nextMask)) {
      const idx = selectedSavedIndex();
      history.push({ base, mask, name: idx >= 0 ? styles[idx]?.name : undefined });
    }
    base = nextBase;
    mask = nextMask;
    if (choice) {
      selected = choice;
    } else if (nextBase === 'default') {
      selected = nextMask === 0 ? 'default' : nextMask === CHEAT_SHEET ? 'cheatsheet' : 'custom';
    } else if (BUILTIN_PRESETS[nextBase] && nextMask === (BUILTIN_PRESETS[nextBase].mask || 0)) {
      selected = nextBase;
    } else {
      selected = 'custom';
    }
    message.textContent = '';
    sync();
    onChange(currentSpec());
  }

  function persistAll(nextList) {
    const v1List = nextList.filter((item) => item.legacyV1).map((item) => ({ name: item.name, mask: item.mask }));
    const v2List = nextList.filter((item) => !item.legacyV1).map(stripInternalFields);
    try {
      localStorage.setItem(STORAGE_V1, JSON.stringify(v1List));
      localStorage.setItem(STORAGE_V2, JSON.stringify(v2List));
    } catch {
      message.textContent = 'Could not save styles on this device.';
      return false;
    }
    styles = nextList;
    syncPdfStyles();
    options();
    return true;
  }

  $('printStyleTabs').onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const show = event.key === 'End' || (event.key !== 'Home' && panel.hidden);
    tab(show);
    $(show ? 'printStylesTab' : 'printSectionsTab').focus();
  };
  $('printStylesTab').onclick = () => tab(true);
  $('printSectionsTab').onclick = () => tab(false);

  preset.onchange = () => {
    name.value = '';
    const val = preset.value;
    if (val.startsWith('saved:')) {
      const item = styles[Number(val.slice(6))];
      if (item) {
        if (item.legacyV1) apply('default', item.mask, val);
        else apply(item.id, item.mask || 0, val);
        return;
      }
    }
    const builtin = BUILTIN_PRESETS[val];
    if (builtin) {
      apply(builtin.id, builtin.mask || 0, builtin.id);
    } else {
      apply('default', 0, 'default');
    }
  };

  boxes.forEach((box, i) => {
    box.onchange = () => {
      const nextMask = mask ^ (1 << i);
      const nextBase = base === 'cheatsheet' ? 'default' : base;
      apply(nextBase, nextMask);
    };
  });

  $('printStyleUndo').onclick = () => {
    const prior = history.pop();
    if (!prior) return;
    const index = prior.name
      ? styles.findIndex((item) => item.name === prior.name && (item.mask || 0) === prior.mask)
      : -1;
    apply(prior.base, prior.mask, index < 0 ? null : `saved:${index}`, false);
  };

  $('printStyleSave').onclick = () => {
    const label = name.value.trim();
    const latest = readStyles();
    if (!label || reserved(label) || latest.some((item) => item.name.toLowerCase() === label.toLowerCase())) {
      message.textContent = 'Choose a new style name.';
      name.focus();
      return;
    }
    const entry = base === 'default'
      ? { schemaVersion: 1, id: `v1-${slugifyName(label)}`, name: label, mask, legacyV1: true }
      : { schemaVersion: 1, id: slugifyName(label), name: label, extends: base, ...(mask > 0 ? { mask } : {}) };
    if (!persistAll([...latest, entry])) return;
    selected = `saved:${styles.length - 1}`;
    name.value = '';
    sync();
    message.textContent = 'Saved on this device.';
  };

  name.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); $('printStyleSave').click(); }
  };

  $('printStyleRemove').onclick = () => {
    const idx = selectedSavedIndex();
    const old = idx >= 0 ? styles[idx] : null;
    if (!old) return;
    const remaining = readStyles().filter((item) => item.name !== old.name || (item.mask || 0) !== (old.mask || 0));
    if (!persistAll(remaining)) return;
    name.value = old.name;
    apply(old.legacyV1 ? 'default' : (old.extends || 'default'), old.mask || 0);
    message.textContent = 'Removed. Save to restore.';
  };

  return {
    getStyleChoices() {
      return [
        ...BUILTIN_PRESET_LIST.map((p) => ({ id: p.id, name: p.name })),
        ...styles.map((s) => ({ id: s.id, name: s.name })),
      ];
    },
    openStep(step) {
      tab(step === 'styles');
    },
    open(markdown, current = 0, { initialStep = 'sections' } = {}) {
      $('printStyleTabs').hidden = !markdown;
      $('printSectionsTitle').hidden = markdown;
      const list = $('printSectionList');
      if (markdown) {
        list.setAttribute('role', 'tabpanel');
        list.setAttribute('aria-labelledby', 'printSectionsTab');
      } else {
        list.removeAttribute('role');
        list.removeAttribute('aria-labelledby');
      }
      if (!markdown) { tab(false); return; }
      load();
      options();
      history = [];
      name.value = '';
      if (typeof current === 'number') {
        base = current === CHEAT_SHEET ? 'cheatsheet' : 'default';
        mask = current;
      } else if (typeof current === 'string') {
        const key = current.trim().toLowerCase();
        const builtin = BUILTIN_PRESETS[key === 'sheet' ? 'cheatsheet' : key];
        if (builtin) {
          base = builtin.id;
          mask = builtin.mask || 0;
        } else {
          const idx = styles.findIndex((s) => s.id.toLowerCase() === key || s.name.toLowerCase() === key);
          if (idx >= 0) {
            base = styles[idx].legacyV1 ? 'default' : styles[idx].id;
            mask = styles[idx].mask || 0;
          } else {
            base = 'default';
            mask = 0;
          }
        }
      } else if (isPlainObject(current)) {
        base = current.base || 'default';
        mask = validMask(current.mask) ? current.mask : 0;
      } else {
        base = 'default';
        mask = 0;
      }
      const title = pdfPreset?.selectedOptions?.[0]?.textContent;
      const idx = styles.findIndex((item) => item.name === title || item.id === base);
      if (idx >= 0) selected = `saved:${idx}`;
      else if (BUILTIN_PRESETS[base] && mask === (BUILTIN_PRESETS[base].mask || 0)) selected = base;
      else selected = 'custom';
      message.textContent = '';
      sync();
      tab(initialStep === 'styles');
    },
  };
}
