import { preprocessGrabCrop, joinWordsSmart } from './grab-ocr.js';
import { downscaleGrayscale, hasReadableContent, FAST_OCR_MAX_DIM } from './fast-ocr.js';

let engine;
export const OCR_LANGUAGES = { spa: 'Español', eng: 'English', fra: 'Français', deu: 'Deutsch', ita: 'Italiano', por: 'Português', cat: 'Català', chi_sim: '中文（简体）', chi_tra: '中文（繁體）' };

export async function ocrWorker(languages, progress = () => {}) {
  engine ||= (await import('./vendor/tesseract/tesseract.esm.min.js')).default;
  const base = new URL('./vendor/tesseract/', import.meta.url).href;
  return engine.createWorker(languages, 1  , {
    workerPath: base + 'worker.min.js',
    corePath: base,
    workerBlobURL: false,
    logger: message => progress(message),
  });
}

const NORMAL = { whole: [{ width: 2200 }], ink: [{ width: 1200 }, { width: 3000 }] };
const EXTRA = { whole: [{ width: 3000, adaptive: true }, { width: 2200, sparse: true }], ink: [{ width: 2000, adaptive: true }, { width: 4200 }, { width: 2400, bold: true }, { width: 2400, sparse: true }], lines: { width: 3000 } };
export function ocrPasses(quality = 'normal', { extra = false } = {}) {
  if (quality !== 'high') return NORMAL;
  if (extra) return EXTRA;
  return { whole: [...NORMAL.whole, ...EXTRA.whole], ink: [...NORMAL.ink, ...EXTRA.ink], lines: EXTRA.lines };
}

export function ocrWords(data, scale, minConfidence = 35) {
  const out = [];
  for (const block of data?.blocks || [])
    for (const paragraph of block.paragraphs || [])
      for (const line of paragraph.lines || [])
        for (const word of line.words || []) {
          const text = word.text?.trim();
          if (!text || word.confidence < minConfidence) continue;
          const { x0, y0, x1, y1 } = word.bbox;
          out.push({ text, box: [x0 / scale, y0 / scale, (x1 - x0) / scale, (y1 - y0) / scale], confidence: Math.round(word.confidence) });
        }
  return out;
}

async function segmentation(worker, mode) {
  if (worker.segmentation !== mode) { await worker.setParameters({ tessedit_pageseg_mode: mode }); worker.segmentation = mode; }
}

// Estimate a small baseline tilt by maximizing the concentration of dark pixels
// in horizontal rows. Keep the unrotated crop if the improvement is marginal.
export function wordTilt(gray, width, height) {
  if (width < height * 1.5) return 0;
  let best = 0, bestScore = 0, initial = 0;
  for (let degree = -7; degree <= 7; degree++) {
    const slope = Math.tan(degree * Math.PI / 180);
    const rows = new Uint32Array(height + 2 * width);
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] < 128) rows[Math.floor(i / width) + width - Math.round((i % width) * slope)]++;
    }
    const score = rows.reduce((sum, n) => sum + n * n, 0);
    if (!degree) initial = score;
    if (score > bestScore) { bestScore = score; best = degree; }
  }
  return bestScore > initial * 1.08 ? best * Math.PI / 180 : 0;
}

