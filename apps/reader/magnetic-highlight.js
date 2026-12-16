/**
 * Column-aware Magnetic PDF Highlighter (inspired by MobiXournal).
 *
 * Given a freehand highlighter stroke and PDF word boxes ({ x, y, w, h }[]),
 * detects whether the drag is predominantly horizontal over text and snaps it
 * into clean flush-capped line highlight strips without crossing column gutters.
 */

/**
 * Snap a horizontal highlighter stroke to PDF text word boxes.
 * Returns null if the drag should stay freehand (e.g. vertical drag or no words hit).
 */
export function snapMagneticHighlight(strokePts, wordBoxes, { gutterFactor = 2.4, minHorizontalRatio = 1.6 } = {}) {
  if (!strokePts || strokePts.length < 2 || !wordBoxes?.length) return null;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of strokePts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const dx = maxX - minX;
  const dy = maxY - minY;
  if (dx < 8) return null;

  // Compute median word height to scale vertical tolerance and column gutter threshold
  const heights = wordBoxes.map((b) => b.h).filter((h) => h > 0).sort((a, b) => a - b);
  const medH = heights.length ? heights[Math.floor(heights.length / 2)] : 12;

  // Reject predominantly vertical strokes (user is likely circling or marking margins)
  if (dy > medH * 1.4 && dx / Math.max(1, dy) < minHorizontalRatio) return null;

  const yPad = medH * 0.35;
  const hit = wordBoxes.filter((b) => {
    const bx1 = b.x + b.w;
    const by1 = b.y + b.h;
    return bx1 >= minX && b.x <= maxX && by1 >= minY - yPad && b.y <= maxY + yPad;
  });
  if (!hit.length) return null;

  // Group hit words into horizontal lines by vertical center proximity
  const sorted = [...hit].sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
  const lines = [];
  for (const w of sorted) {
    const cy = w.y + w.h / 2;
    const line = lines.find((l) => Math.abs(l.cy - cy) <= Math.max(l.h, w.h) * 0.55);
    if (line) {
      line.words.push(w);
      line.cy = (line.cy * (line.words.length - 1) + cy) / line.words.length;
      line.h = Math.max(line.h, w.h);
    } else {
      lines.push({ cy, h: w.h, words: [w] });
    }
  }

  // Split each line at column gutters (> gutterFactor * line.h) and pick the column
  // that best overlaps the stroke's horizontal anchor (start point).
  const startX = strokePts[0].x;
  const strips = [];
  for (const line of lines) {
    line.words.sort((a, b) => a.x - b.x);
    const segments = [];
    let cur = [line.words[0]];
    for (let i = 1; i < line.words.length; i++) {
      const prev = cur[cur.length - 1];
      const gap = line.words[i].x - (prev.x + prev.w);
      if (gap > line.h * gutterFactor) {
        segments.push(cur);
        cur = [line.words[i]];
      } else {
        cur.push(line.words[i]);
      }
    }
    segments.push(cur);

    // Keep only segments matching the column where the stroke started (or all if single-column)
    const chosen = segments.length === 1
      ? segments[0]
      : segments.reduce((best, seg) => {
          const s0 = seg[0].x;
          const s1 = seg[seg.length - 1].x + seg[seg.length - 1].w;
          const distToStart = startX < s0 ? s0 - startX : startX > s1 ? startX - s1 : 0;
          if (!best || distToStart < best.dist) return { seg, dist: distToStart };
          return best;
        }, null).seg;

    const x0 = chosen[0].x;
    const x1 = chosen[chosen.length - 1].x + chosen[chosen.length - 1].w;
    const y0 = Math.min(...chosen.map((w) => w.y));
    const y1 = Math.max(...chosen.map((w) => w.y + w.h));
    strips.push({
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      cy: (y0 + y1) / 2,
      strokeWidth: y1 - y0,
    });
  }

  return strips.length ? strips : null;
}
