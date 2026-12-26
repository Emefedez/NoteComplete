import { classifySelection, runPdfAction } from './pdf-actions.js';
import { textLines, spaced, linkAllowed } from './text-layer.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const DEFAULT_HEADER_BAND_RATIO = 0.14;
const MIN_HEADER_BAND_RATIO = 0.04;
const MAX_HEADER_BAND_RATIO = 0.30;
const DEFAULT_Y_TOLERANCE = 0.025;
const DEFAULT_MIN_REPEAT_RATIO = 0.4;

const RE_DIGITS = /\b\d+\b/g;
const RE_MULTI_WS = /\s+/g;
const RE_EQUATION_SYMBOLS = /[=∑∫∏√≤≥≠≈±∓×÷∂∇∀∃∈∉⊂⊆∪∩→⇒⇔^\\]/;
const RE_GREEK = /[α-ωΑ-Ω]/;
const RE_SOFT_HYPHEN_END = /[\p{L}]{2,}[-‐\u00AD]$/u;
const RE_DOUBLE_HYPHEN_END = /--$/;
const RE_LOWER_START = /^\p{Ll}/u;
const RE_WORD_CHAR = /[\p{L}\p{N}_]/u;
const RE_LETTER = /\p{L}/u;
const RE_EQ_POSSIBLE = /[$<>+\-*/!∞·⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢ]/;
const RE_CODE_LINE_HINT = /\b(?:function|const|let|var|class|def|fn|pub|async|await|return|import|export|from|struct|impl|interface|package|if|else|for|while|switch|case|try|catch|SELECT|FROM|WHERE)\b|=>|===|!==|::|->|&&|\|\||#include|[{}();]|^\s*(?:\/\/|\/\*|\*\/|#\s)/;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function validWord(w) {
  if (!w || typeof w.text !== 'string' || w.text.length === 0) return false;
  const b = w.box;
  return (
    Array.isArray(b) &&
    b.length === 4 &&
    Number.isFinite(b[0]) &&
    Number.isFinite(b[1]) &&
    Number.isFinite(b[2]) &&
    Number.isFinite(b[3]) &&
    b[2] > 0 &&
    b[3] > 0
  );
}

function isSingleCodePoint(s) {
  const len = s.length;
  if (len === 1) return true;
  if (len === 2) {
    const c0 = s.charCodeAt(0);
    return c0 >= 0xd800 && c0 <= 0xdbff;
  }
  return false;
}

function codePointLength(s) {
  const len = s.length;
  let count = 0;
  for (let i = 0; i < len; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
      const c2 = s.charCodeAt(i + 1);
      if (c2 >= 0xdc00 && c2 <= 0xdfff) i++;
    }
    count++;
  }
  return count;
}

function spacedFast(word, next) {
  if (next.space === true) return true;
  const gap = next.x - (word.x + word.w);
  const h = word.h < next.h ? word.h : next.h;
  if (gap < h * 0.08) return false;
  if (gap < h * 0.5) {
    if (next.space === false && isSingleCodePoint(word.text) && isSingleCodePoint(next.text)) {
      return false;
    }
    if (
      gap < h * 0.22 &&
      isSingleCodePoint(word.text) &&
      isSingleCodePoint(next.text) &&
      (RE_LETTER.test(word.text) || RE_LETTER.test(next.text))
    ) {
      return false;
    }
  }
  return true;
}

function cloneWord(w) {
  const b = w.box;
  const x = b[0];
  const y = b[1];
  const width = b[2];
  const height = b[3];
  return {
    text: w.text,
    box: [x, y, width, height],
    x,
    y,
    w: width,
    h: height,
    cy: y + height * 0.5,
    link: w.link,
    space: w.space,
  };
}

function wrapWordNoBoxClone(w) {
  const b = w.box;
  const x = b[0];
  const y = b[1];
  const width = b[2];
  const height = b[3];
  return {
    text: w.text,
    x,
    y,
    w: width,
    h: height,
    cy: y + height * 0.5,
    space: w.space,
  };
}

function sameVisualLine(a, b) {
  const minH = a.h < b.h ? a.h : b.h;
  const tol = minH * 0.6;
  return Math.abs(a.cy - b.cy) < (tol > 4 ? tol : 4);
}

function groupWordsIntoLines(words) {
  const n = words.length;
  if (n === 0) return [];

  // Avoid copying & sorting if already sorted by (cy, x)
  let isSorted = true;
  for (let i = 1; i < n; i++) {
    const prev = words[i - 1];
    const cur = words[i];
    if (cur.cy < prev.cy || (cur.cy === prev.cy && cur.x < prev.x)) {
      isSorted = false;
      break;
    }
  }
  const sorted = isSorted ? words : words.slice().sort((a, b) => a.cy - b.cy || a.x - b.x);

  const lines = [];
  let activeStart = 0;

  for (let i = 0; i < n; i++) {
    const word = sorted[i];
    const wcy = word.cy;
    const wx = word.x;
    const wRight = wx + word.w;
    const wh = word.h;

    while (activeStart < lines.length) {
      const al = lines[activeStart];
      const maxTol = al.h * 0.6;
      if (wcy - al.cy >= (maxTol > 4 ? maxTol : 4)) {
        activeStart++;
      } else {
        break;
      }
    }

    let target = null;
    for (let k = activeStart; k < lines.length; k++) {
      const l = lines[k];
      const minH = l.h < wh ? l.h : wh;
      const tol = minH * 0.6;
      if (Math.abs(l.cy - wcy) >= (tol > 4 ? tol : 4)) continue;

      let overlaps = false;
      if (wx < l.maxRight && wRight > l.minLeft) {
        const lw = l.words;
        for (let j = 0; j < lw.length; j++) {
          const o = lw[j];
          if (o.x < wRight && wx < o.x + o.w) {
            overlaps = true;
            break;
          }
        }
      }
      if (!overlaps) {
        target = l;
        break;
      }
    }

    if (target) {
      const lw = target.words;
      const len = lw.length;
      lw.push(word);
      target.cy = (target.cy * len + wcy) / (len + 1);
      if (wh > target.h) target.h = wh;
      if (wx < target.minLeft) target.minLeft = wx;
      if (wRight > target.maxRight) target.maxRight = wRight;
    } else {
      lines.push({
        cy: wcy,
        h: wh,
        minLeft: wx,
        maxRight: wRight,
        words: [word],
      });
    }
  }

  let linesSorted = true;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lw = line.words;
    const lwLen = lw.length;
    let wordsSorted = true;
    let minY = lw[0].y;
    let maxRight = lw[0].x + lw[0].w;
    let maxBottom = lw[0].y + lw[0].h;
    for (let j = 1; j < lwLen; j++) {
      const w = lw[j];
      if (w.x < lw[j - 1].x) wordsSorted = false;
      if (w.y < minY) minY = w.y;
      const r = w.x + w.w;
      if (r > maxRight) maxRight = r;
      const b = w.y + w.h;
      if (b > maxBottom) maxBottom = b;
    }
    if (!wordsSorted) lw.sort((a, b) => a.x - b.x);
    line.x = lw[0].x;
    line.y = minY;
    line.right = maxRight;
    line.bottom = maxBottom;
    const h = maxBottom - minY;
    line.h = h > 1 ? h : 1;
    if (i > 0) {
      const prev = lines[i - 1];
      if (line.cy < prev.cy || (line.cy === prev.cy && line.x < prev.x)) {
        linesSorted = false;
      }
    }
  }

  if (!linesSorted) lines.sort((a, b) => a.cy - b.cy || a.x - b.x);
  return lines;
}

function joinLineWordsDefault(words) {
  const n = words.length;
  if (n === 0) return '';
  let out = words[0].text;
  for (let i = 1; i < n; i++) {
    const prev = words[i - 1];
    const cur = words[i];
    out += spacedFast(prev, cur) ? ' ' + cur.text : cur.text;
  }
  return out.trim();
}

