import assert from "node:assert/strict";
import test from "node:test";
import { rasterTarget, rasterKind, CANVAS_MAX_SIDE, textWords, textGlyphs, letterSpaced, PdfBackgrounds, RASTERS_KEPT, pdfBitmapBudget } from "./pdf-background.js";
import { createBitmapBudget } from "./bitmap-budget.js";

test("PDF raster target follows displayed width and keeps a bounded pixel budget", () => {
  const target = rasterTarget({ width: 612, height: 792 }, 960, 1);
  assert.equal(target.width, 1920);
  assert.equal(target.height, 2485);

  const capped = rasterTarget({ width: 5000, height: 7000 }, 6000, 3);
  assert.ok(capped.width <= 8192);
  assert.ok(capped.height <= 8192);
  assert.ok(capped.width * capped.height < 12_010_000);
  assert.ok(capped.width > 2000);
});

test("PDF raster quality: the setting is for a 2× screen, and a 1× screen gets what it shows", () => {
  const page = { width: 600, height: 800 };
  const balanced = { scale: 2, megapixels: 12 }, sharp = { scale: 3, megapixels: 20 }, fast = { scale: 1, megapixels: 4 };
  assert.equal(rasterTarget(page, 600, 2, balanced).width, 1200, "2× screen: as before");
  assert.equal(rasterTarget(page, 600, 3, balanced).width, 1200, "3× screen: never more than the setting");
  assert.equal(rasterTarget(page, 600, 1, balanced).width, 600, "1× screen: its own pixels");
  assert.equal(rasterTarget(page, 600, 1, sharp).width, 900);
  assert.equal(rasterTarget(page, 600, 1, fast).width, 600, "never below the screen");
  assert.equal(rasterTarget(page, 600, 1.5, balanced).width, 900);
});
test("PDF raster kind: a canvas larger than some tablets can show becomes a picture", () => {
  const a4 = { width: 595, height: 842 }, balanced = { scale: 2, megapixels: 12 };
  assert.equal(rasterKind("canvas", rasterTarget(a4, 1230, 2, balanced)), "canvas");
  const zoomed = rasterTarget(a4, 4800, 2, balanced);
  assert.ok(zoomed.height > CANVAS_MAX_SIDE);
  assert.equal(rasterKind("canvas", zoomed), "url");
  assert.equal(rasterKind("canvas", { width: 4096, height: 4096 }), "url", "16.8 MP: past the pixel limit");
  assert.equal(rasterKind("canvas", { width: 4096, height: 3800 }), "canvas");
  assert.equal(rasterKind("url", { width: 100, height: 100 }), "url", "a page with much ink stays a picture");
});
test("PDF text words land in the page's PDF rect, including rotated pages", () => {
  const viewport = { width: 720, height: 540, scale: 1, transform: [1, 0, 0, -1, 0, 540] };
  const place = { x: 0, y: 0, width: 1320, height: 990 };
  const [tema, uno] = textWords([{ str: "Tema 1", transform: [20, 0, 0, 20, 100, 440], width: 60 }], viewport, place);
  assert.equal(tema.text, "Tema");
  const k = 1320 / 720;
  assert.ok(Math.abs(tema.box[0] - 100 * k) < 1e-9);
  assert.ok(Math.abs(tema.box[1] - 80 * k) < 1e-9, "top = baseline - font size, y flipped");
  assert.ok(Math.abs(tema.box[2] - 40 * k) < 1e-9, "4 of 6 characters");
  assert.ok(Math.abs(tema.box[3] - 20 * k) < 1e-9);
  assert.ok(uno.box[0] > tema.box[0] + tema.box[2]);
  const rotated = { width: 540, height: 720, scale: 1, transform: [0, 1, 1, 0, 0, 0] };
  const [word] = textWords([{ str: "SRAM", transform: [10, 0, 0, 10, 50, 60], width: 40 }], rotated, { x: 0, y: 0, width: 540, height: 720 });
  assert.ok(word.box[3] > word.box[2]);
  assert.deepEqual(textWords([{ str: "  ", transform: [1, 0, 0, 1, 0, 0], width: 1 }], viewport, place), []);
});

