import { imageReady } from './image-ready.js';
import { cards, groups, packById, onModules, nameOf, renderSpec, stamp, moduleOf, moduleById, ensureModuleLoaded } from './prefab-registry.js';
import { installPack, removePack, packSizes, formatSize, hideMissing, setHideMissing, packList, missingPackMessage } from './prefab-packs.js';
import { icon } from './icons.js';
import { jsonErrorAt, codeBox } from './json-code.js';
import { CODE_DIAGRAMS, savedUmlView, saveUmlView, askUmlView, setAskUmlView } from './uml.js';
import { toPlantUml } from './uml-plantuml.js';
import {
  DEFAULT_ANIMATION_OPTIONS,
  wrapPrefabPayload,
  unwrapPrefabPayload,
  embedPrefabMetaInSvg,
  embedPrefabMetaInPng,
  isPrefabAnimated,
  stripAnimationForStaticExport,
  inspectMigrationPlan,
  migrateDocumentPrefabs,
} from './prefab-meta.js';
import {
  normalizeParams,
  extractSpecParams,
  applyParamValuesToSpec,
  substituteParams,
  detectParamCandidates,
  createParamRunner,
  mountPrefabParamControls,
  buildParamEditorSection,
} from './prefab-params.js';

export {
  wrapPrefabPayload,
  unwrapPrefabPayload,
  embedPrefabMetaInSvg,
  embedPrefabMetaInPng,
  isPrefabAnimated,
  stripAnimationForStaticExport,
  inspectMigrationPlan,
  migrateDocumentPrefabs,
  normalizeParams,
  extractSpecParams,
  applyParamValuesToSpec,
  substituteParams,
  detectParamCandidates,
  createParamRunner,
  mountPrefabParamControls,
};

function ensurePrefabUiStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.querySelector('style[data-nc-prefab-ui-css]')) return;
  const style = document.createElement('style');
  style.dataset.ncPrefabUiCss = '1';
  style.textContent = `
.prefab-anim-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}
.prefab-anim-hint {
  font-size: 11.5px;
  color: var(--muted, #57606a);
}
.nc-prefab-figure.nc-prefab-dark-adaptive > svg,
.nc-prefab-figure.nc-prefab-dark-adaptive > img {
  transition: filter 120ms ease;
}
:root[data-theme="dark"] .prefab-preview > svg,
:root[data-theme="dark"] .nc-prefab-figure.nc-prefab-dark-adaptive > svg,
:root[data-theme="dark"] .nc-prefab-figure.nc-prefab-dark-adaptive > img {
  filter: invert(0.92) hue-rotate(180deg);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .prefab-preview > svg,
  :root:not([data-theme="light"]) .nc-prefab-figure.nc-prefab-dark-adaptive > svg,
  :root:not([data-theme="light"]) .nc-prefab-figure.nc-prefab-dark-adaptive > img {
    filter: invert(0.92) hue-rotate(180deg);
  }
}
:root[data-theme="dark"] .nc-prefab-figure.nc-prefab-no-invert > svg,
:root[data-theme="dark"] .nc-prefab-figure.nc-prefab-no-invert > img {
  filter: none;
}
@media print {
  .prefab-preview > svg,
  .nc-prefab-figure > svg,
  .nc-prefab-figure > img {
    filter: none !important;
  }
}
.nc-prefab-migration-dialog {
  max-width: 540px;
  width: min(94vw, 540px);
}
.nc-prefab-mig-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 6px 0 10px;
}
.nc-prefab-mig-stat {
  border: 1px solid var(--line, #d0d7de);
  border-radius: 8px;
  padding: 8px 10px;
  background: var(--surface, transparent);
}
.nc-prefab-mig-stat strong {
  display: block;
  font-size: 18px;
  line-height: 1.2;
}
.nc-prefab-mig-stat span {
  font-size: 11.5px;
  color: var(--muted, #57606a);
}
.nc-prefab-mig-list {
  max-height: 190px;
  overflow: auto;
  border: 1px solid var(--line, #d0d7de);
  border-radius: 8px;
  padding: 6px 10px;
  margin: 8px 0;
  font-size: 12.5px;
}
.nc-prefab-mig-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--line, #d0d7de) 50%, transparent);
}
.nc-prefab-mig-row:last-child { border-bottom: 0; }
.nc-prefab-mig-badge {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--line, #d0d7de);
}
`;
  document.head.append(style);
}

const prefersReducedMotion = () => {
  try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch { return false; }
};

export const PREFABS = [];
export const PREFAB_GROUPS = [];
function refreshCards() {
  PREFABS.splice(0, PREFABS.length, ...cards());
  PREFAB_GROUPS.splice(0, PREFAB_GROUPS.length, ...groups());
}
refreshCards();
onModules(refreshCards);

const RECENT_KEY = 'notecomplete-prefab-recent';
export const PREFAB_GROUP_ORDER_KEY = 'notecomplete-prefab-group-order';
export const PREFAB_GROUP_COLLAPSED_KEY = 'notecomplete-prefab-group-collapsed';
export const PREFAB_CARD_ORDER_KEY = 'notecomplete-prefab-card-order';

export function loadPrefabCardOrder(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem?.(PREFAB_CARD_ORDER_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string' && id) : [];
  } catch { return []; }
}

export function savePrefabCardOrder(order, storage = globalThis.localStorage) {
  const clean = Array.isArray(order) ? [...new Set(order.filter((id) => typeof id === 'string' && id))] : [];
  try { storage?.setItem?.(PREFAB_CARD_ORDER_KEY, JSON.stringify(clean)); } catch {   }
  return clean;
}

export function orderPrefabCards(cardsList, savedOrder = []) {
  const list = Array.isArray(cardsList) ? [...cardsList] : [];
  if (!savedOrder?.length) return list;
  const rank = new Map(savedOrder.map((id, i) => [id, i]));
  return list
    .map((card, idx) => ({ card, idx, r: rank.has(card.id) ? rank.get(card.id) : savedOrder.length + idx }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.card);
}

export function reorderPrefabCards(cardsList, fromId, toId) {
  const ids = (cardsList || []).map((c) => c.id);
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return ids;
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved);
  return ids;
}

export function loadPrefabGroupOrder(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem?.(PREFAB_GROUP_ORDER_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string' && id) : [];
  } catch { return []; }
}

export function savePrefabGroupOrder(order, storage = globalThis.localStorage) {
  const clean = Array.isArray(order) ? [...new Set(order.filter((id) => typeof id === 'string' && id))] : [];
  try { storage?.setItem?.(PREFAB_GROUP_ORDER_KEY, JSON.stringify(clean)); } catch {   }
  return clean;
}

export function loadPrefabGroupCollapsed(storage = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(storage?.getItem?.(PREFAB_GROUP_COLLAPSED_KEY) || '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string' && id) : []);
  } catch { return new Set(); }
}

