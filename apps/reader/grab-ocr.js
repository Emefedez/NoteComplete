const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/u;
const CJK_CHAR_GLOBAL_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/gu;
const LATIN_WORD_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const LIST_ITEM_RE = /^\s*(?:[-*•·▪▸‣]|\d+[.)]|[a-zA-Z][.)])\s+/;

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const _hist0 = new Int32Array(256);
const _hist1 = new Int32Array(256);
const _lut32 = new Int32Array(256);

// Reusable SoA scratch buffers for joinWordsSmart (grow on demand)
let _soaCap = 0;
let _soaX = null;
let _soaTop = null;
let _soaBot = null;
let _soaH = null;
let _soaCy = null;
let _soaOrd = null;

function ensureSoaCap(n) {
  if (n <= _soaCap) return;
  let cap = _soaCap || 256;
  while (cap < n) cap <<= 1;
  _soaCap = cap;
  _soaX = new Float64Array(cap);
  _soaTop = new Float64Array(cap);
  _soaBot = new Float64Array(cap);
  _soaH = new Float64Array(cap);
  _soaCy = new Float64Array(cap);
  _soaOrd = new Int32Array(cap);
}

// Inlined Hoare quicksort + insertion sort on index array by (cy, x)
function sortByCyX(ord, cy, x, lo, hi) {
  while (hi - lo > 16) {
    const mid = (lo + hi) >> 1;
    const piv = ord[mid];
    const pCy = cy[piv];
    const pX = x[piv];
    let i = lo - 1;
    let j = hi + 1;
    for (;;) {
      let id, c;
      do {
        id = ord[++i];
        c = cy[id];
      } while (c < pCy || (c === pCy && x[id] < pX));
      do {
        id = ord[--j];
        c = cy[id];
      } while (c > pCy || (c === pCy && x[id] > pX));
      if (i >= j) break;
      const t = ord[i];
      ord[i] = ord[j];
      ord[j] = t;
    }
    if (j - lo < hi - j) {
      sortByCyX(ord, cy, x, lo, j);
      lo = j + 1;
    } else {
      sortByCyX(ord, cy, x, j + 1, hi);
      hi = j;
    }
  }
  for (let i = lo + 1; i <= hi; i++) {
    const idx = ord[i];
    const ci = cy[idx];
    const xi = x[idx];
    let j = i - 1;
    while (j >= lo) {
      const prev = ord[j];
      const cp = cy[prev];
      if (cp > ci || (cp === ci && x[prev] > xi)) {
        ord[j + 1] = prev;
        j--;
      } else {
        break;
      }
    }
    ord[j + 1] = idx;
  }
}

function sortLineByX(arr, x) {
  const n = arr.length;
  if (n > 32) {
    arr.sort((a, b) => x[a] - x[b]);
    return;
  }
  for (let i = 1; i < n; i++) {
    const idx = arr[i];
    const xi = x[idx];
    let j = i - 1;
    while (j >= 0 && x[arr[j]] > xi) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = idx;
  }
}

function firstCodePoint(str) {
  const len = str.length;
  if (!len) return -1;
  const c0 = str.charCodeAt(0);
  if (c0 < 0xD800 || c0 > 0xDBFF || len < 2) return c0;
  return str.codePointAt(0);
}

function lastCodePoint(str) {
  const len = str.length;
  if (!len) return -1;
  const c1 = str.charCodeAt(len - 1);
  if (c1 < 0xDC00 || c1 > 0xDFFF || len < 2) return c1;
  const c0 = str.charCodeAt(len - 2);
  if (c0 >= 0xD800 && c0 <= 0xDBFF) return ((c0 - 0xD800) << 10) + (c1 - 0xDC00) + 0x10000;
  return c1;
}

