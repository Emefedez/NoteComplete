import { icon } from '../icons.js';
import { openContextMenu } from '../context-menu.js';
import { adaptMath, adaptMathToLatex, isInsideMathDelimiters } from '../math/math-adapt.js';
import { openMathAdaptSheet } from '../math/math-adapt-sheet.js';
import { HIGHLIGHT_COLOURS, wrapHighlight } from '../md-highlight.js';
import { HAN, hasHan, htmlHit, lookUp, listen, lookupable, editableReplacer } from './zh-menu.js';
import {
  translate, translateMany, isPinyin, pinyinToHanzi, alignWords, zhLang, ALIGN_COLOURS,
  TRANSLATE_LANGUAGES, favoriteTranslateLangs, toggleFavoriteTranslateLang, translateLangInfo,
} from './translate.js';

let host = {};
export const SELECTION_BAR_DELAY_MS = 240;
const MAX = 2000;
const PASSAGE = '#textBody, #textEditor, #notesRender, #notesEditor, .text-layer';
const STUDY_ACTIONS = [
  ['Summary', 'Summarize this passage concisely in its original language.'],
  ['Cards', 'Create flashcards from this passage in its original language. Use a Markdown table with Question and Answer columns.'],
  ['Diagram', 'Turn this passage into a Mermaid flowchart. Use a fenced mermaid code block and label nodes in the original language.'],
];

export function passageActions(near, draft) {
  if (!draft || !near?.closest?.(PASSAGE)) return [];
  return STUDY_ACTIONS.map(([label, instruction]) => ({
    label, title: `Draft an AI request – ${instruction}`,
    run: text => draft(`${instruction}\n\n${text}`),
  }));
}
const SKIP = 'select, input[type="checkbox"], input[type="radio"], input[type="search"], input[type="number"], .context-menu, .zh-select-bar, .zh-ime, .math-adapt-sheet, .pk-window-head, [data-no-zh-bar]';
const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const isTextField = (node) =>
  node instanceof HTMLTextAreaElement ||
  (node instanceof HTMLInputElement && (!node.type || node.type === 'text' || node.classList.contains('math-bar-input')));

export function selectionText(sel) {
  if (!sel?.rangeCount || sel.isCollapsed) return '';
  const range = sel.getRangeAt(0);
  const root = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  if (!root?.querySelector?.('rt, rp, .zh-ruby') && !root?.closest?.('rt, .zh-ruby')) return sel.toString();
  let out = '';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!range.intersectsNode(n) || n.parentElement?.closest('rt, rp, .zh-ruby')) continue;
    const a = n === range.startContainer ? range.startOffset : 0, b = n === range.endContainer ? range.endOffset : n.data.length;
    out += n.data.slice(a, b);
  }
  return out;
}

export async function copySelectionText(text, { clipboard = globalThis.navigator?.clipboard, doc = globalThis.document } = {}) {
  const value = String(text ?? '');
  if (!value) return false;
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(value);
      return true;
    } catch { /* fall through to execCommand fallback */ }
  }
  if (!doc?.createElement || !doc?.body) return false;
  const ta = doc.createElement('textarea');
  ta.value = value;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  ta.style.pointerEvents = 'none';
  ta.style.left = '-9999px';
  doc.body.append(ta);
  try {
    ta.focus?.({ preventScroll: true });
    ta.select?.();
    ta.setSelectionRange?.(0, value.length);
    return Boolean(doc.execCommand?.('copy'));
  } catch {
    return false;
  } finally {
    ta.remove?.();
  }
}

export function shouldKeepBarOnPointerDown(target) {
  return Boolean(target?.closest?.('.zh-select-bar, .pdf-touch-sel-handle'));
}