export function savePrefabGroupCollapsed(collapsed, storage = globalThis.localStorage) {
  const arr = [...new Set([...(collapsed || [])].filter((id) => typeof id === 'string' && id))];
  try { storage?.setItem?.(PREFAB_GROUP_COLLAPSED_KEY, JSON.stringify(arr)); } catch {   }
  return new Set(arr);
}

export function orderPrefabGroups(groupsList, savedOrder = []) {
  const list = Array.isArray(groupsList) ? [...groupsList] : [];
  if (!savedOrder?.length) return list;
  const rank = new Map(savedOrder.map((id, i) => [id, i]));
  return list
    .map((entry, idx) => ({ entry, idx, r: rank.has(entry[0]) ? rank.get(entry[0]) : savedOrder.length + idx }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.entry);
}

export function movePrefabGroup(groupsList, groupId, delta) {
  const ids = (groupsList || []).map(([id]) => id);
  const idx = ids.indexOf(groupId);
  if (idx < 0) return ids;
  const next = idx + (delta < 0 ? -1 : 1);
  if (next < 0 || next >= ids.length) return ids;
  [ids[idx], ids[next]] = [ids[next], ids[idx]];
  return ids;
}

export function reorderPrefabGroups(groupsList, fromId, toId) {
  const ids = (groupsList || []).map(([id]) => id);
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return ids;
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved);
  return ids;
}

export function togglePrefabGroupCollapsed(collapsedSet, groupId) {
  const next = new Set(collapsedSet || []);
  if (next.has(groupId)) next.delete(groupId);
  else next.add(groupId);
  return next;
}
export function recentPrefabs(limit = 5) {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch {   }
  return (Array.isArray(ids) ? ids : []).map((id) => PREFABS.find((p) => p.id === id)).filter(Boolean).slice(0, limit);
}
export function notePrefabUsed(id) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentPrefabs(12).map((p) => p.id).filter((q) => q !== id)].slice(0, 12))); } catch {   }
}


// iOS/iPadOS: focusing the search box opens the on-screen keyboard, which shrinks the viewport and breaks
// scrolling the prefab list. Everywhere else, focusing the search right away is a big speed-up.
export const prefabSearchAutofocus = (nav = globalThis.navigator) =>
  !(/iP(hone|ad|od)/.test(nav?.userAgent || '') || (nav?.platform === 'MacIntel' && nav?.maxTouchPoints > 1));
function focusPrefabSearch(search, dialog) {
  if (prefabSearchAutofocus()) { search.focus(); return; }
  search.blur();
  dialog?.setAttribute('tabindex', '-1');
  dialog?.focus({ preventScroll: true });
}

export const prefabName = (spec) => {
  const unwrapped = unwrapPrefabPayload(spec);
  return nameOf(unwrapped?.spec || spec);
};

export const prefabSvg = (spec) => {
  const unwrapped = unwrapPrefabPayload(spec);
  const inner = unwrapped?.spec || spec;
  const out = renderSpec(inner);
  if (!out?.svg) return out;
  try {
    const wrapped = wrapPrefabPayload(spec && typeof spec === 'object' ? spec : inner);
    const withMeta = embedPrefabMetaInSvg(out.svg, wrapped);
    return withMeta ? { ...out, svg: withMeta } : out;
  } catch {
    return out;
  }
};
export const prefabMissingReason = (spec) => missingPackMessage(unwrapPrefabPayload(spec)?.spec || spec);
export const prefabPrepare = async (spec) => {
  const inner = unwrapPrefabPayload(spec)?.spec || spec;
  return (await moduleOf(inner)?.code.prepare?.(inner)) || inner;
};

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
function shell(title, actionLabel) {
  const dialog = make('dialog', { className: 'ocr-dialog compound-dialog prefab-dialog' });
  const body = make('div', { className: 'compound-body' });
  const error = make('p', { className: 'compound-error', role: 'status' });
  const cancel = make('button', { type: 'button', textContent: 'Cancel' });
  const apply = make('button', { type: 'button', className: 'primary', textContent: actionLabel });
  dialog.append(make('h2', { textContent: title }), body, error, make('div', { className: 'ocr-actions' }, cancel, apply));
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(dialog);
  return { dialog, body, error, cancel, apply };
}
const previewOf = (svgText) => {
  ensurePrefabUiStyles();
  const box = make('div', { className: 'prefab-preview nc-prefab-figure nc-prefab-dark-adaptive' });
  box.innerHTML = svgText;
  return box;
};

