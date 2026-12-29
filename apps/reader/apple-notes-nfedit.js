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
export async function buildAppleNoteNfedit({
  note,
  mode = 'nfedit',
  strokeWeight = 'normal',
  tracerPreset = 'v8',
  call,
  markdownPdfHtml,
  renderMarkdownPdf,
  readPdfSizes,
  decodeVectors,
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
            const traced = await mod.traceImageDataUrlToStrokes(page.fallbackPngDataUrl, { strokeWeight, tracerPreset }).catch(() => null);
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
      const line = normalizeStrokeLine(s, coordScale, origin);
      if (!line) continue;
      strokes.push({ page: pageIndex, line });
      addedForPage++;
    }
    if (addedForPage > 0) vectorPages++;
  }

  if (strokes.length > 0 && sizes.length > 0) {
    const raw = await call('createVectorNote', {
      title,
      sizes,
      strokes,
      markdown: typeof note?.markdown === 'string' ? note.markdown : '',
    });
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