let bar = null, barFor = '', barNear = null, fromSelection = false, copyFeedbackTimer = 0;
function closeStudyMenus(root = bar) {
  if (!root?.querySelectorAll) return;
  for (const menu of root.querySelectorAll('.zh-select-study-menu')) {
    menu.hidden = true;
    menu.style.display = 'none';
    menu.previousElementSibling?.setAttribute?.('aria-expanded', 'false');
  }
}
function hideBar() {
  clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = 0;
  closeStudyMenus();
  if (bar) bar.hidden = true;
  barFor = '';
  barNear = null;
}
function positionBar(rect, { preferAbove = false } = {}) {
  if (!bar || !rect) return;
  const zRaw = parseFloat(document.documentElement.style.zoom);
  const z = Number.isFinite(zRaw) && zRaw > 0 ? zRaw : 1;
  const vw = innerWidth / z, vh = innerHeight / z;
  bar.style.maxWidth = `${vw - 16}px`;
  const w = bar.offsetWidth || 200, h = bar.offsetHeight || 38;
  const rTop = rect.top / z, rBot = rect.bottom / z;
  const anchorX = preferAbove && Number.isFinite(rect.left) ? (rect.left + rect.right) / (2 * z) : rect.right / z;
  const gapBelow = preferAbove ? 42 : 8;
  const fitsAbove = rTop - 8 - h >= 8;
  const fitsBelow = rBot + gapBelow + h < vh;
  const placeAbove = preferAbove ? (fitsAbove || !fitsBelow) : !fitsBelow;
  Object.assign(bar.style, {
    position: 'fixed',
    left: `${Math.max(8, Math.min(vw - w - 8, anchorX - w / 2))}px`,
    top: `${placeAbove ? Math.max(8, rTop - h - 8) : Math.min(vh - h - 8, rBot + gapBelow)}px`,
  });
}
function iconButton(name, title, run, { keepBarUntilRun = false } = {}) {
  const b = el('button', 'sel-bar-icon');
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.append(icon(name));
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  b.onclick = (e) => {
    e.stopPropagation();
    const t = barFor;
    if (keepBarUntilRun) { run(t); hideBar(); }
    else { hideBar(); run(t); }
  };
  return b;
}
function textButton(label, title, run, iconName = '') {
  const b = el('button', 'sel-bar-btn');
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  if (iconName) b.append(icon(iconName));
  b.append(el('span', '', label));
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  b.onclick = (e) => { e.stopPropagation(); const t = barFor; hideBar(); run(t); };
  return b;
}
const markDefaults = { '': '', _: '_', '.': '.red' };
function markButton(iconName, label, prefix, apply) {
  const control = el('div', 'sel-bar-mark');
  const button = iconButton(iconName, label, t => apply(t, markDefaults[prefix]));
  button.setAttribute('aria-expanded', 'false');
  button.title = `${label} · hover or press Down for colours`;
  const palette = el('div', 'sel-bar-palette');
  palette.hidden = true;
  palette.setAttribute('role', 'group');
  palette.setAttribute('aria-label', `${label} colours`);
  const show = open => {
    if (open) for (const other of bar?.querySelectorAll('.sel-bar-mark') || []) {
      if (other !== control) {
        other.querySelector('.sel-bar-palette').hidden = true;
        other.firstChild.setAttribute('aria-expanded', 'false');
      }
    }
    palette.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      palette.classList.remove('above');
      palette.classList.toggle('above', palette.getBoundingClientRect().bottom > innerHeight - 4);
    }
  };
  for (const [name, colour] of Object.entries(HIGHLIGHT_COLOURS)) {
    if (prefix === '.' && name === 'yellow') continue;
    const tag = name === 'yellow' ? prefix : `${prefix}${name}`;
    const chip = el('button', 'sel-bar-swatch');
    chip.type = 'button';
    chip.title = colour.label;
    chip.setAttribute('aria-label', `${label}: ${colour.label}`);
    chip.style.setProperty('--swatch', prefix ? colour.strong : colour.fill);
    chip.addEventListener('pointerdown', e => e.preventDefault());
    chip.onclick = e => { e.stopPropagation(); markDefaults[prefix] = tag; apply(barFor, tag); hideBar(); };
    palette.append(chip);
  }
  const pickDefault = button.onclick;
  button.onclick = e => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') { e.stopPropagation(); show(palette.hidden); }
    else pickDefault(e);
  };
  button.onkeydown = e => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault(); e.stopPropagation();
    show(true);
    palette.firstElementChild?.focus();
  };
  let timer = 0;
  control.onpointerenter = e => {
    clearTimeout(timer);
    if (e.pointerType === 'mouse') timer = setTimeout(() => show(true), 170);
  };
  control.onpointerleave = e => {
    clearTimeout(timer);
    if (e.pointerType === 'mouse') timer = setTimeout(() => show(false), 140);
  };
  control.onfocusout = e => { if (!control.contains(e.relatedTarget)) show(false); };
  control.append(button, palette);
  return control;
}
function buildStudyDropdown(items) {
  const validItems = items.filter(Boolean);
  if (!validItems.length) return null;
  const wrap = el('div', 'zh-select-study-wrap');
  Object.assign(wrap.style, { position: 'relative', display: 'inline-flex' });

  const toggle = el('button', 'sel-bar-btn zh-select-study-toggle', 'Study ▾');
  toggle.type = 'button';
  toggle.title = 'Study actions';
  toggle.setAttribute('aria-label', 'Study actions');
  toggle.setAttribute('aria-haspopup', 'menu');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('pointerdown', (e) => e.preventDefault());

  const menu = el('div', 'zh-select-study-menu');
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  Object.assign(menu.style, {
    position: 'absolute',
    top: 'calc(100% + 4px)',
    right: '0',
    display: 'none',
    flexDirection: 'column',
    gap: '2px',
    minWidth: '132px',
    padding: '4px',
    background: 'var(--menu)',
    border: '1px solid var(--line)',
    borderRadius: 'var(--radius-box)',
    boxShadow: 'var(--shadow-pop)',
    zIndex: '4',
  });

  const setOpen = (open) => {
    if (open && bar?.querySelectorAll) {
      for (const other of bar.querySelectorAll('.zh-select-study-menu, .pdf-action-overflow, .sel-bar-palette')) {
        if (other === menu) continue;
        other.hidden = true;
        if (other.classList?.contains('zh-select-study-menu')) other.style.display = 'none';
        other.previousElementSibling?.setAttribute?.('aria-expanded', 'false');
      }
    }
    menu.hidden = !open;
    menu.style.display = open ? 'flex' : 'none';
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      menu.style.top = 'calc(100% + 4px)';
      menu.style.bottom = 'auto';
      if (typeof menu.getBoundingClientRect === 'function' && typeof innerHeight === 'number') {
        if (menu.getBoundingClientRect().bottom > innerHeight - 4) {
          menu.style.top = 'auto';
          menu.style.bottom = 'calc(100% + 4px)';
        }
      }
    }
  };

  for (const { label, title, iconName, run } of validItems) {
    const item = el('button', 'sel-bar-btn zh-select-study-item');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.title = title;
    item.setAttribute('aria-label', title);
    item.style.justifyContent = 'flex-start';
    item.style.width = '100%';
    if (iconName) {
      const svg = icon(iconName);
      if (svg) item.append(svg);
    }
    item.append(el('span', '', label));
    item.addEventListener('pointerdown', (e) => e.preventDefault());
    item.onclick = (e) => {
      e.stopPropagation();
      const t = barFor;
      hideBar();
      run(t);
    };
    menu.append(item);
  }

  toggle.onclick = (e) => {
    e.stopPropagation();
    setOpen(menu.hidden);
  };
  toggle.onkeydown = (e) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    e.stopPropagation();
    setOpen(true);
    menu.firstElementChild?.focus?.();
  };
  wrap.onfocusout = (e) => {
    if (!wrap.contains?.(e.relatedTarget)) setOpen(false);
  };

  wrap.append(toggle, menu);
  return wrap;
}
function buildRow(tag, controls, { showTag = true } = {}) {
  const items = controls.filter(Boolean);
  if (!items.length) return null;
  const row = el('div', 'sel-bar-row');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', tag);
  if (showTag && tag) row.append(el('span', 'sel-bar-tag', tag));
  row.append(...items);
  return row;
}
export function showBar(text, rect, near = null, selection = false, replace = null, insideMath = false, mathText = '', replaceFormula = null, question = text, extra = null) {
  clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = 0;
  fromSelection = selection;
  const isEditable = typeof replace === 'function';
  const inMathBar = Boolean(near?.closest?.('.math-bar-input'));
  const inMath = inMathBar || Boolean(insideMath);
  const inTinyMde = Boolean(near?.closest?.('.TinyMDE'));
  const isZh = hasHan(text) || isPinyin(text);
  const isTouchSel = Boolean(extra?.isTouch);
  const isPdfText = Boolean(isTouchSel || near?.closest?.('.text-layer'));
  const inPassage = Boolean(isPdfText || near?.closest?.(PASSAGE));
  const rows = [];
  const studyControl = (selection && inPassage) ? buildStudyDropdown([
    !isZh && {
      label: 'Translate',
      title: 'Translate selection',
      iconName: 'translate',
      run: (t) => openTranslation(t, { near, replace }),
    },
    ...passageActions(near, host.draftSelection).map(({ label, title, run }) => ({
      label,
      title,
      run: async (t) => {
        try { await run(t); }
        catch (error) { host.status?.(error.message, true); }
      },
    })),
  ]) : null;

  if (selection && isPdfText) {
    const copyBtn = el('button', 'sel-bar-btn sel-bar-copy');
    copyBtn.type = 'button';
    copyBtn.title = 'Copy selected text';
    copyBtn.setAttribute('aria-label', 'Copy selected text');
    const copyLabel = el('span', '', 'Copy');
    const copySvg = icon('copy');
    if (copySvg) copyBtn.append(copySvg);
    copyBtn.append(copyLabel);
    copyBtn.addEventListener('pointerdown', (e) => e.preventDefault());
    copyBtn.onclick = async (e) => {
      e.stopPropagation();
      const t = barFor;
      const ok = await copySelectionText(t);
      if (ok) {
        copyLabel.textContent = 'Copied';
        copyBtn.classList.add('copied');
        host.status?.('Copied.');
        clearTimeout(copyFeedbackTimer);
        copyFeedbackTimer = setTimeout(() => { hideBar(); extra?.clear?.(); }, 650);
      } else {
        host.status?.('Could not copy to clipboard.', true);
      }
    };

    const selectAllBtn = typeof extra?.selectAll === 'function' ? (() => {
      const b = el('button', 'sel-bar-btn');
      b.type = 'button';
      b.title = 'Select all text on this page';
      b.setAttribute('aria-label', 'Select all text on this page');
      const textSvg = icon('text');
      if (textSvg) b.append(textSvg);
      b.append(el('span', '', 'Select all'));
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.onclick = (e) => { e.stopPropagation(); extra.selectAll(); };
      return b;
    })() : null;

    rows.push(buildRow('Text', [copyBtn, selectAllBtn, studyControl]));
  }

  if (isEditable) {
    rows.push(buildRow('Math', [
      textButton(
        'Adapt math',
        inMath ? 'Adapt shorthand notation to LaTeX' : 'Adapt shorthand math to inline LaTeX ($…$)',
        async (t) => {
          const out = inMath ? adaptMathToLatex(t) : adaptMath(t, { wrap: 'inline' });
          await replace(out);
          host.status?.('Adapted math to LaTeX.');
        },
        'math',
      ),
      !inMathBar && textButton(
        'Adapt block',
        'Adapt shorthand math to block LaTeX ($$…$$)',
        async (t) => {
          const out = adaptMath(t, { wrap: 'block' });
          await replace(out);
          host.status?.('Adapted math as block LaTeX.');
        },
      ),
      iconButton(
        'help',
        'Math notation & LaTeX cheat sheet',
        () => openMathAdaptSheet({ anchor: bar, onInsert: replace, status: host.status }),
        { keepBarUntilRun: true },
      ),
    ]));

    if (inTinyMde) {
      const formatReplace = mathText && replaceFormula ? replaceFormula : replace;
      const mark = (value, tag) => formatReplace(wrapHighlight(mathText || value, tag));
      rows.push(buildRow('Format', [
        iconButton('bold', 'Bold (**…**)', (t) => formatReplace(mathText ? `**${mathText}**` : `**${t}**`)),
        iconButton('italic', 'Italic (*…*)', (t) => formatReplace(mathText ? `*${mathText}*` : `*${t}*`)),
        markButton('highlight', 'Highlight', '', mark),
        markButton('underline', 'Underline', '_', mark),
        markButton('text', 'Text colour', '.', mark),
        iconButton('code', 'Inline code (`…`)', (t) => replace(`\`${t}\``)),
      ]));
    }
  }

  if (isZh) {
    const han = [...text].filter((c) => HAN.test(c)).join('');
    const shortText = [...text].length > 12 ? `${[...text].slice(0, 12).join('')}…` : text;
    rows.push(buildRow('中文', [
      iconButton('translate', `Translate “${shortText}”`, (t) => openTranslation(t, { near, replace })),
      han && host.howToAnswer && iconButton('chat', 'Cómo responder', () => host.howToAnswer(question)),
      lookupable(text) && iconButton('search', `Look up ${text.trim()}`, (t) => lookUp(t.trim(), {}, near)),
      han && [...han].length <= 12 && host.openTracePrefab && iconButton('draw', `Stroke order of ${han}`, () => host.openTracePrefab(han, near)),
      han && iconButton('speaker', `Listen to ${shortText}`, (t) => listen(t.trim())),
    ]));
  }

  if (selection && inPassage) {
    const extraRow = host.selectionActionRow?.(text, { near, replace, hideBar });
    if (extraRow) rows.push(extraRow);
    if (!isPdfText && studyControl) {
      rows.push(buildRow('Study', [studyControl], { showTag: false }));
    }
  }

  const validRows = rows.filter(Boolean);
  if (!validRows.length) {
    hideBar();
    return;
  }

  if (!bar) {
    bar = el('div', 'grab-menu zh-select-bar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Selection actions');
    bar.addEventListener('pointerdown', (e) => {
      if (!e.target?.closest?.('.zh-select-study-wrap')) closeStudyMenus(bar);
    });
    document.body.append(bar);
  }
  const wrap = el('div', 'sel-bar-rows');
  wrap.append(...validRows);
  bar.replaceChildren(wrap);
  barFor = text;
  barNear = near;
  const dialog = near?.closest?.('dialog[open]');
  if (dialog && bar.parentElement !== dialog) dialog.append(bar);
  else if (!dialog && bar.parentElement !== document.body) document.body.append(bar);
  bar.hidden = false;
  for (const row of validRows) if (!row.classList.contains('pdf-action-row')) row.style.flexWrap = 'wrap';
  positionBar(rect, { preferAbove: isTouchSel });
}

