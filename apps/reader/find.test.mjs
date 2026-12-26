import test from 'node:test';
import assert from 'node:assert/strict';

function installDomStub() {
  const elements = new Map();
  function makeEl(tag = 'div', id = '') {
    const attrs = new Map();
    const classes = new Set();
    const el = {
      tagName: tag.toUpperCase(),
      id,
      hidden: id === 'findBar' || id === 'findResults' || id === 'findProgress',
      value: '',
      textContent: '',
      disabled: false,
      checked: false,
      title: '',
      children: [],
      options: [],
      selectedOptions: [],
      dataset: {},
      style: {},
      parentNode: null,
      isConnected: true,
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      append(...nodes) {
        for (const n of nodes) {
          if (n && typeof n === 'object') n.parentNode = el;
          el.children.push(n);
          if (tag === 'select') el.options.push(n);
        }
      },
      replaceChildren(...nodes) {
        el.children = [];
        el.append(...nodes);
      },
      remove() {
        el.parentNode = null;
      },
      focus() {},
      select() {},
      closest() { return null; },
      querySelector() { return null; },
      addEventListener() {},
      showModal() {},
      close() {},
    };
    return el;
  }

  const getEl = (id) => {
    if (!elements.has(id)) {
      const tag = id === 'ocrLanguage' ? 'select' : id === 'findInput' ? 'input' : 'div';
      elements.set(id, makeEl(tag, id));
    }
    return elements.get(id);
  };

  globalThis.document = {
    getElementById: getEl,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
    createDocumentFragment: () => makeEl('fragment'),
  };
  globalThis.localStorage = {
    _map: new Map(),
    getItem(k) { return this._map.get(k) ?? null; },
    setItem(k, v) { this._map.set(k, String(v)); },
  };
  return { elements, getEl, makeEl };
}

installDomStub();
const { findController, PDF_LRU_LIMIT, PDF_WORDS, pdfSource, ocrEntryWords, isFastOcrEntry, isFullOcrEntry } = await import('./find.js');

function makeView(page) {
  return {
    slot: page,
    size: [612, 792],
    pdf_background: { resource_id: 'doc.pdf', page_index: page, rect: [0, 0, 612, 792] },
    texts: [],
    ink_text: [],
    recognized_text: [],
    timings: [],
  };
}

function makeHarness(totalPages, { seeded = null } = {}) {
  const idb = new Map();
  if (seeded) idb.set('note-1', structuredClone(seeded));
  let extractCalls = [];
  const views = Array.from({ length: totalPages }, (_, i) => makeView(i));
  const panelList = views.map((view, index) => ({
    index,
    view,
    size: view.size,
    near: false,
    render: true,
    el: document.createElement('div'),
  }));
  const library = {
    async searchData(fp) {
      const val = idb.get(fp);
      return val ? structuredClone(val) : null;
    },
    async saveSearchData(fp, value) {
      idb.set(fp, structuredClone(value));
    },
  };
  const controller = findController({
    call: async (_method, { page }) => views[page],
    library,
    backgrounds: () => ({
      async words(bg) {
        extractCalls.push(bg.page_index);
        return [{ text: `page${bg.page_index}`, box: [10, 10, 40, 12] }];
      },
    }),
    panels: () => panelList,
    jump: () => {},
    audio: { entries: [] },
    status: () => {},
    pageCanvas: async () => ({ canvas: null, scale: 1 }),
    documentInfo: () => ({ pages: totalPages }),
    jobs: () => ({ start: () => ({ set() {}, finish() {}, fail() {} }) }),
  });
  controller.reset('note-1');
  return {
    controller,
    idb,
    panelList,
    views,
    get extractCalls() { return extractCalls; },
    resetExtractCalls() { extractCalls = []; },
  };
}

test('caps in-memory stored.pdf to an LRU of 24 pages when Find is closed', async () => {
  const h = makeHarness(35);
  for (let i = 0; i < 30; i++) {
    h.panelList[i].near = true;
    await h.controller.selectable(h.panelList[i], { immediate: true });
    h.panelList[i].near = false;
  }
  assert.equal(h.controller.visible, false);
  assert.equal(h.controller.pdfCacheSize, PDF_LRU_LIMIT);

  // Visiting page 29 (most recent) should hit cache without re-extracting
  h.resetExtractCalls();
  h.panelList[29].near = true;
  await h.controller.selectable(h.panelList[29], { immediate: true });
  assert.deepEqual(h.extractCalls, []);

  // Visiting page 0 (oldest, evicted) should re-extract seamlessly and keep cap at 24
  h.panelList[0].near = true;
  await h.controller.selectable(h.panelList[0], { immediate: true });
  assert.deepEqual(h.extractCalls, [0]);
  assert.equal(h.controller.pdfCacheSize, PDF_LRU_LIMIT);
  h.controller.reset('');
});

