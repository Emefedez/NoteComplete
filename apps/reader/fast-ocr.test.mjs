import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FAST_OCR_STORAGE_KEY,
  FAST_OCR_MIN_PDF_WORDS,
  FAST_OCR_MAX_DIM,
  loadFastOcrEnabled,
  saveFastOcrEnabled,
  isFastOcrPageEligible,
  pickNextFastOcrPage,
  downscaleGrayscale,
  hasReadableContent,
  createFastOcrScheduler,
} from './fast-ocr.js';
import { readPageFast } from './ocr.js';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

function makeRgba(w, h, fill = [255, 255, 255, 255]) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    buf[o] = fill[0];
    buf[o + 1] = fill[1];
    buf[o + 2] = fill[2];
    buf[o + 3] = fill[3];
  }
  return buf;
}

function drawRectRgba(buf, w, x0, y0, rw, rh, color = [20, 20, 20, 255]) {
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      const o = (y * w + x) * 4;
      buf[o] = color[0];
      buf[o + 1] = color[1];
      buf[o + 2] = color[2];
      buf[o + 3] = color[3];
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate, timeoutMs = 1500, stepMs = 10) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(stepMs);
  }
  assert.fail(`Condition not met within ${timeoutMs}ms`);
}

// ---------------------------------------------------------------------------
// 1. Storage persistence
// ---------------------------------------------------------------------------

test('storage persistence defaults to false and toggles cleanly', () => {
  const storage = makeMemoryStorage();
  assert.equal(FAST_OCR_STORAGE_KEY, 'notecomplete.fastSearchOcr');
  assert.equal(loadFastOcrEnabled(storage), false);

  assert.equal(saveFastOcrEnabled(true, storage), true);
  assert.equal(storage.getItem(FAST_OCR_STORAGE_KEY), '1');
  assert.equal(loadFastOcrEnabled(storage), true);

  assert.equal(saveFastOcrEnabled(false, storage), false);
  assert.equal(storage.getItem(FAST_OCR_STORAGE_KEY), '0');
  assert.equal(loadFastOcrEnabled(storage), false);

  // Legacy/boolean string compatibility
  storage.setItem(FAST_OCR_STORAGE_KEY, 'true');
  assert.equal(loadFastOcrEnabled(storage), true);

  // Resilient to missing or throwing storage
  assert.equal(loadFastOcrEnabled(null), false);
  const throwing = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota'); },
  };
  assert.equal(loadFastOcrEnabled(throwing), false);
  assert.equal(saveFastOcrEnabled(true, throwing), true);
});

// ---------------------------------------------------------------------------
// 2. Page eligibility & priority queue
// ---------------------------------------------------------------------------

test('pickNextFastOcrPage skips PDF-text, blank, full-OCR, and current fast-OCR pages', () => {
  const pages = [
    { index: 0, revision: 'r1', pdfWordCount: FAST_OCR_MIN_PDF_WORDS, hasFullOcr: false, hasFastOcr: false, hasContent: true },
    { index: 1, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: false },
    { index: 2, revision: 'r1', pdfWordCount: 0, hasFullOcr: true, hasFastOcr: false, hasContent: true },
    { index: 3, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: true, fastOcrRevision: 'r1', hasContent: true },
    { index: 4, revision: 'r1', pdfWordCount: 2, hasFullOcr: false, hasFastOcr: false, hasContent: true },
  ];

  const next = pickNextFastOcrPage(pages, 0);
  assert.equal(next?.index, 4);

  // When completed for current revision via state.completed, page 4 is skipped too
  const completed = new Map([[4, 'r1']]);
  assert.equal(pickNextFastOcrPage(pages, 0, { completed }), null);
});

