import { textFind } from './text-find.js';
import { renderMarkdown } from './rich-text.js';
import { characterButton, attachIme, zhButton } from './chinese/ime.js';
import { fieldMode, setFieldMode } from './chinese/settings.js';
import { noteMode, setNoteMode } from './chinese/ruby.js';
import { MARKER, PREFAB_LINE, decorateTinyMdeLines, attachMarkdownPrefabContextMenu, prefabCommand, insertPrefabInto } from './markdown-prefab.js';
import { highlightCommand, tinyMdeHighlightGrammar } from './md-highlight.js';
import { paths as iconPaths } from './icons.js';
import { attachPictureInput, pictureCommand } from './md-pictures.js';
import { makeDragScrollStrip } from './drag-strip.js';

export { PREFAB_LINE, decorateTinyMdeLines, attachMarkdownPrefabContextMenu };

export const MARKDOWN_COMMANDS = [
  'undo', 'redo', '|',
  'h1', 'h2', '|',
  'bold', 'italic', 'strikethrough', highlightCommand(iconPaths.highlight), 'code', '|',
  'ul', 'ol', 'tasklist', '|',
  'blockquote', 'hr', '|',
  'insertLink', 'insertImage', pictureCommand(),
];

const $ = id => document.getElementById(id);
let library = null;
export function loadEditor() {
  return library ||= new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = './vendor/tinymde/tiny-mde.min.css';
    document.head.append(css);
    const script = document.createElement('script');
    script.src = './vendor/tinymde/tiny-mde.min.js';
    script.onload = () => resolve(window.TinyMDE);
    script.onerror = () => { library = null; reject(Error('The notes editor could not be loaded.')); };
    document.head.append(script);
  });
}
export const MARKDOWN_GRAMMAR = { customInlineGrammar: tinyMdeHighlightGrammar() };
export function toIndex(text, { row, col }) {
  const lines = text.split('\n');
  let index = 0;
  for (let r = 0; r < Math.min(row, lines.length); r++) index += lines[r].length + 1;
  return Math.min(text.length, index + Math.min(col, lines[Math.min(row, lines.length - 1)]?.length ?? 0));
}
export function toRowCol(text, index) {
  const before = text.slice(0, Math.max(0, Math.min(index, text.length))).split('\n');
  return { row: before.length - 1, col: before.at(-1).length };
}
export function moveIndex(index, delta) {
  let at = 0, shift = 0;
  for (const step of delta) {
    if (at > index) break;
    if (step.retain) at += step.retain;
    else if (step.insert) { if (at <= index) shift += step.insert.length; }
    else if (step.delete) {
      if (at < index) shift -= Math.min(step.delete, index - at);
      at += step.delete;
    }
  }
  return Math.max(0, index + shift);
}

export function markerLine(text, page) {
  const lines = text.split('\n');
  const i = lines.findIndex(l => Number(l.match(MARKER)?.[1]) === page);
  return i < 0 ? null : i;
}

export function indentNotes(text, first, last, outdent = false) {
  const lines = text.split('\n');
  let delta = 0;
  for (let row = Math.max(0, first); row <= Math.min(lines.length - 1, last); row++) {
    if (outdent) {
      const spaces = lines[row].match(/^ {1,2}/)?.[0].length || 0;
      if (!spaces) continue;
      lines[row] = lines[row].slice(spaces);
      if (row === first) delta = -spaces;
    } else {
      lines[row] = `  ${lines[row]}`;
      if (row === first) delta = 2;
    }
  }
  return { text: lines.join('\n'), delta };
}

