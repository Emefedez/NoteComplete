export const SOURCES = ['text', 'pdf', 'ocr', 'audio'];
const FUZZY = new Set(['ocr', 'audio']);

export function normalize(text) {
  return unaccent(text).toLowerCase();
}
const unaccent = (text) => String(text).normalize('NFD').replace(/\p{M}+/gu, '');
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;
const pieces = token => (CJK.test(token) ? token.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) : [token]);
export function words(text) {
  return (normalize(text).match(/[\p{L}\p{N}]+/gu) || []).flatMap(pieces);
}

export function withinOneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

export function matchWord(query, word, fuzzy, whole = false) {
  if (word === query) return 3;
  if (whole || query.length < 2) return 0;
  if (word.startsWith(query)) return 2;
  if (fuzzy && query.length >= 5 && (withinOneEdit(query, word) || (word.length > query.length && withinOneEdit(query, word.slice(0, query.length))))) return 1;
  return 0;
}

function strictForm(text, matchCase) {
  const value = String(text).normalize('NFC');
  return matchCase ? value : value.toLowerCase();
}
function wordForm(word, options) {
  if (options.fuzzy === false) return strip(strictForm(word.text, options.matchCase));
  return options.matchCase ? word.normCase : word.norm;
}
const wordScore = (term, word, fuzzy, o = {}) => {
  let score = matchWord(term, wordForm(word, o), fuzzy, o.wholeWord);
  const alternatives = o.fuzzy === false ? word.alts : o.matchCase ? word.altCase : word.altNorms;
  for (const alt of alternatives || []) {
    const value = o.fuzzy === false ? strip(strictForm(alt, o.matchCase)) : alt;
    score = Math.max(score, matchWord(term, value, fuzzy, o.wholeWord));
  }
  return score;
};
const strip = text => text.replace(/[^\p{L}\p{N}]+/gu, '');
const clean = text => strip(normalize(text));
const cleanCase = text => strip(unaccent(text));

export function queryTerms(query, { matchCase = false, fuzzy } = {}) {
  const form = fuzzy === false ? text => strictForm(text, matchCase) : matchCase ? unaccent : normalize;
  return String(query).trim().split(/\s+/).filter(Boolean).flatMap((token) => {
    const parts = form(token).match(/[\p{L}\p{N}]+/gu) || [];
    if (parts.length > 1 && !CJK.test(token)) return [parts.join('')];
    return parts.flatMap(pieces);
  });
}

export function findPattern(query, { matchCase = false, wholeWord = false } = {}) {
  try {
    const body = wholeWord ? `(?<![\\p{L}\\p{N}])(?:${query})(?![\\p{L}\\p{N}])` : query;
    return { pattern: new RegExp(body, matchCase ? 'gu' : 'giu') };
  } catch (error) {
    return { error: error.message };
  }
}

function split(word) {
  if (!CJK.test(word.text)) return [word];
  const parts = word.text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\s]+/gu) || [];
  if (parts.length < 2) return [word];
  const { alts, ...rest } = word;
  return parts.map((text, i) => ({ ...rest, text, ...(word.box ? { box: [word.box[0] + (word.box[2] * i) / parts.length, word.box[1], word.box[2] / parts.length, word.box[3]] } : {}) }));
}

function scoreAt(term, list, j, fuzzy, o = {}) {
  const m = wordScore(term, list[j], fuzzy, o);
  if (m) return [m, j];
  const first = wordForm(list[j], o);
  if (term.length > 1 && first && term.startsWith(first)) {
    let joined = '';
    for (let k = j; k < list.length && k < j + 12; k++) {
      joined += wordForm(list[k], o);
      if (joined === term) return [3, k];
      if (!term.startsWith(joined)) break;
    }
  }
  if (!list[j].py) return [0, j];
  let spelled = '';
  for (let k = j; k < list.length && list[k].py; k++) {
    spelled += list[k].py;
    if (spelled === term) return [3, k];
    if (!term.startsWith(spelled)) break;
  }
  return [0, j];
}
const span = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => from + k);

