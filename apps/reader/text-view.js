import { syncAtTables } from './at-tables.js';
import { renderMarkdown } from './rich-text.js';
import { parse } from './parse-spinner.js';
import { Engine } from './engine.js';
import { highlight, langFromName, codeEditor } from './code-highlight.js';
import { characterButton, attachIme, zhButton } from './chinese/ime.js';
import { fieldMode, setFieldMode } from './chinese/settings.js';
import { rubyOn, setRuby, rubyElement } from './chinese/ruby.js';
import { replaceDiagramUri, decorateTinyMdeLines, attachMarkdownPrefabContextMenu, prefabCommand, insertPrefabInto } from './markdown-prefab.js';
import { buildSourceMap } from './md-source-map.js';
import { resizablePanels } from './panel-resize.js';

export { isTextName, isMarkdownName, isDiagramName } from './text-types.js';

export function diagramMessage(result) {
  if (result?.unavailable) return 'PlantUML diagrams are drawn by the NoteComplete desktop app, with PlantUML installed on the computer. Here you see the source.';
  if (result?.missing) return 'PlantUML is not installed on this computer, so this is the source. Install PlantUML (it needs Java): for example sudo pacman -S plantuml, sudo apt install plantuml or brew install plantuml. Then press UML twice to draw it.';
  if (result?.failed) return `PlantUML could not draw this diagram: ${result.failed}`;
  if (result?.error) return `PlantUML found a problem: ${result.error}`;
  return '';
}

const CODE_LIMIT = 2_000_000;

const ZOOMS = [0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5];
const ZOOM_KEY = 'notecomplete-text-zoom';
const TURBO_KEY = 'notecomplete-markdown-turbo';
const RATE_KEY = 'notecomplete-markdown-preview-rate';
export const MARKDOWN_PREVIEW_RATES = [
  { value: 'fast', title: 'Fast', sub: 'Refresh after a short pause', small: 120, large: 300 },
  { value: 'balanced', title: 'Balanced', sub: 'Refresh once typing settles', small: 350, large: 800 },
  { value: 'relaxed', title: 'Relaxed', sub: 'Refresh less often', small: 750, large: 1500 },
];

export function zoomControl({ key = ZOOM_KEY, out, into, value, apply, stops = ZOOMS }) {
  let zoom = 1;
  try { const z = Number(localStorage.getItem(key)); if (stops.includes(z)) zoom = z; } catch {   }
  const show = () => {
    value.textContent = `${Math.round(zoom * 100)}%`;
    out.disabled = zoom <= stops[0];
    into.disabled = zoom >= stops.at(-1);
    apply(zoom);
  };
  const step = (dir) => {
    const i = stops.indexOf(zoom);
    zoom = dir === 0 ? 1 : stops[Math.max(0, Math.min(stops.length - 1, i + dir))];
    try { localStorage.setItem(key, String(zoom)); } catch {   }
    show();
  };
  out.onclick = () => step(-1);
  into.onclick = () => step(1);
  value.onclick = () => step(0);
  show();
  return { step, get zoom() { return zoom; }, show };
}

export function headingSlug(text) {
  return String(text).trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}
const loose = (slug) => slug.normalize('NFD').replace(/\p{M}/gu, '').replace(/[-_]+/g, '-').replace(/^-|-$/g, '');
export function headingFor(headings, fragment) {
  let wanted = String(fragment || '');
  try { wanted = decodeURIComponent(wanted); } catch {   }
  wanted = wanted.toLowerCase();
  const seen = new Map(), slugs = headings.map((text) => {
    const base = headingSlug(text), n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  });
  const exact = slugs.indexOf(wanted);
  return exact >= 0 ? exact : slugs.findIndex((slug) => loose(slug) === loose(wanted));
}

