import { usePdfCompatibility, CANVAS_MAX_PIXELS, rasterKind, MAX_PDF_RASTERS, normalizeQuality, normalizeRasterCachePages } from "./quality.js";
import { lagLog } from "./lag-log.js";
import { createBitmapBudget } from "./bitmap-budget.js";
let pdfjs;
export async function openPdf(data) {
  const compat = usePdfCompatibility();
  const build = new URL(compat ? "./vendor/pdfjs/legacy/build/" : "./vendor/pdfjs/build/", import.meta.url);
  if (compat) await import("./pdf-compat-polyfills.js");
  pdfjs = await import(new URL("pdf.mjs", build).href);
  pdfjs.GlobalWorkerOptions.workerSrc = compat
    ? new URL("./pdf-compat-worker.js", import.meta.url).href
    : new URL("pdf.worker.mjs", build).href;
  const base = new URL("./vendor/pdfjs/", import.meta.url).href;
  const task = pdfjs.getDocument({
    data,
    cMapUrl: base + "cmaps/",
    cMapPacked: true,
    standardFontDataUrl: base + "standard_fonts/",
    wasmUrl: base + "wasm/",
    isEvalSupported: false,
    useSystemFonts: true,
  });
  try {
    return await task.promise;
  } catch (error) {
    await task.destroy().catch(() => {   });
    throw error;
  }
}

function pixelsPerCssPixel(pixelRatio, prefs) {
  const ratio = Math.max(1, Math.min(Number(pixelRatio) || 1, 3));
  return prefs ? Math.min(prefs.scale, Math.max(1, (ratio * prefs.scale) / 2)) : Math.max(2, ratio);
}
export function rasterTarget(original, cssWidth, pixelRatio = globalThis.devicePixelRatio || 1, settings) {
  const prefs = settings ? normalizeQuality(settings) : null;
  const quality = pixelsPerCssPixel(pixelRatio, prefs);
  const maxPixels = 8192;
  const requestedWidth = Math.max(1, Math.ceil(cssWidth * quality));
  const scale = Math.min(
    requestedWidth / original.width,
    maxPixels / Math.max(original.width, original.height),
    Math.sqrt((prefs?.megapixels ?? 12) * 1_000_000 / (original.width * original.height)),
  );
  const width = Math.min(requestedWidth, Math.ceil(original.width * scale));
  return {
    scale,
    width,
    height: Math.ceil(original.height * scale),
    capped: width < requestedWidth * 0.95,
  };
}

export const DETAIL_MAX_SIDE = 4096;
export function regionTarget(original, cssWidth, box, pixelRatio = globalThis.devicePixelRatio || 1, settings) {
  const prefs = settings ? normalizeQuality(settings) : null;
  const [x0, y0, x1, y1] = box.map((n) => Math.max(0, Math.min(1, n)));
  const spanW = Math.max(1e-6, x1 - x0) * original.width, spanH = Math.max(1e-6, y1 - y0) * original.height;
  const budget = (prefs?.megapixels ?? 12) * 1_000_000;
  const scale = Math.min(
    Math.ceil(cssWidth * pixelsPerCssPixel(pixelRatio, prefs)) / original.width,
    DETAIL_MAX_SIDE / Math.max(spanW, spanH),
    Math.sqrt(budget / (spanW * spanH)),
  );
  const pageW = original.width * scale, pageH = original.height * scale;
  const left = Math.floor(x0 * pageW), top = Math.floor(y0 * pageH);
  const right = Math.min(Math.ceil(pageW), Math.ceil(x1 * pageW)), bottom = Math.min(Math.ceil(pageH), Math.ceil(y1 * pageH));
  return {
    scale, left, top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    box: [left / pageW, top / pageH, right / pageW, bottom / pageH],
  };
}

function fontFor(fontName, styles) {
  const family = styles?.[fontName]?.fontFamily || "sans-serif";
  return /^[\w-]+$/.test(fontName || "") ? `"${fontName}", ${family}` : family;
}
const measured = (measure, text, font) => {
  if (!measure || !text) return 0;
  try { const w = measure(text, font); return Number.isFinite(w) && w > 0 ? w : 0; } catch { return 0; }
};
let measureContext;
export function textMeasure() {
  if (measureContext === undefined) {
    try {
      measureContext = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(1, 1).getContext("2d")
        : typeof document === "object" ? document.createElement("canvas").getContext("2d") : null;
    } catch { measureContext = null; }
  }
  if (!measureContext) return null;
  return (text, font) => {
    const css = `100px ${font}`;
    if (measureContext.font !== css) measureContext.font = css;
    return measureContext.measureText(text).width;
  };
}
const multiply = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
export function textWords(items, viewport, place, measure = textMeasure(), styles = {}, glyphs = null) {
  const out = [];
  const sx = place.width / viewport.width, sy = place.height / viewport.height;
  let spaceBefore = false;
  for (const item of items) {
    if (typeof item.str === 'string' && !item.str.trim()) { if (item.str || item.hasEOL) spaceBefore = true; continue; }
    if (!item.str || !item.transform) continue;
    const t = multiply(viewport.transform, item.transform);
    const length = Math.hypot(t[0], t[1]) || 1, width = (item.width || 0) * viewport.scale;
    const dir = [t[0] / length, t[1] / length], up = [t[2], t[3]];
    const font = fontFor(item.fontName, styles);
    const whole = measured(measure, item.str, font);
    const at = (i) => whole ? width * measured(measure, item.str.slice(0, i), font) / whole : width * i / item.str.length;
    let matches = [...item.str.matchAll(/\S+/g)].map((m) => ({ text: m[0], index: m.index, end: m.index + m[0].length, gap: m.index > 0 }));
    const words = glyphs && letterSpaced(item.str) ? spacedWords(item, matches, glyphs, viewport.scale) : null;
    if (words) matches = words;
    for (const match of matches) {
      const a = match.from ?? at(match.index), b = match.to ?? at(match.end);
      const corners = [a, b].flatMap(d => {
        const base = [t[4] + dir[0] * d, t[5] + dir[1] * d];
        return [base, [base[0] + up[0], base[1] + up[1]]];
      });
      const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      out.push({ text: match.text, box: [place.x + x0 * sx, place.y + y0 * sy, (Math.max(...xs) - x0) * sx, (Math.max(...ys) - y0) * sy], space: match.gap || spaceBefore });
      spaceBefore = false;
    }
    spaceBefore = /\s$/.test(item.str) || !!item.hasEOL;
  }
  return out;
}