export class SearchIndex {
  constructor() { this.units = []; }
  add(unit) {
    const prepared = { ...unit, words: unit.words.flatMap(split).map(w => ({ ...w, norm: clean(w.text), normCase: cleanCase(w.text), ...(w.alts?.length ? { altNorms: w.alts.map(clean).filter(Boolean), altCase: w.alts.map(cleanCase).filter(Boolean) } : {}) })).filter(w => w.norm) };
    if (prepared.words.length) this.units.push(prepared);
  }
  remove(predicate) { this.units = this.units.filter(u => !predicate(u)); }
  needsPinyin() { return this.units.some(u => !u.pinyin && u.words.some(w => HAN.test(w.text))); }
  async addPinyin(annotate) {
    for (const unit of this.units) {
      if (unit.pinyin || !unit.words.some(w => HAN.test(w.text))) continue;
      unit.pinyin = true;
      const text = unit.words.map(w => w.text).join(''), at = [];
      unit.words.forEach((w, i) => { for (let k = 0; k < w.text.length; k++) at.push(i); });
      for (const a of await annotate(text).catch(() => [])) {
        let index = a.start;
        [...(a.text ?? text.slice(a.start, a.end))].forEach((char, k) => {
          const word = unit.words[at[index]];
          if (a.pinyin?.[k] && word && word.text === char) word.py = clean(a.pinyin[k]);
          index += char.length;
        });
      }
    }
  }
  has(predicate) { return this.units.some(predicate); }
  search(query, limit = 500, options = {}) {
    if (options.regex) return this.searchPattern(query, limit, options);
    const terms = queryTerms(query, options);
    if (!terms.length) return [];
    const hits = [];
    for (const unit of this.units) {
      const fuzzy = options.fuzzy ?? FUZZY.has(unit.source), list = unit.words;
      const window = Math.max(terms.length * 4, 6);
      const used = new Set();
      for (let i = 0; i < list.length; i++) {
        const [first, firstEnd] = scoreAt(terms[0], list, i, fuzzy, options);
        if (!first || used.has(i)) continue;
        const matched = span(i, firstEnd);
        let score = first, at = firstEnd, extra = firstEnd - i;
        for (const term of terms.slice(1)) {
          let found = -1, end = -1, best = 0;
          for (let j = at + 1; j < Math.min(list.length, i + window + extra); j++) {
            const [m, last] = scoreAt(term, list, j, fuzzy, options);
            if (m > best) { best = m; found = j; end = last; if (m === 3) break; }
          }
          if (found < 0) { score = 0; break; }
          score += best + (found === at + 1 ? 1 : 0);
          matched.push(...span(found, end));
          extra += end - found;
          at = end;
        }
        if (!score) continue;
        for (const k of matched) used.add(k);
        const from = Math.max(0, i - 6), to = Math.min(list.length, at + 7);
        hits.push({
          page: unit.page, source: unit.source, label: unit.label, recordingId: unit.recordingId,
          position: i, score,
          boxes: matched.map(k => list[k].box).filter(Boolean),
          time: list[i].time,
          snippet: list.slice(from, to).reduce((s, w, k, all) => s + (k && !(CJK.test(w.text) && CJK.test(all[k - 1].text)) ? ' ' : '') + w.text, ''),
          matched: matched.map(k => list[k].text),
        });
      }
    }
    return sortHits(hits, limit);
  }
  searchPattern(query, limit = 500, options = {}) {
    this.patternError = '';
    if (!String(query).length) return [];
    const { pattern, error } = findPattern(query, options);
    if (!pattern) { this.patternError = error; return []; }
    const hits = [];
    for (const unit of this.units) {
      const list = unit.words, starts = [];
      let text = '';
      for (const w of list) { starts.push(text.length); text += (options.fuzzy === false ? w.text : unaccent(w.text)) + ' '; }
      pattern.lastIndex = 0;
      for (let m; (m = pattern.exec(text)) && hits.length < limit * 4;) {
        if (!m[0].length) { pattern.lastIndex++; continue; }
        const wordAt = (offset) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; } return lo; };
        const i = wordAt(m.index), end = wordAt(m.index + m[0].length - 1);
        const from = Math.max(0, i - 6), to = Math.min(list.length, end + 7);
        hits.push({
          page: unit.page, source: unit.source, label: unit.label, recordingId: unit.recordingId,
          position: i, score: 3,
          boxes: span(i, end).map(k => list[k].box).filter(Boolean),
          time: list[i].time,
          snippet: list.slice(from, to).map(w => w.text).join(' '),
          matched: span(i, end).map(k => list[k].text),
        });
      }
    }
    return sortHits(hits, limit);
  }
}
function sortHits(hits, limit) {
  const order = s => SOURCES.indexOf(s);
  hits.sort((a, b) => a.page - b.page || order(a.source) - order(b.source) || (a.time ?? a.position) - (b.time ?? b.position));
  return hits.slice(0, limit);
}
