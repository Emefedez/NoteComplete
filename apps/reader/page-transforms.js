/**
 * Reversible Writing Room page transforms:
 * expandable margins, crop boxes, and inserted vertical whitespace gaps
 * over an immutable source page.
 *
 * Data model per page slot:
 * {
 *   version: 1,
 *   sourceSize: [w, h],
 *   crop: null | [x, y, w, h],
 *   margins: { top, right, bottom, left },
 *   gaps: [{ id, sourceY, height }],
 *   scaleMode: 'auto' | 'expand' | 'fit'
 * }
 */

const EPS = 1e-6;
const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
let nextGapSeq = 1;

function finiteNonNeg(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function normalizeSourceSize(sourceSize) {
  const w = Array.isArray(sourceSize) && Number.isFinite(Number(sourceSize[0])) && Number(sourceSize[0]) > 0
    ? Number(sourceSize[0])
    : 612;
  const h = Array.isArray(sourceSize) && Number.isFinite(Number(sourceSize[1])) && Number(sourceSize[1]) > 0
    ? Number(sourceSize[1])
    : 792;
  return [w, h];
}

function normalizeScaleMode(mode) {
  return mode === 'expand' || mode === 'fit' || mode === 'auto' ? mode : 'auto';
}

export function identityTransform(sourceSize) {
  return {
    version: 1,
    sourceSize: normalizeSourceSize(sourceSize),
    crop: null,
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    gaps: [],
    scaleMode: 'auto',
  };
}

export function normalizeTransform(raw, sourceSize) {
  const size = normalizeSourceSize(sourceSize || raw?.sourceSize);
  const [sw, sh] = size;
  if (!raw || typeof raw !== 'object') return identityTransform(size);

  let crop = null;
  if (Array.isArray(raw.crop) && raw.crop.length === 4 && raw.crop.every((v) => Number.isFinite(Number(v)))) {
    const x0 = clamp(Number(raw.crop[0]), 0, sw);
    const y0 = clamp(Number(raw.crop[1]), 0, sh);
    const x1 = clamp(Number(raw.crop[0]) + Number(raw.crop[2]), x0, sw);
    const y1 = clamp(Number(raw.crop[1]) + Number(raw.crop[3]), y0, sh);
    const cw = x1 - x0;
    const ch = y1 - y0;
    if (cw > EPS && ch > EPS && !(x0 <= EPS && y0 <= EPS && Math.abs(cw - sw) <= EPS && Math.abs(ch - sh) <= EPS)) {
      crop = [x0, y0, cw, ch];
    }
  }

  const m = raw.margins && typeof raw.margins === 'object' ? raw.margins : {};
  const margins = {
    top: finiteNonNeg(m.top),
    right: finiteNonNeg(m.right),
    bottom: finiteNonNeg(m.bottom),
    left: finiteNonNeg(m.left),
  };

  const gaps = [];
  if (Array.isArray(raw.gaps)) {
    for (const g of raw.gaps) {
      if (!g || typeof g !== 'object') continue;
      const height = finiteNonNeg(g.height);
      const sourceY = Number(g.sourceY);
      if (height <= EPS || !Number.isFinite(sourceY)) continue;
      gaps.push({
        id: typeof g.id === 'string' && g.id ? g.id : `gap-${nextGapSeq++}`,
        sourceY: clamp(sourceY, 0, sh),
        height,
      });
    }
    gaps.sort((a, b) => a.sourceY - b.sourceY || a.id.localeCompare(b.id));
  }

  return {
    version: 1,
    sourceSize: size,
    crop,
    margins,
    gaps,
    scaleMode: normalizeScaleMode(raw.scaleMode),
  };
}

export function effectiveScaleMode(t) {
  if (!t || typeof t !== 'object') return 'fit';
  const mode = normalizeScaleMode(t.scaleMode);
  if (mode === 'expand' || mode === 'fit') return mode;
  const m = t.margins && typeof t.margins === 'object' ? t.margins : {};
  const hasMargins = (finiteNonNeg(m.left) + finiteNonNeg(m.right) > EPS)
    || (finiteNonNeg(m.top) + finiteNonNeg(m.bottom) > EPS);
  const hasGaps = Array.isArray(t.gaps) && t.gaps.some((g) => g && finiteNonNeg(g.height) > EPS);
  if (hasMargins || hasGaps) return 'expand';
  return 'fit';
}

export function pageWidthMultiplier(t) {
  if (!t || typeof t !== 'object' || isIdentityTransform(t)) return 1;
  if (effectiveScaleMode(t) === 'fit') return 1;
  const [sw] = normalizeSourceSize(t.sourceSize);
  const [dw] = transformedPageSize(t);
  if (!(sw > EPS) || !(dw > EPS)) return 1;
  return dw / sw;
}

export function isIdentityTransform(t) {
  if (!t || typeof t !== 'object') return true;
  if (t.crop !== null && t.crop !== undefined) {
    const [sw, sh] = normalizeSourceSize(t.sourceSize);
    const [cx, cy, cw, ch] = t.crop;
    if (!(cx <= EPS && cy <= EPS && Math.abs(cw - sw) <= EPS && Math.abs(ch - sh) <= EPS)) return false;
  }
  const m = t.margins;
  if (m && (m.top > EPS || m.right > EPS || m.bottom > EPS || m.left > EPS)) return false;
  if (Array.isArray(t.gaps) && t.gaps.some((g) => g && g.height > EPS)) return false;
  return true;
}

function cropBox(t) {
  if (t.crop) return t.crop;
  return [0, 0, t.sourceSize[0], t.sourceSize[1]];
}

function activeGaps(t) {
  if (!t?.gaps?.length) return [];
  const [, cy, , ch] = cropBox(t);
  const yMax = cy + ch;
  return t.gaps.filter((g) => g.height > EPS && g.sourceY >= cy - EPS && g.sourceY <= yMax + EPS);
}

export function transformedPageSize(t) {
  if (!t) return [612, 792];
  const [, , cw, ch] = cropBox(t);
  const m = t.margins || { top: 0, right: 0, bottom: 0, left: 0 };
  const gapSum = activeGaps(t).reduce((acc, g) => acc + g.height, 0);
  return [
    m.left + cw + m.right,
    m.top + ch + gapSum + m.bottom,
  ];
}

export function sourceToDisplayPoint(t, pt) {
  const [sx, sy] = pt;
  if (!t || isIdentityTransform(t)) return [sx, sy];
  const [cx, cy] = cropBox(t);
  const m = t.margins;
  let gapOffset = 0;
  for (const g of activeGaps(t)) {
    if (g.sourceY <= sy + EPS) gapOffset += g.height;
    else break;
  }
  return [
    m.left + (sx - cx),
    m.top + (sy - cy) + gapOffset,
  ];
}

export function displayToSourcePoint(t, pt) {
  const [dx, dy] = pt;
  if (!t || isIdentityTransform(t)) {
    const [sw, sh] = normalizeSourceSize(t?.sourceSize);
    return {
      x: dx,
      y: dy,
      inGap: false,
      inMargin: dx < 0 || dx > sw || dy < 0 || dy > sh,
    };
  }
  const [cx, cy, cw, ch] = cropBox(t);
  const m = t.margins;
  const gaps = activeGaps(t);
  const totalGap = gaps.reduce((acc, g) => acc + g.height, 0);

  const sx = cx + (dx - m.left);
  const inMarginX = dx < m.left - EPS || dx > m.left + cw + EPS;
  const inMarginY = dy < m.top - EPS || dy > m.top + ch + totalGap + EPS;

  let accGap = 0;
  let inGap = false;
  let sy = cy + (dy - m.top);

  for (const g of gaps) {
    const gapStart = m.top + (g.sourceY - cy) + accGap;
    const gapEnd = gapStart + g.height;
    if (dy < gapStart - EPS) {
      sy = cy + (dy - m.top - accGap);
      break;
    }
    if (dy >= gapStart - EPS && dy < gapEnd - EPS) {
      inGap = true;
      sy = g.sourceY;
      break;
    }
    accGap += g.height;
    sy = cy + (dy - m.top - accGap);
  }

  return {
    x: sx,
    y: sy,
    inGap,
    inMargin: inMarginX || inMarginY,
  };
}

function sourceYToDisplayTop(t, sy) {
  const [, cy] = cropBox(t);
  let gapOffset = 0;
  for (const g of activeGaps(t)) {
    if (g.sourceY <= sy + EPS) gapOffset += g.height;
    else break;
  }
  return t.margins.top + (sy - cy) + gapOffset;
}

function sourceYToDisplayBottom(t, sy) {
  const [, cy] = cropBox(t);
  let gapOffset = 0;
  for (const g of activeGaps(t)) {
    if (g.sourceY < sy - EPS) gapOffset += g.height;
    else break;
  }
  return t.margins.top + (sy - cy) + gapOffset;
}

export function sourceToDisplayRect(t, rect) {
  if (!rect || rect.length < 4) return null;
  const [x, y, w, h] = rect;
  if (!t || isIdentityTransform(t)) return [x, y, w, h];
  const [cx, cy, cw, ch] = cropBox(t);
  const x0 = Math.max(cx, x);
  const y0 = Math.max(cy, y);
  const x1 = Math.min(cx + cw, x + w);
  const y1 = Math.min(cy + ch, y + h);
  if (x1 <= x0 + EPS || y1 <= y0 + EPS) return null;

  const dx0 = t.margins.left + (x0 - cx);
  const dx1 = t.margins.left + (x1 - cx);
  const dy0 = sourceYToDisplayTop(t, y0);
  const dy1 = sourceYToDisplayBottom(t, y1);
  return [dx0, dy0, Math.max(0, dx1 - dx0), Math.max(0, dy1 - dy0)];
}

export function displayToSourceRect(t, rect) {
  if (!rect || rect.length < 4) return null;
  const [dx, dy, dw, dh] = rect;
  if (!t || isIdentityTransform(t)) return [dx, dy, dw, dh];
  const p0 = displayToSourcePoint(t, [dx, dy]);
  const p1 = displayToSourcePoint(t, [dx + dw, dy + dh]);
  const x0 = Math.min(p0.x, p1.x);
  const y0 = Math.min(p0.y, p1.y);
  return [x0, y0, Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y)];
}

