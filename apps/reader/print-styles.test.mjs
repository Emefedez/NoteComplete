import { lineLimitTexts, pageExporter } from './page-export.js';
import { markdownAssetResolver, filterMarkdownSections, splitMarkdownSections, parseDocumentStyleHint } from './print-reduced-color.js';
import { extractPrintStyleCss, markdownPdfHtml } from './markdown-pdf.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_PRESETS,
  BUILTIN_PRESET_LIST,
  CHEAT_SHEET,
  STORAGE_V1,
  STORAGE_V2,
  defineTheme,
  exportStyle,
  importStyle,
  loadSavedStyles,
  printStyleCss,
  savedPrintStyles,
} from './print-styles.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('style masks are bounded, default adds no CSS and groups combine independently', () => {
  for (const value of [0, -1, 16, 1.5, '1', null, NaN]) assert.equal(printStyleCss(value), '');
  const patterns = [/font-size: 9pt/, /margin-bottom: 1.8mm/, /--sheet-accent/, /column-count: 2/];
  for (let mask = 1; mask <= CHEAT_SHEET; mask++) {
    const css = printStyleCss(mask);
    patterns.forEach((pattern, i) => assert.equal(pattern.test(css), Boolean(mask & (1 << i))));
  }
});

test('reduced ink keeps layout groups without injecting colored headings', () => {
  const css = printStyleCss(CHEAT_SHEET, true);
  assert.match(css, /column-count: 2/);
  assert.match(css, /font-size: 9pt/);
  assert.doesNotMatch(css, /sheet-accent|color: white/);
});

test('only valid non-reserved local preset names and masks load', () => {
  assert.deepEqual(savedPrintStyles('invalid'), []);
  assert.deepEqual(savedPrintStyles('{}'), []);
  const valid = { name: 'Exam week', mask: 10 };
  assert.deepEqual(savedPrintStyles(JSON.stringify([null, {}, { name: 'DEFAULT', mask: 1 },
    { name: ' ', mask: 2 }, { name: 'Too many groups', mask: 16 }, valid])), [valid]);
});

test('MCP images survive separate rendering, section exclusion and line limits without duplicate definitions', () => {
  const hash = 'nc-' + 'a'.repeat(64);
  const ref = '![clock][' + hash + ']';
  const definition = '[' + hash + ']: data:image/jpeg;base64,YQ==';
  const body = '# One\n' + ref + '\n' + ref;
  const source = body + '\n# Two\n\n' + definition + '\n[nc-' + 'b'.repeat(64) + ']: data:image/png;base64,Yg==';
  const resolve = markdownAssetResolver(source);
  assert.equal(resolve(source), source);
  assert.equal(resolve(body), body + '\n\n' + definition);
  assert.equal(resolve('plain'), 'plain');
  assert.equal(filterMarkdownSections(source, [1]), resolve(body));
  assert.equal(lineLimitTexts({ documentText: source }, 3).documentText, resolve(body));
});

