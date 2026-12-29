import { sanitizeNoteFilename } from './apple-notes-import.js';
import { UNITS_PER_POINT } from './insert-pages.js';

export const DEFAULT_PAGE_SIZE_UNITS = [595.28 * UNITS_PER_POINT, 841.89 * UNITS_PER_POINT];
const MAX_STROKE_POINTS = 8192;
const MAX_COORD = 1e6;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function toUint8Array(raw) {
  if (!raw) return null;
  if (raw instanceof Uint8Array) return raw.byteLength ? raw : null;
  if (raw instanceof ArrayBuffer) return raw.byteLength ? new Uint8Array(raw) : null;
  if (ArrayBuffer.isView(raw)) {
    return raw.byteLength ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) : null;
  }
  if (Array.isArray(raw)) return raw.length ? new Uint8Array(raw) : null;
  if (typeof raw === 'string' && raw.length) {
    try {
      const bin = atob(raw);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.byteLength ? out : null;
    } catch {
      return null;
    }
  }
  return null;
}

function parseRgba(input) {
  if (Array.isArray(input) && input.length >= 3) {
    const r = Number(input[0]);
    const g = Number(input[1]);
    const b = Number(input[2]);
    const a = input.length >= 4 ? Number(input[3]) : 1;
    if ([r, g, b, a].every(Number.isFinite)) {
      const scale = r > 1 || g > 1 || b > 1 ? 1 / 255 : 1;
      const alphaScale = a > 1 ? 1 / 255 : 1;
      return [
        clamp(r * scale, 0, 1),
        clamp(g * scale, 0, 1),
        clamp(b * scale, 0, 1),
        clamp(a * alphaScale, 0, 1),
      ];
    }
  }
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    const r = Number(input.r ?? input.red);
    const g = Number(input.g ?? input.green);
    const b = Number(input.b ?? input.blue);
    const a = Number(input.a ?? input.alpha ?? 1);
    if ([r, g, b, a].every(Number.isFinite)) {
      return parseRgba([r, g, b, a]);
    }
  }
  if (typeof input === 'string') {
    const hex = input.trim().replace(/^#/, '');
    if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16) / 255;
      const g = parseInt(hex.slice(2, 4), 16) / 255;
      const b = parseInt(hex.slice(4, 6), 16) / 255;
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return [r, g, b, a];
    }
  }
  return [0.08, 0.08, 0.1, 1];
}

function parseTool(tool) {
  if (tool === 1 || tool === 2 || tool === 0) return tool;
  if (typeof tool === 'string') {
    const t = tool.toLowerCase();
    if (t === 'highlighter' || t === 'marker') return 1;
    if (t === 'tape') return 2;
  }
  return 0;
}

/**
 * Normalizes a decoded vector stroke into the exact JSON schema accepted by
 * `noteful_core::Line` (which uses `#[serde(deny_unknown_fields)]`).
 */