export function splitRectAcrossGaps(t, rect) {
  if (!rect || rect.length < 4) return [];
  const [x, y, w, h] = rect;
  if (!t || isIdentityTransform(t)) return [[x, y, w, h]];
  const [cx, cy, cw, ch] = cropBox(t);
  const x0 = Math.max(cx, x);
  const y0 = Math.max(cy, y);
  const x1 = Math.min(cx + cw, x + w);
  const y1 = Math.min(cy + ch, y + h);
  if (x1 <= x0 + EPS || y1 <= y0 + EPS) return [];

  const cuts = [y0];
  for (const g of activeGaps(t)) {
    if (g.sourceY > y0 + EPS && g.sourceY < y1 - EPS) cuts.push(g.sourceY);
  }
  cuts.push(y1);

  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const sy0 = cuts[i];
    const sy1 = cuts[i + 1];
    if (sy1 - sy0 <= EPS) continue;
    const mapped = sourceToDisplayRect(t, [x0, sy0, x1 - x0, sy1 - sy0]);
    if (mapped && mapped[2] > EPS && mapped[3] > EPS) out.push(mapped);
  }
  return out;
}

export function pdfSlices(t, pdfBg = null) {
  if (!t) return [];
  const [sw, sh] = normalizeSourceSize(t.sourceSize);
  let bgRect = [0, 0, sw, sh];
  if (pdfBg) {
    if (Array.isArray(pdfBg.rect) && pdfBg.rect.length === 4) {
      bgRect = pdfBg.rect.map(Number);
    } else if (Number.isFinite(pdfBg.x) && Number.isFinite(pdfBg.y) && Number.isFinite(pdfBg.width) && Number.isFinite(pdfBg.height)) {
      bgRect = [pdfBg.x, pdfBg.y, pdfBg.width, pdfBg.height];
    } else if (Array.isArray(pdfBg) && pdfBg.length === 4) {
      bgRect = pdfBg.map(Number);
    }
  }

  const [cx, cy, cw, ch] = cropBox(t);
  const x0 = Math.max(cx, bgRect[0]);
  const y0 = Math.max(cy, bgRect[1]);
  const x1 = Math.min(cx + cw, bgRect[0] + bgRect[2]);
  const y1 = Math.min(cy + ch, bgRect[1] + bgRect[3]);
  if (x1 <= x0 + EPS || y1 <= y0 + EPS) return [];

  const cuts = [y0];
  for (const g of activeGaps(t)) {
    if (g.sourceY > y0 + EPS && g.sourceY < y1 - EPS) cuts.push(g.sourceY);
  }
  cuts.push(y1);

  const slices = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const sy0 = cuts[i];
    const sy1 = cuts[i + 1];
    if (sy1 - sy0 <= EPS) continue;
    const srcRect = [x0, sy0, x1 - x0, sy1 - sy0];
    const dstRect = sourceToDisplayRect(t, srcRect);
    if (dstRect && dstRect[2] > EPS && dstRect[3] > EPS) {
      slices.push({ srcRect, dstRect });
    }
  }
  return slices;
}