export function choosePrefab({ only = null, markdownTables = false, migrationHost = null } = {}) {
  ensurePrefabUiStyles();
  const offered = (c) => !only || only(c);
  return new Promise((resolve) => {
    const dialog = make('dialog', { className: 'ocr-dialog prefab-dialog prefab-picker' });
    dialog.setAttribute('aria-label', 'Insert prefab');
    const close = make('button', { type: 'button', className: 'dlg-close', title: 'Close' }, icon('close'));
    close.setAttribute('aria-label', 'Close');
    const search = make('input', { type: 'search', className: 'prefab-search', placeholder: 'Search: table, histogram, CPU, UML class…', spellcheck: false, autocomplete: 'off' });
    search.setAttribute('aria-label', 'Search prefabs');
    let hiding = hideMissing();
    const eyeBtn = make('button', { type: 'button', className: 'prefab-eye-btn', title: 'Hide prefabs whose pack is not installed' });
    eyeBtn.setAttribute('aria-label', 'Hide not installed');
    const syncEye = () => {
      eyeBtn.setAttribute('aria-pressed', String(hiding));
      eyeBtn.title = hiding ? 'Show prefabs whose pack is not installed' : 'Hide prefabs whose pack is not installed';
      eyeBtn.replaceChildren(icon(hiding ? 'eyeOff' : 'eye'));
    };
    syncEye();
    const pills = make('div', { className: 'expand-mode-pills', role: 'group' });
    pills.setAttribute('aria-label', 'Groups');
    let group = '';
    let sizes = {};
    packSizes().then((s) => { sizes = s || {}; if (dialog.isConnected && active) show(active); }).catch(() => {});

    let groupOrder = loadPrefabGroupOrder();
    let collapsedGroups = loadPrefabGroupCollapsed();
    let cardOrder = loadPrefabCardOrder();
    let draggingGroup = null;
    let draggingCard = null;
    const visibleCards = () => orderPrefabCards(cards({ all: !hiding }).filter((c) => !c.off && offered(c)), cardOrder);
    const visibleGroups = () => orderPrefabGroups(groups({ all: !hiding }), groupOrder);
    function buildPills() {
      const gs = visibleGroups();
      if (group && !gs.some(([id]) => id === group)) group = '';
      pills.replaceChildren();
      for (const [id, label] of [['', 'All'], ...gs]) {
        const b = make('button', { type: 'button', textContent: label });
        b.dataset.group = id;
        b.setAttribute('aria-pressed', String(id === group));
        b.onclick = () => { group = id; for (const q of pills.children) q.setAttribute('aria-pressed', String(q.dataset.group === group)); list(); };
        pills.append(b);
      }
    }
    eyeBtn.onclick = () => { hiding = !hiding; setHideMissing(hiding); syncEye(); buildPills(); list(); };

    const grid = make('div', { className: 'prefab-grid', role: 'listbox' });
    grid.setAttribute('aria-label', 'Prefabs');
    const big = make('div', { className: 'prefab-big' });
    const name = make('h3', { className: 'exam-sub' });
    const hint = make('p', { className: 'muted' });
    const packBar = make('div', { className: 'prefab-pack-bar', hidden: true });
    const packProgress = make('div', { className: 'prefab-pack-progress', hidden: true });
    const editorChip = make('button', { type: 'button', className: 'prefab-editor-chip', hidden: true });
    const importInput = make('input', { type: 'file', accept: '.puml,.plantuml,.pu,.iuml,.wsd,.xml,.xmi,.uml,.json,application/xml,text/xml,application/json', hidden: true });
    const importBtn = make('button', { type: 'button', title: 'Open a PlantUML (.puml), Visual Paradigm XML, XMI or NoteComplete diagram file' }, icon('import'), ' Import .puml / diagram…');
    const cancel = make('button', { type: 'button', textContent: 'Cancel' });
    const apply = make('button', { type: 'button', className: 'primary', textContent: 'Insert' });
    const modulesBtn = make('button', { type: 'button', className: 'prefab-modules-open', title: 'Prefab packs and modules: install, remove, or use a folder of your own' }, icon('settings'), ' Packs & modules…');
    modulesBtn.onclick = () => import('./prefab-modules-ui.js').then((m) => m.openModulesDialog({ status: (text) => { hint.textContent = text; } }));
    const migrateBtn = migrationHost
      ? make('button', { type: 'button', className: 'prefab-migrate-open', title: 'Inspect and upgrade legacy prefabs in this document to self-describing v2 metadata' }, icon('restart'), ' Migrate prefabs…')
      : null;
    if (migrateBtn) migrateBtn.onclick = () => openPrefabMigrationDialog(migrationHost);
    const filter = make('div', { className: 'prefab-filter' }, search, eyeBtn, pills);
    const split = make('div', { className: 'prefab-split' }, grid, make('section', { className: 'prefab-side' }, big, name, hint, packBar, packProgress, editorChip));
    const actions = make('div', { className: 'ocr-actions' }, importBtn, importInput, modulesBtn, ...(migrateBtn ? [migrateBtn] : []), make('span', { className: 'prefab-step-spacer' }), cancel, apply);
    const step = make('div', { className: 'prefab-step', hidden: true });
    dialog.append(
      make('div', { className: 'exam-dlg-head' }, make('h2', {}, icon('graph'), ' Insert prefab'), close),
      filter, split, actions, step);
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(dialog);
    const previews = new Map();
    const needsLoad = (p) => {
      if (!p || p.missing || p.spec || !p.module) return false;
      const m = moduleById(p.module);
      return Boolean(m && !m.loaded && m.load);
    };
    const thumb = (p) => {
      if (p.missing) return make('div', { className: 'prefab-preview prefab-icon prefab-missing-icon' }, icon(p.icon));
      if (needsLoad(p)) ensureModuleLoaded(p.module).catch(() => {});
      if (!previews.has(p.id)) previews.set(p.id, (p.spec && prefabSvg(p.spec)?.svg) || null);
      const svg = previews.get(p.id);
      return svg ? previewOf(svg) : make('div', { className: 'prefab-preview prefab-icon' }, icon(p.icon));
    };
    const waiting = [];
    let drawing = 0;
    const drawSome = () => {
      drawing = 0;
      const until = performance.now() + 12;
      while (waiting.length && performance.now() < until) {
        const [p, slot] = waiting.shift();
        if (slot.isConnected) slot.replaceWith(thumb(p));
      }
      if (waiting.length && dialog.open) drawing = setTimeout(drawSome, 16);
    };
    const lazyThumb = (p) => {
      if (p.missing || previews.has(p.id)) return thumb(p);
      const slot = make('div', { className: 'prefab-preview prefab-icon' }, icon(p.icon));
      waiting.push([p, slot]);
      if (!drawing) drawing = setTimeout(drawSome, 30);
      return slot;
    };
    let bigFor = null;
    const showBig = (p) => {
      bigFor = p;
      if (!p || p.missing || previews.has(p.id)) return big.replaceChildren(...(p ? [thumb(p)] : []));
      big.replaceChildren(make('div', { className: 'prefab-preview prefab-icon' }, icon(p.icon)));
      requestAnimationFrame(() => setTimeout(() => { if (bigFor === p && dialog.isConnected) big.replaceChildren(thumb(p)); }, 0));
    };
    let active = null;
    let busy = false;
    const offModules = onModules(() => {
      if (!dialog.isConnected) return;
      previews.clear();
      buildPills();
      list();
    });
    const finish = (value) => {
      offModules();
      waiting.length = 0;
      if (drawing) { clearTimeout(drawing); drawing = 0; }
      if (value?.id && value.kind !== 'uml-import') notePrefabUsed(value.id);
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    importBtn.onclick = () => importInput.click();
    importInput.onchange = async () => {
      const file = importInput.files?.[0];
      importInput.value = '';
      if (!file) return;
      try { const text = await file.text(); finish({ id: 'uml-import', kind: 'uml-import', fileName: file.name, text }); } catch {   }
    };
    const codeCapable = (p) => p?.kind === 'uml' && CODE_DIAGRAMS.has(p.spec?.diagram);
    const EDITORS = {
      visual: { icon: 'uml', label: 'Visual', does: 'Draw it: place elements from the palette and drag arrows between them, as in Visual Paradigm.' },
      split: { icon: 'code', label: 'PlantUML', does: 'Write it as PlantUML text. The drawing follows beside it, and each edits the other.' },
    };
    const editorOf = () => (savedUmlView() === 'visual' ? 'visual' : 'split');

    function showProgress(p) {
      if (!p) { packProgress.hidden = true; packProgress.replaceChildren(); return; }
      packProgress.hidden = false;
      const pct = Number.isFinite(p.fraction) ? Math.max(0, Math.min(100, Math.round(p.fraction * 100))) : null;
      const bar = make('div', { className: 'prefab-progress-bar' }, make('span', { style: pct != null ? `width:${pct}%` : 'width:35%' }));
      if (pct != null) bar.classList.add('known');
      packProgress.replaceChildren(make('div', { className: 'prefab-progress-text', textContent: p.text || 'Installing…' }), bar);
    }

    async function downloadPack(packId, thenCardId = null) {
      if (busy) return;
      busy = true;
      apply.disabled = true;
      showProgress({ fraction: 0, text: `Installing ${packById(packId)?.label || packId}…` });
      try {
        await installPack(packId, (p) => showProgress(p));
        showProgress(null);
        previews.clear();
        buildPills();
        list();
        if (thenCardId) {
          const fresh = cards().find((c) => c.id === thenCardId);
          if (fresh) { busy = false; go(fresh); return; }
        }
      } catch (e) {
        showProgress(null);
        hint.textContent = e.message || 'Could not download pack.';
      } finally {
        busy = false;
        if (dialog.isConnected && active) show(active);
      }
    }

    const go = async (p) => {
      if (!p || busy) return;
      if (p.missing && p.pack) { downloadPack(p.pack, p.id); return; }
      if (needsLoad(p)) {
        busy = true;
        apply.disabled = true;
        try {
          await ensureModuleLoaded(p.module);
          previews.clear();
          const hydrated = cards({ all: true }).find((c) => c.id === p.id);
          if (hydrated) p = hydrated;
        } finally {
          busy = false;
          if (dialog.isConnected) apply.disabled = !active;
        }
      }
      if (p.id === 'table' && markdownTables) { tableStep(p); return; }
      if (codeCapable(p) && askUmlView()) editorStep(p);
      else finish(p);
    };
    function editorStep(p) {
      let chosen = editorOf();
      const never = make('input', { type: 'checkbox' });
      const code = (() => { try { return toPlantUml(p.spec, { layout: false }).trim().split('\n').slice(0, 16).join('\n'); } catch { return ''; } })();
      const cardsEl = Object.entries(EDITORS).map(([v, e]) => {
        const picture = v === 'visual' ? thumb(p) : make('pre', { className: 'prefab-code', textContent: code });
        const card = make('button', { type: 'button', className: 'prefab-editor' }, make('div', { className: 'prefab-editor-picture' }, picture), make('strong', {}, icon(e.icon), ` ${e.label}`), make('span', { textContent: e.does }));
        card.dataset.view = v;
        card.onclick = () => pick(v);
        card.onfocus = () => mark(v);
        return card;
      });
      const mark = (v) => { chosen = v; for (const c of cardsEl) c.setAttribute('aria-pressed', String(c.dataset.view === v)); };
      const pick = (v) => { saveUmlView(v); if (never.checked) setAskUmlView(false); finish(p); };
      const back = make('button', { type: 'button', textContent: 'Back' });
      const insert = make('button', { type: 'button', className: 'primary', textContent: 'Insert' });
      back.onclick = () => { step.hidden = true; step.replaceChildren(); filter.hidden = split.hidden = actions.hidden = false; focusPrefabSearch(search, dialog); };
      insert.onclick = () => pick(chosen);
      step.replaceChildren(
        make('h3', { className: 'exam-sub' }, icon('uml'), ` ${p.label}: editor`),
        make('div', { className: 'prefab-editors', role: 'group' }, ...cardsEl),
        make('div', { className: 'ocr-actions' }, make('label', { className: 'prefab-never' }, never, ' Don\'t ask again'), make('span', { className: 'prefab-step-spacer' }), back, insert));
      step.onkeydown = (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const v = e.key === 'ArrowLeft' ? 'visual' : 'split'; mark(v); cardsEl.find((c) => c.dataset.view === v).focus(); }
        else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); pick(chosen); }
        else if (e.key === 'Backspace' && e.target.tagName !== 'INPUT') { e.preventDefault(); back.click(); }
      };
      filter.hidden = split.hidden = actions.hidden = true;
      step.hidden = false;
      mark(chosen);
      cardsEl.find((c) => c.dataset.view === chosen).focus();
    }
    function tableStep(p) {
      let chosen = 'markdown';
      const cardsEl = [
        { v: 'markdown', label: 'Markdown table', does: 'A plain table in the text. Type in it like any other Markdown.', ic: 'text' },
        { v: 'prefab', label: 'Table prefab', does: 'A drawn table with cells, merges and colours. Open it again from its pill.', ic: 'table' },
      ].map(({ v, label, does, ic }) => {
        const card = make('button', { type: 'button', className: 'prefab-editor' }, make('div', { className: 'prefab-editor-picture' }, icon(ic)), make('strong', {}, icon(ic), ` ${label}`), make('span', { textContent: does }));
        card.dataset.view = v;
        card.onclick = () => pick(v);
        card.onfocus = () => mark(v);
        return card;
      });
      const mark = (v) => { chosen = v; for (const c of cardsEl) c.setAttribute('aria-pressed', String(c.dataset.view === v)); };
      const pick = (v) => finish({ ...p, tableFlavour: v });
      const back = make('button', { type: 'button', textContent: 'Back' });
      const insert = make('button', { type: 'button', className: 'primary', textContent: 'Insert' });
      back.onclick = () => { step.hidden = true; step.replaceChildren(); filter.hidden = split.hidden = actions.hidden = false; focusPrefabSearch(search, dialog); };
      insert.onclick = () => pick(chosen);
      step.replaceChildren(
        make('h3', { className: 'exam-sub' }, icon('table'), ' Table: what would you like to insert?'),
        make('div', { className: 'prefab-editors', role: 'group' }, ...cardsEl),
        make('div', { className: 'ocr-actions' }, make('span', { className: 'prefab-step-spacer' }), back, insert));
      step.onkeydown = (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const v = e.key === 'ArrowLeft' ? 'markdown' : 'prefab'; mark(v); cardsEl.find((c) => c.dataset.view === v).focus(); }
        else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); pick(chosen); }
        else if (e.key === 'Backspace' && e.target.tagName !== 'INPUT') { e.preventDefault(); back.click(); }
      };
      filter.hidden = split.hidden = actions.hidden = true;
      step.hidden = false;
      mark(chosen);
      cardsEl[0].focus();
    }
    editorChip.onclick = () => { if (active && !active.missing) { setAskUmlView(true); editorStep(active); } };
    function show(p) {
      active = p;
      if (needsLoad(p)) ensureModuleLoaded(p.module).catch(() => {});
      editorChip.hidden = !p || p.missing || !codeCapable(p) || askUmlView();
      if (!editorChip.hidden) { const e = EDITORS[editorOf()]; editorChip.replaceChildren(icon(e.icon), ` ${e.label}`); editorChip.title = 'The editor it opens in: click to choose again'; }
      for (const c of grid.querySelectorAll('.prefab-card')) c.setAttribute('aria-selected', String(c.dataset.id === p?.id));
      showBig(p);
      name.textContent = p?.label || 'Nothing found';
      hint.textContent = p ? p.hint : (hiding ? 'Nothing installed matches. Show not-installed packs with the eye button, or try All.' : 'Try another word, or All.');
      const pack = p?.pack ? packList().find((q) => q.id === p.pack) : null;
      if (p && pack) {
        const sizeStr = formatSize(sizes[pack.id] || 0);
        packBar.hidden = false;
        if (p.missing) {
          packBar.replaceChildren(
            make('span', { className: 'prefab-pack-meta' }, icon('cloud'), ` ${pack.label} pack${sizeStr ? ` · ${sizeStr}` : ''} · not installed`),
          );
        } else if (!pack.core) {
          const blocked = pack.neededBy.length > 0;
          const rmBtn = make('button', {
            type: 'button',
            className: 'prefab-pack-rm',
            disabled: busy || blocked,
            title: blocked ? `Needed by ${pack.neededBy.map((id) => packById(id)?.label || id).join(', ')}` : `Remove the ${pack.label} pack from this device`,
          }, icon('trash'), ' Remove pack');
          rmBtn.onclick = async () => {
            if (busy) return;
            try {
              await removePack(pack.id);
              previews.clear();
              buildPills();
              list();
            } catch (e) { hint.textContent = e.message; }
          };
          packBar.replaceChildren(
            make('span', { className: 'prefab-pack-meta', textContent: `${pack.label} pack${sizeStr ? ` · ${sizeStr}` : ''}` }),
            rmBtn,
          );
        } else {
          packBar.replaceChildren(make('span', { className: 'prefab-pack-meta', textContent: `${pack.label} · always installed` }));
        }
      } else {
        packBar.hidden = true;
        packBar.replaceChildren();
      }
      apply.disabled = !p || busy;
      if (p?.missing) apply.replaceChildren(icon('cloud'), ' Download & Insert');
      else apply.textContent = 'Insert';
    }
    const words = (p, gs) => `${p.label} ${p.hint} ${gs.find(([g]) => g === p.group)?.[1] || ''} ${packById(p.pack)?.label || ''} ${p.id}`.toLowerCase();
    function list() {
      waiting.length = 0;
      if (drawing) { clearTimeout(drawing); drawing = 0; }
      const all = visibleCards();
      const gs = visibleGroups();
      const q = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const found = all.filter((p) => (!group || p.group === group) && q.every((w) => words(p, gs).includes(w)));
      const card = (p) => {
        const packLabel = packById(p.pack)?.label || p.pack;
        const badge = p.missing ? make('span', { className: 'prefab-cloud', title: `Not installed — click to download ${packLabel}` }, icon('cloud')) : null;
        const c = make('button', { type: 'button', className: `prefab-card${p.missing ? ' missing' : ''}`, title: p.missing ? `${p.hint} (Download ${packLabel} pack)` : p.hint, onclick: () => go(p) }, lazyThumb(p), make('strong', {}, p.label, badge || ''), make('span', { textContent: p.hint }));
        c.dataset.id = p.id;
        c.dataset.pack = p.pack || '';
        c.setAttribute('role', 'option');
        c.onpointerenter = (e) => { if (e.pointerType === 'mouse') show(p); };
        c.onfocus = () => show(p);
        c.draggable = true;
        c.ondragstart = (e) => {
          draggingCard = p.id;
          c.classList.add('dragging');
          try { e.dataTransfer?.setData('text/plain', `card:${p.id}`); } catch {   }
        };
        c.ondragover = (e) => {
          if (!draggingCard || draggingCard === p.id) return;
          e.preventDefault();
          c.classList.add('drag-over');
        };
        c.ondragleave = () => c.classList.remove('drag-over');
        c.ondrop = (e) => {
          e.preventDefault();
          c.classList.remove('drag-over');
          if (!draggingCard || draggingCard === p.id) return;
          cardOrder = savePrefabCardOrder(reorderPrefabCards(all, draggingCard, p.id));
          draggingCard = null;
          list();
        };
        c.ondragend = () => { draggingCard = null; c.classList.remove('dragging', 'drag-over'); };
        return c;
      };
      const out = [];
      const searching = q.length > 0;
      const makeSectionHead = (id, label, count, { reorderable = false, canUp = false, canDown = false } = {}) => {
        const isCollapsed = !searching && !group && collapsedGroups.has(id);
        const toggleBtn = make('button', {
          type: 'button',
          className: 'prefab-group-toggle',
          title: isCollapsed ? `Expand ${label}` : `Collapse ${label}`,
        },
        make('span', { className: 'prefab-group-caret', textContent: '▾', ariaHidden: 'true' }),
        make('span', { textContent: label }),
        make('span', { className: 'prefab-group-count', textContent: `(${count})` }));
        toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
        toggleBtn.onclick = () => {
          collapsedGroups = savePrefabGroupCollapsed(togglePrefabGroupCollapsed(collapsedGroups, id));
          list();
        };
        const head = make('div', { className: 'prefab-group-head' }, toggleBtn);
        head.dataset.group = id;
        if (reorderable && !searching && !group) {
          head.draggable = true;
          head.ondragstart = (e) => {
            draggingGroup = id;
            try { e.dataTransfer?.setData('text/plain', id); } catch {   }
          };
          head.ondragover = (e) => {
            if (!draggingGroup || draggingGroup === id) return;
            e.preventDefault();
            head.classList.add('drag-over');
          };
          head.ondragleave = () => head.classList.remove('drag-over');
          head.ondrop = (e) => {
            e.preventDefault();
            head.classList.remove('drag-over');
            if (!draggingGroup || draggingGroup === id) return;
            groupOrder = savePrefabGroupOrder(reorderPrefabGroups(gs, draggingGroup, id));
            draggingGroup = null;
            buildPills();
            list();
          };
          head.ondragend = () => { draggingGroup = null; head.classList.remove('drag-over'); };
          const upBtn = make('button', { type: 'button', className: 'prefab-group-move', textContent: '↑', disabled: !canUp, title: `Move ${label} up` });
          upBtn.setAttribute('aria-label', `Move ${label} up`);
          upBtn.onclick = (e) => {
            e.stopPropagation();
            groupOrder = savePrefabGroupOrder(movePrefabGroup(gs, id, -1));
            buildPills();
            list();
          };
          const downBtn = make('button', { type: 'button', className: 'prefab-group-move', textContent: '↓', disabled: !canDown, title: `Move ${label} down` });
          downBtn.setAttribute('aria-label', `Move ${label} down`);
          downBtn.onclick = (e) => {
            e.stopPropagation();
            groupOrder = savePrefabGroupOrder(movePrefabGroup(gs, id, 1));
            buildPills();
            list();
          };
          head.append(make('div', { className: 'prefab-group-reorder' }, upBtn, downBtn));
        }
        return { head, isCollapsed };
      };
      const recent = !q.length && !group ? recentPrefabs(8).filter(offered).slice(0, 4) : [];
      if (recent.length) {
        const { head, isCollapsed } = makeSectionHead('__recent__', 'Recently used', recent.length);
        out.push(head);
        if (!isCollapsed) out.push(...recent.map(card));
      }
      const populatedGroups = gs.map(([g, label]) => [g, label, found.filter((p) => p.group === g)]).filter(([, , items]) => items.length > 0);
      for (let i = 0; i < populatedGroups.length; i++) {
        const [g, label, items] = populatedGroups[i];
        const { head, isCollapsed } = makeSectionHead(g, label, items.length, {
          reorderable: populatedGroups.length > 1,
          canUp: i > 0,
          canDown: i < populatedGroups.length - 1,
        });
        out.push(head);
        if (!isCollapsed) out.push(...items.map(card));
      }
      grid.replaceChildren(...out);
      const keep = active && found.find((p) => p.id === active.id);
      show(keep || recent[0] || found[0] || null);
    }
    const move = (d) => {
      const cardsEl = [...grid.querySelectorAll('.prefab-card')];
      const at = cardsEl.findIndex((c) => c.dataset.id === active?.id);
      const next = cardsEl[Math.max(0, Math.min(cardsEl.length - 1, at + d))];
      const all = visibleCards();
      if (next) { show(all.find((p) => p.id === next.dataset.id)); next.scrollIntoView({ block: 'nearest' }); }
    };
    search.addEventListener('input', list);
    search.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter' && active) { e.preventDefault(); go(active); }
    });
    apply.onclick = () => go(active);
    cancel.onclick = close.onclick = () => finish(null);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    buildPills();
    list();
    dialog.showModal();
    focusPrefabSearch(search, dialog);
  });
}