test('pickNextFastOcrPage re-queues page when revision changes', () => {
  const pages = [
    { index: 0, revision: 'rev-2', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: true, fastOcrRevision: 'rev-1', hasContent: true },
    { index: 1, revision: 'rev-1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: true, fastOcrRevision: 'rev-1', hasContent: true },
  ];

  assert.equal(pickNextFastOcrPage(pages, 1)?.index, 0);

  // Also re-queues when state.completed holds an older revision
  const pages2 = [
    { index: 0, revision: 'rev-2', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
  ];
  assert.equal(
    pickNextFastOcrPage(pages2, 0, { completed: new Map([[0, 'rev-1']]) })?.index,
    0,
  );
  assert.equal(
    pickNextFastOcrPage(pages2, 0, { completed: new Map([[0, 'rev-2']]) }),
    null,
  );
});

test('pickNextFastOcrPage prioritizes outward from currentPage: [c, c+1, c-1, c+2, c-2, ...]', () => {
  const pages = Array.from({ length: 7 }, (_, index) => ({
    index,
    revision: 'r1',
    pdfWordCount: 0,
    hasFullOcr: false,
    hasFastOcr: false,
    hasContent: true,
  }));

  const completed = new Map();
  const order = [];
  while (true) {
    const next = pickNextFastOcrPage(pages, 3, { completed });
    if (!next) break;
    order.push(next.index);
    completed.set(next.index, next.revision);
  }

  assert.deepEqual(order, [3, 4, 2, 5, 1, 6, 0]);
});

test('pickNextFastOcrPage enforces failure cooldown, retry cap, and session cap', () => {
  const page = { index: 0, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true };

  // 1st failure within cooldown -> skipped
  const failures = new Map([[0, { count: 1, lastAttemptAt: 1000, revision: 'r1' }]]);
  assert.equal(isFastOcrPageEligible(page, { failures, now: 2000, failCooldownMs: 5000 }), false);

  // 1st failure after cooldown -> eligible for 1 retry
  assert.equal(isFastOcrPageEligible(page, { failures, now: 7000, failCooldownMs: 5000 }), true);

  // 2nd failure (max 1 retry reached) -> permanently skipped for this revision
  failures.set(0, { count: 2, lastAttemptAt: 7000, revision: 'r1' });
  assert.equal(isFastOcrPageEligible(page, { failures, now: 99_000, failCooldownMs: 5000 }), false);

  // Revision changed -> eligible again
  assert.equal(isFastOcrPageEligible({ ...page, revision: 'r2' }, { failures, now: 99_000, failCooldownMs: 5000 }), true);

  // Session cap
  assert.equal(pickNextFastOcrPage([page], 0, { maxPagesPerSession: 2, sessionCount: 2 }), null);
});

// ---------------------------------------------------------------------------
// 3. Downscaled grayscale preprocessor & blank detection
// ---------------------------------------------------------------------------

test('downscaleGrayscale caps longest side at maxDim and preserves aspect ratio', () => {
  // Landscape 1920x1080 -> 960x540
  const srcW = 1920;
  const srcH = 1080;
  const rgba = makeRgba(srcW, srcH, [240, 240, 240, 255]);
  drawRectRgba(rgba, srcW, 200, 200, 400, 120, [20, 40, 80, 255]);

  const out = downscaleGrayscale(rgba, srcW, srcH, FAST_OCR_MAX_DIM);
  assert.equal(out.width, 960);
  assert.equal(out.height, 540);
  assert.equal(out.scale, 0.5);
  assert.equal(out.data.length, 960 * 540 * 4);
  assert.equal(out.gray.length, 960 * 540);

  // Verify grayscale (R === G === B, A === 255)
  for (let i = 0; i < 1000; i++) {
    const o = i * 4;
    assert.equal(out.data[o], out.data[o + 1]);
    assert.equal(out.data[o + 1], out.data[o + 2]);
    assert.equal(out.data[o + 3], 255);
  }

  // Portrait 600x1200 with maxDim=300 -> 150x300
  const pRgba = makeRgba(600, 1200, [255, 255, 255, 255]);
  const pOut = downscaleGrayscale(pRgba, 600, 1200, 300);
  assert.equal(pOut.width, 150);
  assert.equal(pOut.height, 300);
  assert.equal(pOut.scale, 0.25);

  // Smaller than maxDim -> keeps dimensions
  const small = makeRgba(120, 80, [255, 255, 255, 255]);
  const sOut = downscaleGrayscale(small, 120, 80, 960);
  assert.equal(sOut.width, 120);
  assert.equal(sOut.height, 80);
  assert.equal(sOut.scale, 1);
});

test('hasReadableContent distinguishes blank/uniform pages from ink/text pages', () => {
  // Blank white RGBA
  const blankWhite = makeRgba(120, 120, [255, 255, 255, 255]);
  assert.equal(hasReadableContent(blankWhite, 120, 120), false);

  // Blank transparent RGBA (empty ink layer)
  const blankTransparent = makeRgba(120, 120, [0, 0, 0, 0]);
  assert.equal(hasReadableContent(blankTransparent, 120, 120), false);

  // Solid dark page
  const solidDark = makeRgba(120, 120, [30, 30, 30, 255]);
  assert.equal(hasReadableContent(solidDark, 120, 120), false);

  // Faint uniform noise (+/- 3 around 245)
  const noisyGray = new Uint8Array(120 * 120);
  for (let i = 0; i < noisyGray.length; i++) noisyGray[i] = 243 + (i % 5);
  assert.equal(hasReadableContent(noisyGray, 120, 120), false);

  // Dark handwriting strokes on transparent canvas (downscaled)
  const inkCanvas = makeRgba(240, 240, [0, 0, 0, 0]);
  drawRectRgba(inkCanvas, 240, 30, 40, 80, 10, [15, 15, 15, 255]);
  drawRectRgba(inkCanvas, 240, 30, 70, 60, 10, [15, 15, 15, 255]);
  const processed = downscaleGrayscale(inkCanvas, 240, 240, 120);
  assert.equal(hasReadableContent(processed.gray, processed.width, processed.height), true);
  assert.equal(hasReadableContent(processed.data, processed.width, processed.height), true);

  // Light text on dark background
  const darkTheme = makeRgba(120, 120, [24, 24, 28, 255]);
  drawRectRgba(darkTheme, 120, 20, 40, 50, 8, [235, 235, 235, 255]);
  assert.equal(hasReadableContent(darkTheme, 120, 120), true);
});

// ---------------------------------------------------------------------------
// 4. Idle-yielding activity-aware scheduler
// ---------------------------------------------------------------------------

test('createFastOcrScheduler is disabled by default and never runs', async () => {
  let calls = 0;
  const scheduler = createFastOcrScheduler({
    getPages: () => [{ index: 0, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true }],
    getCurrentPage: () => 0,
    isBusy: () => false,
    recognizeFast: async () => { calls++; },
    cooldownMs: 5,
    idleResumeMs: 20,
  });

  assert.equal(scheduler.getStatus().enabled, false);
  scheduler.kick();
  await sleep(40);
  assert.equal(calls, 0);
  scheduler.dispose();
});

test('createFastOcrScheduler runs strictly 1-at-a-time in priority order from currentPage', async () => {
  const pages = Array.from({ length: 5 }, (_, index) => ({
    index,
    revision: 'r1',
    pdfWordCount: 0,
    hasFullOcr: false,
    hasFastOcr: false,
    hasContent: true,
  }));

  const processed = [];
  let concurrent = 0;
  let maxConcurrent = 0;
  const statuses = [];

  const scheduler = createFastOcrScheduler({
    getPages: () => pages,
    getCurrentPage: () => 2,
    isBusy: () => false,
    recognizeFast: async (pageIndex) => {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      await sleep(10);
      processed.push(pageIndex);
      pages[pageIndex].hasFastOcr = true;
      pages[pageIndex].fastOcrRevision = 'r1';
      concurrent--;
    },
    onStatus: (s) => statuses.push(s),
    cooldownMs: 5,
    idleResumeMs: 30,
  });

  scheduler.setEnabled(true);
  await waitFor(() => processed.length === 5);

  assert.equal(maxConcurrent, 1);
  assert.deepEqual(processed, [2, 3, 1, 4, 0]);
  const final = scheduler.getStatus();
  assert.equal(final.done, 5);
  assert.equal(final.total, 5);
  assert.equal(final.running, false);
  assert.equal(final.reason, 'complete');
  assert.ok(statuses.some((s) => s.running && s.currentPage === 2));
  scheduler.dispose();
});

test('createFastOcrScheduler pauses on noteActivity and isBusy, then resumes after quiet period', async () => {
  const pages = [
    { index: 0, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
    { index: 1, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
  ];

  let busy = false;
  const processed = [];
  const statuses = [];

  const scheduler = createFastOcrScheduler({
    getPages: () => pages,
    getCurrentPage: () => 0,
    isBusy: () => busy,
    recognizeFast: async (pageIndex) => {
      processed.push(pageIndex);
      pages[pageIndex].hasFastOcr = true;
      pages[pageIndex].fastOcrRevision = 'r1';
    },
    onStatus: (s) => statuses.push(s),
    cooldownMs: 10,
    idleResumeMs: 50,
  });

  // Start busy -> must pause and not run until busy clears
  busy = true;
  scheduler.setEnabled(true);
  await sleep(35);
  assert.equal(processed.length, 0);
  assert.equal(scheduler.getStatus().paused, true);
  assert.equal(scheduler.getStatus().reason, 'busy');

  // Clear busy -> should run page 0
  busy = false;
  await waitFor(() => processed.length === 1);
  assert.deepEqual(processed, [0]);

  // Immediately report user activity -> must pause before page 1
  scheduler.noteActivity('drawing');
  assert.equal(scheduler.getStatus().paused, true);
  assert.equal(scheduler.getStatus().reason, 'drawing');
  await sleep(25);
  assert.deepEqual(processed, [0]);

  // After quiet period (idleResumeMs = 50ms), page 1 runs automatically
  await waitFor(() => processed.length === 2);
  assert.deepEqual(processed, [0, 1]);
  assert.ok(statuses.some((s) => s.paused && s.reason === 'drawing'));
  scheduler.dispose();
});

test('createFastOcrScheduler cancels cleanly on setEnabled(false) and dispose()', async () => {
  const pages = [
    { index: 0, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
    { index: 1, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
  ];

  let aborted = false;
  let started = 0;
  let resolveInFlight;

  const scheduler = createFastOcrScheduler({
    getPages: () => pages,
    getCurrentPage: () => 0,
    isBusy: () => false,
    recognizeFast: (_pageIndex, signal) => {
      started++;
      signal.addEventListener('abort', () => { aborted = true; });
      return new Promise((resolve) => { resolveInFlight = resolve; });
    },
    cooldownMs: 5,
    idleResumeMs: 20,
  });

  scheduler.setEnabled(true);
  await waitFor(() => started === 1);
  assert.equal(scheduler.getStatus().running, true);

  scheduler.setEnabled(false);
  assert.equal(aborted, true);
  assert.equal(scheduler.getStatus().enabled, false);
  assert.equal(scheduler.getStatus().running, false);

  // Resolving the aborted promise must not schedule page 1
  resolveInFlight();
  await sleep(30);
  assert.equal(started, 1);

  // Dispose also aborts cleanly and ignores subsequent setEnabled(true)
  aborted = false;
  scheduler.setEnabled(true);
  await waitFor(() => started === 2);
  scheduler.dispose();
  assert.equal(aborted, true);
  assert.equal(scheduler.getStatus().reason, 'disposed');
  scheduler.setEnabled(true);
  await sleep(30);
  assert.equal(started, 2);
});

test('createFastOcrScheduler retries a failed page once then skips it', async () => {
  const pages = [
    { index: 0, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
    { index: 1, revision: 'r1', pdfWordCount: 0, hasFullOcr: false, hasFastOcr: false, hasContent: true },
  ];

  const attempts = new Map();
  const scheduler = createFastOcrScheduler({
    getPages: () => pages,
    getCurrentPage: () => 0,
    isBusy: () => false,
    recognizeFast: async (pageIndex) => {
      attempts.set(pageIndex, (attempts.get(pageIndex) ?? 0) + 1);
      if (pageIndex === 0) throw new Error('ocr worker hiccup');
      pages[pageIndex].hasFastOcr = true;
      pages[pageIndex].fastOcrRevision = 'r1';
    },
    cooldownMs: 5,
    failCooldownMs: 25,
    idleResumeMs: 20,
    maxRetries: 1,
  });

  scheduler.setEnabled(true);
  await waitFor(() => scheduler.getStatus().reason === 'complete');

  // Page 0 attempted twice (initial + 1 retry) and then skipped; page 1 succeeded once
  assert.equal(attempts.get(0), 2);
  assert.equal(attempts.get(1), 1);
  scheduler.dispose();
});

// ---------------------------------------------------------------------------
// 5. readPageFast integration (blank skip, box scaling, abort) & UI wiring
// ---------------------------------------------------------------------------

function makeFakeCanvas(width, height, rgba) {
  let stored = rgba;
  const ctx = {
    getImageData: () => ({ data: stored, width, height }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: (img) => { stored = img.data; },
  };
  return {
    width,
    height,
    getContext: () => ctx,
  };
}

test('readPageFast skips blank canvas without touching Tesseract worker', async () => {
  let workerCalls = 0;
  const worker = {
    async setParameters() { workerCalls++; },
    async recognize() { workerCalls++; return { data: { blocks: [] } }; },
  };

  const blank = makeFakeCanvas(800, 600, makeRgba(800, 600, [255, 255, 255, 255]));
  const res = await readPageFast(blank, { worker });
  assert.deepEqual(res, { words: [], skipped: true, fast: true });
  assert.equal(workerCalls, 0);
});

test('readPageFast downscales once, runs single pass, and maps word boxes back to original canvas coords', async () => {
  const prevDoc = globalThis.document;
  let smallCanvasDims = null;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const fake = makeFakeCanvas(0, 0, new Uint8ClampedArray(0));
      return fake;
    },
  };
  try {
    const srcW = 1920;
    const srcH = 1080;
    const rgba = makeRgba(srcW, srcH, [255, 255, 255, 255]);
    drawRectRgba(rgba, srcW, 200, 120, 400, 80, [15, 15, 15, 255]);
    const canvas = makeFakeCanvas(srcW, srcH, rgba);

    const psmCalls = [];
    let recognizeCalls = 0;
    const worker = {
      async setParameters(params) { psmCalls.push(params.tessedit_pageseg_mode); },
      async recognize(inputCanvas) {
        recognizeCalls++;
        smallCanvasDims = [inputCanvas.width, inputCanvas.height];
        return {
          data: {
            blocks: [{
              paragraphs: [{
                lines: [{
                  words: [
                    { text: 'Hello', confidence: 88, bbox: { x0: 100, y0: 60, x1: 180, y1: 80 } },
                    { text: 'noise', confidence: 12, bbox: { x0: 200, y0: 60, x1: 240, y1: 80 } },
                  ],
                }],
              }],
            }],
          },
        };
      },
    };

    const res = await readPageFast(canvas, { worker, maxDim: 960 });
    assert.equal(res.fast, true);
    assert.equal(recognizeCalls, 1);
    assert.deepEqual(psmCalls, ['3']);
    assert.deepEqual(smallCanvasDims, [960, 540]);
    assert.equal(res.words.length, 1);
    assert.equal(res.words[0].text, 'Hello');
    // scale = 960 / 1920 = 0.5 -> boxes mapped back by 1 / 0.5 = 2x
    assert.deepEqual(res.words[0].box, [200, 120, 160, 40]);

    // Pre-aborted signal returns cleanly without invoking worker
    const ac = new AbortController();
    ac.abort();
    const aborted = await readPageFast(canvas, { worker, signal: ac.signal });
    assert.equal(aborted.aborted, true);
    assert.equal(recognizeCalls, 1);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('reader HTML, CSS, and app.js wire Fast OCR toggle and activity hooks', () => {
  const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');

  assert.match(html, /id="findFastOcr"[^>]*aria-pressed="false"/);
  assert.match(html, /id="findFastOcrBadge"/);
  assert.match(html, /id="ocrFastSearch"[^>]*type="checkbox"/);
  assert.match(css, /\.find-fast-ocr\[aria-pressed="true"\]/);
  assert.match(app, /find\.fastOcr\.noteActivity\(/);
  assert.match(app, /find\.fastOcr\.kick\(/);
  assert.match(app, /find\?\.fastOcr\?\.reset\?\.\(/);
});