export function notesController({ call, jump, currentPage, store, status, editPrefab = null, choosePrefab = null }) {
  let text = '', key = '', editor = null, bar = null, saveTimer = 0, previewTimer = 0, viewMode = 'edit', core = true;
  const isPreviewVisible = () => viewMode === 'preview' || viewMode === 'split';
  const isEditorVisible = () => viewMode === 'edit' || viewMode === 'split';
  let shared = null;
  const panel = $('notesPanel');
  const mdEl = () => $('notesEditor').querySelector('.TinyMDE');
  const finder = textFind({
    bar: $('notesFindBar'), input: $('notesFindInput'), count: $('notesFindCount'),
    prev: $('notesFindPrev'), next: $('notesFindNext'), close: $('notesFindClose'),
    root: () => viewMode === 'preview' ? $('notesRender') : mdEl(), toggleButton: null, markName: 'notes-find',
  });
  panel.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'f') return;
    event.preventDefault();
    event.stopPropagation();
    finder.open();
  }, true);
  const zhNotes = zhButton(mdEl);
  const traceBtn = $('notesTraceBtn');
  const helpBtn = $('notesHelpBtn');
  const headStrip = $('notesHeadStrip');
  let helpSheet = null;
  const composeBtn = characterButton(zhNotes);
  if (traceBtn) traceBtn.before(zhNotes, composeBtn);
  else $('notesMarker').before(zhNotes);

  const syncHeadStrip = makeDragScrollStrip(headStrip);
  const zhMode = () => `notes-${key || 'none'}`;
  const syncNotesZh = () => {
    const mode = mdEl()?.__zhIme?.mode || noteMode(fieldMode(zhMode())) || 'off';
    composeBtn.hidden = mode === 'off';
    if (traceBtn) traceBtn.hidden = mode === 'off';
    syncHeadStrip();
  };
  if (traceBtn) {
    traceBtn.onclick = async () => {
      const selText = globalThis.getSelection?.()?.toString?.() || '';
      const hasExplicitSelection = Boolean(selText);
      const selectedHan = ([...selText].filter((c) => /\p{Script=Han}/u.test(c))).slice(0, 12).join('');
      if (hasExplicitSelection && !selectedHan) {
        status?.('Select at least one Chinese character to insert their stroke order.', true);
        return;
      }
      const han = selectedHan || (text.match(/\p{Script=Han}+/gu)?.at(-1)?.slice(0, 6)) || '';
      if (!han) {
        status?.('Type or select a Chinese character first to insert their stroke order.', true);
        return;
      }
      const { markdownTraceBlockFor } = await import('./chinese/zh-menu.js');
      const block = await markdownTraceBlockFor(han);
      if (block && editor) {
        const sel = globalThis.getSelection?.();
        if (sel?.rangeCount && !sel.isCollapsed && $('notesEditor')?.contains(sel.anchorNode)) sel.collapseToEnd();
        editor.paste(block);
        requestAnimationFrame(markLines);
      }
    };
  }
  if (helpBtn && panel) {
    helpBtn.onclick = async () => {
      if (!helpSheet) {
        const { cheatSheet } = await import('./cheat-sheet.js');
        helpSheet = cheatSheet(panel, {
      button: helpBtn,
          key: 'notes-markdown',
          title: 'Notes & Chinese Cheat Sheet',
          sections: [
            { title: 'Markdown notes', icon: 'note', rows: [
              { keys: '+ Page', does: 'Insert a <!-- page N --> marker tying the section below to the current page' },
              { keys: '#  **bold**  *italic*', does: 'Headings, bold and italic text' },
              { keys: '$x^2$  $$...$$', does: 'Inline and block LaTeX math' },
            ] },
            { title: 'Chinese input & stroke order', icon: 'draw', rows: [
              { keys: '中 / Ctrl Shift Space', does: 'Toggle Chinese mode (Hanzi / Pinyin tones / Latin) and show the 笔 trace button' },
              { keys: '笔', does: 'Highlight Chinese characters and click 笔 to insert their stroke order (with English meaning & variants)' },
              { keys: 'Right-click character', does: 'See English equivalent, Simplified/Traditional variants, and open the stroke order editor' },
            ] },
          ],
        });
      }
      helpSheet.toggle();
    };
  }
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 600);
  };
  async function flush() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (core) await call('setMarkdown', { text }).catch(error => status(error.message, true));
    if (key) await store.set('settings', key, text).catch((e) => console.warn('Save notes:', e));
  }
  function markLines() {
    decorateTinyMdeLines($('notesEditor').querySelector('.TinyMDE'));
  }
  async function mount() {
    const TinyMDE = await loadEditor();
    if (editor || panel.hidden) return;
    editor = new TinyMDE.Editor({ ...MARKDOWN_GRAMMAR, element: $('notesEditor'), content: text, placeholder: core ? 'Notes for this document. Markdown: # heading, **bold**, - list… “+ Page” ties a section to the page you are on.' : 'Notes for this page. Markdown: # heading, **bold**, - list…', });
    bar = new TinyMDE.CommandBar({ element: $('notesCommands'), editor, commands: choosePrefab ? [...MARKDOWN_COMMANDS, '|', prefabCommand((ed) => insertPrefabInto(ed, choosePrefab, () => requestAnimationFrame(markLines)))] : MARKDOWN_COMMANDS });
    makeDragScrollStrip($('notesCommands')?.querySelector('.TMCommandBar'));
    editor.addEventListener('change', event => {
      if (shared?.applying) return;
      if (shared && !shared.canEdit) { if (event.content !== text) queueMicrotask(() => editor?.setContent(text)); return; }
      text = event.content;
      if (shared) shared.local(text);
      if (!shared || shared.persist) save();
      if (viewMode === 'split' && !panel.hidden) scheduleRender();
      requestAnimationFrame(markLines);
    });
    $('notesEditor').querySelector('.TinyMDE')?.setAttribute('contenteditable', String(!shared || shared.canEdit));
    attachPictureInput($('notesEditor'), (md) => { if (!shared || shared.canEdit) editor?.paste(md); });
    if (mdEl()) attachIme(mdEl(), { kind: 'contenteditable', insert: (t) => editor?.paste(t), getMode: () => noteMode(fieldMode(zhMode())), setMode: (m) => { setFieldMode(zhMode(), m); setNoteMode(m); syncNotesZh(); } }).addButton(zhNotes);
    syncNotesZh();
    markLines();
    follow(currentPage());
    shared?.mounted?.();
  }
  function unmount() {
    mdEl()?.__zhIme?.detach();
    bar?.destroy?.();
    editor?.destroy?.();
    bar = editor = null;
    $('notesCommands').replaceChildren();
    $('notesEditor').replaceChildren();
  }
  async function render() {
    clearTimeout(previewTimer);
    previewTimer = 0;
    await renderMarkdown($('notesRender'), text, value => call('markdownHtml', { text: value }));
    follow(currentPage());
  }
  function scheduleRender() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => { if (isPreviewVisible() && !panel.hidden) render(); }, 180);
  }
  function follow(index) {
    if (!core || panel.hidden || !$('notesFollow').checked) return;
    if (isPreviewVisible()) {
      $('notesRender').querySelector(`.md-page[data-page="${index + 1}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    if (isEditorVisible()) {
      const line = markerLine(text, index + 1);
      const target = line == null ? null : $('notesEditor').querySelector('.TinyMDE')?.children[line];
      target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }
  $('notesEditor').addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.keyCode === 229) return;
    if (!mdEl()?.contains(event.target)) return;
    if (mdEl()?.__zhIme?.hasCandidates) return;
    event.preventDefault();
    if (!editor || (shared && !shared.canEdit)) return;
    const anchor = editor.getSelection(true), focus = editor.getSelection(false);
    if (!anchor || !focus) return;
    if (!event.shiftKey && anchor.row === focus.row && anchor.col === focus.col) {
      editor.pushHistory?.();
      editor.paste('  ', anchor, focus);
      return;
    }
    const first = Math.min(anchor.row, focus.row), last = Math.max(anchor.row, focus.row);
    const before = editor.getContent();
    const { text, delta } = indentNotes(before, first, last, event.shiftKey);
    if (text === before) return;
    editor.setContent(text);
    const moved = ({ row, col }) => ({ row, col: Math.max(0, col + (row === first ? delta : 0)) });
    editor.setSelection(moved(focus), moved(anchor));
  }, true);
  $('notesEditor').addEventListener('click', event => {
    const chip = event.target.closest('[data-page]');
    if (chip) jump(Number(chip.dataset.page) - 1);
  });
  $('notesRender').addEventListener('click', event => {
    const chip = event.target.closest('.md-page');
    if (chip) jump(Number(chip.dataset.page) - 1);
  });
  attachMarkdownPrefabContextMenu({
    editorContainer: $('notesEditor'),
    previewContainer: $('notesRender'),
    getText: () => text,
    setText: (next) => {
      text = next;
      if (editor) {
        editor.setContent(text);
        requestAnimationFrame(markLines);
      }
      if (isPreviewVisible() && !panel.hidden) render();
      if (shared) shared.local(text);
      if (!shared || shared.persist) save();
    },
    editPrefab,
    getEditor: () => (shared && !shared.canEdit ? null : editor),
    choosePrefab,
    afterInsert: () => requestAnimationFrame(markLines),
  });
  $('notesMarker').onclick = () => {
    if (!editor) return;
    const n = currentPage() + 1, at = editor.getSelection() || { row: 0, col: 0 };
    const line = text.split('\n')[at.row] || '';
    editor.paste(`${line.trim() ? '\n' : ''}<!-- page ${n} -->\n`, at, at);
    status(`Notes after this line belong to page ${n}.`);
  };
  function applyViewMode(nextMode, { persist = true } = {}) {
    viewMode = ['edit', 'split', 'preview'].includes(nextMode) ? nextMode : 'edit';
    if (persist) try { localStorage.setItem('notecomplete-notes-view-mode', viewMode); } catch { }
    finder.refresh();
    panel.classList.toggle('notes-split', viewMode === 'split');
    $('notesPreview').setAttribute('aria-pressed', String(viewMode === 'preview'));
    if ($('notesSplit')) $('notesSplit').setAttribute('aria-pressed', String(viewMode === 'split'));
    $('notesEditor').hidden = $('notesCommands').hidden = !isEditorVisible();
    $('notesMarker').hidden = !isEditorVisible() || !core;
    $('notesRender').hidden = !isPreviewVisible();
    if (isPreviewVisible() && !panel.hidden) render();
    if (isEditorVisible() && !panel.hidden) mount().catch(error => status(error.message, true));
  }
  try {
    const savedMode = localStorage.getItem('notecomplete-notes-view-mode');
    if (savedMode && ['edit', 'split', 'preview'].includes(savedMode)) applyViewMode(savedMode, { persist: false });
  } catch { }
  $('notesPreview').onclick = () => applyViewMode(viewMode === 'preview' ? 'edit' : 'preview');
  if ($('notesSplit')) $('notesSplit').onclick = () => applyViewMode(viewMode === 'split' ? 'edit' : 'split');
  return {
    async load(fingerprint, { core: inCore = true } = {}) {
      if (saveTimer) await flush();
      const placeholderChanged = core !== inCore;
      core = inCore;
      key = fingerprint ? `notes:${fingerprint}` : '';
      mdEl()?.__zhIme?.refresh();
      $('notesMarker').hidden = !isEditorVisible() || !core;
      panel.querySelector('.notes-follow').hidden = !core;
      const inFile = core ? await call('getMarkdown').catch(() => '') : '';
      const kept = key ? await store.get('settings', key).catch(() => '') : '';
      text = inFile || kept || '';
      const pending = key ? await store.get('settings', `notes-pending:${fingerprint}`).catch(() => '') : '';
      if (pending) {
        text = `${text.trimEnd()}${pending}`;
        await store.set('settings', `notes-pending:${fingerprint}`, '').catch(() => {});
        if (core) await call('setMarkdown', { text }).catch((e) => console.warn('Set markdown:', e));
        await store.set('settings', key, text).catch((e) => console.warn('Save notes:', e));
        status?.('Transcripts from Recent added to the Markdown notes.');
      }
      if (core && text && !inFile) await call('setMarkdown', { text }).catch((e) => console.warn('Set markdown:', e));
      if (text && inFile && key && kept !== inFile) store.set('settings', key, text).catch((e) => console.warn('Save notes:', e));
      if (editor && placeholderChanged) { unmount(); if (!panel.hidden && isEditorVisible()) await mount().catch(error => status(error.message, true)); }
      else if (editor) { editor.setContent(text); requestAnimationFrame(markLines); }
      if (isPreviewVisible() && !panel.hidden) render();
    },
    async open() {
      panel.hidden = false;
      if (isPreviewVisible()) render();
      if (isEditorVisible()) await mount().catch(error => status(error.message, true));
    },
    async close() {
      finder.close();
      panel.hidden = true;
      if (saveTimer) await flush();
      unmount();
    },
    pageChanged: follow,
    share(session) {
      shared = session;
      shared.applying = false;
      text = session.text();
      if (editor) { shared.applying = true; editor.setContent(text); shared.applying = false; requestAnimationFrame(markLines); }
      $('notesEditor').querySelector('.TinyMDE')?.setAttribute('contenteditable', String(session.canEdit));
      if (isPreviewVisible() && !panel.hidden) render();
      if (session.persist) save();
    },
    unshare() {
      shared = null;
      $('notesEditor').querySelector('.TinyMDE')?.setAttribute('contenteditable', 'true');
      $('notesCursors')?.replaceChildren();
    },
    remote(next, delta) {
      if (!shared) return;
      const focused = editor && $('notesEditor').contains(document.activeElement);
      const caret = focused ? editor.getSelection() : null, anchor = focused ? editor.getSelection(true) : null;
      const before = text;
      text = next;
      if (editor) {
        shared.applying = true;
        editor.setContent(text);
        shared.applying = false;
        if (caret) {
          const move = (pos) => toRowCol(text, moveIndex(toIndex(before, pos), delta));
          editor.setSelection(move(caret), anchor ? move(anchor) : null);
        }
        requestAnimationFrame(markLines);
      }
      if (isPreviewVisible() && !panel.hidden) render();
      if (shared.persist) save();
    },
    caret() {
      if (!editor || !$('notesEditor').contains(document.activeElement)) return null;
      const focus = editor.getSelection(), anchor = editor.getSelection(true);
      return focus ? { index: toIndex(text, focus), anchor: anchor ? toIndex(text, anchor) : null } : null;
    },
    caretBox(index) {
      const lines = $('notesEditor').querySelector('.TinyMDE')?.children;
      const { row, col } = toRowCol(text, index);
      const line = lines?.[row];
      if (!line) return null;
      const box = $('notesEditor').getBoundingClientRect();
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let left = col, node;
      const range = document.createRange();
      while ((node = walker.nextNode())) {
        if (left <= node.length) { range.setStart(node, left); range.collapse(true); break; }
        left -= node.length;
      }
      if (!node) { range.selectNodeContents(line); range.collapse(false); }
      const r = range.getClientRects()[0] || line.getBoundingClientRect();
      return { x: r.left - box.left + $('notesEditor').scrollLeft, y: r.top - box.top + $('notesEditor').scrollTop, height: r.height || 18 };
    },
    scrollToIndex(index) {
      const lines = $('notesEditor').querySelector('.TinyMDE')?.children;
      lines?.[toRowCol(text, index).row]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
    get sharing() { return !!shared; },
    flush: () => (saveTimer ? flush() : Promise.resolve()),
    async append(markdown) {
      text = text.trim() ? `${text.replace(/\s+$/, '')}\n\n${markdown}\n` : `${markdown}\n`;
      if (editor) editor.setContent(text);
      if (isPreviewVisible() && !panel.hidden) render();
      await flush();
    },
    get visible() { return !panel.hidden; },
    get text() { return text; },
  };
}