function rangeInsideMath(editable, range) {
  try {
    const pre = document.createRange();
    pre.selectNodeContents(editable);
    pre.setEnd(range.startContainer, range.startOffset);
    const start = pre.toString().length;
    const len = range.toString().length;
    return isInsideMathDelimiters(editable.textContent || '', start, start + len);
  } catch {
    return false;
  }
}
function mathTextFor(editable, range) {
  try {
    const full = editable.textContent || '';
    const pre = document.createRange();
    pre.selectNodeContents(editable);
    pre.setEnd(range.startContainer, range.startOffset);
    const start = pre.toString().length, end = start + range.toString().length;
    const re = /\$\$[^$\n]*?\$\$|\$([^$\n]+?)\$(?!\d)/g;
    let m;
    while ((m = re.exec(full))) if (start < m.index + m[0].length && end > m.index)
      return { text: m[0], start: m.index, end: m.index + m[0].length };
  } catch {   }
  return null;
}
function rangeAtOffsets(editable, from, to) {
  try {
    const doc = editable.ownerDocument || document;
    const range = doc.createRange();
    const walker = doc.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
    let pos = 0, started = false;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const next = pos + n.data.length;
      if (!started && from <= next) { range.setStart(n, Math.max(0, from - pos)); started = true; }
      if (started && to <= next) { range.setEnd(n, Math.max(0, to - pos)); return range; }
      pos = next;
    }
  } catch {   }
  return null;
}
function currentSelection(lastPointer) {
  const custom = host.customSelection?.();
  if (custom && String(custom.text || '').trim()) {
    return {
      text: custom.text,
      rect: custom.rect,
      near: custom.near || custom.page?.textLayer || custom.page?.el || null,
      replace: null,
      insideMath: false,
      mathText: '',
      replaceFormula: null,
      extra: custom,
    };
  }
  const active = document.activeElement;
  if (isTextField(active) && !active.closest(SKIP)) {
    const { selectionStart: a, selectionEnd: b } = active;
    if (a == null || a === b) return null;
    const r = active.getBoundingClientRect();
    const [x, y] = lastPointer || [r.right, r.top];
    return {
      text: active.value.slice(a, b),
      rect: { left: x, right: x, top: Math.max(r.top, y - 10), bottom: Math.min(r.bottom, y + 10) },
      near: active,
      insideMath: isInsideMathDelimiters(active.value, a, b),
      replace: async (to) => {
        active.focus();
        active.setSelectionRange(a, b);
        if (!document.execCommand('insertText', false, to)) active.setRangeText(to, a, b, 'end');
        active.dispatchEvent(new Event('input', { bubbles: true }));
      },
    };
  }
  const sel = getSelection();
  if (!sel?.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const node = range.commonAncestorContainer, near = node.nodeType === 1 ? node : node.parentElement;
  if (!near || near.closest(SKIP)) return null;
  const text = (near.closest('.sheet') && host.pageText?.(sel)) || selectionText(sel);
  const rects = [...range.getClientRects()].filter((r) => r.width || r.height);
  const rect = rects.at(-1) || range.getBoundingClientRect();
  const editable = near.closest?.('[contenteditable="true"], [contenteditable=""]');
  const replace = editable ? editableReplacer(editable, range, text) : null;
  const insideMath = editable ? rangeInsideMath(editable, range) : false;
  const math = insideMath ? mathTextFor(editable, range) : null;
  let replaceFormula = null;
  if (editable && math) {
    const whole = rangeAtOffsets(editable, math.start, math.end);
    if (whole) replaceFormula = editableReplacer(editable, whole, math.text);
  }
  return { text, rect, near, replace, insideMath, mathText: math?.text || '', replaceFormula };
}

export function installZhSelection(h = {}) {
  host = { ...host, ...h };
  installMarkdownChineseTouch();
  let pointer = null, timer = 0, repositionFrame = 0;
  const syncNow = () => {
    const s = currentSelection(pointer);
    const text = String(s?.text || '').trim();
    const isZh = hasHan(text) || isPinyin(text);
    const isEditable = Boolean(s?.replace);
    const isTouch = Boolean(s?.extra?.isTouch);
    if (!s || !text || text.length > MAX || (!isZh && !isEditable && !isTouch && !s.near?.closest?.(PASSAGE))) return fromSelection && hideBar();
    if (text === barFor && s.near === barNear && !bar?.hidden) {
      if (isTouch && s.rect) positionBar(s.rect, { preferAbove: true });
      return;
    }
    showBar(text, s.rect, s.near, true, s.replace, s.insideMath, s.mathText, s.replaceFormula, text, s.extra || null);
  };
  const check = () => {
    clearTimeout(timer);
    const delay = bar && !bar.hidden ? 30 : SELECTION_BAR_DELAY_MS;
    timer = setTimeout(syncNow, delay);
  };
  document.addEventListener('pointerup', (e) => { pointer = [e.clientX, e.clientY]; if (!e.target.closest?.('.zh-select-bar')) check(); }, true);
  document.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a')) { pointer = null; check(); } }, true);
  document.addEventListener('pointerdown', (e) => {
    if (shouldKeepBarOnPointerDown(e.target)) return;
    clearTimeout(timer);
    if (bar && !bar.hidden) hideBar();
  }, true);
  document.addEventListener('selectionchange', () => {
    const node = document.getSelection()?.anchorNode;
    const anchor = node?.parentElement;
    if (anchor?.closest('.notes-render, .TinyMDE, .text-layer')) check();
    if (bar && !bar.hidden && fromSelection && !bar.contains(document.activeElement) && !String(currentSelection(pointer)?.text || '').trim()) hideBar();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bar && !bar.hidden) {
      const openPop = bar.querySelector('.zh-select-study-menu:not([hidden]), .pdf-action-overflow:not([hidden]), .sel-bar-palette:not([hidden])');
      if (openPop) {
        openPop.hidden = true;
        if (openPop.classList?.contains('zh-select-study-menu')) openPop.style.display = 'none';
        const opener = openPop.previousElementSibling;
        opener?.setAttribute?.('aria-expanded', 'false');
        opener?.focus?.();
        return;
      }
      hideBar();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const active = document.activeElement;
      if (isTextField(active) && !active.closest(SKIP)) {
        e.preventDefault();
        e.stopPropagation();
        const a = active.selectionStart ?? 0;
        const b = active.selectionEnd ?? 0;
        const dir = active.selectionDirection || 'forward';
        const head = dir === 'backward' ? a : b;
        const anchor = dir === 'backward' ? b : a;
        let next = head;
        if (e.key === 'ArrowLeft') {
          const nl = head > 0 ? active.value.lastIndexOf('\n', head - 1) : -1;
          next = nl === -1 ? 0 : nl + 1;
        } else {
          const nl = active.value.indexOf('\n', head);
          next = nl === -1 ? active.value.length : nl;
        }
        if (e.shiftKey) {
          if (next < anchor) active.setSelectionRange(next, anchor, 'backward');
          else active.setSelectionRange(anchor, next, 'forward');
          pointer = null;
          check();
        } else {
          active.setSelectionRange(next, next, 'none');
        }
        return;
      }
      const editable = active?.closest?.('[contenteditable="true"], [contenteditable=""]');
      if (editable && !editable.closest(SKIP)) {
        const sel = getSelection();
        if (sel?.modify) {
          e.preventDefault();
          e.stopPropagation();
          sel.modify(e.shiftKey ? 'extend' : 'move', e.key === 'ArrowLeft' ? 'backward' : 'forward', 'lineboundary');
          if (e.shiftKey) { pointer = null; check(); }
        }
      }
    }
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (e.defaultPrevented) return;
    const target = e.target;
    if (!(target instanceof Element) || target.closest(SKIP)) return;
    const s = currentSelection([e.clientX, e.clientY]);
    const text = String(s?.text || '').trim();
    if (!s || !s.replace || !text || text.length > MAX || hasHan(text)) return;
    const inMathBar = Boolean(s.near?.closest?.('.math-bar-input'));
    const inMath = inMathBar || Boolean(s.insideMath);
    if (e.shiftKey) {
      if (isPinyin(text)) return;
      e.preventDefault();
      e.stopPropagation();
      hideBar();
      const out = inMath ? adaptMathToLatex(text) : adaptMath(text, { wrap: 'inline' });
      Promise.resolve(s.replace(out)).then(() => host.status?.('Adapted math to LaTeX.'));
      return;
    }
    e.preventDefault();
    hideBar();
    const entries = [
      {
        label: inMath ? 'Adapt math to LaTeX' : 'Adapt math to LaTeX ($…$)',
        icon: 'math',
        key: '⇧ Right-click',
        run: async () => {
          const out = inMath ? adaptMathToLatex(text) : adaptMath(text, { wrap: 'inline' });
          await s.replace(out);
          host.status?.('Adapted math to LaTeX.');
        },
      },
      !inMathBar && {
        label: 'Adapt math as block ($$…$$)',
        icon: 'mathBox',
        run: async () => {
          const out = adaptMath(text, { wrap: 'block' });
          await s.replace(out);
          host.status?.('Adapted math as block LaTeX.');
        },
      },
      {
        label: 'Math notation cheat sheet…',
        icon: 'help',
        run: () => openMathAdaptSheet({ anchor: s.near, onInsert: s.replace, status: host.status }),
      },
      '-',
      {
        label: 'Copy',
        icon: 'copy',
        key: 'Ctrl C',
        run: () => navigator.clipboard?.writeText(s.text),
      },
    ].filter(Boolean);
    openContextMenu(e.clientX, e.clientY, entries, {
      title: 'Math',
      host: s.near?.closest?.('dialog[open]') || null,
    });
  }, true);
  const onViewportChange = () => {
    const custom = host.customSelection?.();
    if (custom && String(custom.text || '').trim()) {
      if (repositionFrame) return;
      repositionFrame = requestAnimationFrame(() => {
        repositionFrame = 0;
        const fresh = host.customSelection?.();
        if (!fresh || !String(fresh.text || '').trim()) { hideBar(); return; }
        const r = fresh.rect;
        if (!r || r.bottom < 0 || r.top > innerHeight) {
          if (bar) bar.hidden = true;
          return;
        }
        if (!bar || bar.hidden || barFor !== String(fresh.text).trim()) syncNow();
        else positionBar(r, { preferAbove: true });
      });
      return;
    }
    clearTimeout(timer);
    hideBar();
  };
  addEventListener('scroll', onViewportChange, { capture: true, passive: true });
  addEventListener('resize', onViewportChange);
  return { update: syncNow, hide: hideBar };
}