test('keeps IndexedDB persistence intact across eviction so find.open() reloads without re-extracting', async () => {
  const total = 32;
  const seeded = { pdf: {}, pdfFrom: {}, pdfWords: PDF_WORDS, ocr: {}, text: {}, audio: {}, pages: {} };
  for (let i = 0; i < total; i++) {
    const v = makeView(i);
    seeded.pdf[i] = [{ text: `needle${i}`, box: [10, 10, 40, 12] }];
    seeded.pdfFrom[i] = pdfSource(v);
    seeded.pages[i] = i;
  }
  const h = makeHarness(total, { seeded });

  // While Find is closed, load() caps in-memory stored.pdf to 24 pages
  h.panelList[31].near = true;
  await h.controller.selectable(h.panelList[31], { immediate: true });
  assert.equal(h.controller.pdfCacheSize, PDF_LRU_LIMIT);
  assert.deepEqual(h.extractCalls, []);

  // Even after opening Find, it reloads all 32 pages from IndexedDB with zero PDF.js re-extractions
  h.controller.open();
  await h.controller.pageText(0);
  assert.deepEqual(h.extractCalls, []);
  assert.equal(h.controller.pdfCacheSize, total);
  const text0 = await h.controller.pageText(0);
  assert.equal(text0.pdf, 'needle0');

  // Closing Find evicts in-memory stored.pdf back to 24 pages, while IndexedDB still has all 32
  h.controller.close();
  assert.equal(h.controller.pdfCacheSize, PDF_LRU_LIMIT);
  assert.equal(Object.keys(h.idb.get('note-1').pdf).length, total);
  h.controller.reset('');
});

test('trim() clears non-visible stored.pdf entries and hibernate() clears all while preserving IndexedDB', async () => {
  const total = 30;
  const seeded = { pdf: {}, pdfFrom: {}, pdfWords: PDF_WORDS, ocr: {}, text: {}, audio: {}, pages: {} };
  for (let i = 0; i < total; i++) {
    const v = makeView(i);
    seeded.pdf[i] = [{ text: `word${i}`, box: [10, 10, 40, 12] }];
    seeded.pdfFrom[i] = pdfSource(v);
    seeded.pages[i] = i;
  }
  const h = makeHarness(total, { seeded });

  // Open Find so all 30 pages are in memory
  h.controller.open();
  await h.controller.pageText(0);
  assert.equal(h.controller.pdfCacheSize, total);

  // Mark only pages 2 and 3 as visible
  h.panelList[2].near = true;
  h.panelList[3].near = true;

  const trimmed = h.controller.trim();
  assert.equal(trimmed, total - 2);
  assert.equal(h.controller.pdfCacheSize, 2);

  // Visible pages still hit cache without re-extraction
  h.resetExtractCalls();
  await h.controller.selectable(h.panelList[2], { immediate: true });
  assert.deepEqual(h.extractCalls, []);

  // hibernate() clears all in-memory entries including visible ones
  const hibernated = h.controller.hibernate();
  assert.equal(hibernated, 2);
  assert.equal(h.controller.pdfCacheSize, 0);

  // IndexedDB still has all 30 pages intact
  assert.equal(Object.keys(h.idb.get('note-1').pdf).length, total);

  // Restructure + open() reloads seamlessly from IndexedDB with zero re-extraction
  h.resetExtractCalls();
  h.controller.restructure();
  await h.controller.pageText(15);
  assert.deepEqual(h.extractCalls, []);
  const text15 = await h.controller.pageText(15);
  assert.equal(text15.pdf, 'word15');
  h.controller.reset('');
});