test("PDF words are placed by the font's widths, not by character count", () => {
  const viewport = { width: 100, height: 100, scale: 1, transform: [1, 0, 0, -1, 0, 100] };
  const place = { x: 0, y: 0, width: 100, height: 100 };
  const widths = { i: 1, M: 3, " ": 3 };
  let fonts = [];
  const measure = (text, font) => { fonts.push(font); return [...text].reduce((sum, c) => sum + widths[c], 0); };
  const item = { str: "iii MMM", transform: [10, 0, 0, 10, 0, 50], width: 75, fontName: "g_d0_f1" };
  const [narrow, wide] = textWords([item], viewport, place, measure, { g_d0_f1: { fontFamily: "serif" } });
  assert.ok(Math.abs(narrow.box[2] - 15) < 1e-9, "iii is 3 of 15 units of 75");
  assert.ok(Math.abs(wide.box[0] - 30) < 1e-9);
  assert.ok(Math.abs(wide.box[2] - 45) < 1e-9);
  assert.equal(fonts[0], '"g_d0_f1", serif', "the loaded PDF font first, then pdf.js's family");
  const [byCount] = textWords([item], viewport, place, () => { throw Error("no font"); });
  assert.ok(Math.abs(byCount.box[2] - 75 * 3 / 7) < 1e-9);
});

const OPS = { save: 10, restore: 11, transform: 12, beginText: 31, setCharSpacing: 33, setWordSpacing: 34, setHScale: 35, setFont: 37, moveText: 40, setTextMatrix: 42, showText: 44 };
const glyph = (unicode, width) => ({ unicode, width, isSpace: unicode === " " });
test("glyph places follow the PDF's text state: cm, Tm, Td, Tc, TJ numbers, Tz", () => {
  const ops = { fnArray: [], argsArray: [] };
  const op = (fn, ...args) => { ops.fnArray.push(OPS[fn]); ops.argsArray.push(args); };
  op("save"); op("transform", 2, 0, 0, 2, 10, 20);
  op("beginText"); op("setFont", "f1", 10); op("setTextMatrix", new Float32Array([1, 0, 0, 1, 5, 0]));
  op("setCharSpacing", 1);
  op("showText", [glyph("A", 500), -500, glyph("B", 500)]);
  op("moveText", 0, -12); op("setHScale", 50); op("showText", [glyph("C", 400)]);
  op("restore");
  const [a, b, c] = textGlyphs(ops, OPS);
  assert.deepEqual([a.text, a.x, a.y, a.ex, a.size], ["A", 20, 20, 30, 20]);
  assert.deepEqual([b.x, b.ex], [20 + 2 * (5 + 1 + 5), 20 + 2 * (5 + 1 + 5 + 5)]);
  assert.deepEqual([c.text, c.x, c.y, c.ex], ["C", 20, -4, 24]);
});

