// Touch PDF / OCR text selection overlay for mobile & tablet (Android WebView, iOS WKWebView,
// touch browsers) where native SVG <tspan> selection handles are suppressed or unreliable.
// Pure geometry & text-extraction helpers are exported so they can be unit-tested in Node.
import { textLines, spaced } from './text-layer.js';
import { readingOrder, distanceTo } from './text-highlight.js';

const CJK_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303F\uFF01-\uFF60]/u;

function isFirstCjk(t) {
  const cp = t.codePointAt(0);
  if (cp === undefined || cp < 0x2E80) return false;
  return CJK_CHAR.test(cp > 0xFFFF ? t.slice(0, 2) : t[0]);
}

function isLastCjk(t) {
  const len = t.length;
  if (!len) return false;
  const last = t.charCodeAt(len - 1);
  if (last >= 0xDC00 && last <= 0xDFFF && len >= 2) {
    const prev = t.charCodeAt(len - 2);
    if (prev >= 0xD800 && prev <= 0xDBFF) {
      return CJK_CHAR.test(t.slice(len - 2));
    }
  }
  if (last < 0x2E80) return false;
  return CJK_CHAR.test(t[len - 1]);
}

// Per-words-array spatial, line-run, and text index (O(1) text extraction, O(L_sel) bands,
// O(log L + W_line) hit-testing). Keyed by array identity so it is GC'd with the page.
const indexCache = new WeakMap();

function buildPageIndex(words) {
  const n = words.length;
  const wordRun = new Int32Array(n);
  const textStart = new Int32Array(n);
  const textEnd = new Int32Array(n);

  // First pass: build contiguous line runs and pre-joined page text with per-word offsets.
  const runStarts = [];
  const runEnds = [];
  const runLines = [];
  const runBandX0 = [];
  const runMinX = [];
  const runMaxX = [];
  const runMinY = [];
  const runMaxY = [];

  let r = -1;
  let curLine = NaN;
  let fullText = '';
  let prevWord = null;
  let prevText = '';
  let lastNonEmptyEnd = 0;

  for (let i = 0; i < n; i++) {
    const w = words[i];
    const wx = w.x;
    const wy = w.y;
    const wx1 = wx + w.w;
    const wy1 = wy + w.h;

    if (r < 0 || w.line !== curLine) {
      r++;
      curLine = w.line;
      runStarts.push(i);
      runEnds.push(i);
      runLines.push(curLine);
      runBandX0.push(wx);
      runMinX.push(wx);
      runMaxX.push(wx1);
      runMinY.push(wy);
      runMaxY.push(wy1);
    } else {
      runEnds[r] = i;
      if (wx < runMinX[r]) runMinX[r] = wx;
      if (wx1 > runMaxX[r]) runMaxX[r] = wx1;
      if (wy < runMinY[r]) runMinY[r] = wy;
      if (wy1 > runMaxY[r]) runMaxY[r] = wy1;
    }
    wordRun[i] = r;

    const raw = w?.text;
    const t = raw == null ? '' : typeof raw === 'string' ? raw : String(raw);
    if (t) {
      if (prevWord) {
        if (w.line !== prevWord.line) {
          fullText += '\n';
        } else {
          const bothCjk = isLastCjk(prevText) && isFirstCjk(t);
          if (!bothCjk && spaced(prevWord, w)) fullText += ' ';
        }
      }
      const startOff = fullText.length;
      fullText += t;
      const endOff = fullText.length;
      textStart[i] = startOff;
      textEnd[i] = endOff;
      lastNonEmptyEnd = endOff;
      prevWord = w;
      prevText = t;
    } else {
      textStart[i] = -1;
      textEnd[i] = lastNonEmptyEnd;
    }
  }

  // Backfill textStart for any empty words to point to the next non-empty word's start.
  let nextNonEmptyStart = fullText.length;
  for (let i = n - 1; i >= 0; i--) {
    if (textStart[i] >= 0) {
      nextNonEmptyStart = textStart[i];
    } else {
      textStart[i] = nextNonEmptyStart;
    }
  }

  const numRuns = runStarts.length;
  const rStart = Int32Array.from(runStarts);
  const rEnd = Int32Array.from(runEnds);
  const rLine = runLines;
  const rBandX0 = Float64Array.from(runBandX0);
  const rMinX = Float64Array.from(runMinX);
  const rMaxX = Float64Array.from(runMaxX);
  const rMinY = Float64Array.from(runMinY);
  const rMaxY = Float64Array.from(runMaxY);

  // Build Y-sorted order of runs for O(log L) vertical lookup (handles multi-column PDFs).
  const yOrder = new Int32Array(numRuns);
  for (let i = 0; i < numRuns; i++) yOrder[i] = i;
  yOrder.sort((a, b) => rMinY[a] - rMinY[b] || a - b);

  const ySortedMinY = new Float64Array(numRuns);
  const yPrefixMaxY = new Float64Array(numRuns);
  let maxY = -Infinity;
  for (let i = 0; i < numRuns; i++) {
    const ri = yOrder[i];
    ySortedMinY[i] = rMinY[ri];
    if (rMaxY[ri] > maxY) maxY = rMaxY[ri];
    yPrefixMaxY[i] = maxY;
  }

  return {
    len: n,
    wordRun,
    textStart,
    textEnd,
    fullText,
    numRuns,
    rStart,
    rEnd,
    rLine,
    rBandX0,
    rMinX,
    rMaxX,
    rMinY,
    rMaxY,
    yOrder,
    ySortedMinY,
    yPrefixMaxY,
  };
}