export function normalizeStrokeLine(stroke, coordScale = 1, origin = [0, 0]) {
  if (!stroke || typeof stroke !== 'object') return null;
  const rawPoints = Array.isArray(stroke.points) ? stroke.points : [];
  if (!rawPoints.length) return null;

  const scale = Number.isFinite(coordScale) && coordScale > 0 ? coordScale : 1;
  const ox = Number.isFinite(origin?.[0]) ? origin[0] : 0;
  const oy = Number.isFinite(origin?.[1]) ? origin[1] : 0;
  const rawPressure = Array.isArray(stroke.pressure)
    ? stroke.pressure
    : Array.isArray(stroke.pressures)
      ? stroke.pressures
      : null;
  const hasArrayPressure = rawPressure && rawPressure.length === rawPoints.length;
  const hasInlinePressure = !hasArrayPressure && rawPoints.some(
    (pt) => pt && !Array.isArray(pt) && Number.isFinite(Number(pt.p ?? pt.pressure)),
  );

  const cleanPoints = [];
  const cleanPressure = (hasArrayPressure || hasInlinePressure) ? [] : null;
  for (let i = 0; i < rawPoints.length; i++) {
    const pt = rawPoints[i];
    const x = Array.isArray(pt) ? Number(pt[0]) : Number(pt?.x);
    const y = Array.isArray(pt) ? Number(pt[1]) : Number(pt?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    cleanPoints.push([
      clamp((x - ox) * scale, -MAX_COORD, MAX_COORD),
      clamp((y - oy) * scale, -MAX_COORD, MAX_COORD),
    ]);
    if (cleanPressure) {
      const p = hasArrayPressure ? Number(rawPressure[i]) : Number(pt?.p ?? pt?.pressure);
      cleanPressure.push(Number.isFinite(p) ? clamp(p, 0, 50) : 1);
    }
  }
  if (!cleanPoints.length) return null;

  let points = cleanPoints;
  let pressure = cleanPressure;
  if (points.length > MAX_STROKE_POINTS) {
    const sampledPoints = [];
    const sampledPressure = pressure ? [] : null;
    const step = (points.length - 1) / (MAX_STROKE_POINTS - 1);
    for (let i = 0; i < MAX_STROKE_POINTS; i++) {
      const idx = i === MAX_STROKE_POINTS - 1 ? points.length - 1 : Math.round(i * step);
      sampledPoints.push(points[idx]);
      if (sampledPressure) sampledPressure.push(pressure[idx]);
    }
    points = sampledPoints;
    pressure = sampledPressure;
  }

  const tool = parseTool(stroke.tool);
  const square = Boolean(stroke.square);
  const maxWidth = tool === 2 || square ? 2000 : 100;
  const rawWidth = Number(stroke.width);
  const width = clamp((Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : 2.5) * scale, 0.1, maxWidth);
  const rgba = parseRgba(stroke.rgba ?? stroke.color);
  if (Number.isFinite(Number(stroke.opacity))) {
    rgba[3] = clamp(rgba[3] * clamp(Number(stroke.opacity), 0, 1), 0, 1);
  }
  const layer = Number.isInteger(stroke.layer) && stroke.layer >= 0 ? stroke.layer : 0;

  const line = { points, width, rgba, tool, layer };
  if (square) line.square = true;
  if (stroke.under) line.under = true;
  if (stroke.joined) line.joined = true;
  // noteful_core::Line only permits `pressure` when `tool === 0`.
  if (tool === 0 && pressure && pressure.length === points.length) {
    line.pressure = pressure;
  }
  return line;
}

function normalizePageSize(page) {
  const explicitlyUnits = page?.units === 'units' || page?.units === 'noteful';
  const explicitlyPoints = page?.units === 'pt' || page?.units === 'points';
  const hasExplicitSizeArray = Array.isArray(page?.size) && page.size.length === 2;
  // `apple-notes-vectors.js` returns `{ width, height, originX, originY }` in Apple/PencilKit points.
  const isPoints = explicitlyPoints || (!explicitlyUnits && !hasExplicitSizeArray);
  const mult = isPoints ? UNITS_PER_POINT : 1;
  const origin = [
    Number.isFinite(Number(page?.originX)) ? Number(page.originX) : 0,
    Number.isFinite(Number(page?.originY)) ? Number(page.originY) : 0,
  ];
  let w;
  let h;
  if (hasExplicitSizeArray) {
    w = Number(page.size[0]) * (explicitlyPoints ? UNITS_PER_POINT : 1);
    h = Number(page.size[1]) * (explicitlyPoints ? UNITS_PER_POINT : 1);
  } else if (Number.isFinite(Number(page?.widthPt)) && Number.isFinite(Number(page?.heightPt))) {
    w = Number(page.widthPt) * UNITS_PER_POINT;
    h = Number(page.heightPt) * UNITS_PER_POINT;
  } else {
    w = Number(page?.width) * mult;
    h = Number(page?.height) * mult;
  }
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { size: [...DEFAULT_PAGE_SIZE_UNITS], coordScale: isPoints ? UNITS_PER_POINT : 1, origin };
  }
  return {
    size: [clamp(w, 1, MAX_COORD), clamp(h, 1, MAX_COORD)],
    coordScale: hasExplicitSizeArray ? (explicitlyPoints ? UNITS_PER_POINT : 1) : UNITS_PER_POINT,
    origin,
  };
}

function nfeditFileName(title, fallback = 'Apple Note') {
  return sanitizeNoteFilename(title, fallback).replace(/\.md$/i, '.nfedit');
}