export function mapTextWords(t, words) {
  if (!Array.isArray(words)) return [];
  if (!t || isIdentityTransform(t)) return words;

  const [cx, cy, cw, ch] = cropBox(t);
  const cx1 = cx + cw;
  const cy1 = cy + ch;
  const mLeft = t.margins.left;
  const mTop = t.margins.top;
  const gaps = activeGaps(t);
  const gLen = gaps.length;
  const gapYs = gLen ? new Float64Array(gLen) : null;
  const gapHs = gLen ? new Float64Array(gLen) : null;
  for (let i = 0; i < gLen; i++) {
    gapYs[i] = gaps[i].sourceY;
    gapHs[i] = gaps[i].height;
  }

  const mapped = [];
  const n = words.length;
  for (let i = 0; i < n; i++) {
    const word = words[i];
    if (!word) continue;
    const wb = word.box;
    if (!Array.isArray(wb) || wb.length < 4) continue;
    const x = wb[0];
    const y = wb[1];
    const x0 = x > cx ? x : cx;
    const y0 = y > cy ? y : cy;
    const rx1 = x + wb[2];
    const ry1 = y + wb[3];
    const x1 = rx1 < cx1 ? rx1 : cx1;
    const y1 = ry1 < cy1 ? ry1 : cy1;
    if (x1 <= x0 + EPS || y1 <= y0 + EPS) continue;

    let topGap = 0;
    let botGap = 0;
    if (gLen) {
      const y0p = y0 + EPS;
      const y1m = y1 - EPS;
      let j = 0;
      while (j < gLen && gapYs[j] <= y0p) {
        topGap += gapHs[j];
        j++;
      }
      botGap = topGap;
      // If any gap had y1m <= gapYs[k] <= y0p (impossible since y1 > y0 + EPS -> y1m > y0 - EPS,
      // but gapYs[k] could lie in [y1m, y0p] only if y1 - y0 <= 2*EPS; handle exact condition):
      if (y1m <= y0p) {
        botGap = 0;
        for (let k = 0; k < gLen && gapYs[k] < y1m; k++) botGap += gapHs[k];
      } else {
        while (j < gLen && gapYs[j] < y1m) {
          botGap += gapHs[j];
          j++;
        }
      }
    }

    const dx0 = mLeft + (x0 - cx);
    const dy0 = mTop + (y0 - cy) + topGap;
    const dw = x1 - x0;
    const dh = (y1 - y0) + (botGap - topGap);
    mapped.push({ ...word, box: [dx0, dy0, dw > 0 ? dw : 0, dh > 0 ? dh : 0] });
  }
  return mapped;
}