function getPageIndex(words) {
  let idx = indexCache.get(words);
  if (!idx || idx.len !== words.length) {
    idx = buildPageIndex(words);
    indexCache.set(words, idx);
  }
  return idx;
}

// Binary search for first index k in [0..n] where arr[k] > val.
function upperBound(arr, n, val) {
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] <= val) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function nearestWordIndexed(words, idx, x, y) {
  const { numRuns, yOrder, ySortedMinY, rStart, rEnd, rMinX, rMaxX, rMinY, rMaxY } = idx;
  if (!numRuns) return -1;

  // Start near the vertically closest run in yOrder and expand outward so bestDistSq tightens immediately.
  const pivot = Math.min(numRuns - 1, upperBound(ySortedMinY, numRuns, y));
  let best = -1;
  let bestDistSq = Infinity;

  const visitRun = (k) => {
    const ri = yOrder[k];
    let rdx = 0;
    if (x < rMinX[ri]) rdx = rMinX[ri] - x;
    else if (x > rMaxX[ri]) rdx = x - rMaxX[ri];
    let rdy = 0;
    if (y < rMinY[ri]) rdy = rMinY[ri] - y;
    else if (y > rMaxY[ri]) rdy = y - rMaxY[ri];
    const runDistSq = rdx * rdx + 4 * rdy * rdy;
    if (runDistSq > bestDistSq) return;

    const s = rStart[ri];
    const e = rEnd[ri];
    for (let i = s; i <= e; i++) {
      const w = words[i];
      let dx = 0;
      if (x < w.x) dx = w.x - x;
      else if (x > w.x + w.w) dx = x - (w.x + w.w);
      let dy = 0;
      if (y < w.y) dy = w.y - y;
      else if (y > w.y + w.h) dy = y - (w.y + w.h);
      const dSq = dx * dx + 4 * dy * dy;
      if (dSq < bestDistSq || (dSq === bestDistSq && i < best)) {
        bestDistSq = dSq;
        best = i;
      }
    }
  };

  visitRun(pivot);
  let lo = pivot - 1;
  let hi = pivot + 1;
  while (lo >= 0 || hi < numRuns) {
    if (lo >= 0) {
      // Early stop downward in yOrder if prefixMaxY is already too far above y.
      const dyLo = y - idx.yPrefixMaxY[lo];
      if (dyLo > 0 && 4 * dyLo * dyLo > bestDistSq) {
        lo = -1;
      } else {
        visitRun(lo--);
      }
    }
    if (hi < numRuns) {
      // Early stop upward in yOrder if ySortedMinY is already too far below y.
      const dyHi = ySortedMinY[hi] - y;
      if (dyHi > 0 && 4 * dyHi * dyHi > bestDistSq) {
        hi = numRuns;
      } else {
        visitRun(hi++);
      }
    }
  }
  return best;
}

/**
 * Hit-test a page-space point `[x, y]` against reading-order words.
 * Returns the matched word index, or `-1` when tapping blank space outside `maxDistance`.
 */
