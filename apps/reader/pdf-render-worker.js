import { normalizeQuality, rasterKind } from "./quality.js";

// Run PDF.js directly inside this dedicated OS worker thread via LoopbackPort (no nested workers).
const compat = self.location.search === "?compat";
const build = new URL(compat ? "./vendor/pdfjs/legacy/build/" : "./vendor/pdfjs/build/", import.meta.url);
const workerSrc = new URL("pdf.worker.mjs", build).href;
const ready = (compat ? import("./pdf-compat-polyfills.js") : Promise.resolve())
  .then(() => Promise.all([import(workerSrc), import(new URL("pdf.mjs", build).href)]))
  .then(([worker, pdfjs]) => {
    globalThis.pdfjsWorker = worker;
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
    return pdfjs;
  });

const PDFJS_BASE = new URL("./vendor/pdfjs/", import.meta.url).href;
const DETAIL_MAX_SIDE = 4096;
const SCRATCH_IDLE_MS = 2000;

class OffscreenCanvasFactory {
  constructor({ enableHWA = false } = {}) {
    this._enableHWA = enableHWA;
  }
  create(width, height) {
    if (width <= 0 || height <= 0) throw new Error("Invalid canvas size");
    const canvas = new OffscreenCanvas(width, height);
    return {
      canvas,
      context: canvas.getContext("2d", { willReadFrequently: !this._enableHWA }),
    };
  }
  reset({ canvas }, width, height) {
    if (!canvas) throw new Error("Canvas is not specified");
    if (width <= 0 || height <= 0) throw new Error("Invalid canvas size");
    canvas.width = width;
    canvas.height = height;
  }
  destroy(obj) {
    if (!obj?.canvas) return;
    obj.canvas.width = obj.canvas.height = 0;
    obj.canvas = null;
    obj.context = null;
  }
}

class WorkerFilterFactory {
  addFilter() { return "none"; }
  addHCMFilter() { return "none"; }
  addAlphaFilter() { return "none"; }
  addLuminosityFilter() { return "none"; }
  addKnockoutFilter() { return "none"; }
  addHighlightHCMFilter() { return "none"; }
  addSelectionHCMFilter() { return "none"; }
  addSelectionFilter() { return "none"; }
  createSelectionStyle() { return null; }
  destroy() {}
}

const workerOwnerDocument = {
  fonts: self.fonts,
  baseURI: self.location?.href || "",
};

function pixelsPerCssPixel(pixelRatio, prefs) {
  const ratio = Math.max(1, Math.min(Number(pixelRatio) || 1, 3));
  return prefs ? Math.min(prefs.scale, Math.max(1, (ratio * prefs.scale) / 2)) : Math.max(2, ratio);
}

function rasterTarget(original, cssWidth, pixelRatio = 1, settings) {
  const prefs = settings ? normalizeQuality(settings) : null;
  const quality = pixelsPerCssPixel(pixelRatio, prefs);
  const maxPixels = 8192;
  const requestedWidth = Math.max(1, Math.ceil(cssWidth * quality));
  const scale = Math.min(
    requestedWidth / original.width,
    maxPixels / Math.max(original.width, original.height),
    Math.sqrt(((prefs?.megapixels ?? 12) * 1_000_000) / (original.width * original.height)),
  );
  const width = Math.min(requestedWidth, Math.ceil(original.width * scale));
  return {
    scale,
    width,
    height: Math.ceil(original.height * scale),
    capped: width < requestedWidth * 0.95,
  };
}

function regionTarget(original, cssWidth, box, pixelRatio = 1, settings) {
  const prefs = settings ? normalizeQuality(settings) : null;
  const [x0, y0, x1, y1] = box.map((n) => Math.max(0, Math.min(1, n)));
  const spanW = Math.max(1e-6, x1 - x0) * original.width;
  const spanH = Math.max(1e-6, y1 - y0) * original.height;
  const budget = (prefs?.megapixels ?? 12) * 1_000_000;
  const scale = Math.min(
    Math.ceil(cssWidth * pixelsPerCssPixel(pixelRatio, prefs)) / original.width,
    DETAIL_MAX_SIDE / Math.max(spanW, spanH),
    Math.sqrt(budget / (spanW * spanH)),
  );
  const pageW = original.width * scale;
  const pageH = original.height * scale;
  const left = Math.floor(x0 * pageW);
  const top = Math.floor(y0 * pageH);
  const right = Math.min(Math.ceil(pageW), Math.ceil(x1 * pageW));
  const bottom = Math.min(Math.ceil(pageH), Math.ceil(y1 * pageH));
  return {
    scale,
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    box: [left / pageW, top / pageH, right / pageW, bottom / pageH],
  };
}

const docs = new Map();
let scratch = null;
let scratchShrinkTimer = 0;
let renderChain = Promise.resolve();

function acquireScratch(width, height) {
  if (scratchShrinkTimer) {
    clearTimeout(scratchShrinkTimer);
    scratchShrinkTimer = 0;
  }
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  if (!scratch) {
    scratch = new OffscreenCanvas(w, h);
  } else {
    scratch.width = w;
    scratch.height = h;
  }
  return scratch;
}