function isAsciiWordCode(c) {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
}

function normalizeBandText(text) {
  const len = text.length;
  if (len === 0) return '';
  let out = '';
  let inWs = true;
  let i = 0;
  while (i < len) {
    const c = text.charCodeAt(i);
    if (c >= 128 && c !== 8212 && c !== 8211) {
      return text.replace(RE_DIGITS, '#').replace(RE_MULTI_WS, ' ').trim().toLowerCase();
    }
    if (c <= 32) {
      inWs = true;
      i++;
      continue;
    }
    if (out.length > 0 && inWs) out += ' ';
    inWs = false;
    if (c >= 48 && c <= 57 && (i === 0 || !isAsciiWordCode(text.charCodeAt(i - 1)))) {
      let j = i + 1;
      while (j < len) {
        const cj = text.charCodeAt(j);
        if (cj >= 48 && cj <= 57) j++;
        else break;
      }
      if (j === len || !isAsciiWordCode(text.charCodeAt(j))) {
        out += '#';
        i = j;
        continue;
      }
    }
    out += c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : text[i];
    i++;
  }
  return out;
}

function normalizeSlideLine(text) {
  const len = text.length;
  if (len === 0) return '';
  // Fast-path: joinLineWordsDefault already emits single-space-separated trimmed text
  let prevSpace = true;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i);
    if (c === 32) {
      if (prevSpace || i === len - 1) return text.replace(RE_MULTI_WS, ' ').trim();
      prevSpace = true;
    } else if (c < 32 || c === 160 || c >= 0x2000) {
      if (c < 32 || c === 160 || (c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff) {
        return text.replace(RE_MULTI_WS, ' ').trim();
      }
      prevSpace = false;
    } else {
      prevSpace = false;
    }
  }
  return text;
}

function medianInPlace(values) {
  const n = values.length;
  if (n === 0) return 0;
  if (n === 1) return values[0];
  if (n <= 24) {
    for (let i = 1; i < n; i++) {
      const v = values[i];
      let j = i - 1;
      while (j >= 0 && values[j] > v) {
        values[j + 1] = values[j];
        j--;
      }
      values[j + 1] = v;
    }
  } else {
    values.sort((a, b) => a - b);
  }
  const mid = n >> 1;
  return n & 1 ? values[mid] : (values[mid - 1] + values[mid]) * 0.5;
}

export function defaultReadingViewsState() {
  return {
    continuous: false,
    suppressHeaders: false,
    headerBandRatio: DEFAULT_HEADER_BAND_RATIO,
    groupSlideBuilds: false,
    expandedGroups: [],
    pinCodeActions: false,
    repairedTextLayer: false,
  };
}

export function normalizeReadingViewsState(raw) {
  const base = defaultReadingViewsState();
  if (!raw || typeof raw !== 'object') return base;
  const ratio = Number(raw.headerBandRatio);
  const expanded = Array.isArray(raw.expandedGroups)
    ? [...new Set(raw.expandedGroups.map((v) => String(v || '').trim()).filter(Boolean))]
    : [];
  return {
    continuous: Boolean(raw.continuous),
    suppressHeaders: Boolean(raw.suppressHeaders),
    headerBandRatio: Number.isFinite(ratio) ? clamp(ratio, MIN_HEADER_BAND_RATIO, MAX_HEADER_BAND_RATIO) : base.headerBandRatio,
    groupSlideBuilds: Boolean(raw.groupSlideBuilds),
    expandedGroups: expanded,
    pinCodeActions: Boolean(raw.pinCodeActions),
    repairedTextLayer: Boolean(raw.repairedTextLayer),
  };
}

/**
 * Detect repeated headers and footers across pages without mutating input words.
 */
