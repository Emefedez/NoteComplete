export const LIVE_CANVAS_MAX_SIDE = 4096;
export const LIVE_CANVAS_MAX_PIXELS = 8_000_000;
export const LIVE_CANVAS_MARGIN = 0.25;
export const LIVE_CANVAS_MIN_MARGIN_PX = 160;

function visiblePageBox(pageSize, pageRect, viewportRect, margin = 0, minMarginPx = 0) {
  const [pw, ph] = pageSize;
  if (!(pw > 0 && ph > 0 && pageRect && pageRect.width > 0 && pageRect.height > 0)) return null;
  if (!viewportRect || !(viewportRect.width > 0 && viewportRect.height > 0)) {
    return [0, 0, pw, ph];
  }
  const mx = margin > 0 ? Math.max(minMarginPx, viewportRect.width * margin) : 0;
  const my = margin > 0 ? Math.max(minMarginPx, viewportRect.height * margin) : 0;
  const left = Math.max(pageRect.left, viewportRect.left - mx);
  const top = Math.max(pageRect.top, viewportRect.top - my);
  const right = Math.min(pageRect.right, viewportRect.right + mx);
  const bottom = Math.min(pageRect.bottom, viewportRect.bottom + my);
  if (right <= left || bottom <= top) return null;
  const x0 = Math.max(0, Math.min(pw, ((left - pageRect.left) / pageRect.width) * pw));
  const y0 = Math.max(0, Math.min(ph, ((top - pageRect.top) / pageRect.height) * ph));
  const x1 = Math.max(0, Math.min(pw, ((right - pageRect.left) / pageRect.width) * pw));
  const y1 = Math.max(0, Math.min(ph, ((bottom - pageRect.top) / pageRect.height) * ph));
  if (x1 <= x0 || y1 <= y0) return null;
  return [x0, y0, x1, y1];
}

export function liveCanvasLayout(
  pageSize,
  pageRect,
  viewportRect,
  dpr = 1,
  {
    maxSide = LIVE_CANVAS_MAX_SIDE,
    maxPixels = LIVE_CANVAS_MAX_PIXELS,
    margin = LIVE_CANVAS_MARGIN,
    minMarginPx = LIVE_CANVAS_MIN_MARGIN_PX,
  } = {},
) {
  const box = visiblePageBox(pageSize, pageRect, viewportRect, margin, minMarginPx);
  if (!box) return null;
  const [pw, ph] = pageSize;
  const [x0, y0, x1, y1] = box;
  const ow = x1 - x0;
  const oh = y1 - y0;
  const cssW = (ow / pw) * pageRect.width;
  const cssH = (oh / ph) * pageRect.height;
  const ratio = Math.max(1, Math.min(2, Number(dpr) || 1));
  let w = Math.max(1, Math.round(cssW * ratio));
  let h = Math.max(1, Math.round(cssH * ratio));
  const sideScale = Math.min(1, maxSide / Math.max(w, h));
  const areaScale = Math.min(1, Math.sqrt(maxPixels / (w * h)));
  const cap = Math.min(sideScale, areaScale);
  if (cap < 1) {
    w = Math.max(1, Math.floor(w * cap));
    h = Math.max(1, Math.floor(h * cap));
  }
  return {
    pageW: pw,
    pageH: ph,
    ox: x0,
    oy: y0,
    ow,
    oh,
    width: w,
    height: h,
    sx: w / ow,
    sy: h / oh,
    leftPct: (x0 / pw) * 100,
    topPct: (y0 / ph) * 100,
    widthPct: (ow / pw) * 100,
    heightPct: (oh / ph) * 100,
  };
}

export function liveCanvasCovers(have, pageSize, pageRect, viewportRect, dpr = 1, opts) {
  if (!have || have.pageW !== pageSize[0] || have.pageH !== pageSize[1]) return false;
  const seen = visiblePageBox(pageSize, pageRect, viewportRect, 0, 0);
  if (!seen) return false;
  const epsX = Math.max(1e-3, pageSize[0] * 1e-4);
  const epsY = Math.max(1e-3, pageSize[1] * 1e-4);
  if (
    have.ox > seen[0] + epsX ||
    have.oy > seen[1] + epsY ||
    have.ox + have.ow < seen[2] - epsX ||
    have.oy + have.oh < seen[3] - epsY
  ) {
    return false;
  }
  const ideal = liveCanvasLayout(pageSize, pageRect, viewportRect, dpr, opts);
  if (!ideal) return false;
  const dx = Math.abs(have.sx - ideal.sx) / Math.max(1e-6, ideal.sx);
  const dy = Math.abs(have.sy - ideal.sy) / Math.max(1e-6, ideal.sy);
  return dx <= 0.05 && dy <= 0.05;
}

export function liveCanvasContainsPoint(layout, x, y, pad = 0) {
  if (!layout) return false;
  return (
    x - pad >= layout.ox &&
    x + pad <= layout.ox + layout.ow &&
    y - pad >= layout.oy &&
    y + pad <= layout.oy + layout.oh
  );
}

export function drawPressureInkOnCanvas(ctx, points, radii, layout, color, startIndex = 0) {
  if (!ctx || !layout || !points?.length || radii?.length !== points.length) return false;
  const { ox, oy, sx, sy } = layout;
  const sr = (sx + sy) / 2;
  const from = Math.max(0, Math.min(points.length - 1, startIndex | 0));
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (let i = from; i < points.length; i++) {
    const cx = (points[i][0] - ox) * sx;
    const cy = (points[i][1] - oy) * sy;
    const cr = Math.max(0.5, radii[i] * sr);
    ctx.moveTo(cx + cr, cy);
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
  }
  for (let i = from; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], ra = radii[i], rb = radii[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], dist = Math.hypot(dx, dy);
    if (dist < 1e-9 || dist <= Math.abs(rb - ra)) continue;
    const ux = dx / dist, uy = dy / dist, k = (ra - rb) / dist, q = Math.sqrt(Math.max(0, 1 - k * k));
    const ax = k * ux - q * uy, ay = k * uy + q * ux, bx = k * ux + q * uy, by = k * uy - q * ux;
    const quad = [
      [(a[0] + ra * ax - ox) * sx, (a[1] + ra * ay - oy) * sy],
      [(b[0] + rb * ax - ox) * sx, (b[1] + rb * ay - oy) * sy],
      [(b[0] + rb * bx - ox) * sx, (b[1] + rb * by - oy) * sy],
      [(a[0] + ra * bx - ox) * sx, (a[1] + ra * by - oy) * sy],
    ];
    let area = 0;
    for (let j = 0; j < 4; j++) area += quad[j][0] * quad[(j + 1) % 4][1] - quad[(j + 1) % 4][0] * quad[j][1];
    if (area < 0) quad.reverse();
    ctx.moveTo(quad[0][0], quad[0][1]);
    ctx.lineTo(quad[1][0], quad[1][1]);
    ctx.lineTo(quad[2][0], quad[2][1]);
    ctx.lineTo(quad[3][0], quad[3][1]);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
  return true;
}