export function mapStrokePoints(t, points, direction = 'sourceToDisplay') {
  if (!Array.isArray(points)) return [];
  const n = points.length;
  if (!t || isIdentityTransform(t)) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = points[i];
      out[i] = Array.isArray(p) ? p.slice() : p;
    }
    return out;
  }

  const inverse = direction === 'displayToSource' || direction === 'inverse';
  const [cx, cy] = cropBox(t);
  const mLeft = t.margins.left;
  const mTop = t.margins.top;
  const gaps = activeGaps(t);
  const gLen = gaps.length;
  const out = new Array(n);

  if (!inverse) {
    const gapYs = gLen ? new Float64Array(gLen) : null;
    const gapHs = gLen ? new Float64Array(gLen) : null;
    for (let i = 0; i < gLen; i++) {
      gapYs[i] = gaps[i].sourceY;
      gapHs[i] = gaps[i].height;
    }
    const baseX = mLeft - cx;
    const baseY = mTop - cy;
    for (let i = 0; i < n; i++) {
      const pt = points[i];
      const dx = baseX + pt[0];
      const sy = pt[1];
      let gapOffset = 0;
      if (gLen) {
        const syp = sy + EPS;
        for (let j = 0; j < gLen && gapYs[j] <= syp; j++) {
          gapOffset += gapHs[j];
        }
      }
      const dy = baseY + sy + gapOffset;
      const len = pt.length;
      if (len === 2) {
        out[i] = [dx, dy];
      } else if (len === 3) {
        out[i] = [dx, dy, pt[2]];
      } else {
        const copy = pt.slice();
        copy[0] = dx;
        copy[1] = dy;
        out[i] = copy;
      }
    }
    return out;
  }

  const gapStarts = gLen ? new Float64Array(gLen) : null;
  const gapEnds = gLen ? new Float64Array(gLen) : null;
  const gapSourceYs = gLen ? new Float64Array(gLen) : null;
  const gapAccAfter = gLen ? new Float64Array(gLen) : null;
  let acc = 0;
  for (let i = 0; i < gLen; i++) {
    const g = gaps[i];
    const start = mTop + (g.sourceY - cy) + acc;
    gapStarts[i] = start - EPS;
    gapEnds[i] = start + g.height - EPS;
    gapSourceYs[i] = g.sourceY;
    acc += g.height;
    gapAccAfter[i] = acc;
  }
  const baseX = cx - mLeft;
  const baseY = cy - mTop;

  for (let i = 0; i < n; i++) {
    const pt = points[i];
    const sx = baseX + pt[0];
    const dy = pt[1];
    let sy = baseY + dy;
    if (gLen) {
      let prevAcc = 0;
      for (let j = 0; j < gLen; j++) {
        if (dy < gapStarts[j]) {
          sy = baseY + dy - prevAcc;
          break;
        }
        if (dy < gapEnds[j]) {
          sy = gapSourceYs[j];
          break;
        }
        prevAcc = gapAccAfter[j];
        sy = baseY + dy - prevAcc;
      }
    }
    const len = pt.length;
    if (len === 2) {
      out[i] = [sx, sy];
    } else if (len === 3) {
      out[i] = [sx, sy, pt[2]];
    } else {
      const copy = pt.slice();
      copy[0] = sx;
      copy[1] = sy;
      out[i] = copy;
    }
  }
  return out;
}

export function mapEraserHits(t, displayPoints, radius) {
  if (!Array.isArray(displayPoints) || !displayPoints.length) return [];
  if (!t || isIdentityTransform(t)) {
    return [{ points: displayPoints.map((p) => [p[0], p[1]]), radius }];
  }
  const [sw, sh] = normalizeSourceSize(t.sourceSize);
  const segments = [];
  let current = [];
  for (const pt of displayPoints) {
    const sp = displayToSourcePoint(t, pt);
    if (sp.inGap || sp.inMargin) {
      if (current.length) {
        segments.push({ points: current, radius });
        current = [];
      }
      continue;
    }
    current.push([clamp(sp.x, 0, sw), clamp(sp.y, 0, sh)]);
  }
  if (current.length) segments.push({ points: current, radius });
  return segments;
}