export function askReinstallPack(pack) {
  if (!pack) return Promise.resolve(false);
  return new Promise((resolve) => {
    const { dialog, body, error, cancel, apply } = shell(`Install ${pack.label}?`, 'Install & edit');
    dialog.classList.add('prefab-reinstall-dialog');
    const msg = make('p', { textContent: `This figure uses the ${pack.label} pack, which is not installed on this device. Figures already on pages keep showing; installing the pack lets you edit it.` });
    const progress = make('div', { className: 'prefab-pack-progress', hidden: true });
    body.append(msg, progress);
    packSizes().then((s) => {
      const sz = formatSize(s?.[pack.id] || 0);
      if (sz && dialog.isConnected) msg.textContent = `This figure uses the ${pack.label} pack (${sz}), which is not installed on this device. Figures already on pages keep showing; installing the pack lets you edit it.`;
    }).catch(() => {});
    apply.replaceChildren(icon('cloud'), ' Install & edit');
    const finish = (ok) => { dialog.close(); dialog.remove(); resolve(ok); };
    cancel.onclick = () => finish(false);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    apply.onclick = async () => {
      apply.disabled = cancel.disabled = true;
      error.textContent = '';
      progress.hidden = false;
      const showP = (p) => {
        const pct = Number.isFinite(p?.fraction) ? Math.max(0, Math.min(100, Math.round(p.fraction * 100))) : null;
        const bar = make('div', { className: 'prefab-progress-bar' }, make('span', { style: pct != null ? `width:${pct}%` : 'width:35%' }));
        if (pct != null) bar.classList.add('known');
        progress.replaceChildren(make('div', { className: 'prefab-progress-text', textContent: p?.text || `Installing ${pack.label}…` }), bar);
      };
      showP({ fraction: 0, text: `Installing ${pack.label}…` });
      try {
        await installPack(pack.id, showP);
        finish(true);
      } catch (e) {
        error.textContent = e.message || 'Could not install pack.';
        progress.hidden = true;
        apply.disabled = cancel.disabled = false;
      }
    };
    dialog.showModal();
    apply.focus();
  });
}

