import { icon } from '../icons.js';
import { readingOf } from './pinyin.js';
import { zhSettings, fieldMode, setFieldMode, zhEverUsed } from './settings.js';

export const IME_MODES = ['off', 'hanzi'];
export const nextMode = (mode) => (mode === 'hanzi' ? 'off' : 'hanzi');
const normalizeMode = (mode) => (mode === 'hanzi' ? 'hanzi' : 'off');

const FULL = { ',': '，', '.': '。', '?': '？', '!': '！', ':': '：', ';': '；', '\\': '、', '(': '（', ')': '）', '<': '《', '>': '》', '[': '【', ']': '】' };
const MODS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn', 'Dead', 'Process'];
const LETTER = /^[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]$/u;
const PAGE_KEYS = { PageUp: -1, PageDown: 1, '-': -1, '=': 1 };

export const imeInitial = (mode = 'off', opts = {}) => ({
  mode: normalizeMode(mode), latin: false, composing: false, buffer: '', chosen: [], cands: null, page: 0, sel: 0, justChose: false,
  spaceHeld: false, chord: false, hadInput: false,
  opts: { perPage: 9, fullWidth: false, enter: 'choose', digits: 'tone', ...opts },
});

const clear = (s) => ({ ...s, buffer: '', chosen: [], cands: null, page: 0, sel: 0, justChose: false });
const typed = (s) => s.chosen.map((c) => c.text).join('');
const fresh = (s) => !!s.cands && s.cands.input === s.buffer && !s.cands.loading;
const items = (s) => (fresh(s) ? s.cands.items || [] : []);

function choose(s, i) {
  const item = items(s)[i];
  if (!item) return { state: s, handled: true };
  const learn = { input: s.buffer.slice(0, item.consumed ?? s.buffer.length), item };
  const used = Math.max(1, item.consumed ?? s.buffer.length);
  if (used >= s.buffer.length) return { state: clear(s), handled: true, commit: typed(s) + item.text, learn, ...(s.chosen.length ? { learnSeq: [...s.chosen.map((c) => c.item), item] } : {}) };
  const buffer = s.buffer.slice(used);
  return { state: { ...s, buffer, chosen: [...s.chosen, { text: item.text, input: s.buffer.slice(0, used), item }], cands: null, page: 0, sel: 0, justChose: true }, handled: true, query: buffer, learn };
}
function move(s, delta) {
  const n = items(s).length;
  if (!n) return { state: s, handled: true };
  const start = s.sel < 0 ? (delta > 0 ? -1 : 0) : s.sel;
  const sel = ((start + delta) % n + n) % n;
  return { state: { ...s, sel, page: Math.floor(sel / s.opts.perPage) }, handled: true };
}
function moveVertical(s, delta) {
  const n = items(s).length, per = s.opts.perPage;
  if (!n) return { state: s, handled: true };
  const pages = Math.max(1, Math.ceil(n / per));
  if (pages <= 1) return move(s, delta);
  const col = s.sel < 0 ? 0 : s.sel % per;
  const nextPage = ((s.page + delta) % pages + pages) % pages;
  const sel = Math.min(n - 1, nextPage * per + col);
  return { state: { ...s, sel, page: nextPage }, handled: true };
}
function page(s, delta) {
  const n = items(s).length, per = s.opts.perPage;
  if (!n) return { state: s, handled: true };
  const pages = Math.max(1, Math.ceil(n / per));
  const p = ((s.page + delta) % pages + pages) % pages;
  return { state: { ...s, page: p, sel: p * per }, handled: true };
}