test('persisting new pages after LRU eviction merges with IndexedDB instead of losing evicted pages', async () => {
  const total = 30;
  const seeded = { pdf: {}, pdfFrom: {}, pdfWords: PDF_WORDS, ocr: {}, text: {}, audio: {}, pages: {} };
  for (let i = 0; i < 29; i++) {
    const v = makeView(i);
    seeded.pdf[i] = [{ text: `saved${i}`, box: [10, 10, 40, 12] }];
    seeded.pdfFrom[i] = pdfSource(v);
    seeded.pages[i] = i;
  }
  const h = makeHarness(total, { seeded });

  // Visit page 29 (not yet in IndexedDB) while Find is closed -> loads + evicts to 24 + schedules persistSoon
  h.panelList[29].near = true;
  await h.controller.selectable(h.panelList[29], { immediate: true });
  assert.equal(h.controller.pdfCacheSize, PDF_LRU_LIMIT);
  assert.deepEqual(h.extractCalls, [29]);

  // trim() flushes pending persistence before clearing non-visible entries
  h.controller.trim();
  await new Promise((r) => setTimeout(r, 10));

  // IndexedDB must still contain all 29 original pages PLUS newly extracted page 29
  const persisted = h.idb.get('note-1');
  assert.equal(Object.keys(persisted.pdf).length, total);
  assert.equal(persisted.pdf[0][0].text, 'saved0');
  assert.equal(persisted.pdf[29][0].text, 'page29');
  h.controller.reset('');
});

test('fastOcr is opt-in, indexes fast:true entries into SearchIndex/text-layer, and syncs toggle UI', async () => {
  const idb = new Map();
  const views = [
    { slot: 0, size: [612, 792], svg: '<svg><path data-item="stroke:1"/></svg>', texts: [], ink_text: [], recognized_text: [], timings: [] },
    { slot: 1, size: [612, 792], svg: '<svg><path data-item="stroke:2"/></svg>', texts: [], ink_text: [], recognized_text: [], timings: [] },
  ];
  const panelList = views.map((view, index) => ({
    index,
    view,
    size: view.size,
    near: true,
    render: true,
    el: document.createElement('div'),
  }));
  const fastCalls = [];
  const canvasWidths = [];
  const storageMap = new Map();
  const storage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
  };

  const controller = findController({
    call: async (_method, { page }) => views[page],
    library: {
      async searchData(fp) { const v = idb.get(fp); return v ? structuredClone(v) : null; },
      async saveSearchData(fp, value) { idb.set(fp, structuredClone(value)); },
    },
    backgrounds: () => ({ async words() { return []; } }),
    panels: () => panelList,
    jump: () => {},
    audio: { entries: [] },
    status: () => {},
    pageCanvas: async (page, width) => {
      canvasWidths.push(width);
      return { canvas: { width, height: Math.round(width * 1.2) }, scale: width / 612 };
    },
    documentInfo: () => ({ pages: views.length }),
    jobs: () => ({ start: () => ({ set() {}, finish() {}, fail() {} }) }),
    currentPage: () => 0,
    isBusy: () => false,
    fastOcrStorage: storage,
    fastOcrOptions: { cooldownMs: 5, idleResumeMs: 20 },
    fastRecognize: async (canvas) => {
      fastCalls.push(canvas.width);
      return {
        words: [{ text: `handwritten${fastCalls.length}`, box: [100, 100, 80, 20], confidence: 82 }],
        fast: true,
      };
    },
  });

  controller.reset('note-fast');
  // Opt-in: off by default
  assert.equal(controller.fastOcr.isEnabled(), false);
  assert.equal(document.getElementById('findFastOcr').getAttribute('aria-pressed'), 'false');
  assert.equal(document.getElementById('ocrFastSearch').checked, false);
  controller.open();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(fastCalls.length, 0);

  // Enable via toggle -> syncs UI and indexes both pages at <= 960px
  controller.fastOcr.setEnabled(true);
  assert.equal(controller.fastOcr.isEnabled(), true);
  assert.equal(document.getElementById('findFastOcr').getAttribute('aria-pressed'), 'true');
  assert.equal(document.getElementById('ocrFastSearch').checked, true);

  for (let i = 0; i < 40 && fastCalls.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.equal(fastCalls.length, 2);
  assert.ok(canvasWidths.every((w) => w <= 960));

  // Fast OCR words are searchable in pageText and indexed into SearchIndex
  const p0Text = await controller.pageText(0);
  assert.equal(p0Text.ocr, 'handwritten1');

  // Verify fast:true vs full OCR upgrade semantics
  const fastEntry = { words: [{ text: 'approx', box: [0, 0, 10, 10] }], fast: true, rev: 0 };
  const fullEntry = [{ text: 'exact', box: [0, 0, 10, 10] }];
  assert.equal(isFastOcrEntry(fastEntry), true);
  assert.equal(isFullOcrEntry(fastEntry), false);
  assert.deepEqual(ocrEntryWords(fastEntry), fastEntry.words);
  assert.equal(isFastOcrEntry(fullEntry), false);
  assert.equal(isFullOcrEntry(fullEntry), true);
  assert.deepEqual(ocrEntryWords(fullEntry), fullEntry);

  controller.fastOcr.setEnabled(false);
  controller.reset('');
});