export function detectRepeatedBands(pagesWords, pageSizes, opts = {}) {
  const count = Array.isArray(pagesWords) ? pagesWords.length : 0;
  const empty = () => ({ topInset: 0, bottomInset: 0, suppressedHeaders: [], suppressedFooters: [] });
  if (count === 0) return [];
  if (count < 2) return Array.from({ length: count }, empty);

  const ratio = clamp(
    Number.isFinite(Number(opts.headerBandRatio)) ? Number(opts.headerBandRatio) : DEFAULT_HEADER_BAND_RATIO,
    MIN_HEADER_BAND_RATIO,
    MAX_HEADER_BAND_RATIO
  );
  const yTolerance = Number.isFinite(Number(opts.yTolerance)) ? Number(opts.yTolerance) : DEFAULT_Y_TOLERANCE;
  const minRatio = Number.isFinite(Number(opts.minRatio)) ? Number(opts.minRatio) : DEFAULT_MIN_REPEAT_RATIO;
  const minPages = Math.max(2, Math.ceil(minRatio * count));

  const perPageTop = new Array(count);
  const perPageBottom = new Array(count);
  const perPageTopWords = new Array(count);
  const perPageBottomWords = new Array(count);
  const pageHeights = new Float64Array(count);
  const pageMinMiddleY = new Float64Array(count);
  const pageMaxMiddleBottom = new Float64Array(count);
  const pageHasMiddle = new Uint8Array(count);
  const topClusters = new Map();
  const bottomClusters = new Map();

  const addCandidate = (clusterMap, pageEntries, pageIndex, line, H) => {
    const rawText = joinLineWordsDefault(line.words);
    const normalized = normalizeBandText(rawText);
    if (!normalized) return;
    const yNorm = line.y / H;
    const entry = {
      text: rawText,
      normalized,
      yNorm,
      box: [line.x, line.y, line.right - line.x, line.bottom - line.y],
      repeated: false,
    };
    pageEntries.push(entry);

    let bucket = clusterMap.get(normalized);
    if (!bucket) {
      bucket = [];
      clusterMap.set(normalized, bucket);
    }
    let cluster = null;
    for (let i = 0; i < bucket.length; i++) {
      if (Math.abs(bucket[i].yNorm - yNorm) <= yTolerance) {
        cluster = bucket[i];
        break;
      }
    }
    if (!cluster) {
      cluster = { yNorm, entries: [], lastPage: -1, pageCount: 0 };
      bucket.push(cluster);
    }
    if (cluster.lastPage !== pageIndex) {
      cluster.lastPage = pageIndex;
      cluster.pageCount++;
      cluster.entries.push(entry);
      const n = cluster.pageCount;
      cluster.yNorm = (cluster.yNorm * (n - 1) + yNorm) / n;
    }
  };

  for (let p = 0; p < count; p++) {
    const sz = pageSizes?.[p];
    const H = sz && sz[1] !== undefined ? sz[1] : 792;
    pageHeights[p] = H;
    pageMinMiddleY[p] = Infinity;
    pageMaxMiddleBottom[p] = -Infinity;
    const topEntries = [];
    const bottomEntries = [];
    perPageTop[p] = topEntries;
    perPageBottom[p] = bottomEntries;

    const raw = pagesWords[p];
    if (!raw || raw.length === 0) continue;

    const topLimit = ratio * H;
    const bottomLimit = (1 - ratio) * H;
    const topWords = [];
    const bottomWords = [];
    let minMidY = Infinity;
    let maxMidBot = -Infinity;
    let hasMid = 0;

    for (let i = 0; i < raw.length; i++) {
      const w = raw[i];
      if (!validWord(w)) continue;
      const b = w.box;
      const y = b[1];
      const bot = y + b[3];
      const inTop = y < topLimit;
      const inBottom = bot > bottomLimit;
      if (inTop || inBottom) {
        const wrapped = wrapWordNoBoxClone(w);
        if (inTop) topWords.push(wrapped);
        if (inBottom) bottomWords.push(wrapped);
      } else {
        hasMid = 1;
        if (y < minMidY) minMidY = y;
        if (bot > maxMidBot) maxMidBot = bot;
      }
    }

    perPageTopWords[p] = topWords;
    perPageBottomWords[p] = bottomWords;
    pageMinMiddleY[p] = minMidY;
    pageMaxMiddleBottom[p] = maxMidBot;
    pageHasMiddle[p] = hasMid;

    if (topWords.length > 0) {
      const topLines = groupWordsIntoLines(topWords);
      for (let i = 0; i < topLines.length; i++) {
        addCandidate(topClusters, topEntries, p, topLines[i], H);
      }
    }
    if (bottomWords.length > 0) {
      const bottomLines = groupWordsIntoLines(bottomWords);
      for (let i = 0; i < bottomLines.length; i++) {
        addCandidate(bottomClusters, bottomEntries, p, bottomLines[i], H);
      }
    }
  }

  for (const bucket of topClusters.values()) {
    for (let i = 0; i < bucket.length; i++) {
      const c = bucket[i];
      if (c.pageCount >= minPages) {
        for (let j = 0; j < c.entries.length; j++) c.entries[j].repeated = true;
      }
    }
  }
  for (const bucket of bottomClusters.values()) {
    for (let i = 0; i < bucket.length; i++) {
      const c = bucket[i];
      if (c.pageCount >= minPages) {
        for (let j = 0; j < c.entries.length; j++) c.entries[j].repeated = true;
      }
    }
  }

  const results = new Array(count);
  for (let p = 0; p < count; p++) {
    const H = pageHeights[p];
    const topEntries = perPageTop[p];
    const bottomEntries = perPageBottom[p];

    const suppressedHeaders = [];
    let maxHeaderBottom = -Infinity;
    for (let i = 0; i < topEntries.length; i++) {
      const e = topEntries[i];
      if (e.repeated) {
        const b = e.box;
        suppressedHeaders.push({ text: e.text, normalized: e.normalized, box: [b[0], b[1], b[2], b[3]] });
        const bot = b[1] + b[3];
        if (bot > maxHeaderBottom) maxHeaderBottom = bot;
      }
    }

    const suppressedFooters = [];
    let minFooterY = Infinity;
    for (let i = 0; i < bottomEntries.length; i++) {
      const e = bottomEntries[i];
      if (e.repeated) {
        const b = e.box;
        suppressedFooters.push({ text: e.text, normalized: e.normalized, box: [b[0], b[1], b[2], b[3]] });
        if (b[1] < minFooterY) minFooterY = b[1];
      }
    }

    const hasHeaders = suppressedHeaders.length > 0;
    const hasFooters = suppressedFooters.length > 0;

    if (!hasHeaders && !hasFooters) {
      results[p] = { topInset: 0, bottomInset: 0, suppressedHeaders, suppressedFooters };
      continue;
    }

    let minBodyY = Infinity;
    let maxBodyBottom = -Infinity;
    let hasBody = false;
    const hLen = suppressedHeaders.length;
    const fLen = suppressedFooters.length;

    const midClear =
      (!hasHeaders || pageMinMiddleY[p] >= maxHeaderBottom) &&
      (!hasFooters || pageMaxMiddleBottom[p] <= minFooterY);

    if (midClear) {
      if (pageHasMiddle[p]) {
        hasBody = true;
        minBodyY = pageMinMiddleY[p];
        maxBodyBottom = pageMaxMiddleBottom[p];
      }
      // Only check the small topWords and bottomWords arrays collected in Pass 1
      const checkBandWords = (bandWords) => {
        if (!bandWords) return;
        for (let i = 0; i < bandWords.length; i++) {
          const w = bandWords[i];
          const wx = w.x, wy = w.y, wr = wx + w.w, wb = wy + w.h;
          let suppressed = false;
          for (let k = 0; k < hLen; k++) {
            const hb = suppressedHeaders[k].box;
            if (wr > hb[0] && wx < hb[0] + hb[2] && wb > hb[1] && wy < hb[1] + hb[3]) {
              suppressed = true;
              break;
            }
          }
          if (!suppressed) {
            for (let k = 0; k < fLen; k++) {
              const fb = suppressedFooters[k].box;
              if (wr > fb[0] && wx < fb[0] + fb[2] && wb > fb[1] && wy < fb[1] + fb[3]) {
                suppressed = true;
                break;
              }
            }
          }
          if (!suppressed) {
            hasBody = true;
            if (wy < minBodyY) minBodyY = wy;
            if (wb > maxBodyBottom) maxBodyBottom = wb;
          }
        }
      };
      checkBandWords(perPageTopWords[p]);
      checkBandWords(perPageBottomWords[p]);
    } else {
      const raw = pagesWords[p];
      if (raw) {
        for (let i = 0; i < raw.length; i++) {
          const w = raw[i];
          if (!validWord(w)) continue;
          const b = w.box;
          const wx = b[0], wy = b[1], wr = wx + b[2], wb = wy + b[3];
          let suppressed = false;
          for (let k = 0; k < hLen; k++) {
            const hb = suppressedHeaders[k].box;
            if (wr > hb[0] && wx < hb[0] + hb[2] && wb > hb[1] && wy < hb[1] + hb[3]) {
              suppressed = true;
              break;
            }
          }
          if (!suppressed) {
            for (let k = 0; k < fLen; k++) {
              const fb = suppressedFooters[k].box;
              if (wr > fb[0] && wx < fb[0] + fb[2] && wb > fb[1] && wy < fb[1] + fb[3]) {
                suppressed = true;
                break;
              }
            }
          }
          if (!suppressed) {
            hasBody = true;
            if (wy < minBodyY) minBodyY = wy;
            if (wb > maxBodyBottom) maxBodyBottom = wb;
          }
        }
      }
    }
    if (!hasBody) {
      minBodyY = H;
      maxBodyBottom = 0;
    }

    let topInset = 0;
    if (hasHeaders) {
      const desired = Math.min(ratio * H, maxHeaderBottom + 2);
      topInset = minBodyY > maxHeaderBottom ? Math.min(desired, (maxHeaderBottom + minBodyY) * 0.5) : maxHeaderBottom;
      if (topInset < 0) topInset = 0;
    }

    let bottomInset = 0;
    if (hasFooters) {
      const desired = Math.min(ratio * H, H - minFooterY + 2);
      const safeFloor = maxBodyBottom < minFooterY ? H - (maxBodyBottom + minFooterY) * 0.5 : H - minFooterY;
      bottomInset = Math.min(desired, safeFloor);
      if (bottomInset < 0) bottomInset = 0;
    }

    results[p] = { topInset, bottomInset, suppressedHeaders, suppressedFooters };
  }
  return results;
}

function boxOverlapsAny(wx, wy, wr, wb, boxes) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i].box;
    if (wr > b[0] && wx < b[0] + b[2] && wb > b[1] && wy < b[1] + b[3]) {
      return true;
    }
  }
  return false;
}

/**
 * Group consecutive cumulative slide builds while rejecting slides with any mutated lines.
 */