export function wordAtPoint(words, point, opts = {}) {
  if (!Array.isArray(words) || !words.length || !Array.isArray(point) || point.length < 2) return -1;
  const [x, y] = point;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  const maxDistance = Number.isFinite(opts.maxDistance) ? opts.maxDistance : 28;
  const padX = Number.isFinite(opts.padX) ? opts.padX : 4;
  const padY = Number.isFinite(opts.padY) ? opts.padY : 4;

  const idx = getPageIndex(words);
  const { numRuns, yOrder, ySortedMinY, yPrefixMaxY, rStart, rEnd, rMinX, rMaxX, rMinY, rMaxY } = idx;

  // Prefer a word whose (slightly padded) bounding box contains the point.
  // Only runs with rMinY <= y + padY and rMaxY >= y - padY can overlap.
  let insideBest = -1;
  let insideBestSq = Infinity;
  const upper = upperBound(ySortedMinY, numRuns, y + padY);
  for (let k = upper - 1; k >= 0; k--) {
    if (yPrefixMaxY[k] < y - padY) break;
    const ri = yOrder[k];
    if (y > rMaxY[ri] + padY || x < rMinX[ri] - padX || x > rMaxX[ri] + padX) continue;
    const s = rStart[ri];
    const e = rEnd[ri];
    for (let i = s; i <= e; i++) {
      const w = words[i];
      if (x >= w.x - padX && x <= w.x + w.w + padX && y >= w.y - padY && y <= w.y + w.h + padY) {
        let dx = 0;
        if (x < w.x) dx = w.x - x;
        else if (x > w.x + w.w) dx = x - (w.x + w.w);
        let dy = 0;
        if (y < w.y) dy = w.y - y;
        else if (y > w.y + w.h) dy = y - (w.y + w.h);
        const dSq = dx * dx + dy * dy;
        if (dSq < insideBestSq || (dSq === insideBestSq && i < insideBest)) {
          insideBestSq = dSq;
          insideBest = i;
        }
      }
    }
  }
  if (insideBest >= 0) return insideBest;

  // Fall back to the nearest word (weighted toward the same line) within touch tolerance.
  const best = nearestWordIndexed(words, idx, x, y);
  if (best < 0) return -1;
  return distanceTo(words[best], point) <= maxDistance ? best : -1;
}

/**
 * Join reading-order words `[start..end]` with CJK-aware spacing and line breaks.
 */
export function extractWordsText(words, start, end) {
  if (!Array.isArray(words) || !words.length) return '';
  const from = Math.max(0, Math.min(words.length - 1, Math.min(start, end)));
  const to = Math.max(0, Math.min(words.length - 1, Math.max(start, end)));
  const idx = getPageIndex(words);
  const s = idx.textStart[from];
  const e = idx.textEnd[to];
  if (s >= e) return '';
  return idx.fullText.slice(s, e).trim();
}

function partialRunBand(words, from, to) {
  const first = words[from];
  const line = first.line;
  const x0 = first.x;
  let x1 = first.x + first.w;
  let y0 = first.y;
  let y1 = first.y + first.h;
  for (let i = from + 1; i <= to; i++) {
    const w = words[i];
    const wx1 = w.x + w.w;
    const wy1 = w.y + w.h;
    if (wx1 > x1) x1 = wx1;
    if (w.y < y0) y0 = w.y;
    if (wy1 > y1) y1 = wy1;
  }
  return { line, x0, x1, y0, y1 };
}

/**
 * Compute normalized selection range, highlight bands, handle anchors, bounding box,
 * and extracted text for `[anchorIdx, focusIdx]`.
 */