function pickMarkdownChinese(hit, near) {
  const chars = [];
  let at = 0;
  for (const char of hit.text) {
    if (HAN.test(char)) chars.push({ char, at });
    at += char.length;
  }
  const active = chars.findIndex(({ at }) => at === hit.index);
  if (active < 0) return;
  const start = Math.max(0, active - 11);
  const selected = new Set([active - start]);
  const dialog = el('dialog', 'ocr-dialog zh-character-picker');
  const title = el('h2', '', 'Choose Chinese characters');
  title.id = 'zhCharacterPickerTitle';
  dialog.setAttribute('aria-labelledby', title.id);
  const grid = el('div', 'zh-character-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Characters');
  const actions = el('div', 'ocr-actions');
  const button = (label, run) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.onclick = run;
    return b;
  };
  const value = () => buttons.filter((_, index) => selected.has(index)).map(b => b.textContent).join('');
  const lookup = button('Look up', () => { const text = value(); dialog.close(); void lookUp(text, {}, near); });
  const trace = button('Stroke order', () => { const text = value(); dialog.close(); void host.openTracePrefab?.(text, near); });
  const update = () => {
    for (const [index, b] of buttons.entries()) {
      b.setAttribute('aria-pressed', String(selected.has(index)));
      b.disabled = selected.size >= 12 && !selected.has(index);
    }
    lookup.disabled = !lookupable(value());
    trace.disabled = !selected.size;
  };
  const buttons = chars.slice(start, active + 12).map(({ char }, index) => button(char, () => {
    if (selected.has(index)) selected.delete(index);
    else selected.add(index);
    update();
  }));
  grid.append(...buttons);
  actions.append(button('Close', () => dialog.close()), lookup);
  if (host.openTracePrefab) actions.append(trace);
  dialog.append(title, grid, actions);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  (near.closest('dialog[open]') || document.body).append(dialog);
  update();
  dialog.showModal();
}