function hasPdfHeader(bytes) {
  return bytes && bytes.byteLength >= 5 &&
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
}

function findAttachmentPdf(note) {
  const list = Array.isArray(note?.attachments) ? note.attachments : [];
  if (list.length !== 1) return null;
  const bytes = toUint8Array(list[0]?.pdfBytes);
  return hasPdfHeader(bytes) ? bytes : null;
}

async function resolvePdfAndSizes({ note, title, call, markdownPdfHtml, renderMarkdownPdf, readPdfSizes }) {
  let pdfBytes = findAttachmentPdf(note);
  if (!pdfBytes) {
    const html = await markdownPdfHtml({
      fitImages: true,
      title,
      documentText: String(note?.markdown || ''),
      toHtml: (text) => call('markdownHtml', { text }),
    });
    const rendered = await renderMarkdownPdf(html, title, { call });
    pdfBytes = toUint8Array(rendered);
  }
  if (!pdfBytes || !pdfBytes.byteLength) {
    throw new Error(`Could not render PDF pages for "${title}".`);
  }
  let sizes = [];
  if (typeof readPdfSizes === 'function') {
    sizes = await readPdfSizes(pdfBytes);
  }
  if (!Array.isArray(sizes) || !sizes.length) {
    sizes = [[...DEFAULT_PAGE_SIZE_UNITS]];
  }
  return { pdfBytes, sizes };
}

async function buildPdfBackedNfedit({ note, title, fileName, call, markdownPdfHtml, renderMarkdownPdf, readPdfSizes }) {
  const { pdfBytes, sizes } = await resolvePdfAndSizes({
    note,
    title,
    call,
    markdownPdfHtml,
    renderMarkdownPdf,
    readPdfSizes,
  });
  const raw = await call('createPdfNoteWithTapes', {
    title,
    sizes,
    pdf: pdfBytes,
    tapes: [],
  });
  const bytes = toUint8Array(raw);
  if (!bytes || !bytes.byteLength) {
    throw new Error(`Failed to build .nfedit archive for "${title}".`);
  }
  const pages = sizes.length;
  return {
    bytes,
    fileName,
    stats: {
      mode: 'nfedit',
      pages,
      vectorStrokes: 0,
      fallbackPages: pages,
    },
  };
}

/**
 * Builds a NoteComplete `.nfedit` archive from an imported Apple Note.
 *
 * - `mode === 'nfedit'`: uses any `FallbackPDF` attachment bytes or renders the
 *   clean light-mode Markdown to PDF, then wraps it as a native `.nfedit` project.
 * - `mode === 'nfedit-vector'`: experimentally extracts editable vector strokes
 *   via `apple-notes-vectors.js` (or injected `decodeVectors`) and writes them into
 *   a native `.nfedit` project via `createVectorNote`, falling back gracefully to
 *   clean PDF-backed `.nfedit` pages whenever no decodable strokes are found.
 */