export function selectionRange(words, anchorIdx, focusIdx) {
  if (!Array.isArray(words) || !words.length) return null;
  if (!Number.isInteger(anchorIdx) || !Number.isInteger(focusIdx)) return null;
  if (anchorIdx < 0 || focusIdx < 0 || anchorIdx >= words.length || focusIdx >= words.length) return null;

  const start = Math.min(anchorIdx, focusIdx);
  const end = Math.max(anchorIdx, focusIdx);
  const idx = getPageIndex(words);
  const { wordRun, rStart, rEnd, rLine, rBandX0, rMaxX, rMinY, rMaxY } = idx;

  const rs = wordRun[start];
  const re = wordRun[end];
  const bandCount = re - rs + 1;
  const bands = new Array(bandCount);

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  if (rs === re) {
    const b = (start === rStart[rs] && end === rEnd[rs])
      ? { line: rLine[rs], x0: rBandX0[rs], x1: rMaxX[rs], y0: rMinY[rs], y1: rMaxY[rs] }
      : partialRunBand(words, start, end);
    bands[0] = b;
    x0 = b.x0; y0 = b.y0; x1 = b.x1; y1 = b.y1;
  } else {
    const bFirst = start === rStart[rs]
      ? { line: rLine[rs], x0: rBandX0[rs], x1: rMaxX[rs], y0: rMinY[rs], y1: rMaxY[rs] }
      : partialRunBand(words, start, rEnd[rs]);
    bands[0] = bFirst;
    x0 = bFirst.x0; y0 = bFirst.y0; x1 = bFirst.x1; y1 = bFirst.y1;

    for (let r = rs + 1; r < re; r++) {
      const bx0 = rBandX0[r];
      const bx1 = rMaxX[r];
      const by0 = rMinY[r];
      const by1 = rMaxY[r];
      bands[r - rs] = { line: rLine[r], x0: bx0, x1: bx1, y0: by0, y1: by1 };
      if (bx0 < x0) x0 = bx0;
      if (by0 < y0) y0 = by0;
      if (bx1 > x1) x1 = bx1;
      if (by1 > y1) y1 = by1;
    }

    const bLast = end === rEnd[re]
      ? { line: rLine[re], x0: rBandX0[re], x1: rMaxX[re], y0: rMinY[re], y1: rMaxY[re] }
      : partialRunBand(words, rStart[re], end);
    bands[bandCount - 1] = bLast;
    if (bLast.x0 < x0) x0 = bLast.x0;
    if (bLast.y0 < y0) y0 = bLast.y0;
    if (bLast.x1 > x1) x1 = bLast.x1;
    if (bLast.y1 > y1) y1 = bLast.y1;
  }

  const first = words[start];
  const last = words[end];
  const startHandle = { x: first.x, y: first.y + first.h, top: first.y, height: first.h };
  const endHandle = { x: last.x + last.w, y: last.y + last.h, top: last.y, height: last.h };

  const s = idx.textStart[start];
  const e = idx.textEnd[end];
  const text = s >= e ? '' : idx.fullText.slice(s, e).trim();

  return {
    start,
    end,
    bands,
    startHandle,
    endHandle,
    bounds: { x0, y0, x1, y1 },
    text,
  };
}

function wordsForPage(page) {
  const layer = page?.textLayer;
  const pdf = Array.isArray(layer?.pdf) ? layer.pdf : [];
  let ocr = Array.isArray(layer?.ocr) ? layer.ocr : [];
  if (!pdf.length && !ocr.length && page?.view) {
    ocr = [...(page.view.ink_text || []), ...(page.view.recognized_text || [])]
      .map((w) => ({ text: w.text, box: w.bounds, link: w.link }));
  }
  if (!pdf.length && !ocr.length) return [];
  return readingOrder(textLines({ pdf, ocr }));
}

function clientToPage(page, clientX, clientY) {
  const r = page.el.getBoundingClientRect();
  if (!r.width || !r.height) return [0, 0];
  return [
    Math.max(0, Math.min(page.size[0], ((clientX - r.left) / r.width) * page.size[0])),
    Math.max(0, Math.min(page.size[1], ((clientY - r.top) / r.height) * page.size[1])),
  ];
}