export function detectWhitespaceGaps(rgba, width, height, opts = {}) {
  if (!rgba || !(width > 0) || !(height > 0)) return [];
  const bgLuminance = opts.bgLuminance ?? 242;
  const alphaThreshold = opts.alphaThreshold ?? 16;
  const maxInkRatio = opts.maxInkRatio ?? 0.005;
  const minBandHeightPx = opts.minBandHeight ?? Math.max(4, Math.round(height * 0.008));
  const excludeEdges = opts.excludeEdges !== false;
  const marginX = clamp(Math.floor(opts.marginX ?? 0), 0, Math.floor(width / 4));
  const scanWidth = Math.max(1, width - marginX * 2);
  const maxInkPixels = Math.floor(scanWidth * maxInkRatio);

  const canUseI32 = IS_LITTLE_ENDIAN
    && (rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array)
    && (rgba.byteOffset & 3) === 0
    && rgba.byteLength >= width * height * 4;
  const i32 = canUseI32 ? new Int32Array(rgba.buffer, rgba.byteOffset, width * height) : null;
  const skipWhite = bgLuminance <= 255;

  const isRowBlank = i32
    ? (y) => {
      let ink = 0;
      let p = y * width + marginX;
      const end = p + scanWidth;
      if (skipWhite) {
        const end8 = end - 7;
        while (p < end8) {
          if ((i32[p] & i32[p + 1] & i32[p + 2] & i32[p + 3] & i32[p + 4] & i32[p + 5] & i32[p + 6] & i32[p + 7]) === -1) {
            p += 8;
            continue;
          }
          const stop = p + 8;
          while (p < stop) {
            const px = i32[p++];
            if (px === -1) continue;
            const a = px >>> 24;
            if (a >= alphaThreshold && (0.299 * (px & 0xff) + 0.587 * ((px >>> 8) & 0xff) + 0.114 * ((px >>> 16) & 0xff)) < bgLuminance) {
              if (++ink > maxInkPixels) return false;
            }
          }
        }
      }
      while (p < end) {
        const px = i32[p++];
        if (skipWhite && px === -1) continue;
        const a = px >>> 24;
        if (a < alphaThreshold) continue;
        const lum = 0.299 * (px & 0xff) + 0.587 * ((px >>> 8) & 0xff) + 0.114 * ((px >>> 16) & 0xff);
        if (lum < bgLuminance) {
          if (++ink > maxInkPixels) return false;
        }
      }
      return true;
    }
    : (y) => {
      let ink = 0;
      const rowStart = (y * width + marginX) * 4;
      for (let x = 0; x < scanWidth; x++) {
        const off = rowStart + x * 4;
        const a = rgba[off + 3];
        if (a < alphaThreshold) continue;
        const lum = 0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2];
        if (lum < bgLuminance) {
          if (++ink > maxInkPixels) return false;
        }
      }
      return true;
    };

  const scaleY = Number.isFinite(opts.sourceHeight) && opts.sourceHeight > 0 ? opts.sourceHeight / height : 1;
  const bands = [];
  const step = Math.max(1, minBandHeightPx);
  let lastNonBlank = -1;

  // Pigeonhole row-striding: any blank band of height >= step must contain a row at lastNonBlank + step.
  while (true) {
    const probe = lastNonBlank + step;
    if (probe >= height) break;
    if (!isRowBlank(probe)) {
      lastNonBlank = probe;
      continue;
    }
    let start = probe;
    while (start > lastNonBlank + 1 && isRowBlank(start - 1)) start--;
    let end = probe + 1;
    while (end < height && isRowBlank(end)) end++;
    const bandHeight = end - start;
    if (bandHeight >= minBandHeightPx && !(excludeEdges && (start === 0 || end === height))) {
      bands.push({
        yStart: start * scaleY,
        yEnd: end * scaleY,
        centerY: ((start + end) / 2) * scaleY,
        height: bandHeight * scaleY,
      });
    }
    lastNonBlank = end;
  }
  return bands;
}

export function snapSplitY(candidateY, bands, maxSnap = 40) {
  if (!Number.isFinite(candidateY)) return { y: 0, band: null, snapped: false };
  if (!Array.isArray(bands) || !bands.length) {
    return { y: candidateY, band: null, snapped: false };
  }
  let bestBand = null;
  let bestDist = Infinity;
  for (const band of bands) {
    if (candidateY >= band.yStart && candidateY <= band.yEnd) {
      return { y: band.centerY, band, snapped: true };
    }
    const dist = Math.min(Math.abs(candidateY - band.yStart), Math.abs(candidateY - band.yEnd));
    if (dist < bestDist) {
      bestDist = dist;
      bestBand = band;
    }
  }
  if (bestBand && bestDist <= maxSnap) {
    return { y: bestBand.centerY, band: bestBand, snapped: true };
  }
  return { y: candidateY, band: null, snapped: false };
}