async function buildLightUnderlayPdf(rawPages, sizes, { title, call, smoothness = 0.5 }) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  if (!rawPages.some((p) => p?.fallbackPngDataUrl)) return null;
  const [{ detectBackgroundColor, enhancePrintPixels }, { healHorizontalTileSeams }, { packPages }] = await Promise.all([
    import('./markdown-pdf.js'),
    import('./apple-notes-vectors.js'),
    import('./page-export.js'),
  ]);
  const smoothClamped = Math.max(0, Math.min(1, Number.isFinite(Number(smoothness)) ? Number(smoothness) : 0.5));
  const jpegs = [];
  for (let i = 0; i < rawPages.length; i++) {
    const p = rawPages[i];
    const widthPt = sizes[i][0] / UNITS_PER_POINT;
    const heightPt = sizes[i][1] / UNITS_PER_POINT;
    const canvas = document.createElement('canvas');
    let widthPx;
    let heightPx;
    if (p?.fallbackPngDataUrl) {
      const img = new Image();
      img.src = p.fallbackPngDataUrl;
      await img.decode();
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      // Heal 1-3px horizontal iCloud tile seams at native 1x resolution before upscaling
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = nw;
      srcCanvas.height = nh;
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      srcCtx.drawImage(img, 0, 0, nw, nh);
      const srcImg = srcCtx.getImageData(0, 0, nw, nh);
      healHorizontalTileSeams(srcImg.data, nw, nh);
      srcCtx.putImageData(srcImg, 0, 0);

      const scale = Math.max(1, Math.min(4, Math.sqrt(20_000_000 / Math.max(1, nw * nh))));
      widthPx = Math.max(1, Math.round(nw * scale));
      heightPx = Math.max(1, Math.round(nh * scale));
      canvas.width = widthPx;
      canvas.height = heightPx;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = smoothClamped > 0.12;
      ctx.imageSmoothingQuality = smoothClamped >= 0.5 ? 'high' : 'medium';
      ctx.drawImage(srcCanvas, 0, 0, widthPx, heightPx);
      const imgData = ctx.getImageData(0, 0, widthPx, heightPx);
      const bg = detectBackgroundColor(imgData.data, widthPx, heightPx);
      enhancePrintPixels(imgData.data, widthPx, heightPx, { scale, bg, normalizeLight: true });
      ctx.putImageData(imgData, 0, 0);
    } else {
      widthPx = Math.max(1, Math.round(widthPt * 2));
      heightPx = Math.max(1, Math.round(heightPt * 2));
      canvas.width = widthPx;
      canvas.height = heightPx;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, widthPx, heightPx);
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) return null;
    jpegs.push({
      bytes: new Uint8Array(await blob.arrayBuffer()),
      widthPx,
      heightPx,
      widthPt,
      heightPt,
    });
  }
  const { data, layout } = packPages(jpegs);
  const pdfOut = await call('jpegPagesPdf', { data, layout, title }, [data.buffer]);
  return toUint8Array(pdfOut);
}

/**
 * Find clean whitespace-aware vertical page break Y coordinates for a tall light-mode
 * RGBA canvas (`width x height`), avoiding slicing through handwritten lines or equations
 * and trimming trailing blank canvas space.
 */
export function findSmartPageBreaks(rgba, width, height, { targetRatio = 841.89 / 595.28, bgThreshold = 242 } = {}) {
  const targetH = Math.max(120, Math.round(width * targetRatio));
  if (!rgba?.length || height <= targetH * 1.12) return [0, height];

  const rowInk = new Int32Array(height);
  const stepX = width > 800 ? 2 : 1;
  for (let y = 0; y < height; y++) {
    let ink = 0;
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x += stepX) {
      const i = rowOff + x * 4;
      if (rgba[i] < bgThreshold || rgba[i + 1] < bgThreshold || rgba[i + 2] < bgThreshold) ink++;
    }
    rowInk[y] = ink;
  }

  // Trim empty trailing canvas rows (keep a small 48px tail after the last ink row).
  let contentEnd = height;
  for (let y = height - 1; y >= 0; y--) {
    if (rowInk[y] > 2) {
      contentEnd = Math.min(height, y + Math.max(24, Math.round(width * 0.03)));
      break;
    }
  }
  if (contentEnd <= targetH * 1.12) return [0, contentEnd];

  const breaks = [0];
  let cur = 0;
  const minPageH = Math.round(targetH * 0.6);
  const backWin = Math.round(targetH * 0.22);
  const fwdWin = Math.round(targetH * 0.16);
  while (cur + targetH + Math.round(targetH * 0.12) < contentEnd) {
    const ideal = cur + targetH;
    const lo = Math.max(cur + minPageH, ideal - backWin);
    const hi = Math.min(contentEnd - Math.round(targetH * 0.12), ideal + fwdWin);
    let bestY = ideal;
    let bestScore = Infinity;
    let y = lo;
    while (y <= hi) {
      if (rowInk[y] <= 2) {
        const start = y;
        while (y <= hi && rowInk[y] <= 2) y++;
        const end = y - 1;
        const gap = end - start + 1;
        const mid = Math.round((start + end) / 2);
        const score = Math.abs(mid - ideal) - Math.min(gap, 40) * 8;
        if (score < bestScore) { bestScore = score; bestY = mid; }
      } else {
        y++;
      }
    }
    if (bestScore === Infinity) {
      let minInk = Infinity;
      for (let ry = lo; ry <= hi; ry++) {
        if (rowInk[ry] < minInk) { minInk = rowInk[ry]; bestY = ry; }
      }
    }
    breaks.push(bestY);
    cur = bestY;
  }
  breaks.push(contentEnd);
  return breaks;
}

