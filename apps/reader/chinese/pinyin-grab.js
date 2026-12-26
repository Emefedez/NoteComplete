import {
  SYLLABLE_LIST,
  SYLLABLES,
  marksToNumbers,
  numbersToMarks,
  markTone,
  segment,
  normalizeToneDigits,
} from './pinyin.js';
import { HAN } from './vocab.js';

const TONE_MARK_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]/i;
const TONE_DIGIT_RE = /[a-züê][1-5](?:$|(?=[a-züê']))/i;
const TONE_HINT_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]|[a-züê][1-5](?:$|(?=[a-züê']))/i;
const VALID_PINYIN_WORD_RE = /^[a-züêāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ0-5']+$/i;
const NEEDS_OCR_NORM_RE = /[\u00A0\u0300-\u036f\u2000-\u200B\u2018\u2019\u02BC\u02B9\u2032\u3000\uFF01-\uFF5E`|¦•·~_\t\r]|  |[uU]:|[nljqxyNLJQXY][vV]|[jqxyJQXY][üÜ]| [1-5]/;
const FULLWIDTH_RE = /[\uFF01-\uFF5E]/;
const EXOTIC_SPACE_RE = /[\u00A0\u2000-\u200B\u3000]/;
const SMART_QUOTE_RE = /[\u2018\u2019\u02BC\u02B9\u2032`]/;
const OCR_NOISE_RE = /[|¦•·~_]/;
const U_COLON_RE = /[uU]:/;
const U_V_RE = /[nljqxyNLJQXY][vV]|[jqxyJQXY][üÜ]/;
const SPACE_TONE_DIGIT_RE = /[ \t][1-5]/;
const DIGIT_0_5_RE = /[0-5]/;
const COMBINING_RE = /[\u0300-\u036f]/;
const HTML_SPECIAL_RE = /[&<>"]/;
const SURROGATE_RE = /[\uD800-\uDFFF]/;
const WHITESPACE_RE = /\s/;

// Fast ASCII delimiter lookup table matching WORD_SPLIT_RE:
// /[\s,.;:!?()"“”[\]【】（）—–\-/\\]+/
const IS_ASCII_DELIM = new Uint8Array(128);
for (const ch of ' \t\n\r\f\v,.;:!?()"[]-/\\') {
  IS_ASCII_DELIM[ch.charCodeAt(0)] = 1;
}

function isWordDelim(code) {
  if (code < 128) return IS_ASCII_DELIM[code] === 1;
  return code === 0x00A0 || code === 0x201C || code === 0x201D
    || code === 0x3010 || code === 0x3011 || code === 0xFF08 || code === 0xFF09
    || code === 0x2014 || code === 0x2013 || code === 0x3000
    || (code >= 0x2000 && code <= 0x200B);
}

function hasLatinOrPinyinFast(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) return true;
    if ((c >= 0x00C0 && c <= 0x024F) || (c >= 0x1E00 && c <= 0x1EFF)) return true;
  }
  return false;
}

// Common English/European words that happen to decompose into toneless Pinyin
// syllables. Used only when there are no tone marks or tone digits.
const ENGLISH_COMMON = new Set([
  'a', 'an', 'are', 'area', 'bale', 'bane', 'bare', 'base', 'bile', 'can',
  'cane', 'care', 'case', 'dame', 'dare', 'data', 'date', 'daze', 'de', 'dine',
  'el', 'en', 'fame', 'fare', 'faze', 'file', 'fine', 'gale', 'game', 'gaze',
  'hale', 'hare', 'haze', 'he', 'here', 'kale', 'kine', 'la', 'lame', 'lane',
  'late', 'le', 'like', 'line', 'made', 'make', 'male', 'mama', 'man', 'mare',
  'maze', 'me', 'men', 'menu', 'meta', 'mi', 'mile', 'mine', 'mode', 'more',
  'name', 'nine', 'no', 'one', 'page', 'pale', 'pane', 'papa', 'pare', 'pile',
  'pine', 'rare', 'raze', 'sale', 'same', 'sane', 'se', 'she', 'si', 'side',
  'sine', 'size', 'su', 'take', 'tale', 'tame', 'tare', 'tile', 'time', 'tine',
  'tu', 'un', 'vale', 'vine', 'wane', 'ware', 'wine', 'ya', 'yale', 'you',
]);

const RARE_TONELESS = new Set([
  'a', 'o', 'e', 'm', 'n', 'ng', 'hm', 'hng', 'r', 'ê', 'lo', 'yo', 'den', 'nun', 'tei', 'pou',
]);

const RARE_SEGMENT = new Set([
  'm', 'n', 'ng', 'hm', 'hng', 'r', 'ê', 'yai', 'cei', 'sei', 'kiu', 'biang',
  'o', 'e', 'lo', 'yo', 'den', 'nun', 'tei', 'pou',
]);

// Static map from tone-marked Pinyin vowel/nasal to { base, tone } (avoids NFD/NFC).
const TONE_CHAR_INFO = new Map([
  ['ā', { b: 'a', t: 1 }], ['á', { b: 'a', t: 2 }], ['ǎ', { b: 'a', t: 3 }], ['à', { b: 'a', t: 4 }],
  ['ē', { b: 'e', t: 1 }], ['é', { b: 'e', t: 2 }], ['ě', { b: 'e', t: 3 }], ['è', { b: 'e', t: 4 }],
  ['ī', { b: 'i', t: 1 }], ['í', { b: 'i', t: 2 }], ['ǐ', { b: 'i', t: 3 }], ['ì', { b: 'i', t: 4 }],
  ['ō', { b: 'o', t: 1 }], ['ó', { b: 'o', t: 2 }], ['ǒ', { b: 'o', t: 3 }], ['ò', { b: 'o', t: 4 }],
  ['ū', { b: 'u', t: 1 }], ['ú', { b: 'u', t: 2 }], ['ǔ', { b: 'u', t: 3 }], ['ù', { b: 'u', t: 4 }],
  ['ǖ', { b: 'ü', t: 1 }], ['ǘ', { b: 'ü', t: 2 }], ['ǚ', { b: 'ü', t: 3 }], ['ǜ', { b: 'ü', t: 4 }],
  ['ń', { b: 'n', t: 2 }], ['ň', { b: 'n', t: 3 }], ['ǹ', { b: 'n', t: 4 }], ['ḿ', { b: 'm', t: 2 }],
]);

// Precomputed O(1) lookup for every single Pinyin syllable in all tone forms
// (toneless, tone 0..5, and tone-marked). Avoids NFD/NFC, regexes, and DP
// segmentation for ~95% of real Pinyin words.
const SINGLE_SYL_MAP = new Map();
const SYL_MARKED_BY_TONE = new Map(); // base -> [base, t1, t2, t3, t4, base]
for (const syl of SYLLABLE_LIST) {
  const t1 = markTone(syl, 1);
  const t2 = markTone(syl, 2);
  const t3 = markTone(syl, 3);
  const t4 = markTone(syl, 4);
  SYL_MARKED_BY_TONE.set(syl, [syl, t1, t2, t3, t4, syl]);

  const e0 = { syl, num: syl, base: syl, hasTone: false };
  SINGLE_SYL_MAP.set(syl, e0);
  SINGLE_SYL_MAP.set(`${syl}0`, e0);

  const e5 = { syl, num: `${syl}5`, base: syl, hasTone: true };
  SINGLE_SYL_MAP.set(`${syl}5`, e5);

  const marks = [null, t1, t2, t3, t4];
  for (let t = 1; t <= 4; t++) {
    const m = marks[t];
    const entry = { syl: m, num: `${syl}${t}`, base: syl, hasTone: true };
    SINGLE_SYL_MAP.set(`${syl}${t}`, entry);
    if (m !== syl && VALID_PINYIN_WORD_RE.test(m)) {
      SINGLE_SYL_MAP.set(m, entry);
    }
  }
}

function isBmpHan(code) {
  return (code >= 0x4E00 && code <= 0x9FFF)
    || (code >= 0x3400 && code <= 0x4DBF)
    || (code >= 0xF900 && code <= 0xFAFF);
}

function hasHanFast(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x2E80) continue;
    if (isBmpHan(c)) return true;
    if (c >= 0xD800 && c <= 0xDFFF) return HAN.test(s);
  }
  return false;
}

// Flat-array DP segmenter matching pinyin.js segment(letters, { partial: false, limit: 1 })
// without per-edge array clones, object allocations, or sorting.
const DP_MAX = 64;
const dpCost = new Int32Array(DP_MAX + 1);
const dpPrev = new Int32Array(DP_MAX + 1);
const dpLastLen = new Int32Array(DP_MAX + 1);
const dpHasParts = new Uint8Array(DP_MAX + 1);
const dpApos = new Uint8Array(DP_MAX + 1);
const INF = 1e9;

function segmentFast(low) {
  const n = low.length;
  if (n === 0) return null;
  if (n > DP_MAX) {
    const res = segment(low, { partial: false, limit: 1 });
    return res ? res[0] : null;
  }
  // Check characters are only [a-zü'] (no ê in segment() either)
  for (let i = 0; i < n; i++) {
    const c = low.charCodeAt(i);
    if (!((c >= 97 && c <= 122) || c === 252 || c === 39)) return null;
  }

  for (let i = 1; i <= n; i++) {
    dpCost[i] = INF;
    dpPrev[i] = -1;
    dpLastLen[i] = 0;
    dpHasParts[i] = 0;
    dpApos[i] = 0;
  }
  dpCost[0] = 0;
  dpPrev[0] = -1;
  dpLastLen[0] = 0;
  dpHasParts[0] = 0;
  dpApos[0] = 0;

  for (let i = 0; i < n; i++) {
    const curCost = dpCost[i];
    if (curCost >= INF) continue;
    if (low.charCodeAt(i) === 39) { // "'"
      const next = i + 1;
      if (curCost < dpCost[next] || (curCost === dpCost[next] && dpLastLen[i] > dpLastLen[next])) {
        dpCost[next] = curCost;
        dpPrev[next] = i;
        dpLastLen[next] = dpLastLen[i];
        dpHasParts[next] = dpHasParts[i];
        dpApos[next] = 1;
      }
      continue;
    }
    const maxJ = n < i + 6 ? n : i + 6;
    const prevHasParts = dpHasParts[i];
    const prevApos = dpApos[i];
    const firstCode = low.charCodeAt(i);
    const vowelStart = firstCode === 97 || firstCode === 101 || firstCode === 111 || firstCode === 234;
    for (let j = i + 1; j <= maxJ; j++) {
      if (low.charCodeAt(j - 1) === 39) break;
      const piece = low.slice(i, j);
      if (!SYLLABLES.has(piece)) continue;
      let cost = curCost + 10;
      if (RARE_SEGMENT.has(piece)) cost += 25;
      if (prevHasParts && !prevApos && vowelStart) cost += 12;
      const len = j - i;
      if (cost < dpCost[j] || (cost === dpCost[j] && len > dpLastLen[j])) {
        dpCost[j] = cost;
        dpPrev[j] = i;
        dpLastLen[j] = len;
        dpHasParts[j] = 1;
        dpApos[j] = 0;
      }
    }
  }

  if (dpCost[n] >= INF || !dpHasParts[n]) return null;
  const parts = [];
  let pos = n;
  while (pos > 0) {
    const prev = dpPrev[pos];
    if (!(pos - prev === 1 && low.charCodeAt(prev) === 39)) {
      parts.push(low.slice(prev, pos));
    }
    pos = prev;
  }
  parts.reverse();
  return parts;
}

function foldFullWidth(text) {
  return String(text ?? '').replace(/[\uFF01-\uFF5E]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}

/**
 * Clean common OCR artifacts on Pinyin while preserving valid tone marks and
 * syllable boundaries.
 */
export function normalizeOcrPinyin(text) {
  let s = String(text ?? '');
  if (!s) return '';
  if (!NEEDS_OCR_NORM_RE.test(s) && !s.includes('\n')) {
    const c0 = s.charCodeAt(0);
    const cEnd = s.charCodeAt(s.length - 1);
    return (c0 <= 32 || cEnd <= 32) ? s.trim() : s;
  }
  if (FULLWIDTH_RE.test(s)) {
    s = foldFullWidth(s);
  }
  if (COMBINING_RE.test(s)) {
    s = s.normalize('NFC');
  }
  // Normalize exotic spaces (full-width, NBSP, thin spaces) to ASCII space.
  if (EXOTIC_SPACE_RE.test(s)) {
    s = s.replace(/[\u00A0\u2000-\u200B\u3000]/g, ' ');
  }
  // Normalize smart/curly apostrophes and primes to ASCII apostrophe.
  if (SMART_QUOTE_RE.test(s)) {
    s = s.replace(/[\u2018\u2019\u02BC\u02B9\u2032`]/g, "'");
  }
  // Remove stray OCR noise bars/bullets.
  if (OCR_NOISE_RE.test(s)) {
    s = s.replace(/[|¦•·~_]+/g, ' ');
  }
  // Normalize ü encodings: u: -> ü, nv/lv -> nü/lü, jv/qv/xv/yv -> ju/qu/xu/yu.
  if (U_COLON_RE.test(s)) {
    s = s.replace(/u:/g, 'ü').replace(/U:/g, 'Ü');
  }
  if (U_V_RE.test(s)) {
    s = s.replace(/([nl])v/g, '$1ü').replace(/([NL])V/g, '$1Ü');
    s = s.replace(/([jqxy])[vü]/g, '$1u').replace(/([JQXY])[VÜ]/g, '$1U');
  }
  // Collapse OCR spaces inserted between a Pinyin syllable and its tone digit
  // (e.g. "ni 3 hao 3" -> "ni3 hao3"), avoiding multi-digit numbers.
  if (SPACE_TONE_DIGIT_RE.test(s)) {
    s = s.replace(
      /([A-Za-zÜüÊêāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+)[ \t]+([1-5])(?=$|[\s,.;:!?()[\]'"，。！？、])/g,
      '$1$2',
    );
  }
  // Collapse horizontal whitespace on each line while preserving line breaks.
  if (!s.includes('\n') && !s.includes('\r')) {
    if (s.includes('  ') || s.includes('\t')) {
      s = s.replace(/[ \t]+/g, ' ');
    }
    const c0 = s.charCodeAt(0);
    const cEnd = s.charCodeAt(s.length - 1);
    return (c0 <= 32 || cEnd <= 32) ? s.trim() : s;
  }
  return s
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function parsePinyinWord(word, alreadyNfc = false) {
  const nfc = alreadyNfc ? word : String(word ?? '').normalize('NFC');
  if (!nfc) return null;

  // O(1) fast path: check raw word first (avoids toLowerCase() allocation on
  // already-lowercase Pinyin syllables), then lowercased fallback.
  let single = SINGLE_SYL_MAP.get(nfc);
  if (single) return single;
  const low = nfc.toLowerCase();
  if (low !== nfc) {
    single = SINGLE_SYL_MAP.get(low);
    if (single) return single;
  }

  if (!VALID_PINYIN_WORD_RE.test(low)) return null;
  const c0 = low.charCodeAt(0);
  if (c0 >= 48 && c0 <= 53) return null; // starts with digit 0-5

  let hasMark = false;
  let hasDigit = false;
  let hasApos = false;
  let hasLetter = false;
  for (let i = 0; i < low.length; i++) {
    const ch = low[i];
    const c = ch.charCodeAt(0);
    if (c >= 48 && c <= 53) {
      hasDigit = true;
    } else if (c === 39) {
      hasApos = true;
    } else if ((c >= 97 && c <= 122) || c === 252 || c === 234) {
      hasLetter = true;
    } else if (TONE_CHAR_INFO.has(ch)) {
      hasMark = true;
      hasLetter = true;
    }
  }
  if (!hasLetter) return null;

  // Fast path 1: pure toneless letters/apostrophes (e.g. "zhongguo", "xi'an")
  if (!hasMark && !hasDigit) {
    const parts = segmentFast(low);
    if (!parts) return null;
    return {
      syllables: parts,
      numberedSyls: parts,
      hasTone: false,
      lower: hasApos ? low.replace(/'/g, '') : low,
    };
  }

  // Fast path 2: tone-marked without digits (e.g. "nǐhǎo", "xī'ān")
  if (hasMark && !hasDigit) {
    let base = '';
    const toneAt = new Uint8Array(low.length);
    for (let i = 0; i < low.length; i++) {
      const ch = low[i];
      const info = TONE_CHAR_INFO.get(ch);
      if (info) {
        base += info.b;
        toneAt[i] = info.t;
      } else {
        base += ch;
      }
    }
    const parts = segmentFast(base);
    if (parts) {
      const syllables = [];
      const numberedSyls = [];
      let pos = 0;
      let ok = true;
      for (let pi = 0; pi < parts.length; pi++) {
        while (pos < base.length && base.charCodeAt(pos) === 39) pos++;
        const syl = parts[pi];
        let t = 0;
        for (let k = pos; k < pos + syl.length; k++) {
          if (toneAt[k]) {
            if (t) { ok = false; break; }
            t = toneAt[k];
          }
        }
        if (!ok) break;
        pos += syl.length;
        const table = SYL_MARKED_BY_TONE.get(syl);
        syllables.push(t >= 1 && t <= 4 && table ? table[t] : syl);
        numberedSyls.push(t >= 1 && t <= 5 ? `${syl}${t}` : syl);
      }
      if (ok && syllables.length) {
        return {
          syllables,
          numberedSyls,
          hasTone: true,
          lower: hasApos ? base.replace(/'/g, '') : base,
        };
      }
    }
  }

  // Fast path 3: tone-numbered without tone marks (e.g. "ni3hao3", "xi1'an1")
  if (hasDigit && !hasMark) {
    const syllables = [];
    const numberedSyls = [];
    let lower = '';
    let hasTone = false;
    let ok = true;
    let i = 0;
    const len = low.length;
    while (i < len) {
      if (low.charCodeAt(i) === 39) { i++; continue; }
      const start = i;
      while (i < len) {
        const c = low.charCodeAt(i);
        if ((c >= 48 && c <= 53) || c === 39) break;
        i++;
      }
      if (i === start) { ok = false; break; }
      const letters = low.slice(start, i);
      let tone = 0;
      if (i < len) {
        const dc = low.charCodeAt(i);
        if (dc >= 48 && dc <= 53) {
          tone = dc - 48;
          if (tone >= 1 && tone <= 5) hasTone = true;
          i++;
          // If another digit follows immediately, reject.
          if (i < len) {
            const nc = low.charCodeAt(i);
            if (nc >= 48 && nc <= 53) { ok = false; break; }
          }
        }
      }
      // If followed immediately by letters and `letters` isn't a complete syllable,
      // this could be a mid-syllable tone digit (e.g. "zhon1g") -> fall back.
      const parts = SINGLE_SYL_MAP.has(letters) ? [letters] : segmentFast(letters);
      if (!parts) { ok = false; break; }
      lower += letters;
      for (let pi = 0; pi < parts.length; pi++) {
        const syl = parts[pi];
        const t = pi === parts.length - 1 ? tone : 0;
        const table = SYL_MARKED_BY_TONE.get(syl);
        syllables.push(t >= 1 && t <= 4 && table ? table[t] : syl);
        numberedSyls.push(t >= 1 && t <= 5 ? `${syl}${t}` : syl);
      }
    }
    if (ok && syllables.length) {
      return { syllables, numberedSyls, hasTone, lower };
    }
  }

  // Fallback: mixed tone marks + tone digits, mid-syllable tone digits, or rare edge cases.
  const hasTone = TONE_MARK_RE.test(nfc) || TONE_DIGIT_RE.test(nfc);
  const numbered = normalizeToneDigits(marksToNumbers(nfc)).toLowerCase();
  if (!/[a-züê]/.test(numbered) || /^[0-5]/.test(numbered)) return null;
  const chunks = numbered.match(/[a-züê]+[0-5]?|'/g);
  if (!chunks || chunks.join('') !== numbered) return null;

  const syllables = [];
  const numberedSyls = [];
  for (const chunk of chunks) {
    if (chunk === "'") continue;
    const m = /^([a-züê]+)([0-5])?$/.exec(chunk);
    if (!m) return null;
    const letters = m[1];
    const tone = m[2] ? Number(m[2]) : 0;
    const split = segment(letters, { partial: false, limit: 1 });
    if (!split) return null;
    const parts = split[0];
    parts.forEach((p, idx) => {
      const syl = p.toLowerCase();
      const t = idx === parts.length - 1 ? tone : 0;
      syllables.push(t >= 1 && t <= 4 ? markTone(syl, t) : syl);
      numberedSyls.push(t >= 1 && t <= 5 ? `${syl}${t}` : syl);
    });
  }
  if (!syllables.length) return null;
  return { syllables, numberedSyls, hasTone, lower: numbered.replace(/[0-5']/g, '') };
}

/**
 * Detect whether a string/line is Pinyin (tone-marked, tone-numbered, or
 * toneless joined/spaced) while rejecting ordinary English prose.
 */
export function extractPinyinTokens(text) {
  const empty = { isPinyin: false, syllables: [], normalized: '', toneMarked: '' };
  const rawStr = String(text ?? '');
  if (!rawStr || hasHanFast(rawStr)) return empty;
  const cleaned = normalizeOcrPinyin(rawStr);
  const len = cleaned.length;
  if (!len || len > 500) return empty;

  // If there are no tone marks or tone digits anywhere in `cleaned`, `hasTone`
  // can never become true, so coverage MUST be 1.0 (0 invalid words allowed).
  const canHaveTone = TONE_HINT_RE.test(cleaned);

  const syllables = [];
  const numberedSyls = [];
  let totalWords = 0;
  let validWords = 0;
  let invalidWords = 0;
  let hasTone = false;
  let englishHits = 0;

  let i = 0;
  while (i < len) {
    while (i < len && isWordDelim(cleaned.charCodeAt(i))) i++;
    if (i >= len) break;
    let start = i;
    while (i < len && !isWordDelim(cleaned.charCodeAt(i))) i++;
    let end = i;
    // Strip leading/trailing apostrophes
    while (start < end && cleaned.charCodeAt(start) === 39) start++;
    while (end > start && cleaned.charCodeAt(end - 1) === 39) end--;
    if (start >= end) continue;

    totalWords++;
    const w = cleaned.slice(start, end);
    const p = parsePinyinWord(w, true);
    if (p) {
      validWords++;
      if (p.hasTone) hasTone = true;
      if (p.syl !== undefined) {
        if (ENGLISH_COMMON.has(p.base)) englishHits++;
        syllables.push(p.syl);
        numberedSyls.push(p.num);
      } else {
        if (ENGLISH_COMMON.has(p.lower)) englishHits++;
        for (let j = 0; j < p.syllables.length; j++) {
          syllables.push(p.syllables[j]);
          numberedSyls.push(p.numberedSyls[j]);
        }
      }
    } else {
      invalidWords++;
      if (!canHaveTone) return empty;
      // Upper bound on possible final word count: remaining chars can form at most
      // ceil((len - i) / 2) additional words. Abort early if 0.85 is unreachable.
      const maxFinalWords = totalWords + ((len - i + 1) >>> 1);
      if (maxFinalWords <= 2 || invalidWords > Math.floor(maxFinalWords * 0.15 + 1e-9)) {
        return empty;
      }
    }
  }

  if (!totalWords) return empty;

  const coverage = validWords / totalWords;
  let isPinyin = false;
  if (hasTone) {
    // Tone marks or tone digits provide strong signal; allow minor punctuation/noise
    // only on multi-word lines, require full match on 1–2 word inputs.
    isPinyin = totalWords <= 2 ? coverage === 1 : coverage >= 0.85;
  } else {
    // Toneless Pinyin requires 100% syllable coverage and >= 2 syllables so
    // single English words/letters don't false-positive.
    if (coverage === 1 && syllables.length >= 2) {
      const allEnglish = englishHits === totalWords;
      const mostlyEnglish = totalWords >= 3 && englishHits / totalWords > 0.5;
      const allRare = syllables.every((s) => RARE_TONELESS.has(s));
      isPinyin = !allEnglish && !mostlyEnglish && !allRare;
    }
  }

  if (!isPinyin) return empty;
  return {
    isPinyin: true,
    syllables,
    normalized: numberedSyls.join(' '),
    toneMarked: syllables.join(' '),
  };
}

function cleanHanText(text) {
  const s = String(text ?? '');
  if (!WHITESPACE_RE.test(s)) return s;
  return s.replace(/\s+/gu, '').trim();
}

function extractInlinePair(lineText) {
  const s = String(lineText ?? '').trim();
  if (!hasLatinOrPinyinFast(s) || !hasHanFast(s)) return null;

  // 1. Per-segment furigana like "你[nǐ]好[hǎo]" or "你好[nǐhǎo] 世界[shìjiè]"
  const bracketRe = /([\p{Script=Han}\s]+)\s*[\[［【(（]([^\]］】)）]+)[\]］】)）]/gu;
  const bracketMatches = [...s.matchAll(bracketRe)];
  if (bracketMatches.length) {
    const hanParts = [];
    const pyParts = [];
    let allValid = true;
    for (const m of bracketMatches) {
      const hanPart = cleanHanText(m[1]);
      const tok = extractPinyinTokens(m[2]);
      if (!hanPart || !tok.isPinyin) { allValid = false; break; }
      hanParts.push(hanPart);
      pyParts.push(tok.toneMarked);
    }
    if (allValid && hanParts.length) {
      const rest = s.replace(bracketRe, '').trim();
      const extraHan = HAN.test(rest) ? cleanHanText(rest) : '';
      const han = extraHan ? cleanHanText(s.replace(/[\[［【(（][^\]］】)）]+[\]］】)）]/gu, '')) : hanParts.join('');
      return { han, pinyin: pyParts.join(' '), source: 'inline' };
    }
  }

  // 2. Leading or trailing Pinyin separated by space / colon / dash on the same line:
  // e.g. "你好 - nǐ hǎo", "你好: nǐ hǎo", "nǐ hǎo 你好"
  const strippedHan = s.replace(/[\p{Script=Han}\u3000-\u303F\uFF00-\uFFEF]+/gu, ' ').trim();
  if (strippedHan) {
    const tok = extractPinyinTokens(strippedHan);
    if (tok.isPinyin) {
      const hanOnly = [...s].filter((ch) => HAN.test(ch) || /[，。！？、；：]/.test(ch)).join('');
      if (HAN.test(hanOnly)) {
        return { han: hanOnly, pinyin: tok.toneMarked, source: 'inline' };
      }
    }
  }

  return null;
}

function boxOf(bbox) {
  if (!bbox) return null;
  if (Array.isArray(bbox) && bbox.length >= 4) {
    const [x, y, w, h] = bbox;
    return { x0: x, y0: y, x1: x + w, y1: y + h };
  }
  if (typeof bbox.x0 === 'number' && typeof bbox.y0 === 'number' &&
      typeof bbox.x1 === 'number' && typeof bbox.y1 === 'number') {
    return bbox;
  }
  return null;
}

function spatiallyClose(aBox, bBox) {
  if (!aBox || !bBox) return null;
  const aH = Math.max(1, aBox.y1 - aBox.y0);
  const bH = Math.max(1, bBox.y1 - bBox.y0);
  const maxH = Math.max(aH, bH);
  // Horizontal overlap or close horizontal alignment
  const overlapX = Math.min(aBox.x1, bBox.x1) - Math.max(aBox.x0, bBox.x0);
  const minW = Math.max(1, Math.min(aBox.x1 - aBox.x0, bBox.x1 - bBox.x0));
  if (overlapX < -maxH * 0.5 && overlapX / minW < 0.15) return null;

  // Vertical gap between the two boxes
  const aAbove = aBox.y1 <= bBox.y0 + maxH * 0.35;
  const bAbove = bBox.y1 <= aBox.y0 + maxH * 0.35;
  if (!aAbove && !bAbove) return null;
  const gap = aAbove ? Math.max(0, bBox.y0 - aBox.y1) : Math.max(0, aBox.y0 - bBox.y1);
  if (gap > maxH * 2.5) return null;
  return { gap, direction: aAbove ? 'above' : 'below' };
}

/**
 * Classify grabbed text or structured OCR `{ text, lines }` into Hanzi lines,
 * Pinyin lines, spatially/inline paired `{ han, pinyin, source }` entries, and
 * an overall mode (`'paired' | 'pinyin' | 'han' | 'none'`).
 */
export function parseGrabbedChinese(input) {
  let rawLines = [];
  if (typeof input === 'string') {
    rawLines = input.split(/\r?\n/).map((text) => ({ text, bbox: null }));
  } else if (input && typeof input === 'object') {
    if (Array.isArray(input.lines) && input.lines.length) {
      rawLines = input.lines.map((l) => (typeof l === 'string'
        ? { text: l, bbox: null }
        : { text: String(l?.text ?? ''), bbox: boxOf(l?.bbox) }));
    } else if (typeof input.text === 'string') {
      rawLines = input.text.split(/\r?\n/).map((text) => ({ text, bbox: null }));
    }
  }

  const classified = [];
  const hanLines = [];
  const pinyinLines = [];
  const pairs = [];

  for (const item of rawLines) {
    const raw = String(item.text ?? '').trim();
    if (!raw) continue;
    if (hasHanFast(raw)) {
      const inline = extractInlinePair(raw);
      if (inline) {
        hanLines.push(inline.han);
        pinyinLines.push(inline.pinyin);
        pairs.push(inline);
        classified.push({ kind: 'paired', ...inline, bbox: item.bbox, matched: true });
      } else {
        const han = cleanHanText(raw);
        if (han) {
          hanLines.push(han);
          classified.push({ kind: 'han', text: han, bbox: item.bbox, matched: false });
        }
      }
    } else {
      const tok = extractPinyinTokens(raw);
      if (tok.isPinyin) {
        pinyinLines.push(tok.toneMarked);
        classified.push({
          kind: 'pinyin',
          text: tok.toneMarked,
          normalized: tok.normalized,
          syllables: tok.syllables,
          bbox: item.bbox,
          matched: false,
        });
      }
    }
  }

  // Pair unmatched Pinyin lines with unmatched Han lines.
  const hasBoxes = classified.some((c) => c.bbox);
  if (hasBoxes) {
    const hanBoxes = [];
    let maxHanH = 1;
    for (let i = 0; i < classified.length; i++) {
      const c = classified[i];
      if (c.kind === 'han' && !c.matched && c.bbox) {
        const h = Math.max(1, c.bbox.y1 - c.bbox.y0);
        if (h > maxHanH) maxHanH = h;
        hanBoxes.push({ c, idx: i, y0: c.bbox.y0, y1: c.bbox.y1 });
      }
    }
    if (hanBoxes.length) {
      // Sort by y0 so each Pinyin box only scans spatially nearby Han boxes.
      hanBoxes.sort((a, b) => a.y0 - b.y0 || a.idx - b.idx);
      const nHan = hanBoxes.length;
      for (let i = 0; i < classified.length; i++) {
        const py = classified[i];
        if (py.kind !== 'pinyin' || py.matched || !py.bbox) continue;
        const pyBox = py.bbox;
        const pyH = Math.max(1, pyBox.y1 - pyBox.y0);
        const searchMaxH = Math.max(pyH, maxHanH);
        const minY0 = pyBox.y0 - searchMaxH * 3.5;
        const maxY0 = pyBox.y1 + searchMaxH * 2.5;

        // Binary search for first hanBox with y0 >= minY0
        let lo = 0;
        let hi = nHan;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (hanBoxes[mid].y0 < minY0) lo = mid + 1;
          else hi = mid;
        }

        let best = null;
        let bestIdx = Infinity;
        for (let j = lo; j < nHan; j++) {
          const hb = hanBoxes[j];
          if (hb.y0 > maxY0) break;
          if (hb.c.matched) continue;
          const rel = spatiallyClose(pyBox, hb.c.bbox);
          if (!rel) continue;
          // Slight preference for Pinyin-above-Hanzi (ruby) on ties; preserve
          // original `classified` order on exact score ties.
          const score = rel.gap + (rel.direction === 'below' ? 2 : 0);
          if (!best || score < best.score || (score === best.score && hb.idx < bestIdx)) {
            best = { h: hb.c, rel, score };
            bestIdx = hb.idx;
          }
        }
        if (best) {
          py.matched = true;
          best.h.matched = true;
          pairs.push({ han: best.h.text, pinyin: py.text, source: best.rel.direction });
        }
      }
    }
  }

  // Fallback adjacent-line pairing for lines without bboxes (or remaining adjacent unmatched pairs).
  for (let i = 0; i < classified.length; i++) {
    const cur = classified[i];
    if (cur.matched) continue;
    const next = classified[i + 1];
    if (!next || next.matched) continue;
    if (cur.kind === 'pinyin' && next.kind === 'han') {
      cur.matched = next.matched = true;
      pairs.push({ han: next.text, pinyin: cur.text, source: 'above' });
    } else if (cur.kind === 'han' && next.kind === 'pinyin') {
      cur.matched = next.matched = true;
      pairs.push({ han: cur.text, pinyin: next.text, source: 'below' });
    }
  }

  let mode = 'none';
  if (pairs.length > 0 || (hanLines.length > 0 && pinyinLines.length > 0)) mode = 'paired';
  else if (hanLines.length > 0) mode = 'han';
  else if (pinyinLines.length > 0) mode = 'pinyin';

  return {
    mode,
    hanLines,
    pinyinLines,
    pairs,
    hanText: hanLines.join('\n'),
    pinyinText: pinyinLines.join('\n'),
  };
}

async function resolveClause(clause, candidatesFn, { script, limit }) {
  const query = normalizeToneDigits(marksToNumbers(normalizeOcrPinyin(clause)))
    .toLowerCase()
    .replace(/[^a-züê1-5\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!query) return { best: '', alternatives: [], query: '' };

  const res = await candidatesFn(query, { script, limit: Math.max(limit, 12) });
  const items = Array.isArray(res?.items) ? res.items : [];
  const full = items.filter((it) => it?.text && it.consumed >= query.length);

  const alternatives = [];
  const seen = new Set();
  const pushAlt = (text, pinyin, gloss = '') => {
    if (!text || seen.has(text)) return;
    seen.add(text);
    alternatives.push({
      text,
      pinyin: pinyin ? numbersToMarks(pinyin) : '',
      gloss: gloss || '',
    });
  };

  for (const it of full) {
    pushAlt(it.text, it.pinyin || res?.reading || '', it.gloss || '');
    if (alternatives.length >= limit) break;
  }

  // If no single candidate covered the full clause, stitch greedily step-by-step.
  if (!alternatives.length) {
    let rest = query;
    let stitchedText = '';
    const stitchedPinyin = [];
    for (let step = 0; rest && step < 40; step++) {
      const stepRes = step === 0 ? res : await candidatesFn(rest, { script, limit: 6 });
      const top = stepRes?.items?.[0];
      if (!top?.text || !top.consumed) break;
      stitchedText += top.text;
      if (top.pinyin) stitchedPinyin.push(numbersToMarks(top.pinyin));
      rest = rest.slice(top.consumed).replace(/^[\s']+/, '');
    }
    if (stitchedText) {
      pushAlt(stitchedText, stitchedPinyin.join(' '), '');
    }
    // Also surface top partial candidates if they differ.
    for (const it of items) {
      if (alternatives.length >= limit) break;
      if (it?.text) pushAlt(it.text, it.pinyin || '', it.gloss || '');
    }
  }

  return { best: alternatives[0]?.text || '', alternatives, query };
}

/**
 * Resolve grabbed Pinyin (single-word, multi-word, multi-clause, or multi-line)
 * into ranked Hanzi/Kanji candidates using the Chinese IME `candidates` API.
 */
export async function resolvePinyinToHanzi(pinyinText, candidatesFn, opts = {}) {
  const script = opts.script || 'simplified';
  const limit = opts.limit || 8;
  const cleaned = normalizeOcrPinyin(pinyinText);
  if (!cleaned || typeof candidatesFn !== 'function') {
    return { best: '', alternatives: [], query: '' };
  }

  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { best: '', alternatives: [], query: '' };

  // Single line without clause punctuation: return direct ranked candidates.
  const clauseSplitRe = /([,.;:!?，。！？；：]+)/;
  if (lines.length === 1 && !clauseSplitRe.test(lines[0])) {
    return resolveClause(lines[0], candidatesFn, { script, limit });
  }

  // Multi-line or multi-clause: resolve sequentially (important for client.candidates
  // which drops superseded concurrent requests) and assemble full text + alternatives.
  const lineResults = [];
  const queries = [];
  for (const line of lines) {
    const parts = line.split(clauseSplitRe);
    const resolvedParts = [];
    for (const part of parts) {
      if (!part) continue;
      if (clauseSplitRe.test(part)) {
        const mapped = part
          .replace(/,/g, '，')
          .replace(/\./g, '。')
          .replace(/\?/g, '？')
          .replace(/!/g, '！')
          .replace(/;/g, '；')
          .replace(/:/g, '：');
        resolvedParts.push({ text: mapped, pinyin: '', isPunct: true, alts: [] });
        continue;
      }
      if (!part.trim()) continue;
      const r = await resolveClause(part, candidatesFn, { script, limit });
      if (r.query) queries.push(r.query);
      resolvedParts.push({
        text: r.best,
        pinyin: r.alternatives[0]?.pinyin || '',
        gloss: r.alternatives[0]?.gloss || '',
        isPunct: false,
        alts: r.alternatives,
      });
    }
    lineResults.push(resolvedParts);
  }

  const bestLines = lineResults.map((parts) => parts.map((p) => p.text).join('')).filter(Boolean);
  const best = bestLines.join('\n');
  const bestPinyin = lineResults
    .map((parts) => parts.filter((p) => !p.isPunct && p.pinyin).map((p) => p.pinyin).join(' '))
    .filter(Boolean)
    .join('\n');

  const alternatives = [];
  const seen = new Set();
  if (best) {
    seen.add(best);
    alternatives.push({ text: best, pinyin: bestPinyin, gloss: '' });
  }

  // Offer alternative combinations by substituting top alternatives in the first multi-alt clause.
  for (let li = 0; li < lineResults.length && alternatives.length < limit; li++) {
    for (let pi = 0; pi < lineResults[li].length && alternatives.length < limit; pi++) {
      const slot = lineResults[li][pi];
      if (slot.isPunct || slot.alts.length <= 1) continue;
      for (const alt of slot.alts.slice(1)) {
        if (alternatives.length >= limit) break;
        const candidateText = lineResults
          .map((parts, rli) => parts.map((p, rpi) => (rli === li && rpi === pi ? alt.text : p.text)).join(''))
          .filter(Boolean)
          .join('\n');
        if (candidateText && !seen.has(candidateText)) {
          seen.add(candidateText);
          alternatives.push({ text: candidateText, pinyin: alt.pinyin || bestPinyin, gloss: alt.gloss || '' });
        }
      }
    }
  }

  return { best, alternatives, query: queries.join(' ') };
}

function escapeHtml(s) {
  const str = String(s ?? '');
  if (!HTML_SPECIAL_RE.test(str)) return str;
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fastNumbersToMarks(text) {
  if (!text) return '';
  if (!DIGIT_0_5_RE.test(text) && !COMBINING_RE.test(text)) return text;
  // If any tone digit is immediately followed by a letter (joined or mid-syllable
  // like "ni3hao3" / "zhon1g") or combining marks are present, use full numbersToMarks.
  if (/[0-5][A-Za-zÜüÊê:]/.test(text) || COMBINING_RE.test(text)) {
    return numbersToMarks(text);
  }
  return text.replace(/([A-Za-zÜüÊê:]+)([0-5])/g, (all, letters, d) => {
    const low = letters.toLowerCase();
    const hit = SINGLE_SYL_MAP.get(`${low}${d}`);
    if (hit) {
      // Preserve capitalization if the input was capitalized.
      if (letters.charCodeAt(0) < 97 && letters.charCodeAt(0) >= 65) {
        return markTone(letters, Number(d));
      }
      return hit.syl;
    }
    const fixed = (U_COLON_RE.test(low) || U_V_RE.test(low))
      ? low.replace(/u:|v/g, 'ü').replace(/([jqxy])ü/g, '$1u')
      : low;
    const hitFixed = SINGLE_SYL_MAP.get(`${fixed}${d}`);
    if (hitFixed) {
      if (letters.charCodeAt(0) < 97 && letters.charCodeAt(0) >= 65) {
        return markTone(letters, Number(d));
      }
      return hitFixed.syl;
    }
    const parts = segmentFast(fixed);
    if (!parts) return all;
    const last = parts[parts.length - 1];
    const table = SYL_MARKED_BY_TONE.get(last);
    const tone = Number(d);
    const markedLast = tone >= 1 && tone <= 4 && table ? table[tone] : last;
    if (parts.length === 1) return markedLast;
    return parts.slice(0, -1).join('') + markedLast;
  });
}

function formatRubyHtmlLine(hanLine, pinyinLine) {
  const h = String(hanLine ?? '').trim();
  const p = String(pinyinLine ?? '').trim();
  if (!h) return '';
  if (!p) return escapeHtml(h);

  const syllables = p.includes('\t') || p.includes('  ')
    ? p.split(/\s+/).filter(Boolean)
    : p.split(' ');

  if (!SURROGATE_RE.test(h)) {
    let hanCount = 0;
    for (let i = 0; i < h.length; i++) {
      if (isBmpHan(h.charCodeAt(i))) hanCount++;
    }
    if (hanCount > 0 && syllables.length === hanCount) {
      const pSafe = !HTML_SPECIAL_RE.test(p);
      const hSafe = !HTML_SPECIAL_RE.test(h);
      let out = '';
      let inRuby = false;
      let si = 0;
      if (pSafe && hSafe) {
        for (let i = 0; i < h.length; i++) {
          const ch = h[i];
          if (isBmpHan(h.charCodeAt(i))) {
            if (!inRuby) { out += '<ruby>'; inRuby = true; }
            out += `${ch}<rt>${syllables[si++]}</rt>`;
          } else {
            if (inRuby) { out += '</ruby>'; inRuby = false; }
            out += ch;
          }
        }
      } else {
        for (let i = 0; i < h.length; i++) {
          const ch = h[i];
          if (isBmpHan(h.charCodeAt(i))) {
            if (!inRuby) { out += '<ruby>'; inRuby = true; }
            out += `${ch}<rt>${pSafe ? syllables[si++] : escapeHtml(syllables[si++])}</rt>`;
          } else {
            if (inRuby) { out += '</ruby>'; inRuby = false; }
            out += hSafe ? ch : escapeHtml(ch);
          }
        }
      }
      if (inRuby) out += '</ruby>';
      return out;
    }
    return `<ruby>${escapeHtml(h)}<rt>${escapeHtml(p)}</rt></ruby>`;
  }

  const chars = [...h];
  const hanCount = chars.filter((c) => HAN.test(c)).length;

  if (hanCount > 0 && syllables.length === hanCount) {
    // Align per-character inside contiguous <ruby> runs.
    let out = '';
    let inRuby = false;
    let si = 0;
    for (const ch of chars) {
      if (HAN.test(ch)) {
        if (!inRuby) { out += '<ruby>'; inRuby = true; }
        out += `${escapeHtml(ch)}<rt>${escapeHtml(syllables[si++])}</rt>`;
      } else {
        if (inRuby) { out += '</ruby>'; inRuby = false; }
        out += escapeHtml(ch);
      }
    }
    if (inRuby) out += '</ruby>';
    return out;
  }

  return `<ruby>${escapeHtml(h)}<rt>${escapeHtml(p)}</rt></ruby>`;
}

/**
 * Format Hanzi + Pinyin for styled clipboard copy.
 * Formats: 'han' | 'pinyin' | 'bracket' | 'paren' | 'html'
 */
export function formatStyledCopy(han, pinyin, format = 'han') {
  const h = String(han ?? '').trim();
  if (format === 'han') return h;
  const pRaw = String(pinyin ?? '').trim();
  if (format === 'pinyin') return fastNumbersToMarks(pRaw);

  const hanLines = h ? h.split(/\r?\n/) : [];
  const pyLines = pRaw ? pRaw.split(/\r?\n/) : [];
  const sameLineCount = hanLines.length === pyLines.length;

  if (format === 'bracket') {
    if (!h) return fastNumbersToMarks(pRaw);
    if (!pRaw) return h;
    if (sameLineCount) {
      return hanLines.map((hl, i) => {
        const pl = fastNumbersToMarks(pyLines[i].trim());
        return pl ? `${hl}[${pl}]` : hl;
      }).join('\n');
    }
    return `${h}[${fastNumbersToMarks(pRaw)}]`;
  }

  if (format === 'paren') {
    if (!h) return fastNumbersToMarks(pRaw);
    if (!pRaw) return h;
    if (sameLineCount) {
      return hanLines.map((hl, i) => {
        const pl = fastNumbersToMarks(pyLines[i].trim());
        return pl ? `${hl} (${pl})` : hl;
      }).join('\n');
    }
    return `${h} (${fastNumbersToMarks(pRaw)})`;
  }

  if (format === 'html') {
    if (!h) return escapeHtml(fastNumbersToMarks(pRaw));
    if (sameLineCount) {
      const out = new Array(hanLines.length);
      for (let i = 0; i < hanLines.length; i++) {
        out[i] = formatRubyHtmlLine(hanLines[i], fastNumbersToMarks(pyLines[i]));
      }
      return out.join('<br>');
    }
    return formatRubyHtmlLine(h, fastNumbersToMarks(pRaw));
  }

  return h;
}