export function groupSlideBuilds(pagesWords, pageSizes, opts = {}) {
  const count = Array.isArray(pagesWords) ? pagesWords.length : 0;
  const groups = [];
  const hiddenPages = new Set();
  const groupByFinalPage = new Map();
  if (count < 2) return { groups, hiddenPages, groupByFinalPage };

  const bands = opts.bands || detectRepeatedBands(pagesWords, pageSizes, opts);
  const pageLines = new Array(count);

  for (let p = 0; p < count; p++) {
    const raw = pagesWords[p];
    if (!raw || raw.length === 0) {
      pageLines[p] = [];
      continue;
    }
    const band = bands[p];
    const headers = band ? band.suppressedHeaders : null;
    const footers = band ? band.suppressedFooters : null;
    const hasHeaders = headers && headers.length > 0;
    const hasFooters = footers && footers.length > 0;

    const words = [];
    for (let i = 0; i < raw.length; i++) {
      const w = raw[i];
      if (!validWord(w)) continue;
      const b = w.box;
      const wx = b[0], wy = b[1], ww = b[2], wh = b[3];
      if (hasHeaders && boxOverlapsAny(wx, wy, wx + ww, wy + wh, headers)) continue;
      if (hasFooters && boxOverlapsAny(wx, wy, wx + ww, wy + wh, footers)) continue;
      words.push({
        text: w.text,
        x: wx,
        y: wy,
        w: ww,
        h: wh,
        cy: wy + wh * 0.5,
        space: w.space,
      });
    }

    const grouped = groupWordsIntoLines(words);
    const lines = [];
    for (let i = 0; i < grouped.length; i++) {
      const s = normalizeSlideLine(joinLineWordsDefault(grouped[i].words));
      if (s) lines.push(s);
    }
    pageLines[p] = lines;
  }

  const isBuildStep = (linesA, linesB) => {
    if (!linesA.length || linesB.length <= linesA.length) return false;
    let i = 0;
    let j = 0;
    while (i < linesA.length && j < linesB.length) {
      if (linesA[i] === linesB[j]) i++;
      j++;
    }
    const matched = i;
    const removed = linesA.length - matched;
    const added = linesB.length - matched;
    const retention = matched / linesA.length;
    // Strict cumulative build: zero mutated/removed lines, >= 92% retention, at least 1 added line.
    return removed === 0 && retention >= 0.92 && added >= 1;
  };

  let p = 0;
  while (p < count - 1) {
    if (!isBuildStep(pageLines[p], pageLines[p + 1])) {
      p++;
      continue;
    }
    const start = p;
    let end = p + 1;
    while (end < count - 1 && isBuildStep(pageLines[end], pageLines[end + 1])) {
      end++;
    }
    const pages = [];
    for (let k = start; k <= end; k++) pages.push(k);
    const group = {
      id: `build-${start}-${end}`,
      pages,
      finalPage: end,
      stepCount: pages.length,
    };
    groups.push(group);
    groupByFinalPage.set(end, group);
    for (let k = start; k < end; k++) hiddenPages.add(k);
    p = end + 1;
  }

  return { groups, hiddenPages, groupByFinalPage };
}

function isEquationLine(text) {
  if (!text) return false;
  if (RE_EQUATION_SYMBOLS.test(text) || RE_GREEK.test(text)) return true;
  if (!RE_EQ_POSSIBLE.test(text)) return false;
  return classifySelection(text).kind === 'equation';
}

function isCodeLine(text) {
  if (!text) return false;
  if (RE_CODE_LINE_HINT.test(text)) return true;
  return classifySelection(text).kind === 'code';
}

function isFullWidthBannerLine(line, pageWidth) {
  const span = line.right - line.x;
  if (span <= pageWidth * 0.65) return false;
  let maxGap = 0;
  const lw = line.words;
  for (let i = 0; i < lw.length - 1; i++) {
    const gap = lw[i + 1].x - (lw[i].x + lw[i].w);
    if (gap > maxGap) maxGap = gap;
  }
  const thresh = pageWidth * 0.05;
  const hThresh = line.h * 2.5;
  return maxGap < (thresh > hThresh ? thresh : hThresh);
}

function detectTwoColumnGutter(rawLines, pageWidth) {
  if (!rawLines.length || !Number.isFinite(pageWidth) || pageWidth <= 0) return null;
  const maxBodyWordW = pageWidth * 0.55;
  const bins = 100;
  const counts = new Int32Array(bins);
  const invW = bins / pageWidth;
  let bodyCount = 0;
  const isBanner = new Uint8Array(rawLines.length);

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (isFullWidthBannerLine(line, pageWidth)) {
      isBanner[i] = 1;
      continue;
    }
    const lw = line.words;
    for (let j = 0; j < lw.length; j++) {
      const w = lw[j];
      if (w.w < maxBodyWordW) {
        bodyCount++;
        const startBin = clamp((w.x * invW) | 0, 0, bins - 1);
        const endBin = clamp(((w.x + w.w) * invW) | 0, 0, bins - 1);
        for (let b = startBin; b <= endBin; b++) counts[b]++;
      }
    }
  }
  if (bodyCount < 4) return null;

  const lo = Math.floor(bins * 0.35);
  const hi = Math.ceil(bins * 0.65);
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  for (let b = lo; b <= hi; b++) {
    if (counts[b] === 0) {
      if (curStart === -1) curStart = b;
      const len = b - curStart + 1;
      if (len > bestLen) {
        bestLen = len;
        bestStart = curStart;
      }
    } else {
      curStart = -1;
    }
  }

  if (bestLen < 2) return null; // at least 2% of page width
  const gutterLeft = (bestStart / bins) * pageWidth;
  const gutterRight = ((bestStart + bestLen) / bins) * pageWidth;
  const gutterCenter = (gutterLeft + gutterRight) * 0.5;

  // Verify both columns have >= 2 lines and vertical overlap directly from rawLines
  let leftLineCount = 0;
  let rightLineCount = 0;
  let leftTop = Infinity;
  let leftBottom = -Infinity;
  let rightTop = Infinity;
  let rightBottom = -Infinity;

  for (let i = 0; i < rawLines.length; i++) {
    if (isBanner[i]) continue;
    const lw = rawLines[i].words;
    let hasLeft = false;
    let hasRight = false;
    for (let j = 0; j < lw.length; j++) {
      const w = lw[j];
      if (w.w >= maxBodyWordW) continue;
      if (w.x + w.w <= gutterRight) {
        hasLeft = true;
        if (w.y < leftTop) leftTop = w.y;
        const bot = w.y + w.h;
        if (bot > leftBottom) leftBottom = bot;
      }
      if (w.x >= gutterLeft) {
        hasRight = true;
        if (w.y < rightTop) rightTop = w.y;
        const bot = w.y + w.h;
        if (bot > rightBottom) rightBottom = bot;
      }
    }
    if (hasLeft) leftLineCount++;
    if (hasRight) rightLineCount++;
  }

  if (leftLineCount < 2 || rightLineCount < 2) return null;
  const overlapY = Math.min(leftBottom, rightBottom) - Math.max(leftTop, rightTop);
  if (overlapY <= 0) return null;

  return { gutterLeft, gutterRight, gutterCenter, isBanner };
}

function makeSubLine(words, column) {
  let cySum = 0;
  let minY = words[0].y;
  let maxRight = words[0].x + words[0].w;
  let maxBottom = words[0].y + words[0].h;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cySum += w.cy;
    if (w.y < minY) minY = w.y;
    const r = w.x + w.w;
    if (r > maxRight) maxRight = r;
    const b = w.y + w.h;
    if (b > maxBottom) maxBottom = b;
  }
  const h = maxBottom - minY;
  return {
    cy: cySum / words.length,
    h: h > 1 ? h : 1,
    x: words[0].x,
    y: minY,
    right: maxRight,
    bottom: maxBottom,
    words,
    column,
  };
}

function buildOrderedLines(words, pageWidth) {
  const rawLines = groupWordsIntoLines(words);
  const gutter = detectTwoColumnGutter(rawLines, pageWidth);
  if (!gutter) {
    for (let i = 0; i < rawLines.length; i++) rawLines[i].column = 0;
    return { columns: 1, lines: rawLines };
  }

  const { gutterLeft, gutterRight, gutterCenter, isBanner } = gutter;
  const ordered = [];
  let leftBand = [];
  let rightBand = [];

  const flushBand = () => {
    if (leftBand.length) {
      for (let i = 0; i < leftBand.length; i++) ordered.push(leftBand[i]);
      leftBand = [];
    }
    if (rightBand.length) {
      for (let i = 0; i < rightBand.length; i++) ordered.push(rightBand[i]);
      rightBand = [];
    }
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const lw = line.words;
    let banner = isBanner[i] === 1;
    if (!banner) {
      for (let j = 0; j < lw.length; j++) {
        const w = lw[j];
        if (w.x < gutterLeft && w.x + w.w > gutterRight) {
          banner = true;
          break;
        }
      }
    }
    if (banner) {
      flushBand();
      line.column = -1;
      ordered.push(line);
      continue;
    }

    let leftWords = null;
    let rightWords = null;
    for (let j = 0; j < lw.length; j++) {
      const w = lw[j];
      if (w.x + w.w * 0.5 < gutterCenter) {
        if (!leftWords) leftWords = [];
        leftWords.push(w);
      } else {
        if (!rightWords) rightWords = [];
        rightWords.push(w);
      }
    }
    if (leftWords) leftBand.push(makeSubLine(leftWords, 0));
    if (rightWords) rightBand.push(makeSubLine(rightWords, 1));
  }
  flushBand();

  return { columns: 2, lines: ordered };
}