/**
 * Render an Apple Note directly to a crisp high-res PDF using the Hybrid 100
 * pipeline (4x light-mode PDF base + traced vector strokes drawn on top), or
 * pure vector strokes rendered to PDF when `includePdfBase` is false.
 * Tall continuous drawings are automatically split at clean whitespace gaps.
 * Falls back to `renderMarkdownPdf` when no raster drawing images exist.
 */
export async function buildHybridPdf({
  note,
  includePdfBase = true,
  strokeWeight = 'normal',
  strokeScale = 1.0,
  smoothness = 0.5,
  tracerPreset = 'v8',
  smartPageBreaks = true,
  call,
  markdownPdfHtml,
  renderMarkdownPdf,
} = {}) {
  const title = String(note?.title || 'Apple Note').trim() || 'Apple Note';
  const rawAtts = Array.isArray(note?.attachments) ? note.attachments : [];
  let pngUrls = rawAtts.map((a) => a?.pngDataUrl).filter(Boolean);
  if (!pngUrls.length && typeof note?.markdown === 'string') {
    pngUrls = [...note.markdown.matchAll(/!\[[^\]]*\]\((data:image\/[^)\s]+)\)/g)].map((m) => m[1]);
  }
  if (!pngUrls.length || typeof document === 'undefined' || typeof Image === 'undefined') {
    const html = await markdownPdfHtml({
      fitImages: true,
      title,
      documentText: typeof note?.markdown === 'string' ? note.markdown : '',
      toHtml: (text) => call('markdownHtml', { text }),
    });
    return toUint8Array(await renderMarkdownPdf(html, title, { call }));
  }

  const [{ detectBackgroundColor, enhancePrintPixels }, { traceRasterToStrokes, healHorizontalTileSeams }, { packPages }] = await Promise.all([
    import('./markdown-pdf.js'),
    import('./apple-notes-vectors.js'),
    import('./page-export.js'),
  ]);
  const smoothClamped = Math.max(0, Math.min(1, Number.isFinite(Number(smoothness)) ? Number(smoothness) : 0.5));

  const jpegs = [];
  for (const dataUrl of pngUrls) {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const nw = img.naturalWidth || 1;
    const nh = img.naturalHeight || 1;

    // Heal 1-3px horizontal iCloud tile seams at native 1x resolution before tracing or upscaling
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = nw;
    srcCanvas.height = nh;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    srcCtx.drawImage(img, 0, 0, nw, nh);
    const srcImg = srcCtx.getImageData(0, 0, nw, nh);
    healHorizontalTileSeams(srcImg.data, nw, nh);
    srcCtx.putImageData(srcImg, 0, 0);

    // 1) Trace strokes from seam-healed original (capped at 2400px for speed)
    const traceScale = Math.min(1, 2400 / Math.max(nw, nh));
    const tw = Math.max(1, Math.round(nw * traceScale));
    const th = Math.max(1, Math.round(nh * traceScale));
    const tCanvas = document.createElement('canvas');
    tCanvas.width = tw;
    tCanvas.height = th;
    const tCtx = tCanvas.getContext('2d', { willReadFrequently: true });
    tCtx.drawImage(srcCanvas, 0, 0, tw, th);
    const traced = traceRasterToStrokes(tCtx.getImageData(0, 0, tw, th).data, tw, th, {
      targetWidthPt: 595.28,
      lightMode: true,
      strokeWeight,
      strokeScale,
      smoothness: smoothClamped,
      tracerPreset,
    });

    // 2) Render high-res light-mode canvas (4x cap, 20 MP max)
    const scale = Math.max(1, Math.min(4, Math.sqrt(20_000_000 / Math.max(1, nw * nh))));
    const widthPx = Math.max(1, Math.round(nw * scale));
    const heightPx = Math.max(1, Math.round(nh * scale));
    const widthPt = 595.28;
    const heightPt = (heightPx / widthPx) * widthPt;

    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, widthPx, heightPx);

    if (includePdfBase) {
      ctx.imageSmoothingEnabled = smoothClamped > 0.12;
      ctx.imageSmoothingQuality = smoothClamped >= 0.5 ? 'high' : 'medium';
      ctx.drawImage(srcCanvas, 0, 0, widthPx, heightPx);
      const imgData = ctx.getImageData(0, 0, widthPx, heightPx);
      const bg = detectBackgroundColor(imgData.data, widthPx, heightPx);
      enhancePrintPixels(imgData.data, widthPx, heightPx, { scale, bg, normalizeLight: true });
      ctx.putImageData(imgData, 0, 0);
    }

    if (traced?.strokes?.length) {
      const pxPerPt = widthPx / (traced.width || widthPt);
      const overlayAlpha = (includePdfBase && tracerPreset === 'v6') ? 0.65 : 1.0;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const s of traced.strokes) {
        if (!s.points || s.points.length < 2) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1, (s.opacity ?? 1) * overlayAlpha));
        ctx.strokeStyle = s.color || '#1a1c20';
        ctx.lineWidth = Math.max(0.5, (s.width || 1.5) * pxPerPt);
        ctx.beginPath();
        ctx.moveTo(s.points[0].x * pxPerPt, s.points[0].y * pxPerPt);
        for (let k = 1; k < s.points.length; k++) {
          ctx.lineTo(s.points[k].x * pxPerPt, s.points[k].y * pxPerPt);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    const fullData = ctx.getImageData(0, 0, widthPx, heightPx).data;
    const breaks = smartPageBreaks ? findSmartPageBreaks(fullData, widthPx, heightPx) : [0, heightPx];
    const margin = breaks.length > 2 ? Math.max(12, Math.round(widthPx * 0.015)) : 0;
    for (let b = 0; b < breaks.length - 1; b++) {
      const y0 = breaks[b];
      const sliceH = breaks[b + 1] - y0;
      if (sliceH <= 0) continue;
      let pageCanvas = canvas;
      let outH = heightPx;
      if (breaks.length > 2 || y0 > 0 || sliceH < heightPx) {
        outH = sliceH + margin * 2;
        pageCanvas = document.createElement('canvas');
        pageCanvas.width = widthPx;
        pageCanvas.height = outH;
        const pCtx = pageCanvas.getContext('2d');
        pCtx.fillStyle = '#ffffff';
        pCtx.fillRect(0, 0, widthPx, outH);
        pCtx.drawImage(canvas, 0, y0, widthPx, sliceH, 0, margin, widthPx, sliceH);
      }
      const blob = await new Promise((resolve) => pageCanvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (blob) {
        jpegs.push({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          widthPx,
          heightPx: outH,
          widthPt,
          heightPt: (outH / widthPx) * widthPt,
        });
      }
    }
  }

  if (!jpegs.length) {
    const html = await markdownPdfHtml({
      fitImages: true,
      title,
      documentText: typeof note?.markdown === 'string' ? note.markdown : '',
      toHtml: (text) => call('markdownHtml', { text }),
    });
    return toUint8Array(await renderMarkdownPdf(html, title, { call }));
  }
  const { data, layout } = packPages(jpegs);
  const pdfOut = await call('jpegPagesPdf', { data, layout, title }, [data.buffer]);
  return toUint8Array(pdfOut);
}