function spacedOut(text, { size = 8, letter = 0.14, spaceGlyphs = true, space = 0.25 } = {}) {
  const ops = { fnArray: [], argsArray: [] };
  const op = (fn, ...args) => { ops.fnArray.push(OPS[fn]); ops.argsArray.push(args); };
  op("beginText"); op("setFont", "f1", size); op("setTextMatrix", [1, 0, 0, 1, 50, 700]);
  let x = 0;
  for (const ch of text) {
    if (ch === " ") {
      if (spaceGlyphs) op("showText", [glyph(" ", space * 1000)]);
      else { op("moveText", (space + letter) * size, 0); x += (space + letter) * size; }
      if (!spaceGlyphs) continue;
    } else op("showText", [glyph(ch, 600)]);
    const step = ((ch === " " ? space : 0.6) + letter) * size;
    op("moveText", step, 0); x += step;
  }
  const item = { str: [...text.replace(/ /g, "")].join(" "), transform: [size, 0, 0, size, 50, 700], width: x - letter * size, fontName: "f1" };
  return { item, glyphs: textGlyphs(ops, OPS) };
}
test("a spaced-out title's letters join into words, its spaces stay", () => {
  const viewport = { width: 600, height: 800, scale: 1, transform: [1, 0, 0, -1, 0, 800] };
  const place = { x: 0, y: 0, width: 600, height: 800 };
  const { item, glyphs } = spacedOut("ARQUI DE COMPU II");
  assert.equal(item.str, "A R Q U I D E C O M P U I I", "pdf.js: no telling letters from words");
  assert.equal(letterSpaced(item.str), true);
  assert.deepEqual(textWords([item], viewport, place).map((w) => w.text).join("|"), "A|R|Q|U|I|D|E|C|O|M|P|U|I|I", "without glyphs, as before");
  const words = textWords([{ str: "AC", transform: [5, 0, 0, 5, 10, 700], width: 8 }, { str: " ", transform: [5, 0, 0, 5, 18, 700], width: 30 }, item], viewport, place, null, {}, glyphs);
  assert.deepEqual(words.map((w) => w.text), ["AC", "ARQUI", "DE", "COMPU", "II"]);
  assert.deepEqual(words.map((w) => w.space), [false, true, true, true, true]);
  const [, arqui, de] = words;
  assert.ok(Math.abs(arqui.box[0] - 50) < 1e-9);
  assert.ok(Math.abs(arqui.box[0] + arqui.box[2] - (50 + 4 * 0.74 * 8 + 0.6 * 8)) < 1e-9);
  assert.ok(Math.abs(de.box[0] - (50 + 5 * 0.74 * 8 + 0.39 * 8)) < 1e-9);
});

test("without space glyphs, a spaced-out title breaks at the wider gaps; plain spaced letters stay apart", () => {
  const viewport = { width: 600, height: 800, scale: 1, transform: [1, 0, 0, -1, 0, 800] };
  const place = { x: 0, y: 0, width: 600, height: 800 };
  const title = spacedOut("PRÁCTICA 3", { letter: 0.2, spaceGlyphs: false });
  assert.deepEqual(textWords([title.item], viewport, place, null, {}, title.glyphs).map((w) => w.text), ["PRÁCTICA", "3"]);
  const plain = spacedOut("xyz", { letter: 0.28, spaceGlyphs: false });
  assert.deepEqual(textWords([plain.item], viewport, place, null, {}, plain.glyphs).map((w) => w.text), ["x", "y", "z"]);
  const other = spacedOut("OTRO");
  assert.deepEqual(textWords([title.item], viewport, place, null, {}, other.glyphs).map((w) => w.text), ["P", "R", "Á", "C", "T", "I", "C", "A", "3"]);
  assert.equal(letterSpaced("Parcial I · Control de lavadora"), false);
});