function enhancedCrop(source, [x, y, w, h]) {
  const ratio = Math.min(64 / h, 512 / w, 3);
  const crop = document.createElement('canvas');
  const width = crop.width = Math.round(w * ratio), height = crop.height = Math.round(h * ratio);
  if (width < 8 || height < 8) return null;
  const ctx = crop.getContext('2d');
  ctx.drawImage(source, x, y, w, h, 0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height), pixels = image.data;
  const gray = new Uint8ClampedArray(width * height);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * pixels[4*i] + 0.587 * pixels[4*i+1] + 0.114 * pixels[4*i+2];
    histogram[gray[i]]++;
  }
  const percentile = fraction => {
    let count = 0;
    return histogram.findIndex(n => (count += n) >= gray.length * fraction);
  };
  const low = percentile(0.03), high = percentile(0.97);
  if (high - low < 12) return null;
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (gray[i] - low) * 255 / (high - low);
    pixels[4*i] = pixels[4*i+1] = pixels[4*i+2] = gray[i];
  }
  ctx.putImageData(image, 0, 0);
  const tilt = wordTilt(gray, width, height);
  const out = document.createElement('canvas');
  out.width = width + 32;
  out.height = height + 32 + Math.ceil(width * Math.abs(Math.sin(tilt)));
  const dest = out.getContext('2d');
  dest.fillStyle = 'white';
  dest.fillRect(0, 0, out.width, out.height);
  dest.translate(out.width / 2, out.height / 2);
  dest.rotate(-tilt);
  dest.drawImage(crop, -width / 2, -height / 2);
  return out;
}

// A retry replaces a weak reading within this pass, never adds a second vote.
// Retain the original page box even when OCR read a rotated and scaled crop.
export async function retryWords(words, retry, alive = () => true) {
  const uncertain = words.filter(w => w.confidence < 65 && w.box[2] > 0 && w.box[3] > 0)
    .sort((a, b) => a.confidence - b.confidence).slice(0, 8);
  for (const word of uncertain) {
    if (!alive()) break;
    const candidate = await retry(word.box);
    if (candidate?.confidence >= Math.max(70, word.confidence + 12) && candidate.text && !/\s/.test(candidate.text)) {
      word.text = candidate.text;
      word.confidence = candidate.confidence;
    }
  }
}

export async function recognizePage(worker, canvas, scale, { sparse = false, adaptive = false, alive } = {}) {
  await segmentation(worker, sparse ? '11' : '3');
  const { data } = await worker.recognize(canvas, {}, { text: false, blocks: true });
  const words = ocrWords(data, scale);
  if (adaptive) await retryWords(words, async box => {
    const crop = enhancedCrop(canvas, box.map(n => n * scale));
    if (!crop) return null;
    try {
      await segmentation(worker, '8');
      const result = await worker.recognize(crop, {}, { text: false, blocks: true });
      const candidates = ocrWords(result.data, 1);
      return candidates.length === 1 ? candidates[0] : null;
    } finally { crop.width = crop.height = 0; }
  }, alive);
  words.lines = ocrLines(data, scale);
  return words;
}

export function ocrLines(data, scale) {
  const out = [];
  for (const block of data?.blocks || [])
    for (const paragraph of block.paragraphs || [])
      for (const line of paragraph.lines || []) {
        const { x0, y0, x1, y1 } = line.bbox;
        if (x1 > x0 && y1 > y0) out.push([x0 / scale, y0 / scale, (x1 - x0) / scale, (y1 - y0) / scale]);
      }
  return out;
}

export async function lineWords(worker, canvas, scale, lines) {
  await segmentation(worker, '7');
  const out = [];
  for (const [x, y, w, h] of lines) {
    const pad = h * 0.3;
    const left = Math.max(0, Math.floor((x - pad) * scale)), top = Math.max(0, Math.floor((y - pad) * scale));
    const rectangle = { left, top, width: Math.min(canvas.width - left, Math.ceil((w + 2 * pad) * scale)), height: Math.min(canvas.height - top, Math.ceil((h + 2 * pad) * scale)) };
    if (rectangle.width < 8 || rectangle.height < 8) continue;
    const { data } = await worker.recognize(canvas, { rectangle }, { text: false, blocks: true });
    out.push(...ocrWords(data, scale));
  }
  return out;
}

export function uniqueLines(...passes) {
  const kept = [];
  for (const line of passes.flat().sort((a, b) => b[2] * b[3] - a[2] * a[3]))
    if (!kept.some(k => overlap(k, line) > 0.6)) kept.push(line);
  return kept;
}