export async function buildAppleNoteNfedit({
  note,
  mode = 'nfedit',
  strokeWeight = 'normal',
  strokeScale = 1.0,
  smoothness = 0.5,
  tracerPreset = 'v8',
  pdfUnderlay = false,
  call,
  markdownPdfHtml,
  renderMarkdownPdf,
  readPdfSizes,
  decodeVectors,
  buildUnderlayPdf,
} = {}) {
  if (typeof call !== 'function') {
    throw new Error('buildAppleNoteNfedit requires a worker `call` function.');
  }
  const title = String(note?.title || 'Apple Note').trim() || 'Apple Note';
  const fileName = nfeditFileName(title);

  if (mode !== 'nfedit-vector') {
    return buildPdfBackedNfedit({
      note,
      title,
      fileName,
      call,
      markdownPdfHtml,
      renderMarkdownPdf,
      readPdfSizes,
    });
  }

  let decoded = null;
  try {
    if (typeof decodeVectors === 'function') {
      decoded = await decodeVectors(note?.attachments || [], note);
    } else {
      const mod = await import('./apple-notes-vectors.js');
      let attachments = Array.isArray(note?.attachments) && note.attachments.length
        ? note.attachments
        : [];
      if (!attachments.length && typeof note?.markdown === 'string') {
        const inlineImgs = [...note.markdown.matchAll(/!\[[^\]]*\]\((data:image\/[^)\s]+)\)/g)];
        attachments = inlineImgs.map((m, idx) => ({ id: `inline-${idx + 1}`, pngDataUrl: m[1] }));
      }
      if (typeof mod?.extractVectorPagesFromAttachments === 'function') {
        decoded = await mod.extractVectorPagesFromAttachments(attachments);
      }
      // For any page with no PencilKit binary strokes, trace its raster PNG into editable strokes.
      if (Array.isArray(decoded) && typeof mod?.traceImageDataUrlToStrokes === 'function') {
        for (const page of decoded) {
          if ((!page.strokes || !page.strokes.length) && page.fallbackPngDataUrl) {
            const traced = await mod.traceImageDataUrlToStrokes(page.fallbackPngDataUrl, { strokeWeight, strokeScale, smoothness, tracerPreset }).catch(() => null);
            if (traced?.strokes?.length) {
              page.width = traced.width;
              page.height = traced.height;
              page.originX = traced.originX;
              page.originY = traced.originY;
              page.strokes = traced.strokes;
            }
          }
        }
      }
    }
  } catch {
    decoded = null;
  }

  const rawPages = Array.isArray(decoded)
    ? decoded
    : Array.isArray(decoded?.pages)
      ? decoded.pages
      : [];

  const sizes = [];
  const strokes = [];
  let vectorPages = 0;

  for (let i = 0; i < rawPages.length; i++) {
    const p = rawPages[i];
    const { size, coordScale, origin } = normalizePageSize(p);
    const pageIndex = sizes.length;
    sizes.push(size);
    const pageStrokes = Array.isArray(p?.strokes) ? p.strokes : [];
    let addedForPage = 0;
    for (const s of pageStrokes) {
      const strokeIn = (pdfUnderlay && tracerPreset === 'v6' && s && s.tool !== 'marker')
        ? { ...s, opacity: (Number.isFinite(Number(s.opacity)) ? Number(s.opacity) : 1) * 0.65 }
        : s;
      const line = normalizeStrokeLine(strokeIn, coordScale, origin);
      if (!line) continue;
      strokes.push({ page: pageIndex, line });
      addedForPage++;
    }
    if (addedForPage > 0) vectorPages++;
  }

  if (strokes.length > 0 && sizes.length > 0) {
    let underlayPdf = null;
    if (pdfUnderlay) {
      try {
        underlayPdf = typeof buildUnderlayPdf === 'function'
          ? toUint8Array(await buildUnderlayPdf(rawPages, sizes, { title, call, smoothness }))
          : await buildLightUnderlayPdf(rawPages, sizes, { title, call, smoothness });
      } catch {
        underlayPdf = null;
      }
    }
    const createArgs = {
      title,
      sizes,
      strokes,
      markdown: typeof note?.markdown === 'string' ? note.markdown : '',
    };
    if (underlayPdf && underlayPdf.byteLength) createArgs.pdf = underlayPdf;
    const raw = await call('createVectorNote', createArgs);
    const bytes = toUint8Array(raw);
    if (bytes && bytes.byteLength) {
      const fallbackPages = Math.max(0, sizes.length - vectorPages);
      return {
        bytes,
        fileName,
        stats: {
          mode: 'nfedit-vector',
          pages: sizes.length,
          vectorStrokes: strokes.length,
          vectorPages,
          fallbackPages,
          usedFallback: false,
          ...(underlayPdf?.byteLength ? { hasPdfUnderlay: true } : {}),
        },
      };
    }
  }

  const fallback = await buildPdfBackedNfedit({
    note,
    title,
    fileName,
    call,
    markdownPdfHtml,
    renderMarkdownPdf,
    readPdfSizes,
  });
  return {
    bytes: fallback.bytes,
    fileName: fallback.fileName,
    stats: {
      mode: 'nfedit-vector',
      pages: fallback.stats.pages,
      vectorStrokes: 0,
      vectorPages: 0,
      fallbackPages: fallback.stats.pages,
      usedFallback: true,
    },
  };
}