function repairLineSpacing(line) {
  const words = line.words;
  const n = words.length;
  const rawText = joinLineWordsDefault(words);
  let spacingFixes = 0;

  if (isEquationLine(rawText)) {
    const spacesAfter = new Array(n);
    for (let i = 0; i < n; i++) {
      spacesAfter[i] = i + 1 < n ? spacedFast(words[i], words[i + 1]) : false;
    }
    line.spacesAfter = spacesAfter;
    line.text = rawText;
    line.equation = true;
    line.spacingFixes = 0;
    return line;
  }

  const charWidths = [];
  const charCounts = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const w = words[i];
    const cLen = codePointLength(w.text) || 1;
    charCounts[i] = cLen;
    const cw = w.w / cLen;
    if (Number.isFinite(cw) && cw > 0) charWidths.push(cw);
  }
  const medCharW = medianInPlace(charWidths) || Math.max(4, line.h * 0.5);
  const thr025 = medCharW * 0.25;
  const thr032 = medCharW * 0.32;
  const thr045 = medCharW * 0.45;
  const thr075 = medCharW * 0.75;

  const spacesAfter = new Array(n);
  let out = '';
  for (let i = 0; i < n; i++) {
    const cur = words[i];
    out += cur.text;
    if (i + 1 === n) {
      spacesAfter[i] = false;
      break;
    }
    const next = words[i + 1];
    const defaultSpace = spacedFast(cur, next);
    const gap = next.x - (cur.x + cur.w);
    const curChars = charCounts[i];
    const nextChars = charCounts[i + 1];
    let shouldSpace = defaultSpace;

    if (gap < thr025 && RE_WORD_CHAR.test(cur.text.slice(-1)) && RE_WORD_CHAR.test(next.text[0])) {
      // Over-split word fragments touching each other
      shouldSpace = false;
    } else if (curChars === 1 && nextChars === 1 && gap < thr045 && RE_WORD_CHAR.test(cur.text) && RE_WORD_CHAR.test(next.text)) {
      // Letter-by-letter glyph run within one word
      shouldSpace = false;
    } else if (gap >= thr032 && (curChars > 1 || nextChars > 1 || gap >= thr075)) {
      // Collapsed gap between distinct words
      shouldSpace = true;
    }

    if (shouldSpace !== defaultSpace) {
      spacingFixes++;
      next.space = shouldSpace;
    }
    spacesAfter[i] = shouldSpace;
    if (shouldSpace) out += ' ';
  }

  line.spacesAfter = spacesAfter;
  line.text = out.trim();
  line.equation = false;
  line.spacingFixes = spacingFixes;
  return line;
}

function sameTextLayerLine(a, b) {
  const minH = a.h < b.h ? a.h : b.h;
  return Math.abs(a.cy - b.cy) < minH * 0.6;
}

function computeOriginalText(safeWords) {
  const n = safeWords.length;
  if (n === 0) return '';

  // Exact equivalent of text-layer.js once() using flat array buckets (zero Map overhead)
  const printed = [];
  const BUCKET_LIMIT = 4096;
  const buckets = new Array(256);
  let overflow = null;
  for (let i = 0; i < n; i++) {
    const w = safeWords[i];
    const wx = w.x, wy = w.y, ww = w.w, wh = w.h;
    const wRight = wx + ww, wBottom = wy + wh, wArea = ww * wh;
    const c = Math.round(w.cy / (wh > 4 ? wh : 4));
    let dup = false;
    for (let d = -1; d <= 1 && !dup; d++) {
      const idx = c + d;
      const bucket = idx >= 0 && idx < BUCKET_LIMIT ? buckets[idx] : overflow?.get(idx);
      if (!bucket) continue;
      for (let j = 0; j < bucket.length; j++) {
        const o = bucket[j];
        if (o.text !== w.text) continue;
        const ow = (wRight < o.x + o.w ? wRight : o.x + o.w) - (wx > o.x ? wx : o.x);
        if (ow <= 0) continue;
        const oh = (wBottom < o.y + o.h ? wBottom : o.y + o.h) - (wy > o.y ? wy : o.y);
        if (oh <= 0) continue;
        const oArea = o.w * o.h;
        if (ow * oh > (wArea < oArea ? wArea : oArea) * 0.5) {
          dup = true;
          break;
        }
      }
    }
    if (dup) continue;
    printed.push(w);
    if (c >= 0 && c < BUCKET_LIMIT) {
      let bucket = buckets[c];
      if (!bucket) {
        bucket = [];
        buckets[c] = bucket;
      }
      bucket.push(w);
    } else {
      if (!overflow) overflow = new Map();
      let bucket = overflow.get(c);
      if (!bucket) {
        bucket = [];
        overflow.set(c, bucket);
      }
      bucket.push(w);
    }
  }

  // Exact equivalent of text-layer.js byStream()
  const runs = [];
  let back = 0;
  const pn = printed.length;
  for (let i = 0; i < pn; i++) {
    const word = printed[i];
    const run = runs.length > 0 ? runs[runs.length - 1] : null;
    const last = run ? run.words[run.words.length - 1] : null;
    if (last && sameTextLayerLine(last, word) && word.x >= last.x + last.w * 0.5 - word.h * 0.3) {
      const len = run.words.length;
      run.words.push(word);
      run.cy = (run.cy * len + word.cy) / (len + 1);
      if (word.h > run.h) run.h = word.h;
      continue;
    }
    if (last && sameTextLayerLine(last, word) && word.x < last.x) back++;
    runs.push({ cy: word.cy, h: word.h, words: [word] });
  }

  let lines;
  const maxBack = pn * 0.1 > 2 ? pn * 0.1 : 2;
  if (back <= maxBack) {
    lines = runs;
  } else {
    // Exact equivalent of text-layer.js byPlace() with O(N) sliding window
    const sorted = printed.slice().sort((a, b) => a.cy - b.cy);
    lines = [];
    let activeStart = 0;
    for (let i = 0; i < pn; i++) {
      const word = sorted[i];
      const wcy = word.cy, wx = word.x, wRight = wx + word.w, wh = word.h;
      while (activeStart < lines.length && wcy - lines[activeStart].cy >= lines[activeStart].h * 0.6) {
        activeStart++;
      }
      let target = null;
      for (let k = activeStart; k < lines.length; k++) {
        const l = lines[k];
        if (!sameTextLayerLine(l, word)) continue;
        let overlaps = false;
        if (wx < l.maxRight && wRight > l.minLeft) {
          const lw = l.words;
          for (let j = 0; j < lw.length; j++) {
            const o = lw[j];
            if (o.x < wRight && wx < o.x + o.w) {
              overlaps = true;
              break;
            }
          }
        }
        if (!overlaps) {
          target = l;
          break;
        }
      }
      if (target) {
        const len = target.words.length;
        target.words.push(word);
        target.cy = (target.cy * len + wcy) / (len + 1);
        if (wh > target.h) target.h = wh;
        if (wx < target.minLeft) target.minLeft = wx;
        if (wRight > target.maxRight) target.maxRight = wRight;
      } else {
        lines.push({ cy: wcy, h: wh, minLeft: wx, maxRight: wRight, words: [word] });
      }
    }
    for (let i = 0; i < lines.length; i++) {
      const lw = lines[i].words;
      if (lw.length > 1) lw.sort((a, b) => a.x - b.x);
    }
    lines.sort((a, b) => a.cy - b.cy);
  }

  const parts = [];
  for (let i = 0; i < lines.length; i++) {
    const s = joinLineWordsDefault(lines[i].words);
    if (s) parts.push(s);
  }
  return parts.join('\n');
}