function isCjkCodePoint(cp) {
  if (cp < 0x1100) return false;
  if (cp >= 0x4E00 && cp <= 0x9FFF) return true;
  if (cp >= 0x3040 && cp <= 0x30FF) return true;
  if (cp >= 0xAC00 && cp <= 0xD7AF) return true;
  if (cp >= 0x3400 && cp <= 0x4DBF) return true;
  if (cp >= 0x20000 && cp <= 0x323AF) return true;
  if (cp >= 0x3100 && cp <= 0x31FF) return true;
  if (cp >= 0xF900 && cp <= 0xFAFF) return true;
  if (cp >= 0x1100 && cp <= 0x11FF) return true;
  if (cp >= 0xFF66 && cp <= 0xFF9F) return true;
  if (cp >= 0x2E80 && cp <= 0x2FDF) return true;
  return CJK_CHAR_RE.test(String.fromCodePoint(cp));
}

function isCjkPunctCodePoint(cp) {
  return (cp >= 0x3000 && cp <= 0x303F) || (cp >= 0xFF00 && cp <= 0xFFEF);
}

function isOpeningPunctCode(cp) {
  return cp === 40 || cp === 91 || cp === 123 || cp === 0x201C || cp === 0x2018;
}

function isClosingPunctCode(c) {
  return c === 44 || c === 46 || c === 59 || c === 58 || c === 33 || c === 63 ||
    c === 41 || c === 125 || c === 93 || c === 37 || c === 0x201D || c === 0x2019;
}

function isAllClosingPunct(str) {
  const len = str.length;
  if (!len) return false;
  for (let i = 0; i < len; i++) {
    if (!isClosingPunctCode(str.charCodeAt(i))) return false;
  }
  return true;
}

function shouldOmitSpace(prevText, nextText) {
  const prev = lastCodePoint(prevText);
  const next = firstCodePoint(nextText);
  if (prev < 0 || next < 0) return true;
  if (isCjkCodePoint(prev) && isCjkCodePoint(next)) return true;
  if (isCjkPunctCodePoint(prev) || isCjkPunctCodePoint(next)) return true;
  if (isOpeningPunctCode(prev)) return true;
  if (isAllClosingPunct(nextText)) return true;
  return false;
}

/**
 * Group words into reading-order lines with line-height tolerance and join
 * tokens without inserting spurious spaces between CJK characters/punctuation.
 */
