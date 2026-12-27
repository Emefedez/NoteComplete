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
import {
  isTypstName,
  indexTypstSource,
  findPreviewMatchForLine,
  findSourceLineForPreviewClick,
  formatDiagnostics,
  scopeSvgIds,
} from './typst-sync.js';

export { isTextName, isMarkdownName, isDiagramName } from './text-types.js';
export { isTypstName } from './typst-sync.js';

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

export function textViewer({ root, body, editorHost, title, format, edit, ruby = null, split = null, zoom, editorZoom = null, toHtml, loadEditor, onChange = () => {}, onRendered = () => {}, openLink = () => {}, openFragment = () => false, imageUrl = null, diagram = null, typst = null, editPrefab = null, choosePrefab = null, openInOffice = null, tablePage = null, tableNotify = () => {} }) {
  let text = '', name = '', key = '', markdown = false, renders = 0, editing = false, splitPreview = false, mde = null, code = null, ime = null, mount = 0, splitTimer = 0, diagramUrl = '', diagramDoc = null, lastDiagramSvg = '', diagramBar = null, helpSheet = null;
  let typstCompileSeq = 0, typstLastPages = [], typstRenderedPages = [], typstRenderedCards = [], typstRenderedScoped = false, typstPageTexts = [], typstIndex = null, typstIndexSource = null, typstDiagExpanded = true, typstSyncTimer = 0, typstStatusCache = null, typstBandTimer = 0, typstFlashTimer = 0;
  const typstPdfBtn = root?.querySelector?.('#textTypstPdf') || null;
  const typstDrawOverBtn = root?.querySelector?.('#textTypstDrawOver') || null;
  const typstBackBtn = root?.querySelector?.('#textTypstBackToNote') || null;
  let typstOverlayMode = false;
  const isTypst = () => Boolean((typst?.is || isTypstName)(key || name));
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
    turboButton.hidden = !markdown || isDiagram() || isTypst() || typeof Worker !== 'function';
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
    if (code) {
      code.value = next;
    } else {
      const area = editorHost?.querySelector('textarea.doc-editor-plain');
      if (area) area.value = next;
    }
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
    const typ = isTypst();
    const canSplit = Boolean(editing && markdown && !isDiagram());
    const inSplit = Boolean(canSplit && splitPreview);
    if (splitBtn) {
      splitBtn.hidden = !canSplit;
      splitBtn.setAttribute('aria-pressed', String(inSplit));
    }
    if (linesBtn) linesBtn.hidden = !canSplit || typ;
    if (typstPdfBtn) typstPdfBtn.hidden = !typ;
    if (typstDrawOverBtn) typstDrawOverBtn.hidden = !typ || typstOverlayMode;
    if (typstBackBtn) typstBackBtn.hidden = !typ || !typstOverlayMode;
    root?.classList?.toggle('split-preview', inSplit);
    root?.classList?.toggle('text-markdown-edit', canSplit && !typ);
    root?.classList?.toggle('text-typst', typ);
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
    const typ = isTypst();
    format.textContent = uml ? 'UML' : typ ? 'TYP' : formatLabel.text;
    format.title = uml
      ? 'UML: the diagram drawn with PlantUML. Off: the source as written'
      : typ
        ? 'Typst: live typeset SVG preview. Off: source only'
        : formatLabel.title;
  }

  function getTypstIndex() {
    if (typstIndexSource !== text || !typstIndex) {
      typstIndex = indexTypstSource(text);
      typstIndexSource = text;
    }
    return typstIndex;
  }

  function lineFromOffset(str, offset) {
    let line = 1;
    const limit = Math.min(str.length, Math.max(0, offset));
    for (let i = str.indexOf('\n'); i >= 0 && i < limit; i = str.indexOf('\n', i + 1)) line++;
    return line;
  }

  async function jumpToTypstLine(lineNumber, col = 1) {
    if (!editing) await startEditing();
    const area = editorHost?.querySelector('textarea.doc-editor-plain');
    if (!area) return;
    const targetLine = Math.max(1, Number(lineNumber) || 1);
    const val = area.value;
    let start = 0;
    let cur = 1;
    while (cur < targetLine && start < val.length) {
      const nl = val.indexOf('\n', start);
      if (nl < 0) { start = val.length; break; }
      start = nl + 1;
      cur++;
    }
    let end = val.indexOf('\n', start);
    if (end < 0) end = val.length;
    const colOffset = Math.max(0, (Number(col) || 1) - 1);
    const selStart = col > 1 ? Math.min(end, start + colOffset) : start;
    const selEnd = col > 1 ? Math.min(end, selStart + 1) : end;
    area.focus({ preventScroll: true });
    area.setSelectionRange(selStart, selEnd);
    const computed = globalThis.getComputedStyle?.(area);
    const lh = parseFloat(computed?.lineHeight || '') || 22;
    const targetScroll = Math.max(0, (targetLine - 1) * lh - area.clientHeight * 0.42);
    area.scrollTo?.({ top: targetScroll, behavior: 'smooth' });
    area.classList.remove('typst-line-flash');
    void area.offsetWidth;
    area.classList.add('typst-line-flash');
    clearTimeout(typstFlashTimer);
    typstFlashTimer = setTimeout(() => area.classList.remove('typst-line-flash'), 650);
  }

  function showTypstBand(card, ratioY, scroll = true) {
    if (!card) return;
    const band = card.querySelector('.typst-sync-band');
    if (!band) return;
    for (const other of body.querySelectorAll('.typst-sync-band.active')) other.classList.remove('active');
    const clamped = Math.max(0.02, Math.min(0.96, Number.isFinite(ratioY) ? ratioY : 0.5));
    band.style.top = `${(clamped * 100).toFixed(2)}%`;
    band.hidden = false;
    void band.offsetWidth;
    band.classList.add('active');
    clearTimeout(typstBandTimer);
    typstBandTimer = setTimeout(() => { band.classList.remove('active'); band.hidden = true; }, 1400);
    if (scroll) {
      const bodyRect = body.getBoundingClientRect();
      const bandRect = band.getBoundingClientRect();
      const delta = (bandRect.top + bandRect.height / 2) - (bodyRect.top + bodyRect.height / 2);
      if (Math.abs(delta) > bodyRect.height * 0.25) {
        body.scrollTo?.({ top: Math.max(0, body.scrollTop + delta), behavior: 'smooth' });
      }
    }
  }

  function syncTypstPreviewFromEditor() {
    if (!isTypst() || !editing || !splitPreview || !markdown) return;
    const area = editorHost?.querySelector('textarea.doc-editor-plain');
    if (!area) return;
    const cards = [...body.querySelectorAll('.typst-page-card')];
    if (!cards.length) return;
    const lineNumber = lineFromOffset(area.value, area.selectionStart || 0);
    const match = findPreviewMatchForLine(getTypstIndex(), lineNumber, typstPageTexts);
    const card = cards[match.pageIndex] || cards[0];
    if (!card) return;
    for (const hit of body.querySelectorAll('.typst-text-hit')) hit.classList.remove('typst-text-hit');
    if (match.snippetIndex >= 0) {
      const texts = card.querySelectorAll('svg text');
      const target = texts[match.snippetIndex];
      if (target) {
        target.classList.add('typst-text-hit');
        target.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        showTypstBand(card, match.ratioY, false);
        return;
      }
    }
    showTypstBand(card, match.ratioY, true);
  }

  function scheduleTypstEditorSync() {
    clearTimeout(typstSyncTimer);
    typstSyncTimer = setTimeout(syncTypstPreviewFromEditor, 60);
  }

  function buildTypstBanner(doc, kind) {
    const banner = doc.createElement('div');
    banner.className = 'typst-banner';
    banner.setAttribute('role', 'status');
    const heading = doc.createElement('strong');
    const desc = doc.createElement('p');
    if (kind === 'unavailable') {
      heading.textContent = 'Typst live preview is available in NoteComplete Desktop';
      desc.textContent = 'You can edit and save this .typ file normally here. To render live SVG previews and export PDFs, open NoteComplete Desktop with the typst CLI installed.';
      banner.append(heading, desc);
    } else {
      heading.textContent = 'Typst CLI is not installed on this computer';
      desc.textContent = 'Full .typ editing and saving still work. Install typst to enable live SVG preview and PDF export:';
      const cmds = doc.createElement('code');
      cmds.className = 'typst-install-cmds';
      cmds.textContent = 'brew install typst  ·  pacman -S typst  ·  cargo install typst-cli  ·  winget install Typst.Typst';
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.className = 'typst-retry-btn';
      retry.textContent = 'Retry detection';
      retry.onclick = () => {
        typstStatusCache = null;
        void renderTypst();
      };
      banner.append(heading, desc, cmds, retry);
    }
    return banner;
  }

  function buildTypstDiagBar(doc, items, { pageCount = 0, durationMs = null, stale = false } = {}) {
    const errCount = items.filter((d) => d.severity === 'error').length;
    const warnCount = items.filter((d) => d.severity === 'warning').length;
    const bar = doc.createElement('div');
    bar.className = 'typst-diag-bar';
    if (errCount) bar.classList.add('has-errors');
    else if (warnCount) bar.classList.add('has-warnings');

    const head = doc.createElement('div');
    head.className = 'typst-diag-head';

    const badges = doc.createElement('div');
    badges.className = 'typst-diag-badges';

    if (errCount) {
      const b = doc.createElement('span');
      b.className = 'typst-pill typst-pill-err';
      b.textContent = `${errCount} ${errCount === 1 ? 'error' : 'errors'}`;
      badges.append(b);
    }
    if (warnCount) {
      const b = doc.createElement('span');
      b.className = 'typst-pill typst-pill-warn';
      b.textContent = `${warnCount} ${warnCount === 1 ? 'warning' : 'warnings'}`;
      badges.append(b);
    }
    if (!errCount && !warnCount) {
      const b = doc.createElement('span');
      b.className = 'typst-pill typst-pill-ok';
      b.textContent = 'Compiled';
      badges.append(b);
    }
    if (pageCount > 0) {
      const p = doc.createElement('span');
      p.className = 'typst-pill typst-pill-meta';
      p.textContent = `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`;
      badges.append(p);
    }
    if (stale) {
      const s = doc.createElement('span');
      s.className = 'typst-pill typst-pill-stale';
      s.textContent = 'Showing last valid preview';
      badges.append(s);
    }
    if (Number.isFinite(durationMs) && durationMs >= 0) {
      const ms = doc.createElement('span');
      ms.className = 'typst-diag-ms';
      ms.textContent = `${Math.round(durationMs)} ms`;
      badges.append(ms);
    }
    head.append(badges);

    const list = doc.createElement('ul');
    list.className = 'typst-diag-list';
    if (items.length) {
      const toggle = doc.createElement('button');
      toggle.type = 'button';
      toggle.className = 'typst-diag-toggle';
      toggle.setAttribute('aria-expanded', String(typstDiagExpanded));
      toggle.textContent = typstDiagExpanded ? 'Hide' : 'Details';
      toggle.onclick = () => {
        typstDiagExpanded = !typstDiagExpanded;
        toggle.setAttribute('aria-expanded', String(typstDiagExpanded));
        toggle.textContent = typstDiagExpanded ? 'Hide' : 'Details';
        list.hidden = !typstDiagExpanded;
      };
      head.append(toggle);
      list.hidden = !typstDiagExpanded;

      for (const item of items) {
        const li = doc.createElement('li');
        li.className = `typst-diag-item is-${item.severity}`;
        const sev = doc.createElement('span');
        sev.className = 'typst-diag-sev';
        sev.textContent = item.severity === 'error' ? 'ERR' : 'WARN';
        li.append(sev);
        if (item.line != null) {
          const jump = doc.createElement('button');
          jump.type = 'button';
          jump.className = 'typst-diag-loc';
          jump.textContent = item.col != null ? `L${item.line}:${item.col}` : `L${item.line}`;
          jump.title = `Jump to line ${item.line}${item.col != null ? `, column ${item.col}` : ''}`;
          jump.onclick = () => { void jumpToTypstLine(item.line, item.col || 1); };
          li.append(jump);
        }
        const msg = doc.createElement('span');
        msg.className = 'typst-diag-msg';
        msg.textContent = item.label;
        li.append(msg);
        if (item.hint) {
          const hint = doc.createElement('span');
          hint.className = 'typst-diag-hint';
          hint.textContent = `— ${item.hint}`;
          li.append(hint);
        }
        list.append(li);
      }
      bar.append(head, list);
    } else {
      bar.append(head);
    }
    return bar;
  }

  function buildTypstPages(doc, pages) {
    const wrap = doc.createElement('div');
    wrap.className = 'typst-pages';
    const nextScoped = pages.length > 1;
    const prevPages = typstRenderedPages;
    const prevCards = typstRenderedCards;
    const prevTexts = typstPageTexts;
    const canReuse = prevPages.length > 0 && typstRenderedScoped === nextScoped;
    const nextCards = [];
    const nextTexts = [];

    for (let i = 0; i < pages.length; i++) {
      if (canReuse && prevPages[i] === pages[i] && prevCards[i]) {
        const card = prevCards[i];
        card.dataset.pageIndex = String(i);
        if (prevPages.length !== pages.length) {
          const footer = card.querySelector('.typst-page-num');
          if (footer) footer.textContent = `Page ${i + 1} / ${pages.length}`;
        }
        wrap.append(card);
        nextCards.push(card);
        nextTexts.push(prevTexts[i] || []);
        continue;
      }

      const card = doc.createElement('div');
      card.className = 'typst-page-card';
      card.dataset.pageIndex = String(i);

      const svgHost = doc.createElement('div');
      svgHost.className = 'typst-page-svg';
      svgHost.innerHTML = nextScoped ? scopeSvgIds(pages[i], i) : pages[i];

      const band = doc.createElement('div');
      band.className = 'typst-sync-band';
      band.hidden = true;

      const footer = doc.createElement('div');
      footer.className = 'typst-page-num';
      footer.textContent = `Page ${i + 1} / ${pages.length}`;

      card.append(svgHost, band, footer);
      wrap.append(card);
      nextCards.push(card);

      // Extract any <text> nodes for exact text-based sync if present
      const textEls = [...svgHost.querySelectorAll('svg text')];
      const svgEl = svgHost.querySelector('svg');
      const vb = svgEl?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
      const vbH = vb && vb.length === 4 && vb[3] > 0 ? vb[3] : 842;
      const snippets = [];
      for (let ti = 0; ti < textEls.length; ti++) {
        const t = textEls[ti].textContent?.trim();
        if (!t) continue;
        const yAttr = parseFloat(textEls[ti].getAttribute('y') || '');
        const ratioY = Number.isFinite(yAttr) ? Math.max(0, Math.min(1, yAttr / vbH)) : (textEls.length > 1 ? ti / (textEls.length - 1) : 0.5);
        snippets.push({ text: t, elementIndex: ti, ratioY });
      }
      nextTexts.push(snippets);
    }

    typstRenderedPages = pages.slice();
    typstRenderedCards = nextCards;
    typstRenderedScoped = nextScoped;
    typstPageTexts = nextTexts;

    wrap.addEventListener('click', (event) => {
      if (event.target.closest?.('button, a[href]')) return;
      const card = event.target.closest?.('.typst-page-card');
      if (!card) return;
      const svgHost = card.querySelector('.typst-page-svg') || card;
      const rect = svgHost.getBoundingClientRect();
      if (!rect.height) return;
      const pageIndex = Number(card.dataset.pageIndex) || 0;
      const totalPages = Math.max(1, pages.length);
      const ratioY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      const clickedText = event.target.closest?.('text, tspan')?.textContent?.trim() || '';
      const targetLine = findSourceLineForPreviewClick(getTypstIndex(), clickedText, pageIndex, totalPages, ratioY);
      showTypstBand(card, ratioY, false);
      void jumpToTypstLine(targetLine, 1);
    });

    return wrap;
  }

  async function renderTypst() {
    const seq = ++typstCompileSeq;
    const doc = body.ownerDocument;
    body.classList.add('text-typst-preview');

    if (!typst?.compileSvg) {
      body.replaceChildren(buildTypstBanner(doc, 'unavailable'));
      return;
    }

    if (typstStatusCache === null && typst.status) {
      try { typstStatusCache = await typst.status(); }
      catch { typstStatusCache = { installed: false, unavailable: true }; }
      if (seq !== typstCompileSeq || !isTypst()) return;
    }
    if (typstStatusCache?.unavailable) {
      body.replaceChildren(buildTypstBanner(doc, 'unavailable'));
      return;
    }
    if (typstStatusCache && typstStatusCache.installed === false) {
      body.replaceChildren(buildTypstBanner(doc, 'missing'));
      return;
    }

    let res;
    try {
      res = await typst.compileSvg({ source: text, filePath: typst.getFilePath?.() || '' });
    } catch (err) {
      res = { ok: false, pages: [], warnings: [], errors: [{ severity: 'error', message: err?.message || String(err) }] };
    }
    if (seq !== typstCompileSeq || !isTypst()) return;

    if (res?.unavailable) {
      typstStatusCache = { installed: false, unavailable: true };
      body.replaceChildren(buildTypstBanner(doc, 'unavailable'));
      return;
    }
    if (res?.missing) {
      typstStatusCache = { installed: false };
      body.replaceChildren(buildTypstBanner(doc, 'missing'));
      return;
    }

    const items = formatDiagnostics(res?.errors, res?.warnings);
    const ok = Boolean(res?.ok && Array.isArray(res.pages) && res.pages.length > 0);
    if (ok) {
      typstLastPages = res.pages;
      if (typstLastPages[0]) typst.onPreview?.(typstLastPages[0]);
    }

    const top = body.scrollTop;
    const left = body.scrollLeft;
    const shell = doc.createElement('div');
    shell.className = 'typst-preview-shell';
    const stale = !ok && typstLastPages.length > 0;
    shell.append(buildTypstDiagBar(doc, items, {
      pageCount: typstLastPages.length,
      durationMs: res?.durationMs,
      stale,
    }));

    if (typstLastPages.length > 0) {
      const pagesEl = buildTypstPages(doc, typstLastPages);
      if (stale) pagesEl.classList.add('is-stale');
      shell.append(pagesEl);
    } else {
      const empty = doc.createElement('div');
      empty.className = 'typst-empty-state';
      empty.textContent = items.length
        ? 'Fix the error above to preview the compiled pages.'
        : 'Empty Typst document.';
      shell.append(empty);
    }

    body.replaceChildren(shell);
    body.scrollTop = top;
    body.scrollLeft = left;
    onRendered(body);
  }

  async function exportTypstPdf() {
    if (!isTypst()) return;
    if (!typst?.compilePdf || !typst?.exportPdf) {
      tableNotify('Typst PDF export requires the NoteComplete desktop app with typst installed.', true);
      return;
    }
    if (typstPdfBtn) typstPdfBtn.disabled = true;
    try {
      const res = await typst.compilePdf({ source: text, filePath: typst.getFilePath?.() || '' });
      if (res?.unavailable || res?.missing) {
        tableNotify('Typst CLI is not installed on this computer.', true);
        return;
      }
      if (!res?.ok || !res?.bytes) {
        const items = formatDiagnostics(res?.errors, res?.warnings);
        const first = items[0]?.label || res?.stderr || 'Typst PDF compilation failed.';
        tableNotify(`PDF export failed: ${first}`, true);
        if (!body.hidden) void renderTypst();
        return;
      }
      const base = String(key || name || 'document').split(/[/\\]/).pop().replace(/\.typ$/i, '') || 'document';
      const pdfName = `${base}.pdf`;
      await typst.exportPdf({ bytes: res.bytes, name: pdfName });
      tableNotify(`Exported ${pdfName}.`);
    } catch (err) {
      tableNotify(`PDF export failed: ${err?.message || err}`, true);
    } finally {
      if (typstPdfBtn) typstPdfBtn.disabled = false;
    }
  }
  if (typstPdfBtn) typstPdfBtn.onclick = () => { void exportTypstPdf(); };
  if (typstDrawOverBtn) {
    typstDrawOverBtn.onclick = async () => {
      if (!isTypst() || !typst?.onDrawOver) return;
      typstDrawOverBtn.disabled = true;
      try {
        await typst.onDrawOver({ source: text, filePath: typst.getFilePath?.() || '', name: name || key || 'document.typ' });
      } finally {
        typstDrawOverBtn.disabled = false;
      }
    };
  }
  if (typstBackBtn) {
    typstBackBtn.onclick = async () => {
      if (!typst?.onBackToNote) return;
      typstBackBtn.disabled = true;
      try {
        await typst.onBackToNote({ source: text });
      } finally {
        typstBackBtn.disabled = false;
      }
    };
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
    body.classList.toggle('text-typst-preview', markdown && isTypst());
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
    if (isTypst()) { sourceMap = null; previewText = null; clearPreviewMarks(); return renderTypst(); }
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
    if (isTypst()) {
      if (markdown && (!editing || splitPreview)) {
        clearTimeout(splitTimer);
        splitTimer = setTimeout(() => { if (isTypst() && (!editing || splitPreview)) void renderTypst(); }, 180);
      }
      return;
    }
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
    clearTimeout(typstSyncTimer);
    clearTimeout(typstBandTimer);
    clearTimeout(typstFlashTimer);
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
    if (markdown && loadEditor && !isDiagram() && !isTypst()) {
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
    } else if (isTypst()) {
      let area;
      if (text.length <= CODE_LIMIT) {
        code = codeEditor(editorHost, {
          value: text,
          lang: 'typst',
          onChange: changed,
          className: 'doc-code typst-code-editor',
          inputClass: 'doc-editor-plain typst-editor-input',
          label: name || 'Typst source',
        });
        area = code.textarea;
      } else {
        area = document.createElement('textarea');
        area.className = 'doc-editor-plain typst-editor-input';
        area.spellcheck = false;
        area.autocomplete = 'off';
        area.setAttribute('aria-label', name || 'Typst source');
        area.value = text;
        area.oninput = () => changed(area.value);
        editorHost.append(area);
      }
      area.addEventListener('click', scheduleTypstEditorSync);
      area.addEventListener('keyup', (event) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Enter'].includes(event.key)) {
          scheduleTypstEditorSync();
        }
      });
      wireIme(area);
      area.focus();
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
      typstCompileSeq++;
      typstLastPages = [];
      typstRenderedPages = [];
      typstRenderedCards = [];
      typstRenderedScoped = false;
      typstPageTexts = [];
      typstIndex = null;
      typstIndexSource = null;
      text = content; name = shown; key = id; markdown = openEdit && formatted ? true : remembered(id, formatted);
      previewText = null;
      sourceMap = null;
      splitPreview = Boolean(openSplit);
      labelFormat();
      syncTurbo();
      syncSplitLayout();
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
    close() { explorer?.control.destroy(); explorer = null; syncVppPanel(); stopEditing(); helpSheet?.destroy?.(); helpSheet = null; renders++; typstCompileSeq++; typstLastPages = []; typstRenderedPages = []; typstRenderedCards = []; typstRenderedScoped = false; typstPageTexts = []; typstIndex = null; typstIndexSource = null; typstOverlayMode = false; releaseTurbo(); dropDiagramDoc(); releaseDiagram(); root.classList.remove('text-typst'); body.classList.remove('text-typst-preview'); if (typstPdfBtn) typstPdfBtn.hidden = true; if (typstDrawOverBtn) typstDrawOverBtn.hidden = true; if (typstBackBtn) typstBackBtn.hidden = true; root.hidden = true; body.replaceChildren(); previewText = null; sourceMap = null; text = ''; name = ''; },
    exportTypstPdf,
    setTypstOverlayMode(active) {
      typstOverlayMode = Boolean(active);
      syncSplitLayout();
    },
    get diagram() { return isDiagram(); },
    get typst() { return isTypst(); },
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