/**
 * Build a separate, reviewable repaired text layer for a page without mutating input words.
 */
export function repairPageText(words, size, opts = {}) {
  const [W = 612, H = 792] = Array.isArray(size) && size.length >= 2 ? size : [612, 792];
  const safeWords = [];
  const links = [];
  if (Array.isArray(words)) {
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!validWord(w)) continue;
      const cloned = cloneWord(w);
      safeWords.push(cloned);
      if (linkAllowed(cloned.link)) {
        links.push({ text: cloned.text, link: cloned.link, box: [...cloned.box] });
      }
    }
  }

  const originalText = computeOriginalText(safeWords);

  if (!safeWords.length) {
    return {
      lines: [],
      text: '',
      originalText,
      stats: { columns: 1, hyphens: 0, spacing: 0, changed: false },
      links,
    };
  }

  const { columns, lines: orderedLines } = buildOrderedLines(safeWords, W);

  let spacing = 0;
  for (let i = 0; i < orderedLines.length; i++) {
    const fixed = repairLineSpacing(orderedLines[i]);
    spacing += fixed.spacingFixes;
  }
  const repairedLines = orderedLines;

  // Hyphenation repair within same column (skip equations and code)
  let hyphens = 0;
  for (let i = 0; i < repairedLines.length - 1; i++) {
    const cur = repairedLines[i];
    const next = repairedLines[i + 1];
    if (cur.column !== next.column) continue;
    if (cur.equation || next.equation) continue;

    const lastWord = cur.words[cur.words.length - 1];
    const firstNext = next.words[0];
    if (!lastWord || !firstNext) continue;

    // Fast-reject lines not ending with -, ‐, or soft hyphen (\u00AD) before calling isCodeLine
    const lt = lastWord.text;
    const lastCode = lt.charCodeAt(lt.length - 1);
    if (lastCode !== 45 && lastCode !== 0x2010 && lastCode !== 0x00ad) continue;

    const verticalGap = next.y - cur.bottom;
    const maxH = cur.h > next.h ? cur.h : next.h;
    if (verticalGap > maxH * 1.8) continue;

    if (
      !RE_DOUBLE_HYPHEN_END.test(lt) &&
      RE_SOFT_HYPHEN_END.test(lt) &&
      RE_LOWER_START.test(firstNext.text) &&
      !isCodeLine(cur.text) &&
      !isCodeLine(next.text)
    ) {
      lastWord.repairedText = lt.slice(0, -1);
      lastWord.joinNextLine = true;
      cur.hyphenJoined = true;
      hyphens++;
    }
  }

  // Assemble repaired text
  let text = '';
  for (let i = 0; i < repairedLines.length; i++) {
    const line = repairedLines[i];
    let lineStr = '';
    const lw = line.words;
    const sa = line.spacesAfter;
    for (let j = 0; j < lw.length; j++) {
      const w = lw[j];
      lineStr += w.repairedText !== undefined ? w.repairedText : w.text;
      if (sa[j]) lineStr += ' ';
    }
    line.repairedLineText = lineStr.trim();
    if (i > 0) {
      text += repairedLines[i - 1].hyphenJoined ? '' : '\n';
    }
    text += line.repairedLineText;
  }

  const changed = text !== originalText || columns > 1 || hyphens > 0 || spacing > 0;
  return {
    lines: repairedLines,
    text,
    originalText,
    stats: { columns, hyphens, spacing, changed },
    links,
    size: [W, H],
  };
}

function normalizeLineForBlocks(line) {
  if (!line) return null;
  const words = Array.isArray(line.words) ? line.words : [];
  const text = typeof line.text === 'string'
    ? line.text
    : typeof line.repairedLineText === 'string'
      ? line.repairedLineText
      : joinLineWordsDefault(words);
  if (!text || !text.trim()) return null;

  let x = line.x;
  let y = line.y;
  let right = line.right;
  let bottom = line.bottom;
  if (!Number.isFinite(x) && words.length) x = Math.min(...words.map((w) => (Array.isArray(w.box) ? w.box[0] : w.x)));
  if (!Number.isFinite(y) && words.length) y = Math.min(...words.map((w) => (Array.isArray(w.box) ? w.box[1] : w.y)));
  if (!Number.isFinite(right) && words.length) right = Math.max(...words.map((w) => (Array.isArray(w.box) ? w.box[0] + w.box[2] : w.x + w.w)));
  if (!Number.isFinite(bottom) && words.length) bottom = Math.max(...words.map((w) => (Array.isArray(w.box) ? w.box[1] + w.box[3] : w.y + w.h)));
  if (![x, y, right, bottom].every(Number.isFinite)) return null;
  return {
    text: text.trim(),
    x,
    y,
    right,
    bottom,
    h: Math.max(1, bottom - y),
    column: line.column ?? 0,
  };
}

/**
 * Detect long code regions on a page for sticky code action toolbars.
 */
export function detectCodeRegions(lines, size) {
  const [, H = 792] = Array.isArray(size) && size.length >= 2 ? size : [612, 792];
  const normLines = (Array.isArray(lines) ? lines : []).map(normalizeLineForBlocks).filter(Boolean);
  if (!normLines.length) return [];

  // Partition into contiguous vertical blocks
  const blocks = [];
  let current = null;
  for (const line of normLines) {
    const canJoin =
      current &&
      current.column === line.column &&
      line.y - current.bottom <= Math.max(current.lastH, line.h) * 2.2;
    if (canJoin) {
      current.lines.push(line);
      current.x = Math.min(current.x, line.x);
      current.y = Math.min(current.y, line.y);
      current.right = Math.max(current.right, line.right);
      current.bottom = Math.max(current.bottom, line.bottom);
      current.lastH = line.h;
    } else {
      current = {
        column: line.column,
        lines: [line],
        x: line.x,
        y: line.y,
        right: line.right,
        bottom: line.bottom,
        lastH: line.h,
      };
      blocks.push(current);
    }
  }

  const regions = [];
  const minRegionH = 0.18 * H;
  const evaluateBlock = (blockLines) => {
    const lineCount = blockLines.length;
    if (!lineCount) return false;
    let x = blockLines[0].x;
    let y = blockLines[0].y;
    let right = blockLines[0].right;
    let bottom = blockLines[0].bottom;
    for (let i = 1; i < lineCount; i++) {
      const l = blockLines[i];
      if (l.x < x) x = l.x;
      if (l.y < y) y = l.y;
      if (l.right > right) right = l.right;
      if (l.bottom > bottom) bottom = l.bottom;
    }
    const h = bottom - y > 1 ? bottom - y : 1;
    if (lineCount < 6 && h < minRegionH) return false;

    const parts = new Array(lineCount);
    for (let i = 0; i < lineCount; i++) parts[i] = blockLines[i].text;
    const text = parts.join('\n');
    const classification = classifySelection(text);
    if (classification.kind !== 'code') return false;
    const w = right - x > 1 ? right - x : 1;
    regions.push({
      rect: [x, y, w, h],
      text,
      classification,
      lineCount,
    });
    return true;
  };

  for (const block of blocks) {
    if (evaluateBlock(block.lines)) continue;
    // If a vertical block mixes prose and code, extract contiguous code-like sub-runs.
    let run = [];
    for (const line of block.lines) {
      if (RE_CODE_LINE_HINT.test(line.text)) {
        run.push(line);
      } else {
        if (run.length >= 2) evaluateBlock(run);
        run = [];
      }
    }
    if (run.length >= 2) evaluateBlock(run);
  }

  return regions;
}