function scheduleScratchShrink() {
  if (scratchShrinkTimer) clearTimeout(scratchShrinkTimer);
  scratchShrinkTimer = setTimeout(() => {
    scratchShrinkTimer = 0;
    if (scratch) {
      scratch.width = 1;
      scratch.height = 1;
    }
  }, SCRATCH_IDLE_MS);
}

function shrinkScratchNow() {
  if (scratchShrinkTimer) {
    clearTimeout(scratchShrinkTimer);
    scratchShrinkTimer = 0;
  }
  if (scratch) {
    scratch.width = 1;
    scratch.height = 1;
  }
}

async function openDocument(id, data) {
  if (docs.has(id)) return docs.get(id);
  const raw = data instanceof Uint8Array ? data : new Uint8Array(data);
  const bytes = typeof SharedArrayBuffer === "function" && raw.buffer instanceof SharedArrayBuffer ? raw.slice() : raw;
  const pdfjs = await ready;
  const task = pdfjs.getDocument({
    data: bytes,
    cMapUrl: PDFJS_BASE + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: PDFJS_BASE + "standard_fonts/",
    wasmUrl: PDFJS_BASE + "wasm/",
    isEvalSupported: false,
    useSystemFonts: true,
    useWorkerFetch: true,
    CanvasFactory: OffscreenCanvasFactory,
    FilterFactory: WorkerFilterFactory,
    ownerDocument: workerOwnerDocument,
  });
  const promise = task.promise.catch(async (err) => {
    docs.delete(id);
    await task.destroy().catch(() => {});
    throw err;
  });
  docs.set(id, promise);
  return promise;
}

async function encodeBlob(canvas, useWebp) {
  if (useWebp) try {
    const webp = await canvas.convertToBlob({ type: "image/webp", quality: 0.92 });
    if (webp && webp.type === "image/webp") return webp;
  } catch {}
  return await canvas.convertToBlob({ type: "image/png" });
}

async function handleRender(msg) {
  const { reqId, id, pageIndex, displayWidth, pixelRatio = 1, settings, kind, box } = msg;
  const docPromise = docs.get(id);
  if (!docPromise) throw new Error(`Document ${id} is not open in worker`);
  const doc = await docPromise;
  const page = await doc.getPage(pageIndex + 1);
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    let target, viewport;
    if (box) {
      target = regionTarget(baseViewport, displayWidth, box, pixelRatio, settings);
      viewport = page.getViewport({ scale: target.scale, offsetX: -target.left, offsetY: -target.top });
    } else {
      target = rasterTarget(baseViewport, displayWidth, pixelRatio, settings);
      viewport = page.getViewport({ scale: target.scale });
    }
    const canvas = acquireScratch(target.width, target.height);
    const ctx = canvas.getContext("2d", { alpha: false });
    await page.render({
      canvasContext: ctx,
      viewport,
      intent: "display",
      annotationMode: 0,
    }).promise;

    if ((box ? kind : rasterKind(kind, target)) === "url") {
      const blob = await encodeBlob(canvas, settings?.webpPdf);
      scheduleScratchShrink();
      self.postMessage({
        reqId,
        blob,
        width: target.width,
        height: target.height,
        box: target.box || null,
      });
    } else {
      const bitmap = canvas.transferToImageBitmap();
      scheduleScratchShrink();
      self.postMessage(
        {
          reqId,
          bitmap,
          width: target.width,
          height: target.height,
          box: target.box || null,
        },
        [bitmap],
      );
    }
  } finally {
    page.cleanup?.();
  }
}

self.onmessage = (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;
  const { type, reqId, id } = msg;

  if (type === "open") {
    openDocument(id, msg.data)
      .then((doc) => {
        if (reqId !== undefined) self.postMessage({ reqId, ok: true, numPages: doc.numPages });
      })
      .catch((err) => {
        if (reqId !== undefined) self.postMessage({ reqId, error: String(err?.message || err) });
      });
    return;
  }

  if (type === "render") {
    renderChain = renderChain
      .then(() => handleRender(msg))
      .catch((err) => {
        self.postMessage({ reqId, error: String(err?.message || err) });
      });
    return;
  }

  if (type === "cleanup") {
    renderChain = renderChain
      .then(async () => {
        shrinkScratchNow();
        if (id) {
          const doc = await docs.get(id)?.catch(() => null);
          await doc?.cleanup?.();
        } else {
          for (const p of docs.values()) {
            const doc = await p.catch(() => null);
            await doc?.cleanup?.();
          }
        }
        if (reqId !== undefined) self.postMessage({ reqId, ok: true });
      })
      .catch(() => {
        if (reqId !== undefined) self.postMessage({ reqId, ok: false });
      });
    return;
  }

  if (type === "close") {
    renderChain = renderChain
      .then(async () => {
        shrinkScratchNow();
        const targets = id ? [[id, docs.get(id)]] : [...docs.entries()];
        for (const [docId, p] of targets) {
          if (!p) continue;
          docs.delete(docId);
          const doc = await p.catch(() => null);
          await (doc?.loadingTask?.destroy?.() ?? doc?.destroy?.())?.catch?.(() => {});
        }
        if (reqId !== undefined) self.postMessage({ reqId, ok: true });
      })
      .catch(() => {
        if (reqId !== undefined) self.postMessage({ reqId, ok: false });
      });
  }
};