function installMarkdownChineseTouch() {
  let press = null;
  const end = () => {
    if (!press) return;
    clearTimeout(press.timer);
    press.target.classList.remove('zh-touch-press');
    press = null;
  };
  document.addEventListener('pointerdown', e => {
    end();
    if (!['touch', 'pen'].includes(e.pointerType) || !e.isPrimary || e.button !== 0) return;
    const target = e.target;
    const near = target.closest?.('#textBody:not(.text-plain, .text-diagram), #notesRender');
    if (!near || target.closest('a, button, input, .katex, [data-nc-prefab-spec]')) return;
    const hit = htmlHit(e.clientX, e.clientY);
    if (!hit || !near.contains(hit.node)) return;
    target.classList.add('zh-touch-press');
    const open = () => {
      if (press.opened) return;
      press.opened = true;
      hideBar();
      pickMarkdownChinese(hit, near);
    };
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, target, open, timer: setTimeout(open, 420), opened: false };
  }, true);
  document.addEventListener('pointermove', e => {
    if (e.pointerId === press?.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) end();
  }, true);
  document.addEventListener('pointerup', e => {
    if (e.pointerId !== press?.id) return;
    press.open();
    end();
  }, true);
  document.addEventListener('pointercancel', end, true);
  document.addEventListener('contextmenu', e => {
    if (!press || e.target !== press.target) return;
    e.preventDefault();
    press.open();
  }, true);
}