export function detectContentBounds(rgba, width, height, opts = {}) {
  if (!rgba || !(width > 0) || !(height > 0)) return null;
  const bgLuminance = opts.bgLuminance ?? 242;
  const alphaThreshold = opts.alphaThreshold ?? 16;

  const canUseI32 = IS_LITTLE_ENDIAN
    && (rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array)
    && (rgba.byteOffset & 3) === 0
    && rgba.byteLength >= width * height * 4;
  const i32 = canUseI32 ? new Int32Array(rgba.buffer, rgba.byteOffset, width * height) : null;
  const skipWhite = bgLuminance <= 255;

  const isDarkPx = (px) => {
    if (skipWhite && px === -1) return false;
    const a = px >>> 24;
    if (a < alphaThreshold) return false;
    return (0.299 * (px & 0xff) + 0.587 * ((px >>> 8) & 0xff) + 0.114 * ((px >>> 16) & 0xff)) < bgLuminance;
  };

  const findFirstDarkInRange = i32
    ? (rowBase, xStart, xEnd) => {
      let p = rowBase + xStart;
      const limit = rowBase + xEnd;
      if (skipWhite) {
        const limit8 = limit - 7;
        while (p < limit8) {
          if ((i32[p] & i32[p + 1] & i32[p + 2] & i32[p + 3] & i32[p + 4] & i32[p + 5] & i32[p + 6] & i32[p + 7]) === -1) {
            p += 8;
            continue;
          }
          const stop = p + 8;
          while (p < stop) {
            if (isDarkPx(i32[p])) return p - rowBase;
            p++;
          }
        }
      }
      while (p < limit) {
        if (isDarkPx(i32[p])) return p - rowBase;
        p++;
      }
      return -1;
    }
    : (rowBase, xStart, xEnd) => {
      for (let x = xStart; x < xEnd; x++) {
        const off = (rowBase + x) * 4;
        if (rgba[off + 3] < alphaThreshold) continue;
        if (0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2] < bgLuminance) return x;
      }
      return -1;
    };

  const findLastDarkInRange = i32
    ? (rowBase, xStart, xEnd) => {
      let p = rowBase + xEnd - 1;
      const lo = rowBase + xStart;
      if (skipWhite) {
        const lo8 = lo + 7;
        while (p >= lo8) {
          if ((i32[p] & i32[p - 1] & i32[p - 2] & i32[p - 3] & i32[p - 4] & i32[p - 5] & i32[p - 6] & i32[p - 7]) === -1) {
            p -= 8;
            continue;
          }
          const stop = p - 8;
          while (p > stop) {
            if (isDarkPx(i32[p])) return p - rowBase;
            p--;
          }
        }
      }
      while (p >= lo) {
        if (isDarkPx(i32[p])) return p - rowBase;
        p--;
      }
      return -1;
    }
    : (rowBase, xStart, xEnd) => {
      for (let x = xEnd - 1; x >= xStart; x--) {
        const off = (rowBase + x) * 4;
        if (rgba[off + 3] < alphaThreshold) continue;
        if (0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2] < bgLuminance) return x;
      }
      return -1;
    };

  // 1. Top edge (minY)
  let minY = -1;
  let minX = width;
  let maxX = -1;
  for (let y = 0; y < height; y++) {
    const x = findFirstDarkInRange(y * width, 0, width);
    if (x !== -1) {
      minY = y;
      minX = x;
      maxX = x;
      break;
    }
  }
  if (minY === -1) return null;

  // 2. Bottom edge (maxY)
  let maxY = minY;
  for (let y = height - 1; y > minY; y--) {
    const x = findFirstDarkInRange(y * width, 0, width);
    if (x !== -1) {
      maxY = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      break;
    }
  }

  // 3. Left edge (minX) — only scan x < minX
  if (minX > 0) {
    for (let y = minY; y <= maxY; y++) {
      const x = findFirstDarkInRange(y * width, 0, minX);
      if (x !== -1) {
        minX = x;
        if (minX === 0) break;
      }
    }
  }

  // 4. Right edge (maxX) — only scan x > maxX
  if (maxX < width - 1) {
    for (let y = minY; y <= maxY; y++) {
      const x = findLastDarkInRange(y * width, maxX + 1, width);
      if (x !== -1) {
        maxX = x;
        if (maxX === width - 1) break;
      }
    }
  }

  const pxRect = [minX, minY, maxX - minX + 1, maxY - minY + 1];
  if (Array.isArray(opts.sourceSize) && opts.sourceSize[0] > 0 && opts.sourceSize[1] > 0) {
    const sx = opts.sourceSize[0] / width;
    const sy = opts.sourceSize[1] / height;
    return [pxRect[0] * sx, pxRect[1] * sy, pxRect[2] * sx, pxRect[3] * sy];
  }
  return pxRect;
}

function normalizePadding(padding) {
  if (typeof padding === 'number' && Number.isFinite(padding)) {
    const p = Math.max(0, padding);
    return { top: p, right: p, bottom: p, left: p };
  }
  if (padding && typeof padding === 'object') {
    return {
      top: finiteNonNeg(padding.top),
      right: finiteNonNeg(padding.right),
      bottom: finiteNonNeg(padding.bottom),
      left: finiteNonNeg(padding.left),
    };
  }
  return { top: 12, right: 12, bottom: 12, left: 12 };
}