const overlap = (a, b) => {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? (w * h) / Math.min(a[2] * a[3], b[2] * b[3]) : 0;
};
export function mergeWords(...passes) { return voteWords(passes); }
export function voteWords(passes, { isWord = null } = {}) {
  const spots = [];
  const readings = passes.flatMap((pass, n) => pass.map(word => ({ word, n })));
  for (const { word, n } of readings.sort((a, b) => b.word.confidence - a.word.confidence)) {
    const spot = spots.find(s => !s.passes.has(n) && overlap(s.box, word.box) > 0.5);
    if (spot) { spot.readings.push(word); spot.passes.add(n); }
    else spots.push({ box: word.box, readings: [word], passes: new Set([n]) });
  }
  const inside = (a, b) => { const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? (w * h) / (a[2] * a[3]) : 0; };
  const solid = spots.filter(s => !spots.some(o => o !== s && o.readings.length > s.readings.length && inside(s.box, o.box) > 0.7));
  return readingOrder(solid.map(({ readings }) => {
    const votes = new Map();
    for (const r of readings) {
      const key = r.text.toLowerCase(), v = votes.get(key);
      const weight = r.confidence * (isWord?.(r.text) ? 2 : 1);
      if (v) v.score += weight;
      else votes.set(key, { score: weight, best: r });
    }
    const ranked = [...votes.values()].sort((a, b) => b.score - a.score || b.best.confidence - a.best.confidence);
    const word = { ...ranked[0].best };
    if (ranked.length > 1) word.alts = ranked.slice(1).map(v => v.best.text);
    return word;
  }));
}

export function readingOrder(words) {
  const lines = [];
  for (const word of [...words].sort((a, b) => a.box[1] + a.box[3] / 2 - (b.box[1] + b.box[3] / 2))) {
    const middle = word.box[1] + word.box[3] / 2, line = lines.at(-1);
    if (line && middle >= line.top && middle <= line.bottom) {
      line.words.push(word);
      line.top = Math.min(line.top, word.box[1]); line.bottom = Math.max(line.bottom, word.box[1] + word.box[3]);
    } else lines.push({ top: word.box[1], bottom: word.box[1] + word.box[3], words: [word] });
  }
  return lines.flatMap(line => line.words.sort((a, b) => a.box[0] - b.box[0]));
}

export const pageHasInk = view => /data-item="stroke:/.test(view?.svg || '');
export const hasPdfText = words => (words?.length || 0) > 20;

export async function readPagePasses(page, set, { pageCanvas, read, readLines, whole = true, inked = true, alive = () => true, wait = p => p }, readings = []) {
  if (whole) for (const { width, sparse, adaptive } of set.whole) {
    if (!alive()) return readings;
    const { canvas, scale } = await wait(pageCanvas(page, width));
    try { readings.push(await wait(read(canvas, scale, { sparse, adaptive, alive }))); }
    finally { canvas.width = canvas.height = 0; }
  }
  if (inked) for (const { width, sparse, bold, adaptive } of set.ink) {
    if (!alive()) return readings;
    const ink = await wait(pageCanvas(page, width, { inkOnly: true, bold }));
    if (!ink) break;
    try { readings.push(await wait(read(ink.canvas, ink.scale, { sparse, adaptive, alive }))); }
    finally { ink.canvas.width = ink.canvas.height = 0; }
  }
  if (set.lines && inked && readLines && alive()) {
    const lines = uniqueLines(...readings.map(r => r.lines || []));
    const ink = lines.length ? await wait(pageCanvas(page, set.lines.width, { inkOnly: true })) : null;
    if (ink) try { readings.push(await wait(readLines(ink.canvas, ink.scale, lines))); }
    finally { ink.canvas.width = ink.canvas.height = 0; }
  }
  return readings;
}

let grabWorkerCache = null;
let grabWorkerIdle = 0;