export function imeReduce(state, k) {
  const s = { ...imeInitial(), ...state };
  if (k.type === 'cands') {
    if (k.input !== s.buffer) return { state: s };
    return { state: { ...s, cands: { input: k.input, items: k.items || [], loading: !!k.loading, reading: k.reading || '' }, page: 0, sel: 0 } };
  }
  if (k.type === 'composition') return { state: { ...clear(s), composing: !!k.active, spaceHeld: false, chord: false, hadInput: false } };
  if (k.type === 'spaceDown') {
    if (s.spaceHeld) {
      return (s.mode !== 'off' && !s.latin && !s.composing)
        ? { state: s, handled: true }
        : { state: { ...s, spaceHeld: false, chord: false, hadInput: false } };
    }
    if (s.mode === 'off' || s.latin || s.composing) return { state: s };
    if (k.repeat) return { state: s, handled: true };
    return { state: { ...s, spaceHeld: true, chord: false, hadInput: !!(s.buffer || s.chosen.length) }, handled: true };
  }
  if (k.type === 'spaceUp') {
    if (!s.spaceHeld) return { state: s };
    if (s.chord) return { state: { ...s, spaceHeld: false, chord: false, hadInput: false }, handled: true };
    if (!s.buffer && !s.chosen.length) {
      return s.hadInput
        ? { state: { ...s, spaceHeld: false, chord: false, hadInput: false }, handled: true }
        : { state: { ...s, spaceHeld: false, chord: false, hadInput: false }, handled: true, commit: ' ' };
    }
    if (!fresh(s) && s.buffer) return { state: { ...s, spaceHeld: false, chord: false, hadInput: false }, handled: true, wait: true };
    const out = imeReduce({ ...s, spaceHeld: false, hadInput: false }, { key: ' ' });
    return { ...out, state: { ...out.state, spaceHeld: false, chord: false, hadInput: false }, handled: true };
  }
  if (k.type === 'spaceCancel') return { state: { ...s, spaceHeld: false, chord: false, hadInput: false } };
  if (k.type === 'select') {
    const n = items(s).length;
    if (!n) return { state: s, handled: true };
    const sel = Math.max(0, Math.min(n - 1, Number(k.index) || 0));
    return { state: { ...s, sel, page: Math.floor(sel / s.opts.perPage) }, handled: true };
  }
  if (k.type === 'pickSlot') {
    const d = Number(k.d);
    if (!d || d < 1 || d > 9 || (!s.buffer && !s.chosen.length)) return { state: s };
    if (!fresh(s)) return { state: s, handled: true, wait: true };
    const out = choose(s, s.page * s.opts.perPage + d - 1);
    return s.spaceHeld ? { ...out, state: { ...out.state, spaceHeld: true, chord: true } } : out;
  }
  if (k.type === 'digit') return imeReduce(s, { key: String(k.d) });
  if (k.type === 'mode') {
    const pending = typed(s) + s.buffer;
    return { state: { ...clear({ ...s, mode: normalizeMode(k.mode) }), latin: false, spaceHeld: false, chord: false, hadInput: false }, commit: pending || undefined };
  }
  if (k.type === 'latin') {
    if (s.mode === 'off') return { state: s };
    const pending = typed(s) + s.buffer;
    return { state: { ...clear(s), latin: !s.latin, spaceHeld: false, chord: false, hadInput: false }, commit: pending || undefined };
  }
  const key = k.key;
  if (s.mode === 'off' || s.latin || s.composing || k.composing || !key) return { state: s };
  if (s.spaceHeld && !s.chord && !/^[0-9]$/.test(key) && !MODS.includes(key)) {
    if (!s.buffer && !s.chosen.length) {
      return imeReduce({ ...s, chord: true }, k);
    }
    if (!fresh(s) && s.buffer) return { state: s, handled: true, wait: true };
    const first = imeReduce({ ...s, spaceHeld: false, hadInput: false }, { key: ' ' });
    const next = imeReduce({ ...first.state, spaceHeld: true, chord: true, hadInput: false }, k);
    return { ...next, commit: (first.commit || '') + (next.commit || '') || undefined, learn: first.learn || next.learn, learnSeq: first.learnSeq || next.learnSeq, query: next.query ?? first.query };
  }
  const empty = !s.buffer && !s.chosen.length;
  if (k.ctrl || k.alt || k.meta) return empty ? { state: s } : { state: clear(s), commit: typed(s) + s.buffer };
  if (LETTER.test(key.normalize('NFC'))) {
    const buffer = s.buffer + key.normalize('NFC');
    return { state: { ...s, buffer, justChose: false }, handled: true, query: buffer };
  }
  if (empty) {
    if (s.spaceHeld && /^[0-9]$/.test(key)) return { state: { ...s, chord: true }, handled: true };
    if (s.opts.fullWidth && FULL[key] && !k.shiftDigit) return { state: s, handled: true, commit: FULL[key] };
    return { state: s };
  }
  if (key === "'") {
    if (!s.buffer || s.buffer.endsWith("'")) return { state: s, handled: true };
    const buffer = s.buffer + key;
    return { state: { ...s, buffer, justChose: false }, handled: true, query: buffer };
  }
  if (/^[0-9]$/.test(key)) {
    const d = +key;
    const afterLetter = /[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]$/iu.test(s.buffer.normalize('NFC'));
    if (!s.buffer) return s.spaceHeld ? { state: { ...s, chord: true }, handled: true } : { state: clear(s), handled: true, commit: typed(s) + key };
    if (s.spaceHeld && d >= 1) {
      if (!fresh(s)) return { state: s, handled: true, wait: true };
      const out = choose(s, s.page * s.opts.perPage + d - 1);
      return { ...out, state: { ...out.state, spaceHeld: true, chord: true } };
    }
    if (d >= 1 && d <= 5 && s.opts.digits === 'tone' && s.page === 0 && s.sel <= 0) {
      if (afterLetter) {
        const buffer = s.buffer + key;
        return { state: { ...s, buffer, justChose: false }, handled: true, query: buffer };
      }
      if (/[0-5]$/.test(s.buffer) && !items(s).length) {
        const buffer = s.buffer.slice(0, -1) + key;
        return { state: { ...s, buffer, justChose: false }, handled: true, query: buffer };
      }
    }
    if (d === 0) return { state: s, handled: true };
    if (!fresh(s)) return { state: s, handled: true, wait: true };
    if (!items(s).length) return { state: s, handled: true };
    return choose(s, s.page * s.opts.perPage + d - 1);
  }
  if (key === ' ') {
    if (!fresh(s) && s.buffer) return { state: s, handled: true, wait: true };
    if (!items(s).length) return { state: clear(s), handled: true, commit: typed(s) + s.buffer };
    return choose(s, Math.max(0, s.sel));
  }
  if (key === 'Enter') {
    if (!k.shift && s.opts.enter !== 'letters') {
      if (!fresh(s) && s.buffer) return { state: s, handled: true, wait: true };
      if (!items(s).length) return { state: clear(s), handled: true, commit: typed(s) + s.buffer };
      return choose(s, Math.max(0, s.sel));
    }
    return { state: clear(s), handled: true, commit: typed(s) + s.buffer };
  }
  if (key === 'Escape') return { state: clear(s), handled: true };
  if (key === 'Backspace') {
    if ((s.justChose || !s.buffer) && s.chosen.length) {
      const last = s.chosen.at(-1), buffer = last.input + s.buffer;
      return { state: { ...s, chosen: s.chosen.slice(0, -1), buffer, cands: null, justChose: false }, handled: true, query: buffer };
    }
    const buffer = s.buffer.slice(0, -1);
    if (!buffer && !s.chosen.length) return { state: clear(s), handled: true };
    return { state: { ...s, buffer, justChose: false, cands: buffer ? s.cands : null }, handled: true, query: buffer || undefined };
  }
  if (key === 'Tab') {
    if (!items(s).length) return { state: s };
    return move(s, k.shift ? -1 : 1);
  }
  if (key === 'ArrowRight') return move(s, 1);
  if (key === 'ArrowLeft') return move(s, -1);
  if (key === 'ArrowDown') return moveVertical(s, 1);
  if (key === 'ArrowUp') return moveVertical(s, -1);
  if (key in PAGE_KEYS) return page(s, PAGE_KEYS[key]);
  if (key.length === 1) {
    if (!fresh(s) && s.buffer) return { state: s, handled: true, wait: true };
    const c = items(s)[Math.max(0, s.sel)];
    const mark = s.opts.fullWidth && FULL[key] ? FULL[key] : key;
    if (!c || c.consumed < s.buffer.length) return { state: clear(s), handled: true, commit: typed(s) + (c ? c.text + s.buffer.slice(c.consumed) : s.buffer) + mark };
    return { state: clear(s), handled: true, commit: typed(s) + c.text + mark, learn: { input: s.buffer, item: c } };
  }
  if (MODS.includes(key)) return { state: s };
  return { state: s, handled: true };
}


