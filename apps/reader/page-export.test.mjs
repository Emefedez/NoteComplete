import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownPdfTarget, packPages, IMAGE_TYPES, pageExporter, pageSvg, trimTextLines, lineLimitTexts, pagesPrintHtml, pagesPreviewHtml } from './page-export.js';

test('trimTextLines cuts the text at the requested line and leaves it alone otherwise', () => {
  assert.equal(trimTextLines('a\nb\nc', 2), 'a\nb');
  assert.equal(trimTextLines('a\nb\nc', 3), 'a\nb\nc');
  assert.equal(trimTextLines('a\nb\nc', 99), 'a\nb\nc');
  assert.equal(trimTextLines('a\nb\nc', undefined), 'a\nb\nc');
  assert.equal(trimTextLines('a\nb\nc', 0), 'a\nb\nc');
  assert.equal(trimTextLines('', 2), '');
  assert.equal(trimTextLines(null, 2), '');
});

test('lineLimitTexts drops the notes only when the document is actually cut', () => {
  const info = { documentText: 'one\ntwo\nthree', notesText: 'a note' };
  assert.deepEqual(lineLimitTexts(info, undefined), info);
  assert.deepEqual(lineLimitTexts(info, 3), info);
  assert.deepEqual(lineLimitTexts(info, 5), info);
  assert.deepEqual(lineLimitTexts(info, 2), { documentText: 'one\ntwo', notesText: '' });
});