export function computeSmartCrop(rgba, width, height, inkBounds, sourceSize, opts = {}) {
  const [sw, sh] = normalizeSourceSize(sourceSize);
  const pad = normalizePadding(opts.padding);

  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;

  const includeRect = (rect) => {
    if (!Array.isArray(rect) || rect.length < 4) return;
    const [rx, ry, rw, rh] = rect.map(Number);
    if (![rx, ry, rw, rh].every(Number.isFinite) || rw <= 0 || rh <= 0) return;
    const cx0 = clamp(rx, 0, sw);
    const cy0 = clamp(ry, 0, sh);
    const cx1 = clamp(rx + rw, 0, sw);
    const cy1 = clamp(ry + rh, 0, sh);
    if (cx1 <= cx0 && cy1 <= cy0) return;
    if (cx0 < x0) x0 = cx0;
    if (cy0 < y0) y0 = cy0;
    if (cx1 > x1) x1 = cx1;
    if (cy1 > y1) y1 = cy1;
  };

  if (rgba && width > 0 && height > 0) {
    const rasterBounds = detectContentBounds(rgba, width, height, { ...opts, sourceSize: [sw, sh] });
    if (rasterBounds) includeRect(rasterBounds);
  }

  if (Array.isArray(inkBounds)) {
    for (const box of inkBounds) includeRect(box);
  }

  if (!Number.isFinite(x0) || !Number.isFinite(y0) || x1 <= x0 || y1 <= y0) return null;

  const paddedX0 = clamp(x0 - pad.left, 0, sw);
  const paddedY0 = clamp(y0 - pad.top, 0, sh);
  const paddedX1 = clamp(x1 + pad.right, 0, sw);
  const paddedY1 = clamp(y1 + pad.bottom, 0, sh);

  let cw = paddedX1 - paddedX0;
  let ch = paddedY1 - paddedY0;
  const minW = Math.min(sw, finiteNonNeg(opts.minWidth, 40));
  const minH = Math.min(sh, finiteNonNeg(opts.minHeight, 40));

  let fx0 = paddedX0;
  let fy0 = paddedY0;
  if (cw < minW) {
    const extra = (minW - cw) / 2;
    fx0 = clamp(fx0 - extra, 0, sw - minW);
    cw = minW;
  }
  if (ch < minH) {
    const extra = (minH - ch) / 2;
    fy0 = clamp(fy0 - extra, 0, sh - minH);
    ch = minH;
  }

  // If crop covers effectively the entire page, treat as null (identity).
  if (fx0 <= EPS && fy0 <= EPS && Math.abs(cw - sw) <= EPS && Math.abs(ch - sh) <= EPS) {
    return null;
  }

  return [fx0, fy0, cw, ch];
}

export function computeBatchSmartCrop(pages, opts = {}) {
  if (!Array.isArray(pages) || !pages.length) return [];
  const uniform = Boolean(opts.uniform);
  const perPage = pages.map((p) => ({
    slot: p.slot,
    sourceSize: normalizeSourceSize(p.sourceSize),
    crop: computeSmartCrop(p.rgba, p.width, p.height, p.inkBounds, p.sourceSize, opts),
  }));

  if (!uniform) {
    return perPage.map(({ slot, crop }) => ({ slot, crop }));
  }

  let ux0 = Infinity;
  let uy0 = Infinity;
  let ux1 = -Infinity;
  let uy1 = -Infinity;
  for (const item of perPage) {
    const [cx, cy, cw, ch] = item.crop || [0, 0, item.sourceSize[0], item.sourceSize[1]];
    if (cx < ux0) ux0 = cx;
    if (cy < uy0) uy0 = cy;
    if (cx + cw > ux1) ux1 = cx + cw;
    if (cy + ch > uy1) uy1 = cy + ch;
  }

  if (!Number.isFinite(ux0) || ux1 <= ux0 || uy1 <= uy0) {
    return perPage.map(({ slot }) => ({ slot, crop: null }));
  }

  return perPage.map(({ slot, sourceSize: [sw, sh] }) => {
    const x0 = clamp(ux0, 0, sw);
    const y0 = clamp(uy0, 0, sh);
    const x1 = clamp(ux1, x0, sw);
    const y1 = clamp(uy1, y0, sh);
    const cw = x1 - x0;
    const ch = y1 - y0;
    const isFull = x0 <= EPS && y0 <= EPS && Math.abs(cw - sw) <= EPS && Math.abs(ch - sh) <= EPS;
    return { slot, crop: isFull ? null : [x0, y0, cw, ch] };
  });
}