let win = null;
const COLOUR_KEY = 'notecomplete-zh-colours';
const coloursWanted = () => { try { return localStorage.getItem(COLOUR_KEY) === '1'; } catch { return false; } };
const wantColours = (on) => { try { localStorage.setItem(COLOUR_KEY, on ? '1' : '0'); } catch {   } };

export async function openTranslation(text, { near = null, to = null, openSearch = false, replace = null } = {}) {
  text = String(text || '').trim().slice(0, MAX);
  if (!text) return null;
  const { zhWindow } = await import('./zh-window.js');
  const { attachIme, zhButton, characterButton } = await import('./ime.js');
  const { fieldMode, setFieldMode } = await import('./settings.js');
  win?.close();
  let ime;
  const w = zhWindow({ key: 'zh-translate', title: 'Translate', width: 480, tall: 580, near, onClose: () => { ime?.detach(); if (win === w) win = null; } });
  win = w;
  w.el.classList.add('zh-translate');
  let token = 0, source = text, words = null, result = null, colours = false;
  let targetLang = to || zhLang() || favoriteTranslateLangs()[0] || 'es';
  const status = (msg, bad = false) => host.status?.(msg, bad);
  const head = el('div', 'zh-tr-head');
  const langBar = el('div', 'zh-tr-langs');
  langBar.setAttribute('role', 'group');
  langBar.setAttribute('aria-label', 'Favorite translation languages');
  const searchBtn = el('button', 'icon-button zh-tr-search-btn');
  searchBtn.type = 'button';
  searchBtn.title = 'Search other languages and add to favorites';
  searchBtn.setAttribute('aria-label', searchBtn.title);
  searchBtn.setAttribute('aria-expanded', String(openSearch));
  searchBtn.append(icon('search'));
  const by = el('small', 'muted zh-tr-by');
  head.append(langBar, searchBtn, by);

  const searchPanel = el('div', 'zh-tr-search-panel');
  searchPanel.hidden = !openSearch;
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'zh-tr-search-input';
  searchInput.placeholder = 'Search languages (French, Japanese, German…)';
  searchInput.setAttribute('aria-label', 'Search translation languages');
  const searchList = el('div', 'zh-tr-lang-list');
  searchPanel.append(searchInput, searchList);

  function renderLangBar() {
    const favs = favoriteTranslateLangs();
    const shown = favs.includes(targetLang) ? favs : [...favs, targetLang];
    langBar.replaceChildren(...shown.map((code) => {
      const info = translateLangInfo(code);
      const b = el('button', 'zh-tr-lang-btn', info.native);
      b.type = 'button';
      b.title = `Translate to ${info.name} (${info.native})`;
      b.setAttribute('aria-pressed', String(code === targetLang));
      b.onclick = () => { targetLang = code; renderLangBar(); renderSearchList(); run(); };
      return b;
    }));
  }
  function renderSearchList() {
    const q = searchInput.value.trim().toLowerCase();
    const favs = new Set(favoriteTranslateLangs());
    const matches = TRANSLATE_LANGUAGES.filter((l) => !q || l.name.toLowerCase().includes(q) || l.native.toLowerCase().includes(q) || l.code.toLowerCase().includes(q));
    searchList.replaceChildren(...matches.map((l) => {
      const row = el('div', 'zh-tr-lang-row');
      const pick = el('button', 'zh-tr-lang-pick');
      pick.type = 'button';
      pick.setAttribute('aria-pressed', String(l.code === targetLang));
      pick.append(el('strong', '', l.native), el('small', 'muted', l.name !== l.native ? l.name : ''));
      pick.onclick = () => { targetLang = l.code; searchPanel.hidden = true; searchBtn.setAttribute('aria-expanded', 'false'); renderLangBar(); run(); };
      const star = el('button', 'star-toggle zh-tr-lang-star');
      star.type = 'button';
      const isFav = favs.has(l.code);
      star.setAttribute('aria-pressed', String(isFav));
      star.title = isFav ? `Remove ${l.name} from favorites` : `Add ${l.name} to favorites`;
      star.setAttribute('aria-label', star.title);
      star.append(icon('star'));
      star.onclick = (e) => {
        e.stopPropagation();
        toggleFavoriteTranslateLang(l.code);
        renderLangBar();
        renderSearchList();
      };
      row.append(pick, star);
      return row;
    }));
  }
  searchBtn.onclick = () => {
    searchPanel.hidden = !searchPanel.hidden;
    searchBtn.setAttribute('aria-expanded', String(!searchPanel.hidden));
    if (!searchPanel.hidden) { renderSearchList(); searchInput.focus(); }
  };
  searchInput.oninput = renderSearchList;
  renderLangBar();
  if (openSearch) { renderSearchList(); requestAnimationFrame(() => searchInput.focus()); }

  const from = el('p', 'muted zh-tr-from');
  const editor = el('textarea', 'zh-tr-input zh-cjk');
  editor.rows = 2;
  editor.maxLength = MAX;
  editor.dataset.noZhBar = '';
  editor.value = text;
  editor.placeholder = 'Escribe o pega texto aquí';
  editor.setAttribute('aria-label', 'Texto para traducir');
  const toggle = zhButton(() => editor);
  ime = attachIme(editor, { getMode: () => fieldMode('translator'), setMode: mode => setFieldMode('translator', mode) });
  ime.addButton(toggle);
  const submit = el('button', 'primary', 'Traducir');
  submit.type = 'button';
  submit.title = 'Traducir (Intro) · Nueva línea (Mayús + Intro)';
  const controls = el('div', 'zh-tr-controls');
  controls.append(toggle, characterButton(toggle), submit);
  const src = el('p', 'zh-tr-source zh-cjk');
  const out = el('p', 'zh-tr-target');
  w.body.replaceChildren(head, searchPanel, editor, controls, from, src, out);
  const colourBtn = el('button', 'zh-tr-colours');
  colourBtn.type = 'button';
  colourBtn.title = 'Colour each word and the part of the translation that says it (the dictionary on this device and one more request)';
  colourBtn.append(icon('highlight'), el('span', '', 'Colours'));
  colourBtn.onclick = () => { colours = !colours; wantColours(colours); paint(); };
  function copyControl(label, target, value) {
    const button = el('button', 'icon-button zh-tr-copy');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.append(icon('copy'));
    button.disabled = true;
    button.onclick = async () => {
      const selection = document.getSelection();
      const within = selection?.rangeCount && !selection.isCollapsed &&
        target.contains(selection.getRangeAt(0).commonAncestorContainer);
      const partial = target === editor && editor.selectionStart !== editor.selectionEnd;
      const text = partial ? editor.value.slice(editor.selectionStart, editor.selectionEnd)
        : within ? selection.toString() : value();
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        status('Copied.');
      } catch {
        const range = document.createRange();
        if (target === editor) {
          editor.focus();
          if (!partial) editor.select();
        } else if (!within) {
          range.selectNodeContents(target);
          selection.removeAllRanges();
          selection.addRange(range);
        }
        status('Text selected. Use Copy on your device.');
      }
    };
    const row = el('div', 'zh-tr-row');
    target.replaceWith(row);
    row.append(target, button);
    return button;
  }
  const copySource = copyControl('Copy original', editor, () => editor.value);
  const copyTarget = copyControl('Copy translation', out, () => result?.text);
  const replaceBtn = replace ? el('button', 'primary zh-tr-replace') : null;
  if (replaceBtn) {
    replaceBtn.type = 'button';
    replaceBtn.disabled = true;
    replaceBtn.title = 'Replace the selected text with this translation';
    replaceBtn.append(icon('swap'), el('span', '', 'Replace'));
    replaceBtn.onclick = async () => {
      if (!result?.text) return;
      try {
        await replace(result.text);
        status(`Replaced with ${translateLangInfo(targetLang).native} translation.`);
        w.close();
      } catch (e) { status(e.message, true); }
    };
  }
  w.foot.replaceChildren(...[colourBtn, replaceBtn].filter(Boolean));
  w.foot.classList.add('zh-lk-actions');

  async function split(source) {
    try {
      const { chinese } = await import('./client.js');
      const runs = await chinese().annotate(source, {});
      const list = [];
      let at = 0;
      for (const r of runs || []) {
        if (r.start > at) list.push({ text: source.slice(at, r.start) });
        list.push({ text: r.text, pinyin: (r.pinyin || []).join(' ') });
        at = r.end;
      }
      if (at < source.length) list.push({ text: source.slice(at) });
      return list.length ? list : [{ text: source }];
    } catch { return [{ text: source }]; }
  }
  function drawSource(spans = []) {
    src.hidden = !hasHan(source);
    src.replaceChildren(...words.map((wd, i) => {
      if (!HAN.test(wd.text)) return wd.text;
      const b = el('span', 'zh-tr-word', wd.text);
      b.tabIndex = 0;
      b.setAttribute('role', 'button');
      b.title = `${wd.pinyin ? `${wd.pinyin} · ` : ''}Look up ${wd.text}`;
      const lookup = () => lookUp(wd.text, { reading: wd.pinyin }, w.el);
      b.onclick = () => { if (document.getSelection()?.isCollapsed) lookup(); };
      b.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lookup(); }
      };
      const hit = spans.find((s) => s.word === i);
      if (hit) b.style.setProperty('--zh-c', hit.colour);
      return b;
    }));
  }
  function drawTarget(spans = []) {
    const t = result?.text || '';
    const parts = [];
    let at = 0;
    for (const s of [...spans].sort((a, b) => a.start - b.start)) {
      if (s.start > at) parts.push(t.slice(at, s.start));
      const m = el('mark', 'zh-tr-part', t.slice(s.start, s.end));
      m.style.setProperty('--zh-c', s.colour);
      parts.push(m);
      at = s.end;
    }
    parts.push(t.slice(at));
    out.replaceChildren(...parts);
  }
  async function paint() {
    const canColour = hasHan(source) && (targetLang === 'es' || targetLang === 'en');
    colourBtn.hidden = !canColour;
    colourBtn.setAttribute('aria-pressed', String(colours));
    if (!canColour || !colours || !result) { drawSource(); drawTarget(); return; }
    const mine = token, lang = targetLang;
    colourBtn.disabled = true;
    try {
      const han = words.filter((wd) => HAN.test(wd.text));
      const own = await translateMany(han.map((wd) => wd.text), { to: lang }).catch(() => han.map(() => ''));
      const { chinese } = await import('./client.js');
      const meanings = lang === 'en'
        ? await Promise.all(han.map((wd) => chinese().lookup(wd.text, {}).then((r) => (r?.entries || []).flatMap((e) => e.gloss || []).slice(0, 8), () => [])))
        : han.map(() => []);
      if (mine !== token) return;
      const byWord = new Map(han.map((wd, i) => [wd, [own[i], ...meanings[i]].filter(Boolean)]));
      const found = alignWords(words.map((wd) => ({ text: wd.text, meanings: byWord.get(wd) || [] })), result.text);
      const spans = found.map((s, k) => ({ ...s, colour: ALIGN_COLOURS[k % ALIGN_COLOURS.length] }));
      drawSource(spans);
      drawTarget(spans);
      if (!spans.length) status('No part of the translation could be matched to a word.', true);
    } catch (e) { status(e.message, true); } finally { if (mine === token) colourBtn.disabled = false; }
  }
  function invalidate() {
    token++;
    result = null;
    copyTarget.disabled = true;
    if (replaceBtn) replaceBtn.disabled = true;
    submit.disabled = copySource.disabled = !editor.value.trim();
    colourBtn.disabled = true;
    from.hidden = src.hidden = true;
    by.textContent = out.textContent = '';
    w.setTitle('Translate');
  }
  editor.oninput = invalidate;
  editor.onkeydown = e => {
    if (e.key !== 'Enter' || e.shiftKey || e.defaultPrevented || e.isComposing || e.keyCode === 229 || ime.busy) return;
    e.preventDefault();
    run();
  };
  submit.onclick = run;
  async function run() {
    invalidate();
    const mine = token, input = editor.value.trim();
    if (!input) return;
    const stale = () => mine !== token || win !== w;
    out.replaceChildren(el('span', 'muted', 'Translating…'));
    try {
      source = input;
      if (!hasHan(input) && isPinyin(input)) {
        const { chinese } = await import('./client.js');
        const client = chinese();
        const han = await pinyinToHanzi(input, (q, opts) => client.candidates(q, opts)).catch(() => '');
        if (stale()) return;
        source = han || input;
        from.hidden = false;
        from.textContent = han ? 'From pinyin' : 'No characters found for all of the pinyin.';
      }
      w.setTitle(`Translate ${[...source].length > 10 ? `${[...source].slice(0, 10).join('')}…` : source}`);
      const parts = await split(source);
      if (stale()) return;
      words = parts;
      drawSource();
      colourBtn.hidden = !hasHan(source) || !['es', 'en'].includes(targetLang);
      const srcLang = hasHan(source) ? 'zh-CN' : 'auto';
      const response = await translate(source, { from: srcLang, to: targetLang });
      if (stale()) return;
      colourBtn.disabled = false;
      result = response;
      copyTarget.disabled = !result?.text;
      by.textContent = result.by === 'MyMemory' ? 'MyMemory' : 'Google Translate';
      if (replaceBtn) replaceBtn.disabled = !result?.text;
      drawTarget();
      paint();
    } catch (e) {
      if (stale()) return;
      result = null;
      if (replaceBtn) replaceBtn.disabled = true;
      out.replaceChildren(el('span', 'muted', e.message));
    }
  }

  colours = coloursWanted();
  colourBtn.setAttribute('aria-pressed', String(colours));
  await run();
  return w;
}