export function characterButton(toggle, doc = document) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'fmt-trace zh-compose-button';
  button.title = 'Compose Chinese words from radicals or handwriting';
  button.setAttribute('aria-label', button.title);
  button.append(icon('hanBrush', doc));
  button.onpointerdown = e => e.preventDefault();
  button.onclick = () => toggle.composeChinese();
  return button;
}

function composeInto(el) {
  const ime = el?.__zhIme;
  if (!ime) return;
  const doc = el.ownerDocument, sel = doc.getSelection();
  const range = sel?.rangeCount && el.contains(sel.anchorNode) && el.contains(sel.focusNode)
    ? sel.getRangeAt(0).cloneRange() : null;
  const offsets = 'selectionStart' in el ? [el.selectionStart, el.selectionEnd] : null;
  ime.composingTerm = true;
  const restore = () => {
    if (!el.isConnected || el.__zhIme !== ime) return false;
    el.focus({ preventScroll: true });
    if (offsets) el.setSelectionRange(...offsets);
    else if (range && el.contains(range.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return true;
  };
  import('./radicals.js').then(({ composeCharacter }) => composeCharacter({
    insert: text => { if (restore()) ime.write(text); },
    lookup: text => import('./zh-menu.js').then(m => m.lookUp(text)),
    onClose: () => { ime.composingTerm = false; if (doc.activeElement === doc.body) restore(); },
  })).catch(error => { ime.composingTerm = false; restore(); console.error(error); });
}

let menuModule = null, menuApi = null;
const menu = () => (menuModule ||= import('./ime-menu.js').then((m) => (menuApi = m)));
let clientPromise = null;
export function zhClient() {
  return (clientPromise ||= import('./client.js').then((m) => m.chinese()).catch(() => null));
}

export function attachIme(el, { kind = 'textarea', getMode = () => 'off', setMode = () => {}, insert = null, onMode = null } = {}) {
  if (el.__zhIme) return el.__zhIme;
  let st = imeInitial(getMode(), zhSettings());
  let pending = null, shiftAlone = false, identified = false, rafId = 0, seq = 0;
  let deadPending = false, deadComposing = false;
  const doc = el.ownerDocument;
  const DEAD_ACCENT = /^[´`¨^~¸˛ˇ˘˙˚˝'ˊˋˇˉ]$/;

  function removeInserted(len) {
    if (!len) return;
    if ('selectionStart' in el) {
      const end = el.selectionStart, start = Math.max(0, end - len);
      if (end > start) {
        el.setRangeText('', start, end, 'end');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
      }
      return;
    }
    const sel = doc.getSelection?.();
    if (sel?.rangeCount && sel.isCollapsed) {
      const r = sel.getRangeAt(0);
      if (r.startContainer.nodeType === 3 && r.startOffset >= len) {
        r.setStart(r.startContainer, r.startOffset - len);
        r.deleteContents();
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
        return;
      }
    }
    for (let i = 0; i < len; i++) doc.execCommand?.('delete', false);
  }

  const sync = () => { st = { ...st, opts: { ...st.opts, ...zhSettings() } }; };
  const busy = () => !!(st.buffer || st.chosen.length);

  function write(text, quiet = false) {
    if (!text) return;
    if (insert) return insert(text);
    if (!quiet) el.focus({ preventScroll: true });
    if (quiet || !doc.execCommand?.('insertText', false, text)) {
      if ('selectionStart' in el) {
        el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      }
    }
  }

  async function query(input, retry = 0) {
    const id = ++seq;
    const zh = await zhClient();
    if (id !== seq || input !== st.buffer) return;
    if (!zh) { apply({ type: 'cands', input, items: [] }); return; }
    const loadingTimer = setTimeout(() => { if (id === seq && input === st.buffer && !st.cands) { st = { ...st, cands: { input, items: [], loading: true } }; paint(); } }, 60);
    let res;
    try { res = await zh.candidates(input, { script: st.opts.script, limit: 60 }); } catch { res = { items: [] }; }
    clearTimeout(loadingTimer);
    if (id !== seq || input !== st.buffer) return;
    if (res === null) {
      if (retry < 1) { Promise.resolve().then(() => { if (id === seq && input === st.buffer) query(input, retry + 1); }); return; }
      res = { items: [] };
    }
    apply({ type: 'cands', input, items: res?.items || [], reading: res?.reading || '' });
  }

  function apply(k) {
    sync();
    const out = k.type === 'pick' ? choose(st, k.index) : imeReduce(st, k);
    st = out.state;
    if (out.commit) write(out.commit);
    if (out.learn) {
      const { script } = st.opts;
      zhClient().then((zh) => { zh?.choose?.(out.learn.input, out.learn.item, script); if (out.learnSeq) zh?.chooseSequence?.(out.learnSeq, script); }).catch(() => {});
    }
    if (out.query) query(out.query);
    if (out.wait) pending = k.type === 'spaceUp' ? { key: ' ' } : k;
    else if (k.type !== 'cands') pending = null;
    else if (pending && fresh(st)) { const again = pending; pending = null; apply(again); return out; }
    paint();
    return out;
  }

  function paint() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(async () => {
      const m = await menu();
      if (!busy() || st.mode === 'off') { m.hideImeMenu(el); return; }
      const all = fresh(st) ? st.cands.items : [];
      const per = st.opts.perPage;
      m.showImeMenu(el, {
        reading: st.chosen.map((c) => c.text).join('') + ' ' + (fresh(st) && st.cands.reading && !/\d/.test(st.buffer) ? st.cands.reading : readingOf(st.buffer)),
        chosen: st.chosen.map((c) => c.text).join(''),
        buffer: st.buffer,
        items: all.slice(st.page * per, st.page * per + per),
        offset: st.page * per,
        sel: st.sel,
        page: st.page, pages: Math.max(1, Math.ceil(all.length / per)),
        loading: !!st.cands?.loading || (!fresh(st) && !!st.buffer),
        script: st.opts.script, toneColours: st.opts.toneColours, bothScripts: st.opts.bothScripts,
        onChoose: (i) => apply({ type: 'pick', index: i }),
        onPage: (d) => { st = page(st, d).state; paint(); },
        onScript: () => { zhSettings({ script: st.opts.script === 'simplified' ? 'traditional' : 'simplified' }); sync(); if (st.buffer) query(st.buffer); },
      });
    });
  }

  function setModeTo(mode) {
    const next = normalizeMode(mode);
    apply({ type: 'mode', mode: next });
    setMode(next);
    if (next !== 'off') zhUsedNow();
    onMode?.(next);
    syncButtons();
  }
  const keyOf = (e) => ({ key: e.key, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, composing: e.isComposing || e.keyCode === 229 });

  function onKeyDown(e) {
    identified = e.key !== 'Unidentified' && e.keyCode !== 229;
    if (identified) setTimeout(() => { identified = false; }, 0);
    if (e.key !== 'Shift') shiftAlone = false;
    else if (!e.repeat) shiftAlone = !e.ctrlKey && !e.altKey && !e.metaKey;
    if (e.key === 'Dead') { deadPending = true; return; }
    if (e.isComposing || e.keyCode === 229) return;
    deadPending = false;
    if (e.code === 'Space' && e.ctrlKey && e.shiftKey && !e.altKey && zhSettings().shortcut) {
      e.preventDefault(); e.stopImmediatePropagation();
      setModeTo(nextMode(st.mode));
      return;
    }
    if ((e.key === ' ' || e.code === 'Space') && !e.ctrlKey && !e.altKey && !e.metaKey && (st.spaceHeld || (st.mode !== 'off' && !st.latin && !st.composing))) {
      const out = apply({ type: 'spaceDown', repeat: e.repeat });
      if (out.handled) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && /^Digit[1-9]$/.test(e.code || '') && busy() && st.mode !== 'off' && !st.latin && !st.composing) {
      const out = apply({ type: 'pickSlot', d: Number(e.code.slice(5)) });
      if (out.handled) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && busy() && st.mode !== 'off' && !st.latin && !st.composing && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      const step = menuApi?.verticalStep?.(dir);
      if (step && Number.isInteger(step.index)) {
        const out = apply({ type: 'select', index: step.index });
        if (out.handled) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      }
    }
    const k = keyOf(e);
    const out = apply(k);
    if (out.handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  function onKeyUp(e) {
    if ((e.key === ' ' || e.code === 'Space') && st.spaceHeld) { const out = apply({ type: 'spaceUp' }); if (out.handled) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (e.key === 'Shift' && shiftAlone && st.mode !== 'off' && zhSettings().shiftLatin) { shiftAlone = false; apply({ type: 'latin' }); syncButtons(); }
    shiftAlone = false;
  }
  function onBeforeInput(e) {
    if (st.mode === 'off' || st.latin || st.composing || e.isComposing || deadComposing) return;
    if (st.spaceHeld && e.inputType === 'insertText' && e.data === ' ') { e.preventDefault(); return; }
    if (identified) return;
    let key = null;
    if (e.inputType === 'insertText' && e.data && [...e.data].length === 1) key = e.data;
    else if (e.inputType === 'deleteContentBackward' && busy()) key = 'Backspace';
    else if ((e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') && busy()) key = 'Enter';
    if (!key) return;
    const out = apply({ key });
    if (out.handled) e.preventDefault();
  }
  let hinted = false;
  function onCompositionStart(e) {
    if (st.mode !== 'off' && !st.latin && (deadPending || !e.data || DEAD_ACCENT.test(e.data))) {
      deadComposing = true;
      deadPending = false;
      return;
    }
    deadPending = false;
    deadComposing = false;
    apply({ type: 'composition', active: true });
    if (st.mode !== 'off' && !hinted && matchMedia?.('(pointer: coarse)').matches) {
      hinted = true;
      import('./ime-menu.js').then((m) => m.imeHint(el, 'Your keyboard is typing Chinese itself; NoteComplete’s Chinese mode works with its own keys only.'));
    }
  }
  function onCompositionUpdate(e) {
    if (!deadComposing) return;
    const d = String(e.data || '').normalize('NFC');
    if (d && !DEAD_ACCENT.test(d) && !LETTER.test(d)) {
      deadComposing = false;
      apply({ type: 'composition', active: true });
    }
  }
  function onCompositionEnd(e) {
    deadPending = false;
    if (deadComposing) {
      deadComposing = false;
      const d = String(e.data || '').normalize('NFC');
      if (d && LETTER.test(d) && st.mode !== 'off' && !st.latin) {
        removeInserted(String(e.data || '').length);
        apply({ key: d });
      }
      return;
    }
    apply({ type: 'composition', active: false });
  }
  const onBlur = () => setTimeout(() => {
    if (st.spaceHeld) st = imeReduce(st, { type: 'spaceCancel' }).state;
    if (doc.activeElement === el) return;
    if (busy()) { const text = typed(st) + st.buffer; st = clear(st); write(text, true); }
    paint();
  }, 0);
  const onPointerDown = () => { if (busy()) { const text = typed(st) + st.buffer; st = clear(st); write(text); paint(); } };
  const onSettings = () => { sync(); paint(); };
  const onWindowBlur = () => { if (st.spaceHeld) st = imeReduce(st, { type: 'spaceCancel' }).state; shiftAlone = false; };

  el.addEventListener?.('keydown', onKeyDown, true);
  el.addEventListener?.('keyup', onKeyUp, true);
  el.addEventListener?.('beforeinput', onBeforeInput, true);
  el.addEventListener?.('compositionstart', onCompositionStart);
  el.addEventListener?.('compositionupdate', onCompositionUpdate);
  el.addEventListener?.('compositionend', onCompositionEnd);
  el.addEventListener?.('blur', onBlur);
  el.addEventListener?.('pointerdown', onPointerDown);
  globalThis.addEventListener?.('zh-settings', onSettings);
  globalThis.addEventListener?.('blur', onWindowBlur);
  const buttons = new Set();
  function syncButtons() {
    for (const b of buttons) paintButton(b, st.mode, st.latin);
  }
  const api = {
    el, kind, write,
    get mode() { return st.mode; },
    get busy() { return busy(); },
    get hasCandidates() { return items(st).length > 0; },
    get latin() { return st.latin; },
    setMode: setModeTo,
    cycle: () => setModeTo(nextMode(st.mode)),
    refresh() { const m = normalizeMode(getMode()); if (m !== st.mode) { st = { ...clear(st), mode: m }; } syncButtons(); },
    addButton(b) { buttons.add(b); paintButton(b, st.mode, st.latin); },
    detach() {
      if (busy()) { const text = typed(st) + st.buffer; st = clear(st); write(text, true); }
      el.removeEventListener?.('keydown', onKeyDown, true);
      el.removeEventListener?.('keyup', onKeyUp, true);
      el.removeEventListener?.('beforeinput', onBeforeInput, true);
      el.removeEventListener?.('compositionstart', onCompositionStart);
      el.removeEventListener?.('compositionupdate', onCompositionUpdate);
      el.removeEventListener?.('compositionend', onCompositionEnd);
      el.removeEventListener?.('blur', onBlur);
      el.removeEventListener?.('pointerdown', onPointerDown);
      globalThis.removeEventListener?.('zh-settings', onSettings);
      globalThis.removeEventListener?.('blur', onWindowBlur);
      menu().then((m) => m.hideImeMenu(el));
      delete el.__zhIme;
    },
  };
  el.__zhIme = api;
  return api;
}

function paintButton(b, mode, latin) {
  b.textContent = latin ? 'A' : '中';
  b.setAttribute('aria-pressed', String(mode !== 'off'));
  b.dataset.zhMode = latin ? 'latin' : mode;
  const name = mode === 'off' ? 'off' : latin ? 'Hanzi, Latin letters for now (Shift)' : 'Hanzi';
  b.title = `Chinese input: ${name}. Click: ${nextModeName(mode)} (Ctrl+Shift+Space). Right-click or long press: more`;
  b.setAttribute('aria-label', `Chinese input: ${name}`);
}
const nextModeName = (m) => (m === 'hanzi' ? 'off' : 'Hanzi');

export function zhButton(field, { small = false, doc = document } = {}) {
  const b = doc.createElement('button');
  b.type = 'button';
  b.composeChinese = () => composeInto(field());
  b.className = small ? 'zh-toggle zh-toggle-small' : 'zh-toggle';
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  let pressTimer = 0, long = false;
  b.addEventListener('pointerdown', (e) => {
    long = false;
    if (e.pointerType === 'mouse') return;
    pressTimer = setTimeout(() => { long = true; modeMenu(b, field()); }, 500);
  });
  b.addEventListener('pointerup', () => clearTimeout(pressTimer));
  b.addEventListener('pointerleave', () => clearTimeout(pressTimer));
  b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (long) { long = false; return; }
    field()?.__zhIme?.cycle();
    field()?.focus({ preventScroll: true });
  });
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); modeMenu(b, field()); });
  return b;
}

async function modeMenu(b, el) {
  const ime = el?.__zhIme;
  if (!ime) return;
  const { openContextMenu } = await import('../context-menu.js');
  const s = zhSettings();
  const r = b.getBoundingClientRect();
  const back = () => el.isConnected && el.focus({ preventScroll: true });
  openContextMenu(r.left, r.bottom + 4, [
    { label: 'Off', icon: 'close', checked: ime.mode === 'off', run: () => ime.setMode('off') },
    { label: 'Hanzi (characters)', icon: 'text', checked: ime.mode === 'hanzi', run: () => ime.setMode('hanzi') },
    '-',
    { label: 'Simplified 简体', checked: s.script === 'simplified', run: () => zhSettings({ script: 'simplified' }) },
    { label: 'Traditional 繁體', checked: s.script === 'traditional', run: () => zhSettings({ script: 'traditional' }) },
    '-',
    { label: 'Compose from radicals or handwriting…', icon: 'hanBrush', run: () => composeInto(el) },
    { label: 'Chinese settings…', icon: 'settings', run: () => openSettings() },
  ], { title: 'Chinese input', onClose: () => setTimeout(back, 0) });
}

export function openSettings() {
  import('./settings.js').then((m) => m.openZhSettings({ client: zhClient }));
}

export function chineseField(el, name = el.id || el.getAttribute('aria-label') || 'field') {
  if (!el || el.__zhIme) return el?.__zhIme || null;
  const ime = attachIme(el, {
    kind: el.isContentEditable ? 'contenteditable' : el.nodeName === 'INPUT' ? 'input' : 'textarea',
    getMode: () => fieldMode(name),
    setMode: (m) => { setFieldMode(name, m); showSmallButtons(); },
  });
  fields.add(el);
  showSmallButtons();
  return ime;
}
const fields = new Set();
globalThis.addEventListener?.('zh-settings', () => showSmallButtons());
function showSmallButtons() {
  if (!zhEverUsed()) return;
  for (const el of fields) {
    if (!el.isConnected || el.__zhButton) continue;
    const b = zhButton(() => el, { small: true, doc: el.ownerDocument });
    el.__zhButton = b;
    const slot = el.dataset?.zhSlot && el.ownerDocument.getElementById(el.dataset.zhSlot);
    if (slot) {
      b.classList.add('zh-inline');
      slot.append(b);
      el.__zhIme.addButton(b);
      continue;
    }
    el.insertAdjacentElement('afterend', b);
    el.parentElement?.classList.add('zh-host');
    el.__zhIme.addButton(b);
    const place = () => { b.style.left = `${el.offsetLeft + el.clientLeft + el.clientWidth - 26}px`; b.style.top = `${el.offsetTop + el.clientTop + 3}px`; b.style.right = 'auto'; };
    place();
    el.addEventListener('focus', place);
    el.addEventListener('input', place);
    globalThis.ResizeObserver && new ResizeObserver(place).observe(el);
  }
}
globalThis.addEventListener?.('zh-mode-used', showSmallButtons);
export const zhUsedNow = () => { try { localStorage.setItem('notecomplete-zh-used', '1'); } catch {   } showSmallButtons(); };

export const imeMenuOpen = (doc = document) => !!doc.querySelector('.zh-ime:not([hidden])');