export function letterSpaced(str) {
  const pieces = str.split(/\s+/).filter(Boolean);
  return pieces.length >= 3 && pieces.filter((p) => [...p].length === 1).length >= pieces.length * 0.6;
}

export function textGlyphs(opList, OPS, fontOf = () => null) {
  const out = [];
  const { fnArray = [], argsArray = [] } = opList || {};
  const identity = [1, 0, 0, 1, 0, 0];
  let ctm = identity;
  let s = { cs: 0, ws: 0, hs: 1, lead: 0, rise: 0, size: 0, dir: 1, fm: [0.001, 0, 0, 0.001, 0, 0], vertical: false, tm: identity, x: 0, y: 0, lx: 0, ly: 0 };
  const stack = [];
  const move = (x, y) => { s.lx += x; s.ly += y; s.x = s.lx; s.y = s.ly; };
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const show = (glyphs) => {
    if (!s.size || s.vertical || !Array.isArray(glyphs)) return;
    const m = multiply(ctm, s.tm), hs = s.hs * s.dir, scale = s.size * s.fm[0];
    const size = Math.abs(s.size) * Math.hypot(m[2], m[3]);
    let x = 0;
    for (const g of glyphs) {
      if (typeof g === 'number') { x -= g * s.size / 1000; continue; }
      if (!g) continue;
      const width = (g.width || 0) * scale, px = s.x + x * hs, py = s.y + s.rise;
      const [x0, y0] = apply(m, px, py), [x1, y1] = apply(m, px + width * hs, py);
      const text = typeof g.unicode === 'string' ? g.unicode : '';
      out.push({ text, space: !!g.isSpace || (text !== '' && !text.trim()), x: x0, y: y0, ex: x1, ey: y1, size });
      x += width + ((g.isSpace ? s.ws : 0) + s.cs) * s.dir;
    }
    s.x += x * hs;
  };
  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i], a = argsArray[i] || [];
    switch (fn) {
      case OPS.save: stack.push([ctm, { ...s }]); break;
      case OPS.restore: if (stack.length) [ctm, s] = stack.pop(); break;
      case OPS.transform: ctm = multiply(ctm, a[0]?.length === 6 ? [...a[0]] : a); break;
      case OPS.paintFormXObjectBegin: stack.push([ctm, { ...s }]); if (a[0]?.length === 6) ctm = multiply(ctm, [...a[0]]); break;
      case OPS.paintFormXObjectEnd: if (stack.length) [ctm, s] = stack.pop(); break;
      case OPS.beginText: s.tm = identity; s.x = s.y = s.lx = s.ly = 0; break;
      case OPS.setCharSpacing: s.cs = a[0] || 0; break;
      case OPS.setWordSpacing: s.ws = a[0] || 0; break;
      case OPS.setHScale: s.hs = (a[0] ?? 100) / 100; break;
      case OPS.setLeading: s.lead = -(a[0] || 0); break;
      case OPS.setTextRise: s.rise = a[0] || 0; break;
      case OPS.setFont: {
        const font = (() => { try { return fontOf(a[0]); } catch { return null; } })();
        s.size = Math.abs(a[1] || 0); s.dir = a[1] < 0 ? -1 : 1;
        s.fm = font?.fontMatrix || [0.001, 0, 0, 0.001, 0, 0];
        s.vertical = !!font?.vertical;
        break;
      }
      case OPS.moveText: move(a[0] || 0, a[1] || 0); break;
      case OPS.setLeadingMoveText: s.lead = a[1] || 0; move(a[0] || 0, a[1] || 0); break;
      case OPS.setTextMatrix: {
        const m = a[0]?.length === 6 ? a[0] : a;
        if (m.length === 6) { s.tm = [...m]; s.x = s.y = s.lx = s.ly = 0; }
        break;
      }
      case OPS.nextLine: move(0, s.lead); break;
      case OPS.showText: case OPS.showSpacedText: show(a[0]); break;
      case OPS.nextLineShowText: move(0, s.lead); show(a[0]); break;
      case OPS.nextLineSetSpacingShowText: s.ws = a[0] || 0; s.cs = a[1] || 0; move(0, s.lead); show(a[2]); break;
    }
  }
  return out;
}