function rangeClientRect(page, range, cachedRect = null) {
  const r = cachedRect || page.el.getBoundingClientRect();
  const sx = r.width / page.size[0];
  const sy = r.height / page.size[1];
  const left = r.left + range.bounds.x0 * sx;
  const right = r.left + range.bounds.x1 * sx;
  const top = r.top + range.bounds.y0 * sy;
  const bottom = r.top + range.bounds.y1 * sy;
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

/**
 * DOM controller for touch PDF word-range selection with translucent bands and
 * two draggable teardrop handles.
 */
export function createTouchPdfSelection(host = {}) {
  const doc = host.doc || globalThis.document;
  let active = null;
  let dragging = null;

  function notify() {
    host.onChange?.(getSelection());
  }

  function renderOverlay() {
    if (!active?.range || !active.page?.el) return;
    const { page, range, overlay, bandsEl, startHandleEl, endHandleEl, bandNodes } = active;
    const [pw, ph] = page.size;
    if (!pw || !ph) return;

    if (overlay.parentNode !== page.el) page.el.append(overlay);

    const bands = range.bands;
    const invW = 100 / pw;
    const invH = 100 / ph;
    const sizeChanged = active.lastPw !== pw || active.lastPh !== ph;
    active.lastPw = pw;
    active.lastPh = ph;

    const needed = bands.length;
    const existing = bandNodes.length;

    // Reuse existing band elements in place and skip style writes for unchanged bands.
    let frag = null;
    for (let i = 0; i < needed; i++) {
      const b = bands[i];
      if (i < existing) {
        const slot = bandNodes[i];
        if (!sizeChanged && slot.x0 === b.x0 && slot.y0 === b.y0 && slot.x1 === b.x1 && slot.y1 === b.y1) {
          continue;
        }
        const st = slot.el.style;
        if (sizeChanged || slot.x0 !== b.x0) st.left = `${b.x0 * invW}%`;
        if (sizeChanged || slot.y0 !== b.y0) st.top = `${b.y0 * invH}%`;
        if (sizeChanged || (slot.x1 - slot.x0) !== (b.x1 - b.x0)) st.width = `${(b.x1 - b.x0) * invW}%`;
        if (sizeChanged || (slot.y1 - slot.y0) !== (b.y1 - b.y0)) st.height = `${(b.y1 - b.y0) * invH}%`;
        slot.x0 = b.x0;
        slot.y0 = b.y0;
        slot.x1 = b.x1;
        slot.y1 = b.y1;
      } else {
        const el = doc.createElement('div');
        el.className = 'pdf-touch-sel-band';
        const st = el.style;
        st.left = `${b.x0 * invW}%`;
        st.top = `${b.y0 * invH}%`;
        st.width = `${(b.x1 - b.x0) * invW}%`;
        st.height = `${(b.y1 - b.y0) * invH}%`;
        bandNodes.push({ el, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
        if (!frag) frag = doc.createDocumentFragment();
        frag.append(el);
      }
    }
    if (frag) bandsEl.append(frag);
    for (let i = existing - 1; i >= needed; i--) {
      bandNodes.pop().el.remove();
    }

    const sh = range.startHandle;
    if (sizeChanged || active.lastStartX !== sh.x || active.lastStartY !== sh.y) {
      startHandleEl.style.left = `${sh.x * invW}%`;
      startHandleEl.style.top = `${sh.y * invH}%`;
      active.lastStartX = sh.x;
      active.lastStartY = sh.y;
    }
    const eh = range.endHandle;
    if (sizeChanged || active.lastEndX !== eh.x || active.lastEndY !== eh.y) {
      endHandleEl.style.left = `${eh.x * invW}%`;
      endHandleEl.style.top = `${eh.y * invH}%`;
      active.lastEndX = eh.x;
      active.lastEndY = eh.y;
    }
  }

  function makeHandle(which) {
    const handle = doc.createElement('button');
    handle.type = 'button';
    handle.className = `pdf-touch-sel-handle ${which}`;
    handle.setAttribute('aria-label', which === 'start' ? 'Selection start handle' : 'Selection end handle');
    const drop = doc.createElement('span');
    drop.className = 'pdf-touch-sel-drop';
    drop.setAttribute('aria-hidden', 'true');
    handle.append(drop);

    handle.addEventListener('pointerdown', (e) => {
      if (!active?.range) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = active.page.el.getBoundingClientRect();
      const [pw, ph] = active.page.size;
      const px = rect.width ? Math.max(0, Math.min(pw, ((e.clientX - rect.left) / rect.width) * pw)) : 0;
      const py = rect.height ? Math.max(0, Math.min(ph, ((e.clientY - rect.top) / rect.height) * ph)) : 0;
      const targetHandle = which === 'start' ? active.range.startHandle : active.range.endHandle;
      // Map the finger's grab point to the vertical center of the handle's word so dragging
      // starts smoothly without jumping to the line below.
      const offsetX = targetHandle.x - px;
      const offsetY = (targetHandle.top + targetHandle.height * 0.5) - py;
      const anchor = which === 'start' ? active.range.end : active.range.start;
      const focus = which === 'start' ? active.range.start : active.range.end;
      dragging = {
        pointerId: e.pointerId,
        which,
        anchor,
        focus,
        offsetX,
        offsetY,
        handle,
        rect,
        invW: rect.width ? pw / rect.width : 0,
        invH: rect.height ? ph / rect.height : 0,
        pw,
        ph,
        pageIndex: getPageIndex(active.words),
      };
      handle.classList.add('dragging');
      try { handle.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging || dragging.pointerId !== e.pointerId || !active) return;
      e.preventDefault();
      e.stopPropagation();
      const { rect, invW, invH, pw, ph, offsetX, offsetY } = dragging;
      let px = (e.clientX - rect.left) * invW;
      if (px < 0) px = 0; else if (px > pw) px = pw;
      let py = (e.clientY - rect.top) * invH;
      if (py < 0) py = 0; else if (py > ph) py = ph;
      const nextFocus = nearestWordIndexed(active.words, dragging.pageIndex, px + offsetX, py + offsetY);
      if (nextFocus < 0 || nextFocus === dragging.focus) return;
      dragging.focus = nextFocus;
      const nextRange = selectionRange(active.words, dragging.anchor, nextFocus);
      if (!nextRange) return;
      active.anchor = dragging.anchor;
      active.focus = nextFocus;
      active.range = nextRange;
      renderOverlay();
      notify();
    });

    const endDrag = (e) => {
      if (!dragging || dragging.pointerId !== e.pointerId) return;
      e.stopPropagation();
      dragging.handle.classList.remove('dragging');
      try { dragging.handle.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
      dragging = null;
      notify();
    };
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);
    return handle;
  }

  function mount(page, words, anchorIdx, focusIdx) {
    const range = selectionRange(words, anchorIdx, focusIdx);
    if (!range || !range.text) return false;
    if (active && active.page !== page) clear({ silent: true });

    if (!active) {
      const overlay = doc.createElement('div');
      overlay.className = 'pdf-touch-sel';
      const bandsEl = doc.createElement('div');
      bandsEl.className = 'pdf-touch-sel-bands';
      const startHandleEl = makeHandle('start');
      const endHandleEl = makeHandle('end');
      overlay.append(bandsEl, startHandleEl, endHandleEl);
      active = {
        page,
        words,
        anchor: anchorIdx,
        focus: focusIdx,
        range,
        overlay,
        bandsEl,
        startHandleEl,
        endHandleEl,
        bandNodes: [],
        lastPw: 0,
        lastPh: 0,
        lastStartX: NaN,
        lastStartY: NaN,
        lastEndX: NaN,
        lastEndY: NaN,
      };
    } else {
      active.words = words;
      active.anchor = anchorIdx;
      active.focus = focusIdx;
      active.range = range;
    }
    renderOverlay();
    notify();
    return true;
  }

  function startAt(page, clientX, clientY) {
    if (!page?.el || !Array.isArray(page.size)) return false;
    const words = wordsForPage(page);
    if (!words.length) return false;
    const pt = clientToPage(page, clientX, clientY);
    const idx = wordAtPoint(words, pt);
    if (idx < 0) return false;
    return mount(page, words, idx, idx);
  }

  function selectAll(page = active?.page) {
    if (!page?.el || !Array.isArray(page.size)) return false;
    const words = page === active?.page && active.words?.length ? active.words : wordsForPage(page);
    if (!words.length) return false;
    return mount(page, words, 0, words.length - 1);
  }

  function clear({ silent = false } = {}) {
    if (!active) return;
    active.overlay?.remove();
    active = null;
    dragging = null;
    if (!silent) notify();
  }

  function getSelection() {
    if (!active?.range) return null;
    if (!active.page?.el?.isConnected) {
      clear({ silent: true });
      return null;
    }
    if (!active.overlay.isConnected) renderOverlay();
    return {
      text: active.range.text,
      rect: rangeClientRect(active.page, active.range, dragging?.rect || null),
      page: active.page,
      near: active.page.textLayer || active.page.el,
      words: active.words,
      start: active.range.start,
      end: active.range.end,
      bands: active.range.bands,
      isTouch: true,
      clear: () => clear(),
      selectAll: () => selectAll(active.page),
    };
  }

  function isDragging() {
    return Boolean(dragging);
  }

  const onDocPointerDown = (e) => {
    if (!active || dragging) return;
    const target = e.target;
    if (target?.closest?.('.pdf-touch-sel-handle, .zh-select-bar, .context-menu, .zh-window, dialog[open]')) return;
    clear();
  };

  const onDocKeyDown = (e) => {
    if (e.key === 'Escape' && active) clear();
  };

  if (doc?.addEventListener) {
    doc.addEventListener('pointerdown', onDocPointerDown, true);
    doc.addEventListener('keydown', onDocKeyDown, true);
  }

  function destroy() {
    if (doc?.removeEventListener) {
      doc.removeEventListener('pointerdown', onDocPointerDown, true);
      doc.removeEventListener('keydown', onDocKeyDown, true);
    }
    clear({ silent: true });
  }

  return { startAt, selectAll, clear, getSelection, isDragging, destroy };
}