function buildRepairedSvgLayer(repaired, size) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('text-layer', 'rv-repaired-layer');
  svg.setAttribute('viewBox', `0 0 ${size.join(' ')}`);

  for (const line of repaired.lines) {
    const textEl = document.createElementNS(SVG_NS, 'text');
    textEl.dataset.cy = String(line.cy);
    textEl.dataset.h = String(line.h);
    textEl.dataset.x = String(line.x);
    textEl.dataset.right = String(line.right);
    line.words.forEach((word, i) => {
      const next = line.words[i + 1];
      const span = document.createElementNS(SVG_NS, 'tspan');
      const textLen = Math.max(1, (next ? next.x : word.x + word.w) - word.x);
      span.setAttribute('x', String(word.x));
      span.setAttribute('y', String(word.y + word.h * 0.82));
      span.setAttribute('font-size', String(word.h));
      span.setAttribute('textLength', String(textLen));
      span.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      const content = word.repairedText ?? word.text;
      span.textContent = line.spacesAfter[i] ? `${content} ` : content;
      textEl.append(span);
    });
    svg.append(textEl);

    for (const word of line.words) {
      if (!linkAllowed(word.link)) continue;
      const a = document.createElementNS(SVG_NS, 'a');
      a.classList.add('ink-link');
      a.setAttribute('href', word.link);
      if (/^https?:/.test(word.link)) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
      const title = document.createElementNS(SVG_NS, 'title');
      title.textContent = word.link.startsWith('notecomplete:') ? word.text : word.link;
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(word.x));
      rect.setAttribute('y', String(word.y));
      rect.setAttribute('width', String(word.w));
      rect.setAttribute('height', String(word.h));
      a.append(title, rect);
      svg.append(a);
    }
  }

  return svg;
}

/**
 * Reading views controller for the reader UI.
 */