export function joinWordsSmart(words) {
  if (!Array.isArray(words) || !words.length) return '';
  const rawLen = words.length;
  ensureSoaCap(rawLen);
  const xs = _soaX;
  const tops = _soaTop;
  const bots = _soaBot;
  const hs = _soaH;
  const cys = _soaCy;
  const ord = _soaOrd;
  const texts = new Array(rawLen);
  let n = 0;
  let sorted = true;
  let prevCy = -Infinity;
  let prevX = -Infinity;

  for (let idx = 0; idx < rawLen; idx++) {
    const raw = words[idx];
    if (!raw) continue;
    const rawText = raw.text;
    if (rawText == null) continue;
    const str = typeof rawText === 'string' ? rawText : String(rawText);
    const sLen = str.length;
    if (!sLen) continue;
    const text = (str.charCodeAt(0) > 32 && str.charCodeAt(sLen - 1) > 32) ? str : str.trim();
    if (!text) continue;

    let x, top, bot, h, cy;
    const box = raw.box;
    if (Array.isArray(box) && box.length >= 4) {
      x = +box[0];
      top = +box[1];
      const hRaw = +box[3];
      h = Number.isFinite(hRaw) ? (hRaw > 1 ? hRaw : 1) : 12;
      bot = top + h;
      cy = top + h * 0.5;
    } else if (typeof raw.x === 'number' && typeof raw.y === 'number') {
      const hNum = +raw.h;
      h = hNum > 1 ? hNum : (hNum ? 1 : 12);
      cy = raw.y;
      const halfH = h * 0.5;
      x = raw.x;
      top = cy - halfH;
      bot = cy + halfH;
    } else {
      x = 0;
      top = 0;
      bot = 12;
      h = 12;
      cy = 0;
    }

    if (sorted && (cy < prevCy || (cy === prevCy && x < prevX))) sorted = false;
    prevCy = cy;
    prevX = x;

    texts[n] = text;
    xs[n] = x;
    tops[n] = top;
    bots[n] = bot;
    hs[n] = h;
    cys[n] = cy;
    ord[n] = n;
    n++;
  }
  if (!n) return '';

  if (!sorted) sortByCyX(ord, cys, xs, 0, n - 1);

  const lineCy = [];
  const lineAvgH = [];
  const lineTop = [];
  const lineBot = [];
  const lineWords = [];
  let lineCount = 0;

  for (let k = 0; k < n; k++) {
    const id = ord[k];
    const wCy = cys[id];
    const wH = hs[id];
    const wTop = tops[id];
    const wBot = bots[id];
    let target = -1;
    let bestDist = Infinity;
    const start = lineCount > 3 ? lineCount - 3 : 0;
    for (let i = lineCount - 1; i >= start; i--) {
      const lCy = lineCy[i];
      const lAvgH = lineAvgH[i];
      const dist = wCy > lCy ? wCy - lCy : lCy - wCy;
      const tol = (lAvgH > wH ? lAvgH : wH) * 0.65;
      const lTop = lineTop[i];
      const lBot = lineBot[i];
      const overlapY = (wBot < lBot ? wBot : lBot) - (wTop > lTop ? wTop : lTop);
      const minH = wH < lAvgH ? wH : lAvgH;
      if ((dist <= tol || overlapY >= minH * 0.35) && dist < bestDist) {
        bestDist = dist;
        target = i;
      }
    }
    if (target >= 0) {
      const lw = lineWords[target];
      const cnt = lw.length;
      lw.push(id);
      lineCy[target] = (lineCy[target] * cnt + wCy) / (cnt + 1);
      lineAvgH[target] = (lineAvgH[target] * cnt + wH) / (cnt + 1);
      if (wTop < lineTop[target]) lineTop[target] = wTop;
      if (wBot > lineBot[target]) lineBot[target] = wBot;
    } else {
      lineCy.push(wCy);
      lineAvgH.push(wH);
      lineTop.push(wTop);
      lineBot.push(wBot);
      lineWords.push([id]);
      lineCount++;
    }
  }

  let lineOrd = null;
  for (let i = 1; i < lineCount; i++) {
    if (lineCy[i] < lineCy[i - 1]) {
      lineOrd = new Int32Array(lineCount);
      for (let m = 0; m < lineCount; m++) lineOrd[m] = m;
      for (let m = 1; m < lineCount; m++) {
        const idx = lineOrd[m];
        const ci = lineCy[idx];
        let j = m - 1;
        while (j >= 0 && lineCy[lineOrd[j]] > ci) {
          lineOrd[j + 1] = lineOrd[j];
          j--;
        }
        lineOrd[j + 1] = idx;
      }
      break;
    }
  }

  const outLines = new Array(lineCount);
  for (let i = 0; i < lineCount; i++) {
    const lw = lineWords[lineOrd ? lineOrd[i] : i];
    const wLen = lw.length;
    if (wLen === 1) {
      outLines[i] = texts[lw[0]];
      continue;
    }
    sortLineByX(lw, xs);
    let prevText = texts[lw[0]];
    let out = prevText;
    for (let j = 1; j < wLen; j++) {
      const nextText = texts[lw[j]];
      out += shouldOmitSpace(prevText, nextText) ? nextText : ` ${nextText}`;
      prevText = nextText;
    }
    outLines[i] = out;
  }
  return outLines.join('\n');
}

/**
 * Join soft line wraps within paragraphs while preserving paragraph breaks,
 * bullet/list items, and CJK spacing rules.
 */
export function cleanLineBreaks(text) {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return '';
  const paragraphs = normalized.split(/\n[ \t]*\n+/);
  return paragraphs.map(para => {
    const rawLines = para.split('\n').map(l => l.trim()).filter(Boolean);
    if (rawLines.length <= 1) return rawLines[0] || '';
    let acc = rawLines[0];
    for (let i = 1; i < rawLines.length; i++) {
      const next = rawLines[i];
      if (LIST_ITEM_RE.test(next)) {
        acc += `\n${next}`;
      } else if (/[A-Za-z]-$/.test(acc) && /^[a-z]/.test(next)) {
        acc = acc.slice(0, -1) + next;
      } else if (shouldOmitSpace(acc, next)) {
        acc += next;
      } else {
        acc += ` ${next}`;
      }
    }
    return acc;
  }).join('\n\n');
}