export function renderTransformedCanvas(sourceCanvas, transform, opts = {}) {
  const t = normalizeTransform(transform, transform?.sourceSize);
  const displaySize = transformedPageSize(t);
  const [sw, sh] = t.sourceSize;
  const scaleX = opts.scale ?? (sourceCanvas.width / sw);
  const scaleY = opts.scale ?? (sourceCanvas.height / sh);

  const outW = Math.max(1, Math.round(displaySize[0] * scaleX));
  const outH = Math.max(1, Math.round(displaySize[1] * scaleY));

  const createCanvas = opts.createCanvas || ((w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  });

  const outCanvas = createCanvas(outW, outH);
  const ctx = outCanvas.getContext('2d');
  if (opts.background !== null) {
    ctx.fillStyle = opts.background || '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  }

  if (isIdentityTransform(t)) {
    ctx.drawImage(sourceCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height, 0, 0, outW, outH);
    return { canvas: outCanvas, size: displaySize, scale: scaleX };
  }

  const slices = pdfSlices(t);
  for (const { srcRect, dstRect } of slices) {
    ctx.drawImage(
      sourceCanvas,
      srcRect[0] * scaleX,
      srcRect[1] * scaleY,
      srcRect[2] * scaleX,
      srcRect[3] * scaleY,
      dstRect[0] * scaleX,
      dstRect[1] * scaleY,
      dstRect[2] * scaleX,
      dstRect[3] * scaleY,
    );
  }

  return { canvas: outCanvas, size: displaySize, scale: scaleX };
}

function cloneMap(map) {
  const copy = new Map();
  for (const [k, v] of map.entries()) {
    copy.set(k, {
      version: 1,
      sourceSize: [...v.sourceSize],
      crop: v.crop ? [...v.crop] : null,
      margins: { ...v.margins },
      gaps: v.gaps.map((g) => ({ ...g })),
      scaleMode: normalizeScaleMode(v.scaleMode),
    });
  }
  return copy;
}

export function createTransformStore() {
  let state = new Map();
  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 100;

  const keyOf = (slot) => String(slot);

  function pushSnapshot(snap) {
    undoStack.push(snap);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }

  function applyOne(slot, rawTransform) {
    const k = keyOf(slot);
    if (!rawTransform) {
      state.delete(k);
      return;
    }
    const norm = normalizeTransform(rawTransform, rawTransform.sourceSize);
    if (isIdentityTransform(norm)) state.delete(k);
    else state.set(k, norm);
  }

  return {
    get(slot, sourceSize) {
      const existing = state.get(keyOf(slot));
      if (!existing) return identityTransform(sourceSize);
      return sourceSize ? normalizeTransform(existing, sourceSize) : existing;
    },
    has(slot) {
      return state.has(keyOf(slot));
    },
    changedSlots() {
      return [...state.keys()];
    },
    push(snapshot) {
      pushSnapshot(snapshot ? cloneMap(snapshot) : cloneMap(state));
    },
    set(slot, transform) {
      pushSnapshot(cloneMap(state));
      applyOne(slot, transform);
      return this.get(slot, transform?.sourceSize);
    },
    setBatch(entries) {
      const list = entries instanceof Map ? [...entries.entries()].map(([slot, transform]) => ({ slot, transform }))
        : Array.isArray(entries) ? entries
        : Object.entries(entries || {}).map(([slot, transform]) => ({ slot, transform }));
      if (!list.length) return;
      pushSnapshot(cloneMap(state));
      for (const { slot, transform } of list) applyOne(slot, transform);
    },
    reset(slot) {
      const k = keyOf(slot);
      if (!state.has(k)) return false;
      pushSnapshot(cloneMap(state));
      state.delete(k);
      return true;
    },
    resetAll() {
      if (!state.size) return false;
      pushSnapshot(cloneMap(state));
      state.clear();
      return true;
    },
    canUndo() {
      return undoStack.length > 0;
    },
    canRedo() {
      return redoStack.length > 0;
    },
    undo() {
      if (!undoStack.length) return false;
      redoStack.push(cloneMap(state));
      state = undoStack.pop();
      return true;
    },
    redo() {
      if (!redoStack.length) return false;
      undoStack.push(cloneMap(state));
      state = redoStack.pop();
      return true;
    },
    clear() {
      state.clear();
      undoStack.length = 0;
      redoStack.length = 0;
    },
    serialize() {
      const slots = {};
      for (const [k, v] of state.entries()) {
        if (isIdentityTransform(v)) continue;
        slots[k] = {
          version: 1,
          sourceSize: [...v.sourceSize],
          crop: v.crop ? [...v.crop] : null,
          margins: { ...v.margins },
          gaps: v.gaps.map((g) => ({ ...g })),
          scaleMode: normalizeScaleMode(v.scaleMode),
        };
      }
      return { version: 1, slots };
    },
    deserialize(data) {
      state.clear();
      undoStack.length = 0;
      redoStack.length = 0;
      if (!data || typeof data !== 'object' || !data.slots || typeof data.slots !== 'object') return;
      for (const [k, raw] of Object.entries(data.slots)) {
        const norm = normalizeTransform(raw, raw?.sourceSize);
        if (!isIdentityTransform(norm)) state.set(k, norm);
      }
    },
  };
}