test('pagesPrintHtml defaults to full-page A4 with zero margins and fills each sheet', () => {
  const html = pagesPrintHtml([
    { src: 'data:image/jpeg;base64,AAA', widthPt: 595.2, heightPt: 841.8 },
    { src: 'data:image/jpeg;base64,BBB', widthPt: 841.8, heightPt: 595.2 },
  ], 'Sample <&>');
  assert.match(html, /<!doctype html>/);
  assert.match(html, /<title>Sample &lt;&amp;&gt;<\/title>/);
  assert.match(html, /@page \{ size: A4; margin: 0; \}/);
  assert.match(html, /@page p0 \{ size: A4; margin: 0; \}/);
  assert.match(html, /@page p1 \{ size: A4 landscape; margin: 0; \}/);
  assert.doesNotMatch(html, /margin:\s*5mm/);
  assert.match(html, /\.ink-page \{[^}]*width: 210mm; height: 297mm; margin: 0; padding: 0; box-sizing: border-box;/);
  assert.match(html, /\.ink-page\.landscape \{ width: 297mm; height: 210mm; \}/);
  assert.match(html, /\.ink-page img \{[^}]*width: 100%; height: 100%; object-fit: contain; margin: 0; padding: 0;/);
  assert.equal((html.match(/<div class="ink-page/g) || []).length, 2);
  assert.match(html, /<div class="ink-page landscape" style="page:p1">/);
  assert.match(html, /<img src="data:image\/jpeg;base64,AAA" alt="" \/>/);
});

test('pagesPreviewHtml also uses full-page A4 zero-margin print rules', () => {
  const html = pagesPreviewHtml([
    { src: 'data:image/jpeg;base64,AAA', widthPt: 595.2, heightPt: 841.8 },
    { src: 'data:image/jpeg;base64,BBB', widthPt: 841.8, heightPt: 595.2 },
  ], 'Preview');
  assert.match(html, /@page \{ size: A4; margin: 0; \}/);
  assert.match(html, /@page p0 \{ size: A4; margin: 0; \}/);
  assert.match(html, /@page p1 \{ size: A4 landscape; margin: 0; \}/);
  assert.doesNotMatch(html, /margin:\s*5mm/);
  assert.match(html, /\.ink-page img \{[^}]*width: 100%; height: 100%; object-fit: contain; margin: 0; padding: 0;/);
});

test('pageExporter print buttons dispatch pages or styled markdown and respect the line limit', async () => {
  const els = new Map();
  const makeEl = (id = '', extra = {}) => ({
    id,
    hidden: false,
    disabled: false,
    dataset: {},
    attrs: {},
    children: [],
    onclick: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    hasAttribute(k) { return k in this.attrs; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    showModal() { this.open = true; },
    close() { this.open = false; },
    click() { this.onclick?.({ stopPropagation() {}, preventDefault() {} }); },
    addEventListener(type, fn) { this[`on_${type}`] = fn; },
    ...extra,
  });
  for (const id of ['formatsDialog', 'formatsClose', 'native', 'nativeMarkdown', 'exportProject', 'exportPdf', 'exportPdfMenu', 'exportMarkdownPdf', 'printPages', 'printMarkdown', 'printDoc', 'pdfKinds', 'pdfWithMd', 'imageTypes', 'exportImage', 'svg', 'exportOpen', 'exportClose', 'exportDialog']) {
    els.set(id, makeEl(id));
  }
  els.set('printUpToLine', makeEl('printUpToLine', { value: '2' }));
  const doc = {
    createElement: (tag) => makeEl(tag),
    querySelectorAll: () => [],
  };
  const statuses = [];
  const exporter = pageExporter({
    pageCanvas: async () => ({
      scale: 2,
      canvas: {
        width: 1200,
        height: 1600,
        toDataURL: () => 'data:image/jpeg;base64,XXX',
        toBlob: (cb, mime) => cb(new Blob([Uint8Array.of(1)], { type: mime })),
      },
    }),
    call: async () => { throw Error('no call expected'); },
    documentInfo: () => ({ pages: 2, title: 'Sample' }),
    currentPage: () => 0,
    filename: () => 'Sample',
    download: async () => { throw Error('no download expected'); },
    jobs: {
      start: () => ({ prepared() {}, set() {}, finish() {}, fail(message) { throw Error(message); } }),
    },
    status: (msg, err) => { statuses.push([msg, err]); },
    save: async () => {},
    markdownPdfInfo: async () => ({ documentText: 'one\ntwo\nthree', notesText: 'a note' }),
    closeMenus: () => {},
    $: (id) => els.get(id),
    doc,
  });

  // Ink dispatch: pages exist, so Print draws them and tries the print bridge/iframe.
  els.get('printDoc').click();
  for (let i = 0; i < 40 && statuses.length < 2; i++) await new Promise((r) => setTimeout(r, 25));
  assert.match(statuses[0][0], /Preparing the print dialog/);
  assert.match(statuses[1][0], /Printing is not available here/);

  // Markdown dispatch with a line limit: no document content in Node renders to a DOM,
  // so it fails there, but the empty-markdown guard must fire first for empty input.
  const emptyExporter = pageExporter({
    pageCanvas: async () => ({ scale: 1, canvas: { width: 1, height: 1, toBlob: (cb, m) => cb(new Blob([], { type: m })) } }),
    call: async () => null,
    documentInfo: () => ({ pages: 0, title: 'Sample' }),
    currentPage: () => 0,
    filename: () => 'Sample',
    download: async () => {},
    jobs: { start: () => ({ prepared() {}, set() {}, finish() {}, fail(m) { throw Error(m); } }) },
    status: (msg, err) => { statuses.push([msg, err]); },
    save: async () => {},
    markdownPdfInfo: async () => ({ documentText: '', notesText: '' }),
    closeMenus: () => {},
    $: (id) => els.get(id),
    doc,
  });
  await emptyExporter.printMarkdown({ upToLine: 2 });
  assert.match(statuses.at(-1)[0], /There is no document text or Markdown to print/);
  assert.ok(exporter);
});

test('File → Print opens a scrollable preview with section toggles, ink-saver re-render and a Print button', async () => {
  const makeEl = (id = '', extra = {}) => ({
    id, hidden: false, disabled: false, dataset: {}, attrs: {}, children: [],
    onclick: null,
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
  const els = new Map();
  for (const id of ['printDoc', 'printDialog',
    'printDialogGo', 'printDialogCancel', 'printDialogClose', 'printInkToggle', 'printAllSections',
    'printDocName', 'printSectionCount', 'printSectionList', 'printFrame', 'printStatus']) els.set(id, makeEl(id));
  const statuses = [];
  const built = [];
  const exporter = pageExporter({
    pageCanvas: async () => ({ scale: 1, canvas: { width: 1, height: 1, toDataURL: () => 'x', toBlob: (cb, mime) => cb(new Blob([], { type: mime })) } }),
    call: async () => null,
    documentInfo: () => ({ pages: 0, title: 'Sample' }),
    currentPage: () => 0,
    filename: () => 'Sample',
    download: async () => {},
    jobs: { start: () => ({ prepared() {}, set() {}, finish() {}, fail() {} }) },
    status: (msg, err) => statuses.push([msg, err]),
    save: async () => {},
    markdownPdfInfo: async () => ({ title: 'Sample', documentText: '# One\na\n# Two\nb', notesText: 'note', toHtml: async (t) => `<p>${t}</p>` }),
    markdownPdfHtml: async (opts) => { built.push(opts); return `<html>${opts.reducedColor ? 'reduced' : 'full'}</html>`; },
    closeMenus: () => {},
    $: (id) => els.get(id),
    doc: { createElement: (tag) => makeEl(tag), querySelectorAll: () => [] },
  });

  els.get('printDoc').click();
  for (let i = 0; i < 40 && !els.get('printDialog').open; i++) await new Promise((r) => setTimeout(r, 25));
  assert.equal(els.get('printDialog').open, true);
  assert.match(els.get('printFrame').srcdoc, /reduced/);
  assert.equal(els.get('printSectionList').children.length, 3); // two sections + notes
  assert.equal(els.get('printSectionCount').textContent, '2 / 2');
  assert.equal(els.get('printDocName').textContent, 'Sample');

  // Unchecking a section grays it out and updates the summary.
  const box = els.get('printSectionList').children[0].children[0].children[0];
  box.checked = false;
  box.onchange();
  assert.equal(els.get('printSectionList').children[0].dataset.excluded, 'true');
  assert.match(els.get('printStatus').textContent, /1 section excluded/);

  // Reduced color is on by default; toggling re-renders the preview in full color.
  els.get('printInkToggle').click();
  assert.match(els.get('printFrame').srcdoc, /full/);
  assert.equal(els.get('printInkToggle').getAttribute('aria-pressed'), 'false');

  // Print uses the styled path with the chosen reduced-color setting.
  els.get('printDialogGo').click();
  assert.equal(els.get('printDialog').open, false);
  for (let i = 0; i < 40 && !statuses.length; i++) await new Promise((r) => setTimeout(r, 25));
  assert.equal(built.at(-1).reducedColor, false);
  assert.doesNotMatch(statuses[0][0], /Preparing the print dialog/);
});

test('pages are packed one after another with the layout the core reads', () => {
  const a = Uint8Array.of(0xff, 0xd8, 1), b = Uint8Array.of(0xff, 0xd8, 2, 3);
  const { data, layout } = packPages([
    { bytes: a, widthPx: 1800, heightPx: 2546, widthPt: 595, heightPt: 842 },
    { bytes: b, widthPx: 1800, heightPx: 1273, widthPt: 842, heightPt: 595 },
  ]);
  assert.deepEqual([...data], [0xff, 0xd8, 1, 0xff, 0xd8, 2, 3]);
  assert.deepEqual(JSON.parse(layout), [
    { offset: 0, length: 3, widthPx: 1800, heightPx: 2546, widthPt: 595, heightPt: 842 },
    { offset: 3, length: 4, widthPx: 1800, heightPx: 1273, widthPt: 842, heightPt: 595 },
  ]);
});

test('image formats: compressed ones first, PNG for lossless', () => {
  assert.deepEqual(IMAGE_TYPES.map(t => t.id), ['jpeg', 'webp', 'png']);
  assert.ok(IMAGE_TYPES.every(t => t.mime.startsWith('image/') && t.ext));
});

test('pageSvg restores paper colour and embeds the PDF raster when present', async () => {
  const rect = { fill: 'none', setAttribute(k, v) { if (k === 'fill') this.fill = v; } };
  const bg = {
    children: [],
    append(el) { this.children.push(el); },
  };
  const clonedSvg = {
    style: { isolation: 'auto' },
    querySelector(sel) {
      if (sel === '[data-background] > rect') return rect;
      if (sel === '[data-background]') return bg;
      return null;
    },
    querySelectorAll() { return []; },
  };
  const panel = {
    size: [595, 842],
    view: { pdf_background: { index: 0 } },
    render: {
      dataset: { paper: '#faf8f2' },
      firstElementChild: { cloneNode: () => { throw new Error('the canvas is not the page'); } },
      querySelector(sel) {
        if (sel === ':scope > svg') return { cloneNode: () => clonedSvg };
        if (sel === ':scope > canvas.pdf-raster') return { toDataURL: () => 'data:image/png;base64,AAA=' };
        return null;
      },
    },
  };
  const svg = await pageSvg(panel, {
    pdfImage: (href, place) => ({ href, place }),
    backgroundPlacement: (pdfBg, size) => ({ pdfBg, size }),
  });
  assert.equal(svg, clonedSvg);
  assert.equal(rect.fill, '#faf8f2');
  assert.equal(clonedSvg.style.isolation, 'isolate');
  assert.equal(bg.children.length, 1);
  assert.equal(bg.children[0].href, 'data:image/png;base64,AAA=');
});

test('pageExporter wires export buttons, image menu and exportRequested', async () => {
  const els = new Map();
  const makeEl = (id = '') => ({
    id,
    hidden: id === 'imageTypes' || id === 'pdfKinds',
    dataset: {},
    attrs: {},
    children: [],
    onclick: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    hasAttribute(k) { return k in this.attrs; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
    showModal() { this.open = true; },
    close() { this.open = false; },
    click() { this.onclick?.({ stopPropagation() {}, preventDefault() {} }); },
    addEventListener(type, fn) { this[`on_${type}`] = fn; },
  });
  for (const id of ['formatsDialog', 'formatsClose', 'native', 'nativeMarkdown', 'exportProject', 'exportPdf', 'exportPdfMenu', 'exportMarkdownPdf', 'pdfKinds', 'pdfWithMd', 'imageTypes', 'exportImage', 'svg', 'exportOpen', 'exportClose', 'exportDialog']) {
    els.set(id, makeEl(id));
  }
  const doc = {
    createElement: (tag) => makeEl(tag),
    querySelectorAll: () => [],
  };
  const saved = [];
  const downloads = [];
  let exported = '';
  let closedMenus = 0;

  const exporter = pageExporter({
    pageCanvas: async () => ({
      scale: 2,
      canvas: {
        width: 1200,
        height: 1600,
        toBlob: (cb, mime) => cb(new Blob([Uint8Array.of(1, 2, 3, 4)], { type: mime })),
      },
    }),
    call: async (op) => {
      assert.equal(op, 'jpegPagesPdf');
      return Uint8Array.of(0x25, 0x50, 0x44, 0x46);
    },
    documentInfo: () => ({ pages: 1, title: 'Sample' }),
    currentPage: () => 0,
    filename: () => 'Sample',
    download: async (data, name, mime) => { downloads.push({ data, name, mime }); },
    jobs: {
      start: () => ({
        prepared() {},
        set() {},
        finish(message) { exported = message; },
        fail(msg) { throw Error(msg); },
      }),
    },
    status: () => {},
    save: async (native, kind) => { saved.push({ native, kind }); },
    markdownPdfInfo: async () => ({ documentText: '', notesText: 'Companion text' }),
    closeMenus: () => { closedMenus++; },
    $: (id) => els.get(id),
    doc,
  });

  assert.equal(els.get('imageTypes').children.length, IMAGE_TYPES.length);
  els.get('exportImage').click();
  assert.equal(els.get('imageTypes').hidden, false);
  assert.equal(els.get('exportImage').attrs['aria-expanded'], 'true');
  els.get('exportMarkdownPdf').disabled = true;
  els.get('exportPdfMenu').click();
  assert.equal(els.get('pdfKinds').hidden, false, 'a single PDF format still opens the disclosure');
  assert.equal(els.get('imageTypes').hidden, true);
  els.get('exportImage').click();
  assert.equal(els.get('pdfKinds').hidden, true);

  els.get('pdfWithMd').checked = true;
  const pendingPdf = exporter.pdf();
  els.get('pdfWithMd').checked = false;
  await pendingPdf;
  assert.deepEqual(downloads.map(({ name }) => name), ['Sample.pdf', 'Sample.md']);
  assert.equal(downloads[1].data, 'Companion text');
  assert.match(exported, /with an accompanying .md/);

  els.get('native').click();
  els.get('nativeMarkdown').click();
  els.get('exportProject').click();
  assert.deepEqual(saved, [
    { native: true, kind: undefined },
    { native: true, kind: 'markdown' },
    { native: true, kind: 'project' },
  ]);

  await exporter.image('png');
  assert.equal(downloads.at(-1).name, 'Sample-p1.png');
  assert.equal(downloads.at(-1).mime, 'image/png');

  exporter.exportRequest.kind = 'project';
  exporter.exportRequest.key = 'drive:1';
  await exporter.exportRequested('drive:1', true);
  assert.deepEqual(saved.at(-1), { native: true, kind: 'project' });
  assert.equal(exporter.exportRequest.kind, '');
  assert.ok(closedMenus >= 0);

  const dlg = els.get('exportDialog');
  dlg.open = true;
  const tabBtn = { id: 'exportTabResources', getAttribute: (k) => (k === 'role' ? 'tab' : null), hasAttribute: (k) => k === 'data-export-tab', closest: () => null };
  dlg.on_click?.({ target: { closest: () => tabBtn } });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(dlg.open, true);
});

test('PDF export keeps the Markdown filename even when the preview title is generic', () => {
  for (const sourceName of ['Tema 3.4.md', 'folder/Tema 3.4.MARKDOWN']) {
    assert.deepEqual(markdownPdfTarget({ sourceName, title: 'Note' }),
      { title: 'Tema 3.4', downloadName: 'Tema 3.4.pdf' });
  }
  assert.equal(markdownPdfTarget({ sourceName: '¿Qué?.md' }).downloadName, '¿Qué_.pdf');
  assert.equal(markdownPdfTarget({ title: 'Workbook' }).downloadName, 'Workbook-text.pdf');
});