export { jsonErrorAt } from './json-code.js';

export function editPrefab({ spec, editing = false } = {}) {
  ensurePrefabUiStyles();
  return new Promise((resolve) => {
    const unwrapped = unwrapPrefabPayload(spec);
    const baseSpec = unwrapped?.spec || spec || {};
    const initialAnim = unwrapped?.animation || { ...DEFAULT_ANIMATION_OPTIONS };
    const { dialog, body, error, cancel, apply } = shell(editing ? `Edit ${prefabName(baseSpec).toLowerCase()}` : `Insert ${prefabName(baseSpec).toLowerCase()}`, editing ? 'Apply' : 'Insert');
    const { title = '', blank = false, animation: _ignoredAnim, animated: _ignoredAnimated, ...data } = baseSpec;
    const titleInput = make('input', { type: 'text', value: title, placeholder: 'Title (optional)' });
    titleInput.setAttribute('aria-label', 'Title');
    const blankInput = make('input', { type: 'checkbox', checked: Boolean(blank) });
    const animatedInput = make('input', { type: 'checkbox', className: 'prefab-animated-toggle', checked: Boolean(initialAnim.enabled) });
    const reduced = prefersReducedMotion();
    const animHint = make('span', {
      className: 'prefab-anim-hint',
      textContent: reduced
        ? 'Reduced motion is active on this device — renders statically here and in .noteful/PDF exports.'
        : 'Off by default for legacy compatibility; .noteful & PDF exports always keep a crisp static frame.',
    });
    const text = make('textarea', { className: 'prefab-data', spellcheck: false, rows: 12, value: JSON.stringify(data, null, 2) });
    text.setAttribute('aria-label', 'Data (JSON)');
    text.wrap = 'off';
    const code = codeBox(text);
    const preview = make('div', { className: 'compound-preview-box' });
    const previewParamsHost = make('div', { className: 'nc-prefab-preview-params' });
    let previewParamStrip = null;

    function sourceForParamSuggestion() {
      try {
        const parsed = JSON.parse(text.value || '{}');
        if (typeof parsed.rCode === 'string' && parsed.rCode.trim()) return parsed.rCode;
        if (Array.isArray(parsed.lines)) return parsed.lines.join('\n');
        if (Array.isArray(parsed.functions)) {
          return parsed.functions.map((f) => (typeof f === 'string' ? f : f?.expr || '')).filter(Boolean).join('\n');
        }
        return text.value || '';
      } catch {
        return text.value || '';
      }
    }

    const suggestLang = baseSpec.type === 'r_figure' ? 'r' : baseSpec.type === 'live-math' ? 'live-math' : 'auto';
    const paramEditor = buildParamEditorSection(document, {
      params: extractSpecParams(baseSpec),
      getSource: sourceForParamSuggestion,
      lang: suggestLang,
      onChange: (nextParams) => {
        try {
          const parsed = JSON.parse(text.value || '{}');
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            if (nextParams.length) parsed.params = nextParams;
            else delete parsed.params;
            text.value = JSON.stringify(parsed, null, 2);
            refresh();
          }
        } catch { /* wait until JSON is valid */ }
      },
    });
    const paramsDetails = make('details', { className: 'prefab-help', open: extractSpecParams(baseSpec).length > 0 },
      make('summary', { textContent: 'Parameters (sliders & fields)' }),
      paramEditor?.el || '');

    body.append(
      make('label', { className: 'prefab-title' }, 'Title ', titleInput),
      make('label', {}, blankInput, ' Empty, for students to fill in'),
      make('div', { className: 'prefab-anim-row' }, make('label', {}, animatedInput, ' Animated'), animHint),
      paramsDetails,
      make('details', { className: 'prefab-help', open: !editing }, make('summary', { textContent: 'Data' }),
        make('p', { textContent: 'Change the values, labels and ranges below; the preview follows. Lists: bins (histogram, bar chart), processes with segments run, ready or blocked (process states), rows with intervals (CPU timeline), nodes and edges (tree), functions, points and areas (exam plot).' }),
        code.box),
      preview,
      previewParamsHost);
    let value = null;
    const paramRunner = createParamRunner({
      delayMs: 30,
      render: (nextValues) => {
        if (!value) return null;
        const liveSpec = applyParamValuesToSpec(value, nextValues);
        const out = prefabSvg(liveSpec);
        if (!out) return null;
        const box = previewOf(out.svg);
        box.dataset.ncPrefabAnimated = String(isPrefabAnimated(liveSpec, { reducedMotion: reduced }));
        preview.replaceChildren(box);
        return liveSpec;
      },
    });
    function read() {
      const parsed = JSON.parse(text.value || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('The data must be one JSON object, in braces.');
      const next = { ...parsed, type: parsed.type || data.type, title: titleInput.value.trim(), blank: blankInput.checked };
      if (animatedInput.checked || initialAnim.enabled || baseSpec.animation !== undefined) {
        next.animation = { ...initialAnim, enabled: animatedInput.checked };
      }
      return next;
    }
    function refresh() {
      try {
        value = read();
        const out = prefabSvg(value);
        if (!out) throw Error('Nothing to draw: check the lists in the data.');
        const box = previewOf(out.svg);
        box.dataset.ncPrefabAnimated = String(isPrefabAnimated(value, { reducedMotion: reduced }));
        preview.replaceChildren(box);
        if (previewParamStrip) { previewParamStrip.destroy(); previewParamStrip = null; }
        previewParamsHost.replaceChildren();
        if (extractSpecParams(value).length > 0) {
          previewParamStrip = mountPrefabParamControls(previewParamsHost, value, {
            onChange: (nextValues) => { paramRunner.schedule(nextValues); },
            onKeep: (nextValues) => {
              const updated = applyParamValuesToSpec(value, nextValues);
              const { title: _t, blank: _b, animation: _a, animated: _an, ...rest } = updated;
              text.value = JSON.stringify(rest, null, 2);
              paramEditor?.setParams(extractSpecParams(updated));
              refresh();
            },
            onReset: (nextValues) => { paramRunner.schedule(nextValues); },
          });
        }
        error.textContent = '';
        apply.disabled = false;
      } catch (e) {
        if (e instanceof SyntaxError) {
          const at = jsonErrorAt(text.value, e);
          code.mark(at.line);
          error.replaceChildren(at.line ? make('button', { type: 'button', className: 'json-goto', title: 'Go to the error', textContent: `Line ${at.line}, column ${at.column}`, onclick: () => code.go(at.index) }) : '', ` ${at.line ? '' : 'Data: '}${at.message}.`);
        } else { code.mark(null); error.textContent = e.message; }
        apply.disabled = true;
        return;
      }
      code.mark(null);
    }
    for (const el of [titleInput, blankInput, animatedInput, text]) el.addEventListener('input', refresh);
    animatedInput.addEventListener('change', refresh);
    refresh();
    const finish = (result) => {
      paramRunner.cancel();
      previewParamStrip?.destroy();
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    cancel.onclick = () => finish(null);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    apply.onclick = () => { if (!apply.disabled) finish(value); };
    dialog.showModal();
    titleInput.focus();
  });
}

export function openPrefabMigrationDialog(host = {}) {
  ensurePrefabUiStyles();
  return new Promise((resolve) => {
    const readItems = () => {
      if (typeof host?.getItems === 'function') return host.getItems() || [];
      return Array.isArray(host?.items) ? host.items : [];
    };
    const initialItems = readItems();
    const initialPlan = inspectMigrationPlan(initialItems);
    const { dialog, body, error, cancel, apply } = shell('Migrate prefabs to v2', initialPlan.legacyCount ? `Upgrade ${initialPlan.legacyCount} prefab${initialPlan.legacyCount === 1 ? '' : 's'}` : 'Up to date');
    dialog.classList.add('nc-prefab-migration-dialog');
    cancel.textContent = 'Close';

    const stats = make('div', { className: 'nc-prefab-mig-stats' });
    const listBox = make('div', { className: 'nc-prefab-mig-list' });
    const keepStaticInput = make('input', { type: 'checkbox', checked: true });
    const keepStaticRow = make('label', { className: 'prefab-anim-row' }, keepStaticInput, ' Keep animations off for upgraded legacy prefabs');
    const summaryText = make('p', { className: 'muted' });
    const rollbackBtn = make('button', { type: 'button', textContent: 'Rollback', hidden: true });
    apply.before(rollbackBtn);

    let lastResult = null;
    let preSnapshot = null;

    function renderPlan(items) {
      const plan = inspectMigrationPlan(items);
      stats.replaceChildren(
        make('div', { className: 'nc-prefab-mig-stat' }, make('strong', { textContent: String(plan.legacyCount) }), make('span', { textContent: 'Legacy (v1)' })),
        make('div', { className: 'nc-prefab-mig-stat' }, make('strong', { textContent: String(plan.currentCount) }), make('span', { textContent: 'Current (v2)' })),
        make('div', { className: 'nc-prefab-mig-stat' }, make('strong', { textContent: String(plan.unsupportedCount) }), make('span', { textContent: 'Skipped / other' })),
      );
      if (!plan.total) {
        summaryText.textContent = 'No prefabs found in this document.';
        listBox.hidden = true;
      } else if (plan.legacyCount === 0) {
        summaryText.textContent = `All ${plan.currentCount} recognized prefab${plan.currentCount === 1 ? '' : 's'} already include self-describing v2 metadata.`;
        listBox.hidden = true;
      } else {
        summaryText.textContent = `Upgrading embeds self-describing v2 interpreter metadata in SVG/PNG payloads without changing the static graphic.`;
        listBox.hidden = false;
        listBox.replaceChildren(...plan.items.filter((it) => it.status === 'legacy').map((it) =>
          make('div', { className: 'nc-prefab-mig-row' },
            make('span', { textContent: `${it.kind}${it.page != null ? ` · page ${Number(it.page) + 1}` : ''}${it.id ? ` (${it.id})` : ''}` }),
            make('span', { className: 'nc-prefab-mig-badge', textContent: it.animated ? 'v1 · animated' : 'v1 · static' }),
          )));
      }
      apply.disabled = plan.legacyCount === 0;
      apply.textContent = plan.legacyCount ? `Upgrade ${plan.legacyCount} prefab${plan.legacyCount === 1 ? '' : 's'}` : 'Up to date';
    }

    body.append(summaryText, stats, listBox, keepStaticRow);
    renderPlan(initialItems);

    const finish = (res) => { dialog.close(); dialog.remove(); resolve(res); };
    cancel.onclick = () => finish(lastResult);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(lastResult); });

    apply.onclick = async () => {
      try {
        error.textContent = '';
        const items = readItems();
        preSnapshot = items;
        const result = migrateDocumentPrefabs(items, {
          defaultAnimated: !keepStaticInput.checked,
          preserveBackup: true,
        });
        await host?.applyItems?.(result.items, result);
        lastResult = result;
        rollbackBtn.hidden = result.migratedCount === 0 || !result.backups.length;
        renderPlan(result.items);
        const msg = `Upgraded ${result.migratedCount} prefab${result.migratedCount === 1 ? '' : 's'} to v2.`;
        error.textContent = msg;
        host?.onStatus?.(msg);
      } catch (e) {
        error.textContent = e?.message || 'Migration failed.';
      }
    };

    rollbackBtn.onclick = async () => {
      if (!lastResult?.backups?.length || !preSnapshot) return;
      try {
        const restored = preSnapshot.slice();
        for (const b of lastResult.backups) {
          if (b.index >= 0 && b.index < restored.length) restored[b.index] = b.snapshot;
        }
        await host?.applyItems?.(restored, { rolledBack: true, restoredCount: lastResult.backups.length });
        const restoredCount = lastResult.backups.length;
        lastResult = { migratedCount: 0, skippedCount: restored.length, items: restored, backups: [], rolledBack: true };
        rollbackBtn.hidden = true;
        renderPlan(restored);
        const msg = `Rolled back ${restoredCount} prefab${restoredCount === 1 ? '' : 's'} to pre-migration state.`;
        error.textContent = msg;
        host?.onStatus?.(msg);
      } catch (e) {
        error.textContent = e?.message || 'Rollback failed.';
      }
    };

    dialog.showModal();
    (apply.disabled ? cancel : apply).focus();
  });
}

