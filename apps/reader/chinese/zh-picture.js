import { HAN } from './vocab.js';

export const MIN_CONFIDENCE = 55;
export const snapshotSize = (pageHeight) => {
  const height = Math.max(96, Math.min(260, Math.round(pageHeight * 0.1)));
  return { width: height * 3, height };
};
const MARGIN = 24;

export function hanAt(data, [x, y], minConfidence = MIN_CONFIDENCE) {
  let best = null;
  for (const block of data?.blocks || [])
    for (const paragraph of block.paragraphs || [])
      for (const line of paragraph.lines || []) {
        const symbols = (line.words || []).flatMap((w) => w.symbols || []).filter((s) => HAN.test(s.text || '') && s.confidence >= minConfidence);
        symbols.forEach((s, k) => {
          const { x0, y0, x1, y1 } = s.bbox;
          const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1), d = Math.hypot(dx, dy);
          if (d > (y1 - y0) / 2) return;
          if (!best || d < best.d) best = { d, symbols, k };
        });
      }
  if (!best) return null;
  const chars = best.symbols.map((s) => [...s.text.trim()][0]);
  return { text: chars.join(''), index: chars.slice(0, best.k).join('').length };
}

async function pictureAt(root, x, y) {
  const inside = (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  let best = null;
  for (const el of root.querySelectorAll('canvas.pdf-raster, canvas.pdf-detail, img.pdf-raster, img.pdf-detail, image')) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !inside(rect)) continue;
    let source = el;
    if (el.localName === 'image') {
      const href = el.getAttribute('href') || el.getAttribute('xlink:href');
      if (!href) continue;
      source = new Image();
      source.src = href;
      try { await source.decode(); } catch { continue; }
    }
    const scale = (source.naturalWidth || source.width) / rect.width;
    if (!best || scale > best.scale) best = { source, rect, scale };
  }
  return best;
}

export async function snapshotAt(root, x, y) {
  const pic = await pictureAt(root, x, y);
  if (!pic) return null;
  const { width, height } = snapshotSize(root.getBoundingClientRect().height || 800);
  const left = Math.max(pic.rect.left, x - width / 2), top = Math.max(pic.rect.top, y - height / 2);
  const right = Math.min(pic.rect.right, x + width / 2), bottom = Math.min(pic.rect.bottom, y + height / 2);
  if (right - left < 8 || bottom - top < 8) return null;
  const out = Math.min(4, Math.max(2, pic.scale));
  const w = Math.round((right - left) * out), h = Math.round((bottom - top) * out);
  const canvas = document.createElement('canvas');
  canvas.width = w + 2 * MARGIN;
  canvas.height = h + 2 * MARGIN;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(pic.source, (left - pic.rect.left) * pic.scale, (top - pic.rect.top) * pic.scale, (right - left) * pic.scale, (bottom - top) * pic.scale, MARGIN, MARGIN, w, h);
  return { canvas, point: [MARGIN + (x - left) * out, MARGIN + (y - top) * out] };
}

const IDLE_MS = 90_000;

export function ocrLanguagesFor(script) {
  const base = script === 'traditional' ? 'chi_tra' : 'chi_sim';
  return [`${base}+eng`, base];
}

export function extractOcrLines(data) {
  const out = [];
  const push = (line) => {
    const text = String(line?.text ?? '').trim();
    if (!text) return;
    const bbox = line?.bbox && typeof line.bbox.x0 === 'number'
      ? { x0: line.bbox.x0, y0: line.bbox.y0, x1: line.bbox.x1, y1: line.bbox.y1 }
      : null;
    out.push({ text, bbox, ...(typeof line?.confidence === 'number' ? { confidence: line.confidence } : {}) });
  };
  if (Array.isArray(data?.blocks) && data.blocks.length) {
    for (const block of data.blocks)
      for (const paragraph of block.paragraphs || [])
        for (const line of paragraph.lines || []) push(line);
  } else if (Array.isArray(data?.lines) && data.lines.length) {
    for (const line of data.lines) push(line);
  }
  return out;
}

export async function openOcrWorker(script, createWorker) {
  const langs = ocrLanguagesFor(script);
  let lastError = null;
  for (const lang of langs) {
    try {
      const worker = await createWorker(lang);
      await worker.setParameters?.({ tessedit_pageseg_mode: '6' });
      return { worker, lang };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

let engine = null, idle = 0;
async function reader(script) {
  const key = script === 'traditional' ? 'traditional' : 'simplified';
  clearTimeout(idle);
  if (engine?.key !== key) {
    const old = engine;
    engine = null;
    (await old?.worker.catch(() => null))?.terminate();
    const { ocrWorker } = await import('../ocr.js');
    engine = {
      key,
      worker: openOcrWorker(key, ocrWorker).then(({ worker }) => worker),
    };
    engine.worker.catch(() => { engine = null; });
  }
  const mine = engine;
  idle = setTimeout(async () => { if (engine === mine) { engine = null; (await mine.worker.catch(() => null))?.terminate(); } }, IDLE_MS);
  return mine.worker;
}

export async function readPictureAt(root, x, y, { script = 'simplified' } = {}) {
  const shot = await snapshotAt(root, x, y);
  if (!shot) return null;
  const worker = await reader(script);
  const { data } = await worker.recognize(shot.canvas, {}, { text: false, blocks: true });
  return hanAt(data, shot.point);
}

// Serialize crops so rapid grabs never hold several full-page renders in memory.
let queue = Promise.resolve();
export function recognizeRegion(capture, script, mode, alive, { getWorker = reader } = {}) {
  const job = queue.then(async () => {
    if (!alive()) return { text: '', lines: [] };
    const worker = await getWorker(script);
    if (!alive()) return { text: '', lines: [] };
    const canvas = await capture();
    try {
      if (!alive()) return { text: '', lines: [] };
      const { data } = await worker.recognize(canvas, { tessedit_pageseg_mode: mode }, { text: true, blocks: true });
      const text = data?.text || '';
      const lines = extractOcrLines(data);
      return { text, lines };
    } finally { canvas.width = canvas.height = 0; }
  });
  queue = job.catch(() => {});
  return job;
}