test("page rasters: one render per page and size, the last few kept, URLs revoked when dropped", async () => {
  const own = !globalThis.document;
  globalThis.document ??= {};
  const saved = { create: globalThis.document.createElement, query: globalThis.document.querySelector, url: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const shown = new Set(), revoked = new Set();
  let urls = 0;
  globalThis.document.createElement = () => ({ width: 0, height: 0, getContext: (type) => (type === "2d" ? {} : null), toBlob: (done) => done(new Blob(["png"])) });
  globalThis.document.querySelector = (selector) => ([...shown].some((u) => selector.includes(u)) ? {} : null);
  URL.createObjectURL = () => `blob:test/${++urls}`;
  URL.revokeObjectURL = (url) => revoked.add(url);
  try {
    let renders = 0;
    const pdf = {
      getPage: async () => ({
        getViewport: ({ scale }) => ({ width: 100 * scale, height: 150 * scale }),
        render: () => { renders++; return { promise: Promise.resolve() }; },
        cleanup() {},
      }),
    };
    const backgrounds = new PdfBackgrounds(async () => new Uint8Array());
    backgrounds.document = async () => pdf;
    const page = (i) => ({ resource_id: "r", page_index: i });
    const [a, b] = await Promise.all([backgrounds.raster(page(0), [100, 150], 100, undefined, "url"), backgrounds.raster(page(0), [100, 150], 100, undefined, "url")]);
    assert.equal(a, b);
    assert.equal(renders, 1);
    assert.match(a, /^blob:/);
    shown.add(a);
    const others = [];
    for (let i = 1; i <= RASTERS_KEPT + 1; i++) others.push(await backgrounds.raster(page(i), [100, 150], 100, undefined, "url"));
    assert.equal(backgrounds.rasters.size, RASTERS_KEPT);
    assert.ok(!revoked.has(a), "a raster on a page is not revoked");
    assert.ok(revoked.has(others[0]), "the oldest raster no page shows is revoked");
    assert.equal(await backgrounds.raster(page(RASTERS_KEPT + 1), [100, 150], 100, undefined, "url"), others.at(-1), "a kept raster is reused");
    assert.equal(renders, RASTERS_KEPT + 2);
    shown.delete(a);
    backgrounds.release(a);
    assert.ok(revoked.has(a));
    backgrounds.release(others.at(-1));
    assert.ok(!revoked.has(others.at(-1)), "kept for scrolling back");
    backgrounds.clear();
    assert.ok(revoked.has(others.at(-1)));
    assert.equal(backgrounds.rasters.size, 0);
    const canvas = await backgrounds.raster(page(0), [100, 150], 100);
    assert.equal(typeof canvas, "object");
    assert.ok(canvas.width > 0);
    for (let i = 1; i <= RASTERS_KEPT; i++) await backgrounds.raster(page(i), [100, 150], 100);
    assert.equal(canvas.width, 0, "pushed out of the cache and on no page: freed");
    assert.match(await backgrounds.raster(page(9), [100, 150], 3000), /^blob:/);
    assert.equal(typeof await backgrounds.raster(page(9), [100, 150], 1300), "object");
  } finally {
    if (own) delete globalThis.document;
    else Object.assign(globalThis.document, { createElement: saved.create, querySelector: saved.query });
    URL.createObjectURL = saved.url;
    URL.revokeObjectURL = saved.revoke;
  }
});

test("the PDF raster cache evicts by decoded pixel cost", () => {
  const backgrounds = new PdfBackgrounds(async () => new Uint8Array());
  const released = [];
  backgrounds.release = (raster) => released.push(raster);
  const fit = { width: 1668, height: 2360 };
  for (let i = 0; i < 6; i++) backgrounds.keepRaster(String(i), `blob:fit-${i}`, fit);
  assert.equal(backgrounds.rasters.size, 6);
  assert.equal(backgrounds.peekRaster("0"), "blob:fit-0");
  assert.deepEqual(released, []);

  const large = { width: 4000, height: 4000 };
  backgrounds.keepRaster("large", "blob:large", large);
  assert.deepEqual(released, ["blob:fit-1", "blob:fit-2", "blob:fit-3", "blob:fit-4"]);
  assert.equal(backgrounds.peekRaster("0"), "blob:fit-0");
  assert.equal(backgrounds.peekRaster("large"), "blob:large");
});

test("the PDF raster cache favors pages near the active page over recent distant pages", () => {
  let active = 5;
  const backgrounds = new PdfBackgrounds(async () => new Uint8Array(), { maxKept: 3, activePage: () => active });
  const released = [];
  backgrounds.release = (raster) => released.push(raster);
  const keep = (page) => backgrounds.keepRaster(String(page), `blob:page-${page}`, { width: 100, height: 100 }, page);

  for (const page of [5, 4, 0, 6]) keep(page);
  assert.deepEqual(released, ["blob:page-0"]);
  active = 0;
  keep(1);
  assert.deepEqual(released, ["blob:page-0", "blob:page-6"]);
  assert.equal(backgrounds.peekRaster("4"), "blob:page-4");
  backgrounds.setMaxKept(1);
  assert.deepEqual(released, ["blob:page-0", "blob:page-6", "blob:page-5", "blob:page-4"]);
  assert.equal(backgrounds.peekRaster("1"), "blob:page-1");
});

test("a failed PDF resource open allows the next request to retry", async () => {
  let attempts = 0;
  const backgrounds = new PdfBackgrounds(async () => { throw Error(`read attempt ${++attempts}`); });
  await Promise.all([
    assert.rejects(backgrounds.document("pdf"), /read attempt 1/),
    assert.rejects(backgrounds.document("pdf"), /read attempt 1/),
  ]);
  await assert.rejects(backgrounds.document("pdf"), /read attempt 2/);
});

test("a cached canvas with a discarded backing size cannot satisfy a raster request", () => {
  const backgrounds = new PdfBackgrounds(async () => new Uint8Array());
  const paper = { resource_id: "pdf", page_index: 4 };
  const key = backgrounds.rasterKey(paper, [100, 150]);
  const canvas = { width: 200, height: 300, isConnected: true };
  backgrounds.keepRaster(key, canvas, canvas);
  assert.equal(backgrounds.peekRaster(key), canvas);
  canvas.width = canvas.height = 1;
  assert.equal(backgrounds.peekRaster(paper), null);
  assert.equal(backgrounds.peekRaster(key), null);
  assert.equal(backgrounds.rasters.size, 0);
});

test("an overdue PDF raster uses its fallback only once it is visible", async () => {
  const backgrounds = new PdfBackgrounds(async () => new Uint8Array());
  let visible = false, calls = 0, raster;
  backgrounds.visibleWaits.set("page", { deadline: 0, checks: [() => visible] });
  backgrounds._poolQueue.push({
    key: "page", fallback: async () => ++calls, resolve: (value) => { raster = value; }, reject: assert.fail,
  });
  backgrounds.recoverVisibleRasters();
  assert.equal(calls, 0);
  visible = true;
  backgrounds.recoverVisibleRasters();
  backgrounds.recoverVisibleRasters();
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(raster, 1);
  assert.equal(backgrounds.visibleWaits.size, 0);
});

test("a visible PDF raster overtakes queued preload and detail work", async () => {
  const backgrounds = new PdfBackgrounds(async () => new Uint8Array());
  const order = [];
  let release, active = false;
  const current = backgrounds.oneAtATime(() => new Promise(resolve => { release = resolve; }));
  const page = backgrounds.oneAtATime(() => order.push("active"), () => true, () => true, () => active);
  const neighbor = backgrounds.oneAtATime(() => order.push("neighbor"), () => true, () => true);
  const preload = backgrounds.oneAtATime(() => order.push("preload"));
  const obsolete = backgrounds.oneAtATime(assert.fail, () => false);
  const wasDropped = assert.rejects(obsolete, /No longer shown/);
  active = true;
  release();
  await Promise.all([current, page, neighbor, preload, wasDropped]);
  assert.deepEqual(order, ["active", "neighbor", "preload"]);
});

test("encoder failure falls back with the original PDF pixels", async () => {
  const { pngOf, terminateIdleEncoder } = await import("./pdf-background.js?encoder-failure");
  const { Worker, OffscreenCanvas, createImageBitmap } = globalThis;
  let hasPixels = true;
  globalThis.OffscreenCanvas = class {};
  globalThis.createImageBitmap = async () => ({ close() {} });
  globalThis.Worker = class {
    postMessage({ id }) { queueMicrotask(() => this.onmessage({ data: { id, error: "encoder stopped" } })); }
    terminate() {}
  };
  try {
    const canvas = {
      transferToImageBitmap() { hasPixels = false; return { close() {} }; },
      convertToBlob: async ({ type }) => new Blob([hasPixels ? "paper" : "blank"], { type }),
    };
    assert.equal(await (await pngOf(canvas)).text(), "paper");
  } finally {
    terminateIdleEncoder();
    Object.assign(globalThis, { Worker, OffscreenCanvas, createImageBitmap });
  }
});

test("pdf-background: OffscreenCanvas scratch transfer, bitmaprenderer wipe, cleanup every 8 renders, peekRaster & hibernate", async () => {
  const own = !globalThis.document;
  globalThis.document ??= {};
  const saved = { create: globalThis.document.createElement, OffscreenCanvas: globalThis.OffscreenCanvas };
  let offscreenCreated = 0, transferredNull = 0, transferredBitmap = 0;
  class FakeOffscreenCanvas {
    constructor(w, h) { this.width = w; this.height = h; offscreenCreated++; }
    getContext() { return {}; }
    transferToImageBitmap() { return { width: this.width, height: this.height, close() {} }; }
  }
  globalThis.OffscreenCanvas = FakeOffscreenCanvas;
  globalThis.document.createElement = () => {
    const bm = {
      transferFromImageBitmap(b) {
        if (b === null) transferredNull++;
        else transferredBitmap++;
      },
    };
    return { width: 0, height: 0, isConnected: false, getContext: (type) => (type === "bitmaprenderer" ? bm : {}) };
  };
  try {
    let cleanups = 0, destroyed = 0, docOpens = 0;
    const makeDoc = () => ({
      getPage: async () => ({
        getViewport: ({ scale }) => ({ width: 100 * scale, height: 150 * scale }),
        render: () => ({ promise: Promise.resolve() }),
        cleanup() {},
      }),
      cleanup() { cleanups++; },
      loadingTask: { destroy() { destroyed++; return Promise.resolve(); } },
    });
    const backgrounds = new PdfBackgrounds(async () => new Uint8Array(), { maxKept: 3 });
    backgrounds.document = async (id) => {
      if (!backgrounds.documents.has(id)) {
        docOpens++;
        backgrounds.documents.set(id, Promise.resolve(makeDoc()));
      }
      return backgrounds.documents.get(id);
    };
    const page = (i) => ({ resource_id: "doc1", page_index: i });
    for (let i = 0; i < 8; i++) await backgrounds.raster(page(i), [100, 150], 100);
    assert.equal(offscreenCreated, 1, "reuses a single pooled OffscreenCanvas");
    assert.equal(transferredBitmap, 8, "uses synchronous transferToImageBitmap -> transferFromImageBitmap");
    assert.ok(transferredNull >= 5, "evicted bitmaprenderer canvases release their ImageBitmap");
    await Promise.resolve();
    assert.equal(cleanups, 0, "doc.cleanup() is deferred during rapid renders so shared fonts stay warm");
    const last = backgrounds.peekRaster(page(7));
    assert.ok(last && last.width > 0, "peekRaster(background) returns cached canvas without re-rendering");
    backgrounds.hibernate();
    await Promise.resolve();
    assert.equal(backgrounds.rasters.size, 0);
    assert.equal(cleanups, 1, "hibernate() runs doc.cleanup() on open docs");
    assert.equal(destroyed, 0, "hibernate() keeps docs open unless destroyDocs is set");
    backgrounds.hibernate({ destroyDocs: true });
    await Promise.resolve();
    assert.equal(destroyed, 1, "hibernate({ destroyDocs: true }) destroys PDFDocumentProxy");
    assert.equal(backgrounds.documents.size, 0);
    await backgrounds.raster(page(0), [100, 150], 100);
    assert.equal(docOpens, 2, "destroyed docs reopen transparently on demand");
  } finally {
    if (own) delete globalThis.document;
    else globalThis.document.createElement = saved.create;
    if (saved.OffscreenCanvas === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = saved.OffscreenCanvas;
  }
});

test("pdf-background: multi-core worker pool lazy spawn, LIFO stale drop, zero-copy bitmap transfer, setMultiCore & hibernate", async () => {
  const ownDoc = !globalThis.document;
  globalThis.document ??= {};
  const saved = {
    create: globalThis.document.createElement,
    OffscreenCanvas: globalThis.OffscreenCanvas,
    Worker: globalThis.Worker,
  };
  let transferredBitmaps = 0;
  let workersCreated = 0;
  let workersTerminated = 0;
  const workerMessages = [];
  const pendingRenderResolvers = [];

  class FakeOffscreenCanvas {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext() { return {}; }
    transferToImageBitmap() { return { width: this.width, height: this.height, close() {} }; }
  }
  class FakeWorker {
    constructor(url, opts) {
      this.id = ++workersCreated;
      this.url = String(url);
      this.opts = opts;
      this.terminated = false;
      this.onmessage = null;
      this.onerror = null;
    }
    postMessage(msg) {
      workerMessages.push({ worker: this.id, type: msg.type, id: msg.id, pageIndex: msg.pageIndex });
      if (msg.type === "open") {
        queueMicrotask(() => {
          if (this.terminated) return;
          this.onmessage?.({ data: { reqId: msg.reqId, ok: true, numPages: msg.id === "small" ? 2 : 20 } });
        });
      } else if (msg.type === "render") {
        pendingRenderResolvers.push(() => {
          if (this.terminated) return;
          this.onmessage?.({
            data: {
              reqId: msg.reqId,
              bitmap: { width: 200, height: 300, close() {} },
              width: 200,
              height: 300,
              box: msg.box || null,
            },
          });
        });
      }
    }
    terminate() {
      if (!this.terminated) {
        this.terminated = true;
        workersTerminated++;
      }
    }
  }
  const flushRenders = async () => {
    for (let spin = 0; spin < 10; spin++) {
      while (pendingRenderResolvers.length) pendingRenderResolvers.shift()();
      await new Promise((r) => setTimeout(r, 0));
    }
  };

  globalThis.OffscreenCanvas = FakeOffscreenCanvas;
  globalThis.Worker = FakeWorker;
  globalThis.document.createElement = () => {
    const bm = {
      transferFromImageBitmap(b) {
        if (b !== null) transferredBitmaps++;
      },
    };
    return { width: 0, height: 0, isConnected: false, getContext: (type) => (type === "bitmaprenderer" ? bm : {}) };
  };

  try {
    const bg = new PdfBackgrounds(async () => new Uint8Array([1, 2, 3, 4]), { maxKept: 8 });
    bg._poolMaxWorkers = 3;

    // 1. Single render spawns only 1 worker (lazy spawning).
    const singleP = bg.raster({ resource_id: "big", page_index: 0 }, [100, 150], 100);
    await flushRenders();
    const c0 = await singleP;
    assert.equal(c0.width, 200);
    assert.equal(workersCreated, 1, "single page render spawns only 1 worker");
    assert.equal(transferredBitmaps, 1);

    // 2. Concurrent burst spawns up to poolMaxWorkers (3) and drops stale off-screen jobs before dispatch.
    let visibleFrom = 4;
    const burst = [];
    for (let i = 1; i <= 6; i++) {
      const idx = i;
      burst.push(
        bg.raster({ resource_id: "big", page_index: idx }, [100, 150], 100, undefined, "canvas", () => idx >= visibleFrom)
          .then(() => ({ idx, ok: true }))
          .catch((e) => ({ idx, err: e.message }))
      );
    }
    await flushRenders();
    const burstRes = await Promise.all(burst);
    assert.equal(workersCreated, 3, "concurrent burst scales up to 3 workers");
    assert.equal(burstRes.filter((r) => r.err === "No longer shown").length, 3, "off-screen pages dropped before dispatch");
    assert.equal(burstRes.filter((r) => r.ok).length, 3, "all 3 visible pages rendered");

    // 3. hibernate() sends cleanup to workers without terminating them; hibernate({ destroyDocs: true }) terminates all.
    bg.hibernate();
    assert.ok(workerMessages.some((m) => m.type === "cleanup"), "hibernate() sends cleanup to workers");
    assert.equal(workersTerminated, 0, "hibernate() keeps workers alive unless destroyDocs is set");
    bg.hibernate({ destroyDocs: true });
    assert.equal(workersTerminated, 3, "hibernate({ destroyDocs: true }) terminates all pool workers");
    assert.equal(bg._pool.length, 0);

    // 4. Small PDF (<4 pages) stays capped at 1 worker even under concurrent requests.
    const smallBefore = workersCreated;
    const smallFirst = bg.raster({ resource_id: "small", page_index: 0 }, [100, 150], 100);
    await flushRenders();
    await smallFirst;
    const smallPair = Promise.all([
      bg.raster({ resource_id: "small", page_index: 1 }, [100, 150], 100),
      bg.raster({ resource_id: "small", page_index: 2 }, [100, 150], 100),
    ]);
    await flushRenders();
    await smallPair;
    assert.equal(workersCreated - smallBefore, 1, "PDF with <4 pages caps worker pool to 1 worker");

    // 5. setMultiCore(false) terminates active workers immediately.
    const termBefore = workersTerminated;
    bg.setMultiCore(false);
    assert.equal(bg.multiCore, false);
    assert.equal(bg._pool.length, 0);
    assert.equal(workersTerminated - termBefore, 1, "setMultiCore(false) terminates active workers immediately");
    bg.close();
  } finally {
    if (ownDoc) delete globalThis.document;
    else globalThis.document.createElement = saved.create;
    if (saved.OffscreenCanvas === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = saved.OffscreenCanvas;
    if (saved.Worker === undefined) delete globalThis.Worker;
    else globalThis.Worker = saved.Worker;
  }
});

test("desktop transfers large workbook pages directly while retaining tablet and recovery fallbacks", () => {
  const workbook = { width: 3848, height: 5199 };
  assert.equal(rasterKind("canvas", workbook, true), "canvas");
  assert.equal(rasterKind("canvas", workbook, false), "url");
  assert.equal(rasterKind("url", workbook, true), "url");
  assert.equal(rasterKind("canvas", { width: 9000, height: 500 }, true), "url");
});

test("WebP compression is opt-in and falls back to PNG if unavailable", async () => {
  const { pngOf } = await import("./pdf-background.js?webp-preference");
  const encoded = [];
  const canvas = { async convertToBlob({ type }) {
    encoded.push(type);
    return new Blob(["page"], { type });
  } };
  assert.equal((await pngOf(canvas)).type, "image/png");
  assert.deepEqual(encoded, ["image/png"]);
  assert.equal((await pngOf(canvas, true)).type, "image/webp");
  const fallback = { async convertToBlob({ type }) {
    if (type === "image/webp") throw Error("unsupported");
    return new Blob(["page"], { type });
  } };
  assert.equal((await pngOf(fallback, true)).type, "image/png");
  const pages = new PdfBackgrounds(() => {});
  const key = webpPdf => pages.rasterKey({}, [100, 150], 100, { webpPdf }, "url");
  assert.notEqual(key(false), key(true));
});

test("PdfBackgrounds wires into BitmapBudget to protect pinned active pages and release bytes on clear", () => {
  assert.equal(typeof pdfBitmapBudget.stats, "function");
  const budget = createBitmapBudget({ maxBytes: 40 * 1024 * 1024 });
  let active = 2;
  const released = [];
  const evictedInk = [];
  const backgrounds = new PdfBackgrounds(async () => new Uint8Array(), { maxKept: 8, activePage: () => active, budget });
  backgrounds.release = (raster) => released.push(raster);

  // Register lower-priority ink cache (16 MB) and off-screen PDF page 10 (16 MB)
  budget.register("ink:page-2", { bytes: 16 * 1024 * 1024, priority: 5, pinned: true, evict: (k) => evictedInk.push(k) });
  // 2048x2048x4 = 16 MB
  backgrounds.keepRaster("p10", "blob:p10", { width: 2048, height: 2048 }, 10);
  // Active page 2 (16 MB) -> total would be 48 MB > 40 MB; Phase 1 must evict unpinned p10 first, NOT ink:page-2
  backgrounds.keepRaster("p2", "blob:p2", { width: 2048, height: 2048 }, 2);
  assert.deepEqual(released, ["blob:p10"]);
  assert.deepEqual(evictedInk, []);
  assert.equal(backgrounds.peekRaster("p2"), "blob:p2");

  // Neighbor page 3 (16 MB) -> total would be 48 MB > 40 MB; Phase 2 must evict lower-priority ink:page-2, NOT pinned p2
  backgrounds.keepRaster("p3", "blob:p3", { width: 2048, height: 2048 }, 3);
  assert.deepEqual(evictedInk, ["ink:page-2"]);
  assert.equal(backgrounds.peekRaster("p2"), "blob:p2");
  assert.equal(backgrounds.peekRaster("p3"), "blob:p3");
  assert.equal(budget.stats().usedBytes, 32 * 1024 * 1024);

  backgrounds.clear();
  assert.equal(budget.stats().usedBytes, 0);
});