test('all 6 built-in presets are declarative token definitions and compile distinct CSS', () => {
  assert.deepEqual(BUILTIN_PRESET_LIST.map((p) => p.id), [
    'default', 'cheatsheet', 'academic', 'lecture-notes', 'slides-handout', 'minimal-ink',
  ]);
  for (const preset of BUILTIN_PRESET_LIST) {
    assert.equal(preset.schemaVersion, 1);
    assert.equal('css' in preset, false, `${preset.id} must not contain raw css`);
  }

  assert.equal(printStyleCss('default'), '');
  assert.equal(printStyleCss('cheatsheet'), printStyleCss(CHEAT_SHEET));

  const academic = printStyleCss('academic', false);
  assert.match(academic, /Georgia/);
  assert.match(academic, /font-size: 10\.5pt/);
  assert.match(academic, /line-height: 1\.45/);
  assert.match(academic, /text-align: justify/);
  assert.match(academic, /border-bottom: 1\.2pt solid/);
  assert.match(academic, /@page \{ margin: 14mm; \}/);

  const lecture = printStyleCss('lecture-notes', false);
  assert.match(lecture, /font-size: 10pt/);
  assert.match(lecture, /line-height: 1\.38/);
  assert.match(lecture, /border-left: 3pt solid #2563eb/);
  assert.match(lecture, /blockquote \{[^}]*background: #eff6ff/);
  assert.match(lecture, /li \{ margin-bottom: 1\.3mm; \}/);

  const slides = printStyleCss('slides-handout', false);
  assert.match(slides, /border: 0\.75pt solid/);
  assert.match(slides, /break-inside: avoid/);
  assert.match(slides, /background: #f0fdfa !important/);

  const minimal = printStyleCss('minimal-ink', false);
  assert.match(minimal, /font-size: 9\.5pt/);
  assert.match(minimal, /border: 0\.5pt solid #555555/);
  assert.match(minimal, /background: transparent !important/);
  assert.doesNotMatch(minimal, /#2563eb|#0f766e|#1f4e79|#eff6ff|#f0fdfa/);
});

test('reduced-color ink guard suppresses accent fills across all presets and custom themes', () => {
  for (const id of ['cheatsheet', 'academic', 'lecture-notes', 'slides-handout', 'minimal-ink']) {
    const css = printStyleCss(id, true);
    assert.doesNotMatch(css, /--sheet-accent|color: white|color: #ffffff|#2563eb|#0f766e|#1e3a5f|#eff6ff|#f0fdfa/i,
      `preset ${id} leaked accent color in reduced mode`);
  }
  const { ok, theme } = defineTheme({
    schemaVersion: 1,
    id: 'bright-notes',
    name: 'Bright Notes',
    headings: { style: 'banner', blockquoteStyle: 'callout' },
    palette: { accent: '#ff00aa', surface: '#ffeeff', text: '#111111' },
  });
  assert.equal(ok, true);
  const full = printStyleCss({ customTheme: theme }, false);
  assert.match(full, /#ff00aa/);
  assert.match(full, /#ffeeff/);
  const reduced = printStyleCss({ customTheme: theme }, true);
  assert.doesNotMatch(reduced, /#ff00aa|#ffeeff|color: #ffffff/i);
});

test('section-level and document-level style hints parse outside fenced code blocks', () => {
  const md = [
    '<!-- doc-style: lecture-notes -->',
    '# Overview',
    '```markdown',
    '<!-- doc-style: cheatsheet -->',
    '<!-- style: minimal-ink -->',
    '```',
    'Intro text',
    '# Formula Sheet',
    '<!-- style: cheatsheet -->',
    'E = mc^2',
    '## Proofs <!-- nc-style: academic -->',
    '~~~',
    '<!-- style: slides-handout -->',
    '~~~',
    'QED',
  ].join('\n');

  assert.equal(parseDocumentStyleHint(md), 'lecture-notes');
  const sections = splitMarkdownSections(md);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].title, 'Overview');
  assert.equal(sections[0].styleHint, undefined);
  assert.equal(sections[1].title, 'Formula Sheet');
  assert.equal(sections[1].styleHint, 'cheatsheet');
  assert.equal(sections[2].title, 'Proofs');
  assert.equal(sections[2].styleHint, 'academic');
});

test('scoped section overrides emit targeted CSS and reset 2-column back to 1-column', () => {
  const css = printStyleCss({
    base: 'cheatsheet',
    sectionOverrides: {
      1: 'academic',
      2: 'default',
      notes: 'minimal-ink',
      '0"] { color: red } /*': 'academic', // injection attempt ignored
    },
  }, false);
  assert.match(css, /\.md-doc \{ column-count: 2;/);
  assert.match(css, /\.md-doc\[data-nc-section="1"\] \{ column-count: 1; column-gap: normal; column-rule: none; \}/);
  assert.match(css, /\.md-doc\[data-nc-section="1"\] \{[^}]*Georgia/);
  assert.match(css, /\.md-doc\[data-nc-section="2"\] \{ column-count: 1; column-gap: normal; column-rule: none; \}/);
  assert.match(css, /\.md-doc\[data-nc-section="2"\] \{[^}]*font-size: 11\.5pt/);
  assert.match(css, /\.md-doc\[data-nc-section="notes"\] \{[^}]*font-size: 9\.5pt/);
  assert.doesNotMatch(css, /color: red/);
});

test('defineTheme validates schema, allowlists, ranges, hex colors, and rejects CSS injection', () => {
  const valid = defineTheme({
    schemaVersion: 1,
    id: 'Lab-Report',
    name: 'Lab Report',
    extends: 'academic',
    typography: { fontFamily: 'serif', fontSizePt: 11, lineHeight: 1.5, textAlign: 'justify' },
    spacing: { sectionGapMm: 4, paragraphGapMm: 1.5, pageMarginMm: 15 },
    headings: { style: 'underline', h1SizePt: 17, tableStyle: 'rules' },
    layout: { columns: 1 },
    palette: { accent: '#1a2b3c', border: '#999999' },
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.theme.id, 'lab-report');
  assert.deepEqual(valid.errors, []);

  // CSS injection attempts must fail
  for (const bad of [
    { schemaVersion: 1, id: 'x', name: 'Bad; color: red' },
    { schemaVersion: 1, id: 'x', name: 'Bad', typography: { fontFamily: 'serif; } body { background: url(evil)' } },
    { schemaVersion: 1, id: 'x', name: 'Bad', description: '@import "evil.css"' },
    { schemaVersion: 1, id: 'x', name: 'Bad', palette: { accent: '#123456; background: red' } },
    { schemaVersion: 1, id: 'x', name: 'Bad', rawCss: 'body { display: none; }' },
  ]) {
    const res = defineTheme(bad);
    assert.equal(res.ok, false, `Expected rejection for ${JSON.stringify(bad)}`);
    assert.ok(res.errors.length > 0);
  }

  // Out-of-range and wrong types must fail
  const badRanges = defineTheme({
    schemaVersion: 2,
    id: 'bad',
    name: 'Bad',
    typography: { fontSizePt: 99, lineHeight: 0.2 },
    layout: { columns: 5 },
    palette: { accent: 'red' },
  });
  assert.equal(badRanges.ok, false);
  assert.ok(badRanges.errors.length >= 5);
});

test('importStyle, exportStyle, and legacy v1 storage migration work seamlessly', () => {
  const store = memoryStorage({
    [STORAGE_V1]: JSON.stringify([{ name: 'Exam week', mask: 10 }]),
  });

  // Legacy v1 entry loads seamlessly via loadSavedStyles
  const loaded = loadSavedStyles(store);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].name, 'Exam week');
  assert.equal(loaded[0].mask, 10);

  // Export built-in preset to clean portable JSON
  const exportedAcademic = exportStyle('academic');
  assert.ok(exportedAcademic);
  const parsedAcademic = JSON.parse(exportedAcademic);
  assert.equal(parsedAcademic.schemaVersion, 1);
  assert.equal(parsedAcademic.id, 'academic');
  assert.equal('builtin' in parsedAcademic, false);

  // Import colliding with built-in renames by default and persists to v2
  const imported = importStyle(exportedAcademic, { storage: store, persist: true });
  assert.equal(imported.ok, true);
  assert.equal(imported.collided, true);
  assert.equal(imported.persisted, true);
  assert.equal(imported.theme.id, 'academic-2');
  assert.equal(imported.theme.name, 'Academic (2)');

  // Both legacy v1 and new v2 styles are now loaded together
  const all = loadSavedStyles(store);
  assert.equal(all.length, 2);
  assert.ok(all.some((s) => s.name === 'Exam week' && s.mask === 10));
  assert.ok(all.some((s) => s.id === 'academic-2'));

  // Collision reject mode
  const rejected = importStyle(JSON.stringify(imported.theme), { storage: store, onCollision: 'reject' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.collided, true);

  // Export saved v2 style round-trips
  const reExported = exportStyle('academic-2', store);
  assert.equal(JSON.parse(reExported).id, 'academic-2');
  assert.ok(store.getItem(STORAGE_V2));
});

test('markdownPdfHtml & extractPrintStyleCss preserve presets, custom themes, and section overrides', async () => {
  const makeEl = (ownerDocument, tag = 'div') => ({
    ownerDocument, tag, childNodes: [], children: [], dataset: {}, attrs: {},
    className: '', _html: '', textContent: '', style: {},
    get innerHTML() {
      return this.children.map((c) => {
        const attrs = [c.className ? `class="${c.className}"` : '',
          ...Object.entries(c.dataset || {}).map(([k, v]) => `data-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${v}"`)].filter(Boolean).join(' ');
        return `<${c.tag}${attrs ? ` ${attrs}` : ''}>${c._html || ''}</${c.tag}>`;
      }).join('') || this._html;
    },
    set innerHTML(v) { this._html = v; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    querySelectorAll() { return []; },
    append(...nodes) { this.children.push(...nodes); this.childNodes.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; this.childNodes = nodes; },
    addEventListener() {},
  });
  const inertDoc = { createElement: (t) => makeEl(inertDoc, t) };
  const doc = { createElement: (t) => makeEl(doc, t), implementation: { createHTMLDocument: () => inertDoc }, querySelectorAll: () => [] };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('', { status: 200 });
  let html;
  try {
    html = await markdownPdfHtml({
      title: 'Mixed Doc',
      documentText: '# One\nText\n# Two\n<!-- style: cheatsheet -->\nMore',
      printStyle: { base: 'academic', sectionOverrides: { 1: 'cheatsheet' } },
      sections: [
        { index: 0, level: 1, title: 'One', startLine: 1, endLine: 2, text: '# One\nText' },
        { index: 1, level: 1, title: 'Two', startLine: 3, endLine: 5, text: '# Two\nMore', styleHint: 'cheatsheet' },
      ],
      reducedColor: false,
      keepSource: false,
      toHtml: async (t) => `<p>${t}</p>`,
      doc,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  const extracted = extractPrintStyleCss(html);
  assert.equal(extracted.reduced, false);
  assert.match(extracted.css, /Georgia/);
  assert.match(extracted.css, /\.md-doc\[data-nc-section="1"\] \{ column-count: 2;/);

  // Legacy HTML fallback (empty style body with data-mask)
  const legacy = extractPrintStyleCss('<style id="nc-print-style" data-mask="15" data-reduced="true"></style>');
  assert.equal(legacy.reduced, true);
  assert.match(legacy.css, /column-count: 2/);
  assert.doesNotMatch(legacy.css, /--sheet-accent/);
});

test('pageExporter passes sections for section directives and wires per-section override selects in print preview', async () => {
  const makeEl = (id = '', extra = {}) => ({
    id, hidden: false, disabled: false, dataset: {}, attrs: {}, children: [], style: {},
    onclick: null, onchange: null, value: '', textContent: '',
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
    hasAttribute(k) { return k in this.attrs; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    querySelectorAll() { return this.children.filter((c) => c.dataset?.section !== undefined); },
    querySelector(sel) {
      const key = String(sel).match(/data-section="([^"]+)"/)?.[1];
      return key === undefined ? undefined : this.children.find((c) => c.dataset?.section === key);
    },
    showModal() { this.open = true; },
    close() { this.open = false; },
    click() { this.onclick?.({ stopPropagation() {}, preventDefault() {} }); },
    addEventListener() {},
    ...extra,
  });
  const styleEl = { id: 'nc-print-style', dataset: { mask: '0', reduced: 'true' }, textContent: '' };
  const els = new Map();
  for (const id of [
    'printDoc', 'printDialog', 'printDialogGo', 'printDialogCancel', 'printDialogClose',
    'printInkToggle', 'printAllSections', 'printDocName', 'printSectionCount',
    'printSectionList', 'printStatus',
  ]) els.set(id, makeEl(id));
  els.set('printFrame', makeEl('printFrame', {
    contentDocument: { getElementById: (id) => (id === 'nc-print-style' ? styleEl : null) },
  }));

  const built = [];
  const docMd = '<!-- doc-style: academic -->\n# Intro\nHello\n# Formulas\n<!-- style: cheatsheet -->\nE=mc^2';
  const exporter = pageExporter({
    pageCanvas: async () => ({ scale: 1, canvas: { width: 1, height: 1 } }),
    call: async () => null,
    documentInfo: () => ({ pages: 0, title: 'Physics' }),
    currentPage: () => 0,
    filename: () => 'Physics',
    download: async () => {},
    jobs: { start: () => ({ prepared() {}, set() {}, finish() {}, fail() {} }) },
    status: () => {},
    save: async () => {},
    markdownPdfInfo: async () => ({ title: 'Physics', documentText: docMd, notesText: '', toHtml: async (t) => `<p>${t}</p>` }),
    markdownPdfHtml: async (opts) => { built.push(opts); return '<html></html>'; },
    closeMenus: () => {},
    $: (id) => els.get(id),
    doc: { createElement: (tag) => makeEl(tag), querySelectorAll: () => [] },
  });

  await exporter.openPrintDialog();
  assert.equal(els.get('printDialog').open, true);
  // Initial build received doc-style + section override + sections
  assert.equal(built[0].sections.length, 2);
  assert.equal(built[0].printStyle.base, 'academic');
  assert.equal(built[0].printStyle.sectionOverrides[1], 'cheatsheet');

  // Section 0 select defaults to Inherit (''); section 1 select reflects Markdown hint ('cheatsheet')
  const sec0Select = els.get('printSectionList').children[0].children[1];
  const sec1Select = els.get('printSectionList').children[1].children[1];
  assert.equal(sec0Select.value, '');
  assert.equal(sec1Select.value, 'cheatsheet');
  assert.equal(sec1Select.dataset.mdHint, 'cheatsheet');

  // Changing section 0 select updates #nc-print-style live
  sec0Select.value = 'slides-handout';
  sec0Select.onchange();
  assert.match(styleEl.textContent, /\.md-doc\[data-nc-section="0"\][^}]*border: 0\.75pt solid/);
  assert.match(styleEl.textContent, /\.md-doc\[data-nc-section="1"\] \{ column-count: 2;/);
});