/**
 * Pure RGBA preprocessing for grabbed OCR crops:
 * - Alpha-composites over white and converts to luminance grayscale
 * - Detects dark-theme / inverted crops and flips to dark-on-light
 * - Applies adaptive percentile contrast stretch (2%–98%) without crushing blank crops
 * - Computes recommended upscale factor and white-border padding metadata
 */
export function preprocessGrabCrop(rgba, width, height, {
  lowPercentile = 0.02,
  highPercentile = 0.98,
  minContrast = 12,
  maxUpscaledDim = 2400,
  padding = 24,
} = {}) {
  const w = Math.max(0, Math.floor(Number(width) || 0));
  const h = Math.max(0, Math.floor(Number(height) || 0));
  const pixelCount = w * h;
  if (!pixelCount || !rgba || rgba.length < pixelCount * 4) {
    return {
      data: new Uint8ClampedArray(0),
      width: 0,
      height: 0,
      inverted: false,
      low: 0,
      high: 0,
      contrastSpan: 0,
      upscale: 1,
      padding,
    };
  }

  const out = new Uint8ClampedArray(pixelCount * 4);
  const outBytes = new Uint8Array(out.buffer);
  const hist0 = _hist0;
  const hist1 = _hist1;
  hist0.fill(0);

  const useFast32 = IS_LITTLE_ENDIAN && ArrayBuffer.isView(rgba) && ((rgba.byteOffset & 3) === 0);
  const out32 = useFast32 ? new Int32Array(out.buffer) : null;
  const in32 = useFast32 ? new Int32Array(rgba.buffer, rgba.byteOffset, pixelCount) : null;
  // For large crops (>32k px), sample ~16k pixels with an odd stride to build the
  // percentile histogram, then apply LUT in a single forward pass over the image.
  const useSinglePass = useFast32 && pixelCount > 32768;
  const n4 = pixelCount >> 2;
  const n4Pixels = n4 << 2;
  let histTotal = pixelCount;

  if (useSinglePass) {
    const stride = ((pixelCount >> 14) | 1);
    let samples = 0;
    for (let i = 0; i < pixelCount; i += stride) {
      const p = in32[i];
      let v = (19595 * (p & 255) + 38470 * ((p >> 8) & 255) + 7471 * ((p >> 16) & 255) + 32768) >> 16;
      if ((p >> 24) !== -1) {
        const a = p >>> 24;
        const t = v * a + 255 * (255 - a) + 128;
        v = (t + (t >> 8)) >> 8;
      }
      hist0[v]++;
      samples++;
    }
    histTotal = samples;
  } else if (useFast32) {
    hist1.fill(0);
    for (let k = 0; k < n4; k++) {
      const i = k << 2;
      const p0 = in32[i];
      const p1 = in32[i + 1];
      const p2 = in32[i + 2];
      const p3 = in32[i + 3];
      let v0 = (19595 * (p0 & 255) + 38470 * ((p0 >> 8) & 255) + 7471 * ((p0 >> 16) & 255) + 32768) >> 16;
      let v1 = (19595 * (p1 & 255) + 38470 * ((p1 >> 8) & 255) + 7471 * ((p1 >> 16) & 255) + 32768) >> 16;
      let v2 = (19595 * (p2 & 255) + 38470 * ((p2 >> 8) & 255) + 7471 * ((p2 >> 16) & 255) + 32768) >> 16;
      let v3 = (19595 * (p3 & 255) + 38470 * ((p3 >> 8) & 255) + 7471 * ((p3 >> 16) & 255) + 32768) >> 16;
      if (((p0 & p1 & p2 & p3) >> 24) !== -1) {
        if ((p0 >> 24) !== -1) { const a = p0 >>> 24; const t = v0 * a + 255 * (255 - a) + 128; v0 = (t + (t >> 8)) >> 8; }
        if ((p1 >> 24) !== -1) { const a = p1 >>> 24; const t = v1 * a + 255 * (255 - a) + 128; v1 = (t + (t >> 8)) >> 8; }
        if ((p2 >> 24) !== -1) { const a = p2 >>> 24; const t = v2 * a + 255 * (255 - a) + 128; v2 = (t + (t >> 8)) >> 8; }
        if ((p3 >> 24) !== -1) { const a = p3 >>> 24; const t = v3 * a + 255 * (255 - a) + 128; v3 = (t + (t >> 8)) >> 8; }
      }
      out32[k] = v0 | (v1 << 8) | (v2 << 16) | (v3 << 24);
      hist0[v0]++;
      hist1[v1]++;
      hist0[v2]++;
      hist1[v3]++;
    }
    for (let i = n4Pixels; i < pixelCount; i++) {
      const p = in32[i];
      let v = (19595 * (p & 255) + 38470 * ((p >> 8) & 255) + 7471 * ((p >> 16) & 255) + 32768) >> 16;
      if ((p >> 24) !== -1) {
        const a = p >>> 24;
        const t = v * a + 255 * (255 - a) + 128;
        v = (t + (t >> 8)) >> 8;
      }
      outBytes[i] = v;
      hist0[v]++;
    }
    for (let v = 0; v < 256; v++) hist0[v] += hist1[v];
  } else {
    for (let i = 0, o = 0; i < pixelCount; i++, o += 4) {
      let v = (19595 * rgba[o] + 38470 * rgba[o + 1] + 7471 * rgba[o + 2] + 32768) >> 16;
      const a = rgba[o + 3];
      if (a < 255) {
        const t = v * a + 255 * (255 - a) + 128;
        v = (t + (t >> 8)) >> 8;
      }
      outBytes[i] = v;
      hist0[v]++;
    }
  }

  const lowTarget = Math.max(1, Math.ceil(histTotal * lowPercentile));
  const medTarget = Math.max(1, Math.ceil(histTotal * 0.5));
  const highTarget = Math.max(1, Math.ceil(histTotal * highPercentile));
  let low = 255;
  let median = 255;
  let high = 255;
  let count = 0;
  let gotLow = false;
  let gotMed = false;
  for (let i = 0; i < 256; i++) {
    count += hist0[i];
    if (!gotLow && count >= lowTarget) { low = i; gotLow = true; }
    if (!gotMed && count >= medTarget) { median = i; gotMed = true; }
    if (count >= highTarget) { high = i; break; }
  }
  const contrastSpan = high - low;

  // Dark-background detection: if median is dark and there is real contrast, invert to dark-on-light.
  const inverted = median < 110 && contrastSpan >= minContrast;
  if (inverted) {
    const oldLow = low;
    low = 255 - high;
    high = 255 - oldLow;
  }

  const stretch = contrastSpan >= minContrast;
  const scale = stretch ? 255 / (high - low) : 0;

  if (useFast32) {
    const lut = _lut32;
    for (let v = 0; v < 256; v++) {
      const g = inverted ? 255 - v : v;
      let s = g;
      if (stretch) {
        s = Math.round((g - low) * scale);
        if (s < 0) s = 0;
        else if (s > 255) s = 255;
      }
      lut[v] = (0xFF000000 | (s << 16) | (s << 8) | s) | 0;
    }
    if (useSinglePass) {
      let i = 0;
      for (; i < n4Pixels; i += 4) {
        const p0 = in32[i];
        const p1 = in32[i + 1];
        const p2 = in32[i + 2];
        const p3 = in32[i + 3];
        let v0 = (19595 * (p0 & 255) + 38470 * ((p0 >> 8) & 255) + 7471 * ((p0 >> 16) & 255) + 32768) >> 16;
        let v1 = (19595 * (p1 & 255) + 38470 * ((p1 >> 8) & 255) + 7471 * ((p1 >> 16) & 255) + 32768) >> 16;
        let v2 = (19595 * (p2 & 255) + 38470 * ((p2 >> 8) & 255) + 7471 * ((p2 >> 16) & 255) + 32768) >> 16;
        let v3 = (19595 * (p3 & 255) + 38470 * ((p3 >> 8) & 255) + 7471 * ((p3 >> 16) & 255) + 32768) >> 16;
        if (((p0 & p1 & p2 & p3) >> 24) !== -1) {
          if ((p0 >> 24) !== -1) { const a = p0 >>> 24; const t = v0 * a + 255 * (255 - a) + 128; v0 = (t + (t >> 8)) >> 8; }
          if ((p1 >> 24) !== -1) { const a = p1 >>> 24; const t = v1 * a + 255 * (255 - a) + 128; v1 = (t + (t >> 8)) >> 8; }
          if ((p2 >> 24) !== -1) { const a = p2 >>> 24; const t = v2 * a + 255 * (255 - a) + 128; v2 = (t + (t >> 8)) >> 8; }
          if ((p3 >> 24) !== -1) { const a = p3 >>> 24; const t = v3 * a + 255 * (255 - a) + 128; v3 = (t + (t >> 8)) >> 8; }
        }
        out32[i] = lut[v0];
        out32[i + 1] = lut[v1];
        out32[i + 2] = lut[v2];
        out32[i + 3] = lut[v3];
      }
      for (; i < pixelCount; i++) {
        const p = in32[i];
        let v = (19595 * (p & 255) + 38470 * ((p >> 8) & 255) + 7471 * ((p >> 16) & 255) + 32768) >> 16;
        if ((p >> 24) !== -1) {
          const a = p >>> 24;
          const t = v * a + 255 * (255 - a) + 128;
          v = (t + (t >> 8)) >> 8;
        }
        out32[i] = lut[v];
      }
    } else {
      for (let i = pixelCount - 1; i >= n4Pixels; i--) {
        out32[i] = lut[outBytes[i]];
      }
      for (let k = n4 - 1; k >= 0; k--) {
        const g4 = out32[k];
        const i = k << 2;
        out32[i + 3] = lut[g4 >>> 24];
        out32[i + 2] = lut[(g4 >> 16) & 255];
        out32[i + 1] = lut[(g4 >> 8) & 255];
        out32[i] = lut[g4 & 255];
      }
    }
  } else {
    const lut = _lut32;
    for (let v = 0; v < 256; v++) {
      const g = inverted ? 255 - v : v;
      let s = g;
      if (stretch) {
        s = Math.round((g - low) * scale);
        if (s < 0) s = 0;
        else if (s > 255) s = 255;
      }
      lut[v] = s;
    }
    for (let i = pixelCount - 1; i >= 0; i--) {
      const s = lut[outBytes[i]];
      const o = i << 2;
      out[o] = s;
      out[o + 1] = s;
      out[o + 2] = s;
      out[o + 3] = 255;
    }
  }

  const maxDim = Math.max(w, h);
  const shouldUpscale = (Math.min(w, h) < 160 || h < 220) && maxDim * 2 <= maxUpscaledDim;
  const upscale = shouldUpscale ? 2 : 1;

  return {
    data: out,
    width: w,
    height: h,
    inverted,
    low,
    high,
    contrastSpan,
    upscale,
    padding,
  };
}