function normalizeOcrLangs(langs) {
  const raw = Array.isArray(langs) ? langs.join('+') : String(langs || 'eng');
  const parts = raw.split(/[+,;\s]+/).map(s => s.trim()).filter(Boolean);
  return parts.length ? [...new Set(parts)].join('+') : 'eng';
}

async function acquireGrabWorker(langSpec, onProgress) {
  clearTimeout(grabWorkerIdle);
  if (grabWorkerCache && grabWorkerCache.langSpec === langSpec) {
    return grabWorkerCache.promise;
  }
  if (grabWorkerCache) {
    const stale = grabWorkerCache.promise;
    grabWorkerCache = null;
    stale.then(w => w?.terminate?.()).catch(() => {});
  }
  const promise = ocrWorker(langSpec, onProgress).catch(err => {
    if (grabWorkerCache?.promise === promise) grabWorkerCache = null;
    throw err;
  });
  grabWorkerCache = { langSpec, promise };
  return promise;
}

function scheduleGrabWorkerIdle() {
  clearTimeout(grabWorkerIdle);
  grabWorkerIdle = setTimeout(() => {
    const cached = grabWorkerCache;
    grabWorkerCache = null;
    cached?.promise?.then(w => w?.terminate?.()).catch(() => {});
  }, 60000);
}

function buildPreprocessedCanvas(canvas) {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  const prep = preprocessGrabCrop(img.data, w, h);
  const scale = prep.upscale || 1;
  const pad = prep.padding || 24;

  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const sctx = src.getContext('2d');
  const outImg = typeof ImageData === 'function'
    ? new ImageData(prep.data, w, h)
    : Object.assign(sctx.createImageData(w, h), { data: prep.data });
  sctx.putImageData(outImg, 0, 0);

  const scaledW = Math.round(w * scale);
  const scaledH = Math.round(h * scale);
  const padded = document.createElement('canvas');
  padded.width = scaledW + pad * 2;
  padded.height = scaledH + pad * 2;
  const pctx = padded.getContext('2d');
  pctx.fillStyle = 'white';
  pctx.fillRect(0, 0, padded.width, padded.height);
  pctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in pctx) pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(src, 0, 0, w, h, pad, pad, scaledW, scaledH);
  src.width = src.height = 0;

  return { padded, scale, pad };
}

/**
 * Run preprocessed on-demand OCR on a grabbed region canvas with white padding,
 * optional upscaling, PSM 6 primary pass, and automatic PSM 11 fallback if empty.
 */
export async function recognizeGrabRegion(canvas, {
  langs = 'eng',
  onProgress = () => {},
  alive = () => true,
  worker: injectedWorker = null,
} = {}) {
  if (!canvas || !canvas.width || !canvas.height) {
    return { text: '', words: [], confidence: 0 };
  }
  const { padded, scale } = buildPreprocessedCanvas(canvas);
  const langSpec = normalizeOcrLangs(langs);
  try {
    const worker = injectedWorker || await acquireGrabWorker(langSpec, onProgress);
    if (!alive()) return { text: '', words: [], confidence: 0 };

    await segmentation(worker, '6');
    let result = await worker.recognize(padded, {}, { text: true, blocks: true });
    if (!alive()) return { text: '', words: [], confidence: 0 };

    let words = ocrWords(result?.data, scale, 20);
    let rawText = (result?.data?.text || '').trim();

    if (!words.length && !rawText && alive()) {
      await segmentation(worker, '11');
      result = await worker.recognize(padded, {}, { text: true, blocks: true });
      if (!alive()) return { text: '', words: [], confidence: 0 };
      words = ocrWords(result?.data, scale, 20);
      rawText = (result?.data?.text || '').trim();
    }

    const text = words.length ? joinWordsSmart(words) : rawText;
    const confidence = words.length
      ? Math.round(words.reduce((sum, item) => sum + item.confidence, 0) / words.length)
      : Math.round(Number(result?.data?.confidence) || 0);
    return { text, words, confidence };
  } finally {
    padded.width = padded.height = 0;
    if (!injectedWorker) scheduleGrabWorkerIdle();
  }
}