export function createReadingViews(host = {}) {
  let state = defaultReadingViewsState();
  let currentFp = '';
  let bandsCache = null;
  let buildsCache = null;
  let analyzing = null;
  const pagePayloads = new Map(); // pageIndex -> { words, size, lines }
  const revertedPages = new Set(); // pages where user clicked Revert on repaired layer

  const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
  const storeKey = (fp = currentFp) => (fp ? `reading-views:${fp}` : '');

  function syncDialogUi() {
    const setCheck = (id, val) => {
      const el = $(id);
      if (el) el.checked = Boolean(val);
    };
    setCheck('rvContinuous', state.continuous);
    setCheck('rvSuppressHeaders', state.suppressHeaders);
    setCheck('rvGroupSlideBuilds', state.groupSlideBuilds);
    setCheck('rvPinCodeActions', state.pinCodeActions);
    setCheck('rvRepairedTextLayer', state.repairedTextLayer);

    const statusEl = $('rvStatus');
    if (statusEl) {
      const active = [];
      if (state.continuous) active.push('Continuous');
      if (state.suppressHeaders) {
        const suppressedCount = (bandsCache || []).filter((b) => b.topInset > 0 || b.bottomInset > 0).length;
        active.push(suppressedCount ? `Headers/footers (${suppressedCount}p)` : 'Headers/footers');
      }
      if (state.groupSlideBuilds) {
        const gCount = buildsCache?.groups?.length || 0;
        active.push(gCount ? `Slide builds (${gCount})` : 'Slide builds');
      }
      if (state.pinCodeActions) active.push('Code actions');
      if (state.repairedTextLayer) active.push('Repaired text');
      statusEl.textContent = active.length
        ? `Active: ${active.join(' · ')}. Source bytes are never modified.`
        : 'All reading view enhancements are off. Source bytes are never modified.';
    }
  }

  async function persist() {
    const key = storeKey();
    if (!key || !host.library?.store?.set) return;
    await host.library.store.set('settings', key, state).catch(() => {});
  }

  async function ensureDocumentAnalysis() {
    if (!state.suppressHeaders && !state.groupSlideBuilds) return;
    if (bandsCache && (!state.groupSlideBuilds || buildsCache)) return;
    if (analyzing) return analyzing;
    analyzing = (async () => {
      const panels = host.panels?.() || [];
      const count = host.documentInfo?.()?.pages || panels.length;
      if (count < 2) {
        bandsCache = [];
        buildsCache = { groups: [], hiddenPages: new Set(), groupByFinalPage: new Map() };
        return;
      }
      const pagesWords = [];
      const pageSizes = [];
      for (let i = 0; i < count; i++) {
        const cached = pagePayloads.get(i);
        if (cached) {
          pagesWords.push(cached.words);
          pageSizes.push(cached.size);
        } else if (host.getPageWords) {
          const res = await host.getPageWords(i).catch(() => null);
          pagesWords.push(res?.words || []);
          pageSizes.push(res?.size || panels[i]?.size || [612, 792]);
        } else {
          pagesWords.push([]);
          pageSizes.push(panels[i]?.size || [612, 792]);
        }
      }
      bandsCache = detectRepeatedBands(pagesWords, pageSizes, { headerBandRatio: state.headerBandRatio });
      if (state.groupSlideBuilds) {
        buildsCache = groupSlideBuilds(pagesWords, pageSizes, {
          headerBandRatio: state.headerBandRatio,
          bands: bandsCache,
        });
      }
    })().finally(() => {
      analyzing = null;
    });
    return analyzing;
  }

  function clearCodeRegions(p) {
    if (!p?.el) return;
    for (const el of p.el.querySelectorAll(':scope > .rv-code-region')) el.remove();
  }

  function clearRepairedLayer(p) {
    if (!p?.el) return;
    p.el.querySelector(':scope > .rv-repaired-layer')?.remove();
    p.el.querySelector(':scope > .rv-review-bar')?.remove();
    p.textLayer?.classList?.remove('rv-raw-hidden');
  }

  function mountCodeRegions(p, payload) {
    clearCodeRegions(p);
    if (!state.pinCodeActions || !p?.el || !payload?.lines?.length) return;
    const [W = 612, H = 792] = payload.size || p.size || [612, 792];
    const regions = detectCodeRegions(payload.lines, [W, H]);
    for (const region of regions) {
      const [x, y, w, h] = region.rect;
      const box = document.createElement('div');
      box.className = 'rv-code-region';
      box.style.left = `${clamp((x / W) * 100, 0, 100)}%`;
      box.style.top = `${clamp((y / H) * 100, 0, 100)}%`;
      box.style.width = `${clamp((w / W) * 100, 0, 100)}%`;
      box.style.height = `${clamp((h / H) * 100, 0, 100)}%`;

      const bar = document.createElement('div');
      bar.className = 'rv-code-actions';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Code block actions');

      const actions = [
        { id: 'copy-code', label: 'Copy' },
        { id: 'explain-code', label: 'Explain' },
        { id: 'edit-copy', label: 'Edit copy' },
      ];
      for (const act of actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rv-code-btn';
        btn.dataset.rvCodeAction = act.id;
        btn.textContent = act.label;
        btn.onclick = (e) => {
          e.stopPropagation();
          void runPdfAction(act.id, region.classification, host.pdfActionHost || {});
        };
        bar.append(btn);
      }

      box.append(bar);
      p.el.append(box);
    }
  }

  function mountRepairedLayer(p, payload) {
    clearRepairedLayer(p);
    if (!state.repairedTextLayer || !p?.el || !payload?.words?.length) return;
    const size = payload.size || p.size || [612, 792];
    const repaired = repairPageText(payload.words, size);
    const reverted = revertedPages.has(p.index);

    if (!reverted) {
      const svg = buildRepairedSvgLayer(repaired, size);
      p.el.append(svg);
      p.textLayer?.classList?.add('rv-raw-hidden');
    }

    const { columns, hyphens, spacing, changed } = repaired.stats;
    if (changed || reverted) {
      const bar = document.createElement('div');
      bar.className = 'rv-review-bar';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Repaired text layer review');

      const parts = [];
      if (columns > 1) parts.push(`${columns} cols`);
      if (hyphens > 0) parts.push(`${hyphens} ${hyphens === 1 ? 'hyphen' : 'hyphens'}`);
      if (spacing > 0) parts.push(`${spacing} ${spacing === 1 ? 'space' : 'spaces'}`);
      const label = document.createElement('span');
      label.className = 'rv-review-summary';
      label.textContent = reverted
        ? 'Raw text layer active'
        : `Repaired text${parts.length ? `: ${parts.join(' · ')}` : ''}`;

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'rv-review-btn';
      toggleBtn.textContent = reverted ? 'Accept repair' : 'Revert';
      toggleBtn.onclick = (e) => {
        e.stopPropagation();
        if (revertedPages.has(p.index)) revertedPages.delete(p.index);
        else revertedPages.add(p.index);
        mountRepairedLayer(p, payload);
      };

      bar.append(label, toggleBtn);
      p.el.append(bar);
    }
  }

  function applyToPanel(p) {
    if (!p?.el) return;
    const H = p.size?.[1] || 792;

    // 1. Header/footer visual suppression clip
    const band = state.suppressHeaders ? bandsCache?.[p.index] : null;
    if (band && (band.topInset > 0 || band.bottomInset > 0)) {
      const topPct = clamp((band.topInset / H) * 100, 0, 35);
      const bottomPct = clamp((band.bottomInset / H) * 100, 0, 35);
      p.el.classList.add('rv-clip-bands');
      p.el.style.setProperty('--rv-clip-top', `${topPct.toFixed(2)}%`);
      p.el.style.setProperty('--rv-clip-bottom', `${bottomPct.toFixed(2)}%`);
    } else {
      p.el.classList.remove('rv-clip-bands');
      p.el.style.removeProperty('--rv-clip-top');
      p.el.style.removeProperty('--rv-clip-bottom');
    }

    // 2. Slide-build collapse & pill
    p.el.querySelector(':scope > .rv-build-pill')?.remove();
    let collapsed = false;
    if (state.groupSlideBuilds && buildsCache) {
      const expandedSet = new Set(state.expandedGroups);
      if (buildsCache.hiddenPages.has(p.index)) {
        const owner = buildsCache.groups.find((g) => g.pages.includes(p.index));
        if (owner && !expandedSet.has(owner.id)) collapsed = true;
      }
      const group = buildsCache.groupByFinalPage.get(p.index);
      if (group) {
        const expanded = expandedSet.has(group.id);
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'rv-build-pill';
        pill.dataset.rvGroupId = group.id;
        pill.setAttribute('aria-expanded', String(expanded));
        pill.textContent = expanded
          ? `${group.stepCount} steps · Hide steps`
          : `${group.stepCount} steps · Show steps`;
        pill.onclick = (e) => {
          e.stopPropagation();
          const next = new Set(state.expandedGroups);
          if (next.has(group.id)) next.delete(group.id);
          else next.add(group.id);
          state = { ...state, expandedGroups: [...next] };
          void persist();
          applyAll();
          host.onLayoutChange?.();
        };
        p.el.append(pill);
      }
    }
    p.el.classList.toggle('rv-build-collapsed', collapsed);

    // 3. Lazy overlays if payload is already available
    const payload = pagePayloads.get(p.index);
    if (payload) {
      mountCodeRegions(p, payload);
      mountRepairedLayer(p, payload);
    } else {
      if (!state.pinCodeActions) clearCodeRegions(p);
      if (!state.repairedTextLayer) clearRepairedLayer(p);
    }
  }

  function applyAll() {
    const pagesEl = host.pagesEl?.() || $('pages');
    if (pagesEl) pagesEl.classList.toggle('rv-continuous', Boolean(state.continuous));
    for (const p of host.panels?.() || []) applyToPanel(p);
    syncDialogUi();
  }

  async function setState(patch, { save = true } = {}) {
    const prevLayout = layoutKey();
    const prevBandRatio = state.headerBandRatio;
    state = normalizeReadingViewsState({ ...state, ...patch });
    if (state.headerBandRatio !== prevBandRatio) {
      bandsCache = null;
      buildsCache = null;
    }
    if (state.suppressHeaders || state.groupSlideBuilds) {
      await ensureDocumentAnalysis();
    }
    applyAll();
    if (save) await persist();
    if (layoutKey() !== prevLayout) host.onLayoutChange?.();
  }

  function onTextLayerReady(p, payload = {}) {
    if (!p) return;
    const pdf = Array.isArray(payload.pdf) ? payload.pdf : [];
    const ocr = Array.isArray(payload.ocr) ? payload.ocr : [];
    const words = pdf.length ? pdf : ocr;
    const size = payload.size || p.size || [612, 792];
    const lines = textLines({ pdf, ocr });
    const entry = { words, size, lines };
    pagePayloads.set(p.index, entry);
    mountCodeRegions(p, entry);
    mountRepairedLayer(p, entry);
  }

  async function load(fp) {
    currentFp = fp || '';
    bandsCache = null;
    buildsCache = null;
    pagePayloads.clear();
    revertedPages.clear();
    state = defaultReadingViewsState();
    const key = storeKey(currentFp);
    if (key && host.library?.store?.get) {
      const saved = await host.library.store.get('settings', key).catch(() => null);
      if (saved) state = normalizeReadingViewsState(saved);
    }
    if (state.suppressHeaders || state.groupSlideBuilds) {
      await ensureDocumentAnalysis();
    }
    applyAll();
    host.onLayoutChange?.();
  }

  function reset() {
    currentFp = '';
    bandsCache = null;
    buildsCache = null;
    analyzing = null;
    pagePayloads.clear();
    revertedPages.clear();
    state = defaultReadingViewsState();
    const pagesEl = host.pagesEl?.() || $('pages');
    if (pagesEl) pagesEl.classList.remove('rv-continuous');
    syncDialogUi();
  }

  function layoutKey() {
    return `${state.continuous ? 1 : 0}:${state.suppressHeaders ? 1 : 0}:${state.groupSlideBuilds ? 1 : 0}:${state.expandedGroups.join(',')}`;
  }

  function openDialog() {
    const dialog = $('readingViewsDialog');
    if (!dialog) return;
    syncDialogUi();
    if (!dialog.open) dialog.showModal();
  }

  function bindDialog() {
    const bindToggle = (id, key) => {
      const el = $(id);
      if (!el) return;
      el.onchange = () => {
        void setState({ [key]: el.checked });
      };
    };
    bindToggle('rvContinuous', 'continuous');
    bindToggle('rvSuppressHeaders', 'suppressHeaders');
    bindToggle('rvGroupSlideBuilds', 'groupSlideBuilds');
    bindToggle('rvPinCodeActions', 'pinCodeActions');
    bindToggle('rvRepairedTextLayer', 'repairedTextLayer');

    const resetBtn = $('rvReset');
    if (resetBtn) {
      resetBtn.onclick = () => {
        revertedPages.clear();
        void setState(defaultReadingViewsState());
        host.status?.('Reading views reset to default.');
      };
    }
    const doneBtn = $('rvDone');
    if (doneBtn) {
      doneBtn.onclick = () => $('readingViewsDialog')?.close();
    }
  }

  bindDialog();

  return {
    get state() { return { ...state, expandedGroups: [...state.expandedGroups] }; },
    setState,
    load,
    reset,
    applyToPanel,
    applyAll,
    onTextLayerReady,
    layoutKey,
    openDialog,
  };
}