export function textViewer({ root, body, editorHost, title, format, edit, ruby = null, split = null, zoom, editorZoom = null, toHtml, loadEditor, onChange = () => {}, onRendered = () => {}, openLink = () => {}, openFragment = () => false, imageUrl = null, diagram = null, editPrefab = null, choosePrefab = null, openInOffice = null, tablePage = null, tableNotify = () => {} }) {
  let text = '', name = '', key = '', markdown = false, renders = 0, editing = false, splitPreview = false, mde = null, code = null, ime = null, mount = 0, splitTimer = 0, diagramUrl = '', diagramDoc = null, lastDiagramSvg = '', diagramBar = null, helpSheet = null;
  const turboButton = root?.querySelector?.('#textTurbo');
  const vppPanel = root?.querySelector?.('#vppExplorerPanel');
  const vppToggle = root?.querySelector?.('#textModelExplorerToggle');
  const vppTab = root?.querySelector?.('#vppExplorerTab');
  const VPP_OPEN_KEY = 'notecomplete-vpp-explorer-open';
  let vppOpen = true;
  try { if (localStorage.getItem(VPP_OPEN_KEY) === '0') vppOpen = false; } catch {   }
  if (vppPanel && root?.querySelector?.('.side-body')) {
    resizablePanels(root.querySelector('.side-body'), [{ panel: vppPanel, variable: '--vpp-explorer-width', side: 'left', key: 'vpp-explorer', min: 180, max: 560 }]);
  }
  function syncVppPanel() {
    const active = Boolean(explorer && vppPanel);
    if (vppToggle) {
      vppToggle.hidden = !active;
      vppToggle.setAttribute('aria-expanded', String(active && vppOpen));
      vppToggle.setAttribute('aria-pressed', String(active && vppOpen));
    }
    if (vppPanel) vppPanel.hidden = !(active && vppOpen);
    if (vppTab) vppTab.hidden = !(active && !vppOpen);
  }
  function setVppOpen(open) {
    vppOpen = Boolean(open);
    try { localStorage.setItem(VPP_OPEN_KEY, vppOpen ? '1' : '0'); } catch {   }
    syncVppPanel();
  }
  if (vppToggle) vppToggle.onclick = () => setVppOpen(!vppOpen);
  if (vppTab) vppTab.onclick = () => setVppOpen(true);
  let turboWorker = null, turbo = false, previewRate = MARKDOWN_PREVIEW_RATES[1];
  try {
    turbo = localStorage.getItem(TURBO_KEY) === '1';
    const saved = localStorage.getItem(RATE_KEY);
    previewRate = MARKDOWN_PREVIEW_RATES.find(rate => rate.value === saved) || previewRate;
  } catch {   }
  function releaseTurbo() {
    const worker = turboWorker;
    turboWorker = null;
    worker?.worker.terminate();
    worker?.rejectAll('Turbo preview stopped.');
  }
  function syncTurbo() {
    if (!turboButton) return;
    turboButton.hidden = !markdown || isDiagram() || typeof Worker !== 'function';
    turboButton.setAttribute('aria-pressed', String(turbo));
  }
  function setTurbo(on) {
    turbo = Boolean(on);
    if (!turbo) releaseTurbo();
    try { localStorage.setItem(TURBO_KEY, turbo ? '1' : '0'); } catch {   }
    syncTurbo();
    if (name && !body.hidden) void render();
  }
  if (turboButton) turboButton.onclick = () => setTurbo(!turbo);
  async function previewHtml(value, current) {
    if (!turbo || typeof Worker !== 'function') return toHtml(value);
    try {
      turboWorker ||= new Engine({
        create: () => new Worker(new URL('./markdown-worker.js', import.meta.url), { type: 'module' }),
        onFatal: releaseTurbo,
      });
      return await turboWorker.call({ text: value });
    } catch {
      if (!current()) return '';
      releaseTurbo();
      turbo = false;
      syncTurbo();
      tableNotify('Turbo preview is unavailable. Using the standard Markdown renderer.', true);
      return toHtml(value);
    }
  }
  let sourceMap = null, previewText = null, selectionFrame = 0, lastTyped = 0, caretTimer = 0, caretMark = null, caretWanted = false, tabAbort = null, lastEditorCaret = null;
  function setPreviewText(next) {
    if (mde?.editor) {
      mde.editor.setContent(next);
      requestAnimationFrame(() => decorateTinyMdeLines(editorHost?.querySelector('.TinyMDE')));
    }
    const area = editorHost?.querySelector('textarea.doc-editor-plain');
    if (area) area.value = next;
    changed(next);
    if (!editing || splitPreview) void render();
  }
  let explorer = null;
  attachMarkdownPrefabContextMenu({
    editorContainer: editorHost,
    previewContainer: body,
    getText: () => text,
    setText: setPreviewText,
    editPrefab,
    getEditor: () => mde?.editor || null,
    choosePrefab,
    afterInsert: () => requestAnimationFrame(() => decorateTinyMdeLines(editorHost?.querySelector('.TinyMDE'))),
    extraEntries: () => (openInOffice ? [{ label: 'Open in Euro-Office', icon: 'office', run: () => openInOffice() }] : []),
  });
  const rubyBtn = ruby || root?.querySelector?.('#textRubyToggle') || null;
  const splitBtn = split || root?.querySelector?.('#textSplitToggle') || null;
  const zhSlotEl = root?.querySelector?.('#textZhSlot') || null;
  const zhOptionsEl = root?.querySelector?.('#textZhOptions') || null;
  const traceBtn = root?.querySelector?.('#textTraceBtn') || null;
  const helpBtn = root?.querySelector?.('#textHelpBtn') || null;
  const zhKey = () => `zh-md-${key || 'draft'}`;
  const currentZhMode = () => ime?.mode || fieldMode(zhKey()) || 'off';
  const syncRubyBtn = () => { if (rubyBtn) rubyBtn.setAttribute('aria-pressed', String(rubyOn())); };
  if (rubyBtn) rubyBtn.onclick = () => { setRuby(!rubyOn()); syncRubyBtn(); };
  globalThis.addEventListener?.('zh-ruby-refresh', syncRubyBtn);
  const zhToggle = edit?.parentElement ? zhButton(() => mde?.editor ? editorHost?.querySelector('.TinyMDE') : editorHost?.querySelector('textarea.doc-editor-plain')) : null;
  if (zhToggle) {
    if (zhOptionsEl) zhOptionsEl.prepend(characterButton(zhToggle));
    if (zhSlotEl) zhSlotEl.prepend(zhToggle);
    else if (zhOptionsEl && zhOptionsEl.parentElement === edit.parentElement) zhOptionsEl.before(zhToggle);
    else edit.before(zhToggle);
  }
  const syncZhBar = () => {
    const mode = currentZhMode();
    const isZh = mode !== 'off';
    if (zhToggle) {
      zhToggle.hidden = false;
      zhToggle.textContent = '中';
      zhToggle.setAttribute('aria-pressed', String(isZh));
      zhToggle.dataset.zhMode = mode;
    }
    if (zhOptionsEl) zhOptionsEl.hidden = !isZh && !/\p{Script=Han}/u.test(text || '');
    if (traceBtn) traceBtn.hidden = !isZh;
  };
  if (zhToggle) {
    zhToggle.addEventListener('click', () => {
      if (!ime) {
        const next = currentZhMode() === 'hanzi' ? 'off' : 'hanzi';
        setFieldMode(zhKey(), next);
      }
      syncZhBar();
    });
  }
  async function insertMarkdownSnippet(snippet) {
    if (!snippet) return;
    if (!editing) await startEditing();
    const area = editorHost?.querySelector('textarea.doc-editor-plain');
    if (mde?.editor) {
      const sel = globalThis.getSelection?.();
      if (sel?.rangeCount && !sel.isCollapsed && editorHost?.contains(sel.anchorNode)) {
        sel.collapseToEnd();
      }
      mde.editor.paste(snippet);
      requestAnimationFrame(() => decorateTinyMdeLines(editorHost?.querySelector('.TinyMDE')));
    } else if (area) {
      const pos = Math.max(area.selectionStart ?? area.value.length, area.selectionEnd ?? area.value.length);
      area.setRangeText(snippet, pos, pos, 'end');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      changed(`${text}${snippet}`);
    }
  }
  async function insertTraceForSelected() {
    let selected = '';
    let hasExplicitSelection = false;
    const area = editorHost?.querySelector('textarea.doc-editor-plain');
    if (area && area.selectionStart !== area.selectionEnd) {
      selected = area.value.slice(area.selectionStart, area.selectionEnd);
      hasExplicitSelection = true;
    } else {
      selected = globalThis.getSelection?.()?.toString?.() || '';
      hasExplicitSelection = Boolean(selected);
    }
    let han = ([...selected].filter((c) => /\p{Script=Han}/u.test(c))).slice(0, 12).join('');
    if (hasExplicitSelection && !han) {
      return;
    }
    if (!han) {
      const allHan = text.match(/\p{Script=Han}+/gu);
      han = allHan?.at(-1)?.slice(0, 6) || '';
    }
    if (!han) return;
    if (editPrefab) {
      const chosen = await editPrefab({ type: 'hanzi', text: han, show: 'steps', grid: 'mi', outline: true });
      if (chosen) await insertTraceSpec(chosen);
      return;
    }
    const { markdownTraceBlockFor } = await import('./chinese/zh-menu.js');
    const block = await markdownTraceBlockFor(han);
    if (block) await insertMarkdownSnippet(block);
  }
  async function insertTraceSpec(spec) {
    const han = ([...String(spec?.text ?? '')].filter((c) => /\p{Script=Han}/u.test(c))).slice(0, 12).join('');
    if (!han) return;
    const { markdownPrefabBlockForSpec } = await import('./chinese/zh-menu.js');
    const block = await markdownPrefabBlockForSpec({ ...spec, type: 'hanzi', text: han, show: spec?.show || 'steps' });
    if (block) await insertMarkdownSnippet(`\n\n${block}\n`);
  }
  if (traceBtn) {
    traceBtn.onclick = () => { insertTraceForSelected().catch((e) => console.warn(e)); };
  }
  if (helpBtn && root) {
    helpBtn.onclick = async () => {
      if (!helpSheet) {
        const { cheatSheet } = await import('./cheat-sheet.js');
        helpSheet = cheatSheet(root, {
      button: helpBtn,
          key: 'markdown-editor',
          title: 'Markdown & Chinese Cheat Sheet',
          sections: [
            { title: 'Markdown formatting', icon: 'note', rows: [
              { keys: '#  ##  ###', does: 'Headings (level 1, 2, 3)' },
              { keys: '**bold**  *italic*', does: 'Bold and italic text' },
              { keys: '$x^2$  $$\\int f(x)dx$$', does: 'Inline and display LaTeX math formulas' },
              { keys: '- item  1. item', does: 'Bullet and numbered lists' },
              { keys: '`code`  ```lang', does: 'Inline code and fenced code blocks' },
            ] },
            { title: 'Prefabs & Euro-Office', icon: 'graph', rows: [
              { keys: 'Insert prefab button / right-click', does: 'Put a UML diagram, chart, algorithm, stroke order… in the text; double-click it to edit it again' },
              { keys: 'Open in Euro-Office (bar)', does: 'Open this Markdown in Euro-Office as a Word document, prefabs as pictures' },
            ] },
            { title: 'Chinese input, pinyin & stroke order', icon: 'draw', rows: [
              { keys: '中 / Ctrl Shift Space', does: 'Toggle Chinese mode (Hanzi / Pinyin tones / Latin) and show Pinyin & Trace tools' },
              { keys: '拼', does: 'Show or hide Pinyin ruby annotations above Chinese characters' },
              { keys: '笔', does: 'Highlight Chinese characters and click 笔 to insert their stroke order (with English meaning & variants)' },
              { keys: 'Right-click character', does: 'See English equivalent, Simplified/Traditional variants, and open the stroke order editor' },
            ] },
            { title: 'Document shortcuts', icon: 'keyboard', rows: [
              { keys: 'Ctrl S', does: 'Save changes' },
              { keys: 'Ctrl F', does: 'Find in document' },
            ] },
          ],
        });
      }
      helpSheet.toggle();
    };
  }
  const editorZoomEl = root?.querySelector?.('#textEditorZoom') || null;
  const previewZoomEl = root?.querySelector?.('#textZoomGroup') || null;
  const viewOptions = root?.querySelector?.('.text-view-options');
  if (viewOptions && typeof matchMedia === 'function') {
    const summary = viewOptions.querySelector('summary');
    const panel = viewOptions.querySelector('.text-view-options-panel');
    const rStudio = root.querySelector('#textOpenRStudio');
    const secondary = [...root.querySelectorAll('#textLayout, #textEditorZoom, #textZoomGroup, #textHelpBtn, #textOpenOffice')];
    const narrow = matchMedia('(max-width: 1240px)');
    const placeControls = () => {
      if (narrow.matches) panel.append(rStudio, turboButton, ...secondary);
      else {
        edit.before(rStudio);
        root.querySelector('#textLinesToggle').before(turboButton);
        viewOptions.before(...secondary);
        viewOptions.open = false;
      }
      viewOptions.hidden = !narrow.matches;
    };
    narrow.addEventListener('change', placeControls);
    placeControls();
    root.ownerDocument.addEventListener('pointerdown', (event) => {
      if (viewOptions.open && !viewOptions.contains(event.target)) viewOptions.open = false;
    });
    viewOptions.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !viewOptions.open) return;
      event.preventDefault();
      event.stopPropagation();
      viewOptions.open = false;
      summary.focus();
    });
  }
  const splitHandle = root?.querySelector?.('#textSplitResize') || null;
  const SPLIT_RATIO_KEY = 'notecomplete-text-split-ratio';
  const setSplitRatio = (pct, persist = false) => {
    const clamped = Math.max(15, Math.min(85, Math.round(Number(pct) * 10) / 10));
    root?.style?.setProperty?.('--split-editor-basis', `${clamped}%`);
    if (persist) { try { localStorage.setItem(SPLIT_RATIO_KEY, String(clamped)); } catch {   } }
  };
  try { const savedRatio = Number(localStorage.getItem(SPLIT_RATIO_KEY)); if (savedRatio >= 15 && savedRatio <= 85) setSplitRatio(savedRatio); } catch {   }
  if (splitHandle) {
    splitHandle.addEventListener('pointerdown', (down) => {
      if (down.button !== 0 || !root?.classList?.contains('split-preview')) return;
      down.preventDefault();
      const sideBody = splitHandle.parentElement;
      if (!sideBody) return;
      splitHandle.setPointerCapture?.(down.pointerId);
      splitHandle.classList.add('dragging');
      const stacked = getComputedStyle(sideBody).flexDirection === 'column';
      let lastPct = 50;
      const move = (e) => {
        if (e.pointerId !== down.pointerId) return;
        const rect = sideBody.getBoundingClientRect();
        const groupEl = sideBody.querySelector('.group-panel');
        const groupW = !stacked && groupEl && !sideBody.classList.contains('group-off') ? groupEl.getBoundingClientRect().width : 0;
        const avail = stacked ? rect.height : Math.max(1, rect.width - groupW);
        const pos = stacked ? (e.clientY - rect.top) : (e.clientX - rect.left - groupW);
        lastPct = Math.max(15, Math.min(85, (pos / avail) * 100));
        setSplitRatio(lastPct);
      };
      const up = (e) => {
        if (e?.pointerId !== undefined && e.pointerId !== down.pointerId) return;
        splitHandle.removeEventListener('pointermove', move);
        splitHandle.removeEventListener('pointerup', up);
        splitHandle.removeEventListener('pointercancel', up);
        splitHandle.classList.remove('dragging');
        setSplitRatio(lastPct, true);
      };
      splitHandle.addEventListener('pointermove', move);
      splitHandle.addEventListener('pointerup', up);
      splitHandle.addEventListener('pointercancel', up);
    });
    splitHandle.addEventListener('dblclick', () => setSplitRatio(50, true));
  }
  const syncSplitLayout = () => {
    const canSplit = Boolean(editing && markdown && !isDiagram());
    const inSplit = Boolean(canSplit && splitPreview);
    if (splitBtn) {
      splitBtn.hidden = !canSplit;
      splitBtn.setAttribute('aria-pressed', String(inSplit));
    }
    if (linesBtn) linesBtn.hidden = !canSplit;
    root?.classList?.toggle('split-preview', inSplit);
    root?.classList?.toggle('text-markdown-edit', canSplit);
    if (inSplit) body.hidden = false;
    else if (editing) body.hidden = true;
    if (editorZoomEl) editorZoomEl.hidden = !editing;
    if (previewZoomEl) previewZoomEl.hidden = editing && !inSplit;
  };
  if (splitBtn) {
    splitBtn.onclick = () => {
      splitPreview = !splitPreview;
      if (!splitPreview) { clearPreviewMarks(); clearCaret(); caretWanted = false; }
      syncSplitLayout();
      if (editing && splitPreview) render();
    };
  }
  const linesBtn = root?.querySelector?.('#textLinesToggle') || null;
  const caretHost = root?.querySelector?.('.text-body-pane') || body.parentElement;
  const LINES_KEY = 'notecomplete-text-lines';
  let linesOn = false, activeLine = null;
  try { linesOn = localStorage.getItem(LINES_KEY) === '1'; } catch {   }
  const marks = globalThis.CSS?.highlights && typeof globalThis.Highlight !== 'undefined';
  function currentSourceMap() {
    if (previewText !== text) return null;
    return sourceMap ||= buildSourceMap(body, text);
  }
  function clearPreviewMarks() {
    if (marks) { CSS.highlights.delete('md-sync'); CSS.highlights.delete('md-caret'); }
  }
  function paintSelection(from, to) {
    if (!marks || !sourceMap || previewText !== text) return;
    const a = sourceMap.fromSource(from), b = sourceMap.fromSource(to, true);
    if (!a || !b) { CSS.highlights.delete('md-sync'); return; }
    const range = body.ownerDocument.createRange();
    try { range.setStart(a.node, a.offset); range.setEnd(b.node, b.offset); } catch { return; }
    if (range.collapsed || (a.node === b.node && a.offset === b.offset)) CSS.highlights.delete('md-sync');
    else CSS.highlights.set('md-sync', new Highlight(range));
  }
  function clearCaret() {
    if (caretMark) caretMark.hidden = true;
  }
  body.addEventListener('scroll', clearCaret, { passive: true });
  function showCaret(index) {
    const elapsed = Date.now() - lastTyped;
    if (!lastTyped || elapsed > 20_000 || !sourceMap || !splitPreview) { clearCaret(); caretWanted = false; return; }
    if (previewText !== text || index == null) { clearCaret(); return; }
    const point = sourceMap.fromSource(index);
    if (!point) { clearCaret(); return; }
    const doc = body.ownerDocument, range = doc.createRange();
    try {
      if (point.node.nodeType === 3) {
        range.setStart(point.node, point.offset);
        range.setEnd(point.node, Math.min(point.node.length, point.offset + 1));
      } else range.selectNode(point.node);
    } catch { clearCaret(); return; }
    const rect = range.getClientRects()[0];
    if (!rect || !caretHost) { clearCaret(); return; }
    const viewport = body.getBoundingClientRect();
    if (rect.bottom < viewport.top || rect.top > viewport.bottom) { clearCaret(); return; }
    if (!caretMark) {
      caretMark = doc.createElement('div');
      caretMark.className = 'md-caret-mirror';
      caretHost.append(caretMark);
    }
    const host = caretHost.getBoundingClientRect();
    caretMark.style.left = `${Math.round(rect.left - host.left)}px`;
    caretMark.style.top = `${Math.round(rect.top - host.top)}px`;
    caretMark.style.height = `${Math.max(12, Math.round(rect.height || 18))}px`;
    caretMark.hidden = false;
    clearTimeout(caretTimer);
    caretTimer = setTimeout(clearCaret, 20_000 - elapsed);
  }
  function syncFromEditor() {
    if (!editing || !splitPreview || !mde?.editor || previewText !== text) return;
    const sel = globalThis.getSelection?.();
    if (!sel?.anchorNode || !mde.editor.e.contains(sel.anchorNode) || !mde.editor.e.contains(sel.focusNode)) return;
    if (sel.isCollapsed && !caretWanted) { clearPreviewMarks(); return; }
    const focus = mde.editor.getSelection(false);
    if (!focus || !currentSourceMap()) return;
    const b = sourceMap.indexFromRowCol(focus);
    if (sel.isCollapsed) clearPreviewMarks();
    else {
      const a = sourceMap.indexFromRowCol(mde.editor.getSelection(true) || focus);
      paintSelection(Math.min(a, b), Math.max(a, b));
    }
    showCaret(b);
  }
  function syncFromPreview(range) {
    if (!editing || !splitPreview || !mde?.editor || !range || !currentSourceMap()) return;
    const a = sourceMap.toSource(range.startContainer, range.startOffset);
    const b = sourceMap.toSource(range.endContainer, range.endOffset);
    if (a == null || b == null) return;
    mde.editor.setSelection(sourceMap.rowColFromIndex(b), sourceMap.rowColFromIndex(a));
    paintSelection(Math.min(a, b), Math.max(a, b));
  }
  globalThis.document?.addEventListener?.('selectionchange', () => {
    if (!editing || !splitPreview || previewText !== text || selectionFrame) return;
    selectionFrame = requestAnimationFrame(() => {
      selectionFrame = 0;
      if (!editing || !splitPreview || previewText !== text) return;
      const sel = globalThis.getSelection?.();
      if (!sel?.anchorNode) return;
      if (editorHost?.contains(sel.anchorNode)) syncFromEditor();
      else if (body.contains(sel.anchorNode) && sel.rangeCount && !sel.isCollapsed) syncFromPreview(sel.getRangeAt(0));
    });
  });
  function markActiveLine(line = null) {
    if (activeLine === line) return;
    if (activeLine) delete activeLine.dataset.mdActiveLine;
    activeLine = line;
    if (line) line.dataset.mdActiveLine = '';
  }
  body.addEventListener('click', (event) => {
    if (!editing || !splitPreview || !mde?.editor || previewText !== text) return;
    if (event.target.closest?.('a[href], button, input, select, .tf-bar, .md-page, [data-prefab]')) return;
    const sel = globalThis.getSelection?.();
    if (sel && !sel.isCollapsed && body.contains(sel.anchorNode)) return;
    if (!currentSourceMap()) return;
    let at = null;
    if (sel?.rangeCount && body.contains(sel.anchorNode)) at = sourceMap.toSource(sel.anchorNode, sel.anchorOffset);
    if (at == null && globalThis.document?.caretRangeFromPoint) {
      const range = document.caretRangeFromPoint(event.clientX, event.clientY);
      if (range && body.contains(range.startContainer)) at = sourceMap.toSource(range.startContainer, range.startOffset);
    }
    if (at == null) return;
    const editorEl = editorHost.querySelector('.TinyMDE');
    editorEl?.focus?.({ preventScroll: true });
    const pos = sourceMap.rowColFromIndex(at);
    mde.editor.setSelection(pos, pos);
    paintSelection(at, at);
    mde.editor.lineElements?.[pos.row]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  });
  function numberPreviewLines() {
    if (!currentSourceMap()) return;
    const blocks = [];
    for (const child of body.children) {
      const el = child.classList.contains('tf-wrap') ? child.querySelector('table') : child;
      if (!el) continue;
      const tag = String(el.tagName || '').toUpperCase();
      if (tag === 'UL' || tag === 'OL') blocks.push(...Array.from(el.children || []).filter((c) => String(c.tagName).toUpperCase() === 'LI'));
      else if (tag === 'TABLE') blocks.push(...Array.from(el.querySelectorAll?.('tr') || []));
      else blocks.push(el);
    }
    let last = 1;
    for (const el of blocks) {
      const at = sourceMap.sourceForNode(el);
      const line = at == null ? last : sourceMap.lineAt(at);
      el.setAttribute?.('data-md-line', String(line));
      last = line;
    }
  }
  function applyLineNumbers() {
    root?.classList?.toggle('md-line-numbers', linesOn);
    linesBtn?.setAttribute?.('aria-pressed', String(linesOn));
    if (linesOn) {
      markActiveLine(mde?.editor?.lineElements[lastEditorCaret?.row]);
      numberPreviewLines();
    } else markActiveLine();
  }
  if (linesBtn) {
    linesBtn.onclick = () => {
      linesOn = !linesOn;
      try { localStorage.setItem(LINES_KEY, linesOn ? '1' : '0'); } catch {   }
      applyLineNumbers();
    };
  }
  applyLineNumbers();
  const codeLang = () => { const lang = langFromName(key || name); return lang === 'markdown' ? '' : lang; };
  const dropDiagramDoc = () => { diagramDoc?.destroy(); diagramDoc = null; body.classList.remove('text-diagram-editor'); dockBar(null); };
  function dockBar(host) {
    diagramBar?.remove(); diagramBar = null;
    root?.classList.remove('diagram-editing');
    const bar = host?.querySelector('.uml-bar'), slot = root?.querySelector('.html-bar');
    if (!bar || !slot) return;
    diagramBar = body.ownerDocument.createElement('div');
    diagramBar.className = 'uml-editor uml-bar-dock';
    diagramBar.append(bar);
    (title?.parentElement === slot ? title : slot.querySelector('.spacer')?.previousElementSibling)?.after(diagramBar);
    root.classList.add('diagram-editing');
  }
  const formatLabel = { text: format.textContent, title: format.title };
  const isDiagram = () => Boolean(diagram?.is(key || name));
  const releaseDiagram = () => { if (diagramUrl) URL.revokeObjectURL(diagramUrl); diagramUrl = ''; lastDiagramSvg = ''; };
  function labelFormat() {
    const uml = isDiagram();
    format.textContent = uml ? 'UML' : formatLabel.text;
    format.title = uml ? 'UML: the diagram drawn with PlantUML. Off: the source as written' : formatLabel.title;
  }
  async function renderDiagram(token) {
    if (diagram.mount) {
      const host = body.ownerDocument.createElement('div');
      host.className = 'diagram-editor-host';
      body.classList.add('text-diagram-editor');
      body.replaceChildren(host);
      let ctl = null;
      try { ctl = await diagram.mount(host, text, { onText: (next) => changed(next) }); } catch (error) { console.warn('Diagram editor:', error); }
      if (token !== renders) { ctl?.destroy(); return; }
      if (ctl) { diagramDoc = ctl; dockBar(host); return; }
      body.classList.remove('text-diagram-editor');
    }
    let result;
    try { result = await diagram.draw(text); } catch (error) { result = { failed: error?.message || String(error) }; }
    if (token !== renders) return;
    const doc = body.ownerDocument, nodes = [];
    const note = diagramMessage(result);
    if (note) { const p = doc.createElement('p'); p.className = 'diagram-note'; p.textContent = note; nodes.push(p); }
    releaseDiagram();
    if (result?.svg) {
      lastDiagramSvg = result.svg;
      diagramUrl = URL.createObjectURL(new Blob([result.svg], { type: 'image/svg+xml' }));
      const figure = doc.createElement('figure'), img = doc.createElement('img');
      figure.className = 'diagram-view';
      img.alt = `Diagram ${name}`;
      img.onload = () => img.style.setProperty('--diagram-width', `${img.naturalWidth}px`);
      img.src = diagramUrl;
      figure.append(img);
      nodes.push(figure);
    } else {
      const pre = doc.createElement('pre');
      pre.className = 'diagram-source';
      pre.textContent = text;
      nodes.push(pre);
    }
    body.replaceChildren(...nodes);
  }
  const zoomer = zoomControl({
    ...zoom,
    key: 'notecomplete-text-preview-zoom',
    stops: [0.5, 0.6, ...ZOOMS],
    apply: (z) => { root.style.setProperty('--text-preview-zoom', String(z)); root.style.setProperty('--text-zoom', String(z)); },
  });
  const editorZoomer = editorZoom
    ? zoomControl({ ...editorZoom, key: 'notecomplete-text-editor-zoom', apply: (z) => root.style.setProperty('--text-editor-zoom', String(z)) })
    : zoomer;
  for (const [button, dir] of [[zoom.out, -1], [zoom.into, 1], [zoom.value, 0]]) {
    const own = button.onclick;
    button.onclick = (event) => (diagramDoc ? diagramDoc.zoom(dir) : own?.(event));
  }
  body.addEventListener('click', (event) => {
    const a = event.target.closest?.('a[href]');
    if (!a || !body.contains(a) || a.target === '_blank') return;
    event.preventDefault();
    const href = a.getAttribute('href');
    if (!href.startsWith('#')) return openLink(href);
    if (openFragment(href)) return;
    const fragment = href.slice(1);
    let target = [...body.querySelectorAll('[id], a[name]')].find((el) => el.id === fragment || el.getAttribute('name') === fragment);
    if (!target) {
      const headings = [...body.querySelectorAll('h1, h2, h3, h4, h5, h6')];
      target = headings[headingFor(headings.map((h) => h.textContent), fragment)];
    }
    if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  body.addEventListener('wheel', (event) => {
    if ((!event.ctrlKey && !event.metaKey) || diagramDoc) return;
    event.preventDefault();
    zoomer.step(event.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  editorHost?.addEventListener?.('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    editorZoomer.step(event.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  async function render() {
    clearTimeout(splitTimer);
    const token = ++renders;
    dropDiagramDoc();
    format.setAttribute('aria-pressed', String(markdown));
    body.classList.toggle('text-plain', !markdown);
    body.classList.toggle('text-diagram', markdown && isDiagram());
    const lang = !markdown && text.length <= CODE_LIMIT ? codeLang() : '';
    body.classList.toggle('text-code', Boolean(lang));
    if (lang) body.dataset.lang = lang; else delete body.dataset.lang;
    if (!markdown) {
      releaseDiagram();
      sourceMap = null; previewText = null;
      clearPreviewMarks();
      if (lang) body.innerHTML = highlight(text, lang); else body.textContent = text;
      return;
    }
    if (isDiagram()) { sourceMap = null; previewText = null; clearPreviewMarks(); return renderDiagram(token); }
    const renderedText = text;
    const scratch = body.ownerDocument.createElement('div');
    const current = () => token === renders && renderedText === text;
    await parse.whileParsing(renderMarkdown(scratch, renderedText, value => previewHtml(value, current), { document: true, imageUrl, current, decorateRuby: false }));
    if (current() && scratch.querySelector('table')) {
      const filters = await import('./table-filter.js').catch(() => null);
      if (current()) filters?.attachTableFilters(scratch, { pageMenu: tablePage, notify: tableNotify });
    }
    if (!current()) return;
    const explorerCode = scratch.querySelector('code.language-vpp-model-explorer');
    if (explorerCode) {
      const [{ mountVppExplorer }, { updateExplorerDocument }] = await Promise.all([
        import('./vpp-explorer-ui.js'), import('./vpp-document.js'),
      ]);
      if (!current()) return;
      const serialized = explorerCode.textContent.trim();
      let entries;
      try { entries = JSON.parse(serialized); } catch { /* Leave an edited, incomplete block visible. */ }
      if (Array.isArray(entries) && entries.every(e => e && typeof e.id === 'string' && typeof e.type === 'string')) {
        if (explorer?.serialized !== serialized) {
          explorer?.control.destroy();
          const host = vppPanel || document.createElement('section');
          const state = { host, entries, serialized };
          state.control = mountVppExplorer(host, entries, {
            change(next) {
              const updated = updateExplorerDocument(text, state.entries, next);
              state.entries = next;
              state.serialized = JSON.stringify(next);
              setPreviewText(updated);
            },
            openDiagram(id) {
              const entry = state.entries.find(e => e.kind === 'diagram' && e.id === id);
              if (Number.isSafeInteger(entry?.page)) body.querySelector(`.md-page[data-page="${entry.page}"]`)?.scrollIntoView({ block: 'start' });
            },
            onClose: vppPanel ? () => setVppOpen(false) : null,
          });
          explorer = state;
        }
        const pre = explorerCode.closest('pre');
        if (vppPanel) {
          const prev = pre?.previousElementSibling;
          if (prev?.tagName === 'H2' && prev.textContent.trim() === 'Model Explorer') prev.remove();
          pre?.remove();
          syncVppPanel();
        } else {
          pre?.replaceWith(explorer.host);
        }
      }
    } else if (explorer) {
      explorer.control.destroy();
      explorer = null;
      syncVppPanel();
    }
    if (!current()) return;
    const top = body.scrollTop, left = body.scrollLeft;
    clearPreviewMarks();
    const fragment = body.ownerDocument.createDocumentFragment();
    while (scratch.firstChild) fragment.append(scratch.firstChild);
    body.replaceChildren(fragment);
    if (editPrefab && markdown && !isDiagram()) {
      const imgs = [...body.querySelectorAll('img[src^="data:image/svg+xml"]')];
      if (imgs.length) {
        import('./chinese/zh-menu.js').then(async ({ extractPrefabSpecFromDataUri, renderedPrefabDataUri }) => {
          if (!current()) return;
          const copies = new Map();
          for (const img of imgs) {
            const rawSrc = img.getAttribute('src') || '';
            const occurrence = copies.get(rawSrc) || 0;
            copies.set(rawSrc, occurrence + 1);
            const spec = extractPrefabSpecFromDataUri(rawSrc);
            if (!spec || img.parentElement?.classList.contains('md-diagram-wrap')) continue;
            if (spec.type === 'textual-analysis') {
              const { render } = await import('./prefabs/textual-analysis/render.js');
              if (!current()) return;
              const src = renderedPrefabDataUri(spec, render(spec).svg);
              if (img.getAttribute('src') !== src) img.src = src;
            }
            const wrap = body.ownerDocument.createElement('figure');
            wrap.className = 'md-diagram-wrap';
            const bar = body.ownerDocument.createElement('figcaption');
            bar.className = 'md-diagram-bar';
            const btn = body.ownerDocument.createElement('button');
            btn.type = 'button';
            btn.className = 'md-diagram-edit-btn';
            btn.textContent = explorer ? 'Open in editor' : 'Edit diagram';
            btn.title = 'Open this diagram in the visual editor';
            const normalizedSpec = (!spec.type && spec.diagram) ? { type: 'uml', ...spec } : spec;
            if (['uml', 'textual-analysis'].includes(normalizedSpec.type)) {
              wrap.classList.add('md-diagram-scalable');
              const sizeDiagram = () => {
                if (img.naturalWidth) img.style.setProperty('--md-diagram-width', `${img.naturalWidth}px`);
              };
              img.addEventListener('load', sizeDiagram);
              sizeDiagram();
            }
            const openEditor = async (e) => {
              e?.preventDefault?.();
              e?.stopPropagation?.();
              try {
                const updated = await editPrefab(normalizedSpec);
                if (!updated) return;
                let svg = updated.svg;
                if (!svg && (updated.type === 'uml' || updated.diagram)) {
                  const { renderUml } = await import('./uml.js');
                  svg = renderUml(updated).svg;
                } else if (!svg && updated.type === 'textual-analysis') {
                  const { render } = await import('./prefabs/textual-analysis/render.js');
                  svg = render(updated).svg;
                }
                if (!svg) return;
                const replaced = replaceDiagramUri(text, rawSrc, occurrence, renderedPrefabDataUri(updated, svg));
                if (replaced !== text) setPreviewText(syncAtTables(replaced, text));
              } catch (err) { tableNotify('Edit diagram failed. ' + err.message, true); }
            };
            btn.addEventListener('click', openEditor);
            img.addEventListener('dblclick', openEditor);
            bar.append(btn);
            img.replaceWith(wrap);
            wrap.append(bar, img);
          }
        }).catch(() => {});
      }
    }
    sourceMap = null;
    previewText = renderedText;
    if (/\p{Script=Han}/u.test(text)) {
      rubyElement(body).then((changed) => {
        if (!changed || !current() || !sourceMap) return;
        sourceMap = null;
        clearPreviewMarks();
        if (caretWanted) syncFromEditor();
      }).catch(() => {});
    }
    if (linesOn) numberPreviewLines();
    body.scrollTop = top;
    body.scrollLeft = left;
    if (caretWanted) syncFromEditor();
    onRendered(body);
  }
  function changed(next) {
    if (next === text) return;
    const previewWasCurrent = previewText === text;
    text = next;
    onChange(text);
    if (editing && splitPreview && markdown && !isDiagram()) {
      if (previewWasCurrent) { clearPreviewMarks(); clearCaret(); }
      clearTimeout(splitTimer);
      const delay = text.length > 80_000 ? previewRate.large : previewRate.small;
      splitTimer = setTimeout(() => { if (editing && splitPreview) render(); }, delay);
    }
  }
  function unmount() {
    mount++;
    clearTimeout(splitTimer);
    cancelAnimationFrame(selectionFrame);
    selectionFrame = 0;
    tabAbort?.abort(); tabAbort = null;
    clearPreviewMarks();
    clearCaret();
    caretWanted = false;
    sourceMap = null;
    lastEditorCaret = null;
    markActiveLine();
    ime?.detach?.();
    ime = null;
    syncZhBar();
    mde?.cleanup();
    mde?.bar?.destroy?.();
    mde?.editor?.destroy?.();
    mde = null;
    code?.destroy();
    code = null;
    editorHost.replaceChildren();
  }
  async function startEditing() {
    dropDiagramDoc();
    editing = true;
    edit.setAttribute('aria-pressed', 'true');
    editorHost.hidden = false;
    syncSplitLayout();
    unmount();
    const mine = mount;
    const wireIme = (target, insert = null) => {
      if (!target || !zhToggle) return;
      zhToggle.hidden = false;
      ime = attachIme(target, {
        kind: insert ? 'contenteditable' : 'textarea',
        ...(insert ? { insert } : {}),
        getMode: () => fieldMode(zhKey()),
        setMode: (m) => { setFieldMode(zhKey(), m); syncZhBar(); },
      });
      ime.addButton(zhToggle);
      syncZhBar();
    };
    if (markdown && loadEditor && !isDiagram()) {
      const TinyMDE = await loadEditor();
      if (!editing || mine !== mount) return;
      const commands = document.createElement('div'), area = document.createElement('div');
      commands.className = 'notes-commands';
      area.className = 'notes-editor';
      editorHost.append(commands, area);
      const { MARKDOWN_COMMANDS, MARKDOWN_GRAMMAR, indentNotes } = await import('./notes.js');
      if (!editing || mine !== mount) return;
      const editor = new TinyMDE.Editor({ ...MARKDOWN_GRAMMAR, element: area, content: text, placeholder: 'Write Markdown here (# heading, **bold**, ==highlight==, $math$, - list)…' });
      editor.addEventListener('selection', ({ focus }) => {
        if (!focus) return;
        lastEditorCaret = focus;
        if (linesOn) markActiveLine(editor.lineElements[focus.row]);
      });
      const markEditorLines = () => {
        decorateTinyMdeLines(editor.e);
        if (linesOn) markActiveLine(editor.lineElements[lastEditorCaret?.row]);
      };
      const extra = [
        choosePrefab && prefabCommand((ed) => insertPrefabInto(ed, choosePrefab, () => requestAnimationFrame(markEditorLines))),
      ].filter(Boolean);
      const bar = new TinyMDE.CommandBar({ element: commands, editor, commands: extra.length ? [...MARKDOWN_COMMANDS, '|', ...extra] : MARKDOWN_COMMANDS });
      editor.addEventListener('change', (event) => {
        changed(event.content);
        lastTyped = Date.now();
        caretWanted = true;
      });
      let formatTimer = 0, nativeInput = false;
      const pendingDirty = new Set();
      mde = { editor, bar, cleanup: () => clearTimeout(formatTimer) };
      const formatNow = editor.updateFormatting.bind(editor);
      const applyFormatting = () => {
        if (pendingDirty.size) {
          editor.lineElements.forEach((line, i) => { if (pendingDirty.has(line)) editor.lineDirty[i] = true; });
          pendingDirty.clear();
        }
        formatNow();
        markEditorLines();
      };
      editor.updateFormatting = () => {
        clearTimeout(formatTimer);
        if (!nativeInput || editor.lineElements.length !== editor.lines.length) return applyFormatting();
        editor.lineDirty.forEach((dirty, i) => { if (dirty) pendingDirty.add(editor.lineElements[i]); });
        formatTimer = setTimeout(() => {
          const selection = document.getSelection();
          const hasSelection = editor.e.contains(selection?.focusNode) && editor.e.contains(selection?.anchorNode);
          const focus = hasSelection ? editor.getSelection(false) : null;
          const anchor = hasSelection ? editor.getSelection(true) : null;
          applyFormatting();
          if (focus && anchor && document.activeElement === editor.e) {
            const first = editor.computeNodeAndOffset(anchor.row, anchor.col);
            const last = editor.computeNodeAndOffset(focus.row, focus.col);
            selection.setBaseAndExtent(first.node, first.offset, last.node, last.offset);
          }
        }, 160);
      };
      const updateFromDOM = editor.updateLineContentsAndFormatting.bind(editor);
      editor.updateLineContentsAndFormatting = () => {
        nativeInput = editor.lineElements.length === editor.lines.length;
        try { updateFromDOM(); } finally { nativeInput = false; }
      };
      editor.e.addEventListener('compositionstart', () => clearTimeout(formatTimer));
      tabAbort?.abort();
      tabAbort = new AbortController();
      editorHost.addEventListener('keydown', (event) => {
        if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.keyCode === 229) return;
        if (!editorHost.contains(event.target) || ime?.hasCandidates) return;
        event.preventDefault();
        const anchor = editor.getSelection(true), focus = editor.getSelection(false);
        if (!anchor || !focus) return;
        if (!event.shiftKey && anchor.row === focus.row && anchor.col === focus.col) {
          editor.pushHistory?.();
          editor.paste('  ', anchor, focus);
          return;
        }
        const first = Math.min(anchor.row, focus.row), last = Math.max(anchor.row, focus.row);
        const before = editor.getContent();
        const { text: next, delta } = indentNotes(before, first, last, event.shiftKey);
        if (next === before) return;
        editor.setContent(next);
        const moved = ({ row, col }) => ({ row, col: Math.max(0, col + (row === first ? delta : 0)) });
        editor.setSelection(moved(focus), moved(anchor));
      }, { capture: true, signal: tabAbort.signal });
      markEditorLines();
      wireIme(area.querySelector('.TinyMDE'), (t) => editor.paste(t));
      const { attachPictureInput } = await import('./md-pictures.js');
      if (mine !== mount) return;
      attachPictureInput(area, (md) => editor.paste(md));
      area.querySelector('.TinyMDE')?.focus?.();
    } else if (!markdown && codeLang() && text.length <= CODE_LIMIT) {
      code = codeEditor(editorHost, { value: text, lang: codeLang(), onChange: changed, className: 'doc-code', inputClass: 'doc-editor-plain', label: name || 'Code' });
      wireIme(editorHost.querySelector('textarea.doc-editor-plain'));
      code.focus();
    } else {
      const area = document.createElement('textarea');
      area.className = 'doc-editor-plain';
      area.spellcheck = false;
      area.value = text;
      area.oninput = () => changed(area.value);
      editorHost.append(area);
      wireIme(area);
      area.focus();
    }
    if (splitPreview) render();
  }
  function stopEditing() {
    if (!editing) return;
    editing = false;
    unmount();
    editorHost.hidden = true;
    body.hidden = false;
    syncSplitLayout();
    edit.setAttribute('aria-pressed', 'false');
    render();
  }
  const remembered = (k, fallback) => { try { const v = localStorage.getItem(`notecomplete-text-md:${k}`); return v === null ? fallback : v === '1'; } catch { return fallback; } };
  format.onclick = () => {
    markdown = !markdown;
    if (!markdown) releaseTurbo();
    syncTurbo();
    try { if (key) localStorage.setItem(`notecomplete-text-md:${key}`, markdown ? '1' : '0'); } catch {   }
    format.setAttribute('aria-pressed', String(markdown));
    syncSplitLayout();
    if (editing) startEditing(); else render();
  };
  edit.onclick = () => (editing ? stopEditing() : startEditing());
  return {
    open({ text: content, name: shown, markdown: formatted, key: id = shown, edit: openEdit = false, split: openSplit = false }) {
      stopEditing();
      explorer?.control.destroy(); explorer = null; syncVppPanel();
      text = content; name = shown; key = id; markdown = openEdit && formatted ? true : remembered(id, formatted);
      previewText = null;
      sourceMap = null;
      splitPreview = Boolean(openSplit);
      labelFormat();
      syncTurbo();
      syncRubyBtn();
      syncZhBar();
      if (title) title.textContent = shown;
      root.hidden = false;
      body.scrollTop = 0;
      return openEdit ? startEditing() : render();
    },
    insertTraceSpec,
    get turbo() { return turbo; },
    setTurbo,
    get previewRate() { return previewRate.value; },
    setPreviewRate(value) {
      const next = MARKDOWN_PREVIEW_RATES.find(rate => rate.value === value);
      if (!next) return;
      previewRate = next;
      try { localStorage.setItem(RATE_KEY, value); } catch {   }
      if (editing && splitPreview && markdown && !isDiagram() && text !== previewText) void render();
    },
    async insertMarkdown(value) {
      if (!name || isDiagram() || !markdown) return false;
      if (editing && mde?.editor) {
        const editor = mde.editor;
        const position = editor.getSelection(false) || lastEditorCaret;
        if (position && editor.lines[position.row] != null) {
          editor.pushHistory?.();
          editor.paste(value, { ...position }, { ...position });
          return true;
        }
      }
      const next = text + (text && !text.endsWith('\n\n') ? (text.endsWith('\n') ? '\n' : '\n\n') : '') + value;
      if (mde?.editor) {
        mde.editor.setContent(next);
      } else {
        changed(next);
        if (!editing) await render();
      }
      return true;
    },
    async setText(content) {
      if (editing || !name) return;
      text = content;
      const top = body.scrollTop;
      await render();
      body.scrollTop = top;
    },
    get markdown() { return markdown; },
    rename(shown, id = shown) { name = shown; key = id; labelFormat(); syncTurbo(); if (title) title.textContent = shown; },
    rerender() { return editing ? undefined : render(); },
    show() { root.hidden = false; },
    hide() { root.hidden = true; },
    close() { explorer?.control.destroy(); explorer = null; syncVppPanel(); stopEditing(); helpSheet?.destroy?.(); helpSheet = null; renders++; releaseTurbo(); dropDiagramDoc(); releaseDiagram(); root.hidden = true; body.replaceChildren(); previewText = null; sourceMap = null; text = ''; name = ''; },
    get diagram() { return isDiagram(); },
    diagramModel: () => diagramDoc?.model?.() || null,
    diagramPlantuml: () => diagramDoc?.plantuml?.() || text,
    diagramSvg: () => lastDiagramSvg,
    zoom: (dir) => {
      if (diagramDoc) return diagramDoc.zoom(dir);
      const inEditor = editing && (!splitPreview || editorHost?.contains?.(document.activeElement));
      return (inEditor ? editorZoomer : zoomer).step(dir);
    },
    get visible() { return !root.hidden; },
    get hasDocument() { return Boolean(name); },
    get editing() { return editing; },
    get name() { return name; },
    setName(nextName, nextKey = null) {
      if (nextName) name = nextName;
      if (nextKey) key = nextKey;
    },
    get key() { return key; },
    get text() { return text; },
  };
}
