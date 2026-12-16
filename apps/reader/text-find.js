import { fuzzyEnabled } from './fuzzy-search.js';
import { withinOneEdit } from './search-index.js';

const fold = (ch) => {
  const f = ch.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
  if (f.length === ch.length) return f;
  const lower = ch.toLowerCase();
  return lower.length === ch.length ? lower : ch;
};
const folded = text => /^[\x00-\x7f]*$/.test(text)
  ? text.toLowerCase() : text.replace(/[A-Z]|[^\x00-\x7f]/gu, fold);

// Keep offsets in the original UTF-16 text, including when a typo adds
// or removes a letter. Exact substring matches take precedence.
function* matchOffsets(hay, needle, fuzzy) {
  if (!needle) return;
  if (fuzzy && /^\p{L}{5,}$/u.test(needle)) {
    for (const { 0: word, index } of hay.matchAll(/\p{L}+/gu)) {
      if (!word.includes(needle) && withinOneEdit(needle, word)) yield [index, index + word.length];
      else for (const [a, b] of matchOffsets(word, needle, false)) yield [index + a, index + b];
    }
    return;
  }
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + needle.length)) yield [at, at + needle.length];
}
export function findAll(chunks, query, fuzzy = fuzzyEnabled()) {
  const form = fuzzy ? folded : text => text.replace(/[A-Z]|[^\x00-\x7f]/gu, ch => ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch);
  const needle = form(String(query || '').trim());
  if (!needle) return [];
  const ends = new Uint32Array(chunks.length);
  let length = 0;
  const hay = chunks.map((chunk, i) => { ends[i] = length += chunk.length; return form(chunk); }).join('');
  const out = [];
  let chunk = 0;
  for (const [at, end] of matchOffsets(hay, needle, fuzzy)) {
    while (ends[chunk] <= at) chunk++;
    const from = [chunk, at - (ends[chunk - 1] || 0)];
    const last = end - 1;
    while (ends[chunk] <= last) chunk++;
    out.push({ from, to: [chunk, last - (ends[chunk - 1] || 0) + 1] });
  }
  return out;
}

export function textFind({ bar, input, count, prev, next, close: closeButton, root, plainEditor = () => null, toggleButton = document.getElementById('textFindToggle'), markName = 'text-find' }) {
  let hits = [], current = 0, debounce = 0, watching = null;
  const highlights = typeof Highlight !== 'undefined' && globalThis.CSS?.highlights;
  function textNodes(host) {
    const walker = host.ownerDocument.createTreeWalker(host, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }
  function clearMarks() { if (highlights) { CSS.highlights.delete(markName); CSS.highlights.delete(markName + '-current'); } }
  function show() {
    count.textContent = !input.value.trim() ? '' : hits.length ? `${current + 1} of ${hits.length}` : 'No matches';
    prev.disabled = next.disabled = !hits.length;
  }
  function run(keep = false) {
    const area = plainEditor();
    clearMarks();
    if (area) {
      hits = findAll([area.value], input.value).map(({ from, to }) => ({ start: from[1], end: to[1] }));
    } else {
      const host = root(), nodes = host ? textNodes(host) : [];
      hits = findAll(nodes.map((n) => n.data), input.value).map((hit) => {
        const range = host.ownerDocument.createRange();
        range.setStart(nodes[hit.from[0]], hit.from[1]);
        range.setEnd(nodes[hit.to[0]], hit.to[1]);
        return range;
      });
      if (highlights && hits.length) {
        const collection = new Highlight();
        for (const hit of hits) collection.add(hit);
        CSS.highlights.set(markName, collection);
      }
    }
    current = keep ? Math.min(current, Math.max(0, hits.length - 1)) : 0;
    show();
    if (hits.length) mark(!keep);
  }
  function mark(scroll = true) {
    const hit = hits[current], area = plainEditor();
    if (!hit) return;
    if (area && hit.start !== undefined) {
      if (scroll) {
        area.setSelectionRange(hit.start, hit.end);
        const line = area.value.slice(0, hit.start).split('\n').length - 1, lines = area.value.split('\n').length;
        area.scrollTop = Math.max(0, (line / Math.max(1, lines)) * area.scrollHeight - area.clientHeight / 3);
      }
    } else if (hit.getBoundingClientRect) {
      if (highlights) CSS.highlights.set(markName + '-current', new Highlight(hit));
      if (scroll) {
        const scroller = hit.startContainer.parentElement?.closest('.text-doc, .notes-editor, .doc-editor') || root();
        const top = hit.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        if (top < 0 || top > scroller.clientHeight - 40) scroller.scrollTop += top - scroller.clientHeight / 3;
      }
    }
    show();
  }
  input.ownerDocument?.addEventListener('notecomplete:fuzzy', () => { if (!bar.hidden) run(); });
  function go(i) {
    if (!hits.length) return;
    current = (i + hits.length) % hits.length;
    mark();
  }
  function watch(on) {
    watching?.disconnect(); watching = null;
    const host = on && root();
    if (!host) return;
    watching = new MutationObserver(() => { clearTimeout(debounce); debounce = setTimeout(() => run(true), 200); });
    watching.observe(host, { childList: true, subtree: true, characterData: true });
  }
  function open() {
    bar.hidden = false;
    toggleButton?.setAttribute('aria-expanded', 'true');
    input.focus(); input.select();
    run();
    watch(true);
  }
  function close() {
    bar.hidden = true;
    toggleButton?.setAttribute('aria-expanded', 'false');
    clearTimeout(debounce);
    watch(false);
    clearMarks();
    hits = [];
  }
  input.oninput = () => { clearTimeout(debounce); debounce = setTimeout(() => run(), 120); };
  input.onkeydown = (event) => {
    if (event.key === 'Enter') { event.preventDefault(); go(current + (event.shiftKey ? -1 : 1)); }
    if (event.key === 'Escape') { event.preventDefault(); close(); }
  };
  next.onclick = () => go(current + 1);
  prev.onclick = () => go(current - 1);
  closeButton.onclick = close;
  return {
    open, close,
    toggle: () => (bar.hidden ? open() : close()),
    refresh() { if (bar.hidden) return; clearTimeout(debounce); debounce = setTimeout(() => { watch(true); run(true); }, 200); },
    get visible() { return !bar.hidden; },
  };
}