function spacedWords(item, pieces, glyphs, scale) {
  const [a, b, c, d, ox, oy] = item.transform;
  const len = Math.hypot(a, b) || 1, ux = a / len, uy = b / len;
  const size = Math.hypot(c, d) || len;
  const along = (x, y) => (x - ox) * ux + (y - oy) * uy;
  const across = (x, y) => (y - oy) * ux - (x - ox) * uy;
  const chars = (text) => [...text.normalize('NFKC')];
  const want = pieces.map((p) => chars(p.text));
  const total = want.reduce((n, w) => n + w.length, 0);
  const first = want[0][0];
  const start = glyphs.findIndex((g) => !g.space && g.text && Math.abs(along(g.x, g.y)) < size * 0.3 && Math.abs(across(g.x, g.y)) < size * 0.3 && chars(g.text)[0] === first);
  if (start < 0) return null;
  const run = [];
  let count = 0, space = false;
  for (let i = start; i < glyphs.length && count < total; i++) {
    const g = glyphs[i];
    if (Math.abs(across(g.x, g.y)) > size * 0.5) return null;
    if (g.space) { space = true; continue; }
    if (!g.text) return null;
    const own = chars(g.text);
    run.push({ g, at: count, chars: own, space });
    count += own.length; space = false;
  }
  if (run.flatMap((r) => r.chars).join('') !== want.flat().join('')) return null;
  const ends = [];
  let at = 0, k = 0;
  for (const w of want) {
    const from = run.findIndex((r) => r.at === at);
    at += w.length;
    while (k < run.length && run[k].at + run[k].chars.length < at) k++;
    if (from < 0 || k >= run.length || run[k].at + run[k].chars.length !== at) return null;
    ends.push([run[from], run[k]]);
  }
  const gaps = ends.slice(1).map(([next], i) => {
    const last = ends[i][1].g;
    return { gap: along(next.g.x, next.g.y) - along(last.ex, last.ey), space: next.space, letters: /[\p{L}\p{N}]$/u.test(pieces[i].text) && /^[\p{L}\p{N}]/u.test(pieces[i + 1].text) };
  });
  const sorted = gaps.map((g) => g.gap).sort((x, y) => x - y);
  const letter = sorted[Math.floor(sorted.length / 4)] ?? 0;
  const drawsSpaces = gaps.some((g) => g.space);
  const breaks = gaps.map((g) => g.space || !g.letters || (drawsSpaces
    ? g.gap > Math.max(size * 0.3, letter + size * 0.15)
    : letter > size * 0.25 || g.gap > letter + size * 0.12));
  const words = [];
  pieces.forEach((piece, i) => {
    const [g0, g1] = ends[i];
    const from = along(g0.g.x, g0.g.y) * scale, to = along(g1.g.ex, g1.g.ey) * scale;
    const word = words.at(-1);
    if (i > 0 && !breaks[i - 1]) { word.text += piece.text; word.end = piece.end; word.to = to; }
    else words.push({ text: piece.text, index: piece.index, end: piece.end, gap: piece.gap, from, to });
  });
  return words;
}

export function backgroundPlacement(background, size) {
  const [x, y, width, height] = background?.rect ?? [0, 0, size[0], size[1]];
  return { x, y, width, height, share: width / size[0] };
}

export const RASTERS_KEPT = MAX_PDF_RASTERS;
const RASTER_CACHE_BYTES = 96 * 1024 * 1024;
export const pdfBitmapBudget = createBitmapBudget({ maxBytes: RASTER_CACHE_BYTES });
let nextBudgetScope = 0;
const PDF_VISIBLE_WAIT_MS = 900;

export { CANVAS_MAX_SIDE, CANVAS_MAX_PIXELS, rasterKind } from "./quality.js";

export function copyCanvas(source) {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext("2d").drawImage(source, 0, 0);
  return canvas;
}
const SCRATCH_IDLE_MS = 2000;
const ENCODER_IDLE_MS = 10_000;
let scratchCanvas = null, scratchShrinkTimer = 0, scratchInUse = false;
function acquireScratchCanvas(width, height) {
  const create = () => typeof OffscreenCanvas === "function"
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement("canvas"), { width, height });
  if (scratchInUse) return create();
  if (scratchShrinkTimer) { clearTimeout(scratchShrinkTimer); scratchShrinkTimer = 0; }
  if (!scratchCanvas) scratchCanvas = create();
  else {
    scratchCanvas.width = width;
    scratchCanvas.height = height;
  }
  scratchInUse = true;
  return scratchCanvas;
}
function releaseScratchCanvas(canvas, kept) {
  if (canvas === scratchCanvas) scratchInUse = false;
  if (kept === canvas) {
    if (scratchCanvas === canvas) scratchCanvas = null;
    return;
  }
  if (scratchCanvas !== canvas) {
    canvas.width = canvas.height = 0;
    return;
  }
  if (scratchShrinkTimer) clearTimeout(scratchShrinkTimer);
  scratchShrinkTimer = setTimeout(() => {
    scratchShrinkTimer = 0;
    if (scratchCanvas) { scratchCanvas.width = 1; scratchCanvas.height = 1; }
  }, SCRATCH_IDLE_MS);
  scratchShrinkTimer.unref?.();
}
function shrinkScratchNow() {
  if (scratchShrinkTimer) { clearTimeout(scratchShrinkTimer); scratchShrinkTimer = 0; }
  if (scratchCanvas && !scratchInUse) { scratchCanvas.width = 1; scratchCanvas.height = 1; }
}
async function settled(canvas) {
  try {
    const still = document.createElement("canvas");
    const context = still.getContext("bitmaprenderer");
    if (!context) return typeof canvas.transferToImageBitmap === "function" ? copyCanvas(canvas) : canvas;
    still.width = canvas.width;
    still.height = canvas.height;
    if (typeof canvas.transferToImageBitmap === "function") {
      context.transferFromImageBitmap(canvas.transferToImageBitmap());
      return still;
    }
    if (typeof createImageBitmap !== "function") return canvas;
    context.transferFromImageBitmap(await createImageBitmap(canvas));
    return still;
  } catch {
    return typeof canvas.transferToImageBitmap === "function" ? copyCanvas(canvas) : canvas;
  }
}
function wipe(canvas) {
  const ctx = canvas.getContext?.("bitmaprenderer");
  if (ctx) {
    try { ctx.transferFromImageBitmap(null); } catch {}
  }
  canvas.width = canvas.height = 0;
}
function bitmapToCanvas(bitmap, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width || bitmap.width;
  canvas.height = height || bitmap.height;
  const ctx = canvas.getContext("bitmaprenderer");
  if (ctx) {
    ctx.transferFromImageBitmap(bitmap);
    return canvas;
  }
  const ctx2d = canvas.getContext("2d");
  if (ctx2d) ctx2d.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return canvas;
}
function canUseWorkerPool() {
  return typeof Worker === "function"
    && typeof OffscreenCanvas === "function"
    && typeof globalThis.document === "object"
    && typeof globalThis.document?.createElement === "function";
}
function defaultPoolLimit() {
  return Math.min(3, Math.max(2, Math.floor((globalThis.navigator?.hardwareConcurrency || 4) / 2)));
}
let encoder = null, encodes = 0, encoderIdleTimer = 0;
const waiting = new Map();
function clearEncoderIdleTimer() {
  if (encoderIdleTimer) { clearTimeout(encoderIdleTimer); encoderIdleTimer = 0; }
}
function scheduleEncoderIdleTerminate() {
  clearEncoderIdleTimer();
  if (!encoder || waiting.size > 0) return;
  encoderIdleTimer = setTimeout(() => {
    encoderIdleTimer = 0;
    terminateIdleEncoder();
  }, ENCODER_IDLE_MS);
  encoderIdleTimer.unref?.();
}
export function terminateIdleEncoder() {
  clearEncoderIdleTimer();
  if (encoder && waiting.size === 0) {
    try { encoder.terminate(); } catch {}
    encoder = null;
  }
}
function encoderWorker() {
  if (encoder !== null) return encoder;
  try {
    if (typeof OffscreenCanvas !== "function" || typeof Worker !== "function" || typeof createImageBitmap !== "function") throw Error("unsupported");
    encoder = new Worker(new URL("./raster-encoder.js", import.meta.url));
    encoder.onmessage = ({ data: { id, blob, error } }) => {
      const job = waiting.get(id);
      waiting.delete(id);
      if (job) blob ? job.resolve(blob) : job.reject(Error(error));
      if (waiting.size === 0) scheduleEncoderIdleTerminate();
    };
    encoder.onerror = () => {
      clearEncoderIdleTimer();
      for (const job of waiting.values()) job.reject(Error("The page encoder stopped."));
      waiting.clear();
      encoder = false;
    };
  } catch {
    encoder = false;
  }
  return encoder;
}
async function onMainThread(canvas, useWebp) {
  if (typeof canvas.convertToBlob === "function") {
    if (useWebp) try {
      const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.92 });
      if (blob && blob.type === "image/webp") return blob;
    } catch {}
    return await canvas.convertToBlob({ type: "image/png" });
  }
  return await new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob
        ? resolve(blob)
        : canvas.toBlob((png) => (png ? resolve(png) : reject(Error("Could not draw the PDF page."))), "image/png")),
      useWebp ? "image/webp" : "image/png",
      0.92,
    ));
}
export async function pngOf(canvas, useWebp = false) {
  const worker = encoderWorker();
  if (!worker) return onMainThread(canvas, useWebp);
  clearEncoderIdleTimer();
  let bitmap, id;
  try {
    // Keep the source pixels available if encoding in the worker fails.
    bitmap = await createImageBitmap(canvas);
    id = ++encodes;
    return await new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, bitmap, useWebp }, [bitmap]);
    });
  } catch {
    waiting.delete(id);
    bitmap?.close?.();
    if (waiting.size === 0) scheduleEncoderIdleTerminate();
    return onMainThread(canvas, useWebp);
  }
}