/**
 * Format accurate human-readable counts for Latin, CJK, and mixed text.
 */
export function formatTextStats(text) {
  const s = String(text ?? '');
  const cjkMatches = s.match(CJK_CHAR_GLOBAL_RE);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const withoutCjk = s.replace(CJK_CHAR_GLOBAL_RE, ' ').replace(/[\u3000-\u303F\uFF00-\uFFEF]/gu, ' ');
  const wordMatches = withoutCjk.match(LATIN_WORD_RE);
  const wordCount = wordMatches ? wordMatches.length : 0;

  const wordsLabel = `${wordCount} ${wordCount === 1 ? 'word' : 'words'}`;
  const charsLabel = `${cjkCount} ${cjkCount === 1 ? 'char' : 'chars'}`;

  if (wordCount > 0 && cjkCount > 0) return `${wordsLabel} · ${charsLabel}`;
  if (cjkCount > 0) return charsLabel;
  return wordsLabel;
}

/**
 * Mount the editable Grab Text / OCR copy workbench inside `root`.
 */
export function buildGrabCopyPanel(root, host = {}) {
  root.dataset.noZhBar = '';
  root.classList.add('grab-ocr-panel');

  const alive = () => (typeof host.alive === 'function' ? host.alive() : root.isConnected !== false);
  let destroyed = false;
  let scanning = false;
  let cleaned = false;
  let preCleanText = null;
  let copyTimer = 0;

  const header = document.createElement('div');
  header.className = 'grab-ocr-header';

  const meta = document.createElement('div');
  meta.className = 'grab-ocr-meta';

  const badge = document.createElement('span');
  badge.className = 'grab-ocr-badge';
  badge.textContent = host.source || (host.initialText?.trim() ? 'Text' : 'Region OCR');

  const stats = document.createElement('span');
  stats.className = 'grab-ocr-stats';

  meta.append(badge, stats);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'grab-ocr-close';
  closeBtn.textContent = '×';
  closeBtn.title = 'Close (Esc)';
  closeBtn.setAttribute('aria-label', 'Close');

  header.append(meta, closeBtn);

  const statusLine = document.createElement('div');
  statusLine.className = 'grab-ocr-status';
  statusLine.setAttribute('role', 'status');
  statusLine.setAttribute('aria-live', 'polite');
  statusLine.hidden = true;

  const textarea = document.createElement('textarea');
  textarea.className = 'grab-ocr-textarea';
  textarea.rows = 4;
  textarea.spellcheck = false;
  textarea.setAttribute('aria-label', 'Extracted text');
  textarea.placeholder = 'No text detected yet. Click OCR Region to scan this area.';
  textarea.value = String(host.initialText ?? '');

  const actions = document.createElement('div');
  actions.className = 'grab-ocr-actions';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'grab-ocr-btn primary';
  copyBtn.dataset.action = 'copy';
  copyBtn.textContent = 'Copy';
  copyBtn.title = 'Copy text or highlighted selection (Ctrl/Cmd+Enter)';

  const scanBtn = document.createElement('button');
  scanBtn.type = 'button';
  scanBtn.className = 'grab-ocr-btn';
  scanBtn.dataset.action = 'scan';
  scanBtn.textContent = textarea.value.trim() ? 'Re-scan' : 'OCR Region';
  scanBtn.title = 'Run OCR on this grabbed region';

  const cleanBtn = document.createElement('button');
  cleanBtn.type = 'button';
  cleanBtn.className = 'grab-ocr-btn';
  cleanBtn.dataset.action = 'clean';
  cleanBtn.textContent = 'Clean breaks';
  cleanBtn.title = 'Join soft line wraps while keeping paragraph breaks';
  cleanBtn.setAttribute('aria-pressed', 'false');

  actions.append(copyBtn, scanBtn, cleanBtn);
  root.replaceChildren(header, statusLine, textarea, actions);

  function selectedSubstring() {
    const start = Number(textarea.selectionStart ?? 0);
    const end = Number(textarea.selectionEnd ?? 0);
    if (end > start) return textarea.value.slice(start, end);
    return '';
  }

  function refreshCopyLabel() {
    if (copyTimer) return;
    const sel = selectedSubstring();
    copyBtn.textContent = sel ? 'Copy selection' : 'Copy';
  }

  function refreshStats() {
    const val = textarea.value;
    stats.textContent = formatTextStats(val);
    const hasText = !!val.trim();
    copyBtn.disabled = !hasText;
    cleanBtn.disabled = !hasText || !val.includes('\n');
    if (!scanning) {
      scanBtn.textContent = hasText ? 'Re-scan' : 'OCR Region';
    }
    refreshCopyLabel();
  }

  function setStatus(message, isError = false) {
    statusLine.textContent = message || '';
    statusLine.hidden = !message;
    statusLine.classList.toggle('is-error', !!isError);
  }

  function setText(nextText, nextSource) {
    cleaned = false;
    preCleanText = null;
    cleanBtn.setAttribute('aria-pressed', 'false');
    textarea.value = String(nextText ?? '');
    if (nextSource) badge.textContent = nextSource;
    host.onChange?.(textarea.value);
    refreshStats();
  }

  async function doCopy({ closeAfter = false } = {}) {
    const sel = selectedSubstring();
    const text = sel || textarea.value;
    if (!text.trim()) return false;
    try {
      if (typeof host.copyText === 'function') {
        await host.copyText(text);
      } else if (globalThis.navigator?.clipboard?.writeText) {
        await globalThis.navigator.clipboard.writeText(text);
      } else {
        throw new Error('The clipboard is not available here.');
      }
      const stat = formatTextStats(text);
      host.onStatus?.(sel ? `Copied selection (${stat}).` : `Copied ${stat}.`, false);
      clearTimeout(copyTimer);
      copyBtn.textContent = 'Copied';
      copyTimer = setTimeout(() => {
        copyTimer = 0;
        if (!destroyed) refreshCopyLabel();
      }, 1400);
      if (closeAfter) host.close?.();
      return true;
    } catch (err) {
      const msg = err?.message || 'The clipboard is not available here.';
      setStatus(msg, true);
      host.onStatus?.(msg, true);
      return false;
    }
  }

  async function runScan() {
    if (scanning || typeof host.scanRegion !== 'function') return;
    scanning = true;
    scanBtn.disabled = true;
    scanBtn.textContent = 'Scanning…';
    badge.textContent = 'Scanning…';
    setStatus('Scanning region…');
    try {
      const result = await host.scanRegion(progress => {
        if (destroyed || !alive()) return;
        const pct = typeof progress?.progress === 'number'
          ? ` ${Math.round(progress.progress * 100)}%`
          : '';
        setStatus(`Scanning region…${pct}`);
      });
      if (destroyed || !alive()) return;
      const text = typeof result === 'string' ? result : String(result?.text ?? '');
      const source = (typeof result === 'object' && result?.source) || 'Region OCR';
      if (text.trim()) {
        setText(text, source);
        setStatus('');
      } else {
        badge.textContent = source;
        setStatus('No text recognized in this region.', true);
      }
    } catch (err) {
      if (destroyed || !alive()) return;
      badge.textContent = 'Region OCR';
      setStatus(err?.message || 'Region OCR failed.', true);
    } finally {
      scanning = false;
      if (!destroyed) {
        scanBtn.disabled = false;
        refreshStats();
      }
    }
  }

  function toggleCleanBreaks() {
    if (!cleaned) {
      preCleanText = textarea.value;
      const next = cleanLineBreaks(textarea.value);
      textarea.value = next;
      cleaned = true;
      cleanBtn.setAttribute('aria-pressed', 'true');
    } else {
      textarea.value = preCleanText ?? textarea.value;
      preCleanText = null;
      cleaned = false;
      cleanBtn.setAttribute('aria-pressed', 'false');
    }
    host.onChange?.(textarea.value);
    refreshStats();
  }

  textarea.addEventListener('input', () => {
    cleaned = false;
    preCleanText = null;
    cleanBtn.setAttribute('aria-pressed', 'false');
    host.onChange?.(textarea.value);
    refreshStats();
  });

  for (const ev of ['select', 'keyup', 'mouseup']) {
    textarea.addEventListener(ev, refreshCopyLabel);
  }

  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      host.close?.();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      doCopy({ closeAfter: true });
    }
  });

  copyBtn.addEventListener('click', () => { doCopy({ closeAfter: false }); });
  scanBtn.addEventListener('click', () => { runScan(); });
  cleanBtn.addEventListener('click', () => { toggleCleanBreaks(); });
  closeBtn.addEventListener('click', () => { host.close?.(); });

  refreshStats();

  if (host.autoScan && !textarea.value.trim() && typeof host.scanRegion === 'function') {
    runScan();
  }

  return {
    setText,
    scan: runScan,
    copy: doCopy,
    focus: () => textarea.focus?.(),
    getValue: () => textarea.value,
    destroy: () => {
      destroyed = true;
      clearTimeout(copyTimer);
    },
  };
}
