import { fuzzyEnabled } from './fuzzy-search.js';
import { SearchIndex } from './search-index.js';
import { parse } from './parse-spinner.js';
import { ocrWorker, recognizePage, lineWords, voteWords, ocrPasses, readPagePasses, readPageFast, terminateFastWorker, pageHasInk, hasPdfText, OCR_LANGUAGES } from './ocr.js';
import { loadFastOcrEnabled, saveFastOcrEnabled, createFastOcrScheduler, FAST_OCR_MAX_DIM, FAST_OCR_MIN_PDF_WORDS } from './fast-ocr.js';
import { loadDictionary, releaseDictionaries, correctWords, isWord as isLexiconWord, DICTIONARY_LANGUAGES } from './ocr-dictionary.js';
import { textLayer } from './text-layer.js';
import { transcriptText } from './ai-context.js';
import { joinWordsSmart } from './grab-ocr.js';
import { isIdentityTransform, transformedPageSize, sourceToDisplayRect, mapTextWords } from './page-transforms.js';

const $ = id => document.getElementById(id);
const ns = 'http://www.w3.org/2000/svg';
const BADGE = { text: 'Text', pdf: 'PDF', ocr: 'OCR', audio: 'Audio' };
const clock = seconds => { const s = Math.max(0, Math.floor(seconds)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export async function noteFingerprint(file) {
  if (!globalThis.crypto?.subtle) return `${file.name}|${file.size}`;
  const head = await file.slice(0, 65536).arrayBuffer(), tail = await file.slice(Math.max(0, file.size - 65536)).arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', await new Blob([String(file.size), head, tail]).arrayBuffer());
  return 'note-v1:' + [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export const PDF_WORDS = 4;
export const PDF_LRU_LIMIT = 24;
export const pdfSource = (view) => {
  const bg = view.pdf_background;
  return [bg.resource_id, bg.page_index, (bg.rect || []).join(','), view.size.join(',')].join('|');
};
export const emptyStore = () => ({ pdf: {}, ocr: {}, pdfFrom: {}, pdfWords: PDF_WORDS, text: {}, audio: {}, pages: {} });
export const plainText = words => (words || []).map(w => w.text).join(' ');
export function ocrEntryWords(entry) {
  if (!entry) return [];
  if (Array.isArray(entry)) return entry;
  return Array.isArray(entry.words) ? entry.words : [];
}
export function isFastOcrEntry(entry) {
  return Boolean(entry && !Array.isArray(entry) && entry.fast === true);
}
export function isFullOcrEntry(entry) {
  return Boolean(entry && (Array.isArray(entry) || !entry.fast));
}

export function reviewedWords(original, draft) {
  return original.flatMap((word, i) => {
    const text = draft[i].trim();
    if (!text) return [];
    return text === word.text ? [word] : [{ text, box: word.box, confidence: 100 }];
  });
}

export function findController({
  call, library, backgrounds, panels, jump, audio, status, pageCanvas, documentInfo, jobs,
  currentPage = () => 0, isBusy = () => false, fastRecognize = readPageFast,
  fastOcrStorage = globalThis.localStorage, fastOcrOptions = {},
  pageTransform = () => null,
  onTextLayerReady = null,
}) {
  let index = new SearchIndex(), fingerprint = '', stored = emptyStore();
  let building = null, generation = 0, hits = [], current = -1, debounce = 0, ocrRun = null, loading = null;
  let pdfOrder = new Set(), pdfEvicted = false, pendingPdf = {}, pendingPdfFrom = {};
  let sources = new Set(['text', 'pdf', 'ocr', 'audio']);
  try { const saved = JSON.parse(localStorage.getItem('notecomplete-find-sources')); if (Array.isArray(saved) && saved.length) sources = new Set(saved); } catch {   }

  const isOpen = () => !$('findBar').hidden;
  const pdfKey = (slot) => String(slot);
  function touchPdf(slot) {
    const key = pdfKey(slot);
    pdfOrder.delete(key);
    pdfOrder.add(key);
  }
  function visibleSlots() {
    const keep = new Set();
    for (const p of panels() || []) {
      if (!p?.near) continue;
      const slot = p.view?.slot ?? p.index;
      if (slot !== undefined && slot !== null) keep.add(pdfKey(slot));
    }
    return keep;
  }
  function evictPdf(limit = PDF_LRU_LIMIT, { keep = null, force = false } = {}) {
    if (!force && isOpen()) return 0;
    for (const key of Object.keys(stored.pdf)) if (!pdfOrder.has(key)) pdfOrder.add(key);
    let evicted = 0;
    for (const key of [...pdfOrder]) {
      if (pdfOrder.size <= limit) break;
      if (keep && keep.has(key)) continue;
      pdfOrder.delete(key);
      if (key in stored.pdf) {
        delete stored.pdf[key];
        delete stored.pdfFrom[key];
        evicted++;
      }
    }
    if (evicted) pdfEvicted = true;
    return evicted;
  }
  function trim({ keepVisible = true } = {}) {
    if (persistTimer) persist();
    return evictPdf(0, { keep: keepVisible ? visibleSlots() : null, force: true });
  }
  function hibernate() {
    return trim({ keepVisible: false });
  }

  function reset(nextFingerprint) {
    generation++; building = null; loading = null; ocrRun?.cancel();
    clearTimeout(persistTimer); persistTimer = 0;
    pdfOrder.clear(); pdfEvicted = false; pendingPdf = {}; pendingPdfFrom = {};
    pageSlots.clear(); fastOcrRev = 0;
    index = new SearchIndex(); fingerprint = nextFingerprint || ''; stored = emptyStore();
    hits = []; current = -1;
    fastOcr.reset();
    close();
  }
  function saveStored(note, data, mergeEvicted, extraPdf, extraPdfFrom) {
    if (!note) return Promise.resolve();
    const hasExtra = extraPdf && Object.keys(extraPdf).length > 0;
    if (!mergeEvicted && !hasExtra) return library.saveSearchData(note, data);
    return Promise.resolve(library.searchData(note)).then((kept) => {
      const sameVersion = kept && kept.pdfWords === PDF_WORDS;
      const merged = {
        ...data,
        pdf: { ...(sameVersion ? kept.pdf : {}), ...(extraPdf || {}), ...data.pdf },
        pdfFrom: { ...(sameVersion ? kept.pdfFrom : {}), ...(extraPdfFrom || {}), ...data.pdfFrom },
      };
      return library.saveSearchData(note, merged);
    });
  }
  function persist() {
    clearTimeout(persistTimer);
    persistTimer = 0;
    if (!fingerprint) return Promise.resolve();
    const note = fingerprint;
    const snapshot = { ...stored, pdf: { ...stored.pdf }, pdfFrom: { ...stored.pdfFrom } };
    const extraPdf = pendingPdf, extraPdfFrom = pendingPdfFrom;
    pendingPdf = {}; pendingPdfFrom = {};
    return saveStored(note, snapshot, pdfEvicted, extraPdf, extraPdfFrom);
  }
  let persistTimer = 0;
  function persistSoon() {
    clearTimeout(persistTimer);
    const note = fingerprint;
    persistTimer = setTimeout(() => {
      persistTimer = 0;
      if (note && note === fingerprint) persist();
    }, 2000);
  }
  async function load({ full = false } = {}) {
    const token = generation;
    if (!loading) {
      loading = (async () => {
        const kept = fingerprint ? await library.searchData(fingerprint) : null;
        if (token === generation && kept && (kept.pdf || kept.ocr || kept.text)) {
          const current = kept.pdfWords === PDF_WORDS;
          stored = {
            ...emptyStore(),
            pdf: current ? { ...kept.pdf } : {},
            pdfFrom: current ? { ...(kept.pdfFrom || {}) } : {},
            ocr: kept.ocr || {}, text: kept.text || {}, audio: kept.audio || {}, pages: kept.pages || {},
          };
          pdfOrder = new Set(Object.keys(stored.pdf));
          pdfEvicted = false;
          if (!full && !isOpen()) evictPdf(PDF_LRU_LIMIT, { keep: visibleSlots() });
        }
      })();
      return loading;
    }
    await loading;
    if (full && pdfEvicted && token === generation && fingerprint) {
      const kept = await library.searchData(fingerprint);
      if (token === generation && kept && kept.pdfWords === PDF_WORDS && kept.pdf) {
        stored.pdf = { ...kept.pdf, ...stored.pdf };
        stored.pdfFrom = { ...(kept.pdfFrom || {}), ...stored.pdfFrom };
        for (const key of Object.keys(stored.pdf)) if (!pdfOrder.has(key)) pdfOrder.add(key);
        pdfEvicted = false;
      }
    }
  }
  async function readPdfWords(slot, view, { evict = true } = {}) {
    const source = pdfSource(view);
    if (stored.pdf[slot] && stored.pdfFrom[slot] === source) { touchPdf(slot); return false; }
    const token = generation;
    const words = await backgrounds().words(view.pdf_background, view.size).catch(() => []);
    if (token !== generation) return false;
    stored.pdf[slot] = words;
    stored.pdfFrom[slot] = source;
    touchPdf(slot);
    pendingPdf[slot] = words;
    pendingPdfFrom[slot] = source;
    if (evict) evictPdf();
    return true;
  }
  const pageHasPdfText = (slot, page) => hasPdfText(stored.pdf[slot]) || index.units.some(u => u.page === page && u.source === 'pdf' && hasPdfText(u.words));

  function build() {
    if (building) return building;
    const token = generation;
    building = parse.whileParsing((async () => {
      try {
        await load({ full: true });
        if (token !== generation) return;
        const { pages } = documentInfo();
        const timings = new Map();
        let extracted = false;
        const before = JSON.stringify([stored.text, stored.pages]);
        stored.text = {}; stored.pages = {};
        for (let page = 0; page < pages; page++) {
          if (token !== generation) return;
          if (page % 8 === 0) progress(`Indexing page ${page + 1} of ${pages}…`);
          const view = await call('view', { page });
          const slot = view.slot ?? page;
          const typed = [];
          for (const text of view.texts || []) {
            const content = (text.runs || []).map(r => r.text).join('');
            typed.push(content);
            index.add({ page, source: 'text', words: content.split(/\s+/).filter(Boolean).map(t => ({ text: t, box: text.bounds })) });
          }
          stored.pages[slot] = page;
          const ink = plainText(written(view));
          if (typed.join('').trim() || ink) stored.text[slot] = { typed: typed.join('\n').trim(), ink };
          if (view.pdf_background) {
            if (await readPdfWords(slot, view, { evict: false })) extracted = true;
            index.add({ page, source: 'pdf', words: stored.pdf[slot] });
          }
          const recognized = stored.ocr[slot] ? ocrEntryWords(stored.ocr[slot]) : written(view);
          if (recognized.length) index.add({ page, source: 'ocr', words: recognized });
          for (const t of view.timings || []) {
            if (!timings.has(t.recording_id)) timings.set(t.recording_id, []);
            timings.get(t.recording_id).push({ page, start: t.start });
          }
          if (page % 16 === 15) refresh();
        }
        if (extracted || before !== JSON.stringify([stored.text, stored.pages])) await persist();
        pageTimes = timings;
        await addTranscripts(token);
        if (token === generation) { progress(''); refresh(); }
      } finally {
        if (token === generation && !isOpen()) evictPdf();
      }
    })());
    return building;
  }
  let pageTimes = new Map();
  function pageAt(recordingId, time) {
    const list = (pageTimes.get(recordingId) || []).filter(t => t.start <= time).sort((a, b) => b.start - a.start);
    return list[0]?.page ?? audio.entries.find(e => e.recording?.id === recordingId)?.recording?.pages?.[0] ?? 0;
  }
  function addTranscript(entry, words) {
    const recordingId = entry.recording?.id, label = audio.label?.(entry) || 'Recording';
    index.remove(u => u.source === 'audio' && u.assetId === entry.asset.id);
    const text = plainText(words);
    if (stored.audio[entry.asset.id]?.text !== text) { stored.audio[entry.asset.id] = { label, text }; persistSoon(); }
    for (let i = 0; i < words.length; i += 40) {
      const chunk = words.slice(i, i + 48);
      index.add({ page: pageAt(recordingId, chunk[0].start), source: 'audio', assetId: entry.asset.id, recordingId, label, words: chunk.map(w => ({ text: w.text, time: w.start, ...(w.noise ? { noise: true } : {}) })) });
    }
  }
  async function addTranscripts(token) {
    for (const entry of audio.entries || []) {
      if (!entry.asset) continue;
      const words = audio.transcript.results.get(entry.asset.id) || await audio.transcript.cached(entry.asset).catch(() => null);
      if (token !== generation) return;
      if (words?.length) addTranscript(entry, words);
    }
  }

  function progress(text) { $('findProgress').textContent = text; $('findProgress').hidden = !text; }
  function refresh() { if (!$('findBar').hidden) run(); }
  function renderSources(all) {
    const counts = {};
    for (const h of all) counts[h.source] = (counts[h.source] || 0) + 1;
    $('findSources').replaceChildren(...Object.entries(BADGE).map(([source, label]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `find-source ${source}`;
      b.setAttribute('aria-pressed', String(sources.has(source)));
      b.textContent = counts[source] ? `${label} ${counts[source]}` : label;
      b.onclick = () => {
        if (sources.has(source) && sources.size > 1) sources.delete(source); else sources.add(source);
        try { localStorage.setItem('notecomplete-find-sources', JSON.stringify([...sources])); } catch {   }
        run();
      };
      return b;
    }));
  }
  const OPTIONS_KEY = 'notecomplete-find-options';
  let options = { matchCase: false, wholeWord: false, regex: false };
  try { Object.assign(options, JSON.parse(localStorage.getItem(OPTIONS_KEY)) || {}); } catch {   }
  const toggles = { matchCase: 'findCase', wholeWord: 'findWord', regex: 'findRegex' };
  const showOptions = () => { for (const [key, id] of Object.entries(toggles)) $(id)?.setAttribute('aria-pressed', String(!!options[key])); };
  const flip = (key) => {
    options[key] = !options[key];
    try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)); } catch {   }
    showOptions(); current = 0; run();
    $('findResults').hidden = !hits.length;
  };
  for (const [key, id] of Object.entries(toggles)) if ($(id)) $(id).onclick = () => { flip(key); $('findInput').focus(); };
  showOptions();
  let readings = null;
  function run() {
    if (/[a-z]/i.test($('findInput').value) && !readings && index.needsPinyin()) {
      const of = index;
      readings = import('./chinese/ruby.js').then(m => of.addPinyin(m.annotate)).then(() => { readings = null; if (of === index) run(); }, () => { readings = null; });
    }
    const all = index.search($('findInput').value, 500, { ...options, fuzzy: fuzzyEnabled() });
    const invalid = options.regex && !!index.patternError;
    $('findInput').closest('.find-field')?.classList.toggle('invalid', invalid);
    $('findInput').title = invalid ? `Not a valid regular expression: ${index.patternError}` : '';
    renderSources(all);
    hits = all.filter(h => sources.has(h.source));
    current = hits.length ? Math.max(0, Math.min(current, hits.length - 1)) : -1;
    render();
    for (const p of panels()) paint(p);
  }
  function render() {
    $('findCount').textContent = !$('findInput').value.trim() ? '' : hits.length ? `${current + 1} of ${hits.length}` : options.regex && index.patternError ? 'Invalid pattern' : 'No matches';
    $('findPrev').disabled = $('findNext').disabled = !hits.length;
    const list = $('findResults'), fragment = document.createDocumentFragment();
    hits.slice(0, 200).forEach((hit, i) => {
      const item = document.createElement('li'), button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-current', String(i === current));
      const badge = document.createElement('span');
      badge.className = `find-badge ${hit.source}`;
      badge.textContent = BADGE[hit.source];
      const where = document.createElement('span');
      where.className = 'find-where';
      where.textContent = hit.source === 'audio' ? `p. ${hit.page + 1} · ${hit.label} ${clock(hit.time)}` : `p. ${hit.page + 1}`;
      const snippet = document.createElement('span');
      snippet.className = 'find-snippet';
      const marks = new Set(hit.matched);
      for (const [n, word] of hit.snippet.split(' ').entries()) {
        if (n) snippet.append(' ');
        if (marks.has(word)) { const m = document.createElement('mark'); m.textContent = word; snippet.append(m); }
        else snippet.append(word);
      }
      button.append(badge, where, snippet);
      button.onclick = () => go(i);
      item.append(button);
      fragment.append(item);
    });
    list.replaceChildren(fragment);
  }
  function paint(p) {
    if (!p?.el || !p.render) return;
    const t = pageTransform(p);
    const active = t && !isIdentityTransform(t);
    const viewSize = active ? transformedPageSize(t) : p.size;
    const rects = [];
    if (!$('findBar').hidden && hits.length) {
      hits.forEach((hit, i) => {
        if (hit.page !== p.index) return;
        for (const rawBox of hit.boxes) {
          const mapped = active ? sourceToDisplayRect(t, rawBox) : rawBox;
          if (!mapped) continue;
          const [x, y, w, h] = mapped;
          const rect = document.createElementNS(ns, 'rect');
          const pad = Math.max(2, h * 0.12);
          for (const [k, v] of Object.entries({ x: x - pad, y: y - pad, width: w + pad * 2, height: h + pad * 2, rx: pad }))
            rect.setAttribute(k, v);
          rect.setAttribute('class', i === current ? 'find-hit current' : 'find-hit');
          rects.push(rect);
        }
      });
    }
    if (!rects.length) {
      if (p.findLayer) { p.findLayer.remove(); p.findLayer = null; }
      return;
    }
    let layer = p.findLayer;
    if (!layer || !layer.isConnected) {
      layer = document.createElementNS(ns, 'svg');
      layer.classList.add('find-layer');
      layer.setAttribute('aria-hidden', 'true');
      p.el.append(layer);
      p.findLayer = layer;
    }
    layer.setAttribute('viewBox', `0 0 ${viewSize.join(' ')}`);
    layer.replaceChildren(...rects);
  }
  const written = (view) => [...(view.ink_text || []), ...(view.recognized_text || [])].map((w) => ({ text: w.text, box: w.bounds, link: w.link }));
  async function selectable(p, { immediate = false } = {}) {
    const view = p?.view, token = generation;
    if (!view) return;
    clearTimeout(p.textLayerTimer);
    if (!immediate && view.pdf_background) {
      const slot = view.slot ?? p.index;
      if (!(stored.pdf[slot] && stored.pdfFrom[slot] === pdfSource(view))) {
        p.textLayerTimer = setTimeout(() => {
          if (token === generation && p.view === view && p.near && p.el) selectable(p, { immediate: true });
        }, 250);
        return;
      }
    }
    await load();
    if (token !== generation || p.view !== view || !p.el || !p.near) return;
    const slot = view.slot ?? p.index;
    if (view.pdf_background && await readPdfWords(slot, view) && token === generation) persistSoon();
    if (token !== generation || p.view !== view || !p.el || !p.near) return;
    const ocrEntry = stored.ocr[slot];
    const recognized = ocrEntry ? ocrEntryWords(ocrEntry) : written(view);
    const pdf = stored.pdf[slot];
    const t = pageTransform(p);
    const active = t && !isIdentityTransform(t);
    const transformSig = active ? JSON.stringify(t) : '';
    const key = [view.size.join(), ocrEntry ? '' : JSON.stringify(recognized), transformSig].join('|');
    const displaySize = active ? transformedPageSize(t) : view.size;
    if (!pdf?.length && !recognized.length) {
      if (p.textLayer) { p.textLayer.remove(); p.textLayer = null; }
      onTextLayerReady?.(p, { pdf: [], ocr: [], size: displaySize });
      return;
    }
    const pdfWords = active && pdf ? mapTextWords(t, pdf) : pdf;
    const ocrWords = recognized.length ? (active ? mapTextWords(t, recognized) : recognized) : undefined;
    const layer = p.textLayer;
    if (layer && layer.pdf === pdf && layer.ocr === ocrEntry && layer.key === key) {
      if (layer.parentNode !== p.el) p.el.append(layer);
      onTextLayerReady?.(p, { pdf: pdfWords || [], ocr: ocrWords || [], size: displaySize });
      return;
    }
    layer?.remove();
    p.textLayer = Object.assign(textLayer(displaySize, { pdf: pdfWords, ocr: ocrWords }), { pdf, ocr: ocrEntry, key });
    p.el.append(p.textLayer);
    onTextLayerReady?.(p, { pdf: pdfWords || [], ocr: ocrWords || [], size: displaySize });
  }
  function go(i) {
    if (!hits.length) return;
    current = (i + hits.length) % hits.length;
    const hit = hits[current];
    render();
    for (const p of panels()) paint(p);
    const targetPanel = panels().find(p => p.index === hit.page);
    const t = targetPanel ? pageTransform(targetPanel) : null;
    const jumpBox = hit.boxes[0] && t && !isIdentityTransform(t) ? (sourceToDisplayRect(t, hit.boxes[0]) || hit.boxes[0]) : hit.boxes[0];
    jump(hit.page, jumpBox);
    if (hit.source === 'audio') audio.seekRecording(hit.recordingId, hit.time);
    $('findResults').querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }
  function open() {
    if (!documentInfo().pages) return;
    $('findBar').hidden = false;
    $('findToggle')?.setAttribute('aria-expanded', 'true');
    $('findInput').focus(); $('findInput').select();
    build();
    run();
    fastOcr.kick();
  }
  function close() {
    $('findBar').hidden = true;
    $('findResults').hidden = true;
    $('findToggle')?.setAttribute('aria-expanded', 'false');
    evictPdf();
    for (const p of panels()) paint(p);
  }
  document.addEventListener?.('notecomplete:fuzzy', () => { if (!$('findBar').hidden) { current = 0; run(); } });
  $('findInput').oninput = () => { clearTimeout(debounce); debounce = setTimeout(() => { current = 0; run(); $('findResults').hidden = !hits.length; }, 120); };
  $('findInput').onkeydown = event => {
    const altKey = event.altKey && !event.ctrlKey && !event.metaKey && { c: 'matchCase', w: 'wholeWord', r: 'regex' }[event.key.toLowerCase()];
    if (altKey) { event.preventDefault(); flip(altKey); return; }
    if (event.key === 'Enter') { event.preventDefault(); go(current + (event.shiftKey ? -1 : 1)); }
    if (event.key === 'Escape') { event.preventDefault(); close(); }
  };
  $('findNext').onclick = () => go(current + 1);
  $('findPrev').onclick = () => go(current - 1);
  $('findListToggle').onclick = () => { $('findResults').hidden = !$('findResults').hidden || !hits.length; };
  $('findClose').onclick = close;

  const languages = $('ocrLanguage');
  for (const [code, name] of Object.entries(OCR_LANGUAGES)) {
    const option = document.createElement('option');
    option.value = code; option.textContent = name;
    languages.append(option);
  }
  try { for (const option of languages.options) option.selected = (localStorage.getItem('notecomplete-ocr-languages') || 'spa,eng').split(',').includes(option.value); }
  catch { languages.options[0].selected = languages.options[1].selected = true; }
  const qualityPicked = () => document.querySelector('input[name="ocrQuality"]:checked')?.value || 'normal';
  try { const q = document.querySelector(`input[name="ocrQuality"][value="${localStorage.getItem('notecomplete-ocr-quality') || 'normal'}"]`); if (q) q.checked = true; } catch {   }
  try { $('ocrProgressive').checked = localStorage.getItem('notecomplete-ocr-progressive') !== '0'; } catch {   }
  const progressiveShown = () => { $('ocrProgressiveRow').hidden = qualityPicked() !== 'high'; };
  for (const radio of document.querySelectorAll('input[name="ocrQuality"]')) radio.addEventListener('change', progressiveShown);
  progressiveShown();
  async function reviewPage(page) {
    const token = generation;
    const review = $('ocrReview'), message = $('ocrStatus');
    review.disabled = true;
    message.textContent = 'Preparing page…';
    try {
      await load();
      if (token !== generation) return;
      const view = await call('view', { page }), slot = view.slot ?? page;
      const originalEntry = stored.ocr[slot];
      const original = ocrEntryWords(originalEntry);
      if (!original?.length) {
        message.textContent = 'No OCR words on this page. Run recognition first.';
        return;
      }
      const { canvas, scale } = await pageCanvas(page, 1800);
      const stale = () => token !== generation || originalEntry !== stored.ocr[slot] || !!ocrRun;
      if (stale() || !$('ocrDialog').open) { canvas.width = canvas.height = 0; return; }
      message.textContent = '';
      const dialog = document.createElement('dialog');
      dialog.className = 'ocr-dialog';
      dialog.setAttribute('aria-label', 'Review recognized text');
      dialog.innerHTML = `
        <h2>Review page ${page + 1}</h2>
        <p>Uncertain words come first. Edit the word in the orange box or leave it blank to remove it. Only searchable text changes.</p>
        <canvas aria-label="Original page detail" style="width:100%;border-radius:var(--radius)"></canvas>
        <p role="status"></p>
        <input type="text" aria-label="Recognized word" autocomplete="off" />
        <div class="ocr-actions" style="margin-top:12px">
          <button type="button">Previous</button><button type="button">Next</button>
          <button type="button">Cancel</button><button type="button" class="primary">Save changes</button>
        </div>`;
      const crop = dialog.querySelector('canvas'), ctx = crop.getContext('2d');
      crop.width = 1000;
      crop.height = 264;
      const input = dialog.querySelector('input'), counter = dialog.querySelector('[role=status]');
      const [prev, next, cancel, save] = dialog.querySelectorAll('button');
      const draft = original.map(w => w.text);
      const order = original.map((_, i) => i).sort((a, b) => (original[a].confidence ?? 100) - (original[b].confidence ?? 100));
      let at = 0;
      function show(i) {
        at = i;
        prev.disabled = !i;
        next.disabled = i === order.length - 1;
        const word = original[order[i]];
        counter.textContent = `Word ${i + 1} of ${order.length} · ${word.confidence == null ? 'Confidence unknown' : word.confidence + '% confidence'}`;
        const [x, y, w, h] = word.box.map(n => n * scale);
        const zoom = Math.min(5, 800 / w, 94 / h);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, crop.width, crop.height);
        ctx.drawImage(canvas, 500 - (x + w/2)*zoom, 132 - (y + h/2)*zoom, canvas.width*zoom, canvas.height*zoom);
        ctx.strokeStyle = '#ed7900';
        ctx.lineWidth = 4;
        ctx.strokeRect(495 - w*zoom/2, 127 - h*zoom/2, w*zoom + 10, h*zoom + 10);
        input.value = draft[order[i]];
        input.focus();
        input.select();
      }
      input.oninput = () => { draft[order[at]] = input.value; };
      input.onkeydown = event => {
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          if (!next.disabled) next.click(); else save.focus();
        }
      };
      prev.onclick = () => show(at - 1);
      next.onclick = () => show(at + 1);
      cancel.onclick = () => dialog.close();
      dialog.onclose = () => { canvas.width = canvas.height = 0; dialog.remove(); };
      save.onclick = async () => {
        if (stale()) { counter.textContent = 'The page changed. Close and reopen review.'; return; }
        const words = reviewedWords(original, draft);
        if (!fingerprint) { counter.textContent = 'Save the note first to keep corrections.'; return; }
        for (const control of dialog.querySelectorAll('button,input')) control.disabled = true;
        stored.ocr[slot] = words;
        try {
          await persist();
        } catch {
          if (token === generation && stored.ocr[slot] === words) stored.ocr[slot] = originalEntry;
          for (const control of dialog.querySelectorAll('button,input')) control.disabled = false;
          show(at);
          counter.textContent = 'Could not save changes. Please try again.';
          return;
        }
        dialog.close();
        if (building) await building;
        if (token !== generation || stored.ocr[slot] !== words) return;
        // Before the initial build, the index will read the updated store itself.
        if (building) {
          index.remove(u => u.source === 'ocr' && u.page === page);
          if (words.length) index.add({ page, source: 'ocr', words });
          refresh();
        }
        const panel = panels().find(p => p.index === page);
        if (panel) selectable(panel);
        message.textContent = 'OCR changes saved. Recognizing this page again will replace corrections.';
      };
      document.body.append(dialog);
      dialog.showModal();
      show(0);
    } catch (error) {
      message.textContent = 'Could not prepare review. ' + error.message;
    } finally { review.disabled = !!ocrRun; }
  }
  function openOcr(currentPage) {
    const { pages } = documentInfo();
    $('ocrFrom').max = $('ocrTo').max = pages;
    $('ocrFrom').value = $('ocrTo').value = currentPage + 1;
    const entries = Object.values(stored.ocr);
    const fullCount = entries.filter(isFullOcrEntry).length;
    const fastCount = entries.filter(isFastOcrEntry).length;
    $('ocrStatus').textContent = ocrRun ? 'Recognition is running in the background; its progress is in the bar. Stop it there to start another.'
      : fullCount ? `${fullCount} ${fullCount === 1 ? 'page' : 'pages'} already recognized in this note${fastCount ? ` (+${fastCount} fast-indexed)` : ''}.`
      : fastCount ? `${fastCount} ${fastCount === 1 ? 'page' : 'pages'} fast-indexed for search. Run recognition here for higher accuracy.`
      : 'Recognition runs on this device. Language data downloads once on first use, with word lists that correct misread words (every language but Chinese).';
    if ($('ocrFastSearch')) $('ocrFastSearch').checked = fastOcrEnabled;
    $('ocrReview').disabled = !!ocrRun;
    $('ocrReview').onclick = () => reviewPage(currentPage);
    $('ocrStart').disabled = !!ocrRun;
    $('ocrDialog').showModal();
  }
  function selectedPages() {
    const { pages } = documentInfo();
    const scope = document.querySelector('input[name="ocrScope"]:checked').value;
    if (scope === 'all') return [...Array(pages).keys()];
    const from = Math.max(1, Math.min(pages, Number($('ocrFrom').value) || 1));
    const to = scope === 'page' ? from : Math.max(from, Math.min(pages, Number($('ocrTo').value) || from));
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  }
  $('ocrStart').onclick = async () => {
    if (ocrRun) return;
    const chosen = [...languages.selectedOptions].map(o => o.value);
    if (!chosen.length) { $('ocrStatus').textContent = 'Choose at least one language.'; return; }
    const quality = qualityPicked(), progressive = $('ocrProgressive').checked;
    try { localStorage.setItem('notecomplete-ocr-languages', chosen.join(',')); localStorage.setItem('notecomplete-ocr-quality', quality); localStorage.setItem('notecomplete-ocr-progressive', progressive ? '1' : '0'); } catch {   }
    $('ocrStart').disabled = true;
    $('ocrStatus').textContent = 'Checking the pages…';
    await build();
    const skipPdf = $('ocrSkipPdf').checked, selected = selectedPages();
    const slots = new Map(), inked = new Set();
    for (const p of selected) {
      const view = await call('view', { page: p });
      slots.set(p, view.slot ?? p);
      if (pageHasInk(view)) inked.add(p);
    }
    const whole = p => !(skipPdf && pageHasPdfText(slots.get(p), p));
    const wanted = selected.filter(p => whole(p) || inked.has(p));
    const pages = $('ocrRedo').checked ? wanted : wanted.filter(p => !isFullOcrEntry(stored.ocr[slots.get(p)]));
    const skipped = wanted.length - pages.length;
    $('ocrStart').disabled = false;
    if (!wanted.length) { $('ocrStatus').textContent = 'Those pages already have PDF text and no handwriting. Untick “Skip the printed text of PDF pages” to recognize them anyway.'; return; }
    if (!pages.length) { $('ocrStatus').textContent = `All ${skipped} ${skipped === 1 ? 'page is' : 'pages are'} already recognized. Tick “Recognize again” to redo them.`; return; }
    $('ocrDialog').close();
    const token = generation;
    let cancelled = false, worker = null, done = 0, improved = 0, quick = false, stop;
    const stopped = new Promise(resolve => { stop = resolve; });
    const STOPPED = Symbol('stopped');
    const race = promise => Promise.race([promise, stopped.then(() => { throw STOPPED; })]);
    let busy = Promise.resolve();
    const shut = () => {
      const w = worker;
      worker = null;
      return w ? busy.catch(() => {   }).then(() => w.terminate()).catch(() => {   }) : Promise.resolve();
    };
    const read = (canvas, scale, options) => (busy = recognizePage(worker, canvas, scale, options));
    ocrRun = { cancel() { cancelled = true; stop(); shut(); } };
    const job = jobs().start('Recognize text', { kind: 'ocr', cancel: () => ocrRun?.cancel() });
    const kept = () => `${done} ${done === 1 ? 'page' : 'pages'} recognized${skipped ? ` (${skipped} done before)` : ''}${quick && improved < done ? `; ${done - improved} with the quick result only (Recognize again, ticked, improves them)` : ''}`;
    const RECYCLE = 12;
    const engine = async () => {
      await shut();
      worker = await race(ocrWorker(chosen.join('+'), message => {
        if (message.status === 'loading language traineddata' && message.progress < 1) job.set(done / pages.length, `downloading language data ${Math.round(message.progress * 100)}%`);
      }));
    };
    try {
      job.set(0, `${quality === 'high' ? 'high quality: ' : ''}${skipped ? `loading the engine; ${skipped} pages already done` : 'loading the engine'}`);
      await engine();
      let dictionary = null;
      if (chosen.some(l => DICTIONARY_LANGUAGES.includes(l))) {
        job.set(0, 'loading the word lists');
        dictionary = await race(loadDictionary(chosen)).catch(error => { if (error === STOPPED) throw error; return null; });
      }
      const deep = quality === 'high', isWord = dictionary ? text => isLexiconWord(text, dictionary) : null;
      const readPage = (page, set, readings = []) => readPagePasses(page, set, {
        pageCanvas, read, readLines: (canvas, scale, lines) => (busy = lineWords(worker, canvas, scale, lines)),
        whole: whole(page), inked: inked.has(page), alive: () => !cancelled && token === generation, wait: race,
      }, readings);
      const keep = async (page, readings, { deep: thorough }) => {
        const merged = voteWords(readings, { isWord: thorough ? isWord : null });
        const words = dictionary ? correctWords(merged, dictionary, { deep: thorough }) : merged;
        stored.ocr[slots.get(page)] = words;
        index.remove(u => u.source === 'ocr' && u.page === page);
        index.add({ page, source: 'ocr', words });
        await persist();
        const panel = panels().find(p => p.index === page);
        if (panel) selectable(panel);
      };
      const phases = deep && progressive
        ? [{ set: ocrPasses('normal'), deep: false, label: 'quick pass' }, { set: ocrPasses('high', { extra: true }), deep: true, label: 'improving' }]
        : [{ set: ocrPasses(quality), deep, label: '' }];
      quick = phases.length > 1;
      const earlier = new Map();
      let step = 0;
      const steps = phases.length * pages.length;
      for (const [phase, { set, deep: thorough, label }] of phases.entries()) {
        for (const [n, page] of pages.entries()) {
          if (cancelled || token !== generation) break;
          if (step && step % RECYCLE === 0) await engine();
          job.set(step / steps, `${label ? `${label}: ` : ''}${pages.length === 1 ? `page ${page + 1}` : `page ${page + 1} (${n + 1} of ${pages.length})`}`);
          step++;
          const readings = await readPage(page, set, earlier.get(page) || []);
          if (cancelled || token !== generation) break;
          await keep(page, readings, { deep: thorough });
          if (phase < phases.length - 1) earlier.set(page, readings);
          else earlier.delete(page);
          if (phase === 0) done++;
          if (phase === phases.length - 1 && phases.length > 1) improved++;
        }
      }
      refresh();
      if (token !== generation) job.fail(`Recognition stopped: another note was opened. ${kept()} are kept.`);
      else if (cancelled) job.fail(`Recognition stopped. ${kept()}; they are kept, and the next run continues from there.`);
      else job.finish(`Text recognized: ${kept()}, added to Find.`);
    } catch (error) {
      refresh();
      job.fail(cancelled || error === STOPPED ? `Recognition stopped. ${kept()}; they are kept, and the next run continues from there.` : `Could not recognize text: ${error.message}. ${kept()} are kept.`);
    } finally {
      shut();
      releaseDictionaries();
      ocrRun = null;
      $('ocrReview').disabled = false;
    }
  };
  $('ocrClose').onclick = () => $('ocrDialog').close();

  const pageSlots = new Map();
  let fastOcrRev = 0;
  let fastOcrEnabled = loadFastOcrEnabled(fastOcrStorage);
  let fastScheduler = null;

  function selectedOcrLangs() {
    const chosen = [...(languages?.selectedOptions || [])].map(o => o.value).filter(Boolean);
    if (chosen.length) return chosen.join('+');
    let saved = 'spa,eng';
    try { saved = localStorage.getItem('notecomplete-ocr-languages') || saved; } catch {   }
    return saved.split(',').filter(Boolean).join('+') || 'eng';
  }

  function syncFastOcrUi(st = fastScheduler?.getStatus?.() || { enabled: fastOcrEnabled, running: false, paused: false, done: 0, total: 0, reason: 'disabled' }) {
    const btn = $('findFastOcr');
    const badge = $('findFastOcrBadge');
    const check = $('ocrFastSearch');
    if (btn) {
      btn.setAttribute('aria-pressed', String(Boolean(st.enabled)));
      btn.classList.toggle('is-running', Boolean(st.enabled && st.running));
      btn.classList.toggle('is-paused', Boolean(st.enabled && st.paused));
    }
    if (check) check.checked = Boolean(st.enabled);
    if (badge) {
      if (!st.enabled) {
        badge.hidden = true;
        badge.textContent = '';
      } else if (st.paused) {
        badge.hidden = false;
        badge.textContent = 'Paused';
      } else if (st.total > 0) {
        badge.hidden = false;
        badge.textContent = `${st.done}/${st.total}`;
      } else {
        badge.hidden = true;
        badge.textContent = '';
      }
    }
  }

  function fastOcrPages() {
    const { pages } = documentInfo();
    if (!pages) return [];
    const panelList = panels() || [];
    const out = [];
    for (let i = 0; i < pages; i++) {
      const slot = panelList[i]?.view?.slot ?? pageSlots.get(i) ?? i;
      const entry = stored.ocr[slot];
      const pdfWordCount = stored.pdf[slot]?.length ?? 0;
      out.push({
        index: i,
        revision: fastOcrRev,
        pdfWordCount,
        hasFullOcr: isFullOcrEntry(entry),
        hasFastOcr: isFastOcrEntry(entry),
        fastOcrRevision: isFastOcrEntry(entry) ? entry.rev : undefined,
        hasContent: true,
      });
    }
    return out;
  }

  async function runFastOcrPage(pageIndex, signal) {
    const token = generation;
    if (signal?.aborted || token !== generation) return;
    await load();
    if (signal?.aborted || token !== generation) return;
    const view = await call('view', { page: pageIndex });
    if (signal?.aborted || token !== generation || !view) return;
    const slot = view.slot ?? pageIndex;
    pageSlots.set(pageIndex, slot);
    if (isFullOcrEntry(stored.ocr[slot])) return;

    if (view.pdf_background) {
      if (!stored.pdf[slot] || stored.pdfFrom[slot] !== pdfSource(view)) {
        await readPdfWords(slot, view);
        if (signal?.aborted || token !== generation) return;
      }
      if ((stored.pdf[slot]?.length ?? 0) >= FAST_OCR_MIN_PDF_WORDS && !pageHasInk(view)) {
        return;
      }
    }

    const rendered = await pageCanvas(pageIndex, FAST_OCR_MAX_DIM);
    if (!rendered?.canvas) return;
    let res;
    try {
      if (signal?.aborted || token !== generation) return;
      res = await fastRecognize(rendered.canvas, {
        langs: selectedOcrLangs(),
        maxDim: FAST_OCR_MAX_DIM,
        signal,
      });
    } finally {
      rendered.canvas.width = rendered.canvas.height = 0;
    }
    if (signal?.aborted || token !== generation || res?.aborted) return;
    if (isFullOcrEntry(stored.ocr[slot])) return;

    const invScale = rendered.scale ? 1 / rendered.scale : 1;
    const words = (res?.words || []).map(w => ({
      ...w,
      box: Array.isArray(w.box) ? w.box.map(n => n * invScale) : w.box,
    }));
    stored.ocr[slot] = { words, fast: true, rev: fastOcrRev };
    index.remove(u => u.source === 'ocr' && u.page === pageIndex);
    if (words.length) index.add({ page: pageIndex, source: 'ocr', words });
    persistSoon();
    const panel = (panels() || []).find(p => p.index === pageIndex);
    if (panel) selectable(panel);
    refresh();
  }

  function createFastScheduler() {
    fastScheduler?.dispose();
    fastScheduler = createFastOcrScheduler({
      enabled: fastOcrEnabled,
      getPages: fastOcrPages,
      getCurrentPage: currentPage,
      isBusy: () => Boolean(ocrRun || isBusy()),
      recognizeFast: runFastOcrPage,
      onStatus: syncFastOcrUi,
      ...fastOcrOptions,
    });
    syncFastOcrUi(fastScheduler.getStatus());
  }

  const fastOcr = {
    isEnabled: () => fastOcrEnabled,
    setEnabled(next) {
      fastOcrEnabled = saveFastOcrEnabled(Boolean(next), fastOcrStorage);
      fastScheduler?.setEnabled(fastOcrEnabled);
      if (!fastOcrEnabled) void terminateFastWorker();
      syncFastOcrUi();
      return fastOcrEnabled;
    },
    kick: () => { if (fastOcrEnabled) fastScheduler?.kick(); },
    noteActivity: (reason) => { fastScheduler?.noteActivity(reason); },
    reset: () => { createFastScheduler(); },
    status: () => fastScheduler?.getStatus?.() || { enabled: fastOcrEnabled, running: false, paused: false, done: 0, total: 0, currentPage: null, reason: 'disabled' },
  };
  createFastScheduler();
  if ($('findFastOcr')) $('findFastOcr').onclick = () => { fastOcr.setEnabled(!fastOcr.isEnabled()); };
  if ($('ocrFastSearch')) $('ocrFastSearch').onchange = () => { fastOcr.setEnabled($('ocrFastSearch').checked); };

  function restructure() {
    generation++; building = null; ocrRun?.cancel();
    fastOcrRev++;
    index = new SearchIndex(); hits = []; current = -1;
    if (!$('findBar').hidden) { build(); run(); }
    fastOcr.kick();
  }
  let aiOcr = null, aiOcrIdle = 0;
  async function recognizeForAI(page) {
    const view = await call('view', { page }), slot = view.slot ?? page;
    if (isFullOcrEntry(stored.ocr[slot]) || !pageHasInk(view)) return false;
    const token = generation;
    clearTimeout(aiOcrIdle);
    let chosen = 'spa,eng';
    try { chosen = localStorage.getItem('notecomplete-ocr-languages') || chosen; } catch {   }
    aiOcr ||= ocrWorker(chosen.split(',').join('+')).catch(error => { aiOcr = null; throw error; });
    const worker = await aiOcr;
    let readings = [];
    try {
      readings = await readPagePasses(page, ocrPasses('normal'), {
        pageCanvas, read: (canvas, scale, options) => recognizePage(worker, canvas, scale, options), whole: !pageHasPdfText(slot, page),
      });
    } finally {
      aiOcrIdle = setTimeout(async () => { const w = aiOcr; aiOcr = null; (await w?.catch(() => null))?.terminate?.(); }, 60000);
    }
    if (token !== generation || !readings.length) return false;
    const words = voteWords(readings);
    stored.ocr[slot] = words;
    index.remove(u => u.source === 'ocr' && u.page === page);
    index.add({ page, source: 'ocr', words });
    await persist();
    const panel = panels().find(p => p.index === page);
    if (panel) selectable(panel);
    return true;
  }
  async function pageText(page, { recognize = false } = {}) {
    await build();
    if (recognize) await recognizeForAI(page).catch(() => false);
    const parts = {};
    for (const unit of index.units)
      if (unit.page === page) (parts[unit.source] ||= []).push(unit.source === 'audio' ? transcriptText(unit.words) : unit.words.map(w => w.text).join(' '));
    return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.join('\n')]));
  }
  async function pageWords(page) {
    await build();
    const view = await call('view', { page });
    const words = index.units.filter(u => u.page === page && u.source !== 'audio')
      .flatMap(u => u.words.filter(w => Array.isArray(w.box)).map(w => ({ text: w.text, box: w.box })));
    return { size: view.size, words };
  }
  async function wordsInDetails(page, [rx, ry, rw, rh]) {
    await build();
    const picked = [];
    for (const unit of index.units) {
      if (unit.page !== page || unit.source === 'audio') continue;
      for (const w of unit.words) {
        const [x, y, bw, bh] = w.box || [];
        const cx = x + bw / 2, cy = y + bh / 2;
        if (w.box && cx >= rx && cx <= rx + rw && cy >= ry && cy <= ry + rh) {
          picked.push({ text: w.text, box: [x, y, bw, bh], x, y: cy, h: bh, source: unit.source });
        }
      }
    }
    const sources = new Set(picked.map(w => w.source));
    const use = sources.has('pdf') ? picked.filter(w => w.source !== 'ocr' || !picked.some(p => p.source === 'pdf' && Math.abs(p.y - w.y) < w.h)) : picked;
    const text = joinWordsSmart(use);
    const usedSources = new Set(use.map(w => w.source));
    const source = !text ? '' : usedSources.has('pdf') ? 'PDF text' : usedSources.has('text') ? 'Note text' : usedSources.has('ocr') ? 'Page OCR' : 'Text';
    return { text, source };
  }
  async function wordsIn(page, rect) {
    return (await wordsInDetails(page, rect)).text;
  }
  return {
    reset, open, close, paint, selectable, openOcr, restructure, pageText, pageWords, wordsIn, wordsInDetails, trim, hibernate, fastOcr,
    recognizedText() {
      const out = {};
      for (const [slot, entry] of Object.entries(stored.ocr || {}))
        out[slot] = ocrEntryWords(entry).filter((w) => w?.text && Array.isArray(w.box)).slice(0, 5000)
          .map((w) => ({ text: String(w.text).slice(0, 100), bounds: w.box.map(Number) }));
      return out;
    },
    find(query) { open(); $('findInput').value = query; current = 0; build().then(run); run(); $('findResults').hidden = false; },
    adopt(note, data) {
      if (!note || note !== fingerprint || !data?.ocr) return;
      stored.ocr = { ...stored.ocr, ...data.ocr };
      restructure();
    },
    transcribed(entry, words) { if (building && words.length) { addTranscript(entry, words); refresh(); } },
    get visible() { return !$('findBar').hidden; },
    get fingerprint() { return fingerprint; },
    get pdfCacheSize() { return Object.keys(stored.pdf).length; },
  };
}