function nextRasterJob(queue) {
  let nearest = -1;
  let priority = -1;
  for (let i = queue.length - 1; i >= 0; i--) {
    const job = queue[i];
    if (job.isWanted && !job.isWanted()) {
      queue.splice(i, 1);
      job.reject(Error("No longer shown"));
      if (nearest >= 0) nearest--;
    } else {
      if (job.isActive?.()) return i;
      const rank = job.isVisible?.() ? 1 : 0;
      if (rank > priority) {
        nearest = i;
        priority = rank;
      }
    }
  }
  return nearest;
}

async function renderPdfPage(page, canvas, viewport, isWanted) {
  const task = page.render({ canvasContext: canvas.getContext("2d", { alpha: false }), viewport, intent: "display", annotationMode: 0 });
  if (isWanted && typeof task.cancel === "function") {
    task.onContinue = (resume) => {
      if (isWanted()) resume();
      else task.cancel();
    };
  }
  try {
    await task.promise;
  } catch (error) {
    if (isWanted && !isWanted()) throw Error("No longer shown");
    throw error;
  }
  if (isWanted && !isWanted()) throw Error("No longer shown");
}

export class PdfBackgrounds {
  constructor(read, { maxKept = RASTERS_KEPT, multiCore = true, activePage = () => null, budget = pdfBitmapBudget } = {}) {
    this.read = read;
    this.documents = new Map();
    this.images = new Map();
    this.rasters = new Map();
    this.drawing = new Map();
    this.wants = new Map();
    this.visibleWaits = new Map();
    this.maxKept = normalizeRasterCachePages(maxKept);
    this.activePage = activePage;
    this.budget = budget || createBitmapBudget({ maxBytes: RASTER_CACHE_BYTES });
    this._budgetScope = `pdf:${++nextBudgetScope}:`;
    this.rendersSinceCleanup = 0;
    this.cleanupTimer = 0;
    this.queue = [];
    this.pumping = false;
    this.closed = false;
    this.multiCore = multiCore !== false;
    this._pool = [];
    this._poolQueue = [];
    this._poolReqId = 0;
    this._poolBroken = false;
    this._poolEverSucceeded = false;
    this._poolMaxWorkers = defaultPoolLimit();
    this._rawDocs = new Map();
    this._docPages = new Map();
  }
  setMultiCore(enabled = true) {
    this.multiCore = enabled !== false;
    if (!this.multiCore) this._terminatePool();
  }
  _usePool(kind) {
    return this.multiCore
      && !this.closed
      && !this._poolBroken
      && (kind === "canvas" || kind === "url")
      && canUseWorkerPool()
      && this.document === PdfBackgrounds.prototype.document;
  }
  _rawDoc(id) {
    if (!this._rawDocs.has(id)) {
      const p = (async () => {
        const raw = await this.read(id);
        if (this.closed) throw Error("Document closed");
        const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
        if (typeof SharedArrayBuffer === "function" && globalThis.crossOriginIsolated) {
          const sab = new SharedArrayBuffer(bytes.byteLength);
          const shared = new Uint8Array(sab);
          shared.set(bytes);
          return shared;
        }
        return bytes;
      })().catch((err) => {
        this._rawDocs.delete(id);
        throw err;
      });
      this._rawDocs.set(id, p);
    }
    return this._rawDocs.get(id);
  }
  _spawnPoolWorker() {
    const worker = new Worker(new URL(usePdfCompatibility() ? "./pdf-render-worker.js?compat" : "./pdf-render-worker.js", import.meta.url), { type: "module" });
    const slot = {
      worker,
      inFlight: 0,
      openedDocs: new Map(),
      pending: new Map(),
      dead: false,
    };
    worker.onmessage = ({ data }) => {
      if (!data || data.reqId === undefined) return;
      const job = slot.pending.get(data.reqId);
      if (!job) {
        data.bitmap?.close?.();
        return;
      }
      slot.pending.delete(data.reqId);
      if (data.error) job.reject(Error(data.error));
      else job.resolve(data);
    };
    worker.onerror = (err) => {
      this._failWorker(slot, err?.message || "PDF render worker failed");
    };
    this._pool.push(slot);
    return slot;
  }
  _failWorker(slot, message) {
    if (slot.dead) return;
    slot.dead = true;
    const idx = this._pool.indexOf(slot);
    if (idx >= 0) this._pool.splice(idx, 1);
    try { slot.worker.terminate(); } catch {}
    const reason = Error(message);
    reason._poolWorkerError = true;
    for (const job of slot.pending.values()) job.reject(reason);
    slot.pending.clear();
    slot.openedDocs.clear();
    if (!this._poolEverSucceeded && this._pool.length === 0) this._poolBroken = true;
    this._pumpPool();
  }
  _recoverVisibleRaster(key) {
    if (this.closed) return false;
    const slot = this._pool.find(worker => worker.item?.key === key);
    if (slot?.pending.size) {
      this._failWorker(slot, "Visible PDF page timed out");
      return true;
    }
    const queued = this._poolQueue.findIndex(item => item.key === key);
    if (queued >= 0) {
      const [item] = this._poolQueue.splice(queued, 1);
      item.fallback().then(item.resolve, item.reject);
      return true;
    }
    return false;
  }
  recoverVisibleRasters() {
    const now = performance.now();
    const waits = [...this.visibleWaits].sort((a, b) => Number(!!b[1].isActive?.()) - Number(!!a[1].isActive?.()));
    for (const [key, wait] of waits) {
      if (now < wait.deadline || !wait.checks.some(visible => visible())) continue;
      if (this._recoverVisibleRaster(key)) {
        clearTimeout(wait.retry);
        this.visibleWaits.delete(key);
      } else if (!wait.retry) {
        // The worker can still be waiting for the PDF bytes and have no message to time out.
        wait.retry = setTimeout(() => {
          wait.retry = 0;
          this.recoverVisibleRasters();
        }, 200);
        wait.retry.unref?.();
      }
    }
  }
  _workerCall(slot, msg, transfer = []) {
    if (slot.dead) {
      const err = Error("PDF render worker stopped");
      err._poolWorkerError = true;
      return Promise.reject(err);
    }
    const reqId = ++this._poolReqId;
    return new Promise((resolve, reject) => {
      slot.pending.set(reqId, { resolve, reject });
      try {
        slot.worker.postMessage({ ...msg, reqId }, transfer);
      } catch (err) {
        slot.pending.delete(reqId);
        reject(err);
      }
    });
  }
  _ensureWorkerDoc(slot, id) {
    if (!slot.openedDocs.has(id)) {
      const p = (async () => {
        const bytes = await this._rawDoc(id);
        if (this.closed || slot.dead) throw Error("Document closed");
        const isShared = typeof SharedArrayBuffer === "function" && bytes.buffer instanceof SharedArrayBuffer;
        const payload = isShared ? bytes : bytes.slice();
        const transfer = isShared ? [] : [payload.buffer];
        const res = await this._workerCall(slot, { type: "open", id, data: payload }, transfer);
        if (Number.isFinite(res?.numPages)) this._docPages.set(id, res.numPages);
        return res;
      })().catch((err) => {
        slot.openedDocs.delete(id);
        throw err;
      });
      slot.openedDocs.set(id, p);
    }
    return slot.openedDocs.get(id);
  }
  _targetPoolSize(id) {
    const pages = this._docPages.get(id);
    if (Number.isFinite(pages) && pages < 4) return 1;
    return this._poolMaxWorkers;
  }
  _enqueuePool(item) {
    return new Promise((resolve, reject) => {
      this._poolQueue.push({ ...item, resolve, reject });
      this._pumpPool();
    });
  }
  _pumpPool() {
    if (this._poolBroken || !this.multiCore || this.closed) {
      while (this._poolQueue.length) {
        const item = this._poolQueue.pop();
        if (item.isWanted && !item.isWanted()) {
          item.reject(Error("No longer shown"));
        } else if (!this.closed && item.fallback) {
          item.fallback().then(item.resolve, item.reject);
        } else {
          item.reject(Error("Document closed"));
        }
      }
      return;
    }
    while (this._poolQueue.length > 0) {
      const index = nextRasterJob(this._poolQueue);
      if (index < 0) break;
      const item = this._poolQueue[index];
      let slot = this._pool.find(candidate => !candidate.dead && candidate.inFlight === 0);
      if (!slot) {
        const limit = this._targetPoolSize(item.background.resource_id);
        if (this._pool.length >= limit) break;
        try {
          slot = this._spawnPoolWorker();
        } catch {
          this._poolBroken = true;
          this._pumpPool();
          return;
        }
      }
      this._poolQueue.splice(index, 1);
      this._runOnWorker(slot, item);
    }
  }
  async _runOnWorker(slot, item) {
    slot.inFlight++;
    slot.item = item;
    try {
      await this._ensureWorkerDoc(slot, item.background.resource_id);
      if (this.closed) throw Error("Document closed");
      if (item.isWanted && !item.isWanted()) throw Error("No longer shown");
      const res = await this._workerCall(slot, {
        type: "render",
        id: item.background.resource_id,
        pageIndex: item.background.page_index,
        displayWidth: item.displayWidth,
        pixelRatio: globalThis.devicePixelRatio || 1,
        settings: item.settings,
        kind: item.kind,
        box: item.box || null,
      });
      this._poolEverSucceeded = true;
      let shown;
      if (res.bitmap) {
        if (this.closed) {
          res.bitmap.close?.();
          throw Error("Document closed");
        }
        shown = bitmapToCanvas(res.bitmap, res.width, res.height);
      } else if (res.blob) {
        if (this.closed) throw Error("Document closed");
        shown = URL.createObjectURL(res.blob);
      } else {
        throw Error("Worker returned empty render result");
      }
      if (this.closed) {
        this.release(shown);
        throw Error("Document closed");
      }
      this.rendersSinceCleanup++;
      this.scheduleDocCleanup(item.background.resource_id);
      if (item.box) {
        item.resolve({ raster: shown, box: res.box });
      } else {
        this.keepRaster(item.key, shown, res, item.pageIndex);
        item.resolve(shown);
      }
    } catch (err) {
      if (err?.message !== "No longer shown" && !this.closed && item.fallback && (!item.isWanted || item.isWanted())) {
        item.fallback().then(item.resolve, item.reject);
      } else {
        item.reject(err);
      }
    } finally {
      slot.item = null;
      slot.inFlight = Math.max(0, slot.inFlight - 1);
      if (this._poolQueue.length > 0) this._pumpPool();
    }
  }
  _terminatePool() {
    const slots = this._pool.splice(0, this._pool.length);
    for (const slot of slots) {
      slot.dead = true;
      try { slot.worker.terminate(); } catch {}
      const reason = Error(this.closed ? "Document closed" : "PDF render worker stopped");
      if (!this.closed) reason._poolWorkerError = true;
      for (const job of slot.pending.values()) job.reject(reason);
      slot.pending.clear();
      slot.openedDocs.clear();
    }
    this._rawDocs.clear();
    this._docPages.clear();
    while (this._poolQueue.length) {
      const item = this._poolQueue.pop();
      if (!this.closed && item.fallback && (!item.isWanted || item.isWanted())) {
        item.fallback().then(item.resolve, item.reject);
      } else {
        item.reject(Error(this.closed ? "Document closed" : "No longer shown"));
      }
    }
  }
  scheduleDocCleanup(resourceId) {
    clearTimeout(this.cleanupTimer);
    this.cleanupTimer = setTimeout(() => {
      this.cleanupTimer = 0;
      if (this.closed || this.drawing.size > 0 || this._poolQueue.length > 0) return;
      this.documents.get(resourceId)?.then((doc) => doc.cleanup?.()).catch(() => {});
      // Scale down extra multi-core workers back to 1 when idle so worker RAM returns to OS immediately.
      while (this._pool.length > 1) {
        const extra = this._pool[this._pool.length - 1];
        if (!extra || extra.inFlight > 0) break;
        this._pool.pop();
        extra.dead = true;
        try { extra.worker.terminate(); } catch {}
        extra.openedDocs.clear();
      }
      if (this._pool[0] && !this._pool[0].dead && this._pool[0].inFlight === 0) {
        try { this._pool[0].worker.postMessage({ type: "cleanup", id: resourceId }); } catch {}
      }
    }, 2500);
    this.cleanupTimer?.unref?.();
  }
  // Keep one lossless, encoded page across canvas loss and tab hibernation.
  // Never retain an extra decoded image or canvas for this backup.
  async backUpPage(key, node, pageIndex) {
    if (this.closed || !key || pageIndex !== this.activePage() || this.backup?.key === key) return;
    if (this.encoding) {
      this.nextBackup = { key, node, pageIndex };
      return;
    }
    const width = node.naturalWidth || node.width, height = node.naturalHeight || node.height;
    if (!width || !height || (node.localName === "canvas" && width * height > CANVAS_MAX_PIXELS)) return;
    this.encoding = true;
    try {
      const blob = node.localName === "canvas"
        ? await new Promise(resolve => node.toBlob(resolve, "image/png"))
        : await fetch(node.src).then(response => response.blob());
      if (this.closed || pageIndex !== this.activePage() || !blob?.size || blob.size > 4 * 1024 * 1024) return;
      this.backup = { key, blob, width, height, pageIndex };
    } catch {
      // A discarded or inaccessible canvas still has the PDF renderer as fallback.
    } finally {
      this.encoding = false;
      const next = this.nextBackup;
      this.nextBackup = null;
      if (next?.node.isConnected) void this.backUpPage(next.key, next.node, next.pageIndex);
    }
  }
  _budgetKey(key) {
    return `${this._budgetScope}${key}`;
  }
  _budgetMeta(pageIndex) {
    const active = this.activePage();
    if (Number.isInteger(active) && Number.isInteger(pageIndex)) {
      const distance = Math.abs(pageIndex - active);
      return { pinned: distance <= 1, priority: Math.max(1, 100 - distance) };
    }
    return { pinned: false, priority: 10 };
  }
  _syncBudgetPriorities() {
    for (const [key, entry] of this.rasters) {
      this.budget.update?.(this._budgetKey(key), this._budgetMeta(entry.pageIndex));
    }
  }
  keepRaster(key, raster, { width, height }, pageIndex) {
    // Use decoded RGBA size for both canvases and PNGs shown as images.
    const bytes = width * height * 4;
    this.rasters.set(key, { raster, width, height, bytes, pageIndex });
    this._syncBudgetPriorities();
    const meta = this._budgetMeta(pageIndex);
    this.budget.register(this._budgetKey(key), {
      bytes,
      priority: meta.priority,
      pinned: meta.pinned,
      evict: () => {
        const old = this.rasters.get(key);
        if (!old) return;
        this.rasters.delete(key);
        this.release(old.raster);
      },
    });
    this.trimRasters(key);
  }
  setMaxKept(limit) {
    const maxKept = normalizeRasterCachePages(limit);
    if (this.maxKept === maxKept) return;
    this.maxKept = maxKept;
    this.trimRasters();
  }
  trimRasters(incoming) {
    const active = this.activePage();
    while (this.rasters.size > this.maxKept) {
      let victim, farthest = -1;
      for (const [key, entry] of this.rasters) {
        if (key === incoming) continue; // A caller is about to attach this raster.
        const distance = Number.isInteger(active) && Number.isInteger(entry.pageIndex) ? Math.abs(entry.pageIndex - active) : 0;
        if (distance > farthest) { victim = key; farthest = distance; }
      }
      if (victim === undefined) break;
      const old = this.rasters.get(victim);
      this.rasters.delete(victim);
      this.budget.release(this._budgetKey(victim));
      this.release(old.raster);
    }
  }
  rasterKey(background, size, displayWidth = size[0], settings, kind = "canvas") {
    const rasterSettings = settings ? { scale: settings.scale, megapixels: settings.megapixels, webpPdf: settings.webpPdf } : settings;
    return JSON.stringify([background, size, Math.ceil(displayWidth), rasterSettings, globalThis.devicePixelRatio || 1, kind]);
  }
  peekRaster(background, size, displayWidth = size?.[0], settings, kind = "canvas", pageIndex) {
    if (size === undefined && background && typeof background === "object") {
      let fallback = null;
      for (const [k] of [...this.rasters.entries()].reverse()) {
        try {
          const [bg] = JSON.parse(k);
          if (bg?.resource_id === background.resource_id && bg?.page_index === background.page_index) {
            const raster = this.peekRaster(k);
            if (raster && typeof raster !== "string") return raster;
            if (!fallback && raster) fallback = raster;
          }
        } catch {}
      }
      return fallback;
    }
    const key = typeof background === "string" ? background : this.rasterKey(background, size, displayWidth, settings, kind);
    if (!this.rasters.has(key) && this.backup?.key === key && this.backup.pageIndex === pageIndex) {
      const url = URL.createObjectURL(this.backup.blob);
      this.keepRaster(key, url, this.backup, pageIndex);
    }
    const kept = this.rasters.get(key);
    if (kept) {
      const { raster, width, height } = kept;
      if (typeof raster !== "string" && (raster.width !== width || raster.height !== height)) {
        this.forgetRaster(key, raster);
        return null;
      }
      if (Number.isInteger(pageIndex)) kept.pageIndex = pageIndex;
      this.rasters.delete(key);
      this.rasters.set(key, kept);
      this.budget.touch(this._budgetKey(key), this._budgetMeta(kept.pageIndex));
    }
    return kept?.raster ?? null;
  }
  forgetRaster(key, raster) {
    if (this.rasters.get(key)?.raster !== raster) return;
    this.rasters.delete(key);
    this.budget.release(this._budgetKey(key));
    this.release(raster);
  }
  async raster(background, size, displayWidth = size[0], settings, kind = "canvas", wanted = null, pageIndex, visible = null) {
    const key = this.rasterKey(background, size, displayWidth, settings, kind);
    const kept = this.peekRaster(background, size, displayWidth, settings, kind, pageIndex);
    if (kept) return kept;
    const wants = this.wants.get(key) || [];
    wants.push({ wanted, pageIndex, visible });
    this.wants.set(key, wants);
    if (this.drawing.has(key)) {
      return this.drawing.get(key);
    }
    const isWanted = () => wants.some(w => !w.wanted || w.wanted());
    const isVisible = () => wants.some(w => w.visible?.());
    const isActive = () => {
      const active = this.activePage();
      return Number.isInteger(active) && wants.some(w => w.pageIndex === active && w.visible?.());
    };
    const runMainThread = async () => {
      const doc = await this.document(background.resource_id);
      if (!isWanted()) throw Error("No longer shown");
      const page = await doc.getPage(background.page_index + 1);
      return this.oneAtATime(async () => {
        const target = rasterTarget(page.getViewport({ scale: 1 }), displayWidth, undefined, settings);
        const viewport = page.getViewport({ scale: target.scale });
        const canvas = acquireScratchCanvas(target.width, target.height);
        let shown;
        try {
          await renderPdfPage(page, canvas, viewport, isWanted);
          shown = rasterKind(kind, target) === "url" ? URL.createObjectURL(await pngOf(canvas, settings?.webpPdf)) : await settled(canvas);
        } finally {
          releaseScratchCanvas(canvas, shown);
          page.cleanup?.();
          this.rendersSinceCleanup++;
          this.scheduleDocCleanup(background.resource_id);
        }
        if (this.closed) {
          this.release(shown);
          throw Error("Document closed");
        }
        this.keepRaster(key, shown, target, pageIndex);
        return shown;
      }, isWanted, isVisible, isActive);
    };
    const pooled = this._usePool(kind);
    const job = pooled
      ? this._enqueuePool({ background, size, displayWidth, settings, kind, key, pageIndex, isWanted, isVisible, isActive, fallback: runMainThread })
      : runMainThread();
    this.drawing.set(key, job);
    let watchdog;
    if (pooled) {
      this.visibleWaits.set(key, { checks: [isVisible], isActive, deadline: performance.now() + PDF_VISIBLE_WAIT_MS });
      watchdog = setTimeout(() => this.recoverVisibleRasters(), PDF_VISIBLE_WAIT_MS + 1);
      watchdog.unref?.();
    }
    try {
      return await job;
    } finally {
      clearTimeout(watchdog);
      clearTimeout(this.visibleWaits.get(key)?.retry);
      this.visibleWaits.delete(key);
      this.drawing.delete(key);
      this.wants.delete(key);
    }
  }
  oneAtATime(work, isWanted = null, isVisible = null, isActive = null) {
    return new Promise((resolve, reject) => {
      this.queue.push({ work, isWanted, isVisible, isActive, resolve, reject });
      if (!this.pumping) this._pumpQueue();
    });
  }
  async _pumpQueue() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.queue.length) {
        const index = nextRasterJob(this.queue);
        if (index < 0) break;
        const [picked] = this.queue.splice(index, 1);
        const done = lagLog.begin("drawing a PDF page");
        try {
          picked.resolve(await picked.work());
        } catch (err) {
          picked.reject(err);
        } finally {
          done();
        }
      }
    } finally {
      this.pumping = false;
      if (this.queue.length) this._pumpQueue();
    }
  }
  region(background, cssWidth, box, settings, kind = "canvas", wanted = null) {
    const runMainThread = () => this.oneAtATime(() => {
      if (wanted && !wanted()) throw Error("No longer shown");
      return this.drawRegion(background, cssWidth, box, settings, kind, wanted);
    }, wanted);
    if (this._usePool(kind)) {
      return this._enqueuePool({
        background,
        displayWidth: cssWidth,
        box,
        settings,
        kind,
        isWanted: wanted,
        fallback: runMainThread,
      });
    }
    return runMainThread();
  }
  async drawRegion(background, cssWidth, box, settings, kind, wanted) {
    const doc = await this.document(background.resource_id);
    const page = await doc.getPage(background.page_index + 1);
    let canvas = null;
    let shown;
    try {
      const target = regionTarget(page.getViewport({ scale: 1 }), cssWidth, box, undefined, settings);
      const viewport = page.getViewport({ scale: target.scale, offsetX: -target.left, offsetY: -target.top });
      canvas = acquireScratchCanvas(target.width, target.height);
      await renderPdfPage(page, canvas, viewport, wanted);
      shown = kind === "url" ? URL.createObjectURL(await pngOf(canvas, settings?.webpPdf)) : await settled(canvas);
      if (this.closed) throw Error("Document closed");
      return { raster: shown, box: target.box };
    } catch (error) {
      if (typeof shown === "string") URL.revokeObjectURL(shown);
      else if (shown && shown !== canvas) wipe(shown);
      throw error;
    } finally {
      if (canvas) releaseScratchCanvas(canvas, shown);
      page.cleanup();
    }
  }
  release(raster) {
    if (!raster) return;
    for (const kept of this.rasters.values()) if (kept.raster === raster) return;
    if (typeof raster === "string") {
      if (!raster.startsWith("blob:") || globalThis.document?.querySelector?.(`image[href="${raster}"], img.pdf-raster[src="${raster}"], img.pdf-detail[src="${raster}"]`)) return;
      URL.revokeObjectURL(raster);
    } else if (!raster.isConnected) {
      wipe(raster);
    }
  }
  clear() {
    clearTimeout(this.cleanupTimer);
    this.cleanupTimer = 0;
    this.images.clear();
    const old = [...this.rasters.entries()];
    this.rasters.clear();
    for (const [key, { raster }] of old) {
      this.budget.release(this._budgetKey(key));
      this.release(raster);
    }
  }
  async document(id) {
    const existing = this.documents.get(id);
    if (existing) return existing;
    const task = (async () => {
      const raw = await this._rawDocs.get(id)?.catch(() => null);
      const data = raw ? raw.slice() : await this.read(id);
      if (this.closed) throw Error("Document closed");
      const doc = await openPdf(data);
      if (this.closed) {
        await doc.loadingTask.destroy();
        throw Error("Document closed");
      }
      return doc;
    })();
    this.documents.set(id, task);
    try {
      return await task;
    } catch (error) {
      if (this.documents.get(id) === task) this.documents.delete(id);
      throw error;
    }
  }
  async blankCanvas(background, displayWidth, settings, { pooled = false } = {}) {
    const doc = await this.document(background.resource_id);
    const page = await doc.getPage(background.page_index + 1);
    const target = rasterTarget(page.getViewport({ scale: 1 }), displayWidth, undefined, settings);
    const viewport = page.getViewport({ scale: target.scale });
    const canvas = pooled
      ? acquireScratchCanvas(target.width, target.height)
      : Object.assign(document.createElement("canvas"), { width: target.width, height: target.height });
    return { page, target, viewport, canvas };
  }
  async image(background, size, displayWidth = size[0], settings) {
    const key = JSON.stringify([background, size, Math.ceil(displayWidth), settings]);
    if (this.images.has(key)) {
      const url = this.images.get(key);
      this.images.delete(key);
      this.images.set(key, url);
      return url;
    }
    const { page, viewport, canvas } = await this.blankCanvas(background, displayWidth, settings);
    try {
      await page.render({ canvasContext: canvas.getContext("2d"), viewport })
        .promise;
      const url = canvas.toDataURL("image/png");
      if (!this.closed) {
        this.images.set(key, url);
        if (this.images.size > 6)
          this.images.delete(this.images.keys().next().value);
      }
      return url;
    } finally {
      canvas.width = canvas.height = 0;
      page.cleanup();
    }
  }
  async words(background, size) {
    const doc = await this.document(background.resource_id);
    const page = await doc.getPage(background.page_index + 1);
    try {
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      let glyphs = null;
      if (pdfjs?.OPS && content.items.some((item) => typeof item.str === "string" && letterSpaced(item.str))) {
        try {
          const ops = await page.getOperatorList();
          glyphs = textGlyphs(ops, pdfjs.OPS, (name) => page.commonObjs.has(name) ? page.commonObjs.get(name) : null);
        } catch { glyphs = null; }
      }
      return textWords(content.items, viewport, backgroundPlacement(background, size), textMeasure(), content.styles, glyphs);
    } finally { page.cleanup(); }
  }
  hibernate({ destroyDocs = false } = {}) {
    this.clear();
    shrinkScratchNow();
    terminateIdleEncoder();
    this.rendersSinceCleanup = 0;
    if (destroyDocs) {
      this._terminatePool();
      for (const task of this.documents.values())
        task.then((d) => d.loadingTask?.destroy?.() ?? d.destroy?.()).catch(() => {});
      this.documents.clear();
    } else {
      for (const slot of this._pool) {
        if (!slot.dead) {
          try { slot.worker.postMessage({ type: "cleanup" }); } catch {}
        }
      }
      for (const task of this.documents.values())
        task.then((d) => d.cleanup?.()).catch(() => {});
    }
  }
  close() {
    this.closed = true;
    this.backup = this.nextBackup = null;
    this.clear();
    shrinkScratchNow();
    terminateIdleEncoder();
    this._terminatePool();
    for (const task of this.documents.values())
      task.then((d) => d.loadingTask?.destroy?.() ?? d.destroy?.()).catch(() => {   });
    this.documents.clear();
  }
}