export async function prefabPng(spec, size, scale = 2) {
  let out = prefabSvg(spec);
  if (!out && spec) {
    await ensureModuleLoaded(spec).catch(() => {});
    out = prefabSvg(spec);
  }
  if (!out) throw Error(missingPackMessage(spec) || 'Nothing to draw.');
  const MAX_DIM = 1600;
  const rawW = Math.max(1, Math.round(size[0] * scale));
  const rawH = Math.max(1, Math.round(size[1] * scale));
  const clamp = Math.min(1, MAX_DIM / Math.max(rawW, rawH));
  const targetW = Math.max(1, Math.round(rawW * clamp));
  const targetH = Math.max(1, Math.round(rawH * clamp));
  const img = new Image();
  // Always strip animations before rasterizing so .noteful and PDF exports get a crisp static frame.
  let svg = stripAnimationForStaticExport(out.svg);
  const rootMatch = svg.match(/<svg\b[^>]*>/);
  if (rootMatch) {
    let root = rootMatch[0];
    if (!/\sxmlns=/i.test(root)) {
      root = root.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (!/\sfont-family=/.test(root)) {
      root = root.replace('<svg', '<svg font-family="Helvetica, Arial, sans-serif"');
    }
    if (!/\sviewBox=/i.test(root) && out.width && out.height) {
      root = root.replace('<svg', `<svg viewBox="0 0 ${out.width} ${out.height}"`);
    }
    if (!/\spreserveAspectRatio=/i.test(root)) {
      root = root.replace('<svg', '<svg preserveAspectRatio="xMidYMid meet"');
    }
    root = root.replace(/\swidth="[^"]*"/i, '').replace(/\sheight="[^"]*"/i, '');
    root = root.replace('<svg', `<svg width="${targetW}" height="${targetH}"`);
    svg = svg.replace(rootMatch[0], root);
  }
  let blobUrl = '';
  try {
    if (typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
      blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      await imageReady(img, blobUrl);
    } else {
      await imageReady(img, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    }
  } catch {
    await imageReady(img, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  } finally {
    if (blobUrl) try { URL.revokeObjectURL(blobUrl); } catch {}
  }
  const canvas = document.createElement('canvas');
  try {
    canvas.width = targetW;
    canvas.height = targetH;
    const context = canvas.getContext('2d');
    if (!context) throw Error('Could not draw the prefab.');
    if (!out.transparent) {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngWithMetaBase64 = (pngDataUrl) => {
      const rawB64 = pngDataUrl.split(',')[1];
      if (!rawB64 || !spec || typeof spec !== 'object') return rawB64;
      try {
        const bin = atob(rawB64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const embedded = embedPrefabMetaInPng(bytes, wrapPrefabPayload(spec));
        if (!embedded) return rawB64;
        let outBin = '';
        for (let i = 0; i < embedded.length; i += 0x8000) {
          outBin += String.fromCharCode(...embedded.subarray(i, i + 0x8000));
        }
        return btoa(outBin);
      } catch {
        return rawB64;
      }
    };
    let webp = canvas.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp;base64,') && webp.length > 550_000) {
      webp = canvas.toDataURL('image/webp', 0.72);
    }
    if (webp.startsWith('data:image/webp;base64,')) {
      const png = canvas.toDataURL('image/png');
      if (!png.startsWith('data:image/png;base64,') || webp.length < png.length * 0.9) {
        return { base64: webp.split(',')[1], mime: 'image/webp' };
      }
      return { base64: pngWithMetaBase64(png), mime: 'image/png' };
    }
    const url = canvas.toDataURL('image/png');
    if (!url.startsWith('data:image/png;base64,')) throw Error('This prefab is too large for this device.');
    return { base64: pngWithMetaBase64(url), mime: 'image/png' };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function prefabAspect(spec) {
  const out = prefabSvg(spec);
  return out?.width && out?.height ? out.height / out.width : 0.5;
}

export function prefabItems(box, spec, png, { layer = 0, id = `p${Date.now().toString(36)}` } = {}) {
  const [x, y, w, h] = box;
  const sticky = spec?.type === 'stickynote';
  const frame = { points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], width: 0.5, rgba: sticky ? [0, 0, 0, 0] : [0.8, 0.84, 0.9, 1], tool: 0, layer, shape: { kind: 'rectangle', start: [x, y], end: [x + w, y + h] }, part: { id, kind: 'prefab', spec: JSON.stringify(stamp(spec)) } };
  const picture = { base64: png.base64, mime: png.mime, bounds: [x, y, w, h], layer, part: { id, kind: 'prefab' } };
  return { lines: [frame], images: [picture] };
}