let fastWorkerCache = null;
let fastWorkerIdle = 0;

async function acquireFastWorker(langSpec, onProgress) {
  clearTimeout(fastWorkerIdle);
  if (fastWorkerCache && fastWorkerCache.langSpec === langSpec) {
    return fastWorkerCache.promise;
  }
  if (fastWorkerCache) {
    const stale = fastWorkerCache.promise;
    fastWorkerCache = null;
    stale.then(w => w?.terminate?.()).catch(() => {});
  }
  const promise = ocrWorker(langSpec, onProgress).catch(err => {
    if (fastWorkerCache?.promise === promise) fastWorkerCache = null;
    throw err;
  });
  fastWorkerCache = { langSpec, promise };
  return promise;
}

function scheduleFastWorkerIdle() {
  clearTimeout(fastWorkerIdle);
  fastWorkerIdle = setTimeout(() => {
    const cached = fastWorkerCache;
    fastWorkerCache = null;
    cached?.promise?.then(w => w?.terminate?.()).catch(() => {});
  }, 45000);
}

export function terminateFastWorker() {
  clearTimeout(fastWorkerIdle);
  fastWorkerIdle = 0;
  const cached = fastWorkerCache;
  fastWorkerCache = null;
  return cached?.promise?.then(w => w?.terminate?.()).catch(() => {}) || Promise.resolve();
}

function createFastCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    return el;
  }
  if (typeof OffscreenCanvas === 'function') {
    return new OffscreenCanvas(width, height);
  }
  throw new Error('No canvas implementation available for Fast OCR');
}

/**
 * Single-pass low-DPI Fast Search OCR recognizer.
 * Downscales to grayscale, skips blank/uniform pages without touching Tesseract,
 * runs a single pass (no voting, no adaptive retries, no dictionary retries),
 * and maps word bounding boxes back to the original canvas coordinates.
 */
export async function readPageFast(canvas, {
  langs = 'eng',
  maxDim = FAST_OCR_MAX_DIM,
  signal = null,
  worker: injectedWorker = null,
  psm = '3',
  minConfidence = 35,
  onProgress = () => {},
} = {}) {
  if (signal?.aborted) return { words: [], fast: true, aborted: true };
  if (!canvas || !canvas.width || !canvas.height) {
    return { words: [], skipped: true, fast: true };
  }

  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
  if (!ctx || typeof ctx.getImageData !== 'function') {
    return { words: [], skipped: true, fast: true };
  }

  const img = ctx.getImageData(0, 0, w, h);
  const prep = downscaleGrayscale(img.data, w, h, maxDim);
  if (!prep.width || !prep.height || !hasReadableContent(prep.gray, prep.width, prep.height)) {
    return { words: [], skipped: true, fast: true };
  }
  if (signal?.aborted) return { words: [], fast: true, aborted: true };

  const small = createFastCanvas(prep.width, prep.height);
  try {
    const sctx = small.getContext('2d');
    const outImg = typeof ImageData === 'function'
      ? new ImageData(prep.data, prep.width, prep.height)
      : Object.assign(sctx.createImageData(prep.width, prep.height), { data: prep.data });
    sctx.putImageData(outImg, 0, 0);

    const langSpec = normalizeOcrLangs(langs);
    const worker = injectedWorker || await acquireFastWorker(langSpec, onProgress);
    if (signal?.aborted) return { words: [], fast: true, aborted: true };

    await segmentation(worker, String(psm));
    if (signal?.aborted) return { words: [], fast: true, aborted: true };

    const result = await worker.recognize(small, {}, { text: false, blocks: true });
    if (signal?.aborted) return { words: [], fast: true, aborted: true };

    const words = readingOrder(ocrWords(result?.data, prep.scale, minConfidence));
    return { words, fast: true };
  } finally {
    small.width = small.height = 0;
    if (!injectedWorker) scheduleFastWorkerIdle();
  }
}
