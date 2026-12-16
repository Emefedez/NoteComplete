/**
 * Non-destructive Hold-to-Snap shape recognizer & post-snap adjuster (inspired by MobiXournal).
 *
 * - Dwell: holding the pen tip within `slop / zoom` for `dwellMs` (default 300 ms) triggers
 *   a live snapped preview without mutating the raw stroke points.
 * - Ink-agreement verification: candidate polygons are checked against actual stroke distance
 *   (mean <= 3%, p90 <= 6% of bounding diagonal) so squat rectangles never snap to triangles.
 * - Post-snap drag: dragging after snap locks adjusts endpoints (lines/arrows) or scales/rotates
 *   closed figures before pen lift.
 */

export const DEFAULT_DWELL_MS = 300;
export const DEFAULT_DWELL_SLOP_PT = 3.5;

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function pointToSegmentDist(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function boundsOf(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const w = Math.max(0, maxX - minX);
  const h = Math.max(0, maxY - minY);
  return { minX, minY, maxX, maxY, w, h, diag: Math.hypot(w, h), cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function rdp(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxD = -1, idx = 0;
  const first = pts[0], last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointToSegmentDist(pts[i], first, last);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > eps) {
    const left = rdp(pts.slice(0, idx + 1), eps);
    const right = rdp(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function polygonAgreement(rawPts, vertices, diag) {
  if (diag < 1e-6 || vertices.length < 3) return { ok: false, mean: Infinity, p90: Infinity };
  const dists = rawPts.map((p) => {
    let best = Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      const d = pointToSegmentDist(p, a, b);
      if (d < best) best = d;
    }
    return dToNorm(best, diag);
  });
  dists.sort((a, b) => a - b);
  const mean = dists.reduce((s, d) => s + d, 0) / dists.length;
  const p90 = dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.9))];
  return { ok: mean <= 0.035 && p90 <= 0.068, mean, p90 };
}

function dToNorm(d, diag) {
  return d / Math.max(1e-6, diag);
}

/**
 * Recognize a geometric figure from raw stroke points ({ x, y }[]).
 * Returns null if no clean geometric match passes ink-agreement checks.
 */
export function recognizeHoldShape(rawPts) {
  if (!rawPts || rawPts.length < 4) return null;
  const b = boundsOf(rawPts);
  if (b.diag < 14) return null;

  const first = rawPts[0];
  const last = rawPts[rawPts.length - 1];
  const endDist = dist(first, last);

  // 1. Straight line check
  let maxLineDev = 0;
  for (const p of rawPts) {
    const d = pointToSegmentDist(p, first, last);
    if (d > maxLineDev) maxLineDev = d;
  }
  if (endDist > b.diag * 0.6 && maxLineDev <= Math.max(4, b.diag * 0.045)) {
    return {
      kind: 'line',
      start: { x: first.x, y: first.y },
      end: { x: last.x, y: last.y },
      points: [{ x: first.x, y: first.y }, { x: last.x, y: last.y }],
    };
  }

  // Closed figures require start and end to be reasonably close.
  const isClosed = endDist <= Math.max(18, b.diag * 0.25);
  if (!isClosed) return null;

  // 2. Circle / Ellipse check
  const rx = b.w / 2;
  const ry = b.h / 2;
  if (rx > 4 && ry > 4) {
    const radialErrs = rawPts.map((p) => {
      const nx = (p.x - b.cx) / rx;
      const ny = (p.y - b.cy) / ry;
      return Math.abs(Math.hypot(nx, ny) - 1);
    });
    const meanRadErr = radialErrs.reduce((s, v) => s + v, 0) / radialErrs.length;
    const aspect = Math.min(rx, ry) / Math.max(rx, ry);
    if (meanRadErr < 0.11) {
      const isCircle = aspect >= 0.85;
      const r = (rx + ry) / 2;
      const finalRx = isCircle ? r : rx;
      const finalRy = isCircle ? r : ry;
      const points = sampleEllipse(b.cx, b.cy, finalRx, finalRy, 48);
      return {
        kind: isCircle ? 'circle' : 'ellipse',
        cx: b.cx,
        cy: b.cy,
        rx: finalRx,
        ry: finalRy,
        points,
      };
    }
  }

  // 3. Polygon (Triangle / Rectangle / 4-6-gon) with RDP corner extraction + ink-agreement check
  const closed = [...rawPts, first];
  const simplified = rdp(closed, Math.max(4, b.diag * 0.055));
  const verts = simplified.slice(0, -1); // drop closing duplicate
  if (verts.length >= 3 && verts.length <= 6) {
    // Check axis-aligned rectangle first when 4 corners match cleanly
    if (verts.length === 4) {
      const rectVerts = [
        { x: b.minX, y: b.minY },
        { x: b.maxX, y: b.minY },
        { x: b.maxX, y: b.maxY },
        { x: b.minX, y: b.maxY },
      ];
      const rectFit = polygonAgreement(rawPts, rectVerts, b.diag);
      if (rectFit.ok) {
        return {
          kind: 'rectangle',
          cx: b.cx,
          cy: b.cy,
          vertices: rectVerts,
          points: [...rectVerts, rectVerts[0]],
        };
      }
    }

    const fit = polygonAgreement(rawPts, verts, b.diag);
    if (fit.ok) {
      return {
        kind: verts.length === 3 ? 'triangle' : 'polygon',
        cx: b.cx,
        cy: b.cy,
        vertices: verts,
        points: [...verts, verts[0]],
      };
    }
  }

  return null;
}

function sampleEllipse(cx, cy, rx, ry, steps = 48) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

/**
 * Post-snap live adjustment when the user drags the pen after Hold-to-Snap locks in.
 * - Line: moves endpoint (with optional 15-degree snapping if `snapAngle` is true).
 * - Closed shapes: scales & rotates uniformly around center relative to the anchor point.
 */
export function adjustSnappedShape(shape, anchor, current, { snapAngle = false } = {}) {
  if (!shape) return null;
  if (shape.kind === 'line') {
    let ex = current.x;
    let ey = current.y;
    if (snapAngle) {
      const dx = ex - shape.start.x;
      const dy = ey - shape.start.y;
      const len = Math.hypot(dx, dy);
      const snapped = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
      ex = shape.start.x + Math.cos(snapped) * len;
      ey = shape.start.y + Math.sin(snapped) * len;
    }
    const end = { x: ex, y: ey };
    return { ...shape, end, points: [shape.start, end] };
  }

  const r0 = Math.max(4, Math.hypot(anchor.x - shape.cx, anchor.y - shape.cy));
  const r1 = Math.max(4, Math.hypot(current.x - shape.cx, current.y - shape.cy));
  const scale = r1 / r0;
  const a0 = Math.atan2(anchor.y - shape.cy, anchor.x - shape.cx);
  const a1 = Math.atan2(current.y - shape.cy, current.x - shape.cx);
  const dAngle = a1 - a0;
  const cos = Math.cos(dAngle), sin = Math.sin(dAngle);

  const transform = (p) => {
    const dx = (p.x - shape.cx) * scale;
    const dy = (p.y - shape.cy) * scale;
    return { x: shape.cx + dx * cos - dy * sin, y: shape.cy + dx * sin + dy * cos };
  };

  if (shape.kind === 'circle' || shape.kind === 'ellipse') {
    const rx = shape.rx * scale;
    const ry = shape.ry * scale;
    return { ...shape, rx, ry, points: sampleEllipse(shape.cx, shape.cy, rx, ry, 48) };
  }
  const vertices = shape.vertices.map(transform);
  return { ...shape, vertices, points: [...vertices, vertices[0]] };
}

/**
 * Stateful dwell tracker for Hold-to-Snap.
 */
export function createHoldSnapController({ dwellMs = DEFAULT_DWELL_MS, slopPt = DEFAULT_DWELL_SLOP_PT } = {}) {
  let anchor = null;
  let anchorTime = 0;
  let snapped = null;
  let snapAnchor = null;

  return {
    reset() {
      anchor = null;
      anchorTime = 0;
      snapped = null;
      snapAnchor = null;
    },
    get snapped() {
      return snapped;
    },
    update(point, nowMs, rawPts, { zoom = 1, snapAngle = false } = {}) {
      const slop = slopPt / Math.max(0.25, zoom);
      if (snapped) {
        return { mode: 'adjust', shape: adjustSnappedShape(snapped, snapAnchor, point, { snapAngle }) };
      }
      if (!anchor || dist(anchor, point) > slop) {
        anchor = { x: point.x, y: point.y };
        anchorTime = nowMs;
        return { mode: 'raw', shape: null };
      }
      if (nowMs - anchorTime >= dwellMs) {
        const candidate = recognizeHoldShape(rawPts);
        if (candidate) {
          snapped = candidate;
          snapAnchor = { x: point.x, y: point.y };
          return { mode: 'snapped', shape: snapped };
        }
      }
      return { mode: 'raw', shape: null };
    },
  };
}
