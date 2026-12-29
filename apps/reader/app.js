import { bindFuzzySearch } from "./fuzzy-search.js";
import { touchGestures, palmPointer, setupTouchCalibration } from "./touch.js";
import { quickColours } from "./palette-order.js";
import { followPoint, smoothStroke, pressureRadii, runOutline, nextPressureBase, LARGE_STROKE } from "./stroke-smoothing.js";
import { liveCanvasLayout, liveCanvasCovers, liveCanvasContainsPoint, drawPressureInkOnCanvas } from "./live-ink.js";
import { batterySaver } from "./battery-saver.js";
import { textLines, selectedText } from "./text-layer.js";
import { readingOrder, nearestWord, bandsFor, bandLine, distanceTo } from "./text-highlight.js";
import { createTouchPdfSelection } from "./pdf-touch-select.js";
import { momentum, VelocityTracker } from "./momentum.js";
import { fractionalScroller } from "./smooth-scroll.js";
import { sendIn } from "./send-in.js";
import {
  prepareDocument,
  readImage,
  imageBounds,
  centredAt,
  fileKind,
} from "./media-import.js";
import { htmlViewer } from "./html-view.js";
import { clearSvgImageCache, externalizeSvgDataImages, isSvgImageDecoded, markSvgImageDecoded } from "./svg-image-cache.js";
import { textViewer, isMarkdownName, isDiagramName, isTypstName, zoomControl, MARKDOWN_PREVIEW_RATES } from "./text-view.js";
import { typstCoverDataUrl } from "./typst-sync.js";
import { buildTypstRecompilePlan, typstOverlayFileName } from "./typst-overlay.js";
import { isRScriptName, decodeText } from "./text-types.js";
import { textStudy } from "./text-study.js";
import { textFind } from "./text-find.js";
import { groupStore, groupPanel, localMember, webMember } from "./groups.js";
import { webViewer, normalizeLink, linkTitle } from "./web-view.js";
import { cloudSaveController } from "./cloud-save.js";
import { driveBrowser } from "./drive-browser.js";
import { parseGoogleDocLink, isGoogleDocLink, downloadGoogleDocViaDrive } from "./google-doc-link.js";
import { dropboxBrowser } from "./dropbox-browser.js";
import { moodleBrowser } from "./moodle-browser.js";
import { githubBrowser, webdavBrowser, setupCloudGuideDialog } from "./cloud-collab.js";
import { Library, entryTitle, desktopFile, takeDesktopBuffer } from "./library.js";
import { homeScreen, shouldSkipCoverFile, isTinyCoverSize } from "./home.js";
import { isNotebookCover } from "./note-cover.js";
import { archiveBrowser } from "./archive-browser.js";
import { archiveView } from "./archive-view.js";
import { resizablePanels } from "./panel-resize.js";
import { installMarquee } from "./marquee.js";
import { archiveFormat, unsupportedMessage, readArchive, looksLikeGoodnotes, notebookTitle, notebooksIn, extractEntry, packFolder } from "./archive.js";
import { createDownloadQueue } from "./download-queue.js";
import { queueWindow } from "./queue-controls.js";
import { commandPalette } from "./command-palette.js";
import { findController, noteFingerprint } from "./find.js";
import { rememberFingerprint } from "./content-search.js";
import { studyController, ankiDecks, studyGroups } from "./study.js";
import { allQuizzes } from "./all-quizzes.js";
import { updateNotice } from "./updates.js";
import { scratchpad } from "./scratchpad.js";
import { dictation } from "./dictate.js";
import { installNativeHoverBridge } from "./native-hover.js";
import { setupInstructions, documentScope, carryInstructions } from "./notebook-instructions.js";
import { chatController } from "./chat.js";
import { themeController, savedTheme } from "./theme.js";
import { themeDialog } from "./theme-dialog.js";
import { KOFI_URL, setupWizard, autoOpen as autoOpenSetup, isPhoneOrTablet } from "./setup-wizard.js";
import { chooseOpener, setOpenSetupModules, setReopenWith, reopenWith, notInstalledMenu, moduleState } from "./open-with-ui.js";
import { readPosition, savePosition, restoredScrollTop } from "./reading-position.js";
import { createNavigationTools, restoreViewportScroll } from "./navigation-tools.js";
import { euroOfficeMode, openOnceWith } from "./open-with.js";
import { officeModule, setOfficeOpener } from "./office-module.js";
import { officeViewer } from "./office-view.js";
import { sharedAI as setupAI, isIOSDevice } from "./local-ai.js";
import { getAiFile } from "./rich-text.js";
import { quizController } from "./quiz.js";
import { jobChip } from "./jobs.js";
import { floatingWindow } from "./floating.js";
import { pageExporter } from "./page-export.js";
import { odtExportController } from "./odt-export.js";
import { versionChooser, carryStudy, mergeStudy } from "./versions.js";
import { receiveNativeFiles } from "./import.js";
import { SelectionController } from "./selection.js";
import { regionSweep, matrix as itemMatrix, point as mapPoint } from "./selection-geometry.js";
import { ChromeState, highlightPoints } from "./chrome-state.js";
import { download } from "./download.js";
import { lagLog } from "./lag-log.js";
import { createDebugOverlay } from "./debug-overlay.js";
import { imageReady } from "./image-ready.js";
import { chooseNfeditExport } from "./nfedit-export.js";
import { saveDocumentInPlace } from "./save-target.js";
import { zipFiles } from "./zip.js";
import { enhanceSelects, refreshSelects } from "./select.js";
import { decorateIcons, icon } from "./icons.js";
import { qualitySettings } from "./quality.js";
import { PdfBackgrounds, backgroundPlacement, openPdf, copyCanvas } from "./pdf-background.js";
import { PRESETS, SPACE, UNITS_PER_POINT, insertAt, unitsToMm, mmToUnits } from "./insert-pages.js";
import {
  identityTransform,
  normalizeTransform,
  isIdentityTransform,
  effectiveScaleMode,
  pageWidthMultiplier,
  transformedPageSize,
  sourceToDisplayPoint,
  displayToSourcePoint,
  pdfSlices,
  mapEraserHits,
  detectWhitespaceGaps,
  snapSplitY,
  computeSmartCrop,
  computeBatchSmartCrop,
  renderTransformedCanvas,
  createTransformStore,
} from "./page-transforms.js";
import { CANVAS_START_UNITS, NEW_DOC_PRESETS, PAPER_TEMPLATES, PAPER_COLORS, findPaperColor, computePaperSize, buildPaperPdf, staffPaperPreview, isStaffTemplate } from "./paper-template.js";
import { handwritingConverter } from "./convert.js";
import { examController } from "./exam.js";
import { cheatsheetController } from "./cheatsheet.js";
import { batchNotesController } from "./batch-notes.js";
import { expandController } from "./expand.js";
import { agentConnector, bridgeConnector } from "./agents.js";
import { renderAgentBridgeCard } from "./agent-connect-ui.js";
import { sharedRemoteRuntime } from "./agent-bridge-client.js";
import { AudioController } from "./audio.js";
import { addedAudio, AUDIO_TYPES, clock } from "./recorder.js";
import { audioTimestamp, markdownAudioFollow, parseAudioTimestamp } from "./markdown-audio.js";
import { TranscriptController } from "./transcript.js";
import { AudioProcessing } from "./audio-processing.js";

const writingRoom = createTransformStore();
const wrUndoTimeline = [];
const wrRedoTimeline = [];
let splitPreview = null;
import { connectEngine } from "./engine-start.js";
import { applyDrawPatch, placeDrawnItem } from "./draw-patch.js";
import { tapeStripes, stripeTapes } from "./tape-stripes.js";
import { indexTimedInk } from "./ink-timeline.js";
import { shapePoints, CLOSED_SHAPES } from "./shapes.js";
import { recognizeShape } from "./shape-recognize.js";
import { typesetMath } from "./math-boxes.js";
import { textBoxController, holdInk, letGo, keepHeld, boxText, hexColor } from "./text-box.js";
import { pdfEditController } from "./pdf-edit.js";
import { PREFABS, prefabName, recentPrefabs } from "./prefabs.js";
import { syncStickyNotes, stickyAt } from "./sticky-notes.js";
import { createMathBar } from "./math/math-bar.js";
import { openContextMenu, closeContextMenu } from "./context-menu.js";
import { MAX_ROWS as TABLE_MAX_ROWS, MAX_COLUMNS as TABLE_MAX_COLUMNS } from "./table.js";
import { audioTrim } from "./audio-trim.js";
import { globalAudioController } from "./global-audio.js";
import { androidUpdates } from "./android-updates.js";
import { tabStrip, tabForDigit } from "./tab-strip.js";
import { NavHistory, mouseNavDirection, keyNavDirection } from "./nav-history.js";
import { sortable } from "./reorder.js";
import { quickMenu } from "./quick-menu.js";
import { autosaveController } from "./autosave.js";
import { penButtonDetector, loadPenProfile } from "./pen-button.js";
import { sharedAI } from "./local-ai.js";
import { runAI, smallSetting } from "./small-model.js";
import { installModalDialogs, isTouchKeyboardHost } from "./modal-dialogs.js";
import { chineseField, imeMenuOpen, openSettings as openZhSettings } from "./chinese/ime.js";
import { configureRuby, noteOpened as zhNoteOpened, rubySvg, rubyForExport, wireRubyControls } from "./chinese/ruby.js";
import { configureZh, installZhContext, pageZhLongPress, pageZhSelection, hasHan, svgHit, lookUp as zhLookUp, lookUpTyped } from "./chinese/zh-menu.js";
import { extractPinyinTokens } from "./chinese/pinyin-grab.js";
import { installZhSelection, openTranslation, showBar as showZhBar } from "./chinese/zh-select.js";
import { buildPdfActionRow } from "./pdf-actions.js";
import { createReadingViews } from "./reading-views.js";
import { embedChineseFont } from "./chinese/fonts.js";
import { pageDialogs } from "./page-dialogs.js";
import { studyImport } from "./study-import.js";
import { penSetup } from "./pen-setup.js";
import { pencilShortcut } from "./pencil-shortcut.js";
import { penHoverAndTips } from "./pen-hover.js";
import { figureInserts } from "./figures.js";
import { itemClipboard } from "./item-clipboard.js";
import { itemMenus } from "./item-menus.js";
import { mediaOpener } from "./media-open.js";
import { stepStrokeWidth, toolWidths } from "./tool-widths.js";
import { layerPanelController } from "./layer-panel.js";
import { pageThumbnails } from "./page-thumbnails.js";
import { pdfDetail } from "./pdf-detail.js";
import { ViewCache } from "./view-cache.js";
import { createModelExplorer } from "./model-explorer.js";
import { buildProjectModel, extractPrefabsFromPages, planRename } from "./project-model.js";
import { installMotion, motion, motionScales } from "./motion.js";
import { parsePageExpr, formatPageExpr, selectionRangeForPageExpr } from "./page-expr.js";
const $ = (id) => document.getElementById(id),
  ns = "http://www.w3.org/2000/svg";
let touchPdfSelect = null;
function hideBootSplash() {
  const el = $("bootSplash");
  if (!el || el.dataset.hiding) return;
  el.dataset.hiding = "1";
  if (window.notecompleteDesktop || /Electron/i.test(navigator.userAgent)) {
    el.remove();
    $("bootSplashStyle")?.remove();
    return;
  }
  el.classList.add("done");
  setTimeout(() => { el.remove(); $("bootSplashStyle")?.remove(); }, 260);
}
if ($("bootSplashMsg")) $("bootSplashMsg").textContent = "Starting engine…";
setTimeout(hideBootSplash, 10000);
const SWATCHES = ["#1f2328", "#246bce", "#d13b2f", "#2a9d63", "#8a4fd0", "#ff9f1c", "#ffdf38", "#e3c6e6"];
installMotion();
enhanceSelects();
decorateIcons();
{
  const mk = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(Boolean)); return el; };
  const show = (m) => { $("motionToggle").setAttribute("aria-checked", String(m.on)); $("motionOn").checked = m.on; };
  show(motion.get());
  motion.onChange(show);
  $("motionScaleSlot").append(motionScales(mk));
  $("motionToggle").onclick = () => { const on = !motion.get().on; motion.set({ on }); status(on ? "Animations on." : "Animations off."); };
  $("motionOn").onchange = () => motion.set({ on: $("motionOn").checked });
  $("motionReset").onclick = () => motion.set({ pop: 1, content: 1 });
  $("motionClose").onclick = () => $("motionDialog").close();
  $("motionOpen").onclick = () => { closeMenus(); $("motionDialog").showModal(); };
}
const globalAudio = globalAudioController({ bar: $("globalAudioBar"), header: $("commandBar"), status });
const { isMp3Name, isMp4Name, openExternalVideo, openMediaFile, openRStudioTarget } = mediaOpener({
  globalAudio,
  status,
  app: {
    get groups() { return groups; },
    get home() { return home; },
    get library() { return library; },
  },
});
$("helpDonate").onclick = () => window.open(KOFI_URL, "_blank", "noopener,noreferrer");
if ($("helpGithub")) {
  $("helpGithub").onclick = () => window.open("https://github.com/Emefedez", "_blank", "noopener,noreferrer");
}
document.addEventListener("click", (event) => {
  for (const menu of document.querySelectorAll("details.menu[open]"))
    if (!menu.contains(event.target) || event.target.closest(".menu-content button"))
      menu.open = false;
});
document.addEventListener("toggle", (event) => {
  if (!event.target.matches?.("details.bar-menu") || !event.target.open) return;
  for (const menu of document.querySelectorAll("details.bar-menu[open]"))
    if (menu !== event.target) menu.open = false;
  const bar = $("commandBar");
  if (bar) {
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    document.documentElement.style.setProperty("--bar-bottom", `${Math.max(36, Math.round(bar.getBoundingClientRect().bottom / z))}px`);
  }
}, true);
document.addEventListener("pointerdown", (event) => {
  if (event.target.closest("#toolbar,.select-menu")) return;
  if (optionsPopped) { optionsPopped = false; toolOptions(); return; }
  if (!$("toolOptions").hidden && !$("toolOptions").classList.contains("inline"))
    setCompact(true);
});
let epoch = 0,
  revision = 0,
  ready = false,
  dirty = false,
  changed = false,
  editing = false,
  doc = null,
  sideFp = "",
  page = 0,
  spread = 1,
  activeFileName = "",
  activeDocKind = "",
  activeCoverKeyOverride = "",
  tool = "pan",
  activeLayer = 0,
  gesture = null,
  backgrounds = null;
let mutationPending = 0, reloadingDocument = false;
let sendInbox = null;
const busy = () => editing || mutationPending > 0;
let lastSavedTitle = null, lastSavedDirty = null;
function savedState() {
  const needsSave = !!(doc && dirty && changed);
  const title = doc ? $("title").textContent : "Home";
  if (title !== lastSavedTitle || needsSave !== lastSavedDirty) {
    lastSavedTitle = title;
    lastSavedDirty = needsSave;
    tabBar.update({ title, dirty: needsSave });
    sendInbox?.publish();
  }
  const label = needsSave ? "Unsaved changes. Click to save (Ctrl S)" : "Project saved";
  $("saveState").hidden = !doc;
  $("saveState").classList.toggle("dirty", needsSave);
  $("saveState").setAttribute("aria-label", label);
  $("saveState").title = label;
}
$("saveState").onclick = () => $("save").click();

const tabParams = new URLSearchParams(location.search);
if (!window.notecompleteTabs && tabParams.has("tab") && window.parent !== window) {
  try { window.notecompleteTabs = window.parent.notecompleteTabHost?.bridge(tabParams.get("tab")) || undefined; } catch {   }
}
if (window.parent !== window) {
  try {
    if (!window.notecompleteApp && window.parent.notecompleteApp) window.notecompleteApp = window.parent.notecompleteApp;
    if (!window.ReactNativeWebView && window.parent.ReactNativeWebView) {
      window.ReactNativeWebView = { postMessage: (message) => window.parent.ReactNativeWebView.postMessage(message) };
    }
    if (window.parent.document?.documentElement?.classList?.contains("nc-native-app")) document.documentElement.classList.add("nc-native-app");
  } catch {   }
}
const navHistory = new NavHistory();
installModalDialogs({ floatingOptions: () => ({ screen: screenArea }) });
let tabActive = true, hibernateTimer = 0, hibernated = false;
let idleRendering = null;
const tabBar = tabStrip(window.notecompleteTabs || null, {
  dirty: () => Boolean((doc || textView?.hasDocument || htmlView?.hasDocument || officeView?.hasDocument) && dirty && changed),
  beforeClose: () => collab?.beforeClose?.() ?? true,
  onCurrent: () => { if (home?.visible && (doc || sideView())) showDocument(); },
  onActiveChange: (active) => { tabActive = active; syncTabVisibility(); idleRendering?.activity(); },
  onMenu: (tab, x, y) => {
    const bridge = window.notecompleteTabs, here = tab.current && doc;
    const click = (id) => () => { const b = $(id); if (b && !b.disabled) b.click(); };
    openContextMenu(x, y, [
      !tab.current && { label: "Switch to this tab", icon: "window", run: () => bridge.activate(tab.id) },
      here && { label: "Save", icon: "save", key: "Ctrl S", run: click("save") },
      here && { label: "Export", icon: "export", submenu: [
        { label: "Print", icon: "print", run: click("printDoc") },
        { label: "PDF (every page)", icon: "pages", run: click("exportPdf") },
        { label: "NoteComplete project (.nfedit)…", icon: "save", run: click("exportProject") },
        { label: "Import, export and share…", icon: "export", run: click("exportOpen") },
      ] },
      here && { label: "Share by QR or link…", icon: "qr", run: click("shareNoteQr") },
      "-",
      { label: "New tab", icon: "plus", key: "Ctrl T", run: () => bridge.open() },
      !tabParams.has("tab") && { label: "Move to a new window", icon: "window", run: () => bridge.detach(tab.id) },
      { label: "Close tab", icon: "close", run: () => bridge.close(tab.id) },
    ], { title: tab.title });
  },
});
if (window.notecompleteTabs) {
  $("newTab").hidden = false;
  $("newTab").onclick = () => window.notecompleteTabs.open();
}
const theme = themeController({ toggle: $("themeToggle"), light: $("themeLight"), system: $("themeSystem"), more: $("themeMore"), status });
{ const themes = themeDialog({ theme, status }); $("themeMore").onclick = () => themes.open(); }
const chromeState = new ChromeState();
let panels = [],
  observer = null,
  keepObserver = null,
  visibleObserver = null,
  thumbnailObserver = null,
  scrollFrame = 0,
  zoom = "fit";
let displayQuality, zoomDetail = true, zoomRaster = false, fastLiveInk = true, multiCorePdf = true;
lagLog.start();
{
  const dialog = $("lagLogDialog");
  const show = () => {
    const text = lagLog.report();
    $("lagLogText").textContent = text.split("\n").slice(2).join("\n") || "Nothing yet.";
    $("lagLogSummary").textContent = text.split("\n")[2] || (lagLog.on ? "Recording. Nothing slow yet." : "Off.");
    $("lagLogOn").checked = lagLog.on;
  };
  $("lagLogOpen").onclick = () => { closeMenus?.(); show(); dialog.showModal(); };
  $("lagLogOn").onchange = (e) => { lagLog.set(e.target.checked); show(); status(e.target.checked ? "Lag log on: freezes are written down (View → Lag log…)." : "Lag log off."); };
  $("lagLogClear").onclick = () => { lagLog.clear(); show(); };
  $("lagLogCopy").onclick = async () => { try { await navigator.clipboard.writeText(lagLog.report()); status("Lag log copied."); } catch { status("Could not copy: use Save instead.", true); } };
  $("lagLogSave").onclick = () => download(new Blob([lagLog.report()], { type: "text/plain" }), `NoteComplete lag log ${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.txt`, "text/plain");
  $("lagLogClose").onclick = () => dialog.close();
}
const debugOverlay = createDebugOverlay({
  toggleEl: $("debugModeToggle"),
  status,
  closeMenus: () => closeMenus?.(),
});
debugOverlay.start();
function preloadMarginPx() {
  const count = Math.max(0, Math.min(20, Math.round(Number(displayQuality?.preloadPages ?? 2))));
  return count * 350;
}
function preloadMargin() {
  return `${preloadMarginPx()}px 0px`;
}
function preloadCacheSize() {
  const count = Math.max(0, Math.min(20, Math.round(Number(displayQuality?.preloadPages ?? 2))));
  return Math.max(3, Math.min(24, count + 1));
}
const KEEP_EXTRA_PX = 300;
function keepMargin() {
  return `${preloadMarginPx() + KEEP_EXTRA_PX}px 0px`;
}
function unmountPage(p) {
  p.token++;
  p.pdfMissed = false;
  p.rasterPixels = 0;
  mountedPages.delete(p);
  p.view = null;
  p.shown = null;
  p.pendingView = null;
  p.ink = null;
  p.addedInk = [];
  p.pdfReady = false;
  p.needsSelectable = false;
  clearTimeout(p.textLayerTimer);
  placeholder(p);
}
const mountedPages = new Set();
const visiblePages = new Set();
const RECENT_SVG_CHARS = 12_000_000;
const RECENT_RASTER_PIXELS = 24_000_000;
let unmountTimer = 0;
const idle = globalThis.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 1000 }) : (fn) => setTimeout(fn, 200);
function unmountSoon() {
  if (!unmountTimer) unmountTimer = idle(unmountFar);
}
function unmountFar(deadline) {
  unmountTimer = 0;
  let slots = displayQuality?.keptPages ?? 0;
  let chars = RECENT_SVG_CHARS, pixels = RECENT_RASTER_PIXELS;
  const recent = [...mountedPages].reverse()
    .filter(p => !p.visible && !p.kept && !p.near && Math.abs(p.index - page) > 1 && gesture?.panel !== p)
    .sort((a, b) => Math.abs(a.index - page) - Math.abs(b.index - page));
  let removed = false;
  for (const p of recent) {
    const size = p.shown?.svg?.length || 0;
    const cost = p.rasterPixels || 0;
    if (slots > 0 && size <= chars && cost <= pixels) {
      slots--;
      chars -= size;
      pixels -= cost;
    } else {
      if (removed && deadline && !deadline.didTimeout && deadline.timeRemaining() < 5) {
        unmountSoon();
        return;
      }
      unmountPage(p);
      removed = true;
    }
  }
}
function attachPageObserver() {
  observer?.disconnect();
  keepObserver?.disconnect();
  visibleObserver?.disconnect();
  visiblePages.clear();
  renderQueue.clear();
  if (!panels.length || hibernated) return;
  const viewport = $("viewport");
  const currentPanel = ({ target }) => {
    const panel = panels[Number(target.dataset.page)];
    return panel?.el === target ? panel : null;
  };
  visibleObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const p = currentPanel(entry);
      if (!p) continue;
      p.visible = entry.isIntersecting;
      if (p.visible) {
        visiblePages.add(p);
        renderQueue.delete(p);
        ensurePage(p, { inViewport: true });
      } else {
        visiblePages.delete(p);
        p.rasterRetried = false;
        unmountSoon();
      }
    }
    backgrounds?.recoverVisibleRasters();
  }, { root: viewport });
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const p = currentPanel(entry);
      if (!p) continue;
      p.near = entry.isIntersecting;
      if (!p.near) renderQueue.delete(p);
      else if (!p.visible && needsPage(p)) queueRender(p);
    }
  }, { root: viewport, rootMargin: preloadMargin() });
  keepObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const p = currentPanel(entry);
      if (!p) continue;
      p.kept = entry.isIntersecting;
      if (!p.kept) unmountSoon();
    }
  }, { root: viewport, rootMargin: keepMargin() });
  for (const p of panels) {
    visibleObserver.observe(p.el);
    observer.observe(p.el);
    keepObserver.observe(p.el);
  }
}
const HIBERNATE_DELAY_MS = 5000;
const isTabForeground = () => tabActive && document.visibilityState !== "hidden";
function hibernateTab() {
  hibernateTimer = 0;
  if (isTabForeground() || hibernated || !doc || !panels.length) return;
  if (collab?.active || audio?.playing || gesture || editing || busy()) return;
  hibernated = true;
  clearTimeout(selectableSettleTimer);
  selectableSettleTimer = 0;
  observer?.disconnect();
  observer = null;
  keepObserver?.disconnect();
  keepObserver = null;
  visibleObserver?.disconnect();
  visibleObserver = null;
  visiblePages.clear();
  thumbnailObserver?.disconnect();
  thumbnailObserver = null;
  renderQueue.clear();
  mountedPages.clear();
  thumbQueue.clear();
  thumbsDue.clear();
  for (const p of panels) {
    if (p.render || p.view || p.paperPreview) unmountPage(p);
    else releaseLiveCanvas(p);
  }
  backgrounds?.hibernate?.({ destroyDocs: true });
  const current = panels[page];
  const paper = current?.cachedPaper;
  const valid = paper && paper.generation === viewCache.pageGeneration(page);
  viewCache.clear();
  if (valid) paper.generation = viewCache.pageGeneration(page);
  find.hibernate?.();
  pageBottomsCache = null;
}
function wakeTab() {
  hibernated = false;
  if (!doc || !panels.length) return;
  attachPageObserver();
  if (pagesPanelShown() && !pageListDirty) observeThumbnails();
  const current = panels[page];
  if (current) ensurePage(current);
}
function syncTabVisibility() {
  if (!isTabForeground()) {
    if (!hibernated && !hibernateTimer) {
      // A quick tab switch can precede the scroll-settle timer.
      if (panels[page]) backUpCurrentPage();
      hibernateTimer = setTimeout(hibernateTab, HIBERNATE_DELAY_MS);
    }
  } else {
    clearTimeout(hibernateTimer);
    hibernateTimer = 0;
    if (hibernated) wakeTab();
    else {
      for (const p of visiblePages) ensurePage(p);
      backgrounds?.recoverVisibleRasters();
      schedulePreload();
    }
  }
}
document.addEventListener("visibilitychange", syncTabVisibility);
const renderQueue = new Set();
let renderPumping = false;
let preloadTimer = 0;
const viewCache = new ViewCache();
const needsPage = (p) => !p.render || p.pdfMissed || (
  p.view?.pdf_background && (!p.pdfReady || !p.pdfKey || !rasterPixels(p.render.querySelector(rasterSelector)))
);
function ensurePage(p, options) {
  if (needsPage(p) && !p.loading) renderPage(p, p.view, options);
}
function queueRender(p) {
  renderQueue.add(p);
  schedulePreload();
}
const viewportReady = () => visiblePages.size > 0 && [...visiblePages].every(p => p.render && !p.loading && !p.pdfMissed);
function schedulePreload() {
  if (renderPumping || preloadTimer || !renderQueue.size || hibernated || !isTabForeground()) return;
  if ([...visiblePages].some(p => p.loading)) return;
  const wait = viewportReady() ? 32 : Math.max(0, SCROLL_SETTLE_MS - (performance.now() - lastScrollAt));
  preloadTimer = setTimeout(() => {
    preloadTimer = 0;
    if (performance.now() - lastScrollAt < SCROLL_SETTLE_MS && !viewportReady()) schedulePreload();
    else void preloadPage();
  }, wait + 1);
}
async function preloadPage() {
  if (hibernated || !isTabForeground() || [...visiblePages].some(p => p.loading)) return;
  let next = null;
  for (const p of renderQueue) {
    if (panels[p.index] !== p || !p.near || !needsPage(p) || p.loading) renderQueue.delete(p);
    else if (!next || Math.abs(p.index - page) < Math.abs(next.index - page)) next = p;
  }
  if (!next) return;
  renderQueue.delete(next);
  renderPumping = true;
  try {
    await renderPage(next, next.view, { preload: true });
  } finally {
    renderPumping = false;
    schedulePreload();
  }
}
const quality = qualitySettings((value, rasterChanged, detail, preloadChanged, rasterOnZoom, fastInk, multiCore) => {
  displayQuality = value;
  zoomDetail = detail;
  zoomRaster = rasterOnZoom;
  fastLiveInk = fastInk !== false;
  multiCorePdf = multiCore !== false;
  backgrounds?.setMultiCore?.(multiCorePdf);
  backgrounds?.setMaxKept(value.rasterCachePages);
  if (value.contrast === 100 && value.brightness === 100) document.documentElement.style.removeProperty("--page-filter");
  else document.documentElement.style.setProperty("--page-filter", `contrast(${value.contrast}%) brightness(${value.brightness}%)`);
  if (preloadChanged) {
    viewCache.setMaxEntries(preloadCacheSize() * 2);
    unmountSoon();
    attachPageObserver();
  }
  if (rasterChanged) redrawPdfPages();
});
function redrawPdfPages() {
  backgrounds?.clear();
  for (const panel of panels) {
    dropDetail(panel);
    panel.token++;
    if (panel.near) renderPage(panel, panel.view);
    else if (panel.view) unmountPage(panel);
  }
}
async function reloadCurrentPage() {
  if (!doc || !panels.length) {
    if (textView?.hasDocument) { textView.rerender(); return; }
    if (htmlView?.hasDocument && typeof htmlView.rerender === "function") { htmlView.rerender(); return; }
    return;
  }
  const p = panels[page];
  if (!p) return;
  viewCache.invalidate(p.index);
  dropDetail(p);
  p.cachedPaper = null;
  p.view = null;
  p.pendingView = null;
  p.token++;
  backgrounds?.clear?.();
  clearSvgImageCache();
  await renderPage(p);
}
if ($("navReloadPage")) $("navReloadPage").onclick = () => void reloadCurrentPage();
(function watchPixelRatio() {
  let timer;
  matchMedia(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`).addEventListener("change", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (doc && zoomRaster) redrawPdfPages(); watchPixelRatio(); }, 300);
  }, { once: true });
})();
const audio = new AudioController(
  (resource) => call("audio", { resource }),
  jump,
  (...a) => {
    globalAudio.refreshExternal();
    if (markdownAudioKey) updateMarkdownAudio(true);
    else syncInk(...a);
  },
);
audio.transcript = new TranscriptController(audio);
audio.processing = new AudioProcessing(audio.audio);
audio.audio.addEventListener("ratechange", globalAudio.refreshExternal);
audio.audio.addEventListener("volumechange", globalAudio.refreshExternal);
let addedStore = null;
let markdownAudioKey = "", markdownAudioOpen = 0;
const markdownAudio = markdownAudioFollow();
const selection = new SelectionController({
  call: (op, args) => (op === "pick" ? pickWhole(args) : call(op, args)),
  removeWhole: (item) => action("drawMany", { page: item.page, replace: item.compound.items, lines: [], images: [] }),
  patch: patchItem,
  remove: (item) => action("remove", { page: item.page, itemId: item.id }),
  panel: (index) => panels[index],
  editable: () => !!doc && !busy(),
  changed: toolOptions,
  status,
  menu: (item, x, y) => itemMenu(item, x, y),
  redraw: (item, adjustment) => redrawResized(item, adjustment),
  dropTo: (item, target, start, client) => moveToPage(item, target, start, client),
  edit: (item) => editCompound(item),
});
let statusTimer = 0;
function uiZoom() {
  const z = parseFloat(document.documentElement.style.zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}
function placeStatus() {
  const z = uiZoom(), vh = innerHeight / z;
  let bottom = 0;
  for (const bar of [$("toolbar"), document.querySelector(".navigation"), document.getElementById("tabletDock")]) {
    if (!bar) continue;
    const r = bar.getBoundingClientRect();
    if (r.height && r.top / z > vh / 2) bottom = Math.max(bottom, vh - r.top / z);
  }
  $("status").style.setProperty("--above-bars", `${Math.round(bottom)}px`);
}
addEventListener("resize", () => { if ($("status").classList.contains("show")) placeStatus(); });
function status(text, error = false) {
  $("status").textContent = text;
  placeStatus();
  $("status").className = (error ? "error " : "") + (text ? "show" : "");
  clearTimeout(statusTimer);
  if (text) statusTimer = setTimeout(() => $("status").classList.remove("show"), error ? 8000 : 2800);
}
$("status").addEventListener("click", () => {
  const box = $("status"), text = box.textContent.trim();
  if (!text || !box.classList.contains("show")) return;
  const done = () => {
    box.classList.add("copied");
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => box.classList.remove("show", "copied"), 1600);
  };
  (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(done, () => {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(area);
    area.select();
    try { if (document.execCommand("copy")) done(); } finally { area.remove(); }
  });
});
$("status").addEventListener("pointerenter", () => clearTimeout(statusTimer));
$("status").addEventListener("pointerleave", () => {
  if ($("status").classList.contains("show")) statusTimer = setTimeout(() => $("status").classList.remove("show", "copied"), 1500);
});
// Resolve and open a portable NoteComplete document link (`notecomplete:open?key=...&name=...&page=...`)
// through NoteComplete's own library, without hardcoded filesystem paths.
async function openNotecompleteLink(href) {
  try {
    const raw = href.slice("notecomplete:".length);
    const [pathAndQuery, hash = ""] = raw.split("#");
    const [, query = ""] = pathAndQuery.split("?");
    const params = new URLSearchParams(query);
    const key = params.get("key") || "";
    const name = params.get("name") || "";
    const pageParam = Number(params.get("page") || 0);
    const hashMatch = hash.match(/^(?:page[=-]?|p|L)?(\d+)\b/i);
    const targetPage = pageParam > 0 ? pageParam : (hashMatch && Number(hashMatch[1]) > 0 ? Number(hashMatch[1]) : 0);

    if (doc && ((key && (key === noteEntryKey || key === docMember?.key)) || (name && (name === activeFileName || name === doc.title)))) {
      if (targetPage > 0) jump(Math.min(doc.pages, targetPage) - 1);
      return;
    }
    if (busy() || !canReplace()) return;

    let entry = key ? await library.store.get("entries", key).catch(() => null) : null;
    if (!entry && (key || name)) {
      const recent = await library.recent(500).catch(() => []);
      const lower = name.toLowerCase();
      entry = (key && recent.find((e) => e.key === key))
        || (name && recent.find((e) => e.name === name || entryTitle(e) === name))
        || (lower && recent.find((e) => (e.name || "").toLowerCase() === lower || entryTitle(e).toLowerCase() === lower))
        || null;
    }
    if (!entry) return status(`Document not found in NoteComplete: ${name || key || "unknown"}`, true);
    const file = await library.open(entry);
    if (!file) return status(`Could not open stored document: ${entry.name || name}`, true);
    await load(file);
    noteEntryKey = entry.key || "";
    activeCoverKeyOverride = entry.key || "";
    notePath = await library.pathOf(entry).catch(() => "");
    setDocMember({ key: entry.key, name: entry.name, source: entry.source || "imported", ...(notePath ? { path: notePath } : {}) });
    if (doc && targetPage > 0) jump(Math.min(doc.pages, targetPage) - 1);
  } catch (err) {
    status(err?.message || "Could not open NoteComplete link.", true);
  }
}

document.addEventListener("click", async (event) => {
  const link = event.target.closest?.("a.ink-link, a[href^='notecomplete:']");
  const href = link?.getAttribute("href") || "";
  if (href.startsWith("notecomplete:")) {
    event.preventDefault();
    if (href === "notecomplete:install") installApp();
    else if (href.startsWith("notecomplete:open")) await openNotecompleteLink(href);
    return;
  }
  if (/^file:\/\//i.test(href)) {
    event.preventDefault();
    try {
      const u = new URL(href);
      let filePath = decodeURIComponent(u.pathname);
      if (/^\/[A-Za-z]:\//.test(filePath)) filePath = filePath.slice(1);
      const pageMatch = u.hash.match(/^#(?:page[=-]?|p|L)(\d+)\b/i);
      const targetPage = pageMatch && Number(pageMatch[1]) > 0 ? Number(pageMatch[1]) : 0;
      if (doc && (filePath === notePath || filePath === docMember?.path)) {
        if (targetPage > 0) jump(Math.min(doc.pages, targetPage) - 1);
        return;
      }
      if (!window.notecompleteFiles?.readLocalNote) {
        status("Opening local file links is only available in the desktop app.", true);
        return;
      }
      if (busy() || !canReplace()) return;
      const opened = await window.notecompleteFiles.readLocalNote(filePath);
      if (!opened) return status(`File not found: ${filePath}`, true);
      const file = desktopFile(opened.bytes, opened.name);
      await load(file);
      await openedLocal(opened.path, opened.name, file);
      if (doc && targetPage > 0) jump(Math.min(doc.pages, targetPage) - 1);
    } catch (err) {
      status(err?.message || "Could not open linked file.", true);
    }
  }
}, true);
async function installApp() {
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || window.notecompleteUpdates || window.ReactNativeWebView) return status("NoteComplete is already installed here.");
  let host = null, offered = null;
  try { host = window.parent !== window ? window.parent.notecompleteTabHost : null; } catch {   }
  try { offered = await (host?.install ? host.install() : installPrompt()); } catch {   }
  if (offered === "accepted") return status("Installed. NoteComplete is on your Home Screen and in your apps.");
  if (offered === "dismissed") return;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  $("installSteps").textContent = ios
    ? "In Safari, tap Share (the square with an arrow), then Add to Home Screen."
    : /Android/.test(navigator.userAgent)
      ? "Open the browser menu (⋮), then Install app or Add to Home screen."
      : "Use the install button at the end of the address bar, or the browser menu → Install NoteComplete.";
  $("installDialog").showModal();
}
$("installOk").onclick = () => $("installDialog").close();
if ($("installApp")) {
  $("installApp").hidden = !!(window.notecompleteUpdates || window.ReactNativeWebView);
  $("installApp").onclick = () => installApp();
}
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); deferredInstall = event; });
function installPrompt() {
  if (!deferredInstall) return Promise.resolve(null);
  const event = deferredInstall;
  deferredInstall = null;
  return event.prompt().then(() => event.userChoice).then((choice) => choice.outcome);
}
let openedFromAddress = false;
async function openFromAddress() {
  const wanted = tabParams.get("open");
  if (openedFromAddress || !wanted) return;
  openedFromAddress = true;
  try {
    const url = new URL(wanted, location.href);
    if (url.origin !== location.origin) return;
    const response = await fetch(url);
    if (!response.ok) throw Error(`Could not open ${url.pathname.split("/").pop()} (${response.status}).`);
    await load(new File([await response.blob()], decodeURIComponent(url.pathname.split("/").pop())));
    if (tabParams.get("notes") === "1") {
      if ($("notesToggle").getAttribute("aria-expanded") !== "true") await $("notesToggle").onclick();
      if ($("notesPreview")?.getAttribute("aria-pressed") === "false") $("notesPreview").click();
    }
  } catch (e) { status(e.message, true); }
}
const launchedFiles = [];
const launchedHandles = new WeakMap();
let saveFileHandle = null;
window.launchQueue?.setConsumer(async (params) => {
  const files = [];
  for (const handle of params?.files || []) {
    try {
      if (handle.kind !== "directory") {
        const file = await handle.getFile();
        launchedHandles.set(file, handle);
        files.push(file);
      }
    } catch {   }
  }
  if (!files.length) return;
  launchedFiles.splice(0, launchedFiles.length, ...files);
  openLaunched();
});
async function sharedFiles() {
  history.replaceState(null, "", location.pathname);
  if (!window.caches) return [];
  const cache = await caches.open("notecomplete-shared"), files = [];
  for (const request of await cache.keys()) {
    const response = await cache.match(request);
    files.push(new File([await response.blob()], decodeURIComponent(response.headers.get("x-name") || "Shared file")));
  }
  await caches.delete("notecomplete-shared");
  return files;
}
async function openLaunched() {
  if (!ready) return;
  try {
    const desktop = await window.notecompleteFiles?.launched?.();
    if (desktop) {
      if (isMp4Name(desktop.name)) return await openExternalVideo(desktop.path, desktop.name);
      const file = desktopFile(desktop.bytes, desktop.name);
      if (/\.ncstudy$/i.test(file.name)) return importStudyFile(file, "study-pack");
      if (await openMediaFile(file, { path: desktop.path })) return;
      if (await openArchiveFile(file, { path: desktop.path })) return;
      await load(file);
      await openedLocal(desktop.path, desktop.name, file);
      sendInbox?.publish();
      sendInbox?.publishRecent();
      return await sendInbox?.take();
    }
    await sendInbox?.take();
    if (tabParams.get("shared") === "1" && !launchedFiles.length) launchedFiles.push(...await sharedFiles());
    const [file, ...rest] = launchedFiles.splice(0);
    if (!file || busy()) return;
    if (await openMediaFile(file)) return;
    if (/\.ncstudy$/i.test(file.name)) return importStudyFile(file, "study-pack");
    if (await openArchiveFile(file, { origin: "Opened file" })) return;
    if (!canReplace()) return;
    await load(file);
    if (rest.length) status(`Opened ${file.name}. Open ${rest.map((f) => f.name).join(", ")} on its own; one document per window.`);
  } catch (e) { status(e.message, true); }
}
function call(op, args = {}, transfer = null) {
  const raw = Array.isArray(transfer)
    ? transfer
    : (args.bytes instanceof ArrayBuffer || ArrayBuffer.isView(args.bytes) ? [args.bytes] : []);
  const list = [...new Set(raw.map((x) => (ArrayBuffer.isView(x) ? x.buffer : x)).filter((x) => x instanceof ArrayBuffer))];
  const answered = lagLog.call(op);
  const request = { op, page, ...args };
  viewCache.sending(op, request.page);
  const reply = engine.call(request, list);
  reply.then(answered, answered);
  return reply;
}
let collab = null, sharedText = false;
function mutate(op, args = {}) {
  if (collab?.readOnly) return Promise.reject(Error("This note is shared view-only: you can read it and follow along."));
  if (collab?.ink) return collab.submit(op, args);
  return op === "draw" ? call(op, args).then(viewAfter) : call(op, args);
}
const drawnItems = new WeakMap();
async function viewAfter(reply) {
  const drawn = reply?.drawn;
  if (!drawn) return reply;
  const p = panels[drawn.page];
  for (const base of [p?.pendingView, p?.view]) {
    const next = base && applyDrawPatch(base, drawn);
    if (next) {
      drawnItems.set(next, { id: drawn.id, drawn, base });
      return next;
    }
  }
  const view = await call("view", { page: drawn.page });
  drawnItems.set(view, { id: drawn.id });
  return view;
}
function pageView(index) {
  return viewCache.load(index, (page) => call("view", { page }));
}
const engine = connectEngine({
  onReady() {
    if (ready) return;
    ready = true;
    hideBootSplash();
    $("open").disabled = $("emptyOpen").disabled = false;
    status("Ready. Everything is processed on your device.");
    openFromAddress();
    restoreAfterUpdate().then(async (restored) => {
      if (restored) return;
      await openLaunched();
      if (!doc && !sideView() && !busy()) {
        await window.notecompleteFiles?.onLaunchPending?.(openLaunched);
      }
    });
    if (window.ReactNativeWebView && window.notecompleteTabs?.nativeReaderReady) {
      window.notecompleteTabs.nativeReaderReady(receiveNativeFile);
    } else {
      window.ReactNativeWebView?.postMessage(JSON.stringify({ type: "noteful-ready" }));
    }
  },
  onFatal: (text) => { hideBootSplash(); status(text, true); },
  onError(message) {
    ready = false;
    hideBootSplash();
    status("Engine error: " + message, true);
  },
});
const releaseSession = () => engine.release();
function canReplace() {
  return (
    !(dirty && changed) ||
    confirm("You have unsaved changes. Open another document and discard them?")
  );
}
function reset({ opening = false, keepSession = false } = {}) {
  if (!reloadingDocument) chat.resetDocument();
  instructionArchive = null;
  resizeMode = null;
  endSplitPreview();
  writingRoom.clear();
  readingViews?.reset();
  navigationTools?.reset();
  wrUndoTimeline.length = 0;
  wrRedoTimeline.length = 0;
  if (notes?.visible) {
    notes.close();
    $("notesToggle").setAttribute("aria-expanded", "false");
    $("htmlNotes").setAttribute("aria-expanded", "false");
  }
  selection.clear();
  touchPdfSelect?.clear();
  cancelGesture();
  clearPinch();
  zoom = "fit";
  freeFitWidth = 0;
  $("viewport").scrollLeft = 0;
  chromeState.reset();
  // A reload temporarily scrolls to zero while rebuilding the pages. Keep the
  // header height stable so its resize observer doesn't shift the restored page.
  if (!reloadingDocument) {
    barState.reset();
    document.body.classList.remove("bar-compact");
  }
  setCompact(false);
  clearTimeout(hibernateTimer);
  hibernateTimer = 0;
  hibernated = false;
  clearTimeout(selectableSettleTimer);
  selectableSettleTimer = 0;
  pageListDirty = false;
  lastSavedTitle = lastSavedDirty = null;
  releaseAllLiveCanvases();
  observer?.disconnect();
  keepObserver?.disconnect();
  visibleObserver?.disconnect();
  clearTimeout(preloadTimer);
  preloadTimer = 0;
  renderQueue.clear();
  for (const p of panels) if (p.render || p.paperPreview) placeholder(p);
  mountedPages.clear();
  visiblePages.clear();
  viewCache.clear();
  thumbnailObserver?.disconnect();
  thumbnailObserver = null;
  resetThumbnails();
  clearSvgImageCache();
  backgrounds?.close();
  stopRecording();
  addedStore?.clear();
  markdownAudioOpen++;
  markdownAudioKey = "";
  markdownAudio.render();
  $("audioBar").classList.remove("markdown-audio");
  $("markdownAudioFollow").hidden = true;
  $("textAudioToggle").hidden = $("textAudioMark").hidden = true;
  $("textAudioToggle").setAttribute("aria-expanded", "false");
  if (globalAudio.isExternal) globalAudio.detachExternal({ stop: false });
  audio.reset();
  find?.fastOcr?.reset?.();
  panels = [];
  doc = null;
  projectModelController?.reset?.();
  sideFp = "";
  activeFileName = "";
  activeDocKind = "";
  activeCoverKeyOverride = "";
  saveFileHandle = null;
  embeddedExam = null;
  embeddedTypst = null;
  clearTimeout(typstCoverTimer);
  typstCoverTimer = null;
  typstCoverLastKey = "";
  typstCoverLastSvg = "";
  htmlView?.close();
  textView?.close();
  textFinder?.close();
  webView?.close();
  if (officeView?.hasDocument) void officeView.close({ save: true });
  $("pages").replaceChildren();
  $("pageList").replaceChildren();
  if (!keepSession) releaseSession();
  $("editor").hidden = true;
  $("htmlView").hidden = true;
  $("textView").hidden = true;
  $("webView").hidden = true;
  if ($("officeView")) $("officeView").hidden = true;
  $("title").textContent = "Home";
  document.title = "NoteComplete";
  tabBar.update({ title: "Home", dirty: false }); sendInbox?.publish();
  dirty = changed = false;
  $("textSave").hidden = $("htmlSave").hidden = true;
  $("htmlBackToNote").hidden = $("htmlExportCopy").hidden = true;
  $("htmlNotes").hidden = false;
  converted = false;
  officeFile = null;
  sharedText = false;
  releaseImages();
  $("textEdit").hidden = false;
  $("textSave").title = SAVE_TEXT_TITLE;
  documentControls();
  if (!opening) {
    home?.show(false);
    collab?.documentChanged();
  }
}
let saveAs = null;
let converted = false;
let officeFile = null;
let convertedImages = [], convertedFolder = "", copyTarget = null;
let imageUrls = new Map(), imageDocumentPath = "";
const PICTURE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml" };
function textImageUrl(path) {
  const cache = imageUrls;
  const documentPath = imageDocumentPath, cacheKey = `${documentPath}\0${path}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  const type = PICTURE_TYPES[path.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]];
  if (!type) return null;
  const pending = (async () => {
    let bytes = convertedImages.find((image) => image.path === path)?.bytes || null;
    if (!bytes && !converted && documentPath) bytes = await window.notecompleteFiles?.readSibling?.(documentPath, path);
    return bytes && cache === imageUrls && documentPath === imageDocumentPath ? URL.createObjectURL(new Blob([bytes], { type })) : null;
  })().catch(() => null).then((url) => {
    if (!url) cache.delete(cacheKey);
    return url;
  });
  cache.set(cacheKey, pending);
  return pending;
}
function releaseImages() {
  for (const pending of imageUrls.values()) pending.then((url) => { if (url) URL.revokeObjectURL(url); });
  imageUrls = new Map();
  imageDocumentPath = "";
  convertedImages = []; convertedFolder = ""; copyTarget = null;
}
const SAVE_TEXT_TITLE = $("textSave").title;
const SAVE_EXT = { project: ".nfedit", noteful: ".noteful", markdown: ".noteful" };
function saveLabel() {
  const el = $("save");
  el.querySelector(".menu-label").textContent = saveAs ? `Save (${SAVE_EXT[saveAs]})` : "Save project (.nfedit)";
  el.title = saveAs === "noteful" || saveAs === "markdown"
    ? "Save to the Noteful file (no undo history; notes, added recordings and study sets stay on this device)."
    : "Save .nfedit project: original note, full undo history, Markdown notes, handwriting text, added recordings, quizzes, flashcards and scratchpad.";
}
function dismissRestoreOffer() {
  window.notecompleteRestore?.dismissLast?.()?.catch(() => {});
}
async function load(file, preparedDocument = null, position = null) {
  if (!ready || busy()) {
    status("Wait for the current operation to finish.", true);
    return;
  }
  if (!preparedDocument && file?.name) {
    const way = await chooseOpener(file.name);
    if (way.cancelled) {
      status("Not opened.");
      throw new DOMException("Not opened: no way to open it was chosen.", "AbortError");
    }
    if (way.opener === "euro-office") {
      try { await officeModule.open(file, { mode: way.mode }); }
      catch (e) { status("Could not open in Euro-Office: " + e.message, true); throw e; }
      return;
    }
    if (way.opener === "r-studio") {
      try {
        const code = await file.text().catch(() => "");
        await openRStudioTarget({ filePath: docMember?.path || file.path || "", title: file.name, code });
      } catch (e) {
        status("Could not open in R Commander Studio: " + e.message, true);
        throw e;
      }
      return;
    }
  }
  editing = true;
  status("Opening document…");
  try {
    const recovering = autosave.takeRecoveringKey();
    const fingerprint = recovering ? Promise.resolve(recovering) : noteFingerprint(file).catch(() => "");
    const prepared = preparedDocument || await prepareDocument(file, takeDesktopBuffer(file));
    const nextFileName = file?.name || prepared.title || "";
    const nextDocKind = prepared.kind || "";
    if (prepared.kind === "html" || prepared.kind === "text") {
      reset({ opening: true });
      activeFileName = nextFileName;
      activeDocKind = nextDocKind;
      if (prepared.converted) { convertedImages = prepared.images || []; convertedFolder = prepared.imageFolder || ""; converted = true; officeFile = file; }
      sideFp = await fingerprint;
      const sideTitle = prepared.title || file.name || "Document";
      $("title").textContent = sideTitle;
      document.title = `${sideTitle} — NoteComplete`;
      tabBar.update({ title: sideTitle, dirty: false }); sendInbox?.publish();
      if (prepared.kind === "html") { htmlView.open({ text: prepared.text, fingerprint: sideFp, name: sideTitle }); notes?.load(sideFp, { core: false }); }
      else {
        const typstFile = isTypstName(file.name);
        await textView.open({
          text: prepared.text,
          name: sideTitle,
          markdown: prepared.markdown ?? (isMarkdownName(file.name) || isDiagramName(file.name) || typstFile),
          key: file.name,
          edit: typstFile,
          split: typstFile,
        });
        if (!textView.diagram && !textView.typst && (isMarkdownName(file.name) || prepared.markdown || textView.markdown)) await openMarkdownAudio();
        textSource.forget();
        if (collab?.role !== "guest") notes?.load(sideFp, { core: false });
      }
      if (prepared.converted) {
        $("textSave").hidden = false;
        $("textSave").title = "Save a Markdown copy (Ctrl S): the original file is never changed";
      }
      showDocument();
      rememberDocument();
      documentControls();
      status(prepared.kind === "html" ? "HTML document opened." : prepared.converted ? `Opened as Markdown. Edit it if you like: Save keeps a .md copy${convertedImages.length ? " and its pictures" : ""} beside the file and never changes the original.` : "Text document opened.");
      collab?.documentChanged();
      dismissRestoreOffer();
      return;
    }
    const openedBytes = prepared.bytes?.byteLength || 0;
    const result = await call("open", {
      ...prepared,
      project: prepared.kind === "project",
      notecomplete: prepared.kind === "notecomplete",
      notebook: prepared.kind === "notebook",
      name: file?.name || "",
      page: position?.page ?? 0,
    }, preparedDocument ? null : prepared.bytes);
    reset({ opening: true, keepSession: true });
    if (launchedHandles.has(file)) saveFileHandle = launchedHandles.get(file);
    activeFileName = nextFileName;
    activeDocKind = nextDocKind;
    engine.opened(openedBytes);
    tapeMode = "note";
    tapeTaps.clear();
    find.reset(await fingerprint);
    if (collab?.role !== "guest") notes?.load(find.fingerprint);
    const token = ++epoch;
    revision++;
  projectModelController?.invalidate?.();
    doc = result;
    page = result.page;
    activeLayer =
      result.layers.find((l) => l.visible && !l.locked)?.id ??
      result.layers[0]?.id ??
      0;
    dirty = ["pdf", "image", "blank", "handwritten", "notebook"].includes(prepared.kind);
    changed = false;
    saveAs = prepared.saveAs || null;
    saveLabel();
    savedState();
    backgrounds = new PdfBackgrounds((resource) => {
      if (token !== epoch) throw Error("Document closed");
      return call("pdf", { resource });
    }, { activePage: () => page, maxKept: displayQuality?.rasterCachePages, multiCore: multiCorePdf });
    $("title").textContent = result.title || "Untitled note";
    document.title = `${$("title").textContent} — NoteComplete`;
    tabBar.update({ title: $("title").textContent, dirty: dirty && changed }); sendInbox?.publish();
    showDocument();
    pageOffset = 0;
    $("pageNumber").dataset.max = String(result.pages);
    documentControls();
    buildPages(result.page_sizes, { deferThumbnails: true, position });
    await loadWritingRoom(find.fingerprint);
    await readingViews.load(find.fingerprint);
    navigationTools?.load({
      fingerprint: find.fingerprint || currentPositionKey(),
      revision: String(result.revision || result.pages || "0"),
      pages: result.pages || 0,
      title: result.title || "",
      path: notePath || docMember?.path || "",
      key: docMember?.key || noteEntryKey || "",
    });
    updateTools(result);
    layerPanel(result.layers);
    try { await renderPage(panels[page], result); }
    finally { if (token === epoch) observeThumbnails(); }
    const incoming = (result.added_audio || []).map((a) => ({ id: a.id, name: a.name, mime: a.mime, created: a.created, blob: new Blob([a.bytes], { type: a.mime }) }));
    audio.open(result.audio || [], result.recordings || [], await addedStore.load(find.fingerprint, incoming));
    if (prepared.kind === "project" && result.study && find.fingerprint) {
      for (const kind of ["decks", "quizzes", "scratch"]) {
        const items = result.study[kind];
        if (!Array.isArray(items) || !items.length) continue;
        const key = `${kind}:${find.fingerprint}`;
        const existing = await library.store.get("settings", key).catch(() => null);
        await library.store.set("settings", key, mergeStudy(kind, existing, items)).catch(() => {});
      }
    }
    await zhNoteOpened();
    rememberDocument();
    void ensureDocumentCover({ skipExisting: true });
    find.fastOcr.kick();
    if (prepared.kind === "notebook") {
      const left = result.import_warnings || [];
      status(`${({ notability: "Notability notebook", rnote: "Rnote note", sdocx: "Samsung Notes notebook" })[result.origin?.format] || "Goodnotes notebook"} opened as a note. Save keeps it as a .nfedit project with the notebook inside.${left.length ? ` Not brought over: ${left.join("; ")}.` : ""}`, false);
    } else status("Document opened.");
    collab?.documentChanged();
    autosave.opened(recovering);
    dismissRestoreOffer();
  } catch (e) {
    status("Could not open: " + e.message, true);
    throw e;
  } finally {
    editing = false;
  }
}
async function importImages(files, { at = null, any = false } = {}) {
  if (!doc || busy()) return;
  const plain = [];
  for (const file of files) {
    const c = await pictureClip(file);
    if (c) await pasteFromPicture(c, at);
    else plain.push(file);
  }
  if (!plain.length) return;
  files = plain;
  const targetPage = at?.page ?? page,
    layer = activeLayer,
    note = epoch;
  const targetLayer = doc.layers.find((l) => l.id === layer);
  if (!targetLayer?.visible || targetLayer.locked) {
    status("Choose a visible, unlocked layer before importing an image.", true);
    return;
  }
  editing = true;
  status("Importing image…");
  try {
    for (const file of files) {
      const decoded = await readImage(file, { any });
      if (note !== epoch) return;
      const fitted = imageBounds(decoded.size, panels[targetPage].size);
      const image = {
        base64: decoded.base64,
        mime: decoded.mime,
        bounds: at?.point ? centredAt(fitted, at.point, panels[targetPage].size) : fitted,
        layer,
      };
      const result = await mutate("image", { page: targetPage, image });
      if (note !== epoch) return;
      dirty = changed = true;
      revision++;
  projectModelController?.invalidate?.();
      panels[targetPage].edits = pageEdits(panels[targetPage]) + 1;
      doc = result;
      updateTools(result);
      savedState();
      await renderPage(panels[targetPage], result);
    }
    document.querySelector("[data-tool=select]").click();
    await selection.selectId(targetPage, `image:${doc.edit_count - 1}`);
    status("Image imported. Drag or resize it with Select.");
  } catch (e) {
    status("Could not import image: " + e.message, true);
  } finally {
    editing = false;
  }
}
async function addBlankPage(after, before = false) {
  if (!doc || busy()) return;
  const size = doc.canvas ? CANVAS_START : panels[after]?.size;
  if (!size) return;
  const at = before ? after : after + 1;
  await action("insertPages", { at, pages: [{ size: [...size] }], focus: at });
}
function blankPageEntries(index, { scroll = false } = {}) {
  const resizable = !doc?.canvas && !$("resizePage").disabled;
  const onThisPage = (run) => () => { if (scroll) jump(index); else setPage(index); run(); };
  const what = doc?.canvas ? "canvas" : "blank page";
  const short = doc?.canvas ? "Canvas" : "Page";
  return [
    { pair: [
      { label: `Insert ${what} before`, short: `${short} before`, icon: "plus", run: () => addBlankPage(index, true) },
      { label: `Insert ${what} after`, short: `${short} after`, icon: "plus", run: () => addBlankPage(index) },
    ] },
    { label: "Delete page", icon: "trash", danger: true, disabled: panels.length <= 1,
      run: () => { if (!busy() && !editing) return action("deletePage", { index }); } },
    resizable && "-",
    resizable && { label: "Resize & writing room", short: "Resize", icon: "maximize", run: onThisPage(startResizeDrag) },
    !$("changePageBg")?.disabled && { label: "Change page background…", icon: "pdfBg", run: onThisPage(() => $("changePageBg").click()) },
  ].filter(Boolean);
}
function pageEndActions() {
  const row = document.createElement("div");
  row.className = "add-page-end";
  const button = document.createElement("button");
  button.type = "button";
  const canvas = !!doc?.canvas;
  button.title = canvas ? "Add another infinite canvas at the end, as a new page" : "Add a blank page at the end, the size of the last one";
  button.append(icon("plus"), Object.assign(document.createElement("span"), { textContent: canvas ? "New canvas" : "New page" }));
  button.onclick = async () => {
    if (!doc || busy()) return;
    await addBlankPage(panels.length - 1);
    status(`${doc.canvas ? "Canvas" : "Page"} added. You can undo this change.`);
  };
  row.append(button);
  if (!canvas) {
    const importButton = document.createElement("button");
    importButton.type = "button";
    importButton.append(icon("note"), "Import document…");
    importButton.title = "Import a document into this note";
    importButton.onclick = () => { if (!busy()) $("insertPdf").click(); };
    row.append(importButton);
  }
  return row;
}
function buildPages(sizes, { deferThumbnails = false, position = null } = {}) {
  const fragment = document.createDocumentFragment();
  panels = sizes.map((size, index) => {
    const el = document.createElement("article");
    el.className = "sheet";
    el.dataset.page = index;
    el.dataset.tool = tool;
    el.setAttribute("aria-label", `Page ${index + 1}`);
    el.style.aspectRatio = size.join("/");
    const p = {
      index,
      slot: doc?.page_order?.[index] ?? index,
      size,
      el,
      view: null,
      near: false,
      token: 0,
      loading: false,
      pdfReady: false,
      rasterWidth: 0,
    };
    placeholder(p);
    fragment.append(el);
    el.onpointerdown = (e) => {
      if (e.target.closest(".text-editor, .text-discard, .text-format, .page-resize-frame, .pdf-touch-sel-handle, .rv-code-actions, .rv-build-pill, .rv-review-bar")) return;
      if (palmPointer(e) || (e.pointerType === "touch" && (penInContact() || penJustWrote()))) return;
      p.audioTap = tool === "pan" && e.button === 0 ? [e.clientX, e.clientY] : null;
      const last = lastPress;
      lastPress = e.button === 0 ? { p, t: e.timeStamp, x: e.clientX, y: e.clientY } : null;
      p.doublePress = last && last.p === p && e.timeStamp - last.t < 450 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 8 ? [e.clientX, e.clientY] : null;
      if (p.doublePress) lastPress = null;
      longPress.down(e, p);
      pointerDown(e, p);
    };
    el.onpointermove = (e) => {
      if (p.audioTap && Math.hypot(e.clientX - p.audioTap[0], e.clientY - p.audioTap[1]) > 6)
        p.audioTap = null;
      if (tool === "pdfedit" && !e.buttons) pdfEdit.hover(e, p);
      pagePointer = { p, clientX: e.clientX, clientY: e.clientY };
      longPress.move(e);
      pointerMove(e);
    };
    el.onpointerup = (e) => {
      longPress.end();
      pointerUp(e);
      const d = p.doublePress;
      p.doublePress = null;
      if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 8) editTextAt(p, e);
    };
    el.onpointercancel = (e) => {
      p.audioTap = null;
      longPress.end();
      if (gesture?.id === e.pointerId || selection.active?.id === e.pointerId) cancelGesture();
    };
    el.addEventListener("pointerdown", (e) => {
      if (e.button === 2 && e.target.matches?.(".text-editor")) e.target.selectionBeforeRightClick = [e.target.selectionStart, e.target.selectionEnd];
    }, true);
    el.oncontextmenu = async (event) => {
      if (textBox.active && event.target.closest?.(".text-editor")) {
        const area = event.target.closest(".text-editor"), [a, b] = area.selectionBeforeRightClick || [0, 0];
        const chosen = area.value.slice(a, b).trim();
        area.setSelectionRange(a, b);
        if (hasHan(chosen)) { event.preventDefault(); showZhBar(chosen, { right: event.clientX, top: event.clientY, bottom: event.clientY }, area); return; }
        const at = textBox.typedAt(event.clientX, event.clientY);
        if (at && hasHan(String.fromCodePoint(at.text.codePointAt(at.index)))) {
          event.preventDefault();
          lookUpTyped(at.text, at.index, at.replace, area);
        }
        return;
      }
      event.preventDefault();
      if (!doc || editing || busy() || !p.view) return;
      const chosen = selectedText(window.getSelection());
      if (chosen) return pageZhSelection(chosen, event.clientX, event.clientY);
      if (!event.shiftKey) return pageMenu(p, point(event, p), event.clientX, event.clientY);
      const zh = hasHan(p.el.textContent) && svgHit(p.el, event.clientX, event.clientY);
      if (zh && !zh.item && await pageZhLongPress(p, event.clientX, event.clientY)) return;
      const [x, y] = point(event, p);
      try {
        const item = await call("pick", { page: p.index, x, y,
          tolerance: 8 * p.size[0] / p.el.getBoundingClientRect().width });
        if (!item || !doc || editing || busy()) return;
        if (selection.item?.page === p.index && selection.item?.id === item.id) selection.clear();
        await action("remove", { page: p.index, itemId: item.id });
        status("Element removed. Press Ctrl+Z to undo it.");
      } catch (error) { status(error.message, true); }
    };
    el.onclick = async (event) => {
      if (!p.audioTap || tool !== "pan") return;
      const [tx, ty] = point(event, p);
      const tape = [...(p.view?.tapes || [])].reverse().find(({ bounds: [bx, by, bw, bh] }) => tx >= bx && tx <= bx + bw && ty >= by && ty <= by + bh);
      if (tape) {
        p.audioTap = null;
        toggleTape(p, tape);
        return;
      }
      const sticky = stickyAt(p.render, tx, ty);
      if (sticky) {
        p.audioTap = null;
        status(sticky.toggle() ? "Sticky note see-through: tap it again to show it." : "Sticky note shown.");
        return;
      }
      if (!p.view?.timings.length && !audio.recording?.timings?.length) return;
      p.audioTap = null;
      const note = epoch, [x, y] = point(event, p);
      try {
        const directId = event.target.closest?.("[data-timed-ink]")?.dataset.item;
        const itemId = directId || await call("pickTimed", { page: p.index, x, y,
          tolerance: 8 * p.size[0] / p.el.getBoundingClientRect().width });
        if (note !== epoch || tool !== "pan") return;
        const timing = p.view?.timings.find(t => t.item_id === itemId) || audio.recording?.timings?.find(t => t.item_id === itemId);
        if (timing && await audio.seekRecording(timing.recording_id || audio.recording?.id, timing.start)) {
          refreshSelects();
          status(`Audio positioned at ${timing.start.toFixed(1)} seconds.`);
        }
      } catch (error) { status(error.message, true); }
    };
    el.onlostpointercapture = (e) => {
      if (gesture?.id === e.pointerId) cancelGesture();
      if (selection.active?.id === e.pointerId) selection.lostCapture(p);
    };
    return p;
  });
  $("pages").append(fragment);
  $("pages").append(pageEndActions());
  buildPageList(deferThumbnails);
  resize();
  // Place the viewport before observers can queue page one and its neighbours.
  const viewport = $("viewport");
  if (position && position.page === page && panels[page]) {
    const sheet = panels[page].el;
    const rect = sheet.getBoundingClientRect();
    const top = viewport.scrollTop + rect.top - viewport.getBoundingClientRect().top;
    viewport.scrollTop = restoredScrollTop(position, top, rect.height);
    sheet.classList.add("active");
    notes?.pageChanged(page);
  } else viewport.scrollTop = 0;
  attachPageObserver();
}
async function movePage(from, to) {
  if (!doc || editing || busy()) return;
  if (from < 0 || to < 0 || from >= doc.pages || to >= doc.pages || from === to) return;
  selection.clear();
  await action("movePage", { from, to, focus: to });
}
function syncPageMoveMenus() {
  const ok = !!doc && panels.length > 1;
  if ($("movePageUp")) $("movePageUp").disabled = !ok || page <= 0;
  if ($("movePageDown")) $("movePageDown").disabled = !ok || page >= panels.length - 1;
}
let pageListDirty = false;
function ensurePageItemActions(item) {
  if (!item || item.dataset.actionsReady || doc?.canvas) return;
  const panel = panels[Number(item.dataset.pageIndex)];
  const meta = item.querySelector(".page-meta");
  if (!panel || !meta) return;
  item.dataset.actionsReady = "1";
  const canReorder = panels.length > 1;
  const actions = document.createElement("div");
  actions.className = "page-actions";
  const bg = document.createElement("button");
  bg.type = "button";
  bg.className = "icon-button page-move";
  bg.title = `Change PDF background on page ${panel.index + 1}…`;
  bg.setAttribute("aria-label", `Change PDF background on page ${panel.index + 1}`);
  bg.append(icon("note"));
  bg.onclick = (e) => {
    e.stopPropagation();
    openPageBackground(String(panel.index + 1));
  };
  const importAfter = document.createElement("button");
  importAfter.type = "button";
  importAfter.className = "icon-button page-move";
  importAfter.title = `Import document after page ${panel.index + 1}…`;
  importAfter.setAttribute("aria-label", importAfter.title);
  importAfter.append(icon("import"));
  importAfter.onclick = () => openDocumentImport(panel);
  actions.append(importAfter, bg);
  if (canReorder) {
    const up = document.createElement("button");
    up.type = "button";
    up.className = "icon-button page-move";
    up.disabled = panel.index === 0;
    up.title = "Move page up";
    up.setAttribute("aria-label", `Move page ${panel.index + 1} up`);
    up.append(icon("arrowUp"));
    up.onclick = (e) => {
      e.stopPropagation();
      movePage(panel.index, panel.index - 1);
    };
    const down = document.createElement("button");
    down.type = "button";
    down.className = "icon-button page-move";
    down.disabled = panel.index === panels.length - 1;
    down.title = "Move page down";
    down.setAttribute("aria-label", `Move page ${panel.index + 1} down`);
    down.append(icon("arrowDown"));
    down.onclick = (e) => {
      e.stopPropagation();
      movePage(panel.index, panel.index + 1);
    };
    actions.append(up, down);
  }
  meta.append(actions);
}
$("pageList").addEventListener("focusin", (e) => {
  const item = e.target.closest?.(".page-item");
  if (item) ensurePageItemActions(item);
});
function buildPageList(deferThumbnails) {
  thumbnailObserver?.disconnect();
  thumbnailObserver = null;
  thumbQueue.clear();
  thumbsDue.clear();
  if (!pagesPanelShown()) {
    pageListDirty = true;
    for (const panel of panels) panel.pageButton = null;
    $("pageList").replaceChildren();
    markPage();
    return;
  }
  pageListDirty = false;
  const canReorder = panels.length > 1;
  const fragment = document.createDocumentFragment();
  for (const panel of panels) {
    const item = document.createElement("div");
    item.className = "page-item";
    item.dataset.pageIndex = String(panel.index);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "page-link";
    button.setAttribute("aria-label", `Page ${panel.index + 1}`);
    const thumb = document.createElement("span");
    thumb.className = "page-thumb";
    thumb.style.aspectRatio = panel.size.join(" / ");
    const fallback = document.createElement("span");
    fallback.className = "thumb-fallback";
    fallback.textContent = panel.index + 1;
    thumb.append(fallback);
    button.append(thumb);
    button.onclick = () => {
      jump(panel.index);
      closePagesDrawer();
    };
    const meta = document.createElement("div");
    meta.className = "page-meta";
    if (canReorder) {
      const grip = document.createElement("span");
      grip.className = "page-grip";
      grip.title = "Drag to reorder page";
      grip.append(icon("grip"));
      meta.append(grip);
    }
    const label = document.createElement("span");
    label.className = "page-label";
    label.textContent = `Page ${panel.index + 1}`;
    meta.append(label);
    item.append(button, meta);
    item.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      openContextMenu(e.clientX, e.clientY, blankPageEntries(panel.index, { scroll: true }), { title: `Page ${panel.index + 1}` });
    });
    panel.pageButton = item;
    fragment.append(item);
  }
  $("pageList").replaceChildren(fragment);
  if (!deferThumbnails) observeThumbnails();
  markPage();
}
function observeThumbnails() {
  thumbnailObserver?.disconnect();
  thumbnailObserver = null;
  thumbQueue.clear();
  if (!pagesPanelShown() || pageListDirty || !panels.length) return;
  thumbnailObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const panel = panels[entry.target.dataset.pageIndex];
        if (panel?.pageButton !== entry.target) continue;
        if (!entry.isIntersecting) thumbQueue.delete(panel);
        else {
          // Prepare controls alongside visible and soon-to-be-visible thumbnails.
          ensurePageItemActions(entry.target);
          if (!panel.thumbnailReady) queueThumbnail(panel);
        }
      }
    },
    { root: $("pagesPanel"), rootMargin: "240px 0px" },
  );
  for (const panel of panels) {
    if (!panel.pageButton) continue;
    if (panel.thumbnailReady && panel.thumbnailEdits !== pageEdits(panel)) panel.thumbnailReady = false;
    thumbnailObserver.observe(panel.pageButton);
  }
}
$("pageList").addEventListener("pointerdown", (down) => {
  if (!doc || panels.length < 2 || editing || busy()) return;
  const item = down.target.closest(".page-item");
  if (!item || down.button !== 0 || down.target.closest(".page-move")) return;
  const touch = down.pointerType === "touch" || down.pointerType === "pen";
  if (touch && !down.target.closest(".page-grip")) return;
  const container = $("pageList");
  const from = Number(item.dataset.pageIndex);
  const startY = down.clientY, pointer = down.pointerId;
  let dragging = false, grab = 0;
  const siblings = () => [...container.querySelectorAll(".page-item")];
  const move = (event) => {
    if (event.pointerId !== pointer) return;
    if (!dragging) {
      if (Math.abs(event.clientY - startY) < (touch ? 4 : 6)) return;
      dragging = true;
      grab = startY - item.getBoundingClientRect().top;
      item.classList.add("dragging");
      try { item.setPointerCapture(pointer); } catch {   }
    }
    item.style.transform = "";
    const others = siblings().filter((el) => el !== item);
    const top = event.clientY - grab, centre = top + item.offsetHeight / 2;
    const index = others.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2 < centre;
    }).length;
    const ref = others[index];
    if (ref ? item.nextElementSibling !== ref : others.at(-1)?.nextElementSibling !== item) {
      if (ref) container.insertBefore(item, ref);
      else others.at(-1)?.after(item);
    }
    item.style.transform = `translateY(${top - item.getBoundingClientRect().top}px)`;
  };
  const finish = (event) => {
    if (event.pointerId !== pointer) return;
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", finish);
    removeEventListener("pointercancel", finish);
    item.classList.remove("dragging");
    item.style.transform = "";
    if (!dragging) return;
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    container.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => container.removeEventListener("click", swallow, true), 50);
    const to = siblings().indexOf(item);
    if (to >= 0 && to !== from) movePage(from, to);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", finish);
  addEventListener("pointercancel", finish);
});
const textBox = textBoxController({
  call,
  action: (...a) => action(...a),
  patch: (...a) => patchItem(...a),
  status,
  selection,
  swatches: SWATCHES,
  getDoc: () => doc,
  getActiveLayer: () => ensureEditableLayer()?.id ?? activeLayer,
  getTool: () => tool,
  getPanels: () => panels,
  getPage: () => page,
  isEditing: () => editing,
  isBusy: () => busy(),
  toolOptions: () => toolOptions(),
  insertCompound: (...a) => insertCompound(...a),
  onTrace: async (chars) => {
    const p = panels[page] || (await openBlankNoteForPrefab(`Stroke order ${chars}`));
    if (!p || !ensureEditableLayer()) return;
    const spec = await figureEditor({ type: "hanzi", text: chars || "你好", show: "steps", grid: "mi", outline: true }, { editing: false });
    if (spec) await placePrefab(p, spec);
  },
  noteKey: () => { try { return find.fingerprint || ""; } catch { return ""; } },
  $,
});
for (const id of ["chatInput", "findInput", "quizCheckText", "practiceFixFront", "practiceFixBack", "practiceExplainedArea", "practiceAskInput"]) if ($(id)) chineseField($(id));
if ($("zhSettingsOpen")) $("zhSettingsOpen").onclick = openZhSettings;
const mathBar = createMathBar({
  container: $("mathModeBar"),
  canShow: () => Boolean(doc) && !home?.visible,
  status,
  onInsertMathBox: async (tex) => {
    try {
      const p = panels[page] || (await openBlankNoteForPrefab("Math Notes"));
      if (!p || !ensureEditableLayer()) return;
      await textBox.placeMath(p, tex);
    } catch (e) {
      status(`Could not insert math box: ${e?.message || e}`, true);
    }
  },
  onPlotFunction: async (expr) => {
    try {
      const p = panels[page] || (await openBlankNoteForPrefab("Math Notes"));
      if (!p) return;
      const cleaned = String(expr || "").replace(/^\s*(?:y|f\(x\))\s*=\s*/i, "").trim();
      await insertCompound(p, "graph", null, { functions: [cleaned || "x^2"] });
    } catch (e) {
      status(`Could not plot function: ${e?.message || e}`, true);
    }
  },
  onInsertRPrefab: async () => {
    try {
      const p = panels[page] || (await openBlankNoteForPrefab("Math Notes"));
      if (!p) return;
      const rCard = PREFABS.find((c) => c.id === "r-normal") || { id: "r-normal", kind: "prefab", module: "r-math", label: "Normal distribution (R)", spec: { type: "r_figure", schemaVersion: 1, preset: "normal", title: "Normal(0, 1) — 95% Interval", params: { mean: 0, sd: 1, from: -1.96, to: 1.96, region: "between", color: "#245dc4" }, width: 480, height: 300 } };
      await insertPrefab(p, null, rCard);
    } catch (e) {
      status(`Could not insert R figure: ${e?.message || e}`, true);
    }
  },
});
if ($("mathModePill")) $("mathModePill").onclick = () => mathBar.toggle();
if ($("viewMathMode")) $("viewMathMode").onclick = () => { closeMenus?.(); mathBar.toggle(); };
if ($("mathSettingsOpen")) $("mathSettingsOpen").onclick = () => { closeMenus?.(); mathBar.openSettings("math"); };
const pdfEdit = pdfEditController({
  call,
  action: (...a) => action(...a),
  status,
  getPanels: () => panels,
  getDoc: () => doc,
  getActiveLayer: () => ensureEditableLayer()?.id ?? activeLayer,
  backgrounds: () => backgrounds,
  point: (e, p) => point(e, p),
  openText: (p, at) => textBox.open(p, at),
  selectNew: (p) => {
    document.querySelector('#toolbar [data-tool="select"]')?.click();
    selection.selectId(p.index, `image:${doc.edit_count - 1}`);
  },
  isBusy: () => busy(),
});
function lockMarks(view) {
  if (!view.locked?.length) return null;
  const svg = document.createElementNS(ns, "svg");
  svg.classList.add("lock-layer");
  svg.setAttribute("viewBox", `0 0 ${view.size.join(" ")}`);
  const unit = Math.max(view.size[0], view.size[1]) / 120;
  for (const { bounds: [x, y, w, h] } of view.locked) {
    const rect = document.createElementNS(ns, "rect");
    for (const [k, v] of Object.entries({ x: x - unit / 2, y: y - unit / 2, width: w + unit, height: h + unit, rx: unit / 2, "stroke-width": unit / 4, "stroke-dasharray": `${unit} ${unit / 2}` }))
      rect.setAttribute(k, v);
    const badge = document.createElementNS(ns, "g");
    badge.setAttribute("transform", `translate(${x + w - unit * 1.6} ${y - unit * 1.4}) scale(${unit / 10})`);
    badge.innerHTML = `<circle cx="12" cy="12" r="12"/><path d="M7 11h10v8H7zM9 11V8a3 3 0 0 1 6 0v3"/>`;
    svg.append(rect, badge);
  }
  return svg;
}
const INK_HEAVY = 100;
function inkCount(svg) {
  let count = 0;
  for (let at = svg.indexOf('data-item="'); at >= 0; at = svg.indexOf('data-item="', at + 1)) count++;
  return count;
}
function placeRaster(el, place, size) {
  el.className = "pdf-raster";
  Object.assign(el.style, {
    left: `${(place.x / size[0]) * 100}%`,
    top: `${(place.y / size[1]) * 100}%`,
    width: `${(place.width / size[0]) * 100}%`,
    height: `${(place.height / size[1]) * 100}%`,
  });
  return el;
}
function rasterImg(src, place, size) {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.draggable = false;
  img.decoding = "sync";
  return placeRaster(img, place, size);
}
function underPaper(render, svg = render.querySelector(":scope > svg")) {
  const paper = svg?.querySelector("[data-background] > rect");
  if (!paper) return;
  const fill = paper.getAttribute("fill");
  if (fill && fill !== "none") {
    render.dataset.paper = fill;
    render.style.backgroundColor = fill;
    paper.setAttribute("fill", "none");
  } else if (render.dataset.paper) {
    render.style.backgroundColor = render.dataset.paper;
  }
  svg.style.isolation = "auto";
}
const shownRaster = (render) => {
  const el = render?.querySelector(":scope > canvas.pdf-raster, :scope > img.pdf-raster");
  if (el) return el.localName === "img" ? el.getAttribute("src") : el;
  return render?.querySelector("[data-background] > image:not(.pdf-detail)")?.getAttribute("href");
};
let lastScrollAt = 0;
const { ZOOM_DETAIL_PAUSE_MS, dropDetail, pdfImage, rasterWidthFor, scheduleDetail } = pdfDetail({
  $,
  INK_HEAVY,
  ns,
  placeRaster,
  app: {
    get backgrounds() { return backgrounds; },
    get displayQuality() { return displayQuality; },
    get doc() { return doc; },
    get panels() { return panels; },
    get pinch() { return pinch; },
    get zoomDetail() { return zoomDetail; },
    get zoomRaster() { return zoomRaster; },
  },
});
let tapeMode = "note";
const tapeTaps = new Map();
function tapeOpen(p, tape) {
  const key = `${p.index}:${tape.id}`;
  if (tapeTaps.has(key)) return tapeTaps.get(key);
  return tapeMode === "note" ? tape.revealed : tapeMode === "revealed";
}
function paintTapes(render, key) {
  if (render) stripeTapes(render);
  const pattern = render?.querySelector('pattern[id^="ncTape"]');
  if (!pattern) return;
  const id = `ncTape-p${key}`;
  pattern.id = id;
  for (const style of render.querySelectorAll("defs > style")) if (style.textContent.includes("nc-tape-pattern")) style.remove();
  for (const el of render.querySelectorAll(".nc-tape-pattern :is(path, rect, circle, polygon, polyline):not(.tape-stripes)")) {
    if (el.localName === "polyline") el.setAttribute("stroke", `url(#${id})`);
    else { el.setAttribute("fill", `url(#${id})`); el.setAttribute("stroke", "none"); }
  }
}
function applyTapes(p, render = p.render) {
  for (const tape of p.view?.tapes || []) {
    const el = render?.querySelector(`[data-tape="${tape.id}"]`);
    if (!el) continue;
    const open = tapeOpen(p, tape);
    el.dataset.revealed = open ? "1" : "0";
    el.setAttribute("opacity", open ? "0.18" : "1");
  }
}
function toggleTape(p, tape) {
  tapeTaps.set(`${p.index}:${tape.id}`, !tapeOpen(p, tape));
  applyTapes(p);
  status(tapeOpen(p, tape) ? "Tape lifted. Tap again to cover." : "Covered.");
}
function setTapeMode(mode) {
  tapeMode = mode;
  tapeTaps.clear();
  for (const p of panels) applyTapes(p);
  status(mode === "revealed" ? "All tape lifted." : mode === "covered" ? "All tape covering." : "Tape as saved in the note.");
}
const { resetThumbnails, markPage, pageEdits, queueThumbnail, refreshThumbnailsSoon, thumbQueue, thumbsDue, updatePagePreview: _updatePagePreview } = pageThumbnails({
  call,
  paintTapes,
  pdfImage,
  syncPageMoveMenus,
  onReady: showThumbnailPaper,
  app: {
    get backgrounds() { return backgrounds; },
    get doc() { return doc; },
    get gesture() { return gesture; },
    get mutationPending() { return mutationPending; },
    get page() { return page; },
    get panels() { return panels; },
  },
});
function updatePagePreview(p, drawing = false) {
  if (!pagesPanelShown() || pageListDirty || !p?.pageButton) return;
  _updatePagePreview(p, drawing);
}
const COMPACT = "(max-width:700px), (orientation: landscape) and (max-height:500px)";
const phoneLayout = matchMedia(COMPACT);
const pagesDrawer = $("pagesDrawer");
function pagesPanelShown() {
  return phoneLayout.matches ? pagesDrawer.classList.contains("open") : !pagesDrawer.classList.contains("closed");
}
function syncPagePanel() {
  const shown = pagesPanelShown();
  if (!shown && pagesDrawer.contains(document.activeElement)) $("pagesToggle").focus();
  pagesDrawer.inert = !shown;
  $("pagesToggle").setAttribute("aria-expanded", String(shown));
  if (shown) {
    if (doc && panels.length) {
      if (pageListDirty) buildPageList(false);
      else if (!thumbnailObserver) observeThumbnails();
    }
  } else {
    thumbnailObserver?.disconnect();
    thumbnailObserver = null;
    thumbQueue.clear();
  }
}
function closePagesDrawer() {
  pagesDrawer.classList.remove("open");
  syncPagePanel();
}
$("pagesToggle").onclick = () => {
  if (phoneLayout.matches && optionsPopped) {
    optionsPopped = false;
    toolOptions();
  }
  pagesDrawer.classList.toggle(phoneLayout.matches ? "open" : "closed");
  syncPagePanel();
};
$("closePages").onclick = closePagesDrawer;
phoneLayout.addEventListener("change", () => {
  pagesDrawer.classList.remove("closed");
  syncPagePanel();
});
function placeToolbarActions() {
  const actions = document.querySelector(".toolbar-actions");
  if (phoneLayout.matches) document.querySelector(".navigation .spacer").after(actions);
  else $("toolbar").querySelector(".segmented").after(actions);
  fitTools();
}
let fitFrame = 0;
{
  let fittedWidth = -1;
  new ResizeObserver(([entry]) => {
    const width = Math.round(entry.contentRect.width);
    if (width === fittedWidth) return;
    fittedWidth = width;
    fitTools();
  }).observe($("toolbar"));
}
function fitTools() {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(() => {
    const bar = $("toolbar"), tools = bar.querySelector(".segmented"), actions = document.querySelector(".toolbar-actions");
    const opts = $("toolOptions");
    const wasInline = opts.classList.contains("inline");
    if (wasInline) opts.classList.remove("inline");
    bar.classList.remove("tools-icons");
    const overflowing = phoneLayout.matches
      ? tools.scrollWidth > tools.clientWidth + 1
      : tools.scrollWidth > tools.clientWidth + 1 || bar.scrollWidth > bar.clientWidth + 1 || tools.getBoundingClientRect().right > bar.getBoundingClientRect().right || actions.offsetTop > tools.offsetTop + 4;
    bar.classList.toggle("tools-icons", !toolNamesOn() || overflowing);
    toolOptions();
  });
}
function setMenuBarAutoHide(on) {
  document.body.classList.toggle("menubar-autohide", on);
  $("menuBarAutoHide").setAttribute("aria-checked", String(on));
  try { localStorage.setItem("notecomplete-menubar-autohide", on ? "1" : "0"); } catch {   }
  if (doc) requestAnimationFrame(resize);
}
try { setMenuBarAutoHide(localStorage.getItem("notecomplete-menubar-autohide") === "1"); } catch {   }
addEventListener("keyup", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("menubar-autohide") && $("commandBar").contains(document.activeElement) && !$("commandBar").querySelector("details[open]")) document.activeElement.blur();
});
$("menuBarAutoHide").onclick = () => {
  const on = $("menuBarAutoHide").getAttribute("aria-checked") !== "true";
  setMenuBarAutoHide(on);
  status(on ? "Menu bar hidden: move the pointer to the top edge to see it." : "Menu bar shown.");
};
const toolNamesOn = () => $("toolNames").getAttribute("aria-checked") !== "false";
try { if (localStorage.getItem("notecomplete-tool-names") === "0") $("toolNames").setAttribute("aria-checked", "false"); } catch {   }
$("toolNames").onclick = () => {
  const on = !toolNamesOn();
  $("toolNames").setAttribute("aria-checked", String(on));
  try { localStorage.setItem("notecomplete-tool-names", on ? "1" : "0"); } catch {   }
  fitTools();
  status(on ? "Tool names shown when they fit." : "Tool bar: icons only.");
};
function setLandscapeDock(side) {
  if (!["top", "bottom", "left", "right"].includes(side)) side = "top";
  document.body.dataset.landscapeDock = side;
  for (const b of document.querySelectorAll("[data-dock-menu]")) b.setAttribute("aria-pressed", String(b.dataset.dockMenu === side));
  const next = DOCK_NEXT[side];
  $("dockCycle").querySelector("svg").innerHTML = document.querySelector(`[data-dock-menu="${side}"] svg`).innerHTML;
  $("dockCycle").title = `Tool bar: ${side}. Move it to the ${next} (also View → Tool bar)`;
  $("dockCycle").setAttribute("aria-label", `Move the tool bar to the ${next}`);
  try { localStorage.setItem("notecomplete-landscape-dock", side); } catch {   }
  if (doc) requestAnimationFrame(() => { resize(); toolOptions(); });
}
const DOCK_NEXT = { top: "bottom", bottom: "left", left: "right", right: "top" };
$("dockCycle").onclick = () => setLandscapeDock(DOCK_NEXT[document.body.dataset.landscapeDock] || "bottom");
for (const b of document.querySelectorAll("[data-dock-menu]")) b.onclick = () => { setLandscapeDock(b.dataset.dockMenu); for (const m of document.querySelectorAll("details.menu")) m.open = false; };
try { setLandscapeDock(localStorage.getItem("notecomplete-landscape-dock")); } catch { setLandscapeDock("top"); }
phoneLayout.addEventListener("change", placeToolbarActions);
addEventListener("resize", fitTools);
placeToolbarActions();
syncPagePanel();
function placeholder(p) {
  dropDetail(p);
  p.stopRasterWatch?.();
  p.stopRasterWatch = null;
  const raster = shownRaster(p.render || p.paperPreview);
  p.render = null;
  p.paperPreview = null;
  clearThumbnailPaper(p);
  p.overlay = null;
  releaseLiveCanvas(p);
  p.ink = null;
  p.textLayer = null;
  p.findLayer = null;
  const span = document.createElement("span");
  span.className = "page-placeholder";
  span.textContent = `Page ${p.index + 1}`;
  p.el.replaceChildren(span);
  backgrounds?.release(raster);
}
function spreadFitWidth(space, colGap, spreadMode, pageCount) {
  const gap = Number.isFinite(colGap) && colGap >= 0 ? colGap : 24;
  if (spreadMode === 2 && pageCount > 1) return Math.max(1, (space - gap) / 2);
  return Math.max(1, space);
}
let freeFitWidth = 0;
function resize() {
  if (!doc) return;
  const fit = zoom === "fit",
    pages = $("pages"),
    styles = getComputedStyle(pages);
  const gutter = pages.dataset.align === "free"
    ? 2 * parseFloat(styles.paddingTop)
    : parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
  const viewportWidth = $("viewport").clientWidth;
  if (!viewportWidth) return; // ResizeObserver retries when a hidden tab becomes visible.
  const space = Math.max(1, viewportWidth - gutter);
  const colGap = parseFloat(styles.columnGap) || parseFloat(styles.gap) || 24;
  const fitWidth = spreadFitWidth(space, colGap, spread, panels.length);
  const reraster = [];
  for (const p of panels) {
    const t = pageTransform(p);
    const baseWidth = fit ? fitWidth : p.size[0] * zoom;
    p.el.style.width = (baseWidth * pageWidthMultiplier(t)) + "px";
    if (p.liveCanvas && gesture?.panel !== p) releaseLiveCanvas(p);
  }
  // Free alignment adds half a window of panning room on each side.
  // Center the spread on first layout and width changes, preserving manual
  // panning on unrelated updates.
  if (fit && pages.dataset.align === "free") {
    if (freeFitWidth !== viewportWidth) {
      const viewport = $("viewport");
      viewport.scrollLeft = (viewport.scrollWidth - viewportWidth) / 2;
      freeFitWidth = viewportWidth;
    }
  } else freeFitWidth = 0;
  for (const p of panels) {
    if (!zoomRaster) break;
    if (!p.view?.pdf_background || !(p.rasterWidth > 0) || p.loading) continue;
    const width = rasterWidthFor(Math.round((fit ? fitWidth : p.size[0] * zoom) * pageWidthMultiplier(pageTransform(p))), viewportWidth);
    if (Math.abs(width - p.rasterWidth) / p.rasterWidth > 0.12) {
      if (!p.near && Math.abs(p.index - page) > 1 && gesture?.panel !== p) unmountPage(p);
      else reraster.push(p);
    }
  }
  updateZoom();
  selection.render(panels[selection.item?.page]);
  lastScrollAt = performance.now();
  navigationTools?.onResize();
  for (const p of reraster) renderPage(p, p.view);
  scheduleDetail(ZOOM_DETAIL_PAUSE_MS);
}
async function decodePictures(render) {
  const hrefs = [...render.querySelectorAll('image[href^="data:image/"], image[href^="blob:"]')]
    .map((el) => el.getAttribute("href"))
    .filter((href) => href && !isSvgImageDecoded(href));
  if (!hrefs.length) return false;
  const decoding = hrefs.map((href) => {
    const image = new Image();
    image.src = href;
    return image.decode().then(() => markSvgImageDecoded(href), () => {});
  });
  await Promise.race([Promise.allSettled(decoding), new Promise((done) => setTimeout(done, 300))]);
  return true;
}
const rasterSelector = ":scope > canvas.pdf-raster, :scope > img.pdf-raster";
function removeRaster(el) {
  if (!el) return;
  el.remove();
  backgrounds?.release(el.localName === "canvas" ? el : el.getAttribute("src"));
}
function attachRaster(render, raster, place, size) {
  if (typeof raster === "string") {
    const current = render.querySelector(rasterSelector);
    if (current?.getAttribute("src") === raster) return current;
    raster = rasterImg(raster, place, size);
  } else {
    if (raster.parentNode === render) return raster;
    if (raster.isConnected) raster = copyCanvas(raster);
    placeRaster(raster, place, size);
  }
  render.prepend(raster);
  return raster;
}
function rasterPixels(el) {
  if (!el) return 0;
  return el.localName === "img" ? el.naturalWidth * el.naturalHeight : el.width * el.height;
}
function clearThumbnailPaper(p) {
  p.thumbnailPaper?.remove();
  p.thumbnailPaper = null;
}
function showThumbnailPaper(p) {
  if (panels[p.index] !== p || !isTabForeground() || !(p.visible || p.index === page)) return;
  if (rasterPixels((p.render || p.paperPreview)?.querySelector(rasterSelector))) {
    clearThumbnailPaper(p);
    return;
  }
  if (!p.thumbnailPdf || !p.thumbnailReady || p.thumbnailEdits !== pageEdits(p) || !p.thumbUrl) {
    clearThumbnailPaper(p);
    return;
  }
  if (p.thumbnailPaper?.getAttribute("src") === p.thumbUrl) return;
  clearThumbnailPaper(p);
  const image = new Image();
  image.className = "pdf-thumbnail-preview";
  image.alt = "";
  image.src = p.thumbUrl;
  image.addEventListener("error", () => { if (p.thumbnailPaper === image) clearThumbnailPaper(p); }, { once: true });
  p.thumbnailPaper = image;
  p.el.insertBefore(image, p.overlay || null);
}
function watchPageRaster(p, node, key, raster) {
  p.stopRasterWatch?.();
  const owner = backgrounds;
  const lost = () => {
    if (panels[p.index] !== p || node.parentNode !== p.render) return;
    p.stopRasterWatch?.();
    p.stopRasterWatch = null;
    p.pdfReady = false;
    p.pdfMissed = true;
    p.pdfKey = null;
    p.rasterPixels = 0;
    if (node.localName === "canvas" && owner.backup?.key !== key) p.pdfPreferImage = true;
    if (node.localName === "img" && owner.backup?.key === key) owner.backup = null;
    removeRaster(node);
    owner.forgetRaster(key, raster);
    if (p.visible || p.index === page) ensurePage(p);
  };
  const observer = new MutationObserver(() => {
    if (rasterPixels(node) !== p.rasterPixels) lost();
  });
  if (node.localName === "canvas") observer.observe(node, { attributeFilter: ["width", "height"] });
  node.addEventListener("contextlost", lost);
  node.addEventListener("error", lost);
  p.stopRasterWatch = () => {
    observer.disconnect();
    node.removeEventListener("contextlost", lost);
    node.removeEventListener("error", lost);
  };
}
function showCachedPaper(p, generation) {
  const paper = p.cachedPaper;
  if (p.render || p.paperPreview || !paper || paper.generation !== generation) return;
  const raster = backgrounds.peekRaster(paper.key, undefined, undefined, undefined, undefined, p.index);
  if (!raster) return;
  const preview = Object.assign(document.createElement("div"), { className: "render" });
  Object.assign(preview.style, { position: "absolute", inset: "0", pointerEvents: "none" });
  attachRaster(preview, raster, paper.place, p.size);
  p.el.append(preview);
  p.paperPreview = preview;
}
async function renderPage(p, provided, { preload = false, inViewport = false } = {}) {
  clearTimeout(p.renderTimer);
  if (panels[p.index] !== p || hibernated) return;
  if (gesture?.panel === p) {
    p.stale = true;
    return;
  }
  if (p.loading) {
    p.retry = true;
    return;
  }
  p.retry = false;
  p.pdfMissed = false;
  p.loading = true;
  const token = ++p.token, version = revision, note = epoch;
  const paperOwner = backgrounds;
  const generation = viewCache.pageGeneration(p.index);
  const currentRender = () => note === epoch && token === p.token && generation === viewCache.pageGeneration(p.index);
  const visible = () => {
    if (!currentRender() || !isTabForeground()) return false;
    const box = p.el.getBoundingClientRect(), view = $("viewport").getBoundingClientRect();
    return box.bottom > view.top && box.top < view.bottom && box.right > view.left && box.left < view.right;
  };
  const wanted = () => currentRender() && isTabForeground() && (visible() || p.near || p.index === page);
  const canMount = () => currentRender() && (!preload || wanted()) && (!inViewport || visible());
  try {
    if (!preload) {
      showCachedPaper(p, generation);
      showThumbnailPaper(p);
    }
    const result = provided || viewCache.get(p.index) || await pageView(p.index);
    if (!canMount()) return;
    if (gesture?.panel === p) {
      p.stale = true;
      return;
    }
    const shows = provided && provided === p.view ? p.viewRevision : version;
    const reuseHost = p.render?.parentNode === p.el && p.overlay?.parentNode === p.el;
    const render = reuseHost ? p.render : p.paperPreview || Object.assign(document.createElement("div"), { className: "render" });
    const inkItems = (result.visible_imported || 0) + (result.visible_added || 0);
    const bg = result.pdf_background;
    const displayWidth = rasterWidthFor(parseFloat(p.el.style.width) || p.size[0], $("viewport").clientWidth);
    const place = bg && backgroundPlacement(bg, p.size);
    const quality = displayQuality;
    const kind = quality.webpPdf || p.pdfPreferImage || inkItems > INK_HEAVY ? "url" : "canvas";
    const pdfBgKey = bg && JSON.stringify([bg, p.size]);
    const pdfKey = bg && paperOwner.rasterKey(bg, p.size, displayWidth * place.share, quality, kind);
    let previous = render.querySelector(rasterSelector);
    const exactRaster = () => paperOwner.peekRaster(pdfKey, undefined, undefined, undefined, undefined, p.index);
    const requestRaster = () => paperOwner.raster(bg, p.size, displayWidth * place.share, quality, kind, wanted, p.index, visible);
    // Warm the cache while the SVG is prepared. Look it up again at attachment time:
    // another page may have evicted the raster while this page's pictures decoded.
    let earlyRaster = false;
    if (bg && !(previous && p.pdfKey === pdfKey && rasterPixels(previous)) && !exactRaster() && (p.near || visible())) {
      earlyRaster = true;
      requestRaster().catch(() => {});
    }
    if (!reuseHost || p.shown !== result) {
      const stage = reuseHost || p.paperPreview ? document.createElement("div") : render;
      stage.innerHTML = externalizeSvgDataImages(result.svg);
      if (result.tapes?.length || result.svg.includes("ncTape")) paintTapes(stage, p.index);
      if (result.svg.includes("data:image/") || stage.querySelector('image[href^="blob:"]')) {
        await decodePictures(stage);
        if (!canMount() || gesture?.panel === p) {
          if (gesture?.panel === p) p.stale = true;
          return;
        }
      }
      const svg = stage.querySelector(":scope > svg");
      if (bg) underPaper(render, svg);
      else {
        delete render.dataset.paper;
        render.style.removeProperty("background-color");
      }
      p.view = p.shown = result;
      p.viewRevision = shows;
      p.inkItems = bg ? inkItems : null;
      const typing = textBox.isTypingOn(p);
      const locks = lockMarks(result);
      if (reuseHost) {
        const oldSvg = render.querySelector(":scope > svg");
        if (oldSvg && svg) oldSvg.replaceWith(svg);
        else if (svg) render.append(svg);
        const oldLock = p.el.querySelector(":scope > .lock-layer");
        if (oldLock && locks) oldLock.replaceWith(locks);
        else if (oldLock) oldLock.remove();
        else if (locks) p.overlay.after(locks);
      } else {
        if (stage !== render && svg) render.append(svg);
        const overlay = document.createElementNS(ns, "svg");
        overlay.classList.add("overlay");
        overlay.setAttribute("viewBox", `0 0 ${p.size.join(" ")}`);
        if (p.overlay) overlay.append(...p.overlay.querySelectorAll(":scope > .remote-ink"));
        dropDetail(p);
        releaseLiveCanvas(p);
        p.render = render;
        if (p.paperPreview) {
          render.style.removeProperty("position");
          render.style.removeProperty("inset");
          render.style.removeProperty("pointer-events");
          p.paperPreview = null;
        }
        p.overlay = overlay;
        p.el.replaceChildren(...[render, p.thumbnailPaper, overlay, locks].filter(Boolean));
      }
      mountedPages.delete(p);
      mountedPages.add(p);
      if (!p.visible && !p.kept) unmountSoon();
      if (result.tapes?.length) applyTapes(p, render);
      keepHeld(p, shows, true);
      if (lagLog.on) lagLog.mark(`page ${p.index + 1}: ${inkItems} items, ${render.querySelectorAll("image").length} pictures, ${Math.round(result.svg.length / 1024)} KB`);
      showHeic(render, result.svg);
      if (resizeMode?.page === p.index && !p.el.querySelector(":scope > .page-resize-frame")) p.el.append(resizeFrame(p));
      textBox.restoreOnRender(p, shows, typing);
      pdfEdit.fontsFor(p);
      if (result.texts?.length) typesetMath(render, result.texts);
      if (result.svg.includes("sticky")) syncStickyNotes(p, render, `${epoch}`);
      if (svg && (result.texts?.length || result.svg.includes("<text")) && /\p{Script=Han}/u.test(result.svg)) rubySvg(svg).catch(() => {});
      find.paint(p);
      p.needsSelectable = tool === "draw" || tool === "erase" || performance.now() - lastScrollAt < SELECTABLE_SCROLL_SETTLE_MS;
      if (!p.needsSelectable) find.selectable(p);
      else if (tool !== "draw" && tool !== "erase") scheduleSelectableSettle();
      p.ink = result.timings?.length ? indexTimedInk(render, result.timings) : [];
      p.inkRevision = revision;
      p.addedInkKey = "";
      p.addedInk = [];
      for (const item of p.ink) {
        item.el.setAttribute("data-timed-ink", "");
        const title = document.createElementNS(ns, "title");
        title.textContent = `Pan: click to seek audio to ${item.timing.start.toFixed(1)} seconds.`;
        item.el.prepend(title);
      }
      if (p.ink.length) syncInk();
      if (tool === "select" || result.shapes?.length) shapeHandles(p);
      if (pageTransform(p)) applyWritingRoomToPanel(p);
      readingViews.applyToPanel(p);
    }

    p.el.querySelector(":scope > .page-error")?.remove();
    if (!bg || p.pdfBgKey !== pdfBgKey) {
      p.stopRasterWatch?.();
      p.stopRasterWatch = null;
      removeRaster(previous);
      previous = null;
      p.pdfKey = p.pdfBgKey = null;
      p.rasterWidth = p.rasterPixels = 0;
      dropDetail(p);
    }
    p.pdfReady = !bg || !!(previous && rasterPixels(previous));
    if (p.pdfReady) clearThumbnailPaper(p);
    else showThumbnailPaper(p);
    if (!bg) p.cachedPaper = null;
    else if (p.pdfReady && p.pdfKey === pdfKey) p.cachedPaper = { generation, key: pdfKey, place };
    if (p.index === page) updateTools(result);
    updatePagePreview(p);
    if (!bg) return;
    if (p.pdfReady && p.pdfKey === pdfKey) {
      if (!p.stopRasterWatch) {
        p.rasterPixels = rasterPixels(previous);
        watchPageRaster(p, previous, pdfKey, exactRaster() || previous);
      }
      return;
    }

    dropDetail(p);
    let raster = exactRaster();
    if (!raster && !previous) {
      const cached = paperOwner.peekRaster(bg);
      if (cached) {
        previous = attachRaster(render, cached, place, p.size);
        p.pdfBgKey = pdfBgKey;
        p.rasterPixels = rasterPixels(previous);
        p.pdfReady = p.rasterPixels > 0;
        if (p.pdfReady) clearThumbnailPaper(p);
      }
    }
    if (!raster) {
      if (!earlyRaster && !visible() && !wanted()) throw Error("No longer shown");
      raster = await requestRaster();
      if (!currentRender()) return;
      // Another request may have displaced a resolved raster before we could attach it.
      if (!exactRaster() && !raster?.isConnected) {
        raster = await requestRaster();
        if (!currentRender()) return;
        if (!exactRaster() && !raster?.isConnected) throw Error("No longer shown");
      }
    }
    const next = attachRaster(render, raster, place, p.size);
    try {
      if (next.localName === "img" && !rasterPixels(next)) await next.decode();
    } catch (error) {
      removeRaster(next);
      if (paperOwner.backup?.key === pdfKey) paperOwner.backup = null;
      paperOwner.forgetRaster(pdfKey, raster);
      throw error;
    }
    if (!currentRender()) {
      if (next !== previous && next.parentNode === render) removeRaster(next);
      return;
    }
    if (previous !== next) removeRaster(previous);
    p.pdfKey = pdfKey;
    p.pdfBgKey = pdfBgKey;
    p.cachedPaper = { generation, key: pdfKey, place };
    p.pdfReady = true;
    p.rasterRetried = false;
    clearThumbnailPaper(p);
    p.rasterWidth = displayWidth;
    p.rasterPixels = rasterPixels(next);
    watchPageRaster(p, next, pdfKey, raster);
    if (pageTransform(p)) applyWritingRoomToPanel(p);
    schedulePageBackup(p);
    updatePagePreview(p);
  } catch (e) {
    if (!currentRender()) return;
    p.pdfMissed = true;
    if (e?.message === "No longer shown") {
      if (visible() && !p.rasterRetried) {
        p.rasterRetried = true;
        p.retry = true;
      }
    } else {
      let error = p.el.querySelector(":scope > .page-error");
      if (!error) {
        error = Object.assign(document.createElement("p"), { className: "page-error" });
        p.el.append(error);
      }
      error.textContent = "Could not display this page: " + e.message;
      for (const h of p.held || []) if (h.revision <= version) for (const el of h.els) el.remove();
      p.held = (p.held || []).filter((h) => h.revision > version);
    }
  } finally {
    p.loading = false;
    if (p.paperPreview && (!currentRender() || (inViewport && !visible()))) {
      const preview = p.paperPreview;
      p.paperPreview = null;
      const raster = shownRaster(preview);
      preview.remove();
      if (note === epoch) backgrounds?.release(raster);
    }
    if (!hibernated && note === epoch && panels[p.index] === p) {
      if (p.retry || !currentRender()) {
        if (visible() || p.visible || p.index === page) renderPage(p);
        else if (p.near) queueRender(p);
      } else if (p.view?.pdf_background) scheduleDetail();
      if (p.index === page) $("svg").disabled = !p.pdfReady;
      schedulePreload();
    }
  }
}
let pageOffset = 0;
function syncPageNumberDisplay({ force = false } = {}) {
  const input = $("pageNumber");
  if (!input) return;
  if (!force && document.activeElement === input) return;
  const text = formatPageExpr(page + 1, pageOffset);
  input.value = text;
  const digits = Math.max(2, String(doc?.pages || 1).length, text.length);
  input.style.setProperty("--digits", String(digits));
  input.classList.toggle("has-expr", pageOffset !== 0);
}
function updateTools(result, { light = false } = {}) {
  if (!light) refreshSelects();
  $("undo").disabled = !(doc.can_undo || writingRoom.canUndo());
  $("redo").disabled = !(doc.can_redo || writingRoom.canRedo());
  if (!light) {
    syncPageNumberDisplay();
  navigationTools?.onPageChanged(page);
    $("pageLabel").textContent = `of ${doc.pages}`;
  }
  if (result && result.visible_imported != null) {
    $("counts").textContent =
      `${result.visible_imported} ${result.visible_imported === 1 ? "item" : "items"} · ${result.visible_added} new`;
  }
  if (!light && Array.isArray(result?.warnings)) $("warnings").textContent = result.warnings.join(" ");
  if (!light) $("svg").disabled = !panels[page]?.pdfReady;
}
let pageSettleTimer = 0;
let pageBackupTimer;
function backUpCurrentPage() {
  clearTimeout(pageBackupTimer);
  const p = panels[page];
  if (!p?.pdfReady || !p.pdfKey) return;
  const node = p.render?.querySelector(rasterSelector);
  if (node) void backgrounds.backUpPage(p.pdfKey, node, page);
}
function schedulePageBackup(p) {
  if (p.index !== page) return;
  clearTimeout(pageBackupTimer);
  pageBackupTimer = setTimeout(backUpCurrentPage, 100);
}
function finishSetPage(index) {
  const p = panels[index];
  if (!p) return;
  markPage();
  schedulePageBackup(p);
  if (p.view) updateTools(p.view);
  ensurePage(p);
  unmountSoon();
  updateZoom();
  notes?.pageChanged(index);
  find.fastOcr.kick();
}
function setPage(index, { scrolling = false } = {}) {
  if (index === page) {
    if (!scrolling && panels[index]) ensurePage(panels[index]);
    return;
  }
  panels[page]?.el.classList.remove("active");
  if (!scrolling) touchPdfSelect?.clear();
  page = index;
  const p = panels[page];
  p.el.classList.add("active");
  syncPageNumberDisplay();
  navigationTools?.onPageChanged(page);
  if (scrolling) {
    clearTimeout(pageSettleTimer);
    pageSettleTimer = setTimeout(() => { pageSettleTimer = 0; finishSetPage(page); }, SCROLL_SETTLE_MS);
    return;
  }
  clearTimeout(pageSettleTimer);
  pageSettleTimer = 0;
  finishSetPage(index);
}
function jump(index, box) {
  if (!doc || !Number.isInteger(index) || index < 0 || index >= doc.pages)
    return;
  if (!home?.visible && index !== page) {
    navHistory.record(currentStop(), { view: "doc", key: docMember?.key || noteEntryKey || find.fingerprint || "open", member: docMember, page: index });
    syncHistoryNavButtons();
  }
  cancelGesture();
  const viewport = $("viewport"), rect = panels[index].el.getBoundingClientRect();
  const within = box ? (box[1] / panels[index].size[1]) * rect.height - viewport.clientHeight / 3 : -24;
  viewport.scrollTop += rect.top - viewport.getBoundingClientRect().top + Math.max(-24, within);
  setPage(index);
  status(`Page ${index + 1}.`);
}
function scrollViewport(key, fast = false) {
  if ($("editor").hidden) return false;
  const viewport = $("viewport"), times = fast ? 3 : 1,
    vertical = Math.max(48, Math.round(viewport.clientHeight * 0.8)) * times,
    horizontal = Math.max(48, Math.round(viewport.clientWidth * 0.8)) * times;
  if (key === "Home" || key === "End") {
    viewport.scrollTo({
      top: key === "Home" ? 0 : viewport.scrollHeight,
      behavior: "smooth",
    });
    return true;
  }
  const delta = {
    ArrowUp: [0, -vertical],
    ArrowDown: [0, vertical],
    PageUp: [0, -vertical],
    PageDown: [0, vertical],
    ArrowLeft: [-horizontal, 0],
    ArrowRight: [horizontal, 0],
  }[key];
  if (!delta) return false;
  viewport.scrollBy({ left: delta[0], top: delta[1], behavior: "smooth" });
  return true;
}
const barState = new ChromeState();
const SCROLL_SETTLE_MS = 150, SELECTABLE_SCROLL_SETTLE_MS = 350;
let selectableSettleTimer = 0;
function flushDeferredSelectable() {
  if (!doc || !panels.length || tool === "draw" || tool === "erase") return;
  if (performance.now() - lastScrollAt < SELECTABLE_SCROLL_SETTLE_MS) {
    scheduleSelectableSettle();
    return;
  }
  const view = $("viewport").getBoundingClientRect();
  for (const p of panels) {
    if (!p.needsSelectable || !p.view || !p.render) continue;
    const box = p.el.getBoundingClientRect();
    if (box.bottom > view.top && box.top < view.bottom) {
      p.needsSelectable = false;
      find.selectable(p);
    }
  }
}
function scheduleSelectableSettle() {
  if (tool === "draw" || tool === "erase") return;
  clearTimeout(selectableSettleTimer);
  const wait = Math.max(16, SELECTABLE_SCROLL_SETTLE_MS - (performance.now() - lastScrollAt));
  selectableSettleTimer = setTimeout(() => {
    selectableSettleTimer = 0;
    flushDeferredSelectable();
  }, wait);
}
let barCompactTimer = 0;
let pageBottomsCache = null, pageBottomsKey = "";
function getPageBottoms() {
  const vp = $("viewport");
  const key = `${panels.length}:${spread}:${zoom}:${vp.clientWidth}:${readingViews?.layoutKey?.() || ""}`;
  if (pageBottomsCache && pageBottomsKey === key) return pageBottomsCache;
  const bottoms = new Float64Array(panels.length);
  for (let i = 0; i < panels.length; i++) {
    const el = panels[i].el;
    bottoms[i] = el.offsetTop + el.offsetHeight;
  }
  pageBottomsCache = bottoms;
  pageBottomsKey = key;
  return bottoms;
}
$("viewport").onscroll = () => {
  lastScrollAt = performance.now();
  const nextCompact = reloadingDocument ? barState.compact : barState.observe($("viewport").scrollTop);
  clearTimeout(barCompactTimer);
  barCompactTimer = setTimeout(() => {
    barCompactTimer = 0;
    document.body.classList.toggle("bar-compact", nextCompact);
    pageBottomsCache = null;
    backgrounds?.recoverVisibleRasters();
    for (const p of visiblePages) ensurePage(p);
    schedulePreload();
    unmountSoon();
  }, SCROLL_SETTLE_MS);
  scheduleDetail();
  scheduleSelectableSettle();
  scheduleSavePosition();
  if (!doc || !panels.length) return;
  const bottoms = getPageBottoms();
  const top = $("viewport").scrollTop + 80;
  const rowBottom = (i) => {
    if (spread !== 2) return bottoms[i];
    const start = i & ~1;
    const a = bottoms[start];
    const b = start + 1 < bottoms.length ? bottoms[start + 1] : -Infinity;
    return Math.max(a, b);
  };
  let low = page;
  const hereBottom = bottoms[page];
  const needSearch = spread === 2
    ? !(hereBottom >= top && ((page & ~1) - 2 < 0 || rowBottom((page & ~1) - 2) < top))
    : !(hereBottom >= top && (page === 0 || bottoms[page - 1] < top));
  if (needSearch) {
    low = 0;
    let high = panels.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (rowBottom(mid) < top) low = mid + 1;
      else high = mid;
    }
    setPage(low, { scrolling: true });
  }
};
let toolSettingsAuto = true, optionsOpen = true;
let optionsPopped = false;
const toolMirror = (() => {
  let el = null, on = false, row = false, frame = 0, observer = null;
  const pathOf = (node) => { const path = []; for (let n = node; n && n !== el; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n)); return path; };
  const original = (node) => pathOf(node).reduce((n, i) => n?.children[i], $("toolOptions"));
  const build = () => {
    frame = 0;
    if (!on) { if (el) el.hidden = true; return; }
    const copy = $("toolOptions").cloneNode(true);
    copy.id = "toolOptionsMirror";
    copy.hidden = false;
    copy.removeAttribute("style");
    copy.className = `tool-options inline${row ? " inline-row" : ""}`;
    copy.setAttribute("aria-hidden", "false");
    for (const n of copy.querySelectorAll("[id]")) { n.dataset.mirrorId = n.id; n.removeAttribute("id"); }
    const from = $("toolOptions").querySelectorAll("input, select"), to = copy.querySelectorAll("input, select");
    from.forEach((f, i) => { if (to[i]) { to[i].value = f.value; if ("checked" in f) to[i].checked = f.checked; } });
    if (el) el.replaceWith(copy); else $("toolOptions").after(copy);
    el = copy;
    el.addEventListener("click", (e) => {
      const target = e.target.closest("button, label, [role=radio], [role=checkbox], summary");
      if (!target || target.matches("input, select")) return;
      e.preventDefault();
      e.stopPropagation();
      original(target)?.click();
    });
    for (const type of ["input", "change"]) el.addEventListener(type, (e) => {
      const o = original(e.target);
      if (!o) return;
      if ("checked" in e.target && (e.target.type === "checkbox" || e.target.type === "radio")) o.checked = e.target.checked;
      else o.value = e.target.value;
      o.dispatchEvent(new Event(type, { bubbles: true }));
    });
  };
  const later = () => { if (!frame) frame = requestAnimationFrame(build); };
  return {
    show(next, ownRow) {
      if (next === on && ownRow === row && (!on || el)) { if (on) later(); return; }
      on = next; row = ownRow;
      if (on && !observer) {
        observer = new MutationObserver(() => { if (!el?.contains(document.activeElement) || document.activeElement.tagName !== "INPUT") later(); });
        observer.observe($("toolOptions"), { attributes: true, childList: true, subtree: true, characterData: true });
      } else if (!on && observer) { observer.disconnect(); observer = null; }
      build();
    },
  };
})();
try { toolSettingsAuto = localStorage.getItem("notecomplete-tool-settings-auto") !== "0"; } catch {   }
$("toolSettingsAuto").setAttribute("aria-checked", String(toolSettingsAuto));
$("toolSettingsAuto").onclick = () => {
  toolSettingsAuto = !toolSettingsAuto;
  $("toolSettingsAuto").setAttribute("aria-checked", String(toolSettingsAuto));
  try { localStorage.setItem("notecomplete-tool-settings-auto", toolSettingsAuto ? "1" : "0"); } catch {   }
  status(toolSettingsAuto ? "Tool settings open when you choose a tool." : "Press the selected tool again to see its settings.");
};
function hasToolSettings() {
  const textDock = !$("textFormat").hidden && $("textFormat").parentElement === $("toolOptions");
  return ["draw", "highlight", "shape", "tape", "erase", "text"].includes(tool) || (tool === "select" && !!selection.item) || textDock;
}
function inlineToolOptionsSpace() {
  const dock = document.body.dataset.landscapeDock;
  if (chromeState.compact || phoneLayout.matches || dock === "left" || dock === "right") return 0;
  const bar = $("toolbar"), seg = bar?.querySelector(".segmented"), act = bar?.querySelector(".toolbar-actions");
  if (!bar || !seg || !act || !bar.clientWidth) return 0;
  const cs = getComputedStyle(bar);
  const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  return bar.clientWidth - pad - seg.offsetWidth - act.offsetWidth - 24;
}
function toolOptions() {
  $("shapeOptions").hidden = tool !== "shape";
  $("highlightOptions").hidden = tool !== "highlight";
  $("tapeOptions").hidden = tool !== "tape";
  $("pressureOptions").hidden = tool !== "draw";
  $("snapOptions").hidden = tool !== "draw";
  $("drawingOptions").hidden = tool === "select" || tool === "text";
  $("drawingOptions").classList.toggle("erasing", tool === "erase");
  $("drawingOptions").dataset.forTool = tool;
  $("eraseOptions").hidden = tool !== "erase";
  $("selectionOptions").hidden = tool !== "select" || !selection.item;
  textBox.syncFormat({ quiet: true });
  const canOpen = hasToolSettings();
  const textDock = !$("textFormat").hidden && $("textFormat").parentElement === $("toolOptions");
  const space = inlineToolOptionsSpace(), side = ["left", "right"].includes(document.body.dataset.landscapeDock);
  const ownRow = space < 220 && !chromeState.compact && !side;
  const fits = space >= 220 || ownRow;
  const useInline = !optionsPopped && fits;
  const opts = $("toolOptions");
  opts.classList.toggle("inline", useInline);
  opts.classList.toggle("inline-row", useInline && ownRow);
  if (useInline) {
    opts.style.left = "";
    opts.hidden = chromeState.compact || !canOpen;
    $("toolbarToggle").hidden = true;
  } else {
    const usual = (optionsOpen || optionsPopped) && (["draw", "highlight", "shape", "tape", "erase", "text"].includes(tool) || (tool === "select" && selection.item));
    opts.hidden = chromeState.compact || !(usual || textDock);
    $("toolbarToggle").hidden = !canOpen;
  }
  $("toolbarToggle").setAttribute("aria-expanded", String(!opts.hidden));
  syncChoices();
  placeToolOptions();
  if (!opts.hidden && !useInline && !toolOptionsPlace) {
    const anchor = document.querySelector(`#toolbar [data-tool="${tool}"]`), bar = $("toolbar").getBoundingClientRect();
    if (side) {
      opts.style.left = "";
    } else if (anchor && !matchMedia("(max-width: 700px)").matches) {
      const z = uiZoom();
      const left = (anchor.getBoundingClientRect().left - bar.left) / z;
      const barWidth = bar.width / z;
      opts.style.left = `${Math.max(8, Math.min(left, barWidth - opts.offsetWidth - 8))}px`;
    }
  }
  toolMirror.show(optionsPopped && fits && !opts.hidden && !chromeState.compact, ownRow);
  const mirror = $("toolOptionsMirror");
  const isPhone = matchMedia("(max-width: 700px)").matches;
  const bottomDock = document.body.dataset.landscapeDock === "bottom" || isPhone;
  const navEl = document.querySelector("#editor > .navigation");
  const navH = bottomDock && navEl && !navEl.hidden ? Math.ceil(navEl.getBoundingClientRect().height / uiZoom()) : 0;
  $("toolbar").style.setProperty("--nav-h", `${navH}px`);
  if (!opts.classList.contains("placed")) {
    if (!useInline && !side && bottomDock) {
      const extraMirror = !isPhone && mirror && !mirror.hidden && ownRow ? mirror.offsetHeight : 0;
      opts.style.top = "";
      opts.style.bottom = `calc(100% + ${navH + extraMirror + 8}px)`;
    } else if (!useInline && !side && mirror && !mirror.hidden && ownRow) {
      opts.style.bottom = "";
      opts.style.top = `calc(100% + ${mirror.offsetHeight + 8}px)`;
    } else {
      opts.style.top = "";
      opts.style.bottom = "";
    }
  }
  const settingsLabel = opts.hidden ? "Show tool settings" : "Hide tool settings";
  $("toolbarToggle").setAttribute("aria-label", settingsLabel);
  $("toolbarToggle").title = settingsLabel;
}
const TOOL_PLACE_KEY = "notecomplete-tool-options-place";
let toolOptionsPlace = null;
try { const v = JSON.parse(localStorage.getItem(TOOL_PLACE_KEY) || "null"); if (Number.isFinite(v?.x) && Number.isFinite(v?.y)) toolOptionsPlace = v; } catch {   }
function placeToolOptions() {
  const opts = $("toolOptions"), placed = !!toolOptionsPlace && !opts.classList.contains("inline");
  opts.classList.toggle("placed", placed);
  if (!placed) { opts.style.top = ""; opts.style.bottom = ""; opts.style.left = ""; if (opts.style.position) opts.style.position = ""; return; }
  const z = uiZoom(), vw = innerWidth / z, vh = innerHeight / z;
  const w = opts.offsetWidth || 200, h = opts.offsetHeight || 40;
  opts.style.left = `${Math.max(4, Math.min(vw - w - 4, toolOptionsPlace.x))}px`;
  opts.style.top = `${Math.max(4, Math.min(vh - h - 4, toolOptionsPlace.y))}px`;
}
function resetToolOptionsPlace() {
  toolOptionsPlace = null;
  try { localStorage.removeItem(TOOL_PLACE_KEY); } catch {   }
  $("toolOptions").style.left = "";
  toolOptions();
}
$("toolOptionsGrip").addEventListener("pointerdown", (down) => {
  if (down.button !== 0) return;
  down.preventDefault();
  const z0 = uiZoom();
  const opts = $("toolOptions"), r = opts.getBoundingClientRect(), dx = down.clientX / z0 - r.left / z0, dy = down.clientY / z0 - r.top / z0;
  const grip = $("toolOptionsGrip");
  try { grip.setPointerCapture(down.pointerId); } catch {   }
  opts.classList.add("dragging");
  const move = (e) => { const z = uiZoom(); toolOptionsPlace = { x: Math.round(e.clientX / z - dx), y: Math.round(e.clientY / z - dy) }; placeToolOptions(); };
  const up = () => {
    grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); grip.removeEventListener("pointercancel", up);
    opts.classList.remove("dragging");
    if (toolOptionsPlace) { try { localStorage.setItem(TOOL_PLACE_KEY, JSON.stringify(toolOptionsPlace)); } catch {   } status("Tool settings stay here. Double-click their grip (or View → Reset tool settings position) to put them back."); }
  };
  grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up); grip.addEventListener("pointercancel", up);
});
$("toolOptionsGrip").addEventListener("dblclick", resetToolOptionsPlace);
$("resetToolOptionsPlace").onclick = resetToolOptionsPlace;
addEventListener("resize", () => toolOptionsPlace && placeToolOptions());
function setCompact(compact) {
  const changed =
    document.body.classList.contains("compact-chrome") !== compact;
  document.body.classList.toggle("compact-chrome", compact);
  chromeState.compact = compact;
  toolOptions();
  if (changed) {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        chromeState.anchor = $("viewport").scrollTop;
      }),
    );
  }
}
$("toolbarToggle").onclick = () => {
  cancelGesture();
  if (!hasToolSettings()) return;
  optionsOpen = $("toolOptions").hidden;
  if (optionsOpen && chromeState.compact) setCompact(false);
  else toolOptions();
};
async function action(op, args = {}, hold = null) {
  if (!doc || editing) return letGo(hold);
  mutationPending++;
  const token = epoch;
  try {
    const result = await mutate(op, args);
    if (token !== epoch || result?.unchanged) return;
    if (op === "draw") {
      const line = args.line;
      const name = line.shape && !args.recognized ? "shape" : line.tool === 1 ? "highlight" : line.tool === 2 ? "tape" : "draw";
      recordColourUse(name, line.rgba);
    } else if (op === "editText" || (op === "image" && args.image?.text)) {
      recordColourUse("text", (args.text || args.image?.text)?.rgba);
    }
    if (addedStore?.recording?.mode === "animation" && addedStore.recording.here) {
      if (op === "draw") {
        const drawnId = drawnItems.get(result)?.id ?? `new:${result.edit_count - 1}`;
        addedStore.recordTiming(drawnId, args.page ?? page);
      } else if (op === "drawMany") {
        const count = (args.lines?.length || 0) + (args.images?.length || 0);
        for (let k = count; k > 0; k--) {
          addedStore.recordTiming(`new:${result.edit_count - k}`, args.page ?? page);
        }
      }
    }
    if (edited(op, args, result)) return;
    if (op === "draw" && args.line.shape && !args.recognized && !gesture && collab?.role !== "tablet") {
      document.querySelector("[data-tool=select]").click();
      selection.selectId(args.page ?? page, drawnItems.get(result)?.id ?? `new:${result.edit_count - 1}`);
    } else if (selection.item) {
      selection.selectId(selection.item.page, selection.item.id);
    }
    if (hold) hold.revision = revision;
    showEdit(op, args, result);
    if (collab?.role !== "tablet" && op === "restack") status(`${RESTACKED[args.to] || "Moved."} You can undo this change.`);
    if (collab?.role !== "tablet" && op === "lock") status(args.locked ? "Locked in place: it cannot be selected, moved or erased. Click it again to unlock." : "Unlocked.");
  } catch (e) {
    if (token === epoch) status(e.message, true);
  } finally {
    mutationPending--;
    letGo(hold);
    if (token === epoch) {
      const targets = Number.isInteger(args.page) && panels[args.page]
        ? new Set([panels[args.page], panels[selection.item?.page]].filter(Boolean))
        : panels;
      for (const p of targets) {
        if (gesture?.panel !== p) {
          if (p.overlay?.childElementCount) {
            for (const child of [...p.overlay.children]) if (!kept(child)) child.remove();
          }
          if (selection.item?.page === p.index || p.el?.querySelector(":scope > .selection-overlay")) shapeHandles(p);
        }
      }
    }
  }
}
function edited(op, args, result) {
  if (op !== "undo" && op !== "redo") {
    wrUndoTimeline.push("doc");
    wrRedoTimeline.length = 0;
  }
  const prevDoc = doc;
  if (collab?.role !== "tablet") dirty = changed = true;
  revision++;
  projectModelController?.invalidate?.();
  if (!Array.isArray(result?.page_sizes)) {
    if (prevDoc && result) {
      Object.assign(prevDoc, {
        can_undo: result.can_undo ?? prevDoc.can_undo,
        can_redo: result.can_redo ?? prevDoc.can_redo,
        edit_count: result.edit_count ?? prevDoc.edit_count,
      });
    }
    doc = prevDoc;
    savedState();
    return false;
  }
  doc = result;
  savedState();
  const audioStateKey = (d) => `${d?.audio?.length || 0}:${(d?.recordings || []).map((r) => `${r.id}${r.animation ? "a" : ""}`).join(",")}`;
  if (op === "deleteAudio" || op === "stripAudioMedia" || ((op === "undo" || op === "redo") && audioStateKey(result) !== audioStateKey(prevDoc))) {
    audio.setNative(result.audio || [], result.recordings || []);
    recordingState();
  }
  const sameOrder = !Array.isArray(result.page_order) || result.page_order.every((slot, i) => slot === panels[i]?.slot);
  if (result.canvas && result.pages === panels.length && sameOrder) {
    let grew = false;
    result.page_sizes.forEach((size, i) => {
      if (size[0] === panels[i].size[0] && size[1] === panels[i].size[1]) return;
      panels[i].size = size;
      panels[i].el.style.aspectRatio = size.join("/");
      panels[i].overlay?.setAttribute("viewBox", `0 0 ${size[0]} ${size[1]}`);
      const svg = panels[i].render?.querySelector(":scope > svg");
      if (svg) svg.setAttribute("viewBox", `0 0 ${size[0]} ${size[1]}`);
      if (panels[i].liveCanvas) releaseLiveCanvas(panels[i]);
      panels[i].canvasGrew = true;
      grew = true;
    });
    if (grew) {
      resize();
      return false;
    }
  }
  const orderChanged = Array.isArray(result.page_order) && (result.page_order.length !== panels.length || result.page_order.some((slot, i) => slot !== panels[i].slot));
  if (orderChanged || result.pages !== panels.length || result.page_sizes.some((s, i) => s[0] !== panels[i].size[0] || s[1] !== panels[i].size[1])) {
    let focus = args.focus;
    if (focus === undefined) {
      const currentSlot = panels[page]?.slot;
      const movedTo = currentSlot !== undefined && Array.isArray(result.page_order) ? result.page_order.indexOf(currentSlot) : -1;
      focus = movedTo >= 0 ? movedTo : Math.min(page, result.pages - 1);
    }
    const msg = op === "resizePage" ? "Page resized. You can undo this change."
      : op === "resizePages" ? `All ${result.pages} pages resized. One undo restores them.`
      : op === "setPageBackgrounds" ? `Updated background on ${args.pages.length} page${args.pages.length === 1 ? "" : "s"}. One undo restores it.`
      : op === "deletePage" ? "Page deleted. You can undo this change."
      : op === "movePage" ? "Page moved. You can undo this change."
      : undefined;
    restructure(result, focus, msg);
    return true;
  }
  return false;
}
function showEdit(op, args, result) {
  updateTools(result, { light: op === "draw" });
  if (op !== "draw" && Array.isArray(result.layers)) layerPanel(result.layers);
  const only = ["draw", "drawMany", "erase", "remove", "lock", "restack", "image", "editText", "adjust", "crop", "resize"].includes(op) ? args.page : null;
  const fullView = Boolean(result?.size && Array.isArray(result?.layers));
  const newBackground = op === "setPageBackgrounds" || op === "replacePdfText";
  const affected = newBackground && Array.isArray(args.pages) ? new Set(args.pages.map((p) => p.page)) : null;
  const bgDirty = newBackground || op === "undo" || op === "redo";
  const list = only != null ? (panels[only] ? [panels[only]] : []) : panels;
  for (const p of list) {
    if (affected && !affected.has(p.index)) continue;
    p.edits = pageEdits(p) + 1;
    p.token++;
    if (bgDirty) {
      p.el.querySelector(":scope > .pdf-edit-layer")?.remove();
      const keepLoaded = p.near || Math.abs(p.index - page) <= 1;
      if (!keepLoaded) p.view = null;
      if (newBackground || p.thumbnailReady || p.thumbUrl || keepLoaded) {
        p.thumbnailReady = false;
        updatePagePreview(p, true);
      }
    }
    if (!(p.near || Math.abs(p.index - page) <= 1)) {
      if (p.render && gesture?.panel !== p) unmountPage(p);
      continue;
    }
    if (op === "draw" && p.index === result.page && addDrawn(p, result)) continue;
    if (op === "draw" && !args.line?.shape && p.index === result.page) laterRender(p, result);
    else renderPage(p, fullView && p.index === result.page ? result : undefined);
  }
  if (op === "setPageBackgrounds" && Array.isArray(args.pages))
    status(`Updated background on ${args.pages.length} page${args.pages.length === 1 ? "" : "s"}. One undo restores it.`);
}
function addDrawn(p, view) {
  const made = drawnItems.get(view);
  if (!made?.drawn || made.base !== p.view || p.shown !== p.view || p.loading) return false;
  if (p.canvasGrew) { p.canvasGrew = false; return false; }
  const svg = p.render?.isConnected && p.render.parentNode === p.el ? p.render.querySelector(":scope > svg") : null;
  if (!svg) return false;
  const expectedVb = `0 0 ${p.size[0]} ${p.size[1]}`;
  if (svg.getAttribute("viewBox") !== expectedVb) svg.setAttribute("viewBox", expectedVb);
  if (p.overlay?.getAttribute("viewBox") !== expectedVb) p.overlay?.setAttribute("viewBox", expectedVb);
  const holder = document.createElementNS(ns, "g");
  holder.innerHTML = made.drawn.item;
  if (holder.childElementCount !== 1 || !placeDrawnItem(svg, made.drawn, holder.firstElementChild)) return false;
  Object.assign(p.view, view);
  p.viewRevision = revision;
  clearTimeout(p.renderTimer);
  p.pendingView = null;
  viewCache.put(p.index, p.view, viewCache.pageGeneration(p.index));
  if (p.inkItems != null) p.inkItems++;
  if (made.drawn.tape) {
    paintTapes(p.render, p.index);
    applyTapes(p);
  }
  keepHeld(p, revision, true);
  if (gesture?.panel !== p && (tool === "select" || p.view?.shapes?.length)) shapeHandles(p);
  updatePagePreview(p);
  return true;
}
const RENDER_PAUSE = 300;
function laterRender(p, result) {
  clearTimeout(p.renderTimer);
  p.pendingView = result;
  p.pendingRevision = revision;
  const due = () => {
    if (p.pendingRevision !== revision) return;
    if (gesture?.panel === p) { p.renderTimer = setTimeout(due, RENDER_PAUSE); return; }
    const view = p.pendingView;
    p.pendingView = null;
    renderPage(p, view);
  };
  p.renderTimer = setTimeout(due, RENDER_PAUSE);
}
async function applyShared({ op, args }, mine, live = null) {
  let held = false;
  try {
    const result = await viewAfter(await call(op, args));
    if (!mine && doc && !result?.unchanged && !edited(op, args, result)) {
      if (live && panels[args.page]) {
        holdInk(panels[args.page], live).revision = revision;
        held = true;
      }
      showEdit(op, args, result);
    }
    return result;
  } finally {
    if (!held) live?.remove();
  }
}
const { ensureEditableLayer, layerPanel, syncInk } = layerPanelController({
  $,
  action,
  audio,
  resize,
  status,
  app: {
    get activeLayer() { return activeLayer; }, set activeLayer(v) { activeLayer = v; },
    get doc() { return doc; },
    get panels() { return panels; },
  },
});
function cancelGesture() {
  selection.cancel();
  const g = gesture;
  gesture = null;
  clearLiveCanvas(g);
  if (!g) return;
  if (g.tool === "pan") { cancelAnimationFrame(g.frame); pagesScroll.end(); }
  clearTimeout(g.holdTimer);
  collab?.drawn(g, true);
  if (g.tool === "grab-move") {
    g.grab.el.removeAttribute("transform");
    if (g.movedEls) {
      for (const [el, prev] of g.movedEls) {
        if (prev) el.setAttribute("transform", prev);
        else el.removeAttribute("transform");
      }
    }
    if (grabbed === g.grab) $("grabMenu").hidden = false;
  } else if (g.tool === "grab") {
    g.el.remove();
    if (g.hidMenu && grabbed) $("grabMenu").hidden = false;
  } else for (const child of [...(g.panel.overlay?.children || [])]) if (!kept(child)) child.remove();
  if (g.hidden) g.hidden.style.visibility = "";
  shapeHandles(g.panel);
  if (g.panel.el.hasPointerCapture(g.id))
    g.panel.el.releasePointerCapture(g.id);
  if (g.panel.stale) {
    g.panel.stale = false;
    renderPage(g.panel);
  }
}
const kept = (el) => el.classList.contains("pending-ink") || el.classList.contains("remote-ink");
function displayPoint(e, p, r = p.el.getBoundingClientRect()) {
  const [dw, dh] = displaySizeFor(p);
  return [
    ((e.clientX - r.left) / r.width) * dw,
    ((e.clientY - r.top) / r.height) * dh,
  ];
}
function point(e, p, r = p.el.getBoundingClientRect()) {
  const t = pageTransform(p);
  if (!t) {
    return [
      Math.max(
        0,
        Math.min(p.size[0], ((e.clientX - r.left) / r.width) * p.size[0]),
      ),
      Math.max(
        0,
        Math.min(p.size[1], ((e.clientY - r.top) / r.height) * p.size[1]),
      ),
    ];
  }
  const [dx, dy] = displayPoint(e, p, r);
  const sp = displayToSourcePoint(t, [dx, dy]);
  return [
    Math.max(0, Math.min(p.size[0], sp.x)),
    Math.max(0, Math.min(p.size[1], sp.y)),
  ];
}
const PEN_ACTIVE_MS = 10 * 60_000, TOUCH_PAN_SLOP = 8, PEN_TOUCH_GUARD_MS = 60;
installNativeHoverBridge();
let lastPen = -Infinity, lastPenWrote = -Infinity;
const penOnPage = new Set();
const penInContact = () => penOnPage.size > 0;
const penJustWrote = () => performance.now() - lastPenWrote < PEN_TOUCH_GUARD_MS;
const notePen = (e) => {
  if (e.pointerType === "pen") {
    lastPen = performance.now();
    const hoverEvent = !e.buttons && (e.type === "pointermove" || e.type === "pointerover");
    if (!hoverEvent) lastPenWrote = lastPen;
    if (e.type === "pointerdown" && e.target.closest?.(".sheet")) penOnPage.add(e.pointerId);
    if (e.type === "pointerup" || e.type === "pointercancel" || (e.type === "pointermove" && !e.buttons && !e.pressure)) penOnPage.delete(e.pointerId);
  }
  if (e.type === "pointerdown") {
    const touchy = e.pointerType !== "mouse";
    document.body.classList.toggle("touch-pointer", touchy);
    if (touchy && e.target.closest?.(".sheet") && !e.target.closest?.(".pdf-touch-sel-handle, .zh-select-bar, .rv-code-actions, .rv-build-pill, .rv-review-bar")) window.getSelection()?.removeAllRanges();
  }
  if (e.type === "pointermove" && e.pointerType === "mouse" && (e.movementX || e.movementY) && document.body.classList.contains("touch-pointer")) {
    document.body.classList.remove("touch-pointer");
  }
};
for (const type of ["pointerdown", "pointermove", "pointerover", "pointerup", "pointercancel"]) window.addEventListener(type, notePen, { capture: true, passive: true });
let smoothingOn = true;
try { smoothingOn = localStorage.getItem("notecomplete-pen-smoothing") !== "0"; } catch {   }
const smoothingSwitch = () => {
  $("penSmoothToggle").setAttribute("aria-checked", String(smoothingOn));
  $("smoothToolToggle").setAttribute("aria-pressed", String(smoothingOn));
};
$("smoothToolToggle").onclick = () => $("penSmoothToggle").click();
smoothingSwitch();
$("penSmoothToggle").onclick = () => {
  smoothingOn = !smoothingOn;
  try { localStorage.setItem("notecomplete-pen-smoothing", smoothingOn ? "1" : "0"); } catch {   }
  smoothingSwitch();
  status(smoothingOn ? "Pen smoothing on." : "Pen smoothing off: strokes follow the pen exactly.");
};
const { penHoverEnabled } = penHoverAndTips({
  $,
  closeMenus,
  status,
  uiZoom,
  app: {
    get doc() { return doc; },
    get eraserRadius() { return eraserRadius; },
    get panels() { return panels; },
    get tool() { return tool; },
  },
});
const penActive = () => performance.now() - lastPen < PEN_ACTIVE_MS;
const FINGER_PANS = new Set(["draw", "highlight", "erase", "tape", "shape", "select", "grab"]);
let viewOnlyToldAt = -Infinity;
let highlightRequest = 0;
function pointerDown(e, p) {
  highlightRequest++;
  if (collab?.readOnly && (e.pointerType === "pen" || tool !== "pan")) {
    if (e.timeStamp - viewOnlyToldAt > 4000) {
      viewOnlyToldAt = e.timeStamp;
      status("This note is shared view-only: you can read it and its notes, and follow along. To draw, ask the host to share it for editing.", true);
    }
    if (tool !== "pan") { chooseTool("pan"); return; }
  }
  if (thumbsDue.size) refreshThumbnailsSoon();
  if (gesture) {
    if (e.pointerId === gesture.id) return;
    const penQuiet = e.pointerType === "touch" && e.timeStamp - (gesture.lastAt ?? -Infinity) > 250;
    if (gesture.pen && gesture.lastClient && (e.pointerType === "pen" || penQuiet)) {
      const [clientX, clientY] = gesture.lastClient;
      pointerUp({ pointerId: gesture.id, clientX, clientY, timeStamp: e.timeStamp });
    } else {
      cancelGesture();
      if (e.pointerType !== "pen") return;
    }
  }
  if (!doc || editing || !p.view || e.button !== 0) return;
  if (e.target.closest?.(".pdf-touch-sel-handle, .zh-select-bar, .rv-code-actions, .rv-build-pill, .rv-review-bar") || touchPdfSelect?.isDragging()) return;
  if (e.target.closest?.(".ink-link") && (tool === "pan" || tool === "select")) return;
  setPage(p.index);
  const sharedPan = collab?.touchPans(e);
  const touchPan = sharedPan || (e.pointerType === "touch" && (tool === "pan" || (penActive() && FINGER_PANS.has(tool))));
  const textTap = tool === "text" && e.pointerType !== "mouse" && !textBox.active;
  if (tool === "pdfedit" && !touchPan) {
    if (!e.target.closest?.(".text-editor, .text-discard")) pdfEdit.down(e, p);
    return;
  }
  if (!touchPan && selection.down(e, p, tool)) return;
  if (tool === "pan" || touchPan || textTap) {
    if (!touchPan && !textTap && e.pointerType === "mouse" && e.target.closest?.(".text-layer tspan")) return;
    window.getSelection()?.removeAllRanges();
    e.preventDefault();
    gesture = {
      id: e.pointerId,
      tool: "pan",
      panel: p,
      speed: e.pointerType === "mouse" ? null : new VelocityTracker(),
      slop: e.pointerType === "touch" ? TOUCH_PAN_SLOP : 0,
      x: e.clientX,
      y: e.clientY,
      left: $("viewport").scrollLeft,
      top: $("viewport").scrollTop,
      text: textTap ? point(e, p) : null,
    };
    pagesScroll.begin();
    p.el.setPointerCapture(e.pointerId);
    find.fastOcr.noteActivity("panning");
    return;
  }
  if (tool === "text") {
    e.preventDefault();
    const at = point(e, p);
    if (textBox.active || e.button !== 0 || e.pointerType !== "mouse") {
      textBox.open(p, at);
      return;
    }
    const startX = e.clientX, startY = e.clientY, pointerId = e.pointerId, noteToken = epoch;
    let lastEv = e, finished = false, picked = null, startedDrag = false, holdTimer = 0;
    const cleanup = () => {
      clearTimeout(holdTimer);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
    };
    const startDrag = () => {
      if (finished || startedDrag || !picked || noteToken !== epoch || tool !== "text") return;
      startedDrag = true;
      finished = true;
      cleanup();
      selection.dragItem(lastEv, p, picked, { keepTool: true });
    };
    const onMove = (ev) => {
      if (ev.pointerId !== pointerId || finished) return;
      lastEv = ev;
      if (picked && Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) startDrag();
    };
    const onUp = (ev) => {
      if (ev.pointerId !== pointerId || finished) return;
      finished = true;
      cleanup();
      if (noteToken === epoch && tool === "text") textBox.open(p, at);
    };
    const onCancel = (ev) => {
      if (ev.pointerId !== pointerId || finished) return;
      finished = true;
      cleanup();
    };
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    call("pick", { page: p.index, x: at[0], y: at[1], tolerance: 4 }).then((item) => {
      if (finished || noteToken !== epoch || tool !== "text") return;
      if (item?.kind !== "text") {
        finished = true;
        cleanup();
        textBox.open(p, at);
        return;
      }
      picked = item;
      if (Math.hypot(lastEv.clientX - startX, lastEv.clientY - startY) > 5) {
        startDrag();
      } else {
        holdTimer = setTimeout(startDrag, 220);
      }
    }).catch(() => {
      if (finished) return;
      finished = true;
      cleanup();
      if (noteToken === epoch && tool === "text") textBox.open(p, at);
    });
    return;
  }
  if (tool === "lock") {
    e.preventDefault();
    const [x, y] = point(e, p), note = epoch;
    call("pickLock", { page: p.index, x, y, tolerance: 8 * p.size[0] / p.el.getBoundingClientRect().width })
      .then((item) => {
        if (note !== epoch || tool !== "lock") return;
        if (!item) return status("Nothing to lock here. Click a stroke, shape, image or text box.");
        return action("lock", { page: p.index, itemId: item.id, locked: !item.locked });
      })
      .catch((error) => status(error.message, true));
    return;
  }
  if (tool === "grab") {
    e.preventDefault();
    const start = point(e, p);
    const from = [e.clientX, e.clientY], slop = e.pointerType === "touch" ? 12 : 4;
    if (grabbed?.page === p.index && e.target === grabbed.el) {
      const movedEls = grabItemElements(p, grabbed.rect).map((el) => [el, el.getAttribute("transform") || ""]);
      gesture = { id: e.pointerId, tool: "grab-move", panel: p, start, from, slop, grab: grabbed, movedEls };
    } else {
      const el = document.createElementNS(ns, "rect");
      el.setAttribute("class", "grab-rect");
      gesture = { id: e.pointerId, tool, panel: p, start, points: [start], el, from, slop };
    }
    p.el.setPointerCapture(e.pointerId);
    return;
  }
  if (tool !== "erase" && !ensureEditableLayer()) {
    return;
  }
  e.preventDefault();
  const start = point(e, p),
    width = tool === "erase" ? eraserRadius() * 2 : Number($("width").value),
    color = $("color").value;
  const el = document.createElementNS(ns, "polyline"),
    dot = document.createElementNS(ns, "circle");
  for (const [k, v] of Object.entries({
    fill: "none",
    stroke: tool === "erase" ? "#ed6b55" : color,
    "stroke-width": width,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    opacity: tool === "erase" ? 0.3 : tool === "highlight" ? 0.5 : tool === "tape" ? 0.85 : 1,
  }))
    el.setAttribute(k, v);
  const box = (tool === "tape" && $("tapeMode").value === "box") || (tool === "highlight" && $("highlightMode").value === "box");
  if (tool === "tape" || box) el.setAttribute("stroke-linecap", "butt");
  dot.setAttribute("r", width / 2);
  dot.setAttribute("fill", tool === "erase" ? "#ed6b55" : color);
  if (tool === "highlight") for (const part of [el, dot]) part.style.mixBlendMode = "multiply";
  dot.setAttribute(
    "opacity",
    tool === "highlight" ? 0.5 : tool === "erase" ? 0.3 : 1,
  );
  p.overlay.append(el, dot);
  find.fastOcr.noteActivity("drawing");
  gesture = {
    id: e.pointerId,
    tool,
    box,
    rect: p.el.getBoundingClientRect(),
    straight: tool === "tape" || (tool === "highlight" && $("highlightMode").value === "straight"),
    panel: p,
    points: [start],
    displayPoints: tool === "erase" && pageTransform(p) ? [displayPoint(e, p)] : null,
    start,
    width,
    color,
    layer: activeLayer,
    el,
    dot,
    pen: e.pointerType === "pen",
    smooth: smoothingOn && (tool === "draw" || (tool === "highlight" && $("highlightMode").value === "free")) ? (e.pointerType === "mouse" ? 0.6 : 0.35) : 0,
    pressures: [e.pressure],
    sampledAt: e.timeStamp,
    kind: tool === "shape" ? $("shape").value : null,
  };
  if (gesture.pen && tool === "draw" && pressureOn()) {
    gesture.ink = document.createElementNS(ns, "path");
    gesture.ink.setAttribute("fill", color);
    el.style.display = "none";
    p.overlay.append(gesture.ink);
  }
  if (tool === "tape" && !box) {
    gesture.stripes = document.createElementNS(ns, "path");
    gesture.stripes.setAttribute("fill", "#fff");
    gesture.stripes.setAttribute("fill-opacity", "0.42");
    p.overlay.append(gesture.stripes);
  }
  if (fastLiveInk && !box && !gesture.straight && (tool === "draw" || tool === "highlight" || tool === "erase")) {
    const live = liveCanvasFor(p, gesture.rect);
    if (live) {
      gesture.live = { ...live, drawn: 0 };
      gesture.live.canvas.style.opacity = tool === "highlight" ? "0.5" : tool === "erase" ? "0.3" : "1";
      gesture.live.canvas.style.mixBlendMode = tool === "highlight" ? "multiply" : "";
      dot.style.display = "none";
      gesture.dotHidden = true;
    }
  }
  if (tool === "highlight" && $("highlightMode").value === "text") startTextHighlight(gesture);
  p.el.setPointerCapture(e.pointerId);
  preview();
}
function startTextHighlight(g) {
  const layer = g.panel.textLayer;
  const words = readingOrder(textLines({ pdf: layer?.pdf || [], ocr: layer?.ocr || [] }));
  if (!words.length) {
    g.straight = true;
    status("No text to pick on this page (yet): drawing a straight highlight. Text mode needs a PDF page with text.");
    return;
  }
  g.textMode = { words, anchor: nearestWord(words, g.start), at: nearestWord(words, g.start), bands: [], preview: document.createElementNS(ns, "g") };
  g.el.style.display = "none";
  g.dot.style.display = "none";
  g.textMode.preview.style.mixBlendMode = "multiply";
  g.panel.overlay.append(g.textMode.preview);
  showTextBands(g);
}
function showTextBands(g) {
  const t = g.textMode;
  t.bands = bandsFor(t.words, t.anchor, t.at);
  t.preview.replaceChildren(...t.bands.map((b) => {
    const rect = document.createElementNS(ns, "rect");
    const line = bandLine(b, [0, 0, 0], 0);
    rect.setAttribute("x", line.points[0][0]);
    rect.setAttribute("y", b.y0 - line.width * 0.04);
    rect.setAttribute("width", line.points[1][0] - line.points[0][0]);
    rect.setAttribute("height", line.width);
    rect.setAttribute("fill", g.color);
    rect.setAttribute("opacity", 0.5);
    return rect;
  }));
}
let previewFrame = 0;
const LIVE_CANVAS_IDLE_MS = 3000;
function releaseLiveCanvas(p) {
  if (!p) return;
  clearTimeout(p.liveCanvasTimer);
  p.liveCanvasTimer = 0;
  p.liveCanvasLayout = null;
  if (p.liveCanvas) {
    p.liveCanvas.width = 0;
    p.liveCanvas.height = 0;
    p.liveCanvas.remove();
    p.liveCanvas = null;
  }
}
function releaseAllLiveCanvases() {
  for (const p of panels) releaseLiveCanvas(p);
}
function liveCanvasFor(p, rect) {
  clearTimeout(p.liveCanvasTimer);
  p.liveCanvasTimer = 0;
  for (const other of panels) if (other !== p && other.liveCanvas) releaseLiveCanvas(other);
  const vp = $("viewport")?.getBoundingClientRect() || null;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  let canvas = p.liveCanvas;
  const connected = Boolean(canvas && canvas.isConnected && canvas.parentNode === p.el);
  let layout = connected && liveCanvasCovers(p.liveCanvasLayout, p.size, rect, vp, dpr) ? p.liveCanvasLayout : null;
  if (!layout) {
    layout = liveCanvasLayout(p.size, rect, vp, dpr);
    if (!layout) return null;
  }
  if (!connected) {
    canvas = document.createElement("canvas");
    canvas.className = "live-ink";
    p.overlay.before(canvas);
    p.liveCanvas = canvas;
  }
  const layoutChanged = p.liveCanvasLayout !== layout;
  if (layoutChanged) {
    canvas.style.left = `${layout.leftPct}%`;
    canvas.style.top = `${layout.topPct}%`;
    canvas.style.width = `${layout.widthPct}%`;
    canvas.style.height = `${layout.heightPct}%`;
    p.liveCanvasLayout = layout;
  }
  const resized = canvas.width !== layout.width || canvas.height !== layout.height;
  if (resized) {
    canvas.width = layout.width;
    canvas.height = layout.height;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    releaseLiveCanvas(p);
    return null;
  }
  if (layoutChanged && !resized) ctx.clearRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx, layout, ox: layout.ox, oy: layout.oy, sx: layout.sx, sy: layout.sy };
}
function clearLiveCanvas(g) {
  if (!g?.live) return;
  const c = g.live.canvas, ctx = g.live.ctx;
  if (ctx && c.width > 0 && c.height > 0) ctx.clearRect(0, 0, c.width, c.height);
  c.style.opacity = "";
  c.style.mixBlendMode = "";
  const p = g.panel;
  g.live = null;
  if (p && p.liveCanvas === c) {
    clearTimeout(p.liveCanvasTimer);
    p.liveCanvasTimer = setTimeout(() => {
      p.liveCanvasTimer = 0;
      if (gesture?.panel === p && gesture?.live?.canvas === c) return;
      releaseLiveCanvas(p);
    }, LIVE_CANVAS_IDLE_MS);
  } else {
    c.width = 0;
    c.height = 0;
    c.remove();
  }
}
function drawLiveCanvas(g) {
  const l = g.live;
  if (!l || !l.ctx) return false;
  const pts = g.points, n = pts.length;
  if (n <= l.drawn) return true;
  const pad = Math.max(4, (g.width || 4) * 1.2);
  for (let i = l.drawn; i < n; i++) {
    if (!liveCanvasContainsPoint(l.layout, pts[i][0], pts[i][1], pad)) {
      clearLiveCanvas(g);
      return false;
    }
  }
  const ctx = l.ctx;
  if (g.ink) {
    const prevBase = g.base;
    const { pressure } = stylusPressure(g);
    if (pressure?.length) {
      const stable = l.drewPressure && l.pressureStable && g.base === prevBase && g.base !== undefined;
      if (stable) {
        drawPressureInkOnCanvas(ctx, pts, pressure, l.layout, g.color, Math.max(0, l.drawn - 2));
      } else {
        ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
        drawPressureInkOnCanvas(ctx, pts, pressure, l.layout, g.color, 0);
        l.pressureStable = g.base !== undefined && extentSoFar(g) >= LARGE_STROKE;
      }
      l.drawn = n;
      l.drewPressure = true;
      return true;
    }
  }
  if (l.drewPressure) {
    ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
    l.drawn = 0;
    l.drewPressure = false;
  }
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = g.tool === "erase" ? "#ed6b55" : g.color;
  ctx.globalAlpha = 1;
  ctx.lineWidth = Math.max(1, g.width * ((l.sx + l.sy) / 2));
  ctx.beginPath();
  if (n === 1) {
    const x = (pts[0][0] - l.ox) * l.sx, y = (pts[0][1] - l.oy) * l.sy;
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
  } else {
    const start = Math.max(0, l.drawn - 1);
    ctx.moveTo((pts[start][0] - l.ox) * l.sx, (pts[start][1] - l.oy) * l.sy);
    for (let i = start + 1; i < n; i++) ctx.lineTo((pts[i][0] - l.ox) * l.sx, (pts[i][1] - l.oy) * l.sy);
  }
  ctx.stroke();
  ctx.restore();
  l.drawn = n;
  return true;
}
function previewSoon() {
  if (!previewFrame) previewFrame = requestAnimationFrame(() => { previewFrame = 0; preview(); });
}
function flushPreview() {
  if (!previewFrame) return;
  cancelAnimationFrame(previewFrame);
  previewFrame = 0;
  preview();
}
function showPoints(g) {
  const list = g.el.points, svg = g.el.ownerSVGElement;
  if (g.shown?.of === g.points && list && svg && list.numberOfItems === g.shown.count && g.shown.count <= g.points.length) {
    for (let i = g.shown.count; i < g.points.length; i++) {
      const q = svg.createSVGPoint();
      q.x = g.points[i][0]; q.y = g.points[i][1];
      list.appendItem(q);
    }
  } else {
    g.el.setAttribute("points", g.points.map((p) => p.join(",")).join(" "));
  }
  g.shown = { of: g.points, count: g.points.length };
}
function showInk(g) {
  const { pressure } = stylusPressure(g);
  if (!pressure?.length) {
    g.el.style.display = "";
    g.ink.removeAttribute("d");
    return false;
  }
  g.el.style.display = "none";
  g.ink.setAttribute("d", runOutline(g.points, pressure));
  g.dot.style.display = "none";
  return true;
}
function preview() {
  const g = gesture;
  if (!g || g.tool === "pan" || g.textMode) return;
  if (g.tool === "grab-move") {
    if (g.offset) {
      const tx = `translate(${g.offset.join(" ")})`;
      g.grab.el.setAttribute("transform", tx);
      if (g.movedEls) {
        for (const [el, prev] of g.movedEls) {
          el.setAttribute("transform", prev ? `${tx} ${prev}` : tx);
        }
      }
    }
    return;
  }
  if (g.tool === "grab") {
    const [x, y, w, h] = grabRect(g);
    for (const [k, v] of Object.entries({ x, y, width: w, height: h })) g.el.setAttribute(k, v);
    return;
  }
  if (g.live && drawLiveCanvas(g)) return;
  if (g.ink && showInk(g)) return;
  showPoints(g);
  if (g.stripes) g.stripes.setAttribute("d", tapeStripes(g.points, g.width));
  if (g.tool === "shape") {
    const { fill } = fillFor($("shape").value, g.color);
    g.el.setAttribute("fill", fill ? g.color : "none");
    g.el.setAttribute("fill-opacity", fill ? fill[3] : 0);
  }
  const hideDot = g.points.length > 1;
  if (g.dotHidden !== hideDot) {
    g.dotHidden = hideDot;
    g.dot.style.display = hideDot ? "none" : "";
  }
  g.dot.setAttribute("cx", g.points[0][0]);
  g.dot.setAttribute("cy", g.points[0][1]);
}
function appendPoint(e) {
  const g = gesture;
  if (g.textMode) {
    const where = point(e, g.panel), at = nearestWord(g.textMode.words, where);
    g.textMode.end = where;
    if (at !== g.textMode.at) { g.textMode.at = at; showTextBands(g); }
    return;
  }
  if (g.snapped) {
    resizeSnapped(g, point(e, g.panel));
  } else if (g.tool === "shape") {
    g.points = shapePoints($("shape").value, g.start, point(e, g.panel));
  } else if (g.tool === "grab-move") {
    if (!g.offset && Math.hypot(e.clientX - g.from[0], e.clientY - g.from[1]) <= g.slop) return;
    const r = g.panel.el.getBoundingClientRect();
    g.offset = [(e.clientX - g.from[0]) * g.panel.size[0] / r.width, (e.clientY - g.from[1]) * g.panel.size[1] / r.height];
    $("grabMenu").hidden = true;
  } else if (g.tool === "grab") {
    g.points = [g.start, point(e, g.panel)];
    if (!g.el.isConnected && Math.hypot(e.clientX - g.from[0], e.clientY - g.from[1]) > g.slop) {
      g.panel.overlay.append(g.el);
      g.hidMenu ||= !$("grabMenu").hidden;
      $("grabMenu").hidden = true;
    }
  } else if (g.box) {
    const end = point(e, g.panel), y = (g.start[1] + end[1]) / 2;
    g.width = Math.max(4, Math.abs(end[1] - g.start[1]));
    g.points = [[Math.min(g.start[0], end[0]), y], [Math.max(g.start[0], end[0]), y]];
    g.el.setAttribute("stroke-width", g.width);
  } else if (g.straight) {
    g.points = highlightPoints(g.start, point(e, g.panel));
  } else {
    g.lastClient = [e.clientX, e.clientY];
    const samples = e.getCoalescedEvents?.() || [];
    const box = g.rect || (g.rect = g.panel.el.getBoundingClientRect());
    for (const sample of samples.length ? samples : [e]) {
      if (g.pen && !(sample.pressure > 0)) continue;
      const raw = point(sample, g.panel, box),
        last = g.points.at(-1);
      g.raw = raw;
      if (g.pen && !(g.pressures[0] > 0) && sample.pressure > 0) g.pressures[0] = sample.pressure;
      const dt = g.sampledAt === undefined ? undefined : sample.timeStamp - g.sampledAt;
      g.sampledAt = sample.timeStamp;
      const p = followPoint(last, raw, g.smooth, g.smooth ? extentSoFar(g) : Infinity, dt);
      if (
        Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.3 &&
        g.points.length < 8192
      ) {
        g.points.push(p);
        if (g.displayPoints) g.displayPoints.push(displayPoint(sample, g.panel, box));
        g.pressures.push(sample.pressure);
        if (g.extent) grow(g.extent, p);
      }
    }
    if (g.pen && g.tool === "draw" && !g.ink) {
      const { pressure } = stylusPressure(g);
      if (pressure?.length) g.el.setAttribute("stroke-width", (2 * pressure.reduce((s, r) => s + r, 0)) / pressure.length);
    }
    watchHold(g, e);
  }
  if (g.snapped) return collab?.drawing(g);
  previewSoon();
  collab?.drawing(g);
}
function extentSoFar(g) {
  if (g.extent?.of !== g.points) {
    g.extent = { of: g.points, box: [Infinity, Infinity, -Infinity, -Infinity] };
    for (const p of g.points) grow(g.extent, p);
  }
  const [x0, y0, x1, y1] = g.extent.box;
  return g.points.length ? Math.hypot(x1 - x0, y1 - y0) : 0;
}
function grow(extent, [x, y]) {
  const b = extent.box;
  if (x < b[0]) b[0] = x;
  if (y < b[1]) b[1] = y;
  if (x > b[2]) b[2] = x;
  if (y > b[3]) b[3] = y;
}
const shapeSnap = () => $("shapeSnap").value;
const SNAP_HOLD_MS = 550;
function syncShapeSnapMenu() { $("shapeSnapMenu").setAttribute("aria-checked", String(shapeSnap() !== "off")); }
$("shapeSnap").addEventListener("change", syncShapeSnapMenu);
let shapeSnapLastOn = shapeSnap() === "off" ? "hold" : shapeSnap();
$("shapeSnap").addEventListener("change", () => { if (shapeSnap() !== "off") shapeSnapLastOn = shapeSnap(); });
$("shapeSnapMenu").onclick = () => {
  $("shapeSnap").value = shapeSnap() === "off" ? shapeSnapLastOn : "off";
  $("shapeSnap").dispatchEvent(new Event("change"));
  syncChoices();
  status(shapeSnap() === "off" ? "Shapes from the pen off: strokes stay as drawn." : shapeSnap() === "lift" ? "Shapes from the pen: clean shapes snap as you lift the pen." : "Shapes from the pen: hold the pen still at the end of a stroke to make it a shape.");
};
function watchHold(g, e) {
  if (g.tool !== "draw" || shapeSnap() === "off") return;
  if (g.still && Math.hypot(e.clientX - g.still[0], e.clientY - g.still[1]) <= 4) return;
  g.still = [e.clientX, e.clientY];
  clearTimeout(g.holdTimer);
  g.holdTimer = setTimeout(() => {
    if (gesture !== g || g.snapped) return;
    const shape = recognizeShape(g.points);
    if (shape) { snapTo(g, shape); navigator.vibrate?.(8); }
  }, SNAP_HOLD_MS);
}
const SHAPE_NAMES = { line: "Line", arrow: "Arrow", rectangle: "Rectangle", ellipse: "Ellipse", triangle: "Triangle", star: "Star" };
function snapTo(g, shape, lifted = false) {
  clearLiveCanvas(g);
  const [x0, y0] = shape.start, [x1, y1] = shape.end;
  const square = ["rectangle", "ellipse"].includes(shape.kind) && Math.abs(Math.abs(x1 - x0) - Math.abs(y1 - y0)) < 1e-6;
  g.snapped = { ...shape, from: g.raw || g.points.at(-1), end0: shape.end };
  if (g.ink) { g.ink.remove(); g.ink = null; g.el.style.display = ""; }
  g.el.setAttribute("stroke-width", g.width);
  showSnapped(g);
  const name = square ? (shape.kind === "ellipse" ? "Circle" : "Square") : SHAPE_NAMES[shape.kind];
  status(lifted ? `${name} made from your stroke. Undo removes it; Shapes from the pen is in the Pen's settings.` : `${name}: lift to keep it, or move to resize it.`);
}
function resizeSnapped(g, at) {
  const s = g.snapped, t = -(s.rotation || 0) * Math.PI / 180, dx = at[0] - s.from[0], dy = at[1] - s.from[1];
  const [ux, uy] = s.kind === "line" || s.kind === "arrow" ? [dx, dy] : [dx * Math.cos(t) - dy * Math.sin(t), dx * Math.sin(t) + dy * Math.cos(t)];
  s.end = [s.end0[0] + ux, s.end0[1] + uy];
  showSnapped(g);
}
function snappedPoints(s) {
  const points = shapePoints(s.kind, s.start, s.end);
  if (!s.rotation) return points;
  const c = [(s.start[0] + s.end[0]) / 2, (s.start[1] + s.end[1]) / 2], t = s.rotation * Math.PI / 180;
  return points.map(([x, y]) => [c[0] + (x - c[0]) * Math.cos(t) - (y - c[1]) * Math.sin(t), c[1] + (x - c[0]) * Math.sin(t) + (y - c[1]) * Math.cos(t)]);
}
function showSnapped(g) {
  g.points = snappedPoints(g.snapped);
  g.el.setAttribute("points", g.points.map((p) => p.join(",")).join(" "));
  g.dot.style.display = "none";
}
function commitSnapped(g) {
  const s = g.snapped, rgba = [1, 3, 5].map((i) => parseInt(g.color.slice(i, i + 2), 16) / 255);
  const hold = holdInk(g.panel, g.el, g.dot);
  return action("draw", {
    page: g.panel.index,
    recognized: true,
    ...(s.rotation ? { turn: s.rotation } : {}),
    line: { points: shapePoints(s.kind, s.start, s.end), width: g.width, rgba: [...rgba, 1], tool: 0, layer: g.layer, shape: { kind: s.kind, start: s.start, end: s.end } },
  }, hold);
}
function trimLiftTail(g) {
  const peak = Math.max(0, ...g.pressures.filter(Number.isFinite));
  if (peak < 0.2) return;
  let end = g.pressures.length;
  while (end > 2 && g.pressures[end - 1] < 0.05) end--;
  if (end === g.pressures.length) return;
  g.points.length = g.pressures.length = end;
  g.raw = g.points.at(-1);
}
let penPressureBase = (() => { try { const v = Number(localStorage.getItem("notecomplete-pen-pressure-base")); return v > 0 ? v : NaN; } catch { return NaN; } })();
function learnPenPressure(g) {
  if (!g.pen || g.tool !== "draw") return;
  const next = nextPressureBase(penPressureBase, g.pressures);
  if (next === penPressureBase || !Number.isFinite(next)) return;
  penPressureBase = next;
  try { localStorage.setItem("notecomplete-pen-pressure-base", String(Math.round(next * 1000) / 1000)); } catch {   }
}
function stylusPressure(g) {
  if (!g.pen || !pressureOn() || g.pressures.length !== g.points.length) return {};
  g.base ??= Number.isFinite(penPressureBase) ? penPressureBase : (g.pressures.length >= 5 ? nextPressureBase(NaN, g.pressures) : undefined);
  const radii = pressureRadii(g.pressures, g.points, g.width / 2, g.base ?? 0.5);
  return { pressure: radii.map((r) => Math.round(r * 1000) / 1000) };
}
let middleMouseAt = -Infinity;
for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "auxclick"]) {
  document.addEventListener(type, (e) => {
    if (e.button !== 1) return;
    middleMouseAt = performance.now();
    if ((type === "mouseup" || type === "auxclick") && !e.target?.closest?.("input, textarea, [contenteditable], .TinyMDE, math-field")) {
      e.preventDefault();
    }
  }, true);
}
function middlePan(el, fraction = null) {
  let drag = null;
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 1 || e.pointerType !== "mouse") return;
    if (e.target.closest?.(".uml-editor")) return;
    middleMouseAt = performance.now();
    e.preventDefault();
    e.stopPropagation();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    fraction?.begin();
    el.setPointerCapture(e.pointerId);
    el.classList.add("middle-panning");
  }, true);
  let frame = 0, latest = null;
  const apply = () => {
    frame = 0;
    if (!drag || !latest) return;
    if (fraction) return fraction.to(drag.left + drag.x - latest[0], drag.top + drag.y - latest[1]);
    el.scrollLeft = drag.left + drag.x - latest[0];
    el.scrollTop = drag.top + drag.y - latest[1];
  };
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    e.stopPropagation();
    latest = [e.clientX, e.clientY];
    if (!frame) frame = requestAnimationFrame(apply);
  }, true);
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    middleMouseAt = performance.now();
    if (latest) { cancelAnimationFrame(frame); apply(); }
    fraction?.end();
    latest = null;
    drag = null;
    el.classList.remove("middle-panning");
  };
  el.addEventListener("pointerup", end, true);
  el.addEventListener("pointercancel", end, true);
  for (const type of ["mousedown", "mouseup", "auxclick"]) el.addEventListener(type, (e) => { if (e.button === 1) { middleMouseAt = performance.now(); e.preventDefault(); } }, true);
  el.addEventListener("paste", (e) => { if (performance.now() - middleMouseAt < 400) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
const pagesScroll = fractionalScroller($("viewport"), $("pages"));
middlePan($("viewport"), pagesScroll);
function sideScroll(el) {
  const mark = () => {
    el.classList.toggle("more-left", el.scrollLeft > 1);
    el.classList.toggle("more-right", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  };
  el.addEventListener("wheel", (e) => {
    if (el.scrollWidth <= el.clientWidth || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.target.closest?.(".menu-content, [role=menu]")) return;
    el.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  el.addEventListener("scroll", mark, { passive: true });
  new ResizeObserver(mark).observe(el);
  mark();
}
sideScroll(document.querySelector(".bar-actions"));
sideScroll(document.querySelector("#toolbar .segmented"));
for (const row of document.querySelectorAll(".toolbar-actions")) sideScroll(row);
middlePan($("textBody"));
function pointerMove(e) {
  if (selection.move(e)) return;
  if (!gesture || gesture.id !== e.pointerId) return;
  if (gesture.pen && e.isTrusted && e.pointerType === "pen" && !e.buttons && !e.pressure && gesture.lastClient) {
    const [clientX, clientY] = gesture.lastClient;
    return pointerUp({ pointerId: gesture.id, clientX, clientY, timeStamp: e.timeStamp });
  }
  gesture.lastAt = e.timeStamp;
  if (gesture.pen) gesture.lastClient = [e.clientX, e.clientY];
  e.preventDefault();
  if (gesture.tool === "pan") {
    if (!gesture.at && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) <= gesture.slop) return;
    gesture.speed?.add(e.clientX, e.clientY, e.timeStamp);
    gesture.at = [e.clientX, e.clientY];
    if (!gesture.frame) gesture.frame = requestAnimationFrame(() => {
      const g = gesture;
      if (!g || g.tool !== "pan" || !g.at) return;
      g.frame = 0;
      pagesScroll.to(g.left + g.x - g.at[0], g.top + g.y - g.at[1]);
    });
  } else appendPoint(e);
}
function pointerUp(e) {
  if (selection.up(e)) return;
  if (!gesture || gesture.id !== e.pointerId) return;
  if (gesture.tool === "pan") {
    const g = gesture, v = g.speed?.velocity(e.timeStamp);
    if (g.at) { cancelAnimationFrame(g.frame); pagesScroll.to(g.left + g.x - e.clientX, g.top + g.y - e.clientY); }
    const exact = pagesScroll.exact;
    cancelGesture();
    if (exact && v) pagesScroll.to(...exact);
    if (g.text && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 10) { pagesScroll.end(); return textBox.typeAt(g.panel, g.text); }
    if (!(v && glide.fling(-v.vx, -v.vy))) pagesScroll.end();
    return;
  }
  appendPoint(e);
  if (gesture.tool === "grab-move") {
    const { grab, offset } = gesture;
    cancelGesture();
    if (offset?.some((v) => Math.abs(v) > 0.01)) selectGrab(grab, offset);
    return;
  }
  flushPreview();
  const g = gesture;
  gesture = null;
  clearLiveCanvas(g);
  const lift = point(e, g.panel), tapeTap = g.tool === "tape" && Math.hypot(lift[0] - g.start[0], lift[1] - g.start[1]) < 8;
  collab?.drawn(g, tapeTap);
  g.panel.stale = false;
  if (g.panel.el.hasPointerCapture(e.pointerId)) g.panel.el.releasePointerCapture(e.pointerId);
  if (g.tool === "grab") {
    const rect = grabRect(g);
    if (rect[2] < 8 || rect[3] < 8) { g.el.remove(); $("grabMenu").hidden = true; return; }
    showGrabMenu(g.panel, rect, g.el);
    return;
  }
  if (g.textMode) return commitTextHighlight(g);
  if (g.tool === "tape") {
    const a = g.start;
    if (tapeTap) {
      g.el.remove();
      g.dot.remove();
      g.stripes?.remove();
      const tape = [...(g.panel.view?.tapes || [])].reverse().find(({ bounds: [x, y, w, h] }) => a[0] >= x && a[0] <= x + w && a[1] >= y && a[1] <= y + h);
      if (tape) toggleTape(g.panel, tape);
      else status("Drag across what you want to cover with tape.");
      return;
    }
  }
  if (g.pen && g.tool === "draw") trimLiftTail(g);
  learnPenPressure(g);
  if (g.smooth && g.raw) {
    const last = g.points.at(-1);
    if (Math.hypot(g.raw[0] - last[0], g.raw[1] - last[1]) >= 0.3 && g.points.length < 8192) {
      g.points.push(g.raw);
      g.pressures.push(g.pressures.at(-1));
    }
    ({ points: g.points, pressures: g.pressures } = smoothStroke(g.points, g.pressures));
  }
  clearTimeout(g.holdTimer);
  if (!g.snapped && g.tool === "draw" && shapeSnap() === "lift") {
    const shape = recognizeShape(g.points, { strict: true });
    if (shape) snapTo(g, shape, true);
  }
  if (g.snapped) return commitSnapped(g);
  if (g.tool === "shape" && (g.kind === "graph" || g.kind === "table")) {
    g.el.remove();
    g.dot.remove();
    const end = point(e, g.panel), box = [Math.min(g.start[0], end[0]), Math.min(g.start[1], end[1]), Math.abs(end[0] - g.start[0]), Math.abs(end[1] - g.start[1])];
    if (g.kind === "graph") insertPrefab(g.panel, box);
    else insertCompound(g.panel, g.kind, box);
    return;
  }
  if (g.tool === "erase") {
    const t = pageTransform(g.panel);
    if (t && g.displayPoints?.length) {
      const segments = mapEraserHits(t, g.displayPoints, eraserRadius());
      for (const seg of segments) {
        action("erase", { page: g.panel.index, points: seg.points, radius: seg.radius });
      }
    } else {
      action("erase", { page: g.panel.index, points: g.points, radius: eraserRadius() });
    }
  } else {
    const rgba = [1, 3, 5].map(
      (i) => parseInt(g.color.slice(i, i + 2), 16) / 255,
    );
    if (g.tool !== "shape") g.el.setAttribute("points", g.points.map((q) => q.join(",")).join(" "));
    if (g.ink) showInk(g);
    else if (g.points.length <= 1 && g.points[0]) {
      g.dot.setAttribute("cx", g.points[0][0]);
      g.dot.setAttribute("cy", g.points[0][1]);
      g.dot.style.display = "";
      g.dotHidden = false;
    }
    const hold = holdInk(g.panel, g.el, g.dot, ...[g.ink, g.stripes].filter(Boolean));
    action("draw", {
      page: g.panel.index,
      line: {
        points: g.points,
        width: g.width,
        rgba: [...rgba, 1],
        tool: g.tool === "highlight" ? 1 : g.tool === "tape" ? 2 : 0,
        layer: g.layer,
        ...(g.box && g.tool === "highlight" ? { square: true } : {}),
        ...(g.tool === "draw" ? stylusPressure(g) : {}),
        ...(g.tool === "shape"
          ? {
              shape: {
                ...fillFor($("shape").value, g.color),
                kind: $("shape").value,
                start: g.start,
                end: point(e, g.panel),
              },
            }
          : {}),
      },
    }, hold);
    if (g.tool === "highlight") showHighlightChinese(g).catch(() => {});
  }
}

async function showHighlightChinese(g) {
  const p = g.panel, request = highlightRequest, token = epoch;
  const alive = () => token === epoch && request === highlightRequest && tool === "highlight" && panels[p.index] === p;
  const t = g.textMode, layer = p.textLayer;
  let text = "", x, y, w, h;
  if (t) {
    const from = Math.min(t.anchor, t.at), to = Math.max(t.anchor, t.at);
    text = t.words.slice(from, to + 1).map(word => word.text).join("");
    const band = t.bands.at(-1);
    if (!band) return;
    x = band.x0; y = band.y0; w = band.x1 - x; h = band.y1 - y;
  } else {
    const bg = p.view?.pdf_background;
    const scan = bg && (chinesePages.has(p) || $("zhModeToggle")?.getAttribute("aria-pressed") === "true");
    if (!scan && !layer?.pdf?.length && !layer?.ocr?.length) return;
    const xs = g.points.map(pt => pt[0]), ys = g.points.map(pt => pt[1]);
    x = Math.min(...xs);
    y = Math.min(...ys) - g.width / 2;
    w = Math.max(...xs) - x;
    h = Math.max(...ys) + g.width / 2 - y;
    if (w < 3 || h < 1) return;
    const inside = word => word.x + word.w / 2 >= x && word.x + word.w / 2 <= x + w &&
      word.cy >= y && word.cy <= y + h;
    if (layer) {
      // Filter the small highlighted area before ordering or deduplicating text.
      const within = words => (words || []).filter(({ box }) => box && inside({
        x: box[0], w: box[2], cy: box[1] + box[3] / 2,
      }));
      const pdf = within(layer.pdf), ocr = within(layer.ocr);
      if (pdf.length || ocr.length) text = readingOrder(textLines({ pdf, ocr })).map(word => word.text).join("");
    }
    if (!text && scan) {
      const { readHighlight } = await import("./chinese/pick.js");
      const place = backgroundPlacement(bg, p.size);
      text = await readHighlight(backgrounds, bg, place, [x, y, w, h], alive);
    }
  }
  if (!alive() || !hasHan(text)) return;
  const box = p.el.getBoundingClientRect(), k = box.width / p.size[0];
  showZhBar(text.replace(/\s+/g, ""), { right: box.left + (x + w / 2) * k,
    top: box.top + y * k, bottom: box.top + (y + h) * k });
}
async function commitTextHighlight(g) {
  const t = g.textMode;
  const request = highlightRequest;
  g.el.remove();
  g.dot.remove();
  const click = !t.end || Math.hypot(t.end[0] - g.start[0], t.end[1] - g.start[1]) < 4, word = t.words[t.anchor];
  if (!t.bands.length || (click && (!word || distanceTo(word, g.start) > word.h * 1.2))) { t.preview.remove(); return status("Drag across the text to highlight it, or click a word."); }
  const rgba = [1, 3, 5].map((i) => parseInt(g.color.slice(i, i + 2), 16) / 255);
  const hold = holdInk(g.panel, t.preview);
  for (const [i, band] of t.bands.entries()) {
    await action("draw", { page: g.panel.index, line: bandLine(band, rgba, g.layer, i > 0) }, i === t.bands.length - 1 ? hold : null);
  }
  if (!t.bands.length) letGo(hold);
  else if (request === highlightRequest) await showHighlightChinese(g);
}
function selectTool(name, { fromMenu = false } = {}) {
  if (fromMenu && tool === name) return;
  cancelGesture();
  if (tool === name && !fromMenu && (optionsPopped || $("toolOptions").classList.contains("inline"))) {
    optionsPopped = !optionsPopped;
    toolOptions();
    return;
  }
  optionsPopped = false;
  if (tool === name) {
    optionsOpen = chromeState.compact || !optionsOpen;
    setCompact(false);
    return;
  }
  const prevGrab = grabbed;
  if (tool === "pdfedit") pdfEdit.leave();
  tool = name;
  releaseAllLiveCanvases();
  if (tool === "pdfedit") pdfEdit.enter();
  if (tool !== "draw" && tool !== "erase") flushDeferredSelectable();
  endResizeDrag();
  optionsOpen = fromMenu && tool !== "select" ? false : toolSettingsAuto;
  if (tool !== "select") selection.clear();
  if (tool !== "pan") touchPdfSelect?.clear();
  if (tool !== "grab") {
    if (tool === "select" && prevGrab) {
      selectGrab(prevGrab);
    } else {
      clearGrab();
    }
  }
  if (!fromMenu) {
    chromeState.reset($("viewport").scrollTop);
    setCompact(false);
  }
  for (const p of panels) p.el.dataset.tool = tool;
  for (const b of document.querySelectorAll("button[data-tool]"))
    b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
  for (const p of panels) shapeHandles(p);
  try { localStorage.setItem("notecomplete-last-tool", tool); } catch {   }
  restoreToolPrefs();
  toolOptions();
  refreshSelects();
  status(
    tool === "select"
      ? "Tap an item to move or edit it."
      : tool === "highlight"
        ? highlightHint()
        : tool === "grab"
          ? "Grab: draw a box to open its actions, or drag an existing box to move its contents."
        : tool === "tape"
          ? "Tape: drag across text to cover it; tap a tape to lift or cover it."
        : tool === "erase"
          ? "Drag to erase whole strokes."
        : tool === "pdfedit"
          ? "Edit PDF: double-click text to edit it, or an image or drawing to move it."
          : tool === "pan"
            ? "Scroll through the pages."
            : "Draw on the selected layer.",
  );
}
for (const button of document.querySelectorAll("[data-tool]"))
  button.onclick = () => selectTool(button.dataset.tool);
function highlightHint() {
  return { straight: "Straight highlight: drag between the endpoints.", free: "Freehand highlight: draw on the page.", box: "Rectangle highlight: drag a box over what to highlight.", text: "Text highlight: drag across the text of a PDF page; the words under the drag are highlighted." }[$("highlightMode").value];
}
$("highlightMode").onchange = () => {
  cancelGesture();
  status(highlightHint());
};
$("shape").onchange = () =>
  document.querySelector('[data-tool="shape"]').click();
const CHOICE_ICONS = {
  highlightMode: { straight: '<path d="M4 12h16"/>', free: '<path d="M3 14c3-6 5 4 8-2s5 5 10-3"/>', box: '<rect x="4" y="7" width="16" height="10" rx="0.5" fill="currentColor" fill-opacity="0.35"/>', text: '<rect x="3" y="9.5" width="18" height="5" rx="0.5" fill="currentColor" fill-opacity="0.35" stroke="none"/><path d="M4 7h10M4 12h16M4 17h12"/>' },
  tapeMode: { band: '<rect x="3" y="9" width="18" height="6" rx="0.5"/>', box: '<rect x="5" y="5" width="14" height="14" rx="0.5"/>' },
  shapeSnap: { hold: '<path d="M5 8c3-3 10-3 13 0" stroke-dasharray="2 2"/><rect x="5" y="11" width="14" height="8" rx="0.5"/><circle cx="19" cy="6" r="2.2" fill="currentColor"/>', lift: '<path d="M4 9c2-4 6 1 8-3s5 2 8-1" stroke-dasharray="2 2"/><rect x="5" y="12" width="14" height="7" rx="0.5"/>', off: '<path d="M4 14c3-6 5 4 8-2s5 5 9-3"/>' },
};
function buildChoices() {
  for (const row of document.querySelectorAll(".choice-row[data-for]")) {
    const id = row.dataset.for, source = $(id);
    const values = id === "color" ? SWATCHES : [...source.options].map((o) => o.value);
    row.replaceChildren(...values.map((value) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.value = value;
      b.setAttribute("role", "radio");
      if (id === "color") {
        b.className = "swatch";
        b.style.setProperty("--swatch", value);
        b.title = value;
      } else {
        const label = source.querySelector(`option[value="${value}"]`).textContent;
        b.title = label;
        b.setAttribute("aria-label", label);
        const line = id === "width" ? `<path d="M3 12h18" stroke-width="${Math.min(14, Math.max(1, Number(value) / 3))}"/>`
          : id === "eraserSize" ? `<circle cx="12" cy="12" r="${Math.min(10, 1.75 + Math.sqrt(Number(value))).toFixed(1)}"/>` : CHOICE_ICONS[id][value];
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${line}</svg>`;
      }
      b.onclick = () => {
        source.value = value;
        source.dispatchEvent(new Event("change"));
        syncChoices();
      };
      return b;
    }));
    if (id === "color") numberSwatches(row.children);
  }
}
function numberSwatches(buttons) {
  [...buttons].slice(0, 9).forEach((b, i) => {
    const hex = (b.dataset.value || b.dataset.color || "").replace("#", "");
    const [r, g, bl] = [0, 2, 4].map((j) => parseInt(hex.slice(j, j + 2), 16) / 255);
    const light = 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.55;
    b.dataset.num = String(i + 1);
    b.style.setProperty("--swatch-ink", light ? "#1f2328" : "#ffffff");
    b.setAttribute("aria-keyshortcuts", String(i + 1));
    b.title = `${b.title} (${i + 1})`;
  });
}
function colourKeySwatches() {
  if (!$("textFormat").hidden) return [...$("textSwatches").children];
  if (!["draw", "highlight", "shape", "tape"].includes(tool)) return [];
  return [...$("drawingOptions").querySelectorAll('.choice-row[data-for="color"] button')];
}
function syncChoices() {
  for (const row of document.querySelectorAll(".choice-row[data-for]")) {
    const value = $(row.dataset.for).value.toLowerCase();
    for (const b of row.children) b.setAttribute("aria-checked", String(b.dataset.value.toLowerCase() === value));
  }
  const widthLabel = `${$("width").value} px`;
  if ($("currentStrokeWidth").textContent !== widthLabel) $("currentStrokeWidth").textContent = widthLabel;
  if ($("pressureToggle")) $("pressureToggle").setAttribute("aria-pressed", String(pressureOn()));
}
const eraserRadius = () => Number($("eraserSize").value) || 10;
const pressureOn = () => $("pressure").value !== "off";
try { if (localStorage.getItem("notecomplete-pressure") === "off") $("pressure").value = "off"; } catch {   }
$("pressure").addEventListener("change", () => { try { localStorage.setItem("notecomplete-pressure", $("pressure").value); } catch {   } });
if ($("pressureToggle")) {
  $("pressureToggle").onclick = () => {
    $("pressure").value = pressureOn() ? "off" : "on";
    $("pressure").dispatchEvent(new Event("change"));
    syncChoices();
    status(pressureOn() ? "Pen pressure on: width varies with pressure." : "Pen pressure off: even width.");
  };
}
try { const saved = localStorage.getItem("notecomplete-eraser-size"); if (saved && $("eraserSize").querySelector(`option[value="${saved}"]`)) $("eraserSize").value = saved; } catch {   }
$("eraserSize").addEventListener("change", () => { try { localStorage.setItem("notecomplete-eraser-size", $("eraserSize").value); } catch {   } });
buildChoices();
numberSwatches($("textSwatches").children);
$("color").addEventListener("input", syncChoices);
const TOOL_DEFAULTS = {
  draw: { color: "#246bce", width: "4" },
  highlight: { color: "#ffdf38", width: "16" },
  tape: { color: "#e3c6e6", width: "40" },
  shape: { color: "#246bce", width: "2" },
};
let toolPrefs = {};
try { toolPrefs = JSON.parse(localStorage.getItem("notecomplete-tool-prefs") || "{}") || {}; } catch {   }
function restoreToolPrefs() {
  const pref = { ...TOOL_DEFAULTS[tool], ...toolPrefs[tool] };
  if (pref.color) $("color").value = pref.color;
  if (pref.width) setWidthValue(pref.width);
  buildWidthRow();
}
const { WIDTH_LADDER, buildWidthRow, chooseWidth, editWidth, lineIcon, saveWidths, setWidthValue, widthLabel, widthPresetsNow } = toolWidths({
  $,
  ns,
  syncChoices,
  app: {
    get quick() { return quick; },
    get tool() { return tool; },
  },
});
function saveToolPrefs() {
  if (!TOOL_DEFAULTS[tool]) return;
  toolPrefs[tool] = { color: $("color").value, width: $("width").value };
  try { localStorage.setItem("notecomplete-tool-prefs", JSON.stringify(toolPrefs)); } catch {   }
}
for (const id of ["color", "width"]) $(id).addEventListener("change", saveToolPrefs);
$("color").addEventListener("input", saveToolPrefs);
for (const id of ["highlightMode", "tapeMode", "shape", "shapeSnap"]) {
  try { const saved = localStorage.getItem(`notecomplete-${id}`); if (saved && $(id).querySelector(`option[value="${saved}"]`)) $(id).value = saved; } catch {   }
  $(id).addEventListener("change", () => { try { localStorage.setItem(`notecomplete-${id}`, $(id).value); } catch {   } });
}
syncShapeSnapMenu();
syncChoices();
function syncShapePicker() {
  for (const b of document.querySelectorAll("#shapePicker [data-shape]"))
    b.setAttribute("aria-checked", String(b.dataset.shape === $("shape").value));
}
for (const b of document.querySelectorAll("#shapePicker [data-shape]"))
  b.onclick = () => {
    if (b.dataset.shape === "graph") return doc && insertPrefab(panels[page]);
    $("shape").value = b.dataset.shape;
    try { localStorage.setItem("notecomplete-shape", b.dataset.shape); } catch {   }
    syncShapePicker();
    if (tool !== "shape") document.querySelector('[data-tool="shape"]').click();
  };
syncShapePicker();
try {
  const lastTool = localStorage.getItem("notecomplete-last-tool");
  if (lastTool && lastTool !== tool && document.querySelector(`button[data-tool="${lastTool}"]`)) {
    selectTool(lastTool, { fromMenu: !toolSettingsAuto });
  }
} catch {   }
let shapeFill = "none";
try { shapeFill = ["none", "tint", "solid"].includes(localStorage.getItem("notecomplete-shape-fill")) ? localStorage.getItem("notecomplete-shape-fill") : "none"; } catch {   }
function setShapeFill(value) {
  shapeFill = value;
  try { localStorage.setItem("notecomplete-shape-fill", value); } catch {   }
  for (const b of document.querySelectorAll("#shapeFill [data-fill]")) b.setAttribute("aria-checked", String(b.dataset.fill === value));
}
for (const b of document.querySelectorAll("#shapeFill [data-fill]")) b.onclick = () => setShapeFill(b.dataset.fill);
setShapeFill(shapeFill);
function fillFor(kind, hex) {
  if (shapeFill === "none" || !CLOSED_SHAPES.has(kind)) return {};
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return { fill: [...rgb, shapeFill === "tint" ? 0.25 : 1] };
}
function commitPageNumber() {
  const input = $("pageNumber");
  const parsed = parsePageExpr(input.value, doc?.pages || Infinity);
  if (!parsed) {
    syncPageNumberDisplay({ force: true });
    return;
  }
  pageOffset = parsed.hasOp ? parsed.offset : 0;
  jump(parsed.page - 1);
  syncPageNumberDisplay({ force: true });
}
let pageNumberJustFocused = false;
$("pageNumber").addEventListener("focus", () => {
  pageNumberJustFocused = true;
  const input = $("pageNumber");
  const [start, end] = selectionRangeForPageExpr(input.value);
  try { input.setSelectionRange(start, end); } catch {   }
});
$("pageNumber").addEventListener("mouseup", (e) => {
  if (!pageNumberJustFocused) return;
  pageNumberJustFocused = false;
  e.preventDefault();
  const input = $("pageNumber");
  const [start, end] = selectionRangeForPageExpr(input.value);
  try { input.setSelectionRange(start, end); } catch {   }
});
$("pageNumber").addEventListener("input", () => {
  const input = $("pageNumber");
  const digits = Math.max(2, String(doc?.pages || 1).length, input.value.length);
  input.style.setProperty("--digits", String(digits));
  input.classList.toggle("has-expr", /[+-−–—－＋]/.test(input.value));
});
$("pageNumber").addEventListener("blur", () => {
  pageNumberJustFocused = false;
  syncPageNumberDisplay({ force: true });
});
$("pageNumber").onchange = () => {
  commitPageNumber();
  if (document.activeElement === $("pageNumber")) $("viewport").focus({ preventScroll: true });
};
$("pageNumber").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== "Escape") return;
  e.preventDefault();
  if (e.key === "Enter") commitPageNumber();
  else syncPageNumberDisplay({ force: true });
  $("viewport").focus({ preventScroll: true });
});
$("zoomFit").onclick = () => setZoom("fit");
$("zoomOut").onclick = () => stepZoom(-1);
$("zoomIn").onclick = () => stepZoom(1);
$("zoomValue").onkeydown = (e) => {
  if (e.key === "Escape") { e.preventDefault(); $("zoomValue").blur(); updateZoom(); }
  if (e.key !== "Enter") return;
  e.preventDefault();
  const text = $("zoomValue").value.trim().toLowerCase(), n = parseFloat(text.replace(",", "."));
  if (/^(fit|ajustar)/.test(text)) setZoom("fit");
  else if (Number.isFinite(n) && n > 0) setZoom(n / 100);
  $("zoomValue").blur();
  updateZoom();
};
$("zoomValue").onfocus = () => $("zoomValue").select();
$("zoomValue").onblur = () => updateZoom();
new ResizeObserver(resize).observe($("viewport"));
const MIN_ZOOM = 0.1, MAX_ZOOM = 12;
const clampZoom = (value) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
let pinch = null;
$("viewport").addEventListener("wheel", (e) => {
  if (e.shiftKey && !e.ctrlKey && !e.metaKey && doc) {
    const delta = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? $("viewport").clientHeight : 1);
    if (!delta) return;
    e.preventDefault();
    $("viewport").scrollTop += delta * 4;
    return;
  }
  if (!e.ctrlKey || !doc) return;
  e.preventDefault();
  const delta = Math.max(-20, Math.min(20, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
  pinchBy(e.clientX, e.clientY, Math.exp(-delta * 0.009));
}, { passive: false });
function pinchBy(clientX, clientY, step) {
  find.fastOcr.noteActivity("zooming");
  const e = { clientX, clientY };
  const viewport = $("viewport"), box = viewport.getBoundingClientRect();
  if (!pinch) {
    const base = currentZoom();
    pinch = { base, scale: 1, x: e.clientX - box.left, y: e.clientY - box.top, clientX: e.clientX, clientY: e.clientY };
    const sheet = document.elementFromPoint(e.clientX, e.clientY)?.closest(".sheet");
    const panel = sheet && panels.find((p) => p.el === sheet);
    if (panel) {
      const r = panel.el.getBoundingClientRect();
      pinch.anchor = { panel, fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height };
    }
    pinch.cx = viewport.scrollLeft + pinch.x;
    pinch.cy = viewport.scrollTop + pinch.y;
    $("pages").style.transformOrigin = `${pinch.cx}px ${pinch.cy}px`;
    $("pages").style.willChange = "transform";
  }
  pinch.scale = clampZoom(pinch.base * pinch.scale * step) / pinch.base;
  $("pages").style.transform = `scale(${pinch.scale})`;
  updateZoom();
  clearTimeout(pinch.timer);
  pinch.timer = setTimeout(() => {
    const { base, scale, cx, cy, x, y, anchor, clientX, clientY } = pinch;
    pinch = null;
    $("pages").style.transform = $("pages").style.transformOrigin = $("pages").style.willChange = "";
    setZoom(Math.round(base * scale * 1000) / 1000);
    if (anchor) {
      const r = anchor.panel.el.getBoundingClientRect();
      viewport.scrollLeft += r.left + anchor.fx * r.width - clientX;
      viewport.scrollTop += r.top + anchor.fy * r.height - clientY;
    } else {
      viewport.scrollLeft = cx * scale - x;
      viewport.scrollTop = cy * scale - y;
    }
  }, 300);
}
function keyZoom(direction) {
  const box = $("viewport").getBoundingClientRect();
  const base = currentZoom();
  const target = clampZoom(base + direction * Math.max(0.1, base * 0.1));
  pinchBy(box.left + box.width / 2, box.top + box.height / 3, target / base);
}
const glide = momentum({
  whole: false,
  apply: (dx, dy) => pagesScroll.by(dx, dy),
  onEnd: () => pagesScroll.end(),
});
for (const type of ["wheel", "pointerdown"]) $("viewport").addEventListener(type, () => { glide.stop(); if (type === "wheel") find.fastOcr.noteActivity("scrolling"); }, { passive: true, capture: true });
addEventListener("keydown", () => glide.stop(), true);
const PENCIL_DRAWS = new Set(["draw", "highlight", "erase", "shape", "tape", "grab"]);
$("viewport").addEventListener("touchstart", (e) => {
  if (!doc || ![...e.changedTouches].some((t) => t.touchType === "stylus")) return;
  if (!PENCIL_DRAWS.has(tool) && !document.body.classList.contains("tablet-mode")) return;
  if (e.target.closest?.(".text-editor, .text-format, .ink-link, .pdf-touch-sel-handle, .zh-select-bar, .rv-code-actions, .rv-build-pill, .rv-review-bar")) return;
  e.preventDefault();
  const typing = document.activeElement;
  if (typing && typing !== document.body && typing.matches?.("input, textarea, select, [contenteditable]") && !typing.closest(".text-editor")) typing.blur();
}, { passive: false, capture: true });
$("viewport").addEventListener("touchmove", (e) => {
  if (doc && gesture && gesture.tool !== "pan" && [...e.changedTouches].some((t) => t.touchType === "stylus")) e.preventDefault();
}, { passive: false, capture: true });
touchGestures({
  fling: (vx, vy) => glide.fling(vx, vy),
  stop: () => glide.stop(),
  viewport: $("viewport"),
  pinchBy: (x, y, step) => pinchBy(x, y, step),
  cancelGesture: () => cancelGesture(),
  undo: () => { if (!$("undo").disabled) $("undo").click(); },
  redo: () => { if (!$("redo").disabled) $("redo").click(); },
  menu: (x, y) => quick.open(x, y),
  penBusy: penInContact,
  blockSinglePan: () => penInContact() || penJustWrote(),
  enabled: (e) => !!doc && !touchPdfSelect?.isDragging() && !e.target?.closest?.(".text-editor, .text-format, input, button, .ink-link, .pdf-touch-sel-handle, .zh-select-bar, .rv-code-actions, .rv-build-pill, .rv-review-bar"),
});
const openTouchCalibration = setupTouchCalibration({
  dialog: $("touchSetupDialog"), pad: $("touchSetupPad"), result: $("touchSetupResult"),
  reset: $("touchSetupReset"), close: $("touchSetupClose"),
});
$("touchSetupOpen").onclick = () => { closeMenus(); openTouchCalibration(); };
const QUICK_TOOLS = [["draw", "Pen"], ["highlight", "Highlighter"], ["erase", "Eraser"], ["select", "Select"], ["shape", "Shapes"], ["text", "Text"], ["tape", "Tape"], ["pan", "Pan"], ["grab", "Grab"], ["lock", "Lock in place"]];
const chooseTool = (name) => selectTool(name, { fromMenu: true });
let quickOrder = QUICK_TOOLS.map(([name]) => name);
try { const saved = JSON.parse(localStorage.getItem("notecomplete-quick-order") || "null"); if (Array.isArray(saved)) quickOrder = [...saved.filter((k) => quickOrder.includes(k)), ...quickOrder.filter((k) => !saved.includes(k))]; } catch {   }
const remembered = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } };
const remember = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {   } };
const DEFAULT_PALETTES = {
  draw: SWATCHES.slice(0, 5),
  highlight: ["#ffdf38", "#ff9f1c", "#2a9d63", "#246bce", "#e3c6e6"],
  shape: SWATCHES.slice(0, 5),
  tape: ["#e3c6e6", "#ffdf38", "#1f2328"],
  text: SWATCHES.slice(0, 5),
};
const palettes = { ...DEFAULT_PALETTES, ...remembered("notecomplete-palettes", {}) };
const inheritedPins = Object.fromEntries(Object.entries(DEFAULT_PALETTES).map(([name, defaults]) =>
  [name, defaults.slice(0, 3).map((hex, i) => palettes[name][i] !== hex)]));
const colourPins = { ...inheritedPins, ...remembered("notecomplete-quick-colour-pins", {}) };
const colourUsageKey = "notecomplete-quick-colour-uses";
let colourUses = remembered(colourUsageKey, {});
let pendingColourUses = {};
let colourSaveTimer = 0;
function combinedColourUses(saved, pending) {
  const counts = { ...saved };
  for (const [hex, added] of Object.entries(pending || {})) counts[hex] = (counts[hex] || 0) + added;
  return counts;
}
function saveColourUses() {
  clearTimeout(colourSaveTimer);
  colourSaveTimer = 0;
  colourUses = remembered(colourUsageKey, colourUses);
  for (const [name, pending] of Object.entries(pendingColourUses)) {
    const uses = combinedColourUses(colourUses[name], pending);
    colourUses[name] = Object.fromEntries(Object.entries(uses).sort((a, b) => b[1] - a[1]).slice(0, 64));
  }
  pendingColourUses = {};
  remember(colourUsageKey, colourUses);
}
addEventListener("pagehide", () => { if (colourSaveTimer) saveColourUses(); });
addEventListener("storage", (e) => {
  if (e.key === colourUsageKey) colourUses = remembered(colourUsageKey, {});
});
function recordColourUse(name, rgba) {
  if (!rgba) return;
  const hex = hexColor(rgba), counts = pendingColourUses[name] ||= {};
  counts[hex] = (counts[hex] || 0) + 1;
  clearTimeout(colourSaveTimer);
  colourSaveTimer = setTimeout(saveColourUses, 800);
}
const quickPalette = (name) => quickColours(
  DEFAULT_PALETTES[name], palettes[name], colourPins[name],
  combinedColourUses(colourUses[name], pendingColourUses[name]),
);
function saveQuickPalette() {
  remember("notecomplete-palettes", palettes);
  remember("notecomplete-quick-colour-pins", colourPins);
}
const sectionOrder = remembered("notecomplete-quick-sections", {});
const ordered = (name, section, entries) => {
  const order = sectionOrder[name]?.[section];
  if (!order) return entries;
  const rank = (e) => { const i = order.indexOf(e.key); return i < 0 ? order.length : i; };
  return [...entries].sort((a, b) => rank(a) - rank(b));
};
function setColor(value) {
  $("color").value = value;
  $("color").dispatchEvent(new Event("input", { bubbles: true }));
  $("color").dispatchEvent(new Event("change", { bubbles: true }));
}
function pickColor(value, chosen, { applyUnchanged = false, automatic = null } = {}) {
  const dialog = $("editorColorDialog"), form = $("editorColorForm"), hex = $("editorColorHex");
  const rgb = [...form.querySelectorAll('input[type="range"]')];
  const valid = () => /^#?[0-9a-f]{6}$/i.test(hex.value.trim());
  const color = () => "#" + hex.value.trim().replace(/^#/, "").toLowerCase();
  const syncHex = () => {
    hex.setCustomValidity(valid() ? "" : "Enter a six-digit hex colour.");
    if (!valid()) return;
    $("editorColorPreview").style.background = color();
    rgb.forEach((slider, i) => { slider.value = parseInt(color().slice(1 + i * 2, 3 + i * 2), 16); });
  };
  if (dialog.open) return;
  const autoButton = $("editorColorAutomatic");
  autoButton.hidden = !automatic;
  autoButton.onclick = automatic ? () => { dialog.close(); automatic(); } : null;
  hex.value = value;
  syncHex();
  hex.oninput = syncHex;
  for (const slider of rgb) slider.oninput = () => {
    hex.value = "#" + rgb.map(input => Number(input.value).toString(16).padStart(2, "0")).join("");
    syncHex();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    dialog.close();
    if (applyUnchanged || color() !== value.toLowerCase()) chosen(color());
  };
  dialog.showModal();
}
document.addEventListener("click", (e) => {
  const input = e.target;
  const id = input.dataset?.mirrorId || input.id;
  if (!["color", "textColor", "selectedColor"].includes(id) || input.type !== "color" || input.disabled) return;
  e.preventDefault();
  const field = $(id);
  pickColor(field.value, (value) => {
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }, { applyUnchanged: id === "selectedColor" && !$("selectedColorMixed").hidden });
});
$("editorColorCancel").onclick = () => $("editorColorDialog").close();
function paletteEntries(name) {
  const text = name === "text", field = $(text ? "textColor" : "color");
  const apply = text ? setTextColor : setColor;
  const colours = quickPalette(name);
  return [...colours.flatMap((value, i) => {
    if (i >= 3 && colours.slice(0, 3).includes(value)) return [];
    const pin = i < 3;
    const automatic = pin && colourPins[name][i] ? () => {
      colourPins[name][i] = false;
      saveQuickPalette();
      quick.redraw();
    } : null;
    return [{
      key: String(i),
      colourKey: String(i + 1),
      label: `${text ? "Text colour" : "Colour"} ${value} (hold or right-click for settings)`,
      swatch: value,
      active: () => field.value.toLowerCase() === value,
      run: () => apply(value),
      edit: () => pickColor(value, (next) => {
        palettes[name] = palettes[name].map((c, index) => index === i ? next : c);
        if (pin) colourPins[name][i] = true;
        saveQuickPalette();
        apply(next);
        quick.redraw();
      }, { applyUnchanged: pin, automatic }),
      reset: automatic,
      stay: () => true,
    }];
  }), {
    key: "custom",
    label: text ? "Any text colour…" : "Any colour…",
    swatch: "conic-gradient(#d13b2f, #ffdf38, #2a9d63, #246bce, #8a4fd0, #d13b2f)",
    active: () => !colours.includes(field.value.toLowerCase()),
    run: () => pickColor(field.value, (value) => { apply(value); quick.redraw(); }),
    stay: () => true,
  }];
}
const fromRow = (id, values) => [...document.querySelectorAll(`.choice-row[data-for="${id}"] button`)]
  .filter((b) => !values || values.includes(b.dataset.value))
  .map((b) => ({
    key: b.dataset.value,
    label: `${b.title}`,
    icon: b.querySelector("svg"),
    active: () => $(id).value.toLowerCase() === b.dataset.value.toLowerCase(),
    run: () => b.click(),
    stay: () => true,
  }));
const fromButtons = (selector, attr) => [...document.querySelectorAll(selector)].map((b) => ({
  key: b.dataset[attr], label: b.title, icon: b.querySelector("svg"), active: () => b.getAttribute("aria-checked") === "true", run: () => b.click(), stay: () => true,
}));
const widthEntries = (name) => widthPresetsNow()[name].map((value, i) => ({
  key: `w${i}`,
  label: `${widthLabel(value)} (hold or right-click to change it)`,
  icon: lineIcon(value),
  active: () => Number($("width").value) === Number(value),
  run: () => chooseWidth(value),
  edit: () => editWidth(name, i),
  stay: () => true,
}));
const SNAP_NEXT = { hold: "lift", lift: "off", off: "hold" };
const SNAP_SAID = { hold: "Shapes from the pen: hold the pen still at the end of a stroke.", lift: "Shapes from the pen: large, clean shapes become shapes as the pen lifts; holding still works too.", off: "Shapes from the pen off: strokes stay as drawn." };
const snapEntry = {
  key: "shapeSnap",
  get label() { return `${document.querySelector(`.choice-row[data-for="shapeSnap"] button[data-value="${shapeSnap()}"]`)?.title || "Shapes from the pen"} (tap for the next)`; },
  get icon() { return document.querySelector(`.choice-row[data-for="shapeSnap"] button[data-value="${shapeSnap()}"] svg`) || icon("shape"); },
  active: () => shapeSnap() !== "off",
  run: () => { $("shapeSnap").value = SNAP_NEXT[shapeSnap()] || "hold"; $("shapeSnap").dispatchEvent(new Event("change")); syncChoices(); status(SNAP_SAID[shapeSnap()]); },
  stay: () => true,
};
const pressureEntry = { key: "pressure", label: "Pen pressure", icon: icon("pressure"), active: () => pressureOn(), stay: () => true, run: () => { $("pressure").value = pressureOn() ? "off" : "on"; $("pressure").dispatchEvent(new Event("change")); syncChoices(); status(pressureOn() ? "Pen pressure on." : "Pen pressure off: even width."); } };
const smoothEntry = { key: "smoothing", label: "Pen smoothing", icon: icon("smooth"), active: () => smoothingOn, stay: () => true, run: () => $("penSmoothToggle").click() };
const hoverEntry = { key: "hoverPreview", label: "Pen hover preview", icon: icon("draw"), active: () => penHoverEnabled(), stay: () => true, run: () => $("penHoverToggle").click() };
const textGlyphIcon = (label, font = "Georgia, serif") => {
  const s = document.createElementNS(ns, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  const t = document.createElementNS(ns, "text");
  t.setAttribute("x", "12");
  t.setAttribute("y", "16.5");
  t.setAttribute("text-anchor", "middle");
  t.setAttribute("fill", "currentColor");
  t.setAttribute("font-family", font);
  t.setAttribute("font-size", label.length > 2 ? "10" : "13");
  t.setAttribute("font-weight", "600");
  t.textContent = label;
  s.append(t);
  return s;
};
const setTextColor = (value) => {
  if (!$("textColor")) return setColor(value);
  $("textColor").value = value;
  $("textColor").dispatchEvent(new Event("input", { bubbles: true }));
};
const textSizeEntries = () => [14, 18, 24, 36].map((sz) => ({
  key: `sz${sz}`,
  label: `Text size ${sz}`,
  icon: textGlyphIcon(String(sz), "system-ui, sans-serif"),
  active: () => Number($("textSize")?.value) === sz,
  run: () => { if ($("textSize")) { $("textSize").value = String(sz); $("textSize").dispatchEvent(new Event("change", { bubbles: true })); } },
  stay: () => true,
}));
const textModeEntries = () => {
  const isZh = $("zhModeToggle")?.getAttribute("aria-pressed") === "true";
  return [
    { key: "bold", label: "Bold", icon: textGlyphIcon("B"), active: () => $("textBold")?.getAttribute("aria-pressed") === "true", run: () => $("textBold")?.click(), stay: () => true },
    { key: "italic", label: "Italic", icon: textGlyphIcon("I"), active: () => $("textItalic")?.getAttribute("aria-pressed") === "true", run: () => $("textItalic")?.click(), stay: () => true },
    { key: "math", label: "Math (LaTeX ∑)", icon: textGlyphIcon("∑"), active: () => $("textMath")?.getAttribute("aria-pressed") === "true", run: () => $("textMath")?.click(), stay: () => true },
    { key: "zh", label: `Chinese input (${$("zhModeToggle")?.dataset.zhMode || "off"})`, icon: textGlyphIcon($("zhModeToggle")?.textContent || "中", "sans-serif"), active: () => isZh, run: () => { $("zhModeToggle")?.click(); quick.redraw(); }, stay: () => true },
    ...(isZh ? [
      { key: "ruby", label: "Pinyin over Chinese characters", icon: textGlyphIcon("拼", "sans-serif"), active: () => $("zhRubyToggle")?.getAttribute("aria-pressed") === "true", run: () => $("zhRubyToggle")?.click(), stay: () => true },
      { key: "drawHan", label: "Draw a Chinese character…", icon: icon("hanBrush"), run: () => $("zhDraw").click(), stay: () => false },
      { key: "composeHan", label: "Compose from radicals…", icon: icon("hanBrush"), run: () => $("zhCompose").click(), stay: () => false },
      { key: "trace", label: "Stroke order…", icon: textGlyphIcon("笔", "sans-serif"), active: () => false, run: () => $("zhTraceToggle")?.click(), stay: () => false },
    ] : []),
  ];
};
const QUICK_SETTINGS = {
  draw: () => ({ top: paletteEntries("draw"), bottom: widthEntries("draw"), left: [pressureEntry, snapEntry, smoothEntry, hoverEntry] }),
  highlight: () => ({ top: paletteEntries("highlight"), bottom: widthEntries("highlight"), left: fromRow("highlightMode") }),
  erase: () => ({ bottom: fromRow("eraserSize") }),
  shape: () => ({ top: paletteEntries("shape"), bottom: fromButtons("#shapePicker [data-shape]", "shape"), left: fromButtons("#shapeFill [data-fill]", "fill"), right: widthEntries("shape") }),
  tape: () => ({ top: paletteEntries("tape"), bottom: widthEntries("tape"), left: fromRow("tapeMode") }),
  text: () => ({ top: paletteEntries("text"), bottom: textSizeEntries(), left: textModeEntries() }),
};
const QUICK_HIDDEN_DEFAULTS = { inner: ["lock"], "shape:right": ["w0", "w3"] };
let quickHidden = { ...QUICK_HIDDEN_DEFAULTS, ...remembered("notecomplete-quick-hidden", {}) };
if (quickHidden["shape:bottom"]) quickHidden["shape:bottom"] = quickHidden["shape:bottom"].filter((k) => k !== "graph" && k !== "table");
const COLOUR_BASE = ["0", "1", "2", "custom"];
const QUICK_BASE = {
  "draw:top": COLOUR_BASE, "highlight:top": COLOUR_BASE, "shape:top": COLOUR_BASE, "tape:top": COLOUR_BASE, "text:top": COLOUR_BASE,
  "shape:bottom": ["rectangle", "ellipse", "triangle"], "draw:left": ["pressure", "shapeSnap"],
};
const quickOpen = remembered("notecomplete-quick-open", {});
function withMore(section, entries) {
  const k = `${tool}:${section}`, base = QUICK_BASE[k];
  if (!base || entries.length <= base.length) return entries;
  const open = !!quickOpen[k];
  const first = sectionOrder[tool]?.[section] || section === "top" ? entries : [...base.map((key) => entries.find((e) => String(e.key) === key)).filter(Boolean), ...entries.filter((e) => !base.includes(String(e.key)))];
  const list = open ? first : first.filter((e) => base.includes(String(e.key)) || e.active?.());
  if (list.length === entries.length && !open) return first;
  return [...list, { key: "__more", fixed: true, more: true, label: open ? "Fewer choices" : `More choices (${entries.length - list.length})`, icon: icon(open ? "minus" : "plus"), run: () => { quickOpen[k] = !open; try { localStorage.setItem("notecomplete-quick-open", JSON.stringify(quickOpen)); } catch {   } }, stay: () => true }];
}
const hiddenKey = (section) => (section === "inner" ? "inner" : `${tool}:${section}`);
const hiddenIn = (section) => new Set((quickHidden[hiddenKey(section)] || []).map(String));
const quickTools = () => quickOrder.map((name) => ({ key: name, label: QUICK_TOOLS.find(([n]) => n === name)[1], icon: icon(name), active: () => tool === name, run: () => chooseTool(name), stay: () => !!QUICK_SETTINGS[name] }));
function quickSettings() {
  const settings = QUICK_SETTINGS[tool]?.();
  if (!settings) return {};
  const out = {};
  for (const [section, entries] of Object.entries(settings)) out[section] = section === "top" ? entries : ordered(tool, section, entries);
  const width = Number($("width").value);
  const widthSteps = TOOL_DEFAULTS[tool] ? [-1, 1].map((delta) => ({
    key: delta < 0 ? "widthLess" : "widthMore",
    label: `${delta < 0 ? "Decrease" : "Increase"} stroke width (currently ${widthLabel(width)})`,
    icon: icon(delta < 0 ? "minus" : "plus"),
    run: () => chooseWidth(stepStrokeWidth(width, delta)),
    stay: () => true,
  })) : [];
  out.right = ordered(tool, "right", [
    ...(settings.right || []), ...widthSteps,
    { key: "undo", label: "Undo", icon: icon("undo"), run: () => $("undo").disabled || $("undo").click(), stay: () => true },
    { key: "redo", label: "Redo", icon: icon("redo"), run: () => $("redo").disabled || $("redo").click(), stay: () => true },
  ]);
  return out;
}
const shown = (section, entries) => { const hidden = hiddenIn(section); return entries.filter((e) => !hidden.has(String(e.key))); };
const quick = quickMenu({
  onOpen() {
    const qm = document.querySelector(".quick-menu");
    const disc = qm?.querySelector(".qm-disc");
    if (qm && disc) {
      qm.style.transformOrigin = `${disc.style.left} ${disc.style.top}`;
      qm.classList.add("qm-anim-in");
    }
  },
  onCentreHold: () => setToolsHidden(!document.body.classList.contains("tools-hidden")),
  inner: () => shown("inner", quickTools()),
  outer: () => Object.fromEntries(Object.entries(quickSettings()).map(([section, entries]) => [section, withMore(section, shown(section, entries))])),
  items: {
    hide(section, key) {
      const k = hiddenKey(section);
      quickHidden = { ...quickHidden, [k]: [...new Set([...(quickHidden[k] || []).map(String), String(key)])] };
      remember("notecomplete-quick-hidden", quickHidden);
      status("Hidden from the quick menu. Hold another item in the same place to show it again.");
    },
    show(section, key) {
      const k = hiddenKey(section);
      quickHidden = { ...quickHidden, [k]: (quickHidden[k] || []).map(String).filter((h) => h !== String(key)) };
      remember("notecomplete-quick-hidden", quickHidden);
    },
    hidden(section) {
      const all = section === "inner" ? quickTools() : quickSettings()[section] || [], hidden = hiddenIn(section);
      return all.filter((e) => hidden.has(String(e.key)));
    },
  },
  onReorder: (section, visibleOrder) => {
    const order = [...visibleOrder, ...[...hiddenIn(section)].filter((k) => !visibleOrder.map(String).includes(k))];
    if (section === "inner") {
      quickOrder = order;
      remember("notecomplete-quick-order", order);
    } else if (section === "bottom" && widthPresetsNow()[tool] && order.every((k) => k.startsWith("w"))) {
      widthPresetsNow()[tool] = order.map((k) => widthPresetsNow()[tool][Number(k.slice(1))]);
      saveWidths();
    } else if (section === "top" && palettes[tool]) {
      const colours = quickPalette(tool);
      const shownColours = [...new Set(order.filter((key) => /^\d+$/.test(key)).map(Number))].filter(i => i < colours.length);
      const folded = colours.map((_, i) => i).filter(i => !shownColours.includes(i));
      palettes[tool] = [...shownColours, ...folded].map((from, i) => {
        if (i < 3 && from !== i) colourPins[tool][i] = true;
        return from === i ? palettes[tool][i] : colours[from];
      });
      saveQuickPalette();
    } else {
      (sectionOrder[tool] ||= {})[section] = order;
      remember("notecomplete-quick-sections", sectionOrder);
    }
    status("Quick menu order saved.");
  },
  onOpen: () => cancelGesture(),
  onClose: () => { if (!penClosing) penBtn.reset(); },
});
let lastPointer = null, lastPointerType = "mouse";
let lastInputAt = 0, penSeen = false;
try { penSeen = localStorage.getItem("notecomplete-pen-seen") === "1"; } catch {   }
for (const type of ["pointerdown", "keydown", "wheel"]) document.addEventListener(type, (e) => {
  lastInputAt = performance.now();
  if (type === "keydown" && e.target?.id !== "findInput" && (editing || e.target?.matches?.("textarea, input, [contenteditable='true']"))) {
    find?.fastOcr?.noteActivity?.("typing");
  }
}, { passive: true, capture: true });
document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "pen" || penSeen) return;
  penSeen = true;
  try { localStorage.setItem("notecomplete-pen-seen", "1"); } catch {   }
}, { passive: true, capture: true });
let penProfile = loadPenProfile();
const penBtn = penButtonDetector(() => penProfile);
let penHover = null, penMenuAt = 0, penHold = null;
const onPages = (e) => doc && $("viewport").contains(e.target);
const fields = (e) => ({ type: e.type, pointerType: e.pointerType, button: e.button, buttons: e.buttons, pressure: e.pressure, time: e.timeStamp });
function penMenu(e, toggle = false) {
  const last = penMenuAt;
  penMenuAt = Date.now();
  clearTimeout(penHold?.timer);
  penHold = null;
  if (!quick.isOpen) quick.open(e.clientX, e.clientY);
  else if (toggle && penMenuAt - last > 300) {
    penClosing = true;
    quick.close();
    penClosing = false;
  }
}
let penClosing = false;
document.addEventListener("pointermove", (e) => {
  lastPointer = [e.clientX, e.clientY];
  if (e.buttons) lastInputAt = performance.now();
  if (e.pointerType !== "pen") return;
  if (!e.buttons && onPages(e)) {
    penHover = { x: e.clientX, y: e.clientY, at: Date.now() };
    document.body.classList.add("touch-pointer");
  }
  if (penHold && Math.hypot(e.clientX - penHold.x, e.clientY - penHold.y) > 4) { clearTimeout(penHold.timer); penHold = null; }
  if (penBtn.pointer(fields(e)) === "menu" && (onPages(e) || quick.isOpen)) penMenu(e, true);
}, { passive: true, capture: true });
document.addEventListener("pointerdown", (e) => {
  lastPointerType = e.pointerType;
  if (e.pointerType !== "pen") return;
  const button = penBtn.pointer(fields(e)) === "menu";
  if (!onPages(e)) return;
  if (button || e.shiftKey) {
    e.preventDefault();
    e.stopPropagation();
    penMenu(e);
    return;
  }
  if (penProfile?.longPress) {
    const at = { x: e.clientX, y: e.clientY, clientX: e.clientX, clientY: e.clientY };
    penHold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { penHold = null; cancelGesture(); penMenu(at); }, 550) };
  }
}, true);
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, (e) => {
  if (e.pointerType !== "pen") return;
  penBtn.pointer(fields(e));
  if (penHold) { clearTimeout(penHold.timer); penHold = null; }
}, true);
document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "pen" || e.relatedTarget) return;
  if (penBtn.pointer(fields(e)) === "menu" && (onPages(e) || quick.isOpen)) penMenu(e, true);
}, true);
document.addEventListener("pointerout", (e) => {
  if (e.pointerType === "pen" && !e.relatedTarget) penBtn.pointer({ ...fields(e), type: "pointerleave" });
}, true);
const android = /Android/i.test(navigator.userAgent);
document.addEventListener("contextmenu", (e) => {
  if (!onPages(e)) return;
  const type = e.pointerType || "";
  const button = penBtn.contextmenu({ pointerType: type, time: e.timeStamp, android, last: lastPointerType }) === "menu";
  const mouse = type === "mouse" || (!type && lastPointerType === "mouse");
  if (button || Date.now() - penMenuAt <= 800) {
    e.preventDefault();
    e.stopPropagation();
    window.getSelection()?.removeAllRanges();
    if (button || mouse) penMenu(e);
    return;
  }
  if (!mouse) { e.preventDefault(); e.stopPropagation(); }
}, true);
function uiZoomStepForEvent(e) {
  if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey) return null;
  const k = e.key, c = e.code;
  if (k === "0" || k === ")" || c === "Digit0" || c === "Numpad0") return 0;
  if (k === "-" || k === "_" || c === "Minus" || c === "NumpadSubtract") return -1;
  if (k === "+" || (k === "=" && c !== "Digit0") || (k === "*" && c !== "Digit8") || c === "Equal" || c === "NumpadAdd") return 1;
  return null;
}
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !/^Digit[1-9]$/.test(e.code)) return;
  const tabs = window.notecompleteTabs;
  if (!tabs?.list || !tabs.activate) return;
  e.preventDefault();
  const digit = Number(e.code.slice(5));
  tabs.list().then((list) => {
    const id = tabForDigit(list, digit);
    if (id != null) return tabs.activate(id);
  }).catch(() => {   });
}, true);
document.addEventListener("keydown", (e) => {
  const uiStep = uiZoomStepForEvent(e);
  if (uiStep !== null) {
    e.preventDefault();
    applyUiSize(uiStep);
    return;
  }
  if (penBtn.key(e) !== "menu" || !doc) return;
  e.preventDefault();
  if (quick.isOpen) { penMenu({}, true); return; }
  const at = penHover && Date.now() - penHover.at < 1500 ? penHover : { x: innerWidth / 2, y: innerHeight / 2 };
  penMenu({ clientX: at.x, clientY: at.y });
}, true);
function openDocumentQuickMenu() {
  const box = $("viewport").getBoundingClientRect();
  const recentPen = penHover && Date.now() - penHover.at < 1500 ? [penHover.x, penHover.y] : lastPointer;
  const [x, y] = recentPen && recentPen[0] >= box.left && recentPen[0] <= box.right && recentPen[1] >= box.top && recentPen[1] <= box.bottom
    ? recentPen : [box.left + box.width / 2, box.top + box.height / 2];
  quick.open(x, y);
}
const openPencilShortcut = pencilShortcut({
  dialog: $("pencilShortcutDialog"), toggle: $("pencilShortcutToggle"), address: $("pencilShortcutAddress"),
  copy: $("pencilShortcutCopy"), template: $("pencilShortcutTemplate"), status: $("pencilShortcutResult"),
  share: $("pencilShortcutShare"), openApp: $("pencilShortcutOpenApp"), hint: $("pencilShortcutHint"),
  relay: $("pencilShortcutRelay"),
  openMenu: () => {
    if (quick.isOpen) { quick.close(); return; }
    if (!doc || $("editor").hidden || gesture || editing ||
        typingIn(document.activeElement) || document.querySelector("dialog[open]") || imeMenuOpen()) return;
    openDocumentQuickMenu();
  },
});
window.addEventListener("notecomplete:pencil-action", () => {
  if (quick.isOpen) { quick.close(); return; }
  if (!doc || $("editor").hidden || gesture || editing ||
      typingIn(document.activeElement) || document.querySelector("dialog[open]") || imeMenuOpen()) return;
  openDocumentQuickMenu();
});
$("pencilShortcutOpen").onclick = () => { closeMenus(); openPencilShortcut(); };
$("pencilShortcutClose").onclick = () => $("pencilShortcutDialog").close();
{
  const signerBtn = $("iosSignerOpen");
  const signerDialog = $("iosSignerDialog");
  const altSourceDefault = "https://emefedez.github.io/NoteComplete/altstore-source.json";
  let lastSignerStatus = null;
  const installButtons = ["iosSignerRefresh", "iosSignerRenewSideStore", "iosSignerRenewAltStore", "iosSignerFetchIpa"];
  const duringIosInstall = (action) => async () => {
    try {
      for (const id of installButtons) $(id).disabled = true;
      await action();
    } finally {
      for (const id of installButtons) $(id).disabled = false;
    }
  };
  if (signerBtn && window.notecompleteIosSigner) {
    signerBtn.hidden = false;
  }
  async function renderIosSignerStatus() {
    if (!window.notecompleteIosSigner) {
      $("iosSignerSummary").textContent = "iOS Signer is available in NoteComplete Desktop (Linux, macOS, Windows).";
      $("iosSignerTools").textContent = "";
      $("iosSignerDevices").textContent = "";
      return;
    }
    $("iosSignerSummary").textContent = "Checking connected iPads and signing tools…";
    try {
      const st = await window.notecompleteIosSigner.status();
      lastSignerStatus = st;
      const foundTools = Object.entries(st.tools || {}).filter(([, info]) => info && (info === true || info.installed)).map(([name]) => name);
      const devices = Array.isArray(st.devices) ? st.devices : [];
      const cached = st.cachedIpa?.version ? `Cached IPA: v${String(st.cachedIpa.version).replace(/^v/i, "")}` : "No cached iPad .ipa yet";
      $("iosSignerSummary").textContent = st.needsRefresh
        ? `Certificate refresh recommended (<48h left). ${cached}.`
        : `${cached}. ${devices.length ? `${devices.length} iOS/iPadOS device(s) connected.` : "No iPad connected via USB/Wi-Fi right now."}`;
      $("iosSignerTools").textContent = foundTools.length
        ? `Detected tools: ${foundTools.join(", ")}`
        : "No local signer tools found yet. Install AltServer / AltServer-Linux + libimobiledevice (usbmuxd), or add the AltStore source URL directly in SideStore / AltStore Classic.";
      $("iosSignerDevices").textContent = devices.length
        ? `Devices: ${devices.map((d) => `${d.name || "iPad"} (${d.udid.slice(0, 8)}…)`).join(", ")}`
        : "Tip: plug in your iPad via USB and tap Trust, or run the Linux setup script so netmuxd discovers paired Wi-Fi iPads automatically.";
      if ($("iosSignerToggleServer")) {
        $("iosSignerToggleServer").textContent = st.altServerRunning
          ? "Stop AltServer"
          : "Start AltServer (AltStore sync)";
      }
      if ($("iosSignerTogglePortal")) {
        $("iosSignerTogglePortal").textContent = st.portalRunning
          ? "Stop iPad Web Portal"
          : "Start iPad Web Portal";
      }
      if ($("iosSignerPortalInfo")) {
        if (st.portalRunning && st.portalUrl) {
          $("iosSignerPortalInfo").hidden = false;
          $("iosSignerPortalInfo").textContent = `iPad Web Portal live: open ${st.portalUrl} in Safari on your iPad (1-tap SideStore/AltStore install + direct .ipa download).`;
        } else {
          $("iosSignerPortalInfo").hidden = true;
          $("iosSignerPortalInfo").textContent = "";
        }
      }
      const saved = st.savedCredentials;
      if (saved?.saved) {
        if ($("iosSignerAppleId") && !$("iosSignerAppleId").value) $("iosSignerAppleId").value = saved.appleId || "";
        if ($("iosSignerPassword")) $("iosSignerPassword").placeholder = "Saved in OS keychain (leave blank to reuse)";
        if ($("iosSignerRemember")) $("iosSignerRemember").checked = true;
        if ($("iosSignerForget")) $("iosSignerForget").hidden = false;
        if ($("iosSignerCredNote")) $("iosSignerCredNote").textContent = `Apple ID (${saved.appleId}) saved encrypted in your OS keychain. Leave password blank to reuse it.`;
      } else {
        if ($("iosSignerPassword")) $("iosSignerPassword").placeholder = "Apple ID password";
        if ($("iosSignerForget")) $("iosSignerForget").hidden = true;
        if ($("iosSignerCredNote")) $("iosSignerCredNote").textContent = saved?.secure === false
          ? "OS keychain encryption unavailable on this session; password will not be saved."
          : "Encrypted with your OS keychain only if you check Remember; never stored in plaintext.";
      }
    } catch (err) {
      $("iosSignerSummary").textContent = err?.message || "Could not check iOS Signer status.";
    }
  }
  if (signerBtn && signerDialog) {
    const cleanupOnClose = () => {
      if ($("iosSignerPassword")) $("iosSignerPassword").value = "";
      if ($("iosSignerTwoFactorCode")) $("iosSignerTwoFactorCode").value = "";
      if ($("iosSignerTwoFactorRow")) $("iosSignerTwoFactorRow").hidden = true;
      if (lastSignerStatus?.altServerRunning && window.notecompleteIosSigner?.stopAltServer) {
        window.notecompleteIosSigner.stopAltServer().catch(() => {});
      }
      if (lastSignerStatus?.portalRunning && window.notecompleteIosSigner?.stopWebPortal) {
        window.notecompleteIosSigner.stopWebPortal().catch(() => {});
      }
    };
    signerDialog.addEventListener("close", cleanupOnClose);
    signerBtn.onclick = () => {
      closeMenus();
      $("iosSignerResult").textContent = "";
      if ($("iosSignerTwoFactorRow")) $("iosSignerTwoFactorRow").hidden = true;
      signerDialog.showModal();
      renderIosSignerStatus();
    };
    $("iosSignerClose").onclick = () => signerDialog.close();
    $("iosSignerReload").onclick = () => renderIosSignerStatus();
    if ($("iosSignerSaveCreds")) {
      $("iosSignerSaveCreds").onclick = async () => {
        const appleId = $("iosSignerAppleId")?.value?.trim() || "";
        const password = $("iosSignerPassword")?.value || "";
        if (!appleId || !password) {
          $("iosSignerResult").textContent = "Enter both your Apple ID and password first, then click Save & Sign In.";
          (!appleId ? $("iosSignerAppleId") : $("iosSignerPassword"))?.focus();
          return;
        }
        $("iosSignerResult").textContent = "Saving login securely and signing in with Apple (plumesign)…";
        try {
          const api = window.notecompleteIosSigner;
          const res = api?.loginAppleAccount
            ? await api.loginAppleAccount(appleId, password)
            : await api?.saveCredentials?.(appleId, password);
          if (res?.needsTwoFactor) {
            if ($("iosSignerTwoFactorRow")) $("iosSignerTwoFactorRow").hidden = false;
            $("iosSignerTwoFactorCode")?.focus();
            $("iosSignerResult").textContent = res.message || "Enter the 6-digit Apple 2FA code.";
            return;
          }
          if (res?.ok) {
            if ($("iosSignerPassword")) $("iosSignerPassword").value = "";
            if ($("iosSignerRemember")) $("iosSignerRemember").checked = true;
          }
          $("iosSignerResult").textContent = res?.message || (res?.ok ? "Apple ID login saved securely." : "Could not save login.");
          renderIosSignerStatus();
        } catch (err) {
          $("iosSignerResult").textContent = err?.message || "Could not save login.";
        }
      };
    }
    if ($("iosSignerTogglePortal")) {
      $("iosSignerTogglePortal").onclick = async () => {
        const api = window.notecompleteIosSigner;
        if (!api?.startWebPortal || !api?.stopWebPortal) return;
        const running = Boolean(lastSignerStatus?.portalRunning);
        $("iosSignerResult").textContent = running ? "Stopping iPad Web Portal…" : "Starting local iPad Web Portal…";
        try {
          const res = running ? await api.stopWebPortal() : await api.startWebPortal();
          if (res?.url) {
            navigator.clipboard?.writeText?.(res.url).catch(() => {});
          }
          $("iosSignerResult").textContent = res?.message || (res?.running ? `Portal live at ${res.url}` : "Portal stopped.");
          await renderIosSignerStatus();
        } catch (err) {
          $("iosSignerResult").textContent = err?.message || "Could not toggle iPad Web Portal.";
        }
      };
    }
    if ($("iosSignerForget")) {
      $("iosSignerForget").onclick = async () => {
        await window.notecompleteIosSigner?.clearSavedCredentials?.().catch(() => {});
        if ($("iosSignerPassword")) $("iosSignerPassword").value = "";
        if ($("iosSignerRemember")) $("iosSignerRemember").checked = false;
        $("iosSignerResult").textContent = "Saved Apple ID login removed from OS keychain.";
        renderIosSignerStatus();
      };
    }
    if ($("iosSignerTwoFactorSubmit")) {
      $("iosSignerTwoFactorSubmit").onclick = async () => {
        const code = $("iosSignerTwoFactorCode")?.value?.trim() || "";
        if (!code) { $("iosSignerTwoFactorCode")?.focus(); return; }
        $("iosSignerResult").textContent = "Submitting 2FA code to AltServer…";
        try {
          const res = await window.notecompleteIosSigner?.submitTwoFactor?.(code);
          if ($("iosSignerTwoFactorCode")) $("iosSignerTwoFactorCode").value = "";
          if ($("iosSignerTwoFactorRow")) $("iosSignerTwoFactorRow").hidden = true;
          $("iosSignerResult").textContent = res?.message || (res?.ok ? "iPad IPA installed / refreshed." : "2FA failed.");
          renderIosSignerStatus();
        } catch (err) {
          $("iosSignerResult").textContent = err?.message || "Failed to submit 2FA code.";
        }
      };
    }
    if ($("iosSignerToggleServer")) {
      $("iosSignerToggleServer").onclick = async () => {
        const api = window.notecompleteIosSigner;
        if (!api?.startAltServer || !api?.stopAltServer) return;
        const running = Boolean(lastSignerStatus?.altServerRunning);
        $("iosSignerResult").textContent = running ? "Stopping AltServer…" : "Starting AltServer on demand (checking live Anisette server)…";
        try {
          const res = running ? await api.stopAltServer() : await api.startAltServer();
          $("iosSignerResult").textContent = res?.message || (res?.running ? "AltServer running." : "AltServer stopped.");
          await renderIosSignerStatus();
        } catch (err) {
          $("iosSignerResult").textContent = err?.message || "Could not toggle AltServer.";
        }
      };
    }
    $("iosSignerCopySource").onclick = async () => {
      const url = lastSignerStatus?.altStoreSourceUrl || altSourceDefault;
      try {
        await navigator.clipboard?.writeText(url);
        $("iosSignerResult").textContent = `Copied AltStore / SideStore source URL: ${url}`;
      } catch {
        $("iosSignerResult").textContent = url;
      }
    };
    if ($("iosSignerCopyLinuxSetup")) {
      $("iosSignerCopyLinuxSetup").onclick = async () => {
        const cmd = "curl -fsSL https://raw.githubusercontent.com/Emefedez/NoteComplete/main/tools/setup_altserver_linux.sh | bash";
        try {
          await navigator.clipboard?.writeText(cmd);
          $("iosSignerResult").textContent = `Copied Linux setup command. Run it in a terminal: ${cmd}`;
        } catch {
          $("iosSignerResult").textContent = cmd;
        }
      };
    }
    $("iosSignerFetchIpa").onclick = duringIosInstall(async () => {
      if (!window.notecompleteIosSigner?.fetchLatestIpa) return;
      $("iosSignerResult").textContent = "Downloading latest NoteComplete iPad .ipa from GitHub Releases…";
      try {
        const res = await window.notecompleteIosSigner.fetchLatestIpa();
        $("iosSignerResult").textContent = res?.ok
          ? `Downloaded ${res.fileName || res.name || "NoteComplete iPad IPA"} (${res.version || "latest"}).`
          : (res?.message || "No iPad .ipa asset found on latest release yet.");
        renderIosSignerStatus();
      } catch (err) {
        $("iosSignerResult").textContent = err?.message || "Failed to download iPad .ipa.";
      }
    });
    const runStoreInstall = async (kind, label) => {
      if (!window.notecompleteIosSigner?.installStoreApp) return;
      const appleId = $("iosSignerAppleId")?.value?.trim() || "";
      const password = $("iosSignerPassword")?.value || "";
      const udid = lastSignerStatus?.devices?.[0]?.udid || "";
      $("iosSignerResult").textContent = `Downloading, signing & installing ${label} on your iPad…`;
      try {
        const res = await window.notecompleteIosSigner.installStoreApp(kind, udid, { appleId, password });
        if (res?.needsTwoFactor) {
          if ($("iosSignerTwoFactorRow")) $("iosSignerTwoFactorRow").hidden = false;
          $("iosSignerTwoFactorCode")?.focus();
          $("iosSignerResult").textContent = res.message || "Enter the 6-digit Apple 2FA code.";
          return;
        }
        $("iosSignerResult").textContent = res?.message || (res?.ok ? `${label} installed / renewed.` : `Could not renew ${label}.`);
        renderIosSignerStatus();
      } catch (err) {
        $("iosSignerResult").textContent = err?.message || `Failed to renew ${label}.`;
      }
    };
    if ($("iosSignerRenewSideStore")) $("iosSignerRenewSideStore").onclick = duringIosInstall(() => runStoreInstall("sidestore", "SideStore"));
    if ($("iosSignerRenewAltStore")) $("iosSignerRenewAltStore").onclick = duringIosInstall(() => runStoreInstall("altstore", "AltStore"));
    $("iosSignerRefresh").onclick = duringIosInstall(async () => {
      if (!window.notecompleteIosSigner?.refreshDevice) return;
      const appleId = $("iosSignerAppleId")?.value?.trim() || "";
      const password = $("iosSignerPassword")?.value || "";
      const remember = Boolean($("iosSignerRemember")?.checked);
      const hasSaved = Boolean(lastSignerStatus?.savedCredentials?.saved);
      const plumeReady = Boolean(lastSignerStatus?.plumesignLoggedIn);
      const useSaved = !password && hasSaved && (!appleId || appleId === lastSignerStatus.savedCredentials.appleId);
      if (!plumeReady && !useSaved && (!appleId || !password)) {
        $("iosSignerResult").textContent = "Enter your Apple ID and password above to sign & install on your iPad (or click Start iPad Web Portal).";
        (!appleId ? $("iosSignerAppleId") : $("iosSignerPassword"))?.focus();
        return;
      }
      const udid = lastSignerStatus?.devices?.[0]?.udid || "";
      if (window.notecompleteIosSigner?.fetchLatestIpa) {
        $("iosSignerResult").textContent = "Checking for latest NoteComplete iPad .ipa…";
        const dl = await window.notecompleteIosSigner.fetchLatestIpa().catch(() => null);
        if (!dl?.ok && !lastSignerStatus?.cachedIpa) {
          $("iosSignerResult").textContent = dl?.message || "Failed to download iPad .ipa.";
          return;
        }
      }
      $("iosSignerResult").textContent = "Signing and installing NoteComplete on your iPad…";
      try {
        const res = await window.notecompleteIosSigner.refreshDevice(udid, { appleId, password, remember, useSaved });
        if (res?.needsTwoFactor) {
          if ($("iosSignerTwoFactorRow")) $("iosSignerTwoFactorRow").hidden = false;
          $("iosSignerTwoFactorCode")?.focus();
          $("iosSignerResult").textContent = res.message || "Enter the 6-digit Apple 2FA code.";
          return;
        }
        if (res?.ok && $("iosSignerPassword")) $("iosSignerPassword").value = "";
        const message = res?.message || (res?.ok ? "NoteComplete is installed on your iPad." : "Could not refresh the iPad app.");
        const nextStep = res?.ok
          ? "Open NoteComplete on your iPad to complete any verification prompt. If verification fails, try another internet connection."
          : res?.installHint;
        $("iosSignerResult").textContent = [message, nextStep].filter(Boolean).join(" ");
        renderIosSignerStatus();
      } catch (err) {
        $("iosSignerResult").textContent = err?.message || "Refresh failed.";
      }
    });
  }
  const syncOpen = $("deviceSyncOpen");
  const syncDialog = $("deviceSyncDialog");
  const syncMount = $("deviceSyncMount");
  if (syncOpen && syncDialog && syncMount) {
    syncOpen.onclick = () => {
      closeMenus?.();
      if ($("exportDialog")?.open) $("exportDialog").close();
      syncDialog.showModal();
      renderAgentBridgeCard(syncMount, { status });
    };
    if ($("deviceSyncClose")) $("deviceSyncClose").onclick = () => syncDialog.close();
  }
}

let quickKeyAt = 0;
const quickKeyAllowed = (e) => doc && !$("editor").hidden && !e.metaKey && !e.ctrlKey && !e.altKey && !typingIn(e.target) && !document.querySelector("dialog[open]") && !imeMenuOpen();
document.addEventListener("keydown", (e) => {
  if (quick.isOpen && quick.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (e.key === "Shift" && !e.repeat && penHover && Date.now() - penHover.at < 1500 && !quick.isOpen && quickKeyAllowed(e)) {
    quick.open(penHover.x, penHover.y);
    quickKeyAt = Date.now();
    return;
  }
  if (e.key.toLowerCase() !== "s" || !e.shiftKey || !quickKeyAllowed(e)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  if (quick.isOpen) { if (Date.now() - quickKeyAt > 400) quick.close(); return; }
  quickKeyAt = Date.now();
  openDocumentQuickMenu();
}, true);
document.addEventListener("keyup", (e) => {
  if (e.key.toLowerCase() === "s" && quick.isOpen && Date.now() - quickKeyAt > 150) quick.release();
}, true);
$("undo").onclick = () => {
  cancelGesture();
  if (wrUndoTimeline.at(-1) === "wr" && writingRoom.canUndo()) {
    undoWritingRoom();
    return;
  }
  if (wrUndoTimeline.at(-1) === "doc") wrUndoTimeline.pop();
  wrRedoTimeline.push("doc");
  action("undo");
};
$("redo").onclick = () => {
  cancelGesture();
  if (wrRedoTimeline.at(-1) === "wr" && writingRoom.canRedo()) {
    redoWritingRoom();
    return;
  }
  if (wrRedoTimeline.at(-1) === "doc") wrRedoTimeline.pop();
  wrUndoTimeline.push("doc");
  action("redo");
};
const autosaveCall = (op, args = {}) => (op === "save" ? syncProjectStudy().then(() => call(op, args)) : call(op, args));
const autosave = autosaveController({
  state: {
    doc: () => doc,
    editing: () => editing,
    busy,
    active: () => performance.now() - lastInputAt < 2500,
    revision: () => revision,
    epoch: () => epoch,
    collab: () => collab,
    fingerprint: () => find.fingerprint,
  },
  call: autosaveCall,
  notes: () => notes,
  status,
  closeMenus,
  canReplace,
  icon,
  $,
  openSlotFile: async (slot, bytes, { sameKey, label }) => {
    const keepSaveAs = sameKey ? saveAs : null;
    await load(new File([bytes], `${slot.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")}.nfedit`, { type: "application/json" }));
    if (!doc) return;
    saveAs = keepSaveAs;
    saveLabel();
    dirty = changed = true;
    savedState();
    status(`Opened the automatic save from ${label}. Save it to keep it.`);
  },
  onCompacted: (view, message) => {
    revision++;
  projectModelController?.invalidate?.();
    dirty = changed = true;
    doc = view;
    savedState();
    restructure(view, page, message);
  },
});
function compactNavigation(show) {
  $("compactNavigation").setAttribute("aria-expanded", String(show));
  document.body.classList.toggle("show-compact-navigation", show);
}
$("compactNavigation").onclick = () => compactNavigation($("compactNavigation").getAttribute("aria-expanded") !== "true");
function setToolsHidden(hidden, announce = true) {
  compactNavigation(false);
  document.body.classList.toggle("tools-hidden", hidden);
  $("toolsToggle").setAttribute("aria-checked", String(!hidden));
  try { localStorage.setItem("notecomplete-tools-hidden", hidden ? "1" : "0"); } catch {   }
  if (doc) resize();
  if (announce) status(hidden ? "Tool bar hidden: Shift + S, a pen's button or two fingers held still open the tools. Shift + T shows the bar." : "Tool bar shown.");
}
$("toolsToggle").onclick = () => { closeMenus(); setToolsHidden(!document.body.classList.contains("tools-hidden")); };
try { if (localStorage.getItem("notecomplete-tools-hidden") === "1") setToolsHidden(true, false); } catch {   }
const SHORTCUTS = [
  ["V", "Pan tool"], ["S", "Select tool"], ["P", "Pen"], ["H", "Highlighter"], ["E", "Eraser"], ["T", "Tape"], ["R", "Shapes"], ["F", "Shapes: fill none / tint / solid"], ["G", "Grab: copy text or ask AI about a region"], ["W", "Text: click to type a text box, or click a text box to edit it (Esc keeps it, Shift Esc or × discards)"], ["O", "Lock: click an item to lock or unlock it in place"], ["1–9", "Pen, highlighter, shapes, tape or a selected text box: the colour with that number on its swatch (Ctrl 1–9 change tabs)"],
  ["/", "Find in note"], ["D", "Dark pages"], ["Shift L", "Layers"], ["Shift P", "Page list"], ["Shift G", "Go to page"], ["Shift I", "Insert image"], ["Shift B", "Insert blank page"], ["Shift X", "Insert prefab: a function graph, histogram, bar chart, process states, CPU timeline, table, tree or node graph, or UML diagram (use case, class, state machine, activity, sequence)"], ["Right-click", "Menu for what is under the pointer: edit it (prefab, graph, table, text), crop, move, lock or delete; on the page, insert here. A finger held still, or a selection's ⋯, opens it too"], ["Shift + right-click", "Delete what is under the pointer at once"], ["Shift Y", "Insert table"], ["Shift O", "Recognize text (OCR)"], ["Shift E", "Export flashcards and quizzes to Anki"], ["Shift U", "Lift all tape / cover it again"], ["Shift T", "Show or hide the tool bar (the quick menu has the tools; holding its × does the same)"], ["N", "Notes (Markdown beside the pages)"], ["A", "Audio and transcript"], ["Shift A", "Go to the page where the recording starts"], ["Shift R", "Record audio into this note / stop and keep it"], ["I", "Dim ink not yet written at this point of the recording"], ["K", "Play / pause recording"], ["Shift K", "Text from part of the recording: choose a segment (scissors in the audio panel)"], ["J / L", "Back / forward 10 s"], ["[ / ]", "Audio slower / faster (0.5× to 3×)"], ["Q", "Resume quiz"], ["Shift Q", "New quiz"], ["Shift C", "New flashcards"], ["Shift F", "Fact check pages with AI (findings go into the notes)"], ["Shift D", "Saved decks and quizzes"], ["Shift S", "Quick menu: tools, and the chosen tool's colours, widths and modes (hold, point and let go, or tap and click; 1–9 choose a tool; Alt + number chooses a numbered colour; hold an item for its settings). Also a pen's side button, or two fingers held still"], ["Shift + pen", "Quick menu at the pen: Shift held as the pen touches the page, or pressed while the pen hovers over it (a pen's button pressed again while hovering closes it)"], ["?", "Show keys on buttons (again to hide)"],
  ["Ctrl Shift P", "Commands"], ["Ctrl F", "Find"], ["Ctrl R", "Reload active document"], ["Ctrl J", "Ask AI"], ["Ctrl N", "New document"], ["Ctrl O", "Open"], ["Ctrl S", "Save"], ["Ctrl Shift N", "New window"], ["Ctrl Z / Ctrl Shift Z (or Ctrl Y)", "Undo / redo"], ["Ctrl Shift ] / Ctrl Shift [", "Selected item or group: bring to front / send to back"], ["Ctrl ] / Ctrl [", "Selected item: bring forward / send backward, past the next item it overlaps"], ["Ctrl + / − / 0", "Zoom in / out / fit"], ["Ctrl Shift + / − / 0", "Interface larger / smaller / 100% (desktop app)"], ["Ctrl + trackpad", "Zoom towards the pointer"], ["Shift + wheel", "Scroll fast"], ["Ctrl + drag on a window", "Move it (Ask AI, quiz, audio, flashcards; ⌘ on a Mac)"], ["Ctrl + right-drag on a window", "Resize it from the nearest corner"], ["Two fingers held still", "Quick menu (any touch screen; also a pen's side button)"], ["Two / three-finger tap", "Undo / redo"], ["Shift + arrows / Page Up, Down", "Scroll three times as far"],
  ["Space", "Flashcards: show answer"], ["1 / 2", "Flashcards: not yet / I knew it"], ["E / V", "Flashcards: edit / double check the card"], ["X (twice)", "Flashcards: discard the card"], ["C", "Flashcards: ask AI to explain the card (the last answer is kept)"], ["M", "Flashcards: minimize the practice window"],
  ["Shift W", "Retake wrong answers"], ["1–4", "Quiz: answer"], ["H", "Quiz: hint (1 point instead of 2)"], ["C", "Quiz: clarify with AI"], ["X (twice)", "Quiz: dispute a wrong question"], ["V", "Quiz: double check and correct"], ["Enter", "Quiz: next question"], ["M / Esc", "Quiz: minimize"],
];
const toolGroup = document.querySelector("#toolbar .segmented");
const toolKey = (el) => el.dataset.tool || el.id;
const toolItems = 'button[data-tool], #importImage, #mathModePill';
const defaultToolOrder = [...toolGroup.querySelectorAll(toolItems)].map(toolKey);
function arrangeTools(order) {
  const rank = (key) => { const i = order.indexOf(key); return i < 0 ? order.length + defaultToolOrder.indexOf(key) : i; };
  for (const el of [...toolGroup.querySelectorAll(toolItems)].sort((a, b) => rank(toolKey(a)) - rank(toolKey(b)))) toolGroup.append(el);
}
try { const saved = JSON.parse(localStorage.getItem("notecomplete-tool-order") || "null"); if (Array.isArray(saved)) arrangeTools(saved); } catch {   }
sortable(toolGroup, {
  items: toolItems,
  key: toolKey,
  onReorder: (order) => {
    try { localStorage.setItem("notecomplete-tool-order", JSON.stringify(order)); } catch {   }
    if (!$("toolOptions").hidden) toolOptions();
    status("Tool order saved. View → Reset tool order puts it back.");
  },
});
$("resetToolOrder").onclick = () => {
  arrangeTools(defaultToolOrder);
  try { localStorage.removeItem("notecomplete-tool-order"); } catch {   }
  if (!$("toolOptions").hidden) toolOptions();
};
const TOOL_KEYS = { v: "pan", s: "select", p: "draw", h: "highlight", b: "erase", e: "pdfedit", t: "tape", r: "shape", g: "grab", w: "text", o: "lock" };
const KEY_HINTS = {
  ...Object.fromEntries(Object.entries(TOOL_KEYS).map(([key, tool]) => [`button[data-tool="${tool}"]`, key.toUpperCase()])),
  "#notesToggle": "N", "#audioToggle": "A", "#audioPage": "⇧A", "#recordAudio": "⇧R", "#stopRecording": "⇧R", ".icon-toggle:has(#syncEnabled)": "I", "#layersToggle": "⇧L", "#pagesToggle": "⇧P", "#findToggle": "/", "#importImage": "⇧I", "#pagesDark": "D", "#htmlDark": "D", "#textDark": "D", "#webDark": "D", "#backAudio": "J", "#playAudio": "K", "#forwardAudio": "L",
  "#chatToggle": "Ctrl J", "#findClose": "Esc", "#quizMinimize": "M",
  "#practiceReveal": "Space", "#practiceAgain": "1", "#practiceKnow": "2",
};
for (const [selector, key] of Object.entries(KEY_HINTS))
  for (const el of document.querySelectorAll(selector)) {
    el.dataset.key = key;
    const label = [...el.childNodes].some((n) => (n.nodeType === 3 ? n.textContent.trim().length > 1 : !n.matches?.("svg, input, .sr-only")));
    if (!label && key.length <= 2) el.dataset.keyIcon = "";
  }
function toggleKeyHints() {
  const on = document.body.classList.toggle("show-keys");
  status(on ? "Keys shown on buttons; 1–9 pick the colour numbered on each swatch. Press ? again to hide them; Help lists them all." : "Key hints hidden.");
}
const studyWindowUp = () => (!$("quizPanel").hidden && !$("quizPanel").classList.contains("minimized"))
  || ($("deckDialog").open && !$("deckDialog").classList.contains("minimized"));
function shortcut(e) {
  if (home?.visible) return false;
  const k = e.key;
  const studyKey = !doc && textView.visible && { q: resumeQuiz, Q: () => study.quiz(), C: () => study.cards(), F: () => study.check(), D: () => quizIndex.open(), W: () => quizzes.retakeWrong(), "/": () => textFinder.open() }[k];
  if (studyKey) return studyKey(), true;
  if (!doc && (htmlView.visible || textView.visible) && k === "n") return notesButton().click(), true;
  if (!doc) {
    if (markdownAudioKey && textView.visible && audioShortcut(e)) return true;
    return sideView()?.visible && k === "d" ? ($("htmlDark").click(), true) : false;
  }
  if (k === "f" && tool === "shape" && !$("editor").hidden) return setShapeFill({ none: "tint", tint: "solid", solid: "none" }[shapeFill]), status(`Shape fill: ${shapeFill === "none" ? "outline only" : shapeFill}.`), true;
  if (/^[1-9]$/.test(k) && !$("editor").hidden && !studyWindowUp() && !e.target.closest?.("dialog, #chatPanel, #audioBar, #quizPanel")) {
    const swatch = colourKeySwatches()[Number(k) - 1];
    if (!swatch) return false;
    swatch.click();
    if ($("toolOptions").hidden) status(`Colour ${k}: ${swatch.dataset.value || swatch.dataset.color}.`);
    return true;
  }
  const keyTool = !e.shiftKey && TOOL_KEYS[k.toLowerCase()];
  if (keyTool && !$("editor").hidden) return document.querySelector(`button[data-tool="${keyTool}"]`)?.click(), true;
  if (k === "/") return showDocument(), find.open(), true;
  if (k === "L") return $("layersToggle").click(), true;
  if (k === "P") return $("pagesToggle").click(), true;
  if (k === "G") return $("gotoPage").click(), true;
  if (k === "I") return $("importImage").click(), true;
  if (k === "B") return $("insertBlank").click(), true;
  if (k === "X") return $("insertGraph").click(), true;
  if (k === "Y") return $("insertTable").click(), true;
  if (k === "O") return $("ocrOpen").click(), true;
  if (k === "E") return $("exportStudy").click(), true;
  if (k === "U") return (tapeAllLifted ? $("tapeCover") : $("tapeReveal")).click(), true;
  if (k === "T") return $("toolsToggle").click(), true;
  if (k === "n") return notesButton().click(), true;
  if (audioShortcut(e)) return true;
  if (k === "d") return $("pagesDark").click(), true;
  if (k === "q") return resumeQuiz(), true;
  if (k === "Q") return study.quiz(), true;
  if (k === "C") return study.cards(), true;
  if (k === "F") return study.check(), true;
  if (k === "D") return quizIndex.open(), true;
  if (k === "W") return showDocument(), quizzes.retakeWrong(), true;
  return false;
}
document.addEventListener("keydown", (e) => {
  if (e.key === "F11" && !e.ctrlKey && !e.metaKey && !e.altKey && !window.notecompleteUpdates && !window.ReactNativeWebView) {
    e.preventDefault();
    void toggleFullscreen();
    return;
  }
  if (navigationTools?.handleKeyDown(e)) {
    e.preventDefault();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.code === "KeyB" && !typingIn(e.target)) {
    e.preventDefault();
    toggleSide(e.altKey ? "left" : "right");
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    if (!$("qualityDialog").open) openPalette();
    return;
  }
  if ($("qualityDialog").open || $("paletteDialog").open) return;
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === "KeyA") {
    const t = e.target;
    if (t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !["checkbox", "radio", "range", "color", "button", "submit", "reset", "file", "hidden"].includes(t.type))) {
      e.preventDefault();
      t.select();
      return;
    }
    const ce = t instanceof Element ? t.closest('[contenteditable="true"]') : null;
    if (ce) {
      e.preventDefault();
      const range = document.createRange();
      range.selectNodeContents(ce);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
  }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === "KeyA" && !typingIn(e.target)
    && textView?.visible && textView.hasDocument && !document.querySelector("dialog[open]")) {
    e.preventDefault();
    const root = textView.editing ? $("textEditor") : $("textBody");
    const plain = root.querySelector("textarea");
    if (plain) { plain.focus(); plain.select(); return; }
    const target = root.querySelector("[contenteditable='true']") || root;
    if (target !== root) target.focus();
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.code === "KeyA" && !typingIn(e.target)
    && doc && !$("editor").hidden && !document.querySelector("dialog[open]")) {
    e.preventDefault();
    flushDeferredSelectable();
    const pagesRoot = $("pages");
    if (pagesRoot) {
      const range = document.createRange();
      range.selectNodeContents(pagesRoot);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return;
  }
  if (e.key === "?" &&!e.ctrlKey && !e.metaKey && !e.altKey && !typingIn(e.target)) {
    e.preventDefault();
    toggleKeyHints();
    return;
  }
  if (study.key(e)) {
    e.preventDefault();
    return;
  }
  if (document.querySelector("dialog[open]:not(.floating)")) return;
  if (quizzes.key(e)) {
    e.preventDefault();
    return;
  }
  if (e.key === "Escape") {
    if (!$("restoreFocus").hidden) {
      e.preventDefault();
      setReaderFocus(false);
      return;
    }
    if (selection.item && !typingIn(e.target)) {
      e.preventDefault();
      selection.clear();
      return;
    }
    const openFloat = e.target?.closest?.("dialog.float-dialog.floating[open]:not(.in-tray)")
      || [...document.querySelectorAll("dialog.float-dialog.floating[open]:not(.in-tray)")]
        .sort((a, b) => (parseFloat(getComputedStyle(a).zIndex) || 0) - (parseFloat(getComputedStyle(b).zIndex) || 0))
        .at(-1);
    if (openFloat) {
      e.preventDefault();
      if (openFloat.dispatchEvent(new Event("cancel", { cancelable: true }))) openFloat.close();
      return;
    }
    endResizeDrag();
    cancelGesture();
    setCompact(true);
    $("layersPanel").hidden = true;
    $("layersToggle").setAttribute("aria-expanded", "false");
    closePagesDrawer();
    for (const menu of document.querySelectorAll("details.menu")) menu.open = false;
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && doc && !$("editor").hidden && ["+", "=", "-", "_", "0"].includes(e.key)) {
    e.preventDefault();
    if (e.key === "0") setZoom("fit");
    else stepZoom(e.key === "-" || e.key === "_" ? -1 : 1);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "o") {
    e.preventDefault();
    openLocal();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "n") {
    e.preventDefault();
    ($("newNoteOpen") || $("newDocument")).click();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
    e.preventDefault();
    $("newWindow").click();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === "m") {
    e.preventDefault();
    mathBar.toggle();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "j" && (doc || studyText())) {
    e.preventDefault();
    showDocument();
    chat.toggle();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    $("printDoc")?.click();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "f" && !doc && textView.visible) {
    e.preventDefault();
    textFinder.toggle();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "f" && doc && $("editor").hidden === false) {
    e.preventDefault();
    if (!$("findBar").hidden) $("findClose").click();
    else find.open();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && !doc && officeView?.visible) {
    e.preventDefault();
    void officeView.forcesave();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && !doc && (textView.hasDocument || htmlView.hasDocument)) {
    e.preventDefault();
    saveText();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && sideView()?.visible && ["+", "=", "-", "_", "0"].includes(e.key)) {
    e.preventDefault();
    const dir = e.key === "0" ? 0 : e.key === "-" || e.key === "_" ? -1 : 1;
    if (textView.visible) textView.zoom(dir); else if (webView.visible) webZoom.step(dir); else htmlZoom.step(dir);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    if (saveAs) save(saveAs === "noteful", saveAs, null, { inPlace: true });
    else save(false, "project", null, { inPlace: true });
    return;
  }
  if (typingIn(e.composedPath?.()[0] || e.target) || typingIn(document.activeElement) || e.target.closest?.(".TinyMDE, .uml-rename"))
    return;
  const navDir = keyNavDirection(e);
  if (navDir) {
    if (navigateHistory(navDir, e.target)) e.preventDefault();
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && shortcut(e)) {
    e.preventDefault();
    return;
  }
  if (
    !e.target.matches?.("button,[role=option],[data-handle]") &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    scrollViewport(e.key, e.shiftKey)
  ) {
    e.preventDefault();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    action(e.shiftKey ? "redo" : "undo");
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "y") {
    e.preventDefault();
    action("redo");
  }
});
$("open").onclick = () => openLocal();
if ($("emptyOpenFile")) $("emptyOpenFile").onclick = () => { closeHomeFileMenu(); openLocal(); };
function closeHomeFileMenu() {
  if ($("homeFileMenu")) $("homeFileMenu").hidden = true;
  if ($("emptyOpen")) $("emptyOpen").setAttribute("aria-expanded", "false");
}
function placeHomeFileMenu() {
  const btn = $("emptyOpen"), menu = $("homeFileMenu");
  if (!btn || !menu || menu.hidden) return;
  const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const vw = innerWidth / z, vh = innerHeight / z;
  const r = btn.getBoundingClientRect();
  const leftEdge = r.left / z, rightEdge = r.right / z, topEdge = r.top / z, bottomEdge = r.bottom / z;
  const w = Math.min(menu.offsetWidth || 260, vw - 16);
  const preferRight = rightEdge > vw * 0.55;
  const x = preferRight ? rightEdge - w : leftEdge;
  menu.style.maxWidth = `${Math.max(180, Math.round(vw - 16))}px`;
  menu.style.left = `${Math.round(Math.max(8, Math.min(vw - w - 8, x)))}px`;
  menu.style.right = "auto";
  const h = menu.offsetHeight || 260;
  const below = vh - bottomEdge - 10, above = topEdge - 10;
  if (below >= h || below >= above) {
    menu.style.top = `${Math.round(bottomEdge + 6)}px`;
    menu.style.maxHeight = `${Math.max(140, Math.round(below))}px`;
  } else {
    const mh = Math.max(140, Math.round(above));
    menu.style.maxHeight = `${mh}px`;
    menu.style.top = `${Math.round(Math.max(8, topEdge - Math.min(h, mh) - 6))}px`;
  }
}
if ($("emptyOpen")) {
  $("emptyOpen").onclick = (e) => {
    const menu = $("homeFileMenu");
    if (!menu) return openLocal();
    e.stopPropagation();
    const next = menu.hidden;
    menu.hidden = !next;
    $("emptyOpen").setAttribute("aria-expanded", String(next));
    if (next) {
      placeHomeFileMenu();
      if (e.detail === 0) menu.querySelector("button:not([hidden])")?.focus();
    }
  };
  $("homeFileMenu")?.addEventListener("keydown", (e) => {
    const items = [...$("homeFileMenu").querySelectorAll("button:not([hidden])")];
    const at = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeHomeFileMenu(); $("emptyOpen").focus(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if ($("homeFileMenu") && !$("homeFileMenu").hidden && !e.target.closest?.("#homeFileDropWrap")) {
      closeHomeFileMenu();
    }
  });
}
function openFileObject(file, meta = { origin: "File picker" }) {
  if (file) void openImportedFile(file, meta);
}
$("file").onchange = (e) => {
  openFileObject(e.target.files[0], { origin: "File picker" });
  e.target.value = "";
};
$("importImage").onclick = () => $("imageFile").click();
$("imageFile").onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  if (files.length) importImages(files);
};
for (const event of ["dragover", "drop"])
  $("drop").addEventListener(event, async (e) => {
    e.preventDefault();
    $("drop").classList.toggle("drag", event === "dragover");
    if (event !== "drop" || busy() || !e.dataTransfer.files.length) return;
    const files = [...e.dataTransfer.files];
    try {
      const bytes = new Uint8Array(await files[0].slice(0, 64).arrayBuffer());
      if (archiveFormat(files[0].name, bytes)) await openImportedFile(files[0], { origin: "Dropped file" });
      else if (doc && fileKind(files[0].name, bytes) === "image")
        await importImages(files);
      else await openImportedFile(files[0], { origin: "Dropped file" });
    } catch (error) {
      status(error.message, true);
    }
  });
$("drop").ondragleave = () => $("drop").classList.remove("drag");
function filename() {
  return (doc?.title || "Note").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
}
async function syncProjectStudy() {
  if (!doc) return;
  const fp = find.fingerprint || doc.title;
  const readList = async (kind, fallback = "") => {
    const primary = fp ? await library.store.get("settings", `${kind}:${fp}`).catch(() => null) : null;
    if (Array.isArray(primary)) return primary;
    if (fallback && fallback !== fp) {
      const alt = await library.store.get("settings", `${kind}:${fallback}`).catch(() => null);
      if (Array.isArray(alt)) return alt;
    }
    return [];
  };
  const study = {
    decks: await readList("decks", doc.title),
    quizzes: await readList("quizzes", doc.title || "note"),
    scratch: await readList("scratch", doc.title || "note"),
  };
  await call("study", { study }).catch((e) => console.warn("Project study:", e));
}
async function prepareProjectMetadata() {
  await notes?.flush();
  await call("recognized", { pages: find.recognizedText() }).catch((e) => console.warn("Recognized text:", e));
  await syncProjectStudy();
}
async function exportNoteBytes(as = "project", projectOptions = null) {
  if (!doc) throw Error("Open a note first.");
  if (as === "project") {
    await prepareProjectMetadata();
    const packed = await addedStore.packed();
    const raw = projectOptions
      ? await call("exportFilteredProject", { ...packed, options: projectOptions })
      : await call("saveFile", packed);
    return {
      name: filename() + SAVE_EXT.project,
      mime: "application/octet-stream",
      bytes: raw instanceof Uint8Array ? raw : new Uint8Array(raw),
      ext: SAVE_EXT.project,
    };
  }
  await notes?.flush();
  const raw = await call("export", {});
  const bytes = typeof raw === "string" ? new TextEncoder().encode(raw) : raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  const name = filename() + SAVE_EXT[as];
  return { name, mime: "application/octet-stream", bytes, ext: SAVE_EXT[as] };
}
async function save(native, as = native ? "noteful" : "project", projectOptions = null, { inPlace = false } = {}) {
  if (!doc || busy()) return;
  cancelGesture();
  editing = true;
  const token = epoch;
  try {
    const priorScope = !noteEntryKey && !instructionArchive ? documentScope(instructionResource()) : "";
    let chosenOptions = projectOptions;
    let packedAudio = null;
    if (as === "project") {
      await prepareProjectMetadata();
      packedAudio = await addedStore.packed();
      if (native && !chosenOptions) {
        const breakdown = await call("projectBreakdown", packedAudio);
        if (token !== epoch) return;
        chosenOptions = await chooseNfeditExport({
          $,
          title: doc?.title || filename(),
          breakdown,
          actionLabel: "Export .nfedit",
        });
        if (!chosenOptions || token !== epoch) return;
        if ($("exportDialog")?.open) $("exportDialog").close();
      }
    } else {
      await notes?.flush();
    }
    const op = as === "project" ? (chosenOptions ? "exportFilteredProject" : "saveFile") : "export";
    const opArgs = as === "project" ? { ...(packedAudio || {}), ...(chosenOptions ? { options: chosenOptions } : {}) } : {};
    const data = await call(op, opArgs);
    if (token !== epoch) return;
    const suggestedName = filename() + SAVE_EXT[as];
    const mime = "application/octet-stream";
    let delivery;
    if (inPlace && !chosenOptions && (as === "project" || as === "noteful")) {
      delivery = await saveDocumentInPlace({
        bytes: data,
        suggestedName,
        targetExt: SAVE_EXT[as],
        mime,
        docMember,
        noteEntryKey,
        saveFileHandle,
        bridge: window.notecompleteFiles,
        library,
        showSaveFilePicker: window.showSaveFilePicker?.bind(window),
        download,
      });
    } else {
      delivery = await download(data, suggestedName, mime);
    }
    if (token !== epoch) return;
    if (delivery.cancelled) {
      status("Save cancelled.");
      return;
    }
    if (delivery.kind === "handle" && delivery.handle) {
      saveFileHandle = delivery.handle;
      if (delivery.name && (!delivery.overwritten || activeFileName !== delivery.name)) {
        bindSavedIdentity(delivery.name);
      }
    }
    console.info(`[NC] save ${as}${inPlace ? " in place" : ""}: ${delivery.kind || "?"} ${delivery.path || delivery.name || ""}${delivery.cancelled ? " (cancelled)" : ""} ${doc?.pages || 0} pages`);
    if (delivery.kind === "local" && delivery.path) {
      const boundChanged = !delivery.overwritten || notePath !== delivery.path || docMember?.path !== delivery.path;
      notePath = delivery.path;
      sendInbox?.publish();
      const savedEntry = await library.rememberLocal(delivery.path, delivery.name, delivery.size).catch(() => null);
      if (boundChanged && savedEntry) {
        noteEntryKey = savedEntry.key;
        activeCoverKeyOverride = savedEntry.key;
        rememberDocument(savedEntry.key);
        await setDocMember(localMember(delivery.path, delivery.name));
        bindSavedIdentity(delivery.name);
      } else if (savedEntry && home?.visible) {
        home.renderRecent?.();
      }
    } else if (delivery.kind === "imported" && delivery.entry) {
      const entry = delivery.entry, boundChanged = noteEntryKey !== entry.key || docMember?.name !== entry.name;
      notePath = await library.pathOf(entry).catch(() => "");
      sendInbox?.publish();
      if (boundChanged) {
        noteEntryKey = entry.key;
        activeCoverKeyOverride = entry.key;
        rememberDocument(entry.key);
        await setDocMember({ key: entry.key, name: entry.name, source: "imported" });
        bindSavedIdentity(entry.name);
      }
      if (home?.visible) home.renderRecent?.();
    }
    if (priorScope && epoch === token) carryInstructions(priorScope, documentScope(instructionResource()));
    if (as === "markdown") {
      const text = await call("exportMarkdown", { title: doc.title || filename() });
      const mdDelivery = await download(new TextEncoder().encode(text), filename() + ".md", "text/markdown");
      if (mdDelivery.cancelled) {
        status("Export cancelled.");
        return;
      }
    }
    if (!delivery.shared) {
      autosave.markManual();
      if (as === "project" || as === "noteful") void ensureDocumentCover({ skipExisting: false });
    }
    if (as === saveAs && !chosenOptions && !delivery.shared) {
      dirty = changed = false;
      savedState();
      status(delivery.created
        ? `Saved ${delivery.name || suggestedName} in NoteComplete: it is in Recent. File → Export gives a copy as a file.`
        : `Saved ${delivery.name || suggestedName}.`);
      return;
    }
    if (as === "markdown") {
      status(".noteful and .md files exported.");
      return;
    }
    if (!native && !chosenOptions && !delivery.shared) {
      dirty = changed = false;
      savedState();
    }
    status(
      delivery.shared
        ? "Choose Save in the device menu."
        : chosenOptions
          ? ".nfedit file exported."
          : native
            ? ".noteful file exported."
            : delivery.overwritten || delivery.kind === "local" || delivery.kind === "handle" || delivery.kind === "imported"
              ? `Saved ${delivery.name || suggestedName}.`
              : "Project saved.",
    );
  } catch (e) {
    status(e.message, true);
  } finally {
    if (token === epoch) editing = false;
  }
}
$("save").onclick = () => (saveAs ? save(saveAs === "noteful", saveAs, null, { inPlace: true }) : save(false, "project", null, { inPlace: true }));
const CANVAS_START = CANVAS_START_UNITS;
for (const { id, label } of NEW_DOC_PRESETS) $("newPreset").add(new Option(label, id));
const newKind = () => document.querySelector('[name="newKind"]:checked')?.value || "pages";
const NEW_FORMATS = ["project", "noteful"];
const newFormat = (value) => (NEW_FORMATS.includes(value) ? value : "project");
let newDocTemplate = "blank";
let newDocColor = PAPER_COLORS[0].hex;
let newDocOrientation = "portrait";

// Populate visual paper template cards
if ($("newPaperStrip")) {
  const checkSvg = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  for (const tpl of PAPER_TEMPLATES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nd-paper-card";
    btn.dataset.template = tpl.id;
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(tpl.id === newDocTemplate));
    btn.innerHTML = `<span class="nd-paper-thumb" data-template="${tpl.id}"><span class="nd-paper-check">${checkSvg}</span></span><span class="nd-paper-name">${tpl.label}</span>`;
    btn.onclick = () => {
      newDocTemplate = tpl.id;
      updateNewDocPreview();
    };
    $("newPaperStrip").append(btn);
  }
}

// Populate circular paper background color swatches
if ($("newColorSwatches")) {
  for (const swatch of PAPER_COLORS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nd-swatch";
    btn.dataset.color = swatch.hex;
    btn.title = swatch.label;
    btn.setAttribute("aria-label", swatch.label);
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(swatch.hex === newDocColor));
    btn.style.setProperty("--swatch-color", swatch.hex);
    btn.onclick = () => {
      newDocColor = swatch.hex;
      updateNewDocPreview();
    };
    $("newColorSwatches").append(btn);
  }
}

function newDocPaperSize(preset, canvas) {
  return computePaperSize({
    preset,
    orientation: newDocOrientation,
    customMm: [Number($("newWidth").value), Number($("newHeight").value)],
    canvas,
  });
}

function updateNewDocPreview() {
  const dlg = $("newDialog");
  const canvas = newKind() === "canvas";
  const preset = $("newPreset").value;
  const custom = !canvas && preset === "custom";
  const swatch = findPaperColor(newDocColor);
  const format = newFormat(document.querySelector('[name="newFormat"]:checked')?.value);
  if (dlg) {
    dlg.style.setProperty("--nd-paper-bg", swatch.hex);
    dlg.style.setProperty("--nd-paper-line", swatch.line);
  }
  const sheet = $("newPreviewSheet");
  if (sheet) {
    sheet.dataset.template = newDocTemplate;
    sheet.dataset.orient = canvas ? "portrait" : newDocOrientation;
    sheet.dataset.canvas = String(canvas);
    const size = isStaffTemplate(newDocTemplate) ? newDocPaperSize(preset, canvas) : [];
    const preview = size.length ? staffPaperPreview(size, swatch.hex, newDocTemplate) : "";
    if (preview) {
      sheet.style.setProperty("--staff-ratio", String(size[0] / size[1]));
      sheet.style.backgroundImage = `url("${preview}")`;
    } else {
      sheet.style.removeProperty("--staff-ratio");
      sheet.style.removeProperty("background-image");
    }
  }
  if ($("newPreviewLabel")) $("newPreviewLabel").textContent = canvas ? "Infinite canvas" : "Paper";
  for (const btn of document.querySelectorAll("#newPaperStrip .nd-paper-card")) {
    btn.setAttribute("aria-checked", String(btn.dataset.template === newDocTemplate));
  }
  for (const btn of document.querySelectorAll("#newColorSwatches .nd-swatch")) {
    btn.setAttribute("aria-checked", String(btn.dataset.color.toLowerCase() === swatch.hex.toLowerCase()));
  }
  if ($("newOrientPortrait")) $("newOrientPortrait").setAttribute("aria-pressed", String(newDocOrientation === "portrait"));
  if ($("newOrientLandscape")) $("newOrientLandscape").setAttribute("aria-pressed", String(newDocOrientation === "landscape"));
  if ($("newSizeRow")) $("newSizeRow").classList.toggle("is-canvas", canvas);
  if ($("newPreset")) $("newPreset").disabled = canvas;
  if ($("newCount")) $("newCount").disabled = canvas;
  if ($("newOrientPortrait")) $("newOrientPortrait").disabled = canvas;
  if ($("newOrientLandscape")) $("newOrientLandscape").disabled = canvas;
  if ($("newCustom")) $("newCustom").hidden = !custom;
  if ($("newSummaryHint")) {
    $("newSummaryHint").hidden = custom;
    if (!custom) {
      const ext = SAVE_EXT[format];
      if (canvas) {
        $("newSummaryHint").textContent = `Infinite canvas · grows as you write · ${ext}`;
      } else {
        const count = Math.max(1, Math.min(200, Math.round(Number($("newCount").value) || 1)));
        const presetLabel = NEW_DOC_PRESETS.find((p) => p.id === preset)?.label || "A4";
        $("newSummaryHint").textContent = `${presetLabel} ${newDocOrientation} · ${count} ${count === 1 ? "page" : "pages"} · ${ext}`;
      }
    }
  }
}

function newKindChanged() {
  const canvas = newKind() === "canvas", noteful = document.querySelector('[name="newFormat"][value="noteful"]');
  if (noteful) {
    noteful.disabled = canvas;
    noteful.closest("label").title = canvas ? "An infinite canvas cannot be a .noteful file" : "";
    if (canvas && noteful.checked) document.querySelector('[name="newFormat"][value="project"]').checked = true;
  }
  updateNewDocPreview();
}
$("newPreset").onchange = () => {
  if ($("newPreset").value === "slide43" || $("newPreset").value === "slide169") {
    newDocOrientation = "landscape";
  }
  updateNewDocPreview();
};
$("newCount").oninput = updateNewDocPreview;
$("newWidth").oninput = $("newHeight").oninput = updateNewDocPreview;
if ($("newOrientPortrait")) $("newOrientPortrait").onclick = () => { newDocOrientation = "portrait"; updateNewDocPreview(); };
if ($("newOrientLandscape")) $("newOrientLandscape").onclick = () => { newDocOrientation = "landscape"; updateNewDocPreview(); };
for (const box of document.querySelectorAll('[name="newKind"]')) box.onchange = newKindChanged;
for (const box of document.querySelectorAll('[name="newFormat"]')) box.onchange = updateNewDocPreview;
$("newName")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); $("newCreate")?.click(); }
});
let newDocImportedPdf = null;
function syncNewImportPdfUi() {
  const badge = $("newImportPdfBadge"), nameEl = $("newImportPdfName"), strip = $("newPaperStrip");
  if (badge) badge.hidden = !newDocImportedPdf;
  if (nameEl) nameEl.textContent = newDocImportedPdf ? `${newDocImportedPdf.name} (${newDocImportedPdf.sizes.length}p)` : "";
  if (strip) strip.classList.toggle("is-dimmed", Boolean(newDocImportedPdf));
}
if ($("newImportPdf")) $("newImportPdf").onclick = () => $("newImportPdfFile")?.click();
if ($("newImportPdfClear")) $("newImportPdfClear").onclick = () => { newDocImportedPdf = null; syncNewImportPdfUi(); };
if ($("newImportPdfFile")) {
  $("newImportPdfFile").onchange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdf = await openPdf(bytes.slice());
      const sizes = [];
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          const p = await pdf.getPage(i), vp = p.getViewport({ scale: 1 });
          sizes.push([vp.width * UNITS_PER_POINT, vp.height * UNITS_PER_POINT]);
          p.cleanup();
        }
      } finally { await pdf.destroy().catch(() => {}); }
      if (!sizes.length) throw Error("PDF has no pages.");
      newDocImportedPdf = { name: file.name, bytes, sizes };
      if ($("newName") && (!$("newName").value.trim() || $("newName").value.trim() === "Untitled")) {
        $("newName").value = file.name.replace(/\.pdf$/i, "");
      }
      const pagesRadio = document.querySelector('[name="newKind"][value="pages"]');
      if (pagesRadio) { pagesRadio.checked = true; newKindChanged(); }
      syncNewImportPdfUi();
    } catch (e) {
      status(`Could not read styled PDF: ${e.message}`, true);
    }
  };
}
$("newDocument").onclick = () => {
  for (const m of document.querySelectorAll("details.menu")) m.open = false;
  newDocImportedPdf = null;
  syncNewImportPdfUi();
  try {
    const f = newFormat(localStorage.getItem("notecomplete-new-format"));
    document.querySelector(`[name="newFormat"][value="${f}"]`).checked = true;
    const savedTpl = localStorage.getItem("notecomplete-new-template");
    if (savedTpl && PAPER_TEMPLATES.some((t) => t.id === savedTpl)) newDocTemplate = savedTpl;
    const savedCol = localStorage.getItem("notecomplete-new-color");
    if (savedCol) newDocColor = findPaperColor(savedCol).hex;
    const savedOrient = localStorage.getItem("notecomplete-new-orient");
    if (savedOrient === "portrait" || savedOrient === "landscape") newDocOrientation = savedOrient;
  } catch {   }
  newKindChanged();
  $("newDialog").showModal();
  if (!isTouchKeyboardHost()) $("newName").select();
};
async function openBlankNoteForPrefab(title = "Prefab") {
  let format = "project";
  try { format = newFormat(localStorage.getItem("notecomplete-new-format")); } catch {   }
  const seed = crypto.getRandomValues(new Uint8Array(16));
  notePath = noteEntryKey = ""; setDocMember(null);
  await load(new File([seed], `${title}${SAVE_EXT[format]}`), { kind: "blank", title, sizes: [[595, 842]], bytes: new ArrayBuffer(0), saveAs: format, canvas: false });
  return panels[0] || null;
}
async function openNewMarkdown({ title = "Untitled", initialText = "" } = {}) {
  for (const m of document.querySelectorAll("details.menu")) m.open = false;
  if (!canReplace()) return false;
  reset({ opening: true });
  notePath = noteEntryKey = "";
  setDocMember(null);
  const key = `md-draft-${Date.now()}`;
  const fileName = `${title}.md`;
  activeFileName = fileName;
  activeDocKind = "text";
  sideFp = await noteFingerprint(new File([initialText], fileName)).catch(() => "");
  $("title").textContent = title;
  document.title = `${title} — NoteComplete`;
  tabBar.update({ title, dirty: false }); sendInbox?.publish();
  await textView.open({ text: initialText, name: title, markdown: true, key, edit: true, split: true });
  await openMarkdownAudio(key);
  textSource.forget();
  if (collab?.role !== "guest") notes?.load(sideFp, { core: false });
  showDocument();
  rememberDocument();
  documentControls();
  collab?.documentChanged();
  status("Chinese Markdown editor ready: click 中 (or Ctrl+Shift+Space) to type Chinese, 拼 for pinyin on top.");
  return true;
}
if ($("newNoteOpen")) {
  $("newNoteOpen").onclick = () => {
    closeMenus();
    closeHomeFileMenu();
    $("newNoteMenuDialog")?.showModal();
    numberChoices($("newNoteMenuDialog"));
  };
}
function numberChoices(dialog) {
  const items = () => [...dialog.querySelectorAll(".export-item")].filter((b) => !b.closest("[hidden]") && !b.hidden);
  for (const b of dialog.querySelectorAll(".export-item[data-num]")) { delete b.dataset.num; b.removeAttribute("aria-keyshortcuts"); }
  items().slice(0, 9).forEach((b, i) => { b.dataset.num = String(i + 1); b.setAttribute("aria-keyshortcuts", String(i + 1)); });
  if (dialog.dataset.numbered) return;
  dialog.dataset.numbered = "1";
  dialog.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input, textarea, select")) return;
    if (/^[1-9]$/.test(e.key)) {
      const item = items()[Number(e.key) - 1];
      if (!item || item.disabled) return;
      e.preventDefault();
      item.focus();
      item.click();
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const list = items().filter((b) => !b.disabled);
    if (!list.length) return;
    e.preventDefault();
    const i = list.indexOf(e.target);
    list[i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length].focus();
  });
}
if ($("newNoteMenuClose")) $("newNoteMenuClose").onclick = () => $("newNoteMenuDialog")?.close();
if ($("newNoteMenuDialog")) {
  $("newNoteMenuDialog").addEventListener("click", (e) => {
    if (e.target.closest?.("button[id]") && e.target.closest("button[id]").id !== "newNoteMenuClose") {
      $("newNoteMenuDialog").close();
    }
  });
}
if ($("newMarkdownDoc")) $("newMarkdownDoc").onclick = () => openNewMarkdown();
if ($("homeNewMarkdown")) $("homeNewMarkdown").onclick = () => { closeHomeFileMenu(); openNewMarkdown(); };
const launchNewRDialog = async () => {
  if ($("newNoteMenuDialog")?.open) $("newNoteMenuDialog").close();
  closeHomeFileMenu();
  const { openNewRDialog } = await import("./math/new-r-dialog.js");
  return openNewRDialog({
    status,
    onOpenStudio: openRStudioTarget,
    onCreatedWorkspace: async (created) => {
      if (created?.folderPath && created?.folderListing) {
        await groups.openFolder({ folder: created.folderPath, name: created.name, files: created.folderListing });
        home?.renderRecent?.();
      }
    },
    onCreatedFile: async (created) => {
      if (created?.filePath) {
        await library.rememberLocal(created.filePath, created.name, created.size || 0).catch(() => {});
        home?.renderRecent?.();
      }
    },
    onOpenFile: async (created) => {
      if (!created?.filePath) return;
      const way = await chooseOpener(created.name || created.filePath);
      if (way.cancelled) return;
      if (way.opener === "r-studio") {
        await openRStudioTarget({ filePath: created.filePath, title: created.name || "" });
        return;
      }
      const bytes = await window.notecompleteFiles?.readLocalNote?.(created.filePath).catch(() => null);
      if (bytes) {
        const file = new File([bytes], created.name || created.filePath.split(/[\\/]/).pop(), { type: "text/plain" });
        openOnceWith(file.name, "text");
        await load(file);
        await setDocMember({ source: "local", path: created.filePath, name: file.name });
      }
    },
  });
};
if ($("newRStudioDoc")) $("newRStudioDoc").onclick = launchNewRDialog;
if ($("homeMenuRStudio")) $("homeMenuRStudio").onclick = launchNewRDialog;
function officeButton() {
  const b = $("textOpenOffice");
  if (!b) return;
  const isOffice = Boolean(officeFile && euroOfficeMode(officeFile.name));
  const isMd = !isOffice && Boolean(markdownOfficeName());
  b.hidden = !(textView.hasDocument && (isOffice || isMd));
  if (b.hidden) return;
  const shown = isOffice ? officeFile : markdownOfficeName();
  void moduleState().then(({ installed }) => {
    if ((isOffice ? officeFile : markdownOfficeName()) !== shown) return;
    b.setAttribute("aria-disabled", String(!installed));
    b.title = installed
      ? (isMd ? "Open this Markdown as an editable OpenDocument with equations" : "Open this file in Euro-Office, the office suite")
      : "Euro-Office is not installed: install it from Help ▸ Setup wizard ▸ Modules";
  });
}
if ($("textOpenOffice")) $("textOpenOffice").onclick = () => {
  const b = $("textOpenOffice");
  if (b.getAttribute("aria-disabled") === "true") return notInstalledMenu(b);
  void openTextInOffice();
};
const ODT_MIME = "application/vnd.oasis.opendocument.text";
async function markdownOfficeFile(mdName, { includeNotes = false } = {}) {
  const title = textView.name;
  const documentText = textView.text;
  let notesText = "";
  if (includeNotes) {
    const api = await notesApi();
    await api.flush();
    notesText = api.text || "";
  }
  const { markdownOdt } = await import("./markdown-odt.js");
  const bytes = await markdownOdt({
    title, documentText, notesText, imageUrl: textImageUrl,
    toHtml: (text) => call("markdownHtml", { text }),
  });
  const name = mdName.replace(/\.[^.]+$/, ".odt").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
  return new File([bytes], name, { type: ODT_MIME });
}
async function openTextInOffice(anchor = $("textOpenOffice")) {
  if (!(await moduleState()).installed) return anchor && notInstalledMenu(anchor);
  if (officeFile && euroOfficeMode(officeFile.name)) return reopenWith(officeFile, "euro-office");
  const mdName = markdownOfficeName();
  if (!mdName) return status("Only Markdown documents can be opened in Euro-Office from here.", true);
  const original = textView.text, member = docMember;
  status("Preparing the OpenDocument for Euro-Office…");
  try {
    const file = await markdownOfficeFile(mdName);
    if (!textView.visible || textView.text !== original || docMember !== member) return;
    const before = { dirty, changed };
    dirty = changed = false;
    markdownOrigin = { name: mdName, officeName: file.name, text: original, member, unsaved: Boolean(before.dirty && before.changed) };
    try {
      if (await officeModule.open(file, { mode: "convert" })) return true;
    } catch (error) {
      status(error.message, true);
    }
    await openOfficeAsText(file);
    ({ dirty, changed } = before);
    return false;
  } catch (error) { status(error.message, true); }
}
let markdownOrigin = null;
async function openOfficeAsText(file) {
  const origin = markdownOrigin && file?.name === markdownOrigin.officeName ? markdownOrigin : null;
  markdownOrigin = null;
  if (!origin) return reopenWith(file, "text");
  const member = origin.member;
  const opened = await reopenWith(new File([origin.text], origin.name, { type: "text/markdown" }), "text");
  if (!opened) return opened;
  if (member) await setDocMember(member);
  if (origin.unsaved) { dirty = changed = true; savedState(); }
  return opened;
}
function markdownOfficeName() {
  if (!textView.hasDocument || textView.diagram || textView.typst) return "";
  const name = textView.name || activeFileName || "";
  if (isMarkdownName(name)) return name;
  if (isMarkdownName(activeFileName || "")) return activeFileName;
  return textView.markdown && !/\.[a-z0-9]{1,6}$/i.test(name) ? `${name || "Untitled"}.md` : "";
}
setReopenWith(async (file, opener) => {
  if (!file || busy() || !canReplace()) return false;
  openOnceWith(file.name, opener);
  await load(file).catch(() => {});
  return true;
});
const officeView = officeViewer({
  root: $("officeView"),
  host: $("officeHost"),
  title: $("officeTitle"),
  stateEl: $("officeState"),
  saveBtn: $("officeSave"),
  textBtn: $("officeOpenText"),
  getTheme: () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
  getLang: () => "en",
  onOpenAsText: (file) => void openOfficeAsText(file),
  canOpenAsText: (file) => Boolean(markdownOrigin && file?.name === markdownOrigin.officeName),
  onEditPrefab: async ({ spec }) => {
    const updated = await editFigureSpec(spec);
    if (!updated) return null;
    const { markdownPrefabBlockForSpec } = await import("./chinese/zh-menu.js");
    const { svgUriToPng, PREFAB_LINE } = await import("./markdown-prefab.js");
    const block = await markdownPrefabBlockForSpec(updated);
    const match = block?.match(PREFAB_LINE);
    if (!match) return null;
    const dataUrl = await svgUriToPng(match[2]);
    const title = match[1] || updated.title || updated.type || "Prefab";
    const descr = `notecomplete-prefab:${JSON.stringify(updated)}`;
    return { dataUrl, descr, title };
  },
  onDirtyChange: (isDirty, name) => {
    dirty = changed = isDirty;
    tabBar.update({ title: name || activeFileName || "Document", dirty: isDirty }); sendInbox?.publish();
  },
  onStatus: (msg, err) => status(msg, err),
  onSaveBytes: async ({ file, bytes, plan, copyTarget }) => {
    if (!plan || plan.kind === "none") return { savedName: file.name };
    const bridge = window.notecompleteFiles;
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    if (plan.kind === "copy") {
      if (copyTarget?.path && bridge?.writeOpened) {
        await bridge.writeOpened(copyTarget.path, bytes);
        await library.rememberLocal(copyTarget.path, copyTarget.name, bytes.byteLength).catch(() => {});
        return { savedName: copyTarget.name, copyTarget, message: `Saved ${copyTarget.name} (original untouched).` };
      }
      if (bridge?.saveFile) {
        const chosen = await bridge.saveFile(plan.name, bytes);
        if (chosen?.path) {
          await library.rememberLocal(chosen.path, chosen.name, chosen.size ?? bytes.byteLength).catch(() => {});
          return { savedName: chosen.name, copyTarget: chosen, message: `Saved new copy as ${chosen.name} (original untouched).` };
        }
      }
      if (library?.keepSaved) {
        const entry = await library.keepSaved(plan.name, blob);
        return { savedName: entry.name, message: `Saved new copy as ${entry.name} in Library (original untouched).` };
      }
      await download(bytes, plan.name, "application/octet-stream");
      return { savedName: plan.name, message: `Downloaded new copy ${plan.name}.` };
    }
    if (docMember?.source === "local" && docMember.path && bridge?.writeOpened) {
      await bridge.writeOpened(docMember.path, bytes);
      await library.rememberLocal(docMember.path, docMember.name || file.name, bytes.byteLength).catch(() => {});
      return { savedName: docMember.name || file.name, message: `Saved ${docMember.name || file.name}.` };
    }
    if (docMember?.source === "drive" && noteEntryKey && library?.entry) {
      const entry = await library.entry(noteEntryKey).catch(() => null);
      if (entry?.driveId && drive?.upload) {
        await drive.upload(entry, blob);
        await library.keepSaved(file.name, blob, { key: noteEntryKey }).catch(() => {});
        return { savedName: file.name, message: `Saved ${file.name} to Google Drive.` };
      }
    }
    if ((docMember?.source === "imported" || noteEntryKey.startsWith("imported:")) && library?.keepSaved) {
      const entry = await library.keepSaved(file.name, blob, { key: docMember?.key || noteEntryKey });
      return { savedName: entry.name, message: `Saved ${entry.name} in Library.` };
    }
    if (bridge?.saveFile) {
      const chosen = await bridge.saveFile(file.name, bytes);
      if (chosen?.path) {
        await library.rememberLocal(chosen.path, chosen.name, chosen.size ?? bytes.byteLength).catch(() => {});
        await setDocMember(localMember(chosen.path, chosen.name));
        return { savedName: chosen.name, message: `Saved ${chosen.name}.` };
      }
    }
    await download(bytes, file.name, "application/octet-stream");
    return { savedName: file.name, message: `Downloaded ${file.name}.` };
  },
});
setOfficeOpener(async (file, { mode = "edit" } = {}) => {
  reset({ opening: true });
  activeFileName = file.name || "Document";
  activeDocKind = "office";
  officeFile = file;
  $("title").textContent = activeFileName;
  document.title = `${activeFileName} — NoteComplete`;
  tabBar.update({ title: activeFileName, dirty: false }); sendInbox?.publish();
  home.hide();
  $("editor").hidden = true;
  $("htmlView").hidden = true;
  $("textView").hidden = true;
  $("webView").hidden = true;
  const opened = await officeView.open(file, { mode });
  if (opened === false) { reset(); return false; }
  showDocument();
  rememberDocument();
  documentControls();
  status(`Opened ${activeFileName} in Euro-Office.`);
  return true;
});
if ($("textOpenRStudio")) {
  $("textOpenRStudio").onclick = async () => {
    const filePath = docMember?.source === "local" ? docMember.path : "";
    const name = docMember?.name || `${textView.name || "script"}.R`;
    const kind = /\.(rmd|qmd)$/i.test(name) ? "rmd" : "r";
    await openRStudioTarget({ filePath, title: name, code: filePath ? "" : textView.text, kind });
  };
}
window.addEventListener("focus", async () => {
  if (!textView?.visible || !textView?.hasDocument || converted || changed) return;
  if (docMember?.source !== "local" || !docMember?.path || !window.notecompleteFiles?.readRecent) return;
  const member = docMember;
  try {
    const bytes = await window.notecompleteFiles.readRecent(member.path);
    if (!bytes) return;
    const data = new Uint8Array(bytes);
    if (data.subarray(0, 4096).includes(0)) return;
    if (docMember !== member || converted || changed || !textView.hasDocument) return;
    const diskText = decodeText(data);
    if (diskText && diskText !== textView.text) {
      await textView.open({
        text: diskText,
        name: textView.name,
        markdown: textView.markdown,
        key: docMember.name,
        edit: textView.editing,
        split: $("textView").classList.contains("split-preview"),
      });
      status(`Synced ${docMember.name} from disk.`);
    }
  } catch {   }
});
if ($("homeCreatePrefab")) $("homeCreatePrefab").onclick = () => insertPrefab(panels[page]);
if ($("homeMenuNewHub")) $("homeMenuNewHub").onclick = () => { closeHomeFileMenu(); $("newNoteOpen")?.click(); };
if ($("homeMenuBlank")) $("homeMenuBlank").onclick = () => { closeHomeFileMenu(); $("newDocument")?.click(); };
if ($("homeMenuPrefab")) $("homeMenuPrefab").onclick = () => { closeHomeFileMenu(); insertPrefab(panels[page]); };
if ($("homeMenuHandwritten")) $("homeMenuHandwritten").onclick = () => { closeHomeFileMenu(); $("newHandwritten")?.click(); };
if ($("homeMenuTakeNotesAi")) $("homeMenuTakeNotesAi").onclick = () => { closeHomeFileMenu(); $("takeNotesAi")?.click(); };
$("newCancel").onclick = () => $("newDialog").close();
$("newCreate").onclick = async () => {
  if (!canReplace()) return;
  const canvas = newKind() === "canvas";
  const preset = $("newPreset").value, count = canvas ? 1 : Math.max(1, Math.min(200, Math.round(Number($("newCount").value) || 1)));
  const size = newDocPaperSize(preset, canvas);
  if (!size.every((n) => Number.isFinite(n) && n > 0)) return status("Choose a page size.", true);
  const format = newFormat(document.querySelector('[name="newFormat"]:checked')?.value);
  try {
    localStorage.setItem("notecomplete-new-format", format);
    localStorage.setItem("notecomplete-new-template", newDocTemplate);
    localStorage.setItem("notecomplete-new-color", newDocColor);
    localStorage.setItem("notecomplete-new-orient", newDocOrientation);
  } catch {   }
  const title = $("newName").value.trim() || "Untitled";
  $("newDialog").close();
  const seed = crypto.getRandomValues(new Uint8Array(16));
  notePath = noteEntryKey = ""; setDocMember(null);
  if (newDocImportedPdf && !canvas) {
    const imported = newDocImportedPdf;
    newDocImportedPdf = null;
    syncNewImportPdfUi();
    await load(new File([seed], `${title}${SAVE_EXT[format]}`), {
      kind: "pdf",
      title,
      sizes: imported.sizes,
      bytes: imported.bytes.buffer.slice(imported.bytes.byteOffset, imported.bytes.byteOffset + imported.bytes.byteLength),
      saveAs: format,
      canvas: false,
    });
    return;
  }
  const sizes = Array.from({ length: count }, () => size);
  const paperPdf = buildPaperPdf({ sizes, template: newDocTemplate, color: newDocColor });
  const bytes = paperPdf.byteLength ? paperPdf.buffer.slice(paperPdf.byteOffset, paperPdf.byteOffset + paperPdf.byteLength) : new ArrayBuffer(0);
  await load(new File([seed], `${title}${SAVE_EXT[format]}`), { kind: "blank", title, sizes, bytes, saveAs: format, canvas });
};
const jobs = jobChip({ status });
const ai = jobs.watchAi(sharedAI());
const converter = handwritingConverter({
  call,
  status,
  ai,
  hasDocument: () => !!doc,
  sourceText: () => (!doc && textView?.visible && (converted || isMarkdownName(textView.key)) ? textView.text : ""),
  onCreate: async ({ title, markdown, options }) => {
    if (!canReplace()) return;
    let format = "project";
    try { format = newFormat(localStorage.getItem("notecomplete-new-format")); } catch {   }
    const seed = crypto.getRandomValues(new Uint8Array(16));
    notePath = noteEntryKey = ""; setDocMember(null);
    await load(new File([seed], `${title}${SAVE_EXT[format]}`), { kind: "handwritten", title, markdown, options, bytes: new ArrayBuffer(0), saveAs: format });
  },
  onInsert: async ({ markdown, options, where }) => {
    if (!doc || busy()) return;
    const at = insertAt(where, page, doc.pages);
    await action("insertHandwritten", { at, markdown, options, focus: at });
  },
  context: () => ({
    openPdf,
    library,
    groups,
    hasOpenDoc: () => !!doc || studyText(),
    openDocTitle: () => (studyText() ? (textView.name || "Document") : (doc?.title || "Note")),
    openDocPages: () => (studyText() ? textSource.count : (doc?.pages || 0)),
    openDocResource: currentDocResource,
    pageText: studyDeps.pageText,
    pageCanvas: studyDeps.pageCanvas,
    notesText: studyDeps.notesText,
    openGeneratedFile,
    refreshHome: () => home?.renderRecent?.(),
  }),
});
$("newHandwritten").onclick = () => { closeMenus(); converter.open(); };
$("newWithAi").hidden = !sharedAI();
$("newWithAi").onclick = () => { closeMenus(); converter.open({ withAi: true }); };
$("insertHandwritten").onclick = () => { closeMenus(); if (doc) converter.open({ insert: true }); };
function closeMenus() {
  for (const menu of document.querySelectorAll("details.menu")) menu.open = false;
  $("imageTypes").hidden = true;
  $("pdfKinds").hidden = true;
  $("exportPdfMenu").setAttribute("aria-expanded", "false");
  $("exportImage").setAttribute("aria-expanded", "false");
}
if (isIOSDevice(navigator)) {
  const pd = $("printDoc");
  if (pd) {
    for (const node of pd.childNodes) if (node.nodeType === 3 && node.textContent.trim()) node.textContent = "Save / Print PDF…";
    pd.title = "Save as PDF to open the iOS Share & Print sheet";
  }
  const pdg = $("printDialogGo");
  if (pdg) { pdg.textContent = "Save / Print PDF"; pdg.title = "On iOS, saving as PDF opens the Share & Print sheet"; }
  const pdp = $("printDialogPdf");
  if (pdp) pdp.hidden = true;
}
const { exportRequest, exportRequested, pdf: exportPagesPdf, markdownPdf: exportTextPdf } = pageExporter({
  pageCanvas,
  call,
  documentInfo: () => ({ pages: doc?.pages || 0, title: doc?.title || "Note" }),
  currentPage: () => page,
  currentPanel: () => panels[page],
  pdfImage,
  backgroundPlacement,
  chinese: { ruby: rubyForExport, rubySvg, embedFont: embedChineseFont },
  filename,
  download,
  jobs: { start: (...a) => jobs.start(...a) },
  status,
  save,
  busy,
  closeMenus,
  markdownPdfInfo: async () => {
    const title = $("title").textContent || activeFileName || "Document";
    let documentText = textView.hasDocument ? textView.text : "";
    const html = htmlView.hasDocument ? htmlView.text : "";
    const api = await notesApi();
    await api.flush();
    const notesText = api.text || "";
    if (html) documentText = (await import("./office.js")).htmlToMarkdown(html);
    const sourceName = textView.hasDocument ? (docMember?.name || activeFileName) : "";
    return { title, documentText, notesText, sourceName };
  },
  toHtml: (text) => call("markdownHtml", { text }),
  imageUrl: textImageUrl,
  $,
});
const odtExporter = odtExportController({
  call,
  pageCanvas,
  documentInfo: () => ({ pages: doc?.pages || 0, title: doc?.title || "Note" }),
  getPanels: () => panels,
  backgrounds: () => backgrounds,
  filename,
  download,
  openGeneratedFile: async (file) => openChosen(file),
  openInEuroOffice: async (file) => {
    if (library?.rememberImported) await library.rememberImported(file, { origin: "OpenOffice (.odt)" }).catch(() => null);
    reset({ opening: true });
    activeFileName = file.name || "Document.odt";
    activeDocKind = "office";
    officeFile = file;
    $("title").textContent = activeFileName;
    document.title = `${activeFileName} — NoteComplete`;
    tabBar.update({ title: activeFileName, dirty: false }); sendInbox?.publish();
    home.hide();
    $("editor").hidden = true;
    $("htmlView").hidden = true;
    $("textView").hidden = true;
    $("webView").hidden = true;
    const opened = await officeView.open(file, { mode: "edit" });
    if (opened === false) { reset(); return false; }
    showDocument();
    rememberDocument();
    documentControls();
    return true;
  },
  jobs: { start: (...a) => jobs.start(...a) },
  status,
  busy,
  closeMenus,
});
$("exportOdt").onclick = async () => {
  const name = markdownOfficeName();
  if (doc) return odtExporter.open();
  if (!name) return;
  closeMenus();
  const job = jobs.start("OpenDocument", { pages: 1, batches: 1, kind: "export" });
  try {
    const file = await markdownOfficeFile(name, { includeNotes: true });
    await download(file, file.name, ODT_MIME);
    job.finish(`Exported ${file.name}.`);
  } catch (error) { job.fail(error.message); }
};
configureRuby({
  getNote: () => (doc ? call("getChinese") : Promise.resolve({})),
  setNote: (chinese) => doc && call("setChinese", { chinese }),
  changed: () => { if (doc && collab?.role !== "tablet") { dirty = changed = true; savedState(); } },
  roots: () => panels.map((p) => p.render).filter(Boolean),
});
wireRubyControls();
let notes = null, notesLoading = null;
function notesApi() {
  return notesLoading ||= import("./notes.js").then(({ notesController }) => {
    notes = notesController({
      call,
      jump,
      currentPage: () => page,
      store: library.store,
      status,
      editPrefab: (spec) => figureEditor(spec, { editing: true }),
      choosePrefab: () => chooseFigureSpec(),
    });
    if (doc) return notes.load(find.fingerprint).then(() => notes);
    if (htmlView.hasDocument || textView.hasDocument) return notes.load(sideFp, { core: false }).then(() => notes);
    return notes;
  });
}
$("notesToggle").onclick = async () => {
  if (document.body.classList.contains("guest-mode")) return;
  const api = await notesApi();
  if (api.visible) await api.close();
  else await api.open();
  $("notesToggle").setAttribute("aria-expanded", String(api.visible));
  resize();
};
const notesButton = () => (!doc && htmlView.visible ? $("htmlNotes") : !doc && textView.visible ? $("textNotes") : $("notesToggle"));
for (const id of ["htmlNotes", "textNotes"]) $(id).onclick = async () => {
  const api = await notesApi();
  if (api.visible) await api.close();
  else await api.open();
  for (const button of ["htmlNotes", "textNotes", "notesToggle"]) $(button).setAttribute("aria-expanded", String(api.visible));
};
$("closeNotes").onclick = () => notesButton().click();
function toggleSide(side) {
  if (side === "left") { if (doc) $("pagesToggle").click(); }
  else if (doc || htmlView.visible || textView.visible) notesButton().click();
}
const sideTabs = Object.fromEntries(["left", "right"].map((side) => {
  const tab = Object.assign(document.createElement("button"), { type: "button", className: `side-edge ${side}`, hidden: true });
  tab.setAttribute("aria-label", side === "left" ? "Show the pages" : "Show the notes");
  tab.title = side === "left" ? "Show the pages (Ctrl Alt B)" : "Show the notes (Ctrl B)";
  tab.append(icon(side === "left" ? "chevronRight" : "chevronLeft"));
  tab.onclick = () => toggleSide(side);
  document.querySelector(".workspace")?.append(tab);
  return [side, tab];
}));
function syncSideTabs() {
  sideTabs.left.hidden = !doc || pagesPanelShown() || $("editor").hidden;
  sideTabs.right.hidden = !(doc || htmlView.visible || textView.visible) || !$("notesPanel").hidden || document.body.classList.contains("guest-mode");
}
const sideWatch = new MutationObserver(syncSideTabs);
for (const id of ["pagesDrawer", "notesPanel", "editor"]) sideWatch.observe($(id), { attributes: true, attributeFilter: ["hidden", "class", "inert"] });
for (const id of ["closePages", "closeNotes"]) $(id).title = id === "closePages" ? "Hide the pages (Ctrl Alt B)" : "Hide the notes (Ctrl B)";
resizablePanels(document.querySelector("#editor .workspace"), [{ panel: pagesDrawer, variable: "--pages-width", side: "left", key: "pages", min: 132, max: 560 }]);
for (const slot of ["htmlGroupSlot", "textGroupSlot", "webGroupSlot"]) {
  const body = $(slot)?.closest(".side-body");
  if (body) resizablePanels(body, [{ panel: $("groupPanel"), variable: "--group-width", side: "left", key: "group", min: 150, max: 560 }]);
}
installMarquee();
try { const w = Number(localStorage.getItem("notecomplete-notes-width")); if (w >= 240) $("notesPanel").style.width = `${w}px`; } catch {   }
$("notesResize").onpointerdown = (down) => {
  down.preventDefault();
  const start = down.clientX, width = $("notesPanel").offsetWidth;
  $("notesResize").setPointerCapture(down.pointerId);
  $("notesResize").onpointermove = (e) => { const z = uiZoom(); $("notesPanel").style.width = `${Math.max(240, Math.min((innerWidth / z) * 0.7, width + (start - e.clientX) / z))}px`; };
  $("notesResize").onpointerup = () => {
    $("notesResize").onpointermove = $("notesResize").onpointerup = null;
    try { localStorage.setItem("notecomplete-notes-width", String($("notesPanel").offsetWidth)); } catch {   }
    resize();
  };
};
window.addEventListener("beforeunload", (e) => {
  if (dirty && changed) {
    e.preventDefault();
    e.returnValue = "";
  }
});
if (!window.notecompleteApp?.bundledReader && "serviceWorker" in navigator) {
  const register = () => navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready).then(() => import("./prefab-packs.js").then((m) => m.topUp())).catch(() => {   });
  if (/^\/(join|tablet|send)$/.test(location.pathname)) {
    const later = setTimeout(register, 60000);
    addEventListener("notecomplete:joined", () => { clearTimeout(later); setTimeout(register, 2000); }, { once: true });
  } else register();
}

function shapeHandles(p) {
  selection.render(p);
}
function showHeic(root, svg) {
  if (typeof svg === "string" && svg.includes('data-format="heic"')) import("./heic.js").then((m) => m.showHeicPictures(root)).catch(() => {   });
}
async function patchItem(item, adjustment, crop = null) {
  if (busy() || !doc) return null;
  editing = true;
  const token = epoch;
  try {
    const result = crop
      ? await mutate("crop", { page: item.page, itemId: item.id, rect: crop })
      : await mutate("adjust", { page: item.page, itemId: item.id, adjustment });
    if (token !== epoch) return null;
    dirty = changed = true;
    savedState();
    Object.assign(doc, {
      can_undo: result.can_undo,
      can_redo: result.can_redo,
      edit_count: result.edit_count,
    });
    const p = panels[item.page],
      el = p.render?.querySelector(`[data-item="${item.id}"]`);
    if (el) {
      el.innerHTML = result.svg;
      el.removeAttribute("transform");
      showHeic(el, result.svg);
      paintTapes(p.render, p.index);
      typesetMath(p.render, p.view?.texts);
      const svgEl = p.render.querySelector(":scope > svg");
      if (svgEl) rubySvg(svgEl).catch(() => {});
    }
    if (p.view) {
      Object.assign(p.view, {
        can_undo: result.can_undo,
        can_redo: result.can_redo,
        edit_count: result.edit_count,
      });
    }
    $("undo").disabled = !result.can_undo;
    $("redo").disabled = !result.can_redo;
    p.edits = pageEdits(p) + 1;
    updatePagePreview(p);
    status("Item updated. You can undo this change.");
    return result;
  } catch (e) {
    if (token === epoch) status(e.message, true);
    return null;
  } finally {
    if (token === epoch) editing = false;
  }
}
prefabFlyout($("shapePrefab"), () => panels[page]);
function prefabFlyout(button, panel) {
  let timer = 0, menu = null;
  const close = () => { clearTimeout(timer); if (menu?.isConnected) closeContextMenu(); menu = null; };
  button.onclick = () => { close(); insertPrefab(panel()); };
  button.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch" || !doc) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const recent = recentPrefabs(6);
      if (!recent.length || editing || figureIsOpen() || document.querySelector("dialog[open], .pk-window")) return;
      const r = button.getBoundingClientRect();
      if (!r.width && !r.height) return;
      menu = openContextMenu(r.left, r.bottom + 4, [
        ...recent.map((choice) => ({ label: choice.label, icon: choice.icon, run: () => insertPrefab(panel(), null, choice) })),
        "-",
        { label: "All prefabs…", icon: "search", key: "⇧X", run: () => insertPrefab(panel()) },
      ], { title: "Recently used" });
      menu?.addEventListener("pointerleave", () => { timer = setTimeout(close, 350); });
      menu?.addEventListener("pointerenter", () => clearTimeout(timer));
    }, 300);
  });
  button.addEventListener("pointerleave", () => { clearTimeout(timer); if (menu) timer = setTimeout(close, 350); });
}
textToolFlyout(document.querySelector('#toolbar [data-tool="text"]'));
function textToolFlyout(button) {
  if (!button) return;
  let timer = 0, menu = null;
  const close = () => { clearTimeout(timer); if (menu?.isConnected) closeContextMenu(); menu = null; };
  const scheduleClose = () => { clearTimeout(timer); timer = setTimeout(close, 350); };
  const watch = (el) => {
    el?.addEventListener("pointerenter", () => clearTimeout(timer));
    el?.addEventListener("pointerleave", scheduleClose);
  };
  const openMenu = () => {
    if (!doc || editing || figureIsOpen() || document.querySelector("dialog[open], .pk-window")) return;
    const r = button.getBoundingClientRect();
    if (!r.width && !r.height) return;
    const dock = document.body.dataset.landscapeDock;
    const x = dock === "left" ? r.right + 4 : dock === "right" ? r.left - 4 : r.left;
    const y = dock === "left" || dock === "right" ? r.top : r.bottom + 4;
    const isZh = $("zhModeToggle")?.getAttribute("aria-pressed") === "true";
    const fonts = [...($("textFont")?.options || [])].filter((o) => o.value !== "__import__");
    menu = openContextMenu(x, y, [
      {
        label: `Font: ${$("textFont")?.selectedOptions?.[0]?.textContent || "Sans"}`,
        icon: "text",
        submenu: () => fonts.map((o) => ({
          label: o.textContent,
          checked: $("textFont")?.value === o.value,
          run: () => { if ($("textFont")) { $("textFont").value = o.value; $("textFont").dispatchEvent(new Event("change", { bubbles: true })); } },
        })),
      },
      {
        label: `Size: ${$("textSize")?.value || "16"}`,
        icon: "text",
        submenu: () => [12, 14, 16, 18, 22, 28, 36, 48].map((sz) => ({
          label: `${sz} pt`,
          checked: Number($("textSize")?.value) === sz,
          run: () => { if ($("textSize")) { $("textSize").value = String(sz); $("textSize").dispatchEvent(new Event("change", { bubbles: true })); } },
        })),
      },
      "-",
      { label: "Bold", icon: "text", checked: $("textBold")?.getAttribute("aria-pressed") === "true", run: () => $("textBold")?.click() },
      { label: "Italic", icon: "text", checked: $("textItalic")?.getAttribute("aria-pressed") === "true", run: () => $("textItalic")?.click() },
      { label: "Math (LaTeX ∑)", icon: "graph", checked: $("textMath")?.getAttribute("aria-pressed") === "true", run: () => $("textMath")?.click() },
      "-",
      {
        label: isZh ? "Chinese input (Hanzi)" : "Chinese input (中)",
        icon: "text",
        checked: isZh,
        run: () => { $("zhModeToggle")?.click(); setTimeout(openMenu, 0); },
      },
      ...(isZh ? [
        { label: "Pinyin over characters (拼)", icon: "text", checked: $("zhRubyToggle")?.getAttribute("aria-pressed") === "true", run: () => $("zhRubyToggle")?.click() },
        { label: "Draw a Chinese character…", icon: "draw", run: () => { close(); $("zhDraw").click(); } },
        { label: "Compose from radicals…", icon: "hanBrush", run: () => { close(); $("zhCompose").click(); } },
        { label: "Stroke order (笔)…", icon: "draw", run: () => { close(); $("zhTraceToggle")?.click(); } },
      ] : []),
    ], { title: "Text options", onSub: watch, onClose: () => { clearTimeout(timer); menu = null; } });
    watch(menu);
  };
  button.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "touch" || !doc) return;
    clearTimeout(timer);
    timer = setTimeout(openMenu, 300);
  });
  button.addEventListener("pointerdown", () => clearTimeout(timer));
  button.addEventListener("pointerleave", () => { clearTimeout(timer); if (menu) scheduleClose(); });
}
$("insertShape").onclick = () => {
  if (!doc || editing) return;
  if ($("shape").value === "graph") return insertPrefab(panels[page]);
  const p = panels[page],
    r = p.el.getBoundingClientRect(),
    v = $("viewport").getBoundingClientRect();
  const cy = (((Math.max(r.top, v.top) + Math.min(r.bottom, v.bottom)) / 2 - r.top) / r.height) * p.size[1];
  insertShapeAt(p, [p.size[0] / 2, cy], $("shape").value);
};
function insertShapeAt(p, at, kind) {
  if (!doc || editing || !p) return;
  document.querySelector('[data-tool="shape"]').click();
  const cx = Math.max(110, Math.min(p.size[0] - 110, at[0])), cy = Math.max(80, Math.min(p.size[1] - 80, at[1]));
  const start = [cx - 100, cy - 60], end = [cx + 100, cy + 60],
    shape = { kind, start, end, ...fillFor(kind, $("color").value) },
    rgba = [1, 3, 5].map((i) => parseInt($("color").value.slice(i, i + 2), 16) / 255);
  action("draw", {
    page: p.index,
    line: { points: shapePoints(kind, start, end), shape, width: Number($("width").value), rgba: [...rgba, 1], tool: 0, layer: activeLayer },
  });
}

$("audioDownload").onclick = async (event) => {
  if (!window.ReactNativeWebView) return;
  event.preventDefault();
  try {
    const { href, download: name } = event.currentTarget;
    const blob = await (await fetch(href)).blob();
    await download(blob, name, blob.type);
  } catch (e) {
    status(e.message, true);
  }
};

function currentZoom() {
  const p = panels[page];
  if (!p) return 1;
  const set = parseFloat(p.el.style.width);
  return set > 0 ? (set * (pinch?.scale || 1)) / p.size[0] : p.el.getBoundingClientRect().width / p.size[0];
}
function updateZoom() {
  const value = currentZoom();
  if (document.activeElement !== $("zoomValue")) $("zoomValue").value = zoom === "fit" && !pinch ? "Fit" : Math.round(value * 100) + "%";
  $("zoomFit").setAttribute("aria-pressed", String(zoom === "fit"));
  $("zoomOut").disabled = value <= MIN_ZOOM + 1e-8;
  $("zoomIn").disabled = value >= MAX_ZOOM - 1e-8;
}
function setZoom(value) {
  cancelGesture();
  clearPinch();
  freeFitWidth = 0;
  zoom = value === "fit" ? value : clampZoom(value);
  resize();
}
function clearPinch() {
  if (pinch) {
    clearTimeout(pinch.timer);
    pinch = null;
    $("pages").style.transform = $("pages").style.transformOrigin = $("pages").style.willChange = "";
  }
}
function stepZoom(direction) {
  keyZoom(direction);
}

const receiveNativeFile = receiveNativeFiles({ open: openImportedFile, canReplace, isBusy: busy, status });

function dockNoteAudioToGlobalBar() {
  const hasAudio = audio.entries?.length > 0 && (!audio.paused || audio.time > 0);
  if (!hasAudio) return;
  const sel = $("recording");
  globalAudio.attachExternal({
    getTitle: () => sel?.options?.[sel.selectedIndex]?.textContent?.trim() || "Note audio",
    getTime: () => audio.time,
    getDuration: () => audio.duration,
    isPaused: () => audio.paused,
    isMuted: () => Boolean(audio.muted),
    getRate: () => audio.rate,
    togglePlay: () => $("playAudio")?.click(),
    skip: (delta) => audio.seek(Math.max(0, Math.min(audio.duration || Infinity, audio.time + delta))),
    seek: (t) => audio.seek(t),
    toggleMute: () => { if (typeof audio.setMuted === "function") audio.setMuted(!audio.muted); else audio.audio.muted = !audio.audio.muted; },
    stepRate: (dir) => audio.stepRate(dir),
    onOpen: () => toggleAudio(true),
    onStop: () => {
      if (audio.virtual) { audio.virtual.paused = true; audio.update?.(); }
      else audio.audio?.pause();
    },
  });
}
function audioButton() {
  const button = markdownAudioKey ? $("textAudioToggle") : $("audioToggle");
  return button.hidden ? null : button;
}
function audioShortcut(e) {
  const button = audioButton(), k = e.key;
  if (!button) return false;
  if (k === "a") return button.click(), true;
  if (k === "A" && doc) return $("audioPage").click(), true;
  if (k === "K" && !$("audioBar").hidden) return $("trimAudio")?.click(), true;
  if (k === "R") return (addedStore.recording ? stopRecording() : (toggleAudio(true), startRecording())), true;
  if (k === "i") return $(markdownAudioKey ? "markdownAudioSync" : "syncEnabled").click(), true;
  if (["j", "k", "l"].includes(k)) {
    if (k === "k") { if (!e.repeat) $("playAudio").click(); }
    else audio.skip(k === "j" ? -1 : 1, e.repeat);
    return true;
  }
  if ((k === "[" || k === "]")) return status(`Playback speed ${audio.stepRate(k === "]" ? 1 : -1)}×.`), true;
  return false;
}
function toggleAudio(open = $("audioBar").hidden, { forceStop = false } = {}) {
  const button = audioButton();
  if (!button) return;
  $("audioBar").hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  if (open) {
    if (globalAudio.isExternal) globalAudio.detachExternal({ stop: false });
    audio.transcript.lookup();
  } else if (forceStop) {
    if (globalAudio.isExternal) globalAudio.detachExternal({ stop: false });
    if (audio.virtual) { audio.virtual.paused = true; audio.update?.(); }
    else audio.audio?.pause();
  } else {
    dockNoteAudioToGlobalBar();
  }
}
function setDarkPages(on) {
  document.body.classList.toggle("pages-dark", on);
  $("pagesDark").setAttribute("aria-pressed", String(on));
  try { localStorage.setItem("notecomplete-dark-pages", on ? "1" : ""); } catch {   }
  if (htmlViewReady) htmlDarkApply();
}
$("pagesDark").onclick = () => setDarkPages(!document.body.classList.contains("pages-dark"));
function setPageAlign(align) {
  const sheet = panels[page]?.el, before = sheet?.getBoundingClientRect().left;
  $("pages").dataset.align = align;
  if (zoom === "fit") resize();
  if (sheet && before !== undefined) $("viewport").scrollLeft += sheet.getBoundingClientRect().left - before;
  for (const b of document.querySelectorAll("#pageAlign [data-align]")) b.setAttribute("aria-checked", String(b.dataset.align === align));
  $("pageAlignFree").setAttribute("aria-pressed", String(align === "free"));
  for (const b of document.querySelectorAll("[data-align-menu]")) b.setAttribute("aria-pressed", String(b.dataset.alignMenu === align));
  try { localStorage.setItem("notecomplete-page-align", align); } catch {   }
}
for (const b of document.querySelectorAll("#pageAlign [data-align]")) b.onclick = () => setPageAlign(b.dataset.align);
$("pageAlignFree").onclick = () => setPageAlign($("pages").dataset.align === "free" ? "center" : "free");
for (const b of document.querySelectorAll("[data-align-menu]")) b.onclick = () => { setPageAlign(b.dataset.alignMenu); for (const m of document.querySelectorAll("details.menu")) m.open = false; };
try { setPageAlign(["left", "right", "free"].includes(localStorage.getItem("notecomplete-page-align")) ? localStorage.getItem("notecomplete-page-align") : "center"); } catch { setPageAlign("center"); }
const TEXT_WIDTHS = new Set(["480", "640", "760", "1000", "1280", "full"]);
function setTextAlign(align) {
  const next = ["left", "right"].includes(align) ? align : "center";
  const view = $("textView");
  if (view) view.dataset.textAlign = next;
  for (const b of document.querySelectorAll("#textAlign [data-align]")) b.setAttribute("aria-checked", String(b.dataset.align === next));
  try { localStorage.setItem("notecomplete-text-align", next); } catch {   }
}
function setTextWidth(width) {
  const next = TEXT_WIDTHS.has(String(width)) ? String(width) : "760";
  const view = $("textView");
  if (view) {
    view.dataset.textWidth = next;
    view.style.setProperty("--text-width", next === "full" ? "100%" : `${next}px`);
  }
  const sel = $("textWidth");
  if (sel) sel.value = next;
  try { localStorage.setItem("notecomplete-text-width", next); } catch {   }
}
for (const b of document.querySelectorAll("#textAlign [data-align]")) b.onclick = () => setTextAlign(b.dataset.align);
if ($("textWidth")) $("textWidth").onchange = (e) => setTextWidth(e.target.value);
try { setTextAlign(localStorage.getItem("notecomplete-text-align") || "center"); } catch { setTextAlign("center"); }
try { setTextWidth(localStorage.getItem("notecomplete-text-width") || "760"); } catch { setTextWidth("760"); }
function setPageSpread(value) {
  const next = Number(value) === 2 ? 2 : 1;
  const sheet = panels[page]?.el, before = sheet?.getBoundingClientRect().top;
  spread = next;
  $("pages").dataset.spread = String(next);
  if ($("pagesSpread")) $("pagesSpread").setAttribute("aria-pressed", String(next === 2));
  if ($("viewSpread")) $("viewSpread").setAttribute("aria-checked", String(next === 2));
  if (doc) resize();
  if (sheet && before !== undefined) $("viewport").scrollTop += sheet.getBoundingClientRect().top - before;
  try { localStorage.setItem("notecomplete-page-spread", String(next)); } catch {   }
}
if ($("pagesSpread")) $("pagesSpread").onclick = () => setPageSpread(spread === 2 ? 1 : 2);
if ($("viewSpread")) $("viewSpread").onclick = () => { setPageSpread(spread === 2 ? 1 : 2); closeMenus(); };
function fullscreenDoc() {
  try {
    if (window.top && window.top !== window && window.top.document?.documentElement?.requestFullscreen) {
      return window.top.document;
    }
  } catch {   }
  return document;
}
function isFullscreen() {
  const topDoc = fullscreenDoc();
  return Boolean(topDoc.fullscreenElement || document.fullscreenElement);
}
// Leave the user's ordinary toolbar and panel preferences intact during focus.
let focusFullscreen = false;
function setReaderFocus(on, fullscreen = false) {
  closeMenus();
  document.body.classList.toggle("reader-focus", on);
  $("focusMode").setAttribute("aria-checked", String(on));
  $("restoreFocus").hidden = !on;
  if (on && fullscreen && !isFullscreen() && fullscreenDoc().documentElement.requestFullscreen) {
    focusFullscreen = true;
    void toggleFullscreen().then(() => {
      if (!isFullscreen()) focusFullscreen = false;
    });
  } else if (!on && focusFullscreen) {
    focusFullscreen = false;
    if (isFullscreen()) void toggleFullscreen();
  }
  fitTools();
  requestAnimationFrame(resize);
}
$("restoreFocus").onclick = () => setReaderFocus(false);
$("focusMode").onclick = () => setReaderFocus($("restoreFocus").hidden, true);
const syncFocus = () => {
  const available = !$("editor").hidden || !$("textView").hidden || !$("htmlView").hidden;
  $("focusMode").disabled = $("workspaces").disabled = !available;
  if (!available && !$("restoreFocus").hidden) setReaderFocus(false);
};
const focusObserver = new MutationObserver(syncFocus);
for (const id of ["editor", "textView", "htmlView"]) focusObserver.observe($(id), { attributes: true, attributeFilter: ["hidden"] });
syncFocus();
$("workspaces").onclick = () => {
  const rect = $("workspaces").getBoundingClientRect();
  closeMenus();
  const pages = !$("editor").hidden;
  const markdown = textView.visible && textView.markdown && !textView.diagram && !$("textEdit").disabled && !$("textEdit").hidden;
  function preview() {
    if (markdown && textView.editing) $("textEdit").click();
  }
  openContextMenu(rect.left, rect.top, [
    { label: "Reading", icon: "fit", run() {
      preview();
      if (pages) selectTool("pan", { fromMenu: true });
      setReaderFocus(true);
    } },
    { label: "Handwriting", icon: "draw", disabled: !pages, run() {
      setToolsHidden(false, false);
      if (!$("notesPanel").hidden) notesButton().click();
      selectTool("draw", { fromMenu: true });
      setCompact(false);
    } },
    { label: "Study with notes", icon: "note", run() {
      preview();
      if (pages) {
        setToolsHidden(true, false);
        selectTool("pan", { fromMenu: true });
      }
      if ($("notesPanel").hidden) notesButton().click();
    } },
    { label: "Markdown · edit and preview", icon: "split", disabled: !markdown, run() {
      if (!$("notesPanel").hidden) notesButton().click();
      if (!textView.editing) $("textEdit").click();
      if ($("textSplitToggle").getAttribute("aria-pressed") !== "true") $("textSplitToggle").click();
    } },
  ], { title: "Workspace presets" });
};
function syncFullscreen() {
  if (focusFullscreen && !isFullscreen()) setReaderFocus(false);
  if ($("viewFullscreen")) $("viewFullscreen").setAttribute("aria-checked", String(isFullscreen()));
  fitTools();
  if (doc) requestAnimationFrame(resize);
}
async function toggleFullscreen() {
  const targetDoc = fullscreenDoc();
  try {
    if (isFullscreen()) await (targetDoc.fullscreenElement ? targetDoc : document).exitFullscreen?.();
    else await (targetDoc.documentElement.requestFullscreen ? targetDoc : document).documentElement.requestFullscreen?.();
  } catch {
    if (targetDoc !== document && !isFullscreen()) {
      try { await document.documentElement.requestFullscreen?.(); } catch { status("Full screen is unavailable in this browser view.", true); }
    } else {
      status("Full screen is unavailable in this browser view.", true);
    }
  }
  syncFullscreen();
}
if ($("viewFullscreen")) {
  if (window.notecompleteUpdates || window.ReactNativeWebView) $("viewFullscreen").hidden = true;
  $("viewFullscreen").onclick = () => { closeMenus(); void toggleFullscreen(); };
  document.addEventListener("fullscreenchange", syncFullscreen);
  const topDoc = fullscreenDoc();
  if (topDoc !== document) topDoc.addEventListener?.("fullscreenchange", syncFullscreen);
}
try { setPageSpread(localStorage.getItem("notecomplete-page-spread") === "2" ? 2 : 1); } catch { setPageSpread(1); }
$("speechSettingsToggle").onclick = () => {
  const open = $("speechSettings").hidden;
  $("speechSettings").hidden = !open;
  $("speechSettingsToggle").setAttribute("aria-expanded", String(open));
};
try { setDarkPages(localStorage.getItem("notecomplete-dark-pages") === "1"); } catch {   }
$("audioToggle").onclick = () => toggleAudio();
$("textAudioToggle").onclick = () => toggleAudio();
const screenArea = () => { const z = uiZoom(); return { left: 0, top: 0, width: Math.round(innerWidth / z), height: Math.round(innerHeight / z) }; };
floatingWindow($("audioBar"), { screen: screenArea, key: "notecomplete-audio-window", head: $("audioBar").querySelector(".audio-head"), close: $("audioClose"), label: "Audio", compact: { cls: "compact" }, scroll: true });
floatingWindow($("chatPanel"), { screen: screenArea, key: "notecomplete-chat-window", head: $("chatPanel").querySelector(".chat-head"), close: $("chatClose"), label: "Ask AI", compact: { cls: "compact" }, minHeight: 220 });
$("audioClose").title = "Close panel (keeps audio in top bar; Shift+click or Shift+X to stop & close)";
$("audioClose").onclick = (e) => toggleAudio(false, { forceStop: Boolean(e?.shiftKey) });
$("audioBar").addEventListener("keydown", (e) => {
  if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "x" && !e.target.closest?.("input, textarea, [contenteditable]")) {
    e.preventDefault();
    e.stopPropagation();
    toggleAudio(false, { forceStop: true });
  }
});
$("transcriptEdit").onclick = () => audio.transcript.toggleEdit();

async function openChosen(file, entry = null) {
  if (!ready || busy()) throw Error("Wait for the current operation to finish, then choose the file again.");
  const localPath = entry?.source === "local" ? (entry.path || "") : "";
  if (await openMediaFile(file, { path: localPath, origin: entry?.origin || "Recent" })) return false;
  if (await openArchiveFile(file)) return false;
  if (!canReplace()) return false;
  await load(file, null, entry?.key ? readPosition(entry.key) : null);
  return true;
}
const library = new Library();
const rawGroups = groupStore({ store: library.store });
const transientFolders = new Map();
const groups = {
  ...rawGroups,
  async openFolder(chosen, { skipRecent = false } = {}) {
    if (skipRecent || chosen?.skipRecent) {
      const id = `transient-folder:${chosen.folder || chosen.name}`;
      const group = {
        id,
        name: chosen.name,
        folder: chosen.folder || '',
        transient: true,
        skipRecent: true,
        starred: [],
        members: (chosen.files || []).map((f) => ({
          ...(f.path ? localMember(f.path, f.name) : { key: `browser-folder:${id}:${f.name}`, name: f.name, source: 'browser-folder', file: f.file || null, handle: f.handle || null, folderName: chosen.name }),
          inFolder: true,
          skipRecent: true,
          ...(f.modified ? { modified: f.modified } : {}),
          ...(f.size ? { size: f.size } : {}),
        })),
      };
      transientFolders.set(id, group);
      return group;
    }
    if (chosen?.browserFiles) {
      const id = `browser-folder:${chosen.name}:${Date.now().toString(36)}`;
      const group = {
        id,
        name: chosen.name,
        folder: '',
        transient: true,
        skipRecent: false,
        starred: [],
        members: chosen.browserFiles.map((f) => ({
          key: `browser-folder:${id}:${f.name}`,
          name: f.name,
          source: 'browser-folder',
          file: f.file || null,
          handle: f.handle || null,
          folderName: chosen.name,
          inFolder: true,
          skipRecent: false,
        })),
      };
      transientFolders.set(id, group);
      return group;
    }
    return rawGroups.openFolder(chosen);
  },
  async of(member) {
    if (member?.key) {
      for (const g of transientFolders.values()) {
        if (g.members?.some((m) => m.key === member.key)) return g;
        if (g.folder && member.path && (member.path.startsWith(g.folder.endsWith('/') ? g.folder : g.folder + '/') || member.path.replace(/\/[^/]*$/, '') === g.folder)) return g;
      }
    }
    return rawGroups.of(member);
  },
  async members(group, opts) {
    if (group?.transient) {
      const on = new Set(group.starred || []);
      const list = group.members || [];
      return [...list.filter((m) => on.has(m.key)).map((m) => ({ ...m, starred: true })), ...list.filter((m) => !on.has(m.key))];
    }
    return rawGroups.members(group, opts);
  },
  async star(group, key, on) {
    if (group?.transient) {
      group.starred = (group.starred || []).filter((k) => k !== key);
      if (on) group.starred.push(key);
      return;
    }
    return rawGroups.star(group, key, on);
  },
  async touch(group) {
    if (group?.transient) return;
    return rawGroups.touch(group);
  },
};
addedStore = addedAudio({ store: library.store });
let addedList = addedStore.list, clockTimer = 0;
addedStore.onchange = (list) => {
  if (list !== addedList) { addedList = list; audio.setAdded(list); }
  recordingState();
};
function recordingState() {
  const r = addedStore.recording;
  $("recordingRow").hidden = !r;
  $("audioSources").hidden = !!r;
  for (const el of [$("audioToggle"), $("textAudioToggle"), $("recordingRow")]) { el.classList.toggle("recording", !!r); el.classList.toggle("paused", !!r?.paused); }
  $("audioToggle").title = r ? `${r.mode === "animation" ? "Animation" : "Recording"} ${clock(r.seconds)}: audio and animation (A)` : "Audio and animation (A)";
  if (r) {
    $("recordingClock").textContent = clock(r.seconds);
    $("recordingNote").textContent = r.paused ? "Paused" : r.mode === "animation" ? "Recording animation" : "Recording";
    const pauseBtn = $("pauseRecording");
    if (pauseBtn) {
      pauseBtn.replaceChildren(icon(r.paused ? "play" : "pause"), r.paused ? "Resume" : "Pause");
    }
  }
  clearTimeout(clockTimer);
  if (r && !r.paused) clockTimer = setTimeout(recordingState, 500);
  const selected = audio.selected;
  $("textAudioMark").hidden = !markdownAudioKey || !(r?.here && r.mode === "audio" || selected?.added && !audio.isAnimation(selected));
  $("stripAudioToAnim").hidden = !(selected && selected.asset && selected.recording && !selected.added && !audio.isAnimation(selected));
  $("removeAudio").hidden = !selected;
  if (selected) {
    $("removeAudio").title = selected.added
      ? `Remove this added ${audio.isAnimation(selected) ? "animation" : "recording"} from the note`
      : `Remove this ${audio.isAnimation(selected) ? "animation" : "recording"} from the note (undoable with Ctrl Z)`;
  }
}
let startingRecording = false;
async function startRecording() {
  if (addedStore.recording || startingRecording) return;
  startingRecording = true;
  status("Waiting for the microphone: allow it when the browser asks.");
  const slow = setTimeout(() => status("Still waiting for the microphone. If no question appeared, allow it for this site in the browser's settings (Safari: aA → Website Settings → Microphone), then try again.", true), 6000);
  try {
    await addedStore.start();
    audio.audio.pause();
    status(markdownAudioKey ? "Recording. Use the clock button in the Markdown toolbar to mark a timestamp." : "Recording. Stop keeps it in this note.");
  } catch (e) {
    if (e.name === "AbortError") return;
    const said = {
      NotAllowedError: "The microphone is blocked for this site. Allow it in the browser's settings (Safari: aA → Website Settings → Microphone; a home screen app: Settings → Safari → Microphone), then try again.",
      SecurityError: "The browser does not allow the microphone here: it needs a secure (https) page.",
      NotFoundError: "No microphone found.",
      NotReadableError: "The microphone is in use by another app.",
    }[e.name];
    status(said || `Could not record: ${e.message || e.name}`, true);
  } finally { clearTimeout(slow); startingRecording = false; }
  recordingState();
}
function startAnimationRecording() {
  if (addedStore.recording || startingRecording) return;
  addedStore.startAnimation();
  if (!audio.paused) $("playAudio")?.click();
  recordingState();
  status("Recording animation (edit history only, no audio). Draw on the page, then press Stop.");
}
async function stopRecording() {
  if (!addedStore?.recording) return;
  try {
    const take = await addedStore.stop();
    if (take) {
      const kb = Math.max(1, Math.round(take.blob.size / 1024));
      status(`${take.name} kept in this note (${kb} KB).`);
    }
  } catch (e) { status(e.message, true); }
  recordingState();
}
function disarmRemove() {
  delete $("removeAudio").dataset.armed;
  if ($("removeAudioLabel")) $("removeAudioLabel").textContent = "Remove";
  else $("removeAudio").textContent = "Remove";
}
audio.onselect = () => { disarmRemove(); recordingState(); };
$("recordAudio").onclick = startRecording;
$("recordAnimation").onclick = startAnimationRecording;
$("stopRecording").onclick = stopRecording;
$("pauseRecording").onclick = () => { addedStore.pause(); recordingState(); };
$("importAudio").onclick = () => $("audioFile").click();
$("audioFile").accept = AUDIO_TYPES;
$("audioFile").onchange = async () => {
  const file = $("audioFile").files[0];
  $("audioFile").value = "";
  if (!file) return;
  try { const added = await addedStore.import(file); status(`${added.name} added to this note.`); }
  catch (e) { status(e.message, true); }
};
$("stripAudioToAnim").onclick = async () => {
  const entry = audio.selected;
  if (!entry?.asset?.id || entry.added) return;
  await action("stripAudioMedia", { assetId: entry.asset.id });
  status("Converted to animation (audio removed to save space). Ctrl Z restores audio.");
};
$("removeAudio").onclick = async () => {
  const entry = audio.selected, button = $("removeAudio");
  if (!entry) return;
  if (button.dataset.armed !== "1") {
    button.dataset.armed = "1";
    if ($("removeAudioLabel")) $("removeAudioLabel").textContent = "Confirm";
    else button.textContent = "Press again to remove";
    return;
  }
  disarmRemove();
  if (entry.added) {
    await addedStore.remove(entry.added.id).catch((e) => status(e.message, true));
    status(`${entry.added.name} removed from this note.`);
    return;
  }
  const assetId = entry.asset?.id || entry.recording?.asset_id;
  if (!assetId) return;
  await action("deleteAudio", { assetId });
  status("Removed from this note. Ctrl Z restores it.");
};
window.addEventListener("beforeunload", (e) => { if (addedStore.recording) { e.preventDefault(); e.returnValue = ""; } });
let notePath = "", noteEntryKey = "";

const queueView = queueWindow({ queue: () => downloadQueue, $ });
let downloadsBusy = false;
const downloadQueue = createDownloadQueue({
  library,
  onItemDone: (item) => {
    drive?.onQueueItemDone?.(item);
    dropbox?.onQueueItemDone?.(item);
    archive?.onQueueItemDone?.(item);
    moodle?.onQueueItemDone?.(item);
    if (item?.source === "moodle" && home?.visible) void home.renderRecent();
  },
  onUpdate: (stats) => {
    queueView.update(stats);
    moodle?.onQueueUpdate?.(stats);
    const running = !!stats.activeItem || (stats.pending > 0 && !stats.isPaused);
    if (running !== downloadsBusy) {
      downloadsBusy = running;
      window.notecompleteTabs?.busy?.(downloadsBusy)?.catch?.(() => {});
    }
  },
});

const drive = driveBrowser({
  library,
  queue: downloadQueue,
  exportRequest,
  onCards: () => home?.applyFilters(),
  open: async (file, driveFile) => {
    const opened = await openChosen(file);
    exportRequested(`drive:${driveFile.id}`, opened).catch((error) => status(error.message, true));
    if (opened) {
      const cKey = library.coverKey(driveFile);
      activeCoverKeyOverride = cKey;
      home.rememberFacts(cKey, file);
      notePath = await library.pathOf(await library.entry(driveFile)).catch(() => "");
      sendInbox?.publish();
      noteEntryKey = library.key(driveFile);
      rememberDocument(noteEntryKey);
      setDocMember({ key: noteEntryKey, name: driveFile.name, source: "drive" });
      void Promise.resolve(home.rememberCover(cKey, file)).then(() => ensureDocumentCover({ skipExisting: true }));
    }
    return opened;
  },
});
const dropbox = dropboxBrowser({
  library,
  queue: downloadQueue,
  exportRequest,
  onCards: () => home?.applyFilters(),
  open: async (file, dropboxFile) => {
    const opened = await openChosen(file);
    exportRequested(`dropbox:${dropboxFile.id}`, opened).catch((error) => status(error.message, true));
    if (opened) {
      const cKey = library.coverKey(dropboxFile);
      activeCoverKeyOverride = cKey;
      home.rememberFacts(cKey, file);
      notePath = await library.pathOf(await library.entry(dropboxFile)).catch(() => "");
      noteEntryKey = library.key(dropboxFile);
      rememberDocument(noteEntryKey);
      setDocMember({ key: noteEntryKey, name: dropboxFile.name, source: "dropbox" });
      void Promise.resolve(home.rememberCover(cKey, file)).then(() => ensureDocumentCover({ skipExisting: true }));
    }
    return opened;
  },
});
library.md5 = (bytes) => call("md5", { bytes: bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer });
function activeCoverKey() {
  return activeCoverKeyOverride || noteEntryKey || "";
}
async function coverImageDimensions(url) {
  if (!url || typeof Image !== "function") return null;
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    return null;
  }
  return { width: img.naturalWidth || 0, height: img.naturalHeight || 0 };
}
function blankCanvas(canvas) {
  try {
    const { width, height } = canvas, data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
    const at = (x, y) => (Math.floor(y) * width + Math.floor(x)) * 4;
    const first = at(width / 2, height / 2);
    for (let y = 0; y < height; y += Math.max(1, height / 64))
      for (let x = 0; x < width; x += Math.max(1, width / 48)) {
        const i = at(x, y);
        if (Math.abs(data[i] - data[first]) + Math.abs(data[i + 1] - data[first + 1]) + Math.abs(data[i + 2] - data[first + 2]) > 24) return false;
      }
    return true;
  } catch {
    return false;
  }
}
async function ensureDocumentCover({ skipExisting = true } = {}) {
  try {
    if (!doc || !panels.length) return;
    if (shouldSkipCoverFile({ name: activeFileName || docMember?.name || "", kind: activeDocKind })) return;
    const key = activeCoverKey();
    if (!key) return;
    const token = epoch;
    let keepIfBlank = false;
    if (skipExisting) {
      const existing = await library.cover(key).catch(() => null);
      if (token !== epoch || !doc) return;
      keepIfBlank = isNotebookCover(existing);
      if (existing && !isNotebookCover(existing) && !(activeDocKind === "notebook" && existing.startsWith("data:image/svg+xml"))) {
        if (existing.startsWith("data:image/svg+xml")) return;
        const dims = await coverImageDimensions(existing);
        if (token !== epoch || !doc) return;
        if (dims && !isTinyCoverSize(dims.width, dims.height)) return;
      }
    }
    const rendered = await pageCanvas(0, 320);
    if (token !== epoch || !doc || !rendered?.canvas) return;
    if (keepIfBlank && blankCanvas(rendered.canvas)) return;
    const dataUrl = rendered.canvas.toDataURL("image/jpeg", 0.82);
    rendered.canvas.width = rendered.canvas.height = 0;
    if (!dataUrl) return;
    await library.saveCover(key, dataUrl);
    if (home?.visible) home.renderRecent?.();
  } catch {   }
}
window.notecompleteSession = async () => {
  if (!doc && !sideView()) return null;
  const state = { entryKey: noteEntryKey || "", page: doc ? page : 0, title: $("title").textContent || "" };
  if (doc && ((dirty && changed) || !noteEntryKey)) {
    const slot = await autosave.now({ force: true, always: true }).catch(() => null);
    if (slot?.id) state.slot = slot.id;
  }
  return state;
};
async function restoreAfterUpdate() {
  if (window.notecompletePrefabs) await import("./prefab-modules-ui.js").then((m) => m.loadFolderModules()).catch((e) => console.warn(e));
  const state = await (window.notecompleteRestore?.take?.() ?? window.notecompleteTabs?.takeReloadState?.())?.catch(() => null);
  if (!state) return false;
  try {
    const entry = state.entryKey ? await library.store.get("entries", state.entryKey).catch(() => null) : null;
    if (entry?.source === "web") await openWeb(webMember(entry.url, entry.name));
    else if (entry) {
      const file = await library.open(entry);
      if (file) await openFromLibrary(file, entry);
    }
    if (state.slot && !(await autosave.restore(state.slot)) && !doc) throw Error(`The unsaved changes of “${state.title || "a note"}” were not kept.`);
    if (doc && state.page > 0) jump(Math.min(state.page, (doc.pages || 1) - 1));
    if (doc || sideView()) {
      if (state.manual) status(state.slot ? "Restored your last session, with its unsaved changes." : "Restored your last session.");
      else status(state.slot ? "Updated. Your note is open again, with its unsaved changes." : "Updated. Your note is open again.");
    }
    else status(`${state.title || "The note"} could not be opened again; it is in Recent.`, true);
  } catch (e) {
    status(e.message, true);
  }
  return true;
}
let posSaveTimer = 0;
function currentPositionKey(entry = null) {
  return entry?.key || noteEntryKey || notePath || docMember?.key || find.fingerprint || sideFp || "";
}
function saveReadingPosition() {
  clearTimeout(posSaveTimer);
  posSaveTimer = 0;
  const key = currentPositionKey();
  if (!key) return;
  if (doc) {
    const viewport = $("viewport"), rect = panels[page]?.el.getBoundingClientRect();
    if (!rect?.height || !viewport.clientHeight) return;
    const pageOffset = (viewport.getBoundingClientRect().top - rect.top) / rect.height;
    savePosition(key, { page, scrollTop: viewport.scrollTop, pageOffset });
    navigationTools?.recordReadingAnchor({
      page,
      zoom,
      scrollTop: viewport.scrollTop,
      scrollLeft: viewport.scrollLeft,
      pageOffset,
      viewportWidth: viewport.clientWidth,
      viewportHeight: viewport.clientHeight,
    });
  } else if (textView?.hasDocument) {
    const pane = $("textBody")?.parentElement;
    if (pane) savePosition(key, { textScroll: pane.scrollTop || 0 });
  }
}
function scheduleSavePosition() {
  clearTimeout(posSaveTimer);
  posSaveTimer = setTimeout(saveReadingPosition, 400);
}
$("textBody")?.parentElement?.addEventListener("scroll", scheduleSavePosition, { passive: true });
window.addEventListener("pagehide", saveReadingPosition);
function restoreTextPosition(entry) {
  if (!textView?.hasDocument) return;
  const pos = readPosition(currentPositionKey(entry));
  if (pos?.textScroll > 0) {
    requestAnimationFrame(() => {
      const pane = $("textBody")?.parentElement;
      if (pane) pane.scrollTop = pos.textScroll;
    });
  }
}
async function openFromLibrary(file, entry) {
  if (await openArchiveFile(file, { key: entry?.key || "", entry })) return false;
  saveReadingPosition();
  const opened = await openChosen(file, entry);
  if (opened) {
    notePath = await library.pathOf(entry).catch(() => ""); noteEntryKey = entry?.key || ""; rememberDocument(noteEntryKey);
    if (entry && find.fingerprint) rememberFingerprint(library, entry, find.fingerprint);
    activeCoverKeyOverride = entry?.source === "drive"
      ? library.coverKey({ id: entry.driveId, modifiedTime: entry.modifiedTime })
      : entry?.source === "dropbox"
        ? library.coverKey(entry)
        : (entry?.key || "");
    setDocMember(entry?.source === "local" ? localMember(entry.path, entry.name) : entry?.key ? { key: entry.key, name: entry.name, source: entry.source || "drive" } : null);
    restoreTextPosition(entry);
    void ensureDocumentCover({ skipExisting: true });
  }
  return opened;
}
async function rememberDocument(entryKey = "") {
  if (collab?.role === "tablet") return;
  const fp = (doc && find.fingerprint) || (sideView() && sideFp);
  if (!fp) return;
  const before = await library.store.get("settings", `doc:${fp}`).catch(() => null);
  await library.store.set("settings", `doc:${fp}`, { title: doc?.title || sideView()?.name || $("title").textContent, entryKey: entryKey || before?.entryKey || "", at: Date.now() }).catch(() => {   });
}
async function cutHistoryOf(entry) {
  const file = await library.open(entry);
  if (!file) throw Error(`${entry.name} is no longer kept on this device.`);
  await library.touch(entry.key);
  if (!(await openFromLibrary(file, entry))) return;
  if (!doc) return;
  if (!(doc.edit_count > (doc.history_floor || 0) || doc.can_redo)) return status("This note has no edit history to delete.");
  await autosave.compact(doc.edit_count || 0, "up to now");
}
async function exportNoteOf(entry, kind) {
  const file = await library.open(entry);
  if (!file) throw Error(`${entry.name} is no longer kept on this device.`);
  await library.touch(entry.key);
  if (!(await openFromLibrary(file, entry))) return;
  if (kind === "pdf") {
    if (doc) return exportPagesPdf();
    if (textView.hasDocument && textView.typst) return textView.exportTypstPdf();
    if (textView.hasDocument || htmlView?.hasDocument) return exportTextPdf({ keepSource: $("keepMarkdownSource")?.checked !== false });
    return status("This file has no PDF export.", true);
  }
  if (!doc) return;
  await save(true, kind);
}
async function exportStudyOf(entry) {
  const file = await library.open(entry);
  if (!file) throw Error(`${entry.name} is no longer kept on this device.`);
  const fp = await noteFingerprint(file), title = entry.name.replace(/\.[^.]+$/, "");
  const [decks, quizList] = await Promise.all(["decks", "quizzes"].map((kind) => library.store.get("settings", `${kind}:${fp}`).catch(() => null)));
  const groups = studyGroups(title, decks || [], quizList || []);
  if (!groups.length) return status(`${title} has no flashcards or quizzes yet.`, true);
  await download(ankiDecks(groups), `${title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")} · study.txt`, "text/plain");
  status(`Exported ${groups.length} deck${groups.length === 1 ? "" : "s"} to Anki. In Anki: File → Import.`);
}
const versions = versionChooser({ library, drive, dropbox, open: openFromLibrary, status, fingerprint: (file) => noteFingerprint(file).catch(() => "") });
let darkReader = null;
const loadDarkReader = () => (darkReader ||= fetch("vendor/darkreader/darkreader.js").then((r) => {
  if (!r.ok) throw Error("Dark Reader is missing from this build.");
  return r.text();
}).catch((error) => { darkReader = null; status(error.message, true); throw error; }));
let tailwindScript = null;
const loadTailwind = () => (tailwindScript ||= fetch("vendor/tailwind/tailwind.js").then((r) => {
  if (!r.ok) throw Error("Tailwind is missing from this build.");
  return r.text();
}).catch((error) => { tailwindScript = null; status(error.message, true); throw error; }));
let embeddedExam = null;
let embeddedTypst = null;
let typstCoverTimer = null;
let typstCoverLastKey = "";
let typstCoverLastSvg = "";
function resolveRelativeLocalPath(baseFilePath, rawHref) {
  const hashIdx = rawHref.indexOf("#");
  const rawPath = hashIdx >= 0 ? rawHref.slice(0, hashIdx) : rawHref;
  const fragment = hashIdx >= 0 ? rawHref.slice(hashIdx + 1) : "";
  const pageMatch = /(?:^|&)page=(\d+)(?:&|$)/i.exec(fragment);
  const pageNum = pageMatch ? Math.max(1, parseInt(pageMatch[1], 10)) : null;
  let decodedPath = rawPath;
  try { decodedPath = decodeURIComponent(rawPath); } catch {}
  if (!decodedPath) return { path: "", pageNum, fragment };
  const sep = baseFilePath.includes("\\") && !baseFilePath.includes("/") ? "\\" : "/";
  const parts = baseFilePath.replace(/\\/g, "/").split("/");
  parts.pop(); // drop current filename
  for (const seg of decodedPath.replace(/\\/g, "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (parts.length > 1) parts.pop();
    } else {
      parts.push(seg);
    }
  }
  const joined = parts.join("/");
  return { path: sep === "\\" ? joined.replace(/\//g, "\\") : joined, pageNum, fragment };
}
async function openHtmlRelativeLink(rawHref) {
  const href = String(rawHref || "").trim();
  if (!href) return;
  if (/^(https?:|mailto:)/i.test(href)) {
    window.open(href, "_blank", "noopener");
    return;
  }
  const basePath = notePath || (docMember?.source === "local" ? docMember.path : "");
  if (!basePath || !window.notecompleteFiles?.readLocalNote) {
    status("Open this HTML file from disk in NoteComplete Desktop to follow local file links.", true);
    return;
  }
  const { path: targetPath, pageNum } = resolveRelativeLocalPath(basePath, href);
  if (!targetPath) return;
  try {
    const res = await window.notecompleteFiles.readLocalNote(targetPath);
    if (!res) {
      status(`Linked file not found: ${targetPath}`, true);
      return;
    }
    const targetMember = localMember(res.path, res.name);
    const targetPage = pageNum ? pageNum - 1 : 0;
    navHistory.record(currentStop(), { view: "doc", key: targetMember.key, member: targetMember, page: targetPage });
    const file = desktopFile(res.bytes, res.name);
    if (await openMediaFile(file, { path: res.path })) { syncHistoryNavButtons(); return; }
    if (busy()) return;
    if (await openArchiveFile(file, { path: res.path })) { syncHistoryNavButtons(); return; }
    if (!canReplace()) return;
    await load(file);
    await openedLocal(res.path, res.name, file);
    if (doc && pageNum && targetPage >= 0 && targetPage < doc.pages) {
      navHistory.navigating = true;
      try { jump(targetPage); } finally { navHistory.navigating = false; }
    }
    syncHistoryNavButtons();
  } catch (error) {
    status(error.message || "Could not open linked file.", true);
  }
}
const htmlView = htmlViewer({
  root: $("htmlView"),
  frame: $("htmlFrame"),
  title: $("htmlTitle"),
  reload: $("htmlReload"),
  clear: $("htmlClear"),
  status,
  editorHost: $("htmlEditor"), edit: $("htmlEdit"),
  onLink: openHtmlRelativeLink,
  onWheelZoom: (deltaY) => {
    const btn = deltaY < 0 ? $("htmlZoomIn") : $("htmlZoomOut");
    btn?.click();
  },
  onNavButton: (dir) => {
    navigateHistory(dir === "back" ? -1 : 1, $("htmlView"));
    syncHistoryNavButtons();
  },
  onChange: () => {
    dirty = changed = true;
    $("htmlSave").hidden = false;
    if (embeddedExam?.active && doc) {
      embeddedExam.data = { ...(embeddedExam.data || {}), html: htmlView.text };
      call("setExam", { exam: embeddedExam.data }).catch(() => {});
      savedState();
      tabBar.update({ title: doc?.title || htmlView.name, dirty: true }); sendInbox?.publish();
      return;
    }
    tabBar.update({ title: htmlView.name, dirty: true }); sendInbox?.publish();
  },
  darkScript: loadDarkReader,
  tailwindScript: loadTailwind,
  darkColors: () => ({ mode: 1, brightness: 100, contrast: 100, sepia: 0, darkSchemeBackgroundColor: "#15171b", darkSchemeTextColor: "#e5e8ed" }),
  onOwnDark: (own) => {
    $("htmlDark").title = own ? "Dark pages (D): this page already has a dark design, so it is left as it is" : "Dark pages: darken this page (D)";
  },
});
const webView = webViewer({
  root: $("webView"), host: $("webHost"), title: $("webTitle"), address: $("webAddress"), back: $("webBack"), forward: $("webForward"), reload: $("webReload"), clearCache: $("webClearCache"),
  external: $("webExternal"), fallback: $("webFallback"), status,
  onTitle: (name, url) => {
    $("title").textContent = name;
    document.title = `${name} — NoteComplete`;
    tabBar.update({ title: name, dirty: false }); sendInbox?.publish();
    if (url === docMember?.url) library.rememberWeb(docMember.url, name).catch((e) => console.warn("Remember web:", e));
  },
});
$("webFallbackOpen").onclick = () => $("webExternal").click();
function htmlDarkApply() {
  const on = document.body.classList.contains("pages-dark");
  for (const id of ["htmlDark", "textDark", "webDark"]) $(id).setAttribute("aria-pressed", String(on));
  htmlView.setDark(on);
  webView.setDark(on);
}
$("htmlDark").onclick = $("textDark").onclick = $("webDark").onclick = () => setDarkPages(!document.body.classList.contains("pages-dark"));
var htmlViewReady = true;
function drawPlantuml(text) {
  return window.notecompleteDiagrams?.plantuml
    ? window.notecompleteDiagrams.plantuml(text, !converted && docMember?.source === "local" ? docMember.path : "")
    : Promise.resolve({ unavailable: true });
}
const textView = textViewer({
  root: $("textView"), body: $("textBody"), editorHost: $("textEditor"), title: $("textTitle"), format: $("textMarkdown"), edit: $("textEdit"),
  zoom: { out: $("textZoomOut"), into: $("textZoomIn"), value: $("textZoomValue") },
  editorZoom: { out: $("textEditorZoomOut"), into: $("textEditorZoomIn"), value: $("textEditorZoomValue") },
  toHtml: (value) => call("markdownHtml", { text: value }),
  imageUrl: textImageUrl,
  diagram: {
    is: isDiagramName,
    draw: drawPlantuml,
    mount: (host, text, { onText }) => import("./diagram-doc.js").then(({ mountDiagramDoc }) => mountDiagramDoc(host, {
      text, onText, draw: drawPlantuml,
      ignoreKey: (ev) => !ev.ctrlKey && !ev.metaKey && !ev.altKey && ["n", "N", "?"].includes(ev.key),
      markdown: (value) => call("markdownHtml", { text: value }),
      onError: (message) => status(message, true),
    })),
  },
  typst: {
    is: isTypstName,
    status: () => window.notecompleteTypst?.status
      ? window.notecompleteTypst.status()
      : Promise.resolve({ installed: false, unavailable: true }),
    compileSvg: (opts) => window.notecompleteTypst?.compileSvg
      ? window.notecompleteTypst.compileSvg(opts)
      : Promise.resolve({ ok: false, unavailable: true, pages: [], warnings: [], errors: [] }),
    compilePdf: (opts) => window.notecompleteTypst?.compilePdf
      ? window.notecompleteTypst.compilePdf(opts)
      : Promise.resolve({ ok: false, unavailable: true, warnings: [], errors: [] }),
    getFilePath: () => (embeddedTypst?.active ? (embeddedTypst.filePath || "") : (!converted && docMember?.source === "local" ? docMember.path : "")),
    exportPdf: async ({ bytes, name }) => {
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      await download(data, name, "application/pdf");
    },
    onPreview: (svgText) => {
      if (!svgText || !docMember?.key || embeddedTypst?.active) return;
      const targetKey = coverKey(docMember);
      if (targetKey === typstCoverLastKey && svgText === typstCoverLastSvg) return;
      clearTimeout(typstCoverTimer);
      const delay = targetKey === typstCoverLastKey ? 1500 : 250;
      typstCoverTimer = setTimeout(() => {
        typstCoverTimer = null;
        if (targetKey === typstCoverLastKey && svgText === typstCoverLastSvg) return;
        typstCoverLastKey = targetKey;
        typstCoverLastSvg = svgText;
        const url = typstCoverDataUrl(svgText);
        if (url) void library.saveCover(targetKey, url).catch(() => {});
      }, delay);
    },
    onDrawOver: (info) => drawOverTypst(info),
    onBackToNote: (info) => closeEmbeddedTypst(info),
  },
  loadEditor: () => import("./notes.js").then((m) => m.loadEditor()),
  editPrefab: (spec) => figureEditor(spec, { editing: true }),
  choosePrefab: () => chooseFigureSpec(),
  openInOffice: () => openTextInOffice(),
  tablePage: (info) => tablePageMenu(info),
  tableNotify: (message, error = false) => status(message, error),
  onRendered: (body) => {
    markdownAudio.render(body);
    updateMarkdownAudio();
  },
  openFragment: (href) => {
    const marker = parseAudioTimestamp(href);
    if (!marker) return false;
    if (markdownAudioKey) {
      toggleAudio(true);
      void audio.seekAdded(marker.id, marker.time).then((found) => {
        if (!found) status("This recording is unavailable on this device or is still being recorded.", true);
      });
    } else status("This recording is unavailable on this device.", true);
    return true;
  },
  openLink: (href) => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return status(`NoteComplete cannot open ${href.split(":")[0]}: links.`, true);
    if (docMember?.source !== "local") return status("Links to other files work in documents opened from this computer.", true);
    const target = decodeURIComponent(new URL(href, `file://${encodeURI(docMember.path)}`).pathname);
    const name = target.split("/").pop();
    openMember(localMember(target, name)).catch(() => status(`Could not open ${name}. To follow links between files, open their folder (Home → Folder).`, true));
  },
  onChange: () => {
    textFinder.refresh();
    collab?.textChanged?.();
    const newlyDirty = !dirty || !changed;
    dirty = changed = true;
    $("textSave").hidden = false;
    const tabTitle = embeddedTypst?.active ? (doc?.title || $("title").textContent) : textView.name;
    if (newlyDirty) { tabBar.update({ title: tabTitle, dirty: true }); sendInbox?.publish(); }
  },
});
const markdownAudioAlias = (identity) => `markdown-audio:${identity}`;
$("viewMarkdownRate").onclick = () => {
  const rect = $("viewMarkdownRate").getBoundingClientRect();
  closeMenus();
  openContextMenu(rect.left, rect.bottom, MARKDOWN_PREVIEW_RATES.map(rate => ({
    label: rate.title, checked: textView.previewRate === rate.value,
    run: () => { textView.setPreviewRate(rate.value); status(`Markdown preview: ${rate.title}.`); },
  })), { title: "Markdown preview rate" });
};
async function openMarkdownAudio(draft = "") {
  if (collab?.role === "guest") return;
  const opened = ++markdownAudioOpen;
  const content = `content:${sideFp || draft}`;
  const identity = docMember?.source === "local" ? `file:${docMember.path}` : content;
  const readAlias = (value) => library.store.get("settings", markdownAudioAlias(value)).catch(() => null);
  const alias = !draft && (await readAlias(identity) || (identity !== content && await readAlias(content)));
  if (opened !== markdownAudioOpen) return;
  const key = alias || `markdown:${draft || identity}`;
  const recordings = await addedStore.load(key);
  if (opened !== markdownAudioOpen) return;
  markdownAudioKey = key;
  $("audioBar").classList.add("markdown-audio");
  $("markdownAudioFollow").hidden = false;
  addedList = recordings;
  audio.open([], [], recordings);
  $("audioToggle").hidden = true;
  $("textAudioToggle").hidden = false;
  recordingState();
}
async function linkMarkdownAudio(name, text, filePath = "") {
  const key = markdownAudioKey;
  if (!key || !(addedStore.list.length || addedStore.recording?.here || startingRecording || text.includes("#notecomplete-audio-"))) return;
  const identity = filePath ? `file:${filePath}` : `content:${await noteFingerprint(new File([text], name))}`;
  await library.store.set("settings", markdownAudioAlias(identity), key);
}
function updateMarkdownAudio(playback = false) {
  const enabled = markdownAudioKey && $("markdownAudioSync").checked;
  markdownAudio.update(enabled ? audio.selected?.added?.id : null, audio.time,
    enabled && playback && !audio.paused && !$("textView").hidden && !$("textBody").hidden, audio.duration);
}
$("markdownAudioSync").onchange = () => updateMarkdownAudio(true);
$("textAudioMark").onmousedown = (event) => event.preventDefault();
$("textAudioMark").onclick = async () => {
  const take = addedStore.recording;
  const recording = take?.here && take.mode === "audio" ? take : null;
  const id = recording?.id || audio.selected?.added?.id;
  if (!id) return;
  if (await textView.insertMarkdown(audioTimestamp(id, recording?.seconds ?? audio.time))) {
    status("Timestamp inserted. Click it in the formatted Markdown to seek.");
  } else status("Turn on MD to insert an audio timestamp.");
};
bindFuzzySearch(document);
const textFinder = textFind({
  bar: $("textFindBar"), input: $("textFindInput"), count: $("textFindCount"), prev: $("textFindPrev"), next: $("textFindNext"), close: $("textFindClose"),
  root: () => (textView.editing ? $("textEditor") : $("textBody")),
  plainEditor: () => (textView.editing ? $("textEditor").querySelector("textarea.doc-editor-plain") : null),
});
for (const id of ["textEdit", "textMarkdown"]) $(id).addEventListener("click", () => textFinder.refresh());
const htmlZoom = zoomControl({ key: "notecomplete-html-zoom", out: $("htmlZoomOut"), into: $("htmlZoomIn"), value: $("htmlZoomValue"), apply: (z) => htmlView.setZoom(z) });
async function saveConvertedCopy() {
  const name = `${textView.name}.md`, text = textView.text;
  try {
    const { linkPath } = await import("./office.js");
    const used = convertedImages.filter((image) => text.includes(linkPath(image.path)));
    const bridge = window.notecompleteFiles;
    let message;
    if (bridge?.saveCopy) {
      const original = docMember?.source === "local" ? docMember.path : null;
      const saved = await bridge.saveCopy(original, { name, text, images: used.map(({ name: file, bytes }) => ({ name: file, bytes })), folder: convertedFolder, replace: copyTarget });
      await linkMarkdownAudio(saved.name, text, saved.path);
      copyTarget = saved;
      await library.rememberLocal(saved.path, saved.name, saved.size).catch((e) => console.warn("Remember local:", e));
      message = `Saved a copy as ${saved.name}${original ? "" : " in your downloads folder"}${saved.folder ? `, with its pictures in ${saved.folder}` : ""}. The original is untouched.`;
    } else if (used.length) {
      const zipName = `${textView.name}.zip`;
      await linkMarkdownAudio(name, text);
      await download(zipFiles([{ name, bytes: new TextEncoder().encode(text) }, ...used.map((image) => ({ name: image.path, bytes: image.bytes }))]), zipName, "application/zip");
      message = `${zipName} downloaded: the .md and its ${convertedFolder} folder of pictures. Unzip it together to keep the links working.`;
    } else {
      await linkMarkdownAudio(name, text);
      await download(text, name, "text/markdown");
      message = `${name} saved. The original is untouched.`;
    }
    dirty = changed = false;
    tabBar.update({ title: textView.name, dirty: false }); sendInbox?.publish();
    status(message);
  } catch (error) { status(error.message, true); }
}
function bindSavedIdentity(savedName, { view = null, key = null } = {}) {
  const cleanName = String(savedName || "").trim();
  if (!cleanName) return "";
  const title = cleanName.replace(/\.[^.]+$/, "") || cleanName;
  activeFileName = cleanName;
  if (view) {
    view.setName?.(title, key || cleanName);
  } else if (doc) {
    doc.title = title;
  }
  $("title").textContent = title;
  document.title = `${title} — NoteComplete`;
  tabBar.update({ title, dirty: false });
  sendInbox?.publish();
  return title;
}
async function saveText() {
  if (embeddedTypst?.active && doc) {
    await closeEmbeddedTypst({ source: textView.text });
    return;
  }
  const view = textView.hasDocument ? textView : htmlView.hasDocument ? htmlView : null;
  if (view === textView && converted) return saveConvertedCopy();
  if (!view || (!changed && (docMember || saveFileHandle))) return;
  const html = view === htmlView;
  const priorEpoch = epoch;
  const priorScope = !html && !noteEntryKey && !instructionArchive ? documentScope(instructionResource()) : "";
  const existingName = docMember?.name || activeFileName || view.name || "";
  const existingExt = existingName.match(/(\.[a-z0-9]{1,8})$/i)?.[1]?.toLowerCase() || "";
  const ext = html ? ".html" : existingExt || (view.markdown ? ".md" : ".txt");
  const name = docMember?.name || (existingExt ? existingName : `${view.name || "Untitled"}${ext}`);
  const mime = html ? "text/html" : view.markdown || ext === ".md" || ext === ".markdown" ? "text/markdown" : "text/plain";
  const content = view.text;
  try {
    const delivery = await saveDocumentInPlace({
      bytes: new TextEncoder().encode(content),
      suggestedName: name,
      targetExt: ext,
      mime,
      docMember,
      noteEntryKey,
      saveFileHandle,
      bridge: window.notecompleteFiles,
      library,
      showSaveFilePicker: window.showSaveFilePicker?.bind(window),
      download,
    });
    if (delivery.cancelled) {
      status("Save cancelled.");
      return;
    }
    const savedName = delivery.name || name;
    if (delivery.kind === "handle" && delivery.handle) {
      saveFileHandle = delivery.handle;
      bindSavedIdentity(savedName, { view });
      if (!html) await linkMarkdownAudio(savedName, content);
      status(`Saved ${savedName}.`);
    } else if (delivery.kind === "local" && delivery.path) {
      const boundChanged = !delivery.overwritten || notePath !== delivery.path || docMember?.path !== delivery.path;
      notePath = delivery.path;
      const savedEntry = await library.rememberLocal(delivery.path, savedName, delivery.size).catch(() => null);
      if (boundChanged && savedEntry) {
        noteEntryKey = savedEntry.key;
        rememberDocument(savedEntry.key);
        await setDocMember(localMember(delivery.path, savedName));
      } else if (!docMember) {
        await setDocMember(localMember(delivery.path, savedName));
      }
      bindSavedIdentity(savedName, { view, key: delivery.path });
      if (!html) await linkMarkdownAudio(savedName, content, delivery.path);
      if (home?.visible) home.renderRecent?.();
      status(`Saved ${savedName}.`);
    } else if (delivery.kind === "imported" && delivery.entry) {
      const entry = delivery.entry;
      const boundChanged = noteEntryKey !== entry.key || docMember?.name !== entry.name;
      notePath = await library.pathOf(entry).catch(() => "");
      if (boundChanged) {
        noteEntryKey = entry.key;
        rememberDocument(entry.key);
        await setDocMember({ key: entry.key, name: entry.name, source: "imported" });
      }
      bindSavedIdentity(entry.name, { view, key: entry.key });
      if (!html) await linkMarkdownAudio(entry.name, content);
      if (home?.visible) home.renderRecent?.();
      status(delivery.created
        ? `Saved ${entry.name} in NoteComplete: it is in Recent.`
        : `Saved ${entry.name}.`);
    } else {
      if (!html) await linkMarkdownAudio(savedName, content);
      status(`This file isn't on this device, so ${savedName} was downloaded with the changes.`);
    }
    dirty = changed = false;
    $(html ? "htmlSave" : "textSave").hidden = true;
    tabBar.update({ title: view.name, dirty: false }); sendInbox?.publish();
    const before = sideFp, after = await noteFingerprint(new File([content], savedName)).catch(() => "");
    if (before && after && after !== before) {
      await notes?.flush();
      await carryStudy(library.store, before, after, ["decks", "quizzes", "notes", "recordings", "scratch"]);
      sideFp = after;
      rememberDocument();
      await notes?.load(sideFp, { core: false });
    }
    if (priorScope && epoch === priorEpoch) carryInstructions(priorScope, documentScope(instructionResource()));
  } catch (error) { status(error.message, true); }
}
$("textSave").onclick = () => saveText();
async function insertOpenDiagramIntoNote(openTargetNote) {
  if (!textView.hasDocument || !textView.diagram) return;
  const name = textView.name || "Diagram";
  let payload = null;
  const model = textView.diagramModel?.();
  if (model && model.elements?.length) payload = { kind: "uml", spec: model };
  else {
    let svg = textView.diagramSvg?.();
    if (!svg && textView.text) {
      const res = await drawPlantuml(textView.text);
      if (res?.svg) svg = res.svg;
    }
    if (svg) payload = { kind: "image", file: await svgToPngFile(svg, name) };
    else {
      try { payload = { kind: "uml", spec: await importDiagramSpec(textView.text, name) }; }
      catch (e) { status(e.message, true); return; }
    }
  }
  await openTargetNote();
  if (!doc || !panels[page] || !ensureEditableLayer()) return;
  if (payload.kind === "uml") {
    const done = await placePrefab(panels[page], payload.spec);
    if (done) status(`${prefabName(payload.spec)} inserted into note. Right-click it, hold it, or tap its ⋯ to edit it; one undo removes it.`);
  } else {
    await importImages([payload.file]);
  }
}
async function noteTargetEntries(insert, blankTitle) {
  const recent = (await library.recent(12).catch(() => [])).filter((e) => e && e.source !== "web" && /\.(noteful|nfedit|notecomp(lete)?|notepart)$/i.test(e.name || ""));
  const entries = [];
  if (lastNoteMember) {
    entries.push({ label: `Insert into ${lastNoteMember.name}`, icon: "note", run: () => insert(() => openMember(lastNoteMember)) });
    entries.push("-");
  }
  for (const e of recent) {
    if (lastNoteMember && (e.key === lastNoteMember.key || (e.path && e.path === lastNoteMember.path))) continue;
    entries.push({ label: entryTitle(e), icon: "note", run: () => insert(async () => { const f = await library.open(e); if (f) await openFromLibrary(f, e); }) });
  }
  if (entries.length) entries.push("-");
  entries.push({
    label: "New blank note",
    icon: "plus",
    run: () => insert(async () => {
      if (!canReplace()) return;
      let format = "project";
      try { format = newFormat(localStorage.getItem("notecomplete-new-format")); } catch {   }
      const title = (textView.name || blankTitle).replace(/\.[^.]+$/, "");
      const seed = crypto.getRandomValues(new Uint8Array(16));
      notePath = noteEntryKey = ""; setDocMember(null);
      await load(new File([seed], `${title}${SAVE_EXT[format]}`), { kind: "blank", title, sizes: [PRESETS.a4.mm.map(mmToUnits)], bytes: new ArrayBuffer(0), saveAs: format, canvas: false });
    }),
  });
  entries.push({
    label: "Choose a note file…",
    icon: "open",
    run: () => insert(() => openLocal()),
  });
  return entries;
}
$("textIntoNote").onclick = async () => {
  if (!textView.hasDocument || !textView.diagram) return;
  const rect = $("textIntoNote").getBoundingClientRect();
  openContextMenu(rect.left, rect.bottom + 4, await noteTargetEntries(insertOpenDiagramIntoNote, "Diagram"), { title: "Insert diagram into note" });
};
async function tablePageMenu({ value, total, kept, head = 1, filtered, filter }) {
  const cut = kept.rows < total.rows || kept.columns < total.columns;
  const rows = (n) => `${n} ${filtered ? "rows shown" : "rows"}`;
  const title = cut
    ? `A page table holds up to ${TABLE_MAX_ROWS} rows and ${TABLE_MAX_COLUMNS} columns. Put the header and the first ${rows(kept.rows - head)} of ${total.rows - head}${kept.columns < total.columns ? `, the first ${kept.columns} of ${total.columns} columns,` : ""} on a page of:`
    : `Put this table (${rows(total.rows - head)}) on a page of:`;
  const insert = async (openTargetNote) => {
    await openTargetNote();
    if (!doc || !panels[page] || !ensureEditableLayer()) return;
    await insertCompound(panels[page], "table", null, value);
  };
  const entries = await noteTargetEntries(insert, "Table");
  if (cut && filter) entries.unshift({ label: "Choose the rows with the filter first", icon: "search", run: filter }, "-");
  return { title, entries };
}
$("htmlSave").onclick = async () => {
  if (embeddedExam?.active && doc) {
    await save(false, saveAs === "noteful" ? "noteful" : "project", null, { inPlace: true });
    $("htmlSave").hidden = true;
    return;
  }
  await saveText();
};
async function openEmbeddedExamHtml() {
  if (!doc) return;
  const data = await call("getExam").catch(() => null);
  if (!data?.html) { status("No embedded interactive HTML is saved inside this note.", true); return; }
  embeddedExam = { active: true, data };
  const name = doc.title || $("title").textContent || "Exam";
  htmlView.open({ text: data.html, fingerprint: find.fingerprint || docMember?.name || name, name });
  $("htmlBackToNote").hidden = false;
  $("htmlExportCopy").hidden = false;
  $("htmlSave").hidden = !(dirty && changed);
  $("htmlNotes").hidden = true;
  if (docMember) groupList.mount($("htmlGroupSlot"));
  showDocument();
  documentControls();
}
function closeEmbeddedExamHtml() {
  if (!embeddedExam?.active) return;
  embeddedExam = null;
  htmlView.close();
  $("htmlBackToNote").hidden = true;
  $("htmlExportCopy").hidden = true;
  $("htmlNotes").hidden = false;
  if (doc) groupList.mount($("pagesGroupSlot"));
  showDocument();
  documentControls();
}
$("htmlBackToNote").onclick = () => closeEmbeddedExamHtml();
function uint8ToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const chunk = 0x8000;
  let bin = "";
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(bin);
}
async function measurePdfSizes(bytes) {
  const pdf = await openPdf(bytes.slice());
  try {
    const sizes = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i);
      const vp = p.getViewport({ scale: 1 });
      sizes.push([vp.width * UNITS_PER_POINT, vp.height * UNITS_PER_POINT]);
    }
    return sizes;
  } finally {
    await pdf.destroy?.();
  }
}
async function drawOverTypst({ source, filePath = "", name = "document.typ" } = {}) {
  if (!window.notecompleteTypst?.compilePdf) {
    status("Drawing over Typst requires the NoteComplete desktop app with typst installed.", true);
    return;
  }
  status("Compiling Typst PDF to draw over…");
  let res;
  try {
    res = await window.notecompleteTypst.compilePdf({ source: String(source || ""), filePath: filePath || "" });
  } catch (err) {
    status(`Typst compile failed: ${err?.message || err}`, true);
    return;
  }
  if (res?.unavailable || res?.missing) {
    status("Typst CLI is not installed on this computer.", true);
    return;
  }
  if (!res?.ok || !res?.bytes) {
    status(`Typst compile failed: ${res?.errors?.[0]?.message || res?.stderr || "Check your Typst source."}`, true);
    return;
  }
  const pdfBytes = res.bytes instanceof Uint8Array ? res.bytes : new Uint8Array(res.bytes);
  const sizes = await measurePdfSizes(pdfBytes);
  const baseTitle = String(name || "document.typ").split(/[/\\]/).pop().replace(/\.typ$/i, "") || "Typst";
  const overlayName = typstOverlayFileName(name);
  const pdfFile = new File([pdfBytes], overlayName, { type: "application/pdf" });
  notePath = noteEntryKey = "";
  setDocMember(null);
  await load(pdfFile, { kind: "pdf", title: baseTitle, sizes, bytes: pdfBytes });
  if (doc) {
    await call("setTypst", { typst: { source: String(source || ""), file_path: filePath || "", title: baseTitle } });
    doc.has_typst = true;
    saveAs = "project";
    dirty = true;
    changed = true;
    saveLabel();
    documentControls();
    status("Ready to draw over Typst PDF — click Typst in the top bar anytime to edit source.");
  }
}
async function openEmbeddedTypst() {
  if (!doc || embeddedTypst?.active) return;
  const data = await call("getTypst").catch(() => null);
  if (!data?.source) { status("No embedded Typst source is saved inside this note.", true); return; }
  embeddedTypst = {
    active: true,
    closing: false,
    originalSource: data.source,
    filePath: data.file_path || "",
    title: data.title || doc.title || $("title").textContent || "Typst",
  };
  const typName = `${embeddedTypst.title}.typ`;
  textView.open({ text: data.source, name: typName, markdown: true, key: typName, edit: true, split: true });
  textView.setTypstOverlayMode(true);
  if (docMember) groupList.mount($("textGroupSlot"));
  showDocument();
  documentControls();
}
async function closeEmbeddedTypst({ source } = {}) {
  if (!embeddedTypst?.active || embeddedTypst.closing || !doc) return;
  embeddedTypst.closing = true;
  try {
    const nextSource = typeof source === "string" ? source : textView.text;
    const modified = nextSource !== embeddedTypst.originalSource;
    if (modified) {
      if (!window.notecompleteTypst?.compilePdf) {
        status("Typst CLI is not available to re-render the PDF.", true);
        return;
      }
      status("Recompiling Typst PDF background…");
      let res;
      try {
        res = await window.notecompleteTypst.compilePdf({ source: nextSource, filePath: embeddedTypst.filePath });
      } catch (err) {
        status(`Typst compile failed: ${err?.message || err}`, true);
        return;
      }
      if (!res?.ok || !res?.bytes) {
        status(`Typst compile failed: ${res?.errors?.[0]?.message || res?.stderr || "Fix the Typst error to update the PDF."}`, true);
        return;
      }
      const pdfBytes = res.bytes instanceof Uint8Array ? res.bytes : new Uint8Array(res.bytes);
      const pdfSizes = await measurePdfSizes(pdfBytes);
      const existingPages = Number(doc.pages) || 0;
      const plan = buildTypstRecompilePlan({
        existingPageCount: existingPages,
        pdfSizes,
        pdfResourceId: `typst-${Date.now()}`,
        pdfBase64: uint8ToBase64(pdfBytes),
      });
      if (plan.pagesToInsert.length) {
        await action("insertPages", {
          at: existingPages,
          pages: plan.pagesToInsert.map((p) => ({ size: [p.width, p.height] })),
        });
      }
      if (plan.backgroundPages.length) {
        await action("setPageBackgrounds", { pages: plan.backgroundPages, pdf: plan.pdf });
      }
      await call("setTypst", { typst: { source: nextSource, file_path: embeddedTypst.filePath, title: embeddedTypst.title } });
      doc.has_typst = true;
      dirty = true;
      changed = true;
    }
    embeddedTypst = null;
    textView.close();
    $("textSave").hidden = true;
    if (docMember) groupList.mount($("pagesGroupSlot"));
    showDocument();
    documentControls();
    savedState();
    tabBar.update({ title: doc.title || $("title").textContent, dirty: dirty && changed }); sendInbox?.publish();
    status(modified ? "Updated Typst PDF background — ink preserved." : "Returned to note.");
  } finally {
    if (embeddedTypst) embeddedTypst.closing = false;
  }
}
$("htmlExportCopy").onclick = async () => {
  const html = htmlView.text || embeddedExam?.data?.html;
  if (!html) return;
  const base = (doc?.title || "Exam").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim() || "Exam";
  await download(html, `${base}.html`, "text/html");
};
function studyText() { return !doc && textView.hasDocument; }
function sideView() { return htmlView.hasDocument ? htmlView : textView.hasDocument ? textView : webView.hasDocument ? webView : officeView?.hasDocument ? officeView : null; }
const webZoom = zoomControl({ key: "notecomplete-web-zoom", out: $("webZoomOut"), into: $("webZoomIn"), value: $("webZoomValue"), apply: (z) => webView.setZoom(z) });
async function openWeb(member) {
  if (busy() || !canReplace()) return;
  reset({ opening: true });
  notePath = noteEntryKey = "";
  $("title").textContent = member.name;
  document.title = `${member.name} — NoteComplete`;
  tabBar.update({ title: member.name, dirty: false }); sendInbox?.publish();
  webView.open({ url: member.url, name: member.name, darkReader: loadDarkReader });
  showDocument();
  documentControls();
  dismissRestoreOffer();
  const entry = await library.rememberWeb(member.url, member.name);
  noteEntryKey = entry.key;
  const host = linkTitle(member.url).split("/")[0];
  setDocMember(member);
  status(window.notecompleteFiles ? `Opened ${host}.` : "Web pages open inside the desktop app; here, use Open in browser.");
}
const ICLOUD_NOTES_LINK_RE = /(?:https?:\/\/)?(?:www\.)?icloud\.com\/notes\/[A-Za-z0-9_-]{6,}/i;
let importAppleNotesFromLink = null;
let importGoogleDocFromLink = null;
function syncLinkAppleNoteButton(inputEl, btnEl) {
  if (!btnEl) return;
  const ok = Boolean(window.notecompleteAppleNotes?.importLink && ICLOUD_NOTES_LINK_RE.test(String(inputEl?.value || "")));
  btnEl.hidden = !ok;
}
function syncLinkGoogleDocButton(inputEl, btnEl) {
  if (!btnEl) return;
  const ok = Boolean((window.notecompleteGoogleDocs?.downloadLink || drive.client?.connected) && isGoogleDocLink(String(inputEl?.value || "")));
  btnEl.hidden = !ok;
}
$("openLink").onclick = () => {
  $("linkUrl").value = "";
  $("linkError").hidden = true;
  $("linkAdd").disabled = !docMember;
  syncLinkAppleNoteButton($("linkUrl"), $("linkImportAppleNote"));
  syncLinkGoogleDocButton($("linkUrl"), $("linkImportGoogleDoc"));
  $("linkDialog").showModal();
  if (!isTouchKeyboardHost()) $("linkUrl").focus();
};
$("linkUrl").oninput = () => {
  syncLinkAppleNoteButton($("linkUrl"), $("linkImportAppleNote"));
  syncLinkGoogleDocButton($("linkUrl"), $("linkImportGoogleDoc"));
};
if ($("linkImportAppleNote")) {
  $("linkImportAppleNote").onclick = () => {
    const raw = $("linkUrl").value.trim();
    if (!raw || !importAppleNotesFromLink) return;
    $("linkDialog").close();
    void importAppleNotesFromLink(raw, { autoOpen: true });
  };
}
if ($("linkImportGoogleDoc")) {
  $("linkImportGoogleDoc").onclick = () => {
    const raw = $("linkUrl").value.trim();
    if (!raw || !importGoogleDocFromLink) return;
    $("linkDialog").close();
    void importGoogleDocFromLink(raw);
  };
}
function chosenLink() {
  const url = normalizeLink($("linkUrl").value);
  $("linkError").hidden = Boolean(url);
  return url ? webMember(url, linkTitle(url)) : null;
}
$("linkCancel").onclick = () => $("linkDialog").close();
$("linkOpen").onclick = () => { const m = chosenLink(); if (!m) return; $("linkDialog").close(); openWeb(m).catch((e) => status(e.message, true)); };
$("linkUrl").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("linkOpen").click(); } };
function openNewLinkDialog() {
  $("linkNewUrl").value = "";
  $("linkNewName").value = "";
  $("linkNewError").hidden = true;
  syncLinkAppleNoteButton($("linkNewUrl"), $("linkNewImportAppleNote"));
  syncLinkGoogleDocButton($("linkNewUrl"), $("linkNewImportGoogleDoc"));
  $("linkNewDialog").showModal();
  if (!isTouchKeyboardHost()) $("linkNewUrl").focus();
}
if ($("newHyperlink")) $("newHyperlink").onclick = () => { $("newNoteMenuDialog").close(); openNewLinkDialog(); };
if ($("homeMenuHyperlink")) $("homeMenuHyperlink").onclick = () => { closeHomeFileMenu(); openNewLinkDialog(); };
if ($("linkNewCancel")) $("linkNewCancel").onclick = () => $("linkNewDialog").close();
if ($("linkNewImportAppleNote")) {
  $("linkNewImportAppleNote").onclick = () => {
    const raw = $("linkNewUrl").value.trim();
    if (!raw || !importAppleNotesFromLink) return;
    $("linkNewDialog").close();
    void importAppleNotesFromLink(raw, { autoOpen: true });
  };
}
if ($("linkNewImportGoogleDoc")) {
  $("linkNewImportGoogleDoc").onclick = () => {
    const raw = $("linkNewUrl").value.trim();
    if (!raw || !importGoogleDocFromLink) return;
    $("linkNewDialog").close();
    void importGoogleDocFromLink(raw);
  };
}
function newLinkMember() {
  const url = normalizeLink($("linkNewUrl").value);
  $("linkNewError").hidden = Boolean(url);
  return url ? webMember(url, $("linkNewName").value.trim() || linkTitle(url)) : null;
}
if ($("linkNewUrl")) {
  $("linkNewUrl").oninput = () => {
    syncLinkAppleNoteButton($("linkNewUrl"), $("linkNewImportAppleNote"));
    syncLinkGoogleDocButton($("linkNewUrl"), $("linkNewImportGoogleDoc"));
    if ($("linkNewName").value.trim()) return;
    const url = normalizeLink($("linkNewUrl").value);
    if (url) $("linkNewName").value = linkTitle(url);
  };
  $("linkNewUrl").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("linkNewOpen").click(); } };
}
if ($("linkNewSave")) $("linkNewSave").onclick = async () => {
  const member = newLinkMember();
  if (!member) return;
  $("linkNewDialog").close();
  try {
    await library.rememberWeb(member.url, member.name);
    home.renderRecent?.();
    status(`${member.name} saved in Recent.`);
  } catch (error) { status(error.message, true); }
};
if ($("linkNewOpen")) $("linkNewOpen").onclick = () => {
  const member = newLinkMember();
  if (!member) return;
  $("linkNewDialog").close();
  openWeb(member).catch((error) => status(error.message, true));
};
$("linkAdd").onclick = async () => {
  const m = chosenLink();
  if (!m || !docMember) return;
  $("linkDialog").close();
  const g = await groups.add(docMember, [m], docMember.name.replace(/\.[^.]+$/, ""));
  await groupList.set(docMember);
  status(`${m.name} added to ${g.name}.`);
};
htmlDarkApply();
const archive = archiveBrowser({
  library,
  queue: downloadQueue,
  exportRequest,
  open: async (file, entry) => {
    const opened = await openChosen(file);
    exportRequested(`archive:${entry?.id}:${entry?.path || file.name}`, opened).catch((error) => status(error.message, true));
    if (opened) { notePath = ""; noteEntryKey = ""; }
    return opened;
  },
});
async function exportOpenNoteFile() {
  if (doc) {
    const { bytes } = await exportNoteBytes("project");
    const rawTitle = ($("title")?.textContent || "Note").trim().replace(/[^\w.\- ]+/g, "_") || "Note";
    const fileName = /\.(nfedit|noteful)$/i.test(rawTitle) ? rawTitle : `${rawTitle}.nfedit`;
    return new File([bytes], fileName, { type: "application/octet-stream" });
  }
  if (textView.hasDocument) {
    const rawName = textView.name || `${($("title")?.textContent || "Note").trim() || "Note"}.md`;
    return new File([textView.text || ""], rawName, { type: "text/markdown" });
  }
  return null;
}
const github = githubBrowser({
  library,
  open: openFromLibrary,
  status,
  exportOpenNote: exportOpenNoteFile,
});
const webdav = webdavBrowser({
  library,
  open: openFromLibrary,
  status,
  exportOpenNote: exportOpenNoteFile,
});
const webdavClient = async () => {
  let config = {};
  try { config = JSON.parse(localStorage.getItem("notecomplete-webdav-config-v1") || "{}") || {}; } catch {   }
  const { WebDavCloudClient } = await import("./chunked-note.js");
  return new WebDavCloudClient().configure(config);
};
const cloudSave = cloudSaveController({
  status,
  openBrowser: (url) => { if ($("exportDialog")?.open) $("exportDialog").close(); openWeb({ url, name: linkTitle(url) }); },
  providers: [
    {
      id: "drive", label: "Google Drive", rootName: "My Drive",
      browserUrl: "https://drive.google.com/drive/u/0/my-drive",
      isFolder: (f) => String(f.mimeType || "").includes("folder"),
      list: async () => { await drive.writeAccess(); return (await drive.children()).files || []; },
      createFolder: (name, parent) => drive.createFolder(name, parent),
      upload: (name, blob, parent) => drive.create(name, blob, parent),
    },
    {
      id: "webdav", label: "Nextcloud / WebDAV", rootName: "root",
      browserUrl: (() => { try { return JSON.parse(localStorage.getItem("notecomplete-webdav-config-v1") || "{}").url || "https://nextcloud.com"; } catch { return "https://nextcloud.com"; } })(),
      isFolder: (f) => !!f.isFolder,
      list: async (folder) => (await webdavClient()).list(folder?.path || ""),
      createFolder: (name, folder) => webdavClient().then((c) => c.createFolder(name, folder?.path || "")),
      upload: (name, blob, folder) => webdavClient().then((c) => c.upload(name, blob, folder?.path || "")),
    },
    {
      id: "browser", label: "Other cloud (browser)", rootName: "website",
      browserUrl: "https://www.dropbox.com/home",
      isFolder: () => true,
      list: async () => [],
      createFolder: async () => { throw Error("Create the folder in the website, then use its Upload button."); },
      upload: async () => { throw Error("Use the browser button to upload to this cloud."); },
    },
  ],
});
$("cloudSave").onclick = async () => {
  if ($("exportDialog")?.open) $("exportDialog").close();
  const file = await exportOpenNoteFile();
  if (!file) return status("Open a note or text document to save it to a cloud.", true);
  cloudSave.open(file);
};
const moodle = moodleBrowser({
  library,
  queue: downloadQueue,
  ai: sharedAI(),
  status,
  onCards: () => home?.applyFilters(),
  open: (file, { entry }) => openFromLibrary(file, entry),
  onKept: () => { if (home?.visible) void home.renderRecent(); },
});
var home = homeScreen({
  library,
  drive,
  dropbox,
  moodle,
  github,
  webdav,
  archive,
  versions,
  open: openFromLibrary,
  openLink: (entry) => openWeb(webMember(entry.url, entry.name)),
  openArchive: (member) => openArchiveMember(member).catch((error) => status(error.message, true)),
  groups,
  status,
  jobs,
  exportStudy: exportStudyOf,
  cutHistory: cutHistoryOf,
  exportNote: exportNoteOf,
  pageCanvas,
  findIn: (query) => { if (doc && !$("editor").hidden) find.find(query); },
  onContentKept: (fingerprint, data) => find.adopt(fingerprint, data),
  shareZip: async (file) => {
    try {
      const { openShareNoteQr } = await (collabLoading ||= import("./collab.js"));
      await openShareNoteQr(collabHost, { file, title: "Share notes" });
    } catch (e) {
      collabLoading = null;
      status(e.message, true);
    }
  },
  current: () => ({
    entryKey: noteEntryKey,
    webUrl: webView.hasDocument ? webView.url : "",
    dirty: Boolean((doc || textView.hasDocument || htmlView.hasDocument) && dirty && changed),
    show: () => (doc || sideView()) && showDocument(),
    exportBlob: async () => new Blob([await call("export")], { type: "application/octet-stream" }),
  }),
});
setupCloudGuideDialog({
  drive,
  dropbox,
  github,
  webdav,
  archive,
  status,
  onSelectProvider: (provider) => {
    showHome();
    home.showCloudProvider?.(provider);
  },
});
async function openLocal() {
  const bridge = window.notecompleteFiles;
  if (!bridge?.openFile && window.notecompleteApp?.platform === "android" && window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: "notecomplete-pick-file" }));
    return;
  }
  if (!bridge?.openFile) return $("file").click();
  try {
    const chosen = await bridge.openFile();
    if (!chosen) return;
    if (chosen.external || isMp4Name(chosen.name)) {
      await openExternalVideo(chosen.path, chosen.name);
      return;
    }
    const file = desktopFile(chosen.bytes, chosen.name);
    if (/\.ncstudy$/i.test(file.name)) return importStudyFile(file, "study-pack");
    if (await openMediaFile(file, { path: chosen.path })) return;
    if (busy()) return;
    if (await openArchiveFile(file, { path: chosen.path })) return;
    if (!canReplace()) return;
    await load(file);
    await openedLocal(chosen.path, chosen.name, file);
  } catch (error) {
    status(error.message, true);
  }
}
async function openedLocal(path, name, file, { skipRecent = false } = {}) {
  notePath = path;
  if (skipRecent) {
    noteEntryKey = "";
    activeCoverKeyOverride = "";
    setDocMember({ ...localMember(path, name), skipRecent: true });
    sendInbox?.publish();
    return;
  }
  const entry = await library.rememberLocal(path, name, file.size);
  noteEntryKey = entry.key;
  activeCoverKeyOverride = entry.key;
  rememberDocument(entry.key);
  home.rememberFacts(entry.key, file);
  setDocMember(localMember(path, name));
  void Promise.resolve(home.rememberCover(entry.key, file)).then(() => ensureDocumentCover({ skipExisting: true }));
  sendInbox?.publish();
  sendInbox?.publishRecent();
}
let instructionArchive = null;
let archiveCache = { key: "", name: "", bytes: null };
const zipWin = archiveView({ open: (file, title) => openFromArchive(file, title), save: saveFromArchive, status });
function showArchiveTitle(title) {
  instructionArchive = { entryKey: docMember?.key || "archive:" + JSON.stringify([archiveCache.key, title]), title };
  $("title").textContent = title;
  document.title = `${title} — NoteComplete`;
  tabBar.update({ title }); sendInbox?.publish();
}
async function openFromArchive(file, title, member = null) {
  if (!ready || busy()) { status("Wait for the current operation to finish.", true); return false; }
  if (await openMediaFile(file)) return true;
  if (!canReplace()) return false;
  notePath = noteEntryKey = "";
  await load(file);
  await setDocMember(member);
  showArchiveTitle(title);
  return true;
}
async function saveFromArchive(bytes, name) {
  const bridge = window.notecompleteFiles;
  if (bridge?.saveEntry) {
    const chosen = await bridge.saveEntry(name, bytes);
    if (chosen) status(`Saved ${chosen.name}.`);
    return;
  }
  await download(bytes, name, "application/octet-stream");
  status(`${name} downloaded.`);
}
async function openArchiveFile(file, { path = "", origin = "", key = "", skipRecent = false } = {}) {
  if (!file) return false;
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const format = archiveFormat(file.name, head);
  if (!format) return false;
  if (format === "7z" || format === "rar") { status(unsupportedMessage(format), true); return true; }
  status(`Reading ${file.name}…`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!skipRecent) {
    if (!key && path) key = (await library.rememberLocal(path, file.name, file.size).catch(() => null))?.key || "";
    else if (!key && origin) key = (await library.rememberImported(file, { origin }).catch(() => null))?.key || "";
    else if (key) await library.touch(key).catch(() => {});
    if (home?.visible) home.renderRecent();
  }
  if (format === "zip") {
    const listing = await readArchive(bytes, { name: file.name, verify: false }).catch(() => null);
    if (listing && looksLikeGoodnotes(listing.entries)) {
      const notebook = new File([bytes], `${notebookTitle(file.name)}.goodnotes`);
      if (busy() || !canReplace()) return true;
      notePath = noteEntryKey = "";
      await load(notebook);
      if (path) await openedLocal(path, file.name, notebook, { skipRecent });
      else if (key && !skipRecent) {
        noteEntryKey = key; activeCoverKeyOverride = key; rememberDocument(key);
        await setDocMember({ key, name: file.name, source: "imported" });
        void Promise.resolve(home.rememberCover(key, notebook)).then(() => ensureDocumentCover({ skipExisting: true }));
      }
      return true;
    }
    if (listing && await openNotebookPack(listing, key || `temp:${file.name}`, file.name)) return true;
  }
  archiveCache = { key, name: file.name, bytes };
  await zipWin.show(bytes, file.name);
  const checked = zipWin.current?.summary;
  if (checked) status(`${file.name}: ${checked.text}.`, checked.broken);
  return true;
}
async function openNotebookPack(archive, key, name) {
  const found = [];
  const walk = async (arch, trail, depth) => {
    for (const nb of notebooksIn(arch)) {
      if (nb.kind !== "archive") { found.push({ trail: [...trail, nb.path], kind: nb.kind }); continue; }
      if (depth >= 3 || nb.entry.size > 512 * 1048576) continue;
      const inner = await extractEntry(arch, nb.entry).catch(() => null);
      const sub = inner && await readArchive(inner, { name: nb.name, verify: false }).catch(() => null);
      if (!sub) continue;
      if (looksLikeGoodnotes(sub.entries)) found.push({ trail: [...trail, nb.path], kind: "file" });
      else await walk(sub, [...trail, nb.path], depth + 1);
    }
  };
  await walk(archive, [], 0);
  if (found.length < 2) return false;
  archiveCache = { key, name, bytes: archive.bytes };
  const members = found.map((f) => ({ key: `archive:${key}#${f.trail.join("#")}`, name: f.trail.join(" › "), source: "archive", archive: key, archiveName: name, trail: f.trail, kind: f.kind }));
  const id = `archive:${key}`, before = await library.store.get("settings", `group:${id}`).catch(() => null);
  await groups.save({ id, name: notebookTitle(name), kind: "folder", archive: key, members, starred: before?.starred || [], openedAt: Date.now() });
  await openArchiveMember(members[0]);
  status(`${name}: ${members.length} notebooks, listed beside the document. Each one is converted when you open it.`);
  return true;
}
async function openArchiveMember(member) {
  if (!ready || busy()) return;
  if (!canReplace()) return;
  let bytes = archiveCache.key === member.archive ? archiveCache.bytes : null;
  if (!bytes) {
    const entry = await library.store.get("entries", member.archive).catch(() => null);
    const file = entry && await library.open(entry).catch(() => null);
    if (!file) throw Error(`${member.archiveName || "Its archive"} is no longer where it was: open it again.`);
    bytes = new Uint8Array(await file.arrayBuffer());
    archiveCache = { key: member.archive, name: entry.name, bytes };
  }
  const leafPath = member.trail[member.trail.length - 1];
  const progress = (done, total) => status(`Unpacking ${leafPath}… ${Math.round((done / Math.max(1, total)) * 100)}%`);
  status(`Unpacking ${leafPath}…`);
  let arch = await readArchive(bytes, { name: member.archiveName, verify: false });
  for (let i = 0; i < member.trail.length; i++) {
    const path = member.trail[i], last = i === member.trail.length - 1;
    if (last && member.kind === "folder") { bytes = await packFolder(arch, path, { zipFiles, onProgress: progress }); break; }
    const entry = arch.entries.find((e) => e.path === path && e.kind === "file");
    if (!entry) throw Error(`${path} is no longer in ${member.archiveName}.`);
    bytes = await extractEntry(arch, entry);
    if (!last) arch = await readArchive(bytes, { name: path, verify: false });
  }
  const leaf = leafPath.split("/").pop().replace(/\.zip$/i, "");
  const file = new File([bytes], /\.(goodnotes|ntb|sdocx)$/i.test(leaf) ? leaf : `${leaf}.goodnotes`);
  notePath = noteEntryKey = "";
  await load(file);
  await setDocMember(member);
  showArchiveTitle(`${member.archiveName} › ${member.trail.join(" › ")}`);
}
const groupList = groupPanel({
  root: $("groupPanel"), name: $("groupName"), list: $("groupList"), add: $("groupAdd"), toggle: $("groupToggle"), groups, open: openMember, status, onChange: () => syncSideButtons(),
  rename: (member, name) => renameLocal(member, name),
  canRename: (member) => member.source === "local" && !!window.notecompleteFiles?.renameOpened,
  trash: (member) => trashLocal(member),
});
async function trashLocal(member) {
  await window.notecompleteFiles.trashOpened(member.path);
  await library.forget(member.key);
  await groups.forget(member.key);
  if (docMember?.key === member.key) {
    dirty = changed = false;
    docMember = null;
    reset();
  } else await groupList.render();
  status(`${member.name} moved to the trash.`);
}
async function renameLocal(member, name) {
  const path = await window.notecompleteFiles.renameOpened(member.path, name);
  const newName = path.split(/[\\/]/).pop(), moved = localMember(path, newName);
  await library.moveLocal(member.path, path, newName);
  await groups.renamed(member.key, moved);
  try { const md = localStorage.getItem(`notecomplete-text-md:${member.name}`); if (md !== null) localStorage.setItem(`notecomplete-text-md:${newName}`, md); } catch {   }
  if (docMember?.key === member.key) {
    if (notePath === member.path) notePath = path;
    if (textView.hasDocument) {
      const title = newName.replace(/\.[^.]+$/, "") || newName;
      textView.rename(title, newName);
      $("title").textContent = title;
      document.title = `${title} — NoteComplete`;
      tabBar.update({ title, dirty: dirty && changed }); sendInbox?.publish();
    }
    await setDocMember(moved);
  } else await groupList.render();
  status(`Renamed to ${newName}.`);
}
let sideListOpen = true;
try { sideListOpen = localStorage.getItem("notecomplete-group-list") !== "hidden"; } catch {   }
function syncSideButtons() {
  const grouped = Boolean(groupList.group);
  for (const id of ["htmlSide", "textSide", "webSide"]) {
    $(id).disabled = !grouped;
    $(id).setAttribute("aria-expanded", String(grouped && sideListOpen));
    $(id).title = !grouped ? "Documents: File → Add documents… groups files to jump between" : sideListOpen ? "Hide the documents in this group" : "Show the documents in this group";
  }
  for (const body of document.querySelectorAll(".side-body")) body.classList.toggle("group-off", !sideListOpen);
}
$("htmlSide").onclick = $("textSide").onclick = $("webSide").onclick = () => {
  sideListOpen = !sideListOpen;
  try { localStorage.setItem("notecomplete-group-list", sideListOpen ? "" : "hidden"); } catch {   }
  syncSideButtons();
};
let docMember = null, lastNoteMember = null;
const isNoteMemberName = (name) => /\.(noteful|nfedit|notecomp(lete)?|notepart|goodnotes|ntb|rnote|sdocx)$/i.test(name || "");
function currentFilePath() {
  if (!doc && !sideView()) return "";
  if (docMember?.source === "local" && docMember.path) return docMember.path;
  return notePath || "";
}
function syncShowInFolder() {
  const hasPath = Boolean(currentFilePath());
  const btn = $("showInFolder");
  if (btn && !btn.hidden) btn.disabled = !hasPath;
  const reloadBtn = $("reloadFromDisk");
  if (reloadBtn && !reloadBtn.hidden) reloadBtn.disabled = !hasPath;
}
function setDocMember(member) {
  docMember = member;
  imageDocumentPath = member?.source === "local" ? member.path : "";
  if (doc && member && isNoteMemberName(member.name)) lastNoteMember = member;
  if (textView.hasDocument && !converted && /!\[[^\]]*\]\(/.test(textView.text)) textView.rerender();
  else if (textView.hasDocument && textView.diagram && textView.markdown && /^\s*!include/m.test(textView.text)) textView.rerender();
  groupList.mount(htmlView.hasDocument ? $("htmlGroupSlot") : textView.hasDocument ? $("textGroupSlot") : webView.hasDocument ? $("webGroupSlot") : $("pagesGroupSlot"));
  $("addDocuments").disabled = !member;
  syncShowInFolder();
  return groupList.set(member).then(() => groupList.group && groups.touch(groupList.group)).catch((e) => console.warn("Group panel:", e));
}
async function openMember(member) {
  if (member.source === "local" && isMp4Name(member.name)) {
    return openExternalVideo(member.path, member.name);
  }
  if (member.source === "local" && isMp3Name(member.name)) {
    const bytes = await window.notecompleteFiles?.readRecent(member.path);
    if (!bytes) throw Error(`${member.name} is no longer in its folder.`);
    return openMediaFile(new File([bytes], member.name), { path: member.path });
  }
  if ((doc || sideView()) && docMember && docMember.key !== member.key)
    navHistory.record(currentStop(), { view: "doc", key: member.key, member, page: 0 });
  if (member.source === "web") return openWeb(member);
  if (member.source === "archive") return openArchiveMember(member);
  if (busy()) return;
  if (member.source === "browser-folder") {
    const file = member.file || (await member.handle?.getFile?.());
    if (!file) throw Error(`${member.name} could not be read from the folder.`);
    if (await openMediaFile(file)) return;
    if (await openArchiveFile(file, { skipRecent: Boolean(member.skipRecent) })) return;
    if (!canReplace()) return;
    notePath = noteEntryKey = "";
    await load(file);
    if (member.skipRecent) {
      activeCoverKeyOverride = "";
      await setDocMember(member);
      return;
    }
    const entry = await library.rememberImported(file, { origin: `Folder: ${member.folderName || "Folder"}` }).catch(() => null);
    if (entry?.key) {
      noteEntryKey = entry.key;
      activeCoverKeyOverride = entry.key;
      rememberDocument(entry.key);
    }
    await setDocMember(member);
    return;
  }
  if (member.source === "local") {
    const bytes = await window.notecompleteFiles?.readRecent(member.path);
    if (!bytes) throw Error(`${member.name} is no longer in its folder.`);
    const file = new File([bytes], member.name);
    if (await openMediaFile(file, { path: member.path })) return;
    if (await openArchiveFile(file, { path: member.path, skipRecent: Boolean(member.skipRecent) })) return;
    if (!canReplace()) return;
    await load(file);
    return openedLocal(member.path, member.name, file, { skipRecent: Boolean(member.skipRecent) });
  }
  const entry = await library.store.get("entries", member.key).catch(() => null);
  const file = entry && await library.open(entry);
  if (!file) throw Error(`${member.name} is not kept on this device any more. Open it again from Drive.`);
  if (await openMediaFile(file)) return;
  await openFromLibrary(file, entry);
}
const FOLDER_SKIP_RECENT_KEY = "notecomplete-folder-skip-recent";
let folderSkipRecent = false;
try { folderSkipRecent = localStorage.getItem(FOLDER_SKIP_RECENT_KEY) === "1"; } catch {}
if ($("openFolderSkipRecent")) {
  $("openFolderSkipRecent").checked = folderSkipRecent;
  $("openFolderSkipRecent").onchange = () => {
    folderSkipRecent = $("openFolderSkipRecent").checked;
    try { localStorage.setItem(FOLDER_SKIP_RECENT_KEY, folderSkipRecent ? "1" : "0"); } catch {}
  };
}
let pendingFolderInputSkipRecent = false;
async function walkDirectoryHandle(dirHandle, prefix = "", depth = 0, out = []) {
  if (depth > 6 || out.length >= 500) return out;
  for await (const [name, handle] of dirHandle.entries()) {
    if (out.length >= 500 || name.startsWith(".")) continue;
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === "directory") {
      await walkDirectoryHandle(handle, rel, depth + 1, out);
    } else if (handle.kind === "file") {
      out.push({ name: rel, handle });
    }
  }
  return out;
}
async function openBrowserFolderList(name, browserFiles, { skipRecent = false } = {}) {
  if (!browserFiles.length) return status(`${name} has no files.`, true);
  const group = await groups.openFolder({ name, browserFiles, files: browserFiles, skipRecent }, { skipRecent });
  const members = await groups.members(group);
  const firstDoc = members.find((m) => !isMp3Name(m.name) && !isMp4Name(m.name)) || members[0];
  if (firstDoc) await openMember(firstDoc);
  if (skipRecent) status(`Browsing ${name} (not added to Recent).`);
}
async function openFolderFlow({ skipRecent = false } = {}) {
  try {
    closeMenus();
    if ($("exportDialog")?.open) $("exportDialog").close();
    if (window.notecompleteFiles?.openFolder) {
      const chosen = await window.notecompleteFiles.openFolder({ skipRecent });
      if (!chosen) return;
      const group = await groups.openFolder(chosen, { skipRecent });
      if (!chosen.files.length) return status(`${chosen.name} has no notes, PDFs, HTML, text, media or images.`, true);
      const firstDoc = chosen.files.find((f) => !isMp3Name(f.name) && !isMp4Name(f.name)) || chosen.files[0];
      const member = skipRecent
        ? { ...localMember(firstDoc.path, firstDoc.name), skipRecent: true }
        : localMember(firstDoc.path, firstDoc.name);
      await openMember(member);
      if (skipRecent && group?.transient) status(`Browsing ${chosen.name} (not added to Recent).`);
      return;
    }
    if (typeof window.showDirectoryPicker === "function") {
      const dirHandle = await window.showDirectoryPicker({ mode: "read" });
      const browserFiles = await walkDirectoryHandle(dirHandle);
      await openBrowserFolderList(dirHandle.name || "Folder", browserFiles, { skipRecent });
      return;
    }
    const input = $("folderInput");
    if (input) {
      pendingFolderInputSkipRecent = skipRecent;
      input.value = "";
      input.click();
      return;
    }
    status("Folder picking is not supported in this browser.", true);
  } catch (error) {
    if (error?.name === "AbortError") return;
    status(error.message, true);
  }
}
if ($("folderInput")) {
  $("folderInput").onchange = async (e) => {
    const files = [...(e.target.files || [])].filter((f) => !(f.name || "").startsWith("."));
    if (!files.length) return;
    const firstRel = files[0].webkitRelativePath || files[0].name;
    const folderName = firstRel.includes("/") ? firstRel.split("/")[0] : "Folder";
    const browserFiles = files.map((file) => {
      const rel = file.webkitRelativePath || file.name;
      const name = rel.startsWith(`${folderName}/`) ? rel.slice(folderName.length + 1) : rel;
      return { name, file, size: file.size, modified: file.lastModified };
    });
    try {
      await openBrowserFolderList(folderName, browserFiles, { skipRecent: pendingFolderInputSkipRecent });
    } catch (error) {
      status(error.message, true);
    }
  };
}
if ($("openFolder")) {
  $("openFolder").hidden = false;
  $("openFolder").onclick = () => openFolderFlow({ skipRecent: folderSkipRecent });
}
if ($("emptyOpenFolder")) {
  $("emptyOpenFolder").hidden = false;
  $("emptyOpenFolder").onclick = () => openFolderFlow({ skipRecent: folderSkipRecent });
}
if ($("fileOpenFolder")) {
  $("fileOpenFolder").onclick = () => openFolderFlow({ skipRecent: false });
}
if ($("fileBrowseFolderNoRecent")) {
  $("fileBrowseFolderNoRecent").onclick = () => openFolderFlow({ skipRecent: true });
}
if (window.notecompleteFiles?.openFolder) {
  $("addDocuments").hidden = false;
  $("addDocuments").onclick = () => groupList.pick().catch((error) => status(error.message, true));
}
if (window.notecompleteFiles?.showInFolder && $("showInFolder")) {
  $("showInFolder").hidden = false;
  $("showInFolder").onclick = async () => {
    const target = currentFilePath();
    if (!target) return;
    try {
      await window.notecompleteFiles.showInFolder(target);
    } catch (error) {
      status(error.message, true);
    }
  };
  syncShowInFolder();
}
async function reloadActiveDocumentFromDisk() {
  if (reloadingDocument || busy() || home.visible || document.querySelector("dialog:modal")) return;
  if (webView.visible) return $("webReload").click();
  if ($("editor").hidden && !textView.visible && !htmlView.visible) return;
  if (addedStore.recording) return status("Stop recording before reloading.", true);

  const member = docMember, target = currentFilePath(), key = noteEntryKey;
  const handle = saveFileHandle, token = epoch;
  const bridge = window.notecompleteFiles;
  const local = target && (bridge?.readRecent || bridge?.readLocalNote);
  const name = member?.name || activeFileName || target.split(/[\\/]/).pop() || "Document";
  reloadingDocument = true;
  try {
    let file;
    if (local) {
      const bytes = await bridge.readRecent?.(target) ?? (await bridge.readLocalNote?.(target))?.bytes;
      if (bytes) file = new File([bytes], name);
    } else if (handle?.getFile) {
      file = await handle.getFile();
      launchedHandles.set(file, handle);
    } else if (key && member?.key === key && member.source !== "archive") {
      const entry = await library.store.get("entries", key);
      if (entry) file = await library.open(entry);
    } else {
      if (htmlView.visible && !htmlView.editing) return $("htmlReload").click();
      if (textView.visible && !textView.editing) await textView.rerender();
      return status("This document has no saved source to reload. Your current copy is still open.");
    }
    if (!file) return status(`${name} is no longer available.`, true);
    // Finish reading before prompting. A failed read must leave the dirty flag intact.
    const prepared = await prepareDocument(file);
    if (token !== epoch || member !== docMember || key !== noteEntryKey || target !== currentFilePath()
        || busy() || home.visible || addedStore.recording || document.querySelector("dialog:modal")) return;
    if (dirty && changed && !confirm(`Discard unsaved changes and reload ${name}?`)) return;

    const viewport = $("viewport"), pane = $("textBody").parentElement;
    const keep = { page, zoom, top: viewport.scrollTop, left: viewport.scrollLeft,
      textTop: pane.scrollTop, bodyTop: $("textBody").scrollTop,
      edit: textView.editing, split: $("textView").classList.contains("split-preview"), htmlEdit: htmlView.editing };
    await load(file, prepared);
    if (local && member?.source === "local") await openedLocal(target, file.name, file);
    else {
      activeCoverKeyOverride = key;
      if (member) await setDocMember(member);
      rememberDocument(key);
    }
    if (doc && doc.pages) {
      setZoom(keep.zoom);
      setPage(Math.min(keep.page, doc.pages - 1));
      viewport.scrollTo({ top: keep.top, left: keep.left, behavior: "instant" });
    } else if (textView.visible) {
      if (keep.edit && !$("textEdit").hidden) {
        await $("textEdit").onclick();
        if (keep.split && !$("textSplitToggle").hidden) $("textSplitToggle").click();
      }
      pane.scrollTop = keep.textTop;
      $("textBody").scrollTop = keep.bodyTop;
    } else if (htmlView.visible && keep.htmlEdit) $("htmlEdit").click();
    status(`Reloaded ${file.name}.`);
  } catch (error) {
    status(error.message || "Could not reload this document.", true);
  } finally {
    reloadingDocument = false;
  }
}
window.notecompleteWindows?.onReloadDocument?.(reloadActiveDocumentFromDisk);
window.addEventListener("keydown", event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "r") return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) void reloadActiveDocumentFromDisk();
}, true);
if ((window.notecompleteFiles?.readRecent || window.notecompleteFiles?.readLocalNote) && $("reloadFromDisk")) {
  $("reloadFromDisk").hidden = false;
  $("reloadFromDisk").onclick = () => void reloadActiveDocumentFromDisk();
  syncShowInFolder();
}
function studyPanelsTo(text) {
  document.body.classList.toggle("study-text", text);
  const pageWorkspace = $("grabMenu").parentElement;
  const host = text ? $("textView").querySelector(".side-body") : pageWorkspace;
  const audioHost = text && markdownAudioKey ? host : pageWorkspace;
  if ($("audioBar").parentElement !== audioHost) {
    if (audioHost === pageWorkspace) $("grabMenu").after($("audioBar"));
    else audioHost.append($("audioBar"));
  }
  const after = text ? null : $("audioBar");
  for (const id of ["quizPanel", "chatPanel"]) {
    const panel = $(id);
    if (panel.parentElement === host) continue;
    if (after) after.after(panel); else host.append(panel);
  }
  if (!text) $("quizPanel").after($("chatPanel"));
  const page = text ? "Section" : "Page";
  $("practiceAskPage").textContent = page;
  $("practiceAskPage").title = text ? "The card's section of the document, as text" : "The card's page as an image, with its text";
  for (const chip of document.querySelectorAll('.practice-ask-material [data-material="page"]:not(#practiceAskPage)')) chip.textContent = text ? "Section" : "Region";
}
function notesPanelTo(side) {
  const view = side === htmlView ? $("htmlView") : side === textView ? $("textView") : null;
  const panel = $("notesPanel"), host = view ? view.querySelector(".side-body") : $("layersPanel").parentElement;
  if (panel.parentElement === host) return;
  if (view) host.append(panel); else $("layersPanel").before(panel);
}
function currentStop() {
  if (home?.visible) return { view: "home", folderId: home.folder?.id || null };
  if (doc || sideView()) return { view: "doc", key: docMember?.key || noteEntryKey || find.fingerprint || sideFp || "open", member: docMember, page: doc ? page : 0, scrollTop: doc ? $("viewport").scrollTop : 0 };
  return { view: "home", folderId: home?.folder?.id || null };
}
function showDocument() {
  if (home?.visible && (doc || sideView()))
    navHistory.record(currentStop(), { view: "doc", key: docMember?.key || noteEntryKey || find.fingerprint || sideFp || "open", member: docMember, page: doc ? page : 0 });
  home.hide();
  const side = sideView();
  studyPanelsTo(side === textView);
  notesPanelTo(side);
  if (side) {
    $("editor").hidden = true;
    side.show();
  } else {
    $("htmlView").hidden = true;
    $("textView").hidden = true;
    $("webView").hidden = true;
    if ($("officeView")) $("officeView").hidden = true;
    $("editor").hidden = false;
    if (panels[page]) resize();
  }
  mathBar.sync();
}
function showHome() {
  saveReadingPosition();
  if (!home?.visible && (doc || sideView()))
    navHistory.record(currentStop(), { view: "home", folderId: home?.folder?.id || null });
  if (!$("editor").hidden && doc) $("editor").hidden = true;
  sideView()?.hide();
  home.show(Boolean(doc || sideView()));
  mathBar.sync();
}
$("homeButton").onclick = () => (home.visible && (doc || sideView()) ? showDocument() : showHome());
$("homeBack").onclick = () => (doc || sideView()) && showDocument();
let lastNavAt = 0;
function navigateHistory(direction, target = null) {
  const now = Date.now();
  if (now - lastNavAt < 60) return true;
  lastNavAt = now;
  if (direction < 0) {
    if ($("migrateDialog")?.open && !$("migrateBack")?.hidden) return $("migrateBack").click(), true;
    if ($("practiceDialog")?.open && !$("practiceBackToList")?.hidden) return $("practiceBackToList").click(), true;
  }
  if (document.querySelector("dialog[open]:not(.floating)")) return false;
  if (webView.visible) {
    if (direction < 0 && webView.back()) return true;
    if (direction > 0 && webView.forward()) return true;
  }
  if (home.visible) {
    if (target?.closest?.("#driveSection")) {
      if (direction < 0 && drive.back()) return true;
      if (direction > 0 && drive.forward()) return true;
    } else if (target?.closest?.("#dropboxSection")) {
      if (direction < 0 && dropbox.back()) return true;
      if (direction > 0 && dropbox.forward()) return true;
    } else if (target?.closest?.("#githubSection")) {
      if (direction < 0 && github.back()) return true;
      if (direction > 0 && github.forward()) return true;
    } else if (target?.closest?.("#webdavSection")) {
      if (direction < 0 && webdav.back()) return true;
      if (direction > 0 && webdav.forward()) return true;
    } else if (target?.closest?.("#archiveSection")) {
      if (direction < 0 && archive.back()) return true;
      if (direction > 0 && archive.forward()) return true;
    }
    if (direction < 0 && home.back()) return true;
    if (direction > 0 && home.forward()) return true;
    if (!$("cloudContent")?.hidden && !$("driveSection")?.hidden && (direction < 0 ? drive.back() : drive.forward())) return true;
    if (!$("cloudContent")?.hidden && !$("dropboxSection")?.hidden && (direction < 0 ? dropbox.back() : dropbox.forward())) return true;
    if (!$("cloudContent")?.hidden && !$("githubSection")?.hidden && (direction < 0 ? github.back() : github.forward())) return true;
    if (!$("cloudContent")?.hidden && !$("webdavSection")?.hidden && (direction < 0 ? webdav.back() : webdav.forward())) return true;
    if (!$("cloudContent")?.hidden && !$("archiveSection")?.hidden && (direction < 0 ? archive.back() : archive.forward())) return true;
  }
  const stop = direction < 0 ? navHistory.back(currentStop()) : navHistory.forward(currentStop());
  if (stop) {
    navHistory.navigating = true;
    let pendingAsync = false;
    try {
      if (stop.view === "home") {
        showHome();
      } else if (stop.view === "doc") {
        const activeKey = docMember?.key || noteEntryKey || find.fingerprint || sideFp || "open";
        if (stop.member && stop.key && stop.key !== activeKey && (!doc && !sideView() || stop.member.key !== docMember?.key)) {
          pendingAsync = true;
          openMember(stop.member).then(() => {
            if (doc && Number.isInteger(stop.page)) jump(stop.page);
          }).catch((e) => status(e.message, true)).finally(() => {
            navHistory.navigating = false;
            syncHistoryNavButtons();
          });
        } else if (doc || sideView()) {
          showDocument();
          if (doc && Number.isInteger(stop.page) && stop.page !== page) jump(stop.page);
          if (doc && Number.isFinite(stop.scrollTop)) $("viewport").scrollTop = stop.scrollTop;
        }
      }
    } finally {
      if (!pendingAsync) {
        navHistory.navigating = false;
        syncHistoryNavButtons();
      }
    }
    return true;
  }
  if (direction < 0 && !home.visible && (doc || sideView())) return showHome(), syncHistoryNavButtons(), true;
  if (direction > 0 && home.visible && (doc || sideView())) return showDocument(), syncHistoryNavButtons(), true;
  return false;
}
function syncHistoryNavButtons() {
  const canBack = Boolean(navHistory.canBack || (!home?.visible && (doc || sideView())));
  const canForward = Boolean(navHistory.canForward || (home?.visible && (doc || sideView())));
  for (const id of ["htmlBack", "navBack", "textBack"]) {
    const el = $(id);
    if (el) el.disabled = !canBack;
  }
  for (const id of ["htmlForward", "navForward", "textForward"]) {
    const el = $(id);
    if (el) el.disabled = !canForward;
  }
}
for (const [id, dir] of [["htmlBack", -1], ["htmlForward", 1], ["navBack", -1], ["navForward", 1], ["textBack", -1], ["textForward", 1]]) {
  const el = $(id);
  if (el) el.onclick = () => { navigateHistory(dir, el); syncHistoryNavButtons(); };
}
for (const type of ["mousedown", "mouseup", "auxclick"]) {
  window.addEventListener(type, (e) => {
    const dir = mouseNavDirection(e);
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    if (type === "mouseup") { navigateHistory(dir, e.target); syncHistoryNavButtons(); }
  }, true);
}
$("driveOpen").onclick = () => {
  if ($("exportDialog")?.open) $("exportDialog").close();
  showHome();
  home.showCloudProvider?.("drive");
  $("driveSection").scrollIntoView({ behavior: "smooth", block: "start" });
};
if ($("dropboxOpen")) $("dropboxOpen").onclick = () => {
  if ($("exportDialog")?.open) $("exportDialog").close();
  showHome();
  home.showCloudProvider?.("dropbox");
  $("dropboxSection").scrollIntoView({ behavior: "smooth", block: "start" });
};
if ($("githubOpen")) $("githubOpen").onclick = () => {
  if ($("exportDialog")?.open) $("exportDialog").close();
  showHome();
  home.showCloudProvider?.("github");
  $("githubSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
};
if ($("webdavOpen")) $("webdavOpen").onclick = () => {
  if ($("exportDialog")?.open) $("exportDialog").close();
  showHome();
  home.showCloudProvider?.("webdav");
  $("webdavSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
};
function documentControls() {
  const open = !!doc;
  syncHistoryNavButtons();
  $("findOpen").disabled = !open && !textView.hasDocument;
  if ($("textIntoNote")) $("textIntoNote").hidden = !(textView.hasDocument && textView.diagram);
  if ($("textOpenRStudio")) $("textOpenRStudio").hidden = !(textView.hasDocument && isRScriptName(docMember?.name || textView.key || textView.name));
  officeButton();
  for (const id of ["save", "native", "nativeMarkdown", "exportProject", "shareNoteQr", "exportPdf", "printPages", "exportOdt", "exportImage", "importImage", "gotoPage", "ocrOpen", "zhPage", "insertBlank", "insertPdf", "extendNotebook", "insertHandwritten", "resizePage", "writingRoom", "resizeDrag", "changePageBg", "pagesChangeBg", "navPageBg", "tapeReveal", "tapeCover", "tapeNote"])
    if ($(id)) $(id).disabled = !open;
  if ($("navReloadPage")) $("navReloadPage").disabled = !(open || textView.hasDocument || htmlView.hasDocument);
  const markdownOdtName = markdownOfficeName();
  $("exportOdt").disabled = !(open || markdownOdtName);
  $("exportOdt").querySelector("small").textContent = markdownOdtName ? "Editable Markdown and equations" : "PDF Move Tool text blocks or visual pages";
  const canStylePdf = open || textView.hasDocument || htmlView.hasDocument;
  $("exportPdf").hidden = $("pdfWithMdOption").hidden = $("printPages").hidden = !open;
  $("exportMarkdownPdf").hidden = $("exportMarkdownPdf").disabled = $("pdfKeepSourceOption").hidden = !canStylePdf;
  $("printMarkdown").hidden = $("printMarkdown").disabled = $("printUpToLineRow").hidden = !canStylePdf;
  if ($("pdfStyleOption")) {
    $("pdfStyleOption").hidden = !canStylePdf;
    const source = doc || (textView.hasDocument ? textView.key : htmlView.name);
    if (source !== documentControls.styleSource) {
      $("pdfStylePreset").selectedIndex = 0;
      documentControls.styleSource = source;
    }
  }
  if ($("printReducedColorRow")) $("printReducedColorRow").hidden = !canStylePdf;
  if ($("printSelectParts")) $("printSelectParts").hidden = !canStylePdf;
  $("printDoc").disabled = !canStylePdf;
  $("exportPdfMenu").disabled = !canStylePdf;
  if ($("cloudSave")) $("cloudSave").disabled = !canStylePdf;
  for (const id of ["native", "nativeMarkdown"]) {
    $(id).dataset.title ??= $(id).title;
    $(id).disabled ||= !!doc?.canvas;
    $(id).title = doc?.canvas ? "An infinite canvas cannot be a .noteful file; export it as NoteComplete (.nfedit)" : $(id).dataset.title;
  }
  for (const id of ["insertPdf", "extendNotebook", "insertHandwritten", "studyExpandAi"]) if ($(id)) $(id).disabled ||= !!doc?.canvas;
  const insertLabel = [...$("insertBlank").childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
  if (insertLabel) insertLabel.textContent = doc?.canvas ? "Insert canvas" : "Insert blank page…";
  for (const id of ["studyCards", "studyQuiz", "studyCheck", "studyResume", "studyRetake", "studyExportQuiz", "exportStudy", "chatOpen", "chatToggle", "studyInstructions"])
    if ($(id)) $(id).disabled = !open && !studyText();
  const canViewHtml = open && !!doc?.has_exam;
  if ($("viewExamHtml")) {
    $("viewExamHtml").hidden = !canViewHtml;
    $("viewExamHtml").disabled = !canViewHtml;
  }
  if ($("navExamHtml")) {
    $("navExamHtml").hidden = !canViewHtml;
    $("navExamHtml").disabled = !canViewHtml;
  }
  const canViewTypst = open && !!doc?.has_typst;
  if ($("navTypstSource")) {
    $("navTypstSource").hidden = !canViewTypst;
    $("navTypstSource").disabled = !canViewTypst;
  }
  if ($("studyExpandAi")) $("studyExpandAi").disabled = !open || !!doc?.canvas;
  if ($("studyOpenDeck")) $("studyOpenDeck").disabled = false;
  if (!open) $("svg").disabled = true;
  syncPageMoveMenus();
  syncShowInFolder();
}
const proxies = [...document.querySelectorAll("#commandBar [data-proxy], #commandBar [data-proxy-tool]")];
function proxyTarget(item) {
  return item.dataset.proxy
    ? $(item.dataset.proxy)
    : document.querySelector(`button[data-tool="${item.dataset.proxyTool}"]`);
}
function syncMenus() {
  syncPageMoveMenus();
  syncShowInFolder();
  for (const item of proxies) {
    const target = proxyTarget(item);
    const inEditor = target?.closest("#editor");
    item.disabled = !target || target.disabled || target.hidden || (!!inEditor && (!doc || $("editor").hidden));
    if (item.dataset.proxyTool) item.setAttribute("aria-checked", String(target?.getAttribute("aria-pressed") === "true"));
  }
}
for (const item of proxies) item.onclick = () => proxyTarget(item)?.click();
$("exportOpen").addEventListener("click", () => syncMenus());
for (const menu of document.querySelectorAll("details.bar-menu")) {
  menu.addEventListener("toggle", () => menu.open && syncMenus());
  menu.querySelector("summary").addEventListener("pointerenter", () => {
    if (!menu.open && document.querySelector("details.bar-menu[open]")) menu.open = true;
  });
}
$("gotoPage").onclick = () => palette.open("page ");
document.addEventListener("copy", (event) => {
  const text = selectedText(window.getSelection()) || touchPdfSelect?.getSelection()?.text || "";
  if (!text) return;
  event.preventDefault();
  event.clipboardData.setData("text/plain", text);
  const count = text.trim().split(/\s+/).filter(Boolean).length;
  status(`Copied ${count} ${count === 1 ? "word" : "words"}.`);
});
function grabRect(g) {
  const [a, b] = [g.start, g.points.at(-1)];
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
}
let grabbed = null;
function showGrabMenu(p, rect, el) {
  clearGrab();
  const menu = $("grabMenu"), work = document.querySelector(".workspace");
  const target = grabbed = { page: p.index, rect, el };
  el.classList.add("grab-ready");
  menu.hidden = false;
  const toggle = $("grabZh");
  toggle.setAttribute("aria-expanded", "false");
  toggle.classList.remove("has-chinese");
  $("grabCopy")?.setAttribute("aria-expanded", "false");
  target.placePicker = (preferUp = false) => {
    target.preferUp = preferUp;
    const above = menu.offsetTop, below = work.clientHeight - above - menu.offsetHeight;
    // Keep room for a row of characters and the controls before switching sides.
    const minRoom = 144;
    const up = preferUp ? above >= minRoom || above > below : below < minRoom && above > below;
    menu.classList.toggle("zh-up", up);
    menu.style.setProperty("--zh-room", Math.max(0, (up ? above : below) - 14) + "px");
  };
  const position = () => {
    if (grabbed !== target || menu.hidden) return;
    const box = p.el.getBoundingClientRect(), bounds = work.getBoundingClientRect(), k = box.width / p.size[0];
    const top = box.top - bounds.top + rect[1] * k, below = top + rect[3] * k + 8;
    const y = below + menu.offsetHeight > bounds.height && top > menu.offsetHeight + 8 ? top - menu.offsetHeight - 8 : below;
    menu.style.left = `${Math.max(8, Math.min(bounds.width - menu.offsetWidth - 8, box.left - bounds.left + rect[0] * k))}px`;
    menu.style.top = `${Math.max(8, Math.min(bounds.height - menu.offsetHeight - 8, y))}px`;
    target.placePicker(target.preferUp);
  };
  position();
  target.observer = new ResizeObserver(position);
  target.observer.observe(work);
  target.observer.observe(menu);
  target.wordsDetails = typeof find.wordsInDetails === "function"
    ? find.wordsInDetails(p.index, rect).catch(() => ({ text: "", source: "" }))
    : find.wordsIn(p.index, rect).then(text => ({ text, source: text ? "PDF text" : "" })).catch(() => ({ text: "", source: "" }));
  target.words = target.wordsDetails.then(d => d.text);
  target.words.then(text => {
    if (grabbed !== target || target.picker || target.copyPanel || menu.hidden) return;
    if (hasHan(text) || extractPinyinTokens(text).isPinyin) {
      target.text = text;
      openChinesePicker(target, text);
    } else if (p.view?.pdf_background && (!text.trim() || chinesePages.has(p) || $("zhModeToggle")?.getAttribute("aria-pressed") === "true")) {
      target.timer = setTimeout(() => {
        if (grabbed === target && !menu.hidden && !target.picker && !target.copyPanel) openChinesePicker(target);
      }, 450);
    }
  });
}
function clearGrab() {
  grabbed?.observer?.disconnect();
  clearTimeout(grabbed?.timer);
  grabbed?.picker?.remove();
  grabbed?.copyController?.destroy?.();
  grabbed?.copyPanel?.remove();
  grabbed?.el.remove();
  grabbed = null;
  $("grabCopy")?.setAttribute("aria-expanded", "false");
  $("grabZh")?.setAttribute("aria-expanded", "false");
  $("grabMenu").hidden = true;
}
async function grabCanvas({ page: index, rect: [x, y, w, h] }, screenshot = false) {
  const [pw, ph] = panels[index].size;
  const width = screenshot ? Math.max(1, Math.floor(Math.min(4096, 4096 * pw / ph, Math.sqrt(12000000 * pw / ph)))) : 2200;
  const { canvas, scale } = await pageCanvas(index, width, { liftTape: !screenshot, exporting: screenshot });
  const crop = document.createElement("canvas");
  crop.width = Math.max(1, Math.round(w * scale));
  crop.height = Math.max(1, Math.round(h * scale));
  crop.getContext("2d").drawImage(canvas, x * scale, y * scale, crop.width, crop.height, 0, 0, crop.width, crop.height);
  canvas.width = canvas.height = 0;
  return crop;
}
async function grabImage() {
  return (await grabCanvas(grabbed)).toDataURL("image/jpeg", 0.88);
}
$("grabCopyImage").onclick = async () => {
  const target = grabbed;
  if (!target) return;
  try {
    const canvas = await grabCanvas(target, true);
    const size = `${canvas.width}×${canvas.height}`;
    let blob;
    try {
      blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error("Could not encode the screenshot.")), "image/png"));
    } finally { canvas.width = canvas.height = 0; }
    if (typeof target.text !== "string" && target.words) {
      const fromWords = await Promise.race([
        target.words.catch(() => ""),
        new Promise(resolve => setTimeout(() => resolve(""), 250)),
      ]);
      if (typeof fromWords === "string" && fromWords.trim()) target.text = fromWords;
    }
    const text = typeof target.text === "string" ? target.text : "";
    if (window.notecompleteClipboard?.writePng) {
      await window.notecompleteClipboard.writePng(new Uint8Array(await blob.arrayBuffer()), text);
    } else if (navigator.clipboard?.write && window.ClipboardItem) {
      const item = { "image/png": blob };
      if (text) item["text/plain"] = new Blob([text], { type: "text/plain" });
      await navigator.clipboard.write([new ClipboardItem(item)]);
    } else throw Error("Image clipboard access is unavailable in this browser.");
    if (grabbed === target) clearGrab();
    status(text ? `Screenshot ${size} and its text copied. Paste it anywhere.` : `Screenshot ${size} copied to the clipboard.`);
  } catch (error) { status(error.message, true); }
};
function grabItemElements(p, rect) {
  if (!p?.render || !p.el) return [];
  const [gx, gy, gw, gh] = rect;
  const pr = p.el.getBoundingClientRect();
  if (!pr.width || !pr.height) return [];
  const sx = p.size[0] / pr.width, sy = p.size[1] / pr.height;
  const seen = new Set(), out = [];
  for (const el of p.render.querySelectorAll("[data-item]")) {
    const id = el.getAttribute("data-item");
    if (!id || seen.has(id) || el.parentElement?.closest("[data-item]")) continue;
    const er = el.getBoundingClientRect();
    if (!er.width && !er.height) continue;
    const bx = (er.left - pr.left) * sx, by = (er.top - pr.top) * sy, bw = er.width * sx, bh = er.height * sy;
    if (Math.min(gx + gw, bx + bw) - Math.max(gx, bx) >= 0 && Math.min(gy + gh, by + bh) - Math.max(gy, by) >= 0) {
      seen.add(id);
      out.push(el);
    }
  }
  return out;
}
async function findItemsInGrab(p, rect) {
  if (!p?.render || !p.el) return [];
  const [gx, gy, gw, gh] = rect;
  const pr = p.el.getBoundingClientRect();
  if (!pr.width || !pr.height) return [];
  const sx = p.size[0] / pr.width, sy = p.size[1] / pr.height;
  const seen = new Set(), found = [];
  for (const el of p.render.querySelectorAll("[data-item]")) {
    const id = el.getAttribute("data-item");
    if (!id || seen.has(id) || el.parentElement?.closest("[data-item]")) continue;
    const er = el.getBoundingClientRect();
    if (!er.width && !er.height) continue;
    const box = { x: (er.left - pr.left) * sx, y: (er.top - pr.top) * sy, width: er.width * sx, height: er.height * sy };
    const overlapX = Math.min(gx + gw, box.x + box.width) - Math.max(gx, box.x);
    const overlapY = Math.min(gy + gh, box.y + box.height) - Math.max(gy, box.y);
    if (overlapX >= 0 && overlapY >= 0) { seen.add(id); found.push({ id, el, bbox: box }); }
  }
  const matches = [];
  for (const { id, el, bbox } of found) {
    try {
      const info = await call("selection", { page: p.index, itemId: id });
      if (info) matches.push({ ...info, el, bbox });
    } catch {}
  }
  return matches;
}
async function selectGrab(currentGrab = grabbed, offset = null) {
  if (!currentGrab) return;
  clearGrab();

  const p = panels[currentGrab.page], token = epoch;
  const [gx, gy, gw, gh] = currentGrab.rect;
  const moveSelection = async () => {
    const item = selection.item;
    if (!offset || !item || item.page !== currentGrab.page || !selection.editable()) return;
    await selection.commit({
      ...item.adjustment,
      translation: item.adjustment.translation.map((v, i) => v + offset[i]),
    });
  };

  if (tool !== "select") {
    const selectButton = document.querySelector('#toolbar [data-tool="select"]');
    selectButton?.click();
  }

  const members = await findItemsInGrab(p, currentGrab.rect);
  if (token !== epoch || tool !== "select") return;
  if (members.length > 0) {
    if (members.length === 1) {
      await selection.selectId(currentGrab.page, members[0].id);
      if (selection.item?.id !== members[0].id) return;
      if (!offset) status("Selected element. Drag to move, or drag handles to resize.");
    } else {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const m of members) {
        const b = m.bbox || m.bounds;
        if (b) {
          minX = Math.min(minX, b.x ?? b[0]);
          minY = Math.min(minY, b.y ?? b[1]);
          maxX = Math.max(maxX, (b.x ?? b[0]) + (b.width ?? b[2]));
          maxY = Math.max(maxY, (b.y ?? b[1]) + (b.height ?? b[3]));
        }
      }
      const bounds = isFinite(minX) ? [minX, minY, maxX - minX, maxY - minY] : currentGrab.rect;
      selection.selectGroup(currentGrab.page, members.map(({ el, ...m }) => m), bounds);
      if (!offset) status(`Selected ${members.length} elements as a group. Drag to move or resize.`);
    }
    if (token === epoch && tool === "select") await moveSelection();
    return;
  }

  try {
    status("Converting grab to editable selection…");
    const crop = await grabCanvas(currentGrab);
    if (token !== epoch || tool !== "select") return;
    const dataUrl = crop.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1];

    const image = {
      base64,
      mime: "image/png",
      bounds: [gx + (offset?.[0] ?? 0), gy + (offset?.[1] ?? 0), gw, gh],
      layer: activeLayer,
    };
    const result = await mutate("image", { page: currentGrab.page, image });
    if (token !== epoch) return;
    dirty = changed = true;
    revision++;
  projectModelController?.invalidate?.();
    p.edits = pageEdits(p) + 1;
    doc = result;
    updateTools(result);
    savedState();
    await renderPage(p, result);

    await selection.selectId(currentGrab.page, `image:${doc.edit_count - 1}`);
    status("Grab selected. Drag to move, or drag handles to resize.");
  } catch (err) {
    status("Could not select grab: " + err.message, true);
  }
}
$("grabSelect").onclick = () => selectGrab();
$("grabErase").onclick = async () => {
  if (!grabbed) return;
  const { page, rect } = grabbed;
  clearGrab();
  await action("erase", { page, ...regionSweep(rect) });
};
for (const [id, to] of [["grabFront", "front"], ["grabBack", "back"]]) $(id).onclick = async () => {
  if (!grabbed) return;
  const { page, rect } = grabbed;
  clearGrab();
  const ids = (await findItemsInGrab(panels[page], rect)).map((m) => m.id);
  if (!ids.length) return status("Nothing that can be moved there.", true);
  await action("restack", { page, ids, to });
};
function getGrabOcrLangs() {
  try {
    const saved = localStorage.getItem("notecomplete-ocr-languages");
    if (saved && saved.trim()) return saved.split(",").map(s => s.trim()).filter(Boolean).join("+");
  } catch {}
  return "eng";
}
async function openGrabCopyPanel(target) {
  const token = epoch;
  const root = document.createElement("section");
  root.id = "grabCopyPanel";
  root.className = "grab-ocr-panel";
  root.setAttribute("aria-label", "Copy or edit grabbed text");
  target.copyPanel = root;
  $("grabMenu").append(root);
  const alive = () => token === epoch && root.isConnected && grabbed === target;
  const closePanel = () => {
    if (grabbed === target && target.copyPanel) target.copyPanel.hidden = true;
    $("grabCopy")?.setAttribute("aria-expanded", "false");
    $("grabCopy")?.focus?.();
  };
  let initialText = typeof target.text === "string" ? target.text : "";
  let source = target.textSource || (initialText.trim() ? "Extracted" : "");
  if (!initialText.trim() && target.wordsDetails) {
    const details = await target.wordsDetails.catch(() => ({ text: "", source: "" }));
    if (!alive()) return;
    if (details?.text?.trim()) {
      initialText = details.text;
      source = details.source || "PDF text";
      target.text = initialText;
      target.textSource = source;
    }
  }
  try {
    const { buildGrabCopyPanel } = await import("./grab-ocr.js");
    if (!alive()) return;
    target.copyController = buildGrabCopyPanel(root, {
      initialText,
      source: source || "Region OCR",
      autoScan: !initialText.trim(),
      alive,
      close: closePanel,
      onChange: value => {
        target.text = value;
      },
      onStatus: (msg, isError) => status(msg, isError),
      scanRegion: async onProgress => {
        const { recognizeGrabRegion } = await import("./ocr.js");
        if (!alive()) return { text: "", confidence: 0, source: "Region OCR" };
        const canvas = await grabCanvas(target, false);
        try {
          const result = await recognizeGrabRegion(canvas, {
            langs: getGrabOcrLangs(),
            onProgress,
            alive,
          });
          if (alive() && result.text.trim()) {
            target.text = result.text;
            target.textSource = "Region OCR";
          }
          return { ...result, source: "Region OCR" };
        } finally {
          canvas.width = canvas.height = 0;
        }
      },
    });
    target.copyController.focus();
  } catch (err) {
    if (alive()) {
      closePanel();
      status(err?.message || "Could not open text workbench.", true);
    }
  }
}
$("grabCopy").onclick = event => {
  if (!grabbed) return;
  clearTimeout(grabbed.timer);
  const expanded = $("grabCopy").getAttribute("aria-expanded") !== "true" ||
    (event.shiftKey && !$("grabMenu").classList.contains("zh-up"));
  if (expanded) {
    if (grabbed.picker) grabbed.picker.hidden = true;
    $("grabZh").setAttribute("aria-expanded", "false");
    grabbed.placePicker(event.shiftKey);
  }
  $("grabCopy").setAttribute("aria-expanded", String(expanded));
  if (grabbed.copyPanel) {
    grabbed.copyPanel.hidden = !expanded;
    if (expanded) grabbed.copyController?.focus?.();
  } else if (expanded) {
    openGrabCopyPanel(grabbed);
  }
};
$("grabAttach").onclick = async () => {
  if (!grabbed) return;
  chat.attach(await grabImage(), `a region of page ${grabbed.page + 1}`);
  await chat.open();
  clearGrab();
};
$("grabAsk").onclick = async () => {
  if (!grabbed) return;
  chat.attach(await grabImage(), `a region of page ${grabbed.page + 1}`);
  await chat.open();
  $("chatInput").placeholder = "What would you like to know about this region?";
  $("chatInput").focus();
  clearGrab();
};
$("grabCancel").onclick = clearGrab;
const chinesePages = new WeakSet();
$("zhCompose").onclick = async () => {
  const { composeCharacter } = await import("./chinese/radicals.js");
  composeCharacter({
    lookup: text => zhLookUp(text),
    find: doc && !$("editor").hidden ? text => find.find(text) : null,
  });
};
$("zhDraw").onclick = async () => {
  const { drawCharacter } = await import("./chinese/handwrite.js");
  drawCharacter(char => zhLookUp(char));
};
$("zhPage").onclick = () => {
  const p = panels[page];
  if (!p) return;
  clearGrab();
  openChinesePicker({ page, rect: [0, 0, ...p.size], whole: true });
};
$("grabZh").onclick = event => {
  if (!grabbed) return;
  clearTimeout(grabbed.timer);
  const expanded = $("grabZh").getAttribute("aria-expanded") !== "true" ||
    (event.shiftKey && !$("grabMenu").classList.contains("zh-up"));
  if (expanded) {
    if (grabbed.copyPanel) grabbed.copyPanel.hidden = true;
    $("grabCopy").setAttribute("aria-expanded", "false");
  }
  grabbed.placePicker(expanded && event.shiftKey);
  $("grabZh").setAttribute("aria-expanded", String(expanded));
  if (grabbed.picker) grabbed.picker.hidden = !expanded;
  else openChinesePicker(grabbed);
};
async function openChinesePicker(target, text = "") {
  const p = panels[target.page], token = epoch;
  const root = document.createElement(target.whole ? "dialog" : "section");
  root.className = target.whole ? "ocr-dialog zh-pick" : "zh-pick";
  root.setAttribute("aria-label", "Chinese OCR and pinyin");
  target.picker = root;
  if (target.whole) {
    document.body.append(root);
    root.onclose = () => root.remove();
    root.showModal();
  } else {
    root.id = "grabZhPanel";
    root.hidden = $("grabZh").getAttribute("aria-expanded") !== "true";
    $("grabMenu").append(root);
  }
  const alive = () => token === epoch && root.isConnected && panels[target.page] === p;
  const close = () => target.whole ? root.close() : clearGrab();
  try {
    const { pickChinese, pdfCrop } = await import("./chinese/pick.js");
    if (!alive()) return;
    pickChinese(root, {
      text, whole: target.whole, alive, close,
      answer: value => {
        if (target.whole) close();
        howToAnswer(value);
      },
      translate: value => {
        if (target.whole) close();
        openTranslation(value);
      },
      capture: () => {
        const bg = p.view?.pdf_background;
        return bg && backgrounds?.document
          ? pdfCrop(backgrounds, bg, backgroundPlacement(bg, p.size), target.rect)
          : grabCanvas(target, true);
      },
      detected: value => {
        if (value) chinesePages.add(p);
        if (!target.whole) $("grabZh").classList.toggle("has-chinese", !!value);
        target.text = value;
      },
      show: (value, button, question) => {
        const rect = button.getBoundingClientRect();
        if (target.whole) close();
        showZhBar(value, rect, null, false, null, false, "", null, question);
      },
      draw: () => { close(); $("zhDraw").click(); },
      compose: () => { close(); $("zhCompose").click(); },
      add: value => {
        if (!alive()) return;
        close();
        const [x, y] = target.rect;
        textBox.placeText(p, [x + 5, y], value).catch(error => status(error.message, true));
      },
    });
  } catch (error) { if (alive()) { close(); status(error.message, true); } }
}
$("grabKeep").onclick = async () => {
  if (!grabbed) return;
  try {
    exerciseRefs.push({ name: `Snippet, page ${grabbed.page + 1}`, src: await grabImage(), kind: "image" });
    syncKeptRefsUi();
    status(`Kept for exercises (${exerciseRefs.length}) — open from ★ Kept in the top bar or Study → Kept for exercises…`);
    clearGrab();
  } catch (e) { status(e.message, true); }
};
let tapeAllLifted = false;
$("tapeReveal").onclick = () => { tapeAllLifted = true; setTapeMode("revealed"); };
$("tapeCover").onclick = () => { tapeAllLifted = false; setTapeMode("covered"); };
$("tapeNote").onclick = () => setTapeMode("note");
function setFindCollapsed(collapsed) {
  const bar = $("findBar"), btn = $("findCollapse");
  if (!bar || !btn) return;
  bar.classList.toggle("collapsed", collapsed);
  btn.setAttribute("aria-expanded", String(!collapsed));
  const label = collapsed ? "Expand find bar" : "Collapse find bar";
  btn.setAttribute("aria-label", label);
  btn.title = label;
}
$("findCollapse")?.addEventListener("click", () => {
  setFindCollapsed(!$("findBar").classList.contains("collapsed"));
});
$("findInput")?.addEventListener("focus", () => {
  if ($("findBar")?.classList.contains("collapsed")) setFindCollapsed(false);
});
$("findClose")?.addEventListener("click", () => setFindCollapsed(false));
$("findOpen").onclick = () => { showDocument(); if (!doc && textView.hasDocument) textFinder.open(); else { setFindCollapsed(false); find.open(); } };
$("findToggle").onclick = () => { if (!doc) return; showDocument(); if ($("findBar").hidden) { setFindCollapsed(false); find.open(); } else find.close(); };
$("textFindToggle").onclick = () => { if (!textView.hasDocument) return; if ($("textFindBar").hidden) textFinder.open(); else textFinder.close(); };
$("movePageUp").onclick = () => movePage(page, page - 1);
$("movePageDown").onclick = () => movePage(page, page + 1);
$("ocrOpen").onclick = () => find.openOcr(page);
function restructure(result, focus, message) {
  observer?.disconnect();
  keepObserver?.disconnect();
  visibleObserver?.disconnect();
  clearTimeout(preloadTimer);
  preloadTimer = 0;
  renderQueue.clear();
  mountedPages.clear();
  visiblePages.clear();
  thumbnailObserver?.disconnect();
  selection.clear();
  for (const p of panels) {
    p.token++;
    p.near = false;
    placeholder(p);
  }
  resetThumbnails();
  $("pages").replaceChildren();
  buildPages(result.page_sizes);
  $("pageNumber").dataset.max = String(result.pages);
  updateTools(result);
  layerPanel(result.layers);
  find.restructure();
  requestAnimationFrame(() => {
    jump(Math.max(0, Math.min(focus, result.pages - 1)));
    status(message || `${result.pages} pages. You can undo this change.`);
  });
}
const RESIZE_PRESETS = {
  right50: "Add space on the right (half width)", right100: "Add space on the right (full width)", below50: "Add space below (half height)",
  a4: PRESETS.a4.label, a4l: PRESETS.a4l.label, letter: PRESETS.letter.label, slide43: PRESETS.slide43.label, slide169: PRESETS.slide169.label,
  original: "Original size", custom: "Custom size",
};
for (const [value, label] of Object.entries(RESIZE_PRESETS)) $("resizePreset").add(new Option(label, value));
$("resizePreset").onchange = () => { $("resizeCustom").hidden = $("resizePreset").value !== "custom"; };
const mm = (units) => Math.round(unitsToMm(units));
function resizeTarget(view = panels[page]?.view) {
  const base = view?.base_size || view?.size;
  const preset = $("resizePreset").value;
  if (SPACE[preset]) return base.map((v, i) => v * SPACE[preset].grow[i]);
  if (preset === "original") return [...base];
  if (preset === "custom") return [Number($("resizeWidth").value), Number($("resizeHeight").value)].map(mmToUnits);
  return PRESETS[preset].mm.map(mmToUnits);
}
$("resizePage").onclick = () => {
  const view = panels[page]?.view;
  if (!doc || !view) return;
  $("resizeCurrent").textContent = `Page ${page + 1} is ${mm(view.size[0])} × ${mm(view.size[1])} mm.`;
  $("resizeWidth").value = mm(view.size[0]);
  $("resizeHeight").value = mm(view.size[1]);
  $("resizeFitRow").hidden = !view.pdf_background;
  $("resizeFit").checked = false;
  $("resizeCustom").hidden = $("resizePreset").value !== "custom";
  $("resizeDialog").showModal();
};
$("resizeCancel").onclick = () => $("resizeDialog").close();
let resizeMode = null;
function resizeFrame(p) {
  const frame = document.createElement("div");
  frame.className = "page-resize-frame";
  const label = document.createElement("div");
  label.className = "page-resize-label";
  const sizeBtn = document.createElement("button");
  sizeBtn.type = "button";
  sizeBtn.className = "page-resize-wr";
  sizeBtn.textContent = "Size…";
  sizeBtn.title = "Page size presets & exact dimensions";
  sizeBtn.onclick = () => {
    endResizeDrag();
    $("resizePage")?.click();
  };
  const wrBtn = document.createElement("button");
  wrBtn.type = "button";
  wrBtn.className = "page-resize-wr";
  wrBtn.textContent = "Writing room…";
  wrBtn.title = "Margins, Crop & Whitespace gaps";
  wrBtn.onclick = () => {
    endResizeDrag();
    $("writingRoom")?.click();
  };
  const done = document.createElement("button");
  done.type = "button";
  done.textContent = "Done";
  done.onclick = () => endResizeDrag();
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "page-resize-cancel";
  cancel.textContent = "×";
  cancel.title = "Cancel: put the page back to its size before resizing";
  cancel.setAttribute("aria-label", "Cancel resizing");
  cancel.onclick = () => cancelResizeDrag();
  const text = document.createElement("span");
  const show = (size, offset = [0, 0]) => {
    frame.style.left = `${(offset[0] / p.size[0]) * 100}%`;
    frame.style.top = `${(offset[1] / p.size[1]) * 100}%`;
    frame.style.width = `${(size[0] / p.size[0]) * 100}%`;
    frame.style.height = `${(size[1] / p.size[1]) * 100}%`;
    text.textContent = `${mm(size[0])} × ${mm(size[1])} mm`;
  };
  label.append(text, sizeBtn, wrBtn, done, cancel);
  frame.append(label);
  const HANDLE_TITLES = {
    n: "Drag top edge to expand top margin",
    s: "Drag bottom edge to change height",
    e: "Drag right edge to change width",
    w: "Drag left edge to expand left margin",
    nw: "Drag top-left corner to expand top & left margins",
    ne: "Drag top-right corner to resize top & right",
    sw: "Drag bottom-left corner to resize bottom & left",
    se: "Drag bottom-right corner to change size",
  };
  for (const edge of ["n", "s", "e", "w", "nw", "ne", "sw", "se"]) {
    const handle = document.createElement("div");
    handle.className = `page-resize-handle ${edge}`;
    handle.title = HANDLE_TITLES[edge];
    handle.onpointerdown = (e) => {
      if (e.button !== 0 || !doc || busy()) return;
      e.preventDefault();
      e.stopPropagation();
      handle.setPointerCapture(e.pointerId);
      const rect = p.el.getBoundingClientRect(), scale = rect.width / p.size[0];
      let size = [...p.size];
      let offset = [0, 0];
      let extraLeft = 0, extraTop = 0;
      handle.onpointermove = (m) => {
        const dx = edge.includes("e") ? (m.clientX - rect.right) / scale : 0;
        const dy = edge.includes("s") ? (m.clientY - rect.bottom) / scale : 0;
        extraLeft = edge.includes("w") ? Math.max(0, (rect.left - m.clientX) / scale) : 0;
        extraTop = edge.includes("n") ? Math.max(0, (rect.top - m.clientY) / scale) : 0;
        size = [
          Math.max(50, p.size[0] + dx + extraLeft),
          Math.max(50, p.size[1] + dy + extraTop),
        ];
        offset = [-extraLeft, -extraTop];
        show(size, offset);
      };
      handle.onpointerup = handle.onpointercancel = (u) => {
        handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
        if (u.type !== "pointerup") { show(p.size); return; }
        const addLeft = Math.round(extraLeft);
        const addTop = Math.round(extraTop);
        if (addLeft >= 1 || addTop >= 1) {
          const cur = wrStore.get(p.slot, p.size);
          const nextWr = normalizeTransform({
            ...cur,
            margins: {
              ...cur.margins,
              left: (cur.margins?.left || 0) + addLeft,
              top: (cur.margins?.top || 0) + addTop,
            },
          }, p.size);
          wrStore.set(p.slot, nextWr);
          saveWritingRoom();
          applyWritingRoomToPanel(p);
          resize();
        }
        const rightBottomSize = [
          Math.round(Math.max(50, size[0] - extraLeft)),
          Math.round(Math.max(50, size[1] - extraTop)),
        ];
        if ((edge.includes("e") || edge.includes("s")) && rightBottomSize.some((v, i) => Math.abs(v - p.size[i]) >= 1)) {
          if (resizeMode) resizeMode.steps++;
          action("resizePage", { page: p.index, size: rightBottomSize, focus: p.index });
        } else {
          show(p.size);
        }
      };
    };
    frame.append(handle);
  }
  show(p.size);
  return frame;
}
function startResizeDrag() {
  const p = panels[page];
  if (!doc || !p?.view) return;
  endResizeDrag();
  resizeMode = { page, steps: 0, edits: doc.edit_count, size: [...p.view.size] };
  p.el.append(resizeFrame(p));
  status("Drag the right or bottom border of the page. Done or Esc to finish, × to cancel.");
}
function endResizeDrag() {
  if (!resizeMode) return;
  resizeMode = null;
  for (const frame of document.querySelectorAll(".page-resize-frame")) frame.remove();
}
async function cancelResizeDrag() {
  const mode = resizeMode;
  endResizeDrag();
  if (!mode?.steps || !doc) return;
  if (doc.edit_count === mode.edits + mode.steps) {
    for (let k = 0; k < mode.steps && doc?.can_undo; k++) await action("undo");
  } else {
    const view = panels[mode.page]?.view;
    if (view && view.size.some((v, i) => v !== mode.size[i])) await action("resizePage", { page: mode.page, size: mode.size, focus: mode.page });
  }
}
$("resizeDrag").onclick = startResizeDrag;
$("resizeDragInstead").onclick = () => { $("resizeDialog").close(); startResizeDrag(); };
function resizeChoice(view) {
  const size = $("resizePreset").value === "original" ? resizeTarget(view) : resizeTarget(view).map((v) => Math.round(v));
  if (!view || size.some((v) => !Number.isFinite(v) || v < 10)) return null;
  let pdfRect;
  if (view.pdf_background && $("resizeFit").checked) {
    const [, , w, h] = view.pdf_background.rect, scale = Math.min(size[0] / w, size[1] / h);
    pdfRect = [(size[0] - w * scale) / 2, (size[1] - h * scale) / 2, w * scale, h * scale];
  }
  return { size, pdfRect };
}
$("resizeConfirm").onclick = () => {
  const choice = resizeChoice(panels[page]?.view);
  if (!choice) return status("Choose a valid size.", true);
  $("resizeDialog").close();
  action("resizePage", { page, ...choice, focus: page });
};
$("resizeAll").onclick = async () => {
  if (!doc || busy()) return;
  const count = doc.pages;
  $("resizeDialog").close();
  status(`Resizing ${count} pages…`);
  const pages = [];
  for (let i = 0; i < count; i++) {
    const view = await call("view", { page: i });
    const choice = resizeChoice(view);
    if (!choice) return status(`Page ${i + 1} cannot take that size. Choose another.`, true);
    if (choice.size[0] !== view.size[0] || choice.size[1] !== view.size[1] || choice.pdfRect) pages.push({ page: i, ...choice });
  }
  if (!pages.length) return status("Every page already has that size.");
  action("resizePages", { pages, focus: page });
};

function panelSlot(p) {
  return p?.view?.slot ?? p?.slot ?? p?.index ?? 0;
}

function pageTransform(p) {
  if (!p) return null;
  const slot = panelSlot(p);
  if (!writingRoom.has(slot)) return null;
  return writingRoom.get(slot, p.size);
}

function displaySizeFor(p) {
  const t = pageTransform(p);
  return t ? transformedPageSize(t) : p.size;
}

function writingRoomKey(fp = find?.fingerprint) {
  return fp ? `writing-room:${fp}` : "";
}

async function saveWritingRoom() {
  const key = writingRoomKey();
  if (!key) return;
  await library.store.set("settings", key, writingRoom.serialize()).catch(() => {});
}

async function loadWritingRoom(fp) {
  writingRoom.clear();
  readingViews?.reset();
  navigationTools?.reset();
  wrUndoTimeline.length = 0;
  wrRedoTimeline.length = 0;
  const key = writingRoomKey(fp);
  if (!key) return;
  const saved = await library.store.get("settings", key).catch(() => null);
  if (saved) writingRoom.deserialize(saved);
  for (const p of panels) {
    if (pageTransform(p)) applyWritingRoomToPanel(p);
  }
  if (writingRoom.changedSlots().length) resize();
}

function applyWritingRoomToPanel(p) {
  if (!p?.el) return;
  const t = pageTransform(p);
  const render = p.render;
  if (!t || isIdentityTransform(t)) {
    p.el.classList.remove("wr-active");
    delete p.el.dataset.wrScale;
    p.el.style.aspectRatio = p.size.join("/");
    render?.querySelector(":scope > .wr-slices")?.remove();
    const rawRaster = render?.querySelector(rasterSelector);
    if (rawRaster) rawRaster.style.display = "";
    const svg = render?.querySelector(":scope > svg");
    if (svg) {
      svg.setAttribute("viewBox", `0 0 ${p.size.join(" ")}`);
      svg.style.clipPath = "";
      for (const item of svg.querySelectorAll("[data-wr-shift]")) {
        const orig = item.dataset.wrOrigTransform || "";
        if (orig) item.setAttribute("transform", orig);
        else item.removeAttribute("transform");
        delete item.dataset.wrShift;
        delete item.dataset.wrOrigTransform;
      }
    }
    p.overlay?.setAttribute("viewBox", `0 0 ${p.size.join(" ")}`);
    find.paint(p);
    if (p.view && p.near) find.selectable(p, { immediate: true });
    return;
  }

  const [dw, dh] = transformedPageSize(t);
  const [cx, cy, cw, ch] = t.crop || [0, 0, p.size[0], p.size[1]];
  p.el.classList.add("wr-active");
  p.el.dataset.wrScale = effectiveScaleMode(t);
  p.el.style.aspectRatio = `${dw}/${dh}`;

  if (render) {
    render.querySelector(":scope > .wr-slices")?.remove();
    const rawRaster = render.querySelector(rasterSelector);
    const bg = p.view?.pdf_background;
    const slicesHost = document.createElement("div");
    slicesHost.className = "wr-slices";

    if (rawRaster && bg) {
      rawRaster.style.display = "none";
      const place = backgroundPlacement(bg, p.size);
      const slices = pdfSlices(t, place);
      for (const { srcRect, dstRect } of slices) {
        const sliceEl = document.createElement("div");
        sliceEl.className = "wr-slice";
        Object.assign(sliceEl.style, {
          left: `${(dstRect[0] / dw) * 100}%`,
          top: `${(dstRect[1] / dh) * 100}%`,
          width: `${(dstRect[2] / dw) * 100}%`,
          height: `${(dstRect[3] / dh) * 100}%`,
        });
        let media;
        if (rawRaster.localName === "img") {
          media = document.createElement("img");
          media.src = rawRaster.getAttribute("src") || "";
          media.alt = "";
          media.draggable = false;
        } else {
          media = copyCanvas(rawRaster);
        }
        Object.assign(media.style, {
          left: `${((place.x - srcRect[0]) / srcRect[2]) * 100}%`,
          top: `${((place.y - srcRect[1]) / srcRect[3]) * 100}%`,
          width: `${(place.width / srcRect[2]) * 100}%`,
          height: `${(place.height / srcRect[3]) * 100}%`,
        });
        sliceEl.append(media);
        slicesHost.append(sliceEl);
      }
    }

    // Subtle visual bands for inserted vertical whitespace gaps.
    const activeGapList = t.gaps.filter((g) => g.height > 0 && g.sourceY >= cy && g.sourceY <= cy + ch);
    let accGap = 0;
    for (const g of activeGapList) {
      const topY = t.margins.top + (g.sourceY - cy) + accGap;
      const band = document.createElement("div");
      band.className = "wr-gap-band";
      Object.assign(band.style, {
        top: `${(topY / dh) * 100}%`,
        height: `${(g.height / dh) * 100}%`,
      });
      slicesHost.append(band);
      accGap += g.height;
    }

    render.prepend(slicesHost);

    const svg = render.querySelector(":scope > svg");
    const vb = `${cx - t.margins.left} ${cy - t.margins.top} ${dw} ${dh}`;
    if (svg) {
      svg.setAttribute("viewBox", vb);
      if (t.crop) {
        const topPct = (t.margins.top / dh) * 100;
        const rightPct = (t.margins.right / dw) * 100;
        const bottomPct = (t.margins.bottom / dh) * 100;
        const leftPct = (t.margins.left / dw) * 100;
        svg.style.clipPath = `inset(${topPct}% ${rightPct}% ${bottomPct}% ${leftPct}%)`;
      } else {
        svg.style.clipPath = "";
      }
      // Shift ink items below inserted vertical gaps so ink aligns with sliced PDF.
      for (const item of svg.querySelectorAll("[data-item]")) {
        if (item.dataset.wrShift !== undefined) {
          const orig = item.dataset.wrOrigTransform || "";
          if (orig) item.setAttribute("transform", orig);
          else item.removeAttribute("transform");
          delete item.dataset.wrShift;
          delete item.dataset.wrOrigTransform;
        }
        if (!activeGapList.length) continue;
        try {
          const bbox = item.getBBox?.();
          if (!bbox) continue;
          const midY = bbox.y + bbox.height / 2;
          let shift = 0;
          for (const g of activeGapList) {
            if (g.sourceY <= midY) shift += g.height;
          }
          if (shift > 0) {
            const orig = item.getAttribute("transform") || "";
            item.dataset.wrOrigTransform = orig;
            item.dataset.wrShift = String(shift);
            item.setAttribute("transform", orig ? `translate(0 ${shift}) ${orig}` : `translate(0 ${shift})`);
          }
        } catch {
          // Non-rendered SVG nodes may throw in getBBox; ignore safely.
        }
      }
    }
    p.overlay?.setAttribute("viewBox", vb);
  }

  find.paint(p);
  if (p.view && p.near) find.selectable(p, { immediate: true });
}

function refreshWritingRoomPanels(targetPanels = panels) {
  for (const p of targetPanels) applyWritingRoomToPanel(p);
  resize();
  if (doc) updateTools(null, { light: true });
  if ($("writingRoomDialog")?.open) syncWritingRoomDialog();
}

function commitWritingRoom(mutator, message) {
  mutator();
  wrUndoTimeline.push("wr");
  wrRedoTimeline.length = 0;
  saveWritingRoom();
  refreshWritingRoomPanels();
  if (message) status(message);
}

function undoWritingRoom() {
  if (!writingRoom.undo()) return false;
  if (wrUndoTimeline.at(-1) === "wr") wrUndoTimeline.pop();
  wrRedoTimeline.push("wr");
  saveWritingRoom();
  refreshWritingRoomPanels();
  status("Writing room change undone.");
  return true;
}

function redoWritingRoom() {
  if (!writingRoom.redo()) return false;
  if (wrRedoTimeline.at(-1) === "wr") wrRedoTimeline.pop();
  wrUndoTimeline.push("wr");
  saveWritingRoom();
  refreshWritingRoomPanels();
  status("Writing room change redone.");
  return true;
}

function endSplitPreview() {
  if (!splitPreview) return;
  splitPreview.overlay?.remove();
  document.removeEventListener("keydown", splitPreview.onKey, true);
  splitPreview = null;
}

async function startSplitPreview(p, gapHeightUnits) {
  if (!p?.el || !p.view) return;
  endSplitPreview();
  const slot = panelSlot(p);
  const current = writingRoom.get(slot, p.size);
  let bands = [];
  try {
    const rendered = await pageCanvas(p.index, 600);
    if (rendered?.canvas) {
      const ctx = rendered.canvas.getContext("2d");
      const img = ctx.getImageData(0, 0, rendered.canvas.width, rendered.canvas.height);
      bands = detectWhitespaceGaps(img.data, img.width, img.height, { sourceHeight: p.size[1] });
      rendered.canvas.width = rendered.canvas.height = 0;
    }
  } catch {
    bands = [];
  }

  const overlay = document.createElement("div");
  overlay.className = "wr-split-overlay";
  overlay.setAttribute("role", "application");
  overlay.setAttribute("aria-label", "Click on the page to insert a vertical whitespace gap. Press Escape to cancel.");
  const guide = document.createElement("div");
  guide.className = "wr-split-guide";
  const tag = document.createElement("span");
  tag.className = "wr-split-tag";
  tag.textContent = "Move to choose split · Click to insert gap · Esc to cancel";
  guide.append(tag);
  overlay.append(guide);
  p.el.append(overlay);

  let latestSourceY = p.size[1] / 2;
  const updateGuide = (clientY) => {
    const r = p.el.getBoundingClientRect();
    const [dw, dh] = displaySizeFor(p);
    const dy = Math.max(0, Math.min(dh, ((clientY - r.top) / r.height) * dh));
    const sp = displayToSourcePoint(current, [dw / 2, dy]);
    const snapped = snapSplitY(sp.y, bands, 36);
    latestSourceY = Math.max(0, Math.min(p.size[1], snapped.y));
    const [, displayY] = sourceToDisplayPoint(current, [0, latestSourceY]);
    guide.style.top = `${(displayY / dh) * 100}%`;
    guide.classList.toggle("snapped", snapped.snapped);
    tag.textContent = snapped.snapped
      ? `Snapped to whitespace (${Math.round(unitsToMm(latestSourceY))} mm) · Click to insert +${Math.round(unitsToMm(gapHeightUnits))} mm gap`
      : `Split at ${Math.round(unitsToMm(latestSourceY))} mm · Click to insert +${Math.round(unitsToMm(gapHeightUnits))} mm gap`;
  };

  overlay.onpointermove = (e) => updateGuide(e.clientY);
  overlay.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    updateGuide(e.clientY);
    const splitY = latestSourceY;
    endSplitPreview();
    const next = normalizeTransform({
      ...current,
      gaps: [...current.gaps, { id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, sourceY: splitY, height: gapHeightUnits }],
    }, p.size);
    commitWritingRoom(() => writingRoom.set(slot, next), `Inserted ${Math.round(unitsToMm(gapHeightUnits))} mm vertical gap on page ${p.index + 1}.`);
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      endSplitPreview();
      status("Split at whitespace cancelled.");
    }
  };
  document.addEventListener("keydown", onKey, true);
  splitPreview = { overlay, onKey };
  status("Move across the page to preview whitespace snap, click to insert gap, or press Esc to cancel.");
}

function collectInkBoundsFromView(view) {
  const boxes = [];
  for (const t of view.texts || []) if (Array.isArray(t.bounds) && t.bounds.length === 4) boxes.push(t.bounds);
  for (const s of view.shapes || []) if (Array.isArray(s.bounds) && s.bounds.length === 4) boxes.push(s.bounds);
  for (const w of view.ink_text || []) if (Array.isArray(w.bounds) && w.bounds.length === 4) boxes.push(w.bounds);
  for (const tp of view.tapes || []) if (Array.isArray(tp.bounds) && tp.bounds.length === 4) boxes.push(tp.bounds);
  if (typeof view.svg === "string" && view.svg.includes("data-item=")) {
    const holder = document.createElement("div");
    holder.style.cssText = "position:fixed;left:-99999px;top:-99999px;visibility:hidden;pointer-events:none";
    holder.innerHTML = view.svg;
    document.body.append(holder);
    try {
      for (const el of holder.querySelectorAll("[data-item]")) {
        try {
          const b = el.getBBox?.();
          if (b && b.width > 0 && b.height > 0) boxes.push([b.x, b.y, b.width, b.height]);
        } catch {}
      }
    } finally {
      holder.remove();
    }
  }
  return boxes;
}

async function runSmartCrop(indices) {
  if (!doc || !indices.length) return;
  const statusEl = $("wrStatus");
  if (statusEl) statusEl.textContent = indices.length > 1 ? `Analyzing ${indices.length} pages for smart crop…` : "Analyzing page for smart crop…";
  const pageData = [];
  for (const idx of indices) {
    const view = await call("view", { page: idx });
    const slot = view.slot ?? idx;
    const inkBounds = collectInkBoundsFromView(view);
    let rgba = null;
    let width = 0;
    let height = 0;
    try {
      // Render source page (temporarily bypassing active transform via source wrapper)
      const srcWrapper = { view: async () => view, backgrounds };
      const rendered = await pageCanvas(idx, 500, {}, srcWrapper);
      if (rendered?.canvas) {
        width = rendered.canvas.width;
        height = rendered.canvas.height;
        rgba = rendered.canvas.getContext("2d").getImageData(0, 0, width, height).data;
        rendered.canvas.width = rendered.canvas.height = 0;
      }
    } catch {}
    pageData.push({ slot, rgba, width, height, inkBounds, sourceSize: view.size });
  }

  const results = indices.length === 1
    ? [{ slot: pageData[0].slot, crop: computeSmartCrop(pageData[0].rgba, pageData[0].width, pageData[0].height, pageData[0].inkBounds, pageData[0].sourceSize) }]
    : computeBatchSmartCrop(pageData, { uniform: false });

  const entries = results.map((res, i) => {
    const srcSize = pageData[i].sourceSize;
    const cur = writingRoom.get(res.slot, srcSize);
    return { slot: res.slot, transform: normalizeTransform({ ...cur, crop: res.crop }, srcSize) };
  });

  commitWritingRoom(
    () => writingRoom.setBatch(entries),
    indices.length === 1
      ? `Smart crop applied to page ${indices[0] + 1} (marginal ink preserved).`
      : `Smart crop applied to ${indices.length} pages (marginal ink preserved).`,
  );
  if (statusEl) statusEl.textContent = indices.length === 1 ? "Smart crop applied (marginal ink preserved)." : `Smart crop applied to ${indices.length} pages.`;
}

function setWritingRoomTab(tab) {
  for (const btn of document.querySelectorAll("#writingRoomDialog [data-wr-tab]")) {
    const active = btn.dataset.wrTab === tab;
    btn.setAttribute("aria-selected", String(active));
  }
  for (const panel of document.querySelectorAll("#writingRoomDialog [data-wr-panel]")) {
    panel.hidden = panel.dataset.wrPanel !== tab;
  }
}

function syncWritingRoomDialog() {
  const p = panels[page];
  if (!p) return;
  const slot = panelSlot(p);
  const t = writingRoom.get(slot, p.size);
  const [sw, sh] = p.size;
  const [dw, dh] = transformedPageSize(t);
  $("wrPageInfo").textContent = `Page ${page + 1}: ${mm(sw)} × ${mm(sh)} mm → ${mm(dw)} × ${mm(dh)} mm`;
  $("wrMarginTop").value = Math.round(unitsToMm(t.margins.top));
  $("wrMarginRight").value = Math.round(unitsToMm(t.margins.right));
  $("wrMarginBottom").value = Math.round(unitsToMm(t.margins.bottom));
  $("wrMarginLeft").value = Math.round(unitsToMm(t.margins.left));

  const [cx, cy, cw, ch] = t.crop || [0, 0, sw, sh];
  $("wrCropTop").value = Math.round(unitsToMm(cy));
  $("wrCropLeft").value = Math.round(unitsToMm(cx));
  $("wrCropRight").value = Math.round(unitsToMm(Math.max(0, sw - (cx + cw))));
  $("wrCropBottom").value = Math.round(unitsToMm(Math.max(0, sh - (cy + ch))));

  const list = $("wrGapList");
  if (!t.gaps.length) {
    list.innerHTML = `<div class="wr-gap-empty">No vertical gaps on this page yet.</div>`;
  } else {
    list.replaceChildren(...t.gaps.map((g, idx) => {
      const row = document.createElement("div");
      row.className = "wr-gap-row";
      const label = document.createElement("span");
      label.textContent = `Gap ${idx + 1}: at ${Math.round(unitsToMm(g.sourceY))} mm (+${Math.round(unitsToMm(g.height))} mm)`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.onclick = () => {
        const next = normalizeTransform({ ...t, gaps: t.gaps.filter((x) => x.id !== g.id) }, p.size);
        commitWritingRoom(() => writingRoom.set(slot, next), "Removed vertical gap.");
      };
      row.append(label, remove);
      return row;
    }));
  }
  if ($("wrScaleMode")) $("wrScaleMode").value = t.scaleMode || "auto";
  $("wrUndo").disabled = !writingRoom.canUndo();
}

if ($("writingRoom")) {
  $("writingRoom").onclick = () => {
    const p = panels[page];
    if (!doc || !p) return;
    endSplitPreview();
    $("wrStatus").textContent = "";
    syncWritingRoomDialog();
    $("writingRoomDialog").showModal();
  };
}
for (const tabBtn of document.querySelectorAll("#writingRoomDialog [data-wr-tab]")) {
  tabBtn.onclick = () => setWritingRoomTab(tabBtn.dataset.wrTab);
}
for (const presetBtn of document.querySelectorAll("#writingRoomDialog [data-wr-margin-preset]")) {
  presetBtn.onclick = () => {
    const preset = presetBtn.dataset.wrMarginPreset;
    const map = {
      cornell: { top: 0, right: 65, bottom: 0, left: 0 },
      "wide-bottom": { top: 0, right: 0, bottom: 80, left: 0 },
      balanced: { top: 20, right: 25, bottom: 25, left: 25 },
      reset: { top: 0, right: 0, bottom: 0, left: 0 },
    }[preset];
    if (!map) return;
    $("wrMarginTop").value = map.top;
    $("wrMarginRight").value = map.right;
    $("wrMarginBottom").value = map.bottom;
    $("wrMarginLeft").value = map.left;
  };
}
function readMarginInputs() {
  return {
    top: mmToUnits(Math.max(0, Number($("wrMarginTop").value) || 0)),
    right: mmToUnits(Math.max(0, Number($("wrMarginRight").value) || 0)),
    bottom: mmToUnits(Math.max(0, Number($("wrMarginBottom").value) || 0)),
    left: mmToUnits(Math.max(0, Number($("wrMarginLeft").value) || 0)),
  };
}
if ($("wrMarginsApplyPage")) {
  $("wrMarginsApplyPage").onclick = () => {
    const p = panels[page];
    if (!p) return;
    const slot = panelSlot(p);
    const cur = writingRoom.get(slot, p.size);
    const scaleMode = $("wrScaleMode")?.value || cur.scaleMode || "auto";
    const next = normalizeTransform({ ...cur, margins: readMarginInputs(), scaleMode }, p.size);
    commitWritingRoom(() => writingRoom.set(slot, next), `Margins updated on page ${page + 1}.`);
    $("wrStatus").textContent = `Margins applied to page ${page + 1}.`;
  };
}
if ($("wrMarginsApplyAll")) {
  $("wrMarginsApplyAll").onclick = () => {
    if (!panels.length) return;
    const margins = readMarginInputs();
    const entries = panels.map((p) => {
      const slot = panelSlot(p);
      const cur = writingRoom.get(slot, p.size);
      const scaleMode = $("wrScaleMode")?.value || cur.scaleMode || "auto";
      return { slot, transform: normalizeTransform({ ...cur, margins, scaleMode }, p.size) };
    });
    commitWritingRoom(() => writingRoom.setBatch(entries), `Margins updated on all ${panels.length} pages.`);
    $("wrStatus").textContent = `Margins applied to all ${panels.length} pages.`;
  };
}
if ($("wrScaleMode")) {
  $("wrScaleMode").onchange = () => {
    const p = panels[page];
    if (!p) return;
    const slot = panelSlot(p);
    const cur = writingRoom.get(slot, p.size);
    const scaleMode = $("wrScaleMode").value;
    const next = normalizeTransform({ ...cur, scaleMode }, p.size);
    if (!isIdentityTransform(next)) {
      commitWritingRoom(() => writingRoom.set(slot, next), `Writing room scale set to ${scaleMode}.`);
    }
    $("wrStatus").textContent = scaleMode === "expand"
      ? "Scale: Expand sheet (keeps content 1:1)."
      : scaleMode === "fit"
        ? "Scale: Fit to view."
        : "Scale: Auto (expands for margins/gaps, fits for crop).";
  };
}
if ($("wrCropApply")) {
  $("wrCropApply").onclick = () => {
    const p = panels[page];
    if (!p) return;
    const [sw, sh] = p.size;
    const top = mmToUnits(Math.max(0, Number($("wrCropTop").value) || 0));
    const right = mmToUnits(Math.max(0, Number($("wrCropRight").value) || 0));
    const bottom = mmToUnits(Math.max(0, Number($("wrCropBottom").value) || 0));
    const left = mmToUnits(Math.max(0, Number($("wrCropLeft").value) || 0));
    const cw = sw - left - right;
    const ch = sh - top - bottom;
    if (cw < 20 || ch < 20) {
      $("wrStatus").textContent = "Crop box is too small — reduce crop insets.";
      return;
    }
    const slot = panelSlot(p);
    const cur = writingRoom.get(slot, p.size);
    const scaleMode = $("wrScaleMode")?.value || cur.scaleMode || "auto";
    const crop = top === 0 && right === 0 && bottom === 0 && left === 0 ? null : [left, top, cw, ch];
    const next = normalizeTransform({ ...cur, crop, scaleMode }, p.size);
    commitWritingRoom(() => writingRoom.set(slot, next), `Crop updated on page ${page + 1}.`);
    $("wrStatus").textContent = `Crop applied to page ${page + 1}.`;
  };
}
if ($("wrCropReset")) {
  $("wrCropReset").onclick = () => {
    const p = panels[page];
    if (!p) return;
    const slot = panelSlot(p);
    const cur = writingRoom.get(slot, p.size);
    const next = normalizeTransform({ ...cur, crop: null }, p.size);
    commitWritingRoom(() => writingRoom.set(slot, next), `Crop reset on page ${page + 1}.`);
    $("wrStatus").textContent = "Crop reset.";
  };
}
if ($("wrSmartCropPage")) {
  $("wrSmartCropPage").onclick = () => runSmartCrop([page]);
}
if ($("wrSmartCropAll")) {
  $("wrSmartCropAll").onclick = () => {
    if (!doc) return;
    runSmartCrop(Array.from({ length: doc.pages }, (_, i) => i));
  };
}
if ($("wrStartSplit")) {
  $("wrStartSplit").onclick = () => {
    const p = panels[page];
    if (!p) return;
    const gapMm = Math.max(5, Math.min(300, Number($("wrGapHeight").value) || 40));
    $("writingRoomDialog").close();
    startSplitPreview(p, mmToUnits(gapMm));
  };
}
if ($("wrGapsReset")) {
  $("wrGapsReset").onclick = () => {
    const p = panels[page];
    if (!p) return;
    const slot = panelSlot(p);
    const cur = writingRoom.get(slot, p.size);
    const next = normalizeTransform({ ...cur, gaps: [] }, p.size);
    commitWritingRoom(() => writingRoom.set(slot, next), `Vertical gaps cleared on page ${page + 1}.`);
    $("wrStatus").textContent = "Vertical gaps cleared.";
  };
}
if ($("wrUndo")) {
  $("wrUndo").onclick = () => {
    if (undoWritingRoom()) $("wrStatus").textContent = "Undid last writing room change.";
  };
}
if ($("wrResetPage")) {
  $("wrResetPage").onclick = () => {
    const p = panels[page];
    if (!p) return;
    const slot = panelSlot(p);
    commitWritingRoom(() => writingRoom.reset(slot), `Writing room reset on page ${page + 1}.`);
    $("wrStatus").textContent = `Page ${page + 1} restored to original.`;
  };
}
if ($("wrDone")) {
  $("wrDone").onclick = () => $("writingRoomDialog").close();
}
const { openPageBackground, appendPdf, openDocumentImport } = pageDialogs({
  $,
  action,
  busy,
  call,
  status,
  app: {
    get backgrounds() { return backgrounds; },
    get doc() { return doc; },
    get page() { return page; },
    get panels() { return panels; },
  },
});
sendInbox = sendIn({
  getDoc: () => doc,
  getTitle: () => $("title").textContent,
  getPath: () => notePath,
  library,
  importImages: (files) => importImages(files),
  appendPdf,
  notes: notesApi,
  status,
  ready: async () => { while (busy()) await new Promise((r) => setTimeout(r, 100)); },
});
sendInbox.publish();
sendInbox.publishRecent();
{
  const insertBlankPages = $("insertBlank").onclick;
  $("insertBlank").onclick = async () => {
    if (!doc?.canvas) return insertBlankPages?.();
    await addBlankPage(page);
    status("Canvas added after this one. You can undo this change.");
  };
}
let projectModelPrefabs = [];
let projectModelCache = buildProjectModel([]);
let projectModelRev = -1;
let projectModelRefreshTimer = 0;
let editPrefabByPartRef = null;
let replacePrefabSpecRef = null;
async function scanNotePrefabs() {
  if (!doc || !panels.length) return [];
  const pages = [];
  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const v = p?.view || await call("view", { page: i }).catch(() => null);
    if (v?.parts?.length) pages.push({ pageIndex: i, parts: v.parts });
  }
  return extractPrefabsFromPages(pages);
}
async function refreshProjectModel(force = false) {
  const panel = $("modelExplorerPanel");
  if (!doc) {
    projectModelPrefabs = [];
    projectModelCache = buildProjectModel([]);
    projectModelRev = -1;
    modelExplorer?.update(projectModelCache);
    return projectModelCache;
  }
  if (!force && projectModelRev === revision) return projectModelCache;
  const rev = revision, token = epoch;
  const prefabs = await scanNotePrefabs();
  if (token !== epoch) return projectModelCache;
  projectModelPrefabs = prefabs;
  projectModelCache = buildProjectModel(prefabs);
  projectModelRev = rev;
  if (panel && !panel.hidden) modelExplorer?.update(projectModelCache);
  return projectModelCache;
}
function setModelExplorerOpen(open) {
  const panel = $("modelExplorerPanel");
  const toggle = $("modelExplorerToggle");
  if (!panel) return;
  panel.hidden = !open;
  if (toggle) toggle.setAttribute("aria-checked", String(open));
  if (open) refreshProjectModel(true);
}
async function jumpToProjectOccurrence(occ) {
  if (!occ || !doc) return;
  if (Number.isInteger(occ.pageIndex) && occ.pageIndex >= 0 && occ.pageIndex < panels.length) {
    jump(occ.pageIndex);
  }
  if (occ.partId && editPrefabByPartRef) {
    await editPrefabByPartRef(occ.pageIndex, occ.partId, { focusElementId: occ.elementId || null });
  }
}
async function applyProjectRename(modelId, newName, { excludePartId = null, onlyDiagramKey = null } = {}) {
  await refreshProjectModel();
  const plan = planRename(projectModelPrefabs, projectModelCache, modelId, newName, { onlyDiagramKey });
  const updates = excludePartId ? plan.updates.filter((u) => u.partId !== excludePartId) : plan.updates;
  if (!updates.length || !replacePrefabSpecRef) return 0;
  let count = 0;
  for (const u of updates) {
    const ok = await replacePrefabSpecRef(u.pageIndex, u.partId, u.afterSpec);
    if (ok) count++;
  }
  await refreshProjectModel(true);
  if (count > 0) {
    const total = excludePartId ? count + 1 : count;
    status(`Renamed “${plan.oldName}” to “${plan.newName}” in ${total} ${total === 1 ? "diagram" : "diagrams"}.`);
  }
  return count;
}
const modelExplorer = $("modelExplorerPanel") ? createModelExplorer($("modelExplorerPanel"), {
  onJump: (occ) => jumpToProjectOccurrence(occ),
  onRename: (el, nextName) => applyProjectRename(el.modelId, nextName),
  onRefresh: () => refreshProjectModel(true),
  onClose: () => setModelExplorerOpen(false),
}) : null;
if ($("modelExplorerToggle")) {
  $("modelExplorerToggle").onclick = () => {
    closeMenus();
    if (!doc) return status("Open a note first to inspect its Model Explorer.");
    setModelExplorerOpen($("modelExplorerPanel").hidden);
  };
}
const projectModelController = {
  getModel: () => projectModelCache,
  getPrefabs: () => projectModelPrefabs,
  ensureLoaded: () => refreshProjectModel(),
  refresh: () => {
    projectModelRev = -1;
    clearTimeout(projectModelRefreshTimer);
    if ($("modelExplorerPanel") && !$("modelExplorerPanel").hidden) {
      projectModelRefreshTimer = setTimeout(() => refreshProjectModel(true), 120);
    }
  },
  invalidate: () => {
    projectModelRev = -1;
    clearTimeout(projectModelRefreshTimer);
    if ($("modelExplorerPanel") && !$("modelExplorerPanel").hidden) {
      projectModelRefreshTimer = setTimeout(() => refreshProjectModel(true), 180);
    }
  },
  reset: () => {
    clearTimeout(projectModelRefreshTimer);
    projectModelPrefabs = [];
    projectModelCache = buildProjectModel([]);
    projectModelRev = -1;
    modelExplorer?.update(projectModelCache);
  },
  jumpTo: (occ) => jumpToProjectOccurrence(occ),
  applyRename: (modelId, newName, opts) => applyProjectRename(modelId, newName, opts),
};
const { chooseFigureSpec, editCompound, editPrefabByPart, exerciseRefs, figureEditor, figureIsOpen, importDiagramSpec, insertCompound, insertPrefab, insertUml, pickWhole, placePrefab, placeTableDirect, redrawResized, replacePrefabSpec, svgToPngFile, syncKeptRefsUi } = figureInserts({
  $,
  TOOL_DEFAULTS,
  action,
  call,
  canReplace,
  closeMenus,
  drawPlantuml,
  ensureEditableLayer,
  importImages,
  library,
  openBlankNoteForPrefab,
  pageCanvas,
  projectModel: projectModelController,
  selection,
  status,
  textBox,
  app: {
    get activeLayer() { return activeLayer; },
    get doc() { return doc; },
    get editing() { return editing; },
    get epoch() { return epoch; },
    get page() { return page; },
    get panels() { return panels; },
    get statusTimer() { return statusTimer; },
    get toolPrefs() { return toolPrefs; },
  },
});
editPrefabByPartRef = editPrefabByPart;
replacePrefabSpecRef = replacePrefabSpec;
const ITEM_NAMES = { ink: "Ink", shape: "Shape", image: "Image", text: "Text box", group: "Group" };
function compoundLabel(c) {
  if (c.kind === "prefab") { try { return prefabName(JSON.parse(c.spec || "{}")); } catch { return "Prefab"; } }
  return c.kind === "graph" ? "Graph" : "Table";
}
let lastPress = null;
async function editTextAt(p, event) {
  if (!["select", "pan", "pdfedit", "shape", "text"].includes(tool) || !doc || editing || !p.view) return;
  const at = point(event, p);
  if (selection.item?.compound && selection.item.page === p.index) {
    const [bx, by, bw, bh] = selection.item.bounds || [0, 0, 0, 0];
    if (at[0] >= bx - 8 && at[0] <= bx + bw + 8 && at[1] >= by - 8 && at[1] <= by + bh + 8) {
      return editCompound(selection.item);
    }
  }
  const item = await pickWhole({ page: p.index, x: at[0], y: at[1], tolerance: 8 * p.size[0] / p.el.getBoundingClientRect().width }).catch(() => null);
  if (item?.compound) return editCompound(item);
  if (item?.kind === "text" && ["select", "pan", "pdfedit"].includes(tool)) editTextItem(item, at);
}
function editTextItem(item, at = null) {
  const p = panels[item.page], existing = (p?.view?.texts || []).find((t) => t.id === item.id);
  if (!existing) return status("This text box cannot be edited here.", true);
  const back = tool;
  document.querySelector('#toolbar [data-tool="text"]').click();
  let box = existing.bounds;
  try { if (item.adjustment) box = mapPoint(itemMatrix(item), [item.bounds[0], item.bounds[1]]); } catch {   }
  const here = { ...existing, bounds: [box[0], box[1], existing.bounds[2], existing.bounds[3]] };
  textBox.open(p, at || [box[0] + 2, box[1] + 2], here, {
    after: () => { if (back !== "text" && tool === "text") document.querySelector(`#toolbar [data-tool="${back}"]`)?.click(); },
  });
}
async function removeItem(item) {
  if (selection.item?.page === item.page && selection.item?.id === item.id) selection.clear();
  if (item.compound) await action("drawMany", { page: item.page, replace: item.compound.items, lines: [], images: [] });
  else if (item.kind === "group") for (const m of item.members) await action("remove", { page: item.page, itemId: m.id }).catch(() => {});
  else await action("remove", { page: item.page, itemId: item.id });
  status("Removed. Press Ctrl+Z to bring it back.");
}
const RESTACKED = { front: "Brought to front.", back: "Sent to back.", forward: "Brought forward.", backward: "Sent backward." };
async function restackItem(item, to) {
  if (!item || !doc || busy()) return;
  const ids = item.compound ? item.compound.items : item.kind === "group" ? item.members.map((m) => m.id) : [item.id];
  if (ids.length > 1 && !(to === "front" || to === "back")) return status("A group moves to the front or the back; one item at a time moves a step.", true);
  const group = item.kind === "group" && selection.item?.id === item.id;
  await action("restack", { page: item.page, ids, to });
  if (group) selection.show(item);
}
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || !["BracketRight", "BracketLeft"].includes(e.code)) return;
  if (!selection.item || !doc || typingIn(e.target) || editing) return;
  e.preventDefault();
  const up = e.code === "BracketRight";
  restackItem(selection.item, e.shiftKey ? (up ? "front" : "back") : (up ? "forward" : "backward"));
});
let pagePointer = null;
const { copyItem, currentClip, moveToPage, pasteClip, pasteFromPicture, pasteUmlIntoPage, pictureClip, typingIn } = itemClipboard({
  $,
  action,
  call,
  drawPlantuml,
  ensureEditableLayer,
  importImages,
  itemPicture: (...a) => itemPicture(...a),
  placePrefab,
  point,
  removeItem,
  renderPage,
  selection,
  status,
  textBox,
  app: {
    get activeLayer() { return activeLayer; },
    get doc() { return doc; },
    get editing() { return editing; },
    get middleMouseAt() { return middleMouseAt; },
    get page() { return page; },
    get pagePointer() { return pagePointer; },
    get panels() { return panels; },
  },
});
const { itemMenu, itemPicture, longPress, pageMenu } = itemMenus({
  $,
  ITEM_NAMES,
  SHAPE_NAMES,
  SWATCHES,
  WIDTH_LADDER,
  action,
  addBlankPage,
  blankPageEntries,
  busy,
  call,
  cancelGesture,
  compoundLabel,
  copyItem,
  currentClip,
  editCompound,
  editTextItem,
  importImages,
  insertCompound,
  insertPrefab,
  insertShapeAt,
  insertUml,
  pageCanvas,
  palettes,
  pasteClip,
  pasteFromPicture,
  pasteUmlIntoPage,
  patchItem,
  pickColor,
  pickWhole,
  pictureClip,
  point,
  quick,
  removeItem,
  restackItem,
  selection,
  setPage,
  setTapeMode,
  startResizeDrag,
  startTouchPdfSelect: async (p, x, y) => {
    if (!p?.el) return false;
    if (!p.textLayer && p.view) await find.selectable(p, { immediate: true });
    return touchPdfSelect.startAt(p, x, y);
  },
  status,
  tapeOpen,
  textBox,
  toggleTape,
  app: {
    get doc() { return doc; },
    get editing() { return editing; },
    get gesture() { return gesture; },
    get panels() { return panels; },
    get tapeMode() { return tapeMode; },
    get widthPresets() { return widthPresetsNow(); },
  },
});
async function pageCanvas(index, width = 2200, { liftTape = false, inkOnly = false, bold = false, exporting = false } = {}, source = null) {
  const view = source ? await source.view(index) : await call("view", { page: index });
  const holder = document.createElement("div");
  holder.innerHTML = view.svg;
  if (!inkOnly && view.svg.includes('data-format="heic"'))
    await import("./heic.js").then((m) => m.showHeicPictures(holder, { dataUrl: true })).catch(() => {   });
  if (liftTape) for (const tape of holder.querySelectorAll("[data-tape]")) tape.setAttribute("opacity", "0.18");
  if (inkOnly) {
    for (const item of holder.querySelectorAll("[data-item]"))
      if (!item.dataset.item.startsWith("stroke:") || item.querySelector('[style*="multiply"]')) item.remove();
    for (const image of holder.querySelectorAll("image")) image.remove();
    if (!holder.querySelector("[data-item]")) return null;
    for (const mark of holder.querySelectorAll("[data-item] [stroke]")) if (mark.getAttribute("stroke") !== "none") mark.setAttribute("stroke", "#000");
    for (const mark of holder.querySelectorAll("[data-item] [fill]")) if (mark.getAttribute("fill") !== "none") mark.setAttribute("fill", "#000");
    if (bold) for (const mark of holder.querySelectorAll("[data-item] :is(path, polyline, line, ellipse, rect, polygon)")) {
      if (mark.getAttribute("fill") && mark.getAttribute("fill") !== "none") {
        mark.setAttribute("stroke", "#000");
        mark.setAttribute("stroke-width", "0.7");
        mark.setAttribute("stroke-linejoin", "round");
      } else if (mark.getAttribute("stroke-width")) mark.setAttribute("stroke-width", String(Number(mark.getAttribute("stroke-width")) * 1.6 || 1));
    }
  }
  const svg = holder.querySelector("svg"), [w, h] = view.size, scale = width / w;
  if (view.pdf_background && !inkOnly) {
    const place = backgroundPlacement(view.pdf_background, view.size);
    const href = await (source ? source.backgrounds : backgrounds).image(view.pdf_background, view.size, (width * place.share) / 2);
    svg.querySelector("[data-background]").append(pdfImage(href, place));
  }
  const height = Math.round(h * scale);
  if (exporting && rubyForExport()) await rubySvg(svg, { force: true }).catch(() => {});
  const fonts = await embedChineseFont(svg);
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    let image = new Image();
    await imageReady(image, url);
    if (fonts) {
      document.createElement("canvas").getContext("2d").drawImage(image, 0, 0, 1, 1);
      await new Promise((r) => setTimeout(r, 150));
      image = new Image();
      await imageReady(image, url);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const slot = view.slot ?? index;
    const t = !source && writingRoom.has(slot) ? writingRoom.get(slot, view.size) : null;
    if (t && !isIdentityTransform(t)) {
      const transformed = renderTransformedCanvas(canvas, t);
      canvas.width = canvas.height = 0;
      return { canvas: transformed.canvas, scale: transformed.scale };
    }
    return { canvas, scale };
  } finally {
    URL.revokeObjectURL(url);
  }
}
const find = findController({
  call,
  library,
  backgrounds: () => backgrounds,
  panels: () => panels,
  jump,
  audio,
  status,
  pageCanvas,
  documentInfo: () => ({ pages: doc?.pages || 0 }),
  jobs: () => jobs,
  currentPage: () => page,
  isBusy: () => Boolean(gesture || pinch || editing),
  pageTransform,
  onTextLayerReady: (p, payload) => readingViews?.onTextLayerReady(p, payload),
});
const scratch = scratchpad({
  store: library.store,
  key: () => (doc ? `scratch:${find.fingerprint || doc.title || "note"}` : studyText() && sideFp ? `scratch:${sideFp}` : ""),
  canNote: () => !!doc || htmlView.hasDocument,
  markdown: (text) => call("markdownHtml", { text }),
  status,
  notes: async (text) => (await notesApi()).append(text),
});
if ($("scratchOpen")) $("scratchOpen").onclick = () => { for (const m of document.querySelectorAll("details.menu")) m.open = false; scratch.open(); };
const textSource = textStudy({ body: $("textBody"), text: () => textView.text });
const studyFp = () => (studyText() ? sideFp : find.fingerprint);
const studyDeps = {
  keep: (entry) => scratch.keep(entry),
  ai,
  pageCanvas: (p, width, options) => (studyText() ? Promise.resolve(null) : pageCanvas(p, width, options)),
  pageText: async (p, options) => (studyText() ? textSource.sectionText(p) : find.pageText(p, options)),
  pageWords: async (p) => (studyText() ? null : find.pageWords(p)),
  documentInfo: () => (studyText() ? { pages: textSource.count, title: textView.name || "Document", unit: "section" } : { pages: doc?.pages || 0, title: doc?.title || "Note", unit: "page" }),
  currentPage: () => (studyText() ? textSource.current() : page),
  notePath: () => (studyText() ? "" : notePath),
  notesText: async () => (doc ? (await notesApi()).text : ""),
  status,
};
async function reloadNoteFromDisk(targetPath) {
  if (!targetPath || !window.notecompleteFiles?.readLocalNote) return;
  if (targetPath !== notePath && targetPath !== docMember?.path) return;
  const opened = await window.notecompleteFiles.readLocalNote(targetPath).catch(() => null);
  if (!opened) return;
  const diskFile = new File([opened.bytes], opened.name);
  if (dirty && changed || busy()) {
    try {
      const { bytes: localBytes } = await exportNoteBytes(opened.name.endsWith(".nfedit") ? "project" : "noteful");
      if (localBytes) {
        const localFile = new File([localBytes], opened.name);
        const choice = await versions.compareFiles({
          title: opened.name,
          leftLabel: "Your copy (current work)",
          rightLabel: "Updated on disk (AI)",
          localFile,
          remoteFile: diskFile,
          remoteName: "AI update",
        });
        if (choice === "both") {
          await library.add(diskFile).catch(() => null);
          home?.renderRecent?.();
          status("Kept your copy open and saved the AI update to Recent.");
          return;
        }
        if (choice !== "drive") return;
      } else {
        status("Note updated on disk by AI. Reopen it to see changes.", true);
        return;
      }
    } catch {
      status("Note updated on disk by AI. Reopen it to see changes.", true);
      return;
    }
  }
  const keepPage = page;
  await load(diskFile);
  if (docMember?.source === "local") {
    await openedLocal(opened.path, opened.name, diskFile);
  } else {
    notePath = opened.path;
    const entry = await library.rememberLocal(opened.path, opened.name, diskFile.size);
    noteEntryKey = entry.key;
    home.rememberFacts(entry.key, diskFile);
    void home.rememberCover(entry.key, diskFile);
  }
  if (doc && keepPage > 0) jump(Math.min(doc.pages - 1, keepPage));
  home?.renderRecent?.();
  status("Note updated with AI changes.");
}
function instructionResource() {
  const resource = currentDocResource();
  return resource && instructionArchive ? { ...resource, ...instructionArchive } : resource;
}
const openInstructions = setupInstructions({ $, resource: instructionResource, status });
$("studyInstructions").onclick = () => { closeMenus(); openInstructions(); };
const chat = chatController({
  instructionScope: () => documentScope(instructionResource()),
  ...studyDeps,
  scratchList: () => scratch.list(),
  scratchRemove: (id) => scratch.remove(id),
  selection,
  selectedText: () => textSource.selected(),
  providers: () => ai.providers(),
  markdown: (text) => call("markdownHtml", { text }),
  toTextBox: (text) => textBox.answerToTextBox(text),
  toTablePrefab: async (spec, mdTable) => {
    if (doc && panels[page]) {
      await placeTableDirect(panels[page], spec);
      return;
    }
    if (mdTable) {
      const notes = await notesApi().catch(() => null);
      if (notes?.append) {
        notes.append(`\n\n${mdTable}\n`);
        status("Table pasted into your Markdown notes.");
        return;
      }
    }
    await placeTableDirect(null, spec);
  },
  onNoteChanged: reloadNoteFromDisk,
});
audio.transcript.jobs = jobs;
audio.transcript.ai = ai;
audioTrim({ audio, status, toNotes: async (text) => (await notesApi()).append(text), toTextBox: (text) => textBox.answerToTextBox(text) });
audio.transcript.context = () => ({ title: doc?.title || "" });
function highlightRegion(index, box) {
  const p = panels[index];
  if (!p?.el || !box) return;
  const [x0, y0, x1, y1] = box, rect = document.createElement("div");
  rect.className = "region-flash";
  Object.assign(rect.style, { left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` });
  p.el.append(rect);
  setTimeout(() => rect.remove(), 2600);
}
async function pagePdfOf(index) {
  const view = panels[index]?.view || (await call("view", { page: index }));
  if (!view?.pdf_background || !backgrounds) return null;
  const bytes = await call("pdf", { resource: view.pdf_background.resource_id });
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return { bytes: data, type: "application/pdf", label: "source", page: view.pdf_background.page_index + 1 };
}
const continueInChat = (thread) => { showDocument(); return chat.continueThread(thread); };
let quizWindow = null, practiceWindow = null;
const quizzes = quizController({
  showPanel: () => {
    const panel = $("quizPanel");
    if (panel.closest("[hidden]") && panel.parentElement.closest("[hidden]")) document.body.append(panel);
  },
  ...studyDeps,
  grow: () => quizWindow?.fit(),
  continueInChat,
  markdown: (text) => call("markdownHtml", { text }),
  pagePdf: (index) => (studyText() ? Promise.resolve(null) : pagePdfOf(index)),
  library,
  key: () => `quizzes:${studyFp() || doc?.title || textView.name || "note"}`,
  jump: (p, quote) => { showDocument(); if (studyText()) textSource.jump(p, quote); else jump(p); },
  highlight: highlightRegion,
  clarify: ({ question, image }) => { showDocument(); chat.askAbout({ question, image, label: "the part of the notes that answers the quiz question" }); },
  status,
  factCheck: async (q, image) => {
    if (!ai) throw Error("Double check needs the desktop app and an AI tool.");
    let provider = "claude";
    try { provider = localStorage.getItem("notecomplete-ai-provider") || provider; } catch {   }
    const images = [];
    if (image) { const blob = await (await fetch(image)).blob(); images.push({ bytes: new Uint8Array(await blob.arrayBuffer()), type: "image/jpeg", label: "notes-region" }); }
    const { text } = await runAI(ai, { provider, images, notePath, tag: "check", prompt: `A student disputes a quiz question about their notes${image ? " (the attached image is the region of the notes the quiz cites)" : ""}. Using the notes, decide which option is correct, or say that none is. Write in the question's language.\nQuestion: ${q.question}\n${q.options.map((o, i) => `${i}: ${o}`).join("\n")}\nReply with ONLY JSON: {"answer": <index of the correct option, or null>, "reason": "two or three sentences that cite the notes"}` }, null, { small: smallSetting(provider, { ai }), vision: ai.capabilities?.(provider, "")?.vision !== false });
    const value = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return { answer: Number.isInteger(value.answer) ? value.answer : null, reason: String(value.reason || "") };
  },
});
const study = studyController({
  ...studyDeps,
  growWindow: () => practiceWindow?.fit(),
  continueInChat,
  library,
  fingerprint: studyFp,
  jump: (p) => { showDocument(); if (studyText()) textSource.jump(p); else jump(p); },
  download,
  jobs,
  quizzes,
  markdown: (text) => call("markdownHtml", { text }),
  pagePdf: (index) => (studyText() ? Promise.resolve(null) : pagePdfOf(index)),
  appendNotes: async (markdown) => (await notesApi()).append(markdown),
  showNotes: async () => { const api = await notesApi(); if (!api.visible) notesButton().click(); },
  openNotes: async () => { const api = await notesApi(); if (!api.visible) notesButton().click(); api.scrollToIndex?.(api.text.length); },
});
async function openTracePrefab(target, near = null) {
  const inNotes = Boolean(near?.closest("#notesPanel"));
  const inTextDoc = !inNotes && textView.visible && !textView.diagram;
  const chosen = await figureEditor({ type: "hanzi", text: target || "你好", show: "steps", grid: "mi", outline: true }, { editing: false });
  if (!chosen) return;
  if (inNotes) {
    const { markdownPrefabBlockForSpec } = await import("./chinese/zh-menu.js");
    const block = await markdownPrefabBlockForSpec(chosen);
    if (block) {
      await (await notesApi()).append(block);
      status(`${prefabName(chosen)} inserted into Notes.`);
    }
    return;
  }
  if (inTextDoc && textView.insertTraceSpec) {
    await textView.insertTraceSpec(chosen);
    status(`${prefabName(chosen)} inserted into Markdown.`);
    return;
  }
  let p = panels[page];
  if (!doc) p = await openBlankNoteForPrefab(prefabName(chosen) || "Stroke order");
  if (!p || !ensureEditableLayer()) return;
  if (await placePrefab(p, chosen)) status(`${prefabName(chosen)} inserted. Double-click or right-click it to edit; one undo removes it.`);
}
async function howToAnswer(text) {
  const { showAnswer } = await import("./chinese/answer.js");
  showAnswer(text, ai);
}
configureZh({
  howToAnswer,
  recognizedChinese: p => chinesePages.has(p),
  status,
  decks: () => study.decks(),
  addCards: (cards, opts) => study.addCards(cards, opts),
  openDeck: (d) => study.showDeck(d),
  boxText: (p, id) => { const t = (p?.view?.texts || []).find((x) => String(x.id) === String(id)); return t ? boxText(t) : ""; },
  editBox: (p, id, value) => textBox.replaceText(p, id, value),
  insertFigure: async (spec) => {
    let p = panels[page];
    if (!doc) p = await openBlankNoteForPrefab(spec?.text || spec?.char ? `Stroke order ${spec.text || spec.char}` : "Stroke order");
    if (!p || !ensureEditableLayer()) throw new Error("Open a note to insert the stroke order.");
    const { prepareWithDict } = await import("./prefabs/hanzi/render.js");
    const full = await prepareWithDict(spec);
    if (await placePrefab(p, full)) status(`${prefabName(full)} inserted. Double-click or right-click it to edit; one undo removes it.`);
  },
  openTracePrefab,
});
installZhContext();
const draftSelectionPrompt = async (prompt) => {
  await chat.open();
  const input = $("chatInput");
  input.value += (input.value ? "\n\n" : "") + prompt;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
};
const pdfActionHost = {
  status,
  draftSelection: draftSelectionPrompt,
  openExternal: (url) => window.open(url, "_blank", "noopener,noreferrer"),
  async insertCodeNote(code, lang) {
    const api = await notesApi();
    api.append(`\n\n\`\`\`${lang || ""}\n${code}\n\`\`\`\n`);
    status("Code inserted into your Markdown notes.");
  },
  async plotFunction(expr) {
    const p = panels[page] || (await openBlankNoteForPrefab("Function Graph"));
    if (!p || !ensureEditableLayer()) return;
    await insertCompound(p, "graph", null, { functions: [expr || "x^2"] });
  },
  async openAsTable(meta) {
    const spec = { cells: meta.cells, header: meta.header !== false };
    const p = panels[page] || (await openBlankNoteForPrefab("Table"));
    if (!p || !ensureEditableLayer()) return;
    await placeTableDirect(p, spec);
  },
  async createFlashcard(card) {
    const deck = await study.addCards([card], { title: doc?.title ? `${doc.title} — Definitions` : "Definitions" });
    status(`Flashcard added to “${deck.title}” (${deck.cards.length} cards).`);
  },
};
const readingViews = createReadingViews({
  library,
  panels: () => panels,
  pagesEl: () => $("pages"),
  documentInfo: () => ({ pages: doc?.pages || 0 }),
  getPageWords: (i) => find.pageWords(i),
  pdfActionHost,
  status,
  onLayoutChange: () => {
    pageBottomsCache = null;
    resize();
  },
});
if ($("readingViewsOpen")) $("readingViewsOpen").onclick = () => { closeMenus(); readingViews.openDialog(); };
const navigationTools = createNavigationTools({
  viewport: () => $("viewport"),
  panels: () => panels,
  getViewportState: () => {
    const vp = $("viewport");
    const rect = panels[page]?.el?.getBoundingClientRect?.();
    const vpRect = vp?.getBoundingClientRect?.();
    const pageOffset = rect?.height && vpRect ? (vpRect.top - rect.top) / rect.height : 0;
    return {
      page,
      zoom,
      scrollTop: vp?.scrollTop || 0,
      scrollLeft: vp?.scrollLeft || 0,
      pageOffset,
      viewportWidth: vp?.clientWidth || 0,
      viewportHeight: vp?.clientHeight || 0,
    };
  },
  restoreViewportState: (snap) => {
    if (!snap || !doc) return;
    if (snap.zoom !== undefined && snap.zoom !== zoom) setZoom(snap.zoom);
    const vp = $("viewport");
    const targetIdx = Math.max(0, Math.min(panels.length - 1, Number(snap.page) || 0));
    const sheet = panels[targetIdx]?.el;
    const rect = sheet?.getBoundingClientRect?.();
    const vpRect = vp?.getBoundingClientRect?.();
    const panelTop = rect && vpRect ? vp.scrollTop + rect.top - vpRect.top : 0;
    const restored = restoreViewportScroll(snap, panelTop, rect?.height || 0, {
      viewportWidth: vp?.clientWidth || 0,
      viewportHeight: vp?.clientHeight || 0,
    });
    if (vp) {
      vp.scrollTop = restored.scrollTop;
      vp.scrollLeft = restored.scrollLeft;
    }
    setPage(targetIdx);
  },
  jumpToPage: (idx) => jump(idx),
  setZoom: (z) => setZoom(z),
  followLink: (href) => {
    if (!href) return;
    if (href.startsWith("notecomplete:open")) {
      void openNotecompleteLink(href);
      return;
    }
    const hash = href.match(/^#(?:page[=-]?|p)(\d+)\b/i);
    if (hash && doc) {
      jump(Math.max(0, Math.min(doc.pages - 1, Number(hash[1]) - 1)));
      return;
    }
    if (/^https?:\/\//i.test(href)) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  },
  getPagePreviewText: (idx) => {
    const words = find.pageWords?.(idx) || [];
    if (!words.length) return `Page ${idx + 1}`;
    return words.slice(0, 48).map((w) => w.text || "").join(" ").trim() || `Page ${idx + 1}`;
  },
  status,
  closeMenus,
});
let zhSelectionApi = null;
touchPdfSelect = createTouchPdfSelection({
  onChange(sel) {
    if (sel) zhSelectionApi?.update?.();
    else zhSelectionApi?.hide?.();
  },
});
zhSelectionApi = installZhSelection({
  howToAnswer, pageText: (sel) => selectedText(sel), openTracePrefab, status,
  draftSelection: draftSelectionPrompt,
  selectionActionRow: (text, opts) => buildPdfActionRow(text, pdfActionHost, opts),
  customSelection: () => touchPdfSelect.getSelection(),
});
const openGeneratedFile = async (file, entry) => {
  if (entry) return openFromLibrary(file, entry);
  if (!canReplace()) return false;
  await load(file, { entry });
  return true;
};
const examMaker = examController({
  call,
  openPdf,
  library,
  groups,
  hasOpenDoc: () => !!doc || studyText(),
  openDocTitle: () => (studyText() ? (textView.name || "Document") : (doc?.title || "Note")),
  openDocPages: () => (studyText() ? textSource.count : (doc?.pages || 0)),
  openDocResource: currentDocResource,
  pageText: studyDeps.pageText,
  pageCanvas: studyDeps.pageCanvas,
  notesText: studyDeps.notesText,
  jobs,
  ai,
  status,
  download,
  openGeneratedFile,
  refreshHome: () => home?.renderRecent?.(),
});
const batchNotes = batchNotesController({
  call,
  openPdf,
  library,
  groups,
  hasOpenDoc: () => !!doc || studyText(),
  openDocTitle: () => (studyText() ? (textView.name || "Document") : (doc?.title || "Note")),
  openDocPages: () => (studyText() ? textSource.count : (doc?.pages || 0)),
  openDocResource: currentDocResource,
  pageText: studyDeps.pageText,
  pageCanvas: studyDeps.pageCanvas,
  notesText: studyDeps.notesText,
  jobs,
  ai,
  status,
  openGeneratedFile,
  refreshHome: () => home?.renderRecent?.(),
});
const cheatsheetMaker = cheatsheetController({
  call,
  openPdf,
  library,
  groups,
  hasOpenDoc: () => !!doc || studyText(),
  openDocTitle: () => (studyText() ? (textView.name || "Document") : (doc?.title || "Note")),
  openDocPages: () => (studyText() ? textSource.count : (doc?.pages || 0)),
  openDocResource: currentDocResource,
  pageText: studyDeps.pageText,
  pageCanvas: studyDeps.pageCanvas,
  notesText: studyDeps.notesText,
  jobs,
  ai,
  status,
  download,
  openGeneratedFile,
  refreshHome: () => home?.renderRecent?.(),
});
const expandMaker = expandController({
  call,
  openPdf,
  library,
  groups,
  hasOpenDoc: () => !!doc && !doc?.canvas,
  canInsertPdf: () => !!doc && !doc?.canvas,
  openDocTitle: () => doc?.title || $("title").textContent || "Note",
  openDocPages: () => doc?.pages || 0,
  currentPage: () => page,
  openDocResource: currentDocResource,
  openDocHasTape: () => panels.some((p) => (p.view?.tapes || []).length > 0),
  pageText: studyDeps.pageText,
  pageCanvas: studyDeps.pageCanvas,
  notesText: studyDeps.notesText,
  insertHandwrittenPages: async ({ at, markdown, options, focus }) => {
    await action("insertHandwritten", { at, markdown, options, focus });
  },
  insertPdfPagesWithTapes: async ({ at, pages, pdf, tapes }) => {
    const before = doc?.pages || 0;
    console.info(`[NC] insertPages at ${at}: ${pages.length} page(s) into "${doc?.title || "?"}" (${before} pages, editing=${editing}, pending=${mutationPending}, dirty=${dirty})`);
    await action("insertPages", { at, pages, pdf, focus: at });
    console.info(`[NC] insertPages done: ${doc?.pages || 0} pages now`);
    if (!doc || (doc.pages || 0) < before + pages.length) throw Error("The new exam pages could not be inserted (the note was busy or closed). Nothing was added; try again.");
    const byPage = new Map();
    for (const t of tapes || []) {
      const targetPage = at + t.page;
      if (!byPage.has(targetPage)) byPage.set(targetPage, []);
      byPage.get(targetPage).push({
        points: [[t.x, t.y + t.h / 2], [t.x + t.w, t.y + t.h / 2]],
        width: t.h,
        rgba: t.rgba,
        tool: 2,
        layer: activeLayer,
      });
    }
    for (const [targetPage, pageLines] of byPage) {
      await action("drawMany", { page: targetPage, lines: pageLines });
    }
  },
  markEmbeddedExamUpdated: async () => {
    if (!doc) return;
    doc.has_exam = true;
    dirty = changed = true;
    savedState();
    tabBar.update({ title: doc.title || $("title").textContent, dirty: true }); sendInbox?.publish();
    if (embeddedExam?.active) await openEmbeddedExamHtml();
    documentControls();
  },
  jobs,
  ai,
  status,
});
if ($("viewExamHtml")) $("viewExamHtml").onclick = () => { closeMenus(); openEmbeddedExamHtml(); };
if ($("navExamHtml")) $("navExamHtml").onclick = () => openEmbeddedExamHtml();
if ($("navTypstSource")) $("navTypstSource").onclick = () => { void openEmbeddedTypst(); };
if (window.notecompleteLog && $("logItems")) {
  $("logItems").hidden = false;
  const showLog = (s) => $("logToggle").setAttribute("aria-checked", String(!!s?.on));
  window.notecompleteLog.get().then(showLog).catch(() => {});
  $("logToggle").onclick = async () => {
    const s = await window.notecompleteLog.set($("logToggle").getAttribute("aria-checked") !== "true").catch((e) => { status(e.message, true); return null; });
    if (!s) return;
    showLog(s);
    status(s.on ? `Diagnostic log on: ${s.file}` : "Diagnostic log off.");
  };
  $("logOpen").onclick = async () => {
    closeMenus();
    const had = await window.notecompleteLog.open().catch((e) => { status(e.message, true); return true; });
    if (!had) status("Nothing logged yet. Turn on Help → Keep a diagnostic log first.");
  };
}
$("takeNotesAi").onclick = () => { closeMenus(); batchNotes.open({ preselectOpen: !!doc || studyText() }); };
$("studyCreateExam").onclick = () => { closeMenus(); examMaker.open({ preselectOpen: !!doc || studyText(), mode: "create" }); };
$("studySolveExam").onclick = () => { closeMenus(); examMaker.open({ preselectOpen: !!doc || studyText(), mode: "solve" }); };
if ($("studyCheatsheet")) $("studyCheatsheet").onclick = () => { closeMenus(); cheatsheetMaker.open({ preselectOpen: !!doc || studyText() }); };
if ($("studyExpandAi")) $("studyExpandAi").onclick = () => { closeMenus(); expandMaker.open({ mode: panels.some((p) => (p.view?.tapes || []).length > 0) ? "exam" : undefined }); };
quizWindow = floatingWindow($("quizPanel"), { screen: screenArea, key: "notecomplete-quiz-window", head: $("quizPanel").querySelector(".quiz-panel-head"), close: $("quizPanelClose"), label: "Quiz", compact: { cls: "minimized", button: $("quizMinimize") }, minWidth: 300, minHeight: 200 });
for (const [id, x, key, label, w, h] of [
  ["scratchDialog", "scratchX", "scratch", "Scratchpad", 380, 240],
  ["allQuizzesDialog", "allQuizzesX", "saved", "Saved resources", 520, 320],
  ["shortcutsDialog", "shortcutsX", "shortcuts", "Shortcuts", 320, 220],
  ["hoverToolsDialog", "hoverToolsX", "hover-tools", "Pen hover", 340, 220],
  ["zipWindow", "zipX", "zip", "Archive", 420, 260],
  ["writingRoomDialog", "writingRoomX", "writing-room", "Writing room", 380, 260],
  ["readingViewsDialog", "readingViewsX", "reading-views", "Reading views", 360, 240],
  ["navPinnedComparison", "navPinnedClose", "nav-pinned", "Pinned comparison", 340, 220],
  ["resizeDialog", "resizeX", "page-size", "Page size", 360, 220],
  ["ocrDialog", "ocrX", "ocr", "Recognize text", 380, 260],
]) {
  const dlg = $(id);
  $(x).onclick = () => dlg.close();
  floatingWindow(dlg, { screen: screenArea, key: `notecomplete-${key}-window`, head: dlg.querySelector(".float-head"), close: $(x), label, compact: { cls: "minimized" }, minWidth: w, minHeight: h, scroll: true });
}
practiceWindow = floatingWindow($("deckDialog"), { screen: screenArea, key: "notecomplete-practice-window", head: $("deckDialog").querySelector(".deck-head"), close: $("deckFloatClose"), label: "Flashcards", compact: { cls: "minimized", button: $("deckMinimize") }, enabled: () => $("deckDialog").classList.contains("floating"), minWidth: 380, minHeight: 240, buttonClass: "deck-float-only" });
let focusDim = false;
try { focusDim = localStorage.getItem("notecomplete-focus-dim") === "1"; } catch {   }
function syncDim() {
  const shown = (el) => !el.classList.contains("minimized") && !el.classList.contains("in-tray");
  const quiz = !$("quizPanel").hidden && shown($("quizPanel"));
  const cards = $("deckDialog").open && $("deckDialog").classList.contains("floating") && shown($("deckDialog"));
  document.body.classList.toggle("focus-dim", focusDim && (quiz || cards));
  for (const id of ["quizDim", "deckDim"]) $(id).setAttribute("aria-pressed", String(focusDim));
}
for (const id of ["quizDim", "deckDim"]) $(id).onclick = () => {
  focusDim = !focusDim;
  try { localStorage.setItem("notecomplete-focus-dim", focusDim ? "1" : "0"); } catch {   }
  syncDim();
};
new MutationObserver(syncDim).observe($("quizPanel"), { attributes: true, attributeFilter: ["hidden", "class"] });
new MutationObserver(syncDim).observe($("deckDialog"), { attributes: true, attributeFilter: ["open", "class"] });
syncDim();
async function resumeQuiz() {
  if (quizzes.current && !$("quizPanel").hidden) return $("quizPanel").classList.remove("minimized", "in-tray");
  const open = (await quizzes.list()).find((q) => !q.done) || (await quizzes.list())[0];
  if (open) { showDocument(); quizzes.open(open); } else study.quiz();
}
$("studyResume").onclick = resumeQuiz;
$("studyRetake").onclick = () => { showDocument(); quizzes.retakeWrong(); };
$("studyExportQuiz").onclick = () => study.exportQuiz();
$("quizQr").onclick = () => study.qrQuiz(quizzes.current);
$("quizAnki").onclick = () => study.exportQuiz(quizzes.current);
$("exportStudy").onclick = () => { for (const m of document.querySelectorAll("details.menu")) m.open = false; study.exportAll(); };
function currentDocResource() {
  if (doc && !$("editor").hidden) {
    return {
      entryKey: noteEntryKey || "",
      fingerprint: find.fingerprint || "",
      title: doc.title || "",
      name: docMember?.name || doc.title || "",
    };
  }
  if (studyText() && textView.visible) {
    return {
      entryKey: noteEntryKey || "",
      fingerprint: sideFp || "",
      title: textView.name || "",
      name: textView.name || "",
    };
  }
  return null;
}
const quizIndex = allQuizzes({
  library, status,
  currentFingerprint: () => (doc && !$("editor").hidden ? find.fingerprint : studyText() && textView.visible ? sideFp : ""),
  currentResource: currentDocResource,
  openEntry: async (key) => {
    const entry = await library.store.get("entries", key).catch(() => null);
    const file = entry && await library.open(entry).catch(() => null);
    if (!file) { status("That note is no longer kept on this device. Open it again from Drive or your files.", true); return false; }
    return openFromLibrary(file, entry);
  },
  openExam: async (exam) => {
    if (!exam?.entryKey) return false;
    const entry = await library.store.get("entries", exam.entryKey).catch(() => null);
    const file = entry && await library.open(entry).catch(() => null);
    if (!file) { status("That exam is no longer kept on this device.", true); return false; }
    return openFromLibrary(file, entry);
  },
  openItem: async (kind, id, fp = "") => {
    const targetFp = fp || quizIndexFp();
    if (fp && fp === quizIndexFp()) showDocument();
    if (kind === "decks") return study.openDeck(id, fp);
    const list = (await library.store.get("settings", `quizzes:${targetFp}`).catch(() => null)) || [];
    const quiz = list.find((q) => q.id === id);
    if (!quiz) return status("That quiz is no longer saved on this device.", true);
    quizzes.open(quiz, fp ? `quizzes:${fp}` : null);
  },
  exportItem: (kind, item) => (kind === "decks" ? study.exportDeck(item) : study.exportQuiz(item)),
  qrItem: (kind, item) => (kind === "decks" ? study.qrDeck(item) : study.qrQuiz(item)),
  importStudy: () => { $("studyPackFile").click(); },
  appendNotes: async (markdown) => (await notesApi()).append(markdown),
  canNote: () => !!doc || htmlView.hasDocument,
  markdown: (text) => call("markdownHtml", { text }),
  onOpenScratchChat: (entry, { fp } = {}) => {
    if (doc || studyText()) showDocument();
    return chat.openThread({ useInstructions: !!fp && currentDocResource()?.fingerprint === fp, id: entry.id, title: entry.title, messages: entry.messages, text: entry.text, big: true });
  },
});
updateNotice({ status, bridge: globalThis.notecompleteUpdates || (globalThis.notecompleteApp?.platform === "android" ? androidUpdates({ app: globalThis.notecompleteApp }) : undefined) });
const dictate = dictation({ status });
dictate.attach($("chatInput"), $("chatSend"));
dictate.attach($("practiceAskInput"), $("practiceAskForm").querySelector('button[type="submit"]'));
{ const box = $("quizExplainBox").querySelector(".practice-ask-form"); if (box) dictate.attach(box.querySelector("input"), box.querySelector('button[type="submit"]')); }
if ($("studyAllQuizzes")) $("studyAllQuizzes").onclick = () => { closeMenus(); quizIndex.open(); };
// Hydrate saved AI Bridge credentials at startup so remote Euro-Office, R, and Code bridges
// are immediately available on iPad/mobile/web without opening the bridge dialog first.
sharedRemoteRuntime();
window.addEventListener("notecomplete:bridge-capabilities", () => {
  try { officeButton(); } catch {   }
  try { documentControls(); } catch {   }
});
const agents = agentConnector({ status });
if (agents) {
  $("agentsOpen").hidden = false;
  $("agentsOpen").onclick = () => { closeMenus(); agents.open(); };
  setTimeout(() => { if (!document.querySelector("dialog[open]")) agents.offer().catch(() => {   }); }, 4000);
} else if ($("agentsOpen")) {
  const bridgeConnect = bridgeConnector({ status });
  $("agentsOpen").textContent = "Connect AI bridge…";
  $("agentsOpen").title = "Connect to NoteComplete Desktop over Wi-Fi for AI tools, Euro-Office, R, and code execution";
  $("agentsOpen").dataset.palette = "Connect to AI bridge…";
  $("agentsOpen").hidden = false;
  $("agentsOpen").onclick = () => { closeMenus(); bridgeConnect.open(); };
}
$("shortcutsOpen").onclick = () => {
  $("shortcutsList").replaceChildren(...SHORTCUTS.map(([keys, what]) => {
    const row = document.createElement("tr"), a = document.createElement("td"), b = document.createElement("td");
    for (const part of keys.split(" / ")) { const k = document.createElement("kbd"); k.textContent = part; a.append(k, " "); }
    b.textContent = what;
    row.append(a, b);
    return row;
  }));
  $("shortcutsDialog").showModal();
};
$("shortcutsClose").onclick = () => $("shortcutsDialog").close();
penSetup({
  $,
  closeMenus,
  fields,
  status,
  app: {
    get penProfile() { return penProfile; }, set penProfile(v) { penProfile = v; },
  },
});
$("studyCards").onclick = () => study.cards();
$("studyQuiz").onclick = () => study.quiz();
$("studyCheck").onclick = () => study.check();
$("studyOpenDeck").onclick = () => { closeMenus(); quizIndex.open(); };
$("chatOpen").onclick = $("chatToggle").onclick = () => { if (doc || studyText()) { showDocument(); chat.toggle(); } };
{
  let top = null;
  const keep = () => {
    if (!doc || $("editor").hidden) return void (top = null);
    const now = $("viewport").getBoundingClientRect().top;
    if (top !== null && now !== top) $("viewport").scrollTop += now - top;
    top = now;
  };
  const watch = new ResizeObserver(keep);
  for (const el of [$("commandBar"), $("toolbar"), document.querySelector(".navigation")].filter(Boolean)) watch.observe(el);
}
audio.transcript.onwords = (asset, words) =>
  find.transcribed(audio.entries.find((entry) => entry.asset?.id === asset.id), words);
documentControls();
home.show(false);

const palette = commandPalette({
  dialog: $("paletteDialog"),
  input: $("paletteInput"),
  list: $("paletteList"),
  commands: () => [
    ...[...document.querySelectorAll("#commandBar button[id], #commandBar .menu-content button")]
      .filter((b) => b.id !== "paletteOpen" && b.id !== "exportImage" && b.dataset.proxy !== "paletteOpen" && b.textContent.trim())
      .map((b) => ({
        id: b.id,
        title: (b.closest(".bar-menu") ? b.closest(".bar-menu").querySelector("summary").textContent.trim() + ": " : "") + (b.dataset.palette || [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim()),
        hint: b.querySelector("kbd")?.textContent,
        group: b.closest(".bar-menu")?.querySelector("summary").textContent.trim() || "General",
        enabled: () => (b.dataset.proxy || b.dataset.proxyTool ? syncMenus() : 0, !b.disabled && !b.hidden),
        run: () => b.click(),
      })),
  ],
  dynamic: (query) => {
    const items = otherWindows
      .filter((w) => !query.trim() || w.title.toLowerCase().includes(query.trim().toLowerCase()) || ["tab", "window"].some((k) => k.startsWith(query.trim().toLowerCase())))
      .map((w) => ({ id: `window-${w.id}`, title: `Tab: ${w.title}`, group: "Open notes", run: () => windows.focus(w.id) }));
    const q = query.trim().toLowerCase();
    if (!q || "find & combine duplicates".includes(q) || "dedupe".includes(q)) {
      items.push({ id: "find-duplicates", title: "Home: Find & combine duplicates…", group: "General", run: () => home.findDuplicates() });
    }
    const phrase = query.trim().match(/^(?:find|buscar)\s+(.+)$/i);
    if (phrase && doc) items.push({ id: "find", title: `Find “${phrase[1]}” in this note`, group: "Navigate", run: () => { showDocument(); find.find(phrase[1]); } });
    const number = query.trim().match(/^(?:p(?:age|ágina)?\.?\s*|:)?(\d+)$/i);
    if (number && doc) {
      const target = Math.min(doc.pages, Math.max(1, Number(number[1])));
      items.push({ id: "goto", title: `Go to page ${target} of ${doc.pages}`, group: "Navigate", run: () => { showDocument(); jump(target - 1); } });
    }
    return items;
  },
});
const windows = window.notecompleteWindows || null;
let otherWindows = [];
async function openPalette(query = "") {
  otherWindows = windows ? (await windows.list().catch(() => [])).filter((w) => !w.current) : [];
  palette.open(query);
}
$("paletteOpen").onclick = () => openPalette();
$("newWindow").onclick = () => (windows ? windows.open() : window.open(location.href, "_blank"));
let webUiZoom = 1;
try {
  const savedUiZoom = Number(localStorage.getItem("notecomplete-ui-zoom"));
  if (Number.isFinite(savedUiZoom) && savedUiZoom >= 0.7 && savedUiZoom <= 1.6) webUiZoom = savedUiZoom;
} catch {   }
function syncWebUiZoom(z) {
  document.documentElement.style.zoom = z === 1 ? "" : String(z);
  if (z === 1) document.documentElement.style.removeProperty("--ui-zoom");
  else document.documentElement.style.setProperty("--ui-zoom", String(z));
  syncBarWidth();
}
function syncBarWidth() {
  const root = document.documentElement, z = uiZoom(), zoomed = z !== 1, room = innerWidth / z;
  root.classList.toggle("ui-zoomed", zoomed);
  for (const step of [1080, 960, 920]) root.classList.toggle(`bar-le-${step}`, zoomed && room <= step);
}
addEventListener("resize", syncBarWidth);
if (!windows?.zoom && webUiZoom !== 1) syncWebUiZoom(webUiZoom);
function applyUiSize(step) {
  if (windows?.zoom) {
    windows.zoom(step).then((z) => status(`Interface size ${Math.round(z * 100)}%`)).catch((e) => status(e.message, true));
    return;
  }
  webUiZoom = step === 0 ? 1 : Math.round(Math.min(1.6, Math.max(0.7, webUiZoom + step * 0.1)) * 100) / 100;
  syncWebUiZoom(webUiZoom);
  try { localStorage.setItem("notecomplete-ui-zoom", String(webUiZoom)); } catch {   }
  status(`Interface size ${Math.round(webUiZoom * 100)}%`);
}
$("uiSizeItems").hidden = false;
$("uiSmaller").onclick = () => applyUiSize(-1);
$("uiLarger").onclick = () => applyUiSize(1);
$("uiReset").onclick = () => applyUiSize(0);

{
  const checked = (id) => $(id)?.getAttribute("aria-checked") === "true";
  const flip = (id, on) => { if (checked(id) !== on) $(id).click(); };
  const wizard = setupWizard({
    status,
    ai: setupAI(),
    mobile: isPhoneOrTablet({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, coarse: matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches }),
    ios: isIOSDevice(navigator),
    pencilShortcut: openPencilShortcut,
    openExternal: (url) => window.open(url, "_blank", "noopener,noreferrer"),
    settings: {
      theme: { get: () => savedTheme(), set: (v) => theme.set(v) },
      darkPages: { get: () => document.body.classList.contains("pages-dark"), set: (on) => setDarkPages(on) },
      motion: { get: () => motion.get().on, set: (on) => motion.set({ on }), scales: (make) => motionScales(make) },
      uiSize: {
        get: () => (windows?.zoom ? null : webUiZoom),
        step: async (n) => {
          if (windows?.zoom) { const z = await windows.zoom(n); status(`Interface size ${Math.round(z * 100)}%`); return z; }
          applyUiSize(n);
          return webUiZoom;
        },
      },
      quality,
      batterySaver: { available: () => idleRendering?.supported, get: () => idleRendering?.enabled, set: (on) => idleRendering?.set(on) },
      markdownRate: { get: () => textView.previewRate, set: (rate) => textView.setPreviewRate(rate), choices: MARKDOWN_PREVIEW_RATES },
      markdownTurbo: { get: () => textView.turbo, set: (on) => textView.setTurbo(on) },
      pressure: { get: () => pressureOn(), set: (on) => { $("pressure").value = on ? "on" : "off"; $("pressure").dispatchEvent(new Event("change")); } },
      smoothing: { get: () => smoothingOn, set: (on) => { if (on !== smoothingOn) $("penSmoothToggle").click(); } },
      toolNames: { get: () => toolNamesOn(), set: (on) => { if (on !== toolNamesOn()) $("toolNames").click(); } },
      newFormat: {
        get: () => { try { return newFormat(localStorage.getItem("notecomplete-new-format")); } catch { return "project"; } },
        set: (v) => { try { localStorage.setItem("notecomplete-new-format", newFormat(v)); } catch {   } },
      },
      menuBarAutoHide: { get: () => checked("menuBarAutoHide"), set: (on) => setMenuBarAutoHide(on) },
      dock: { get: () => document.body.dataset.landscapeDock || "top", set: (side) => setLandscapeDock(side) },
      spread: { get: () => spread === 2, set: (on) => setPageSpread(on ? 2 : 1) },
      updateChecks: { available: () => !$("updateItems").hidden, get: () => checked("updateOnOpen"), set: (on) => flip("updateOnOpen", on) },
    },
  });
  $("setupWizardOpen").onclick = () => { closeMenus(); wizard.open(); };
  if ($("pencilShortcutWizardOpen")) $("pencilShortcutWizardOpen").onclick = () => { closeMenus(); wizard.open("pencil"); };
  if ($("pencilShortcutOpenWizard")) $("pencilShortcutOpenWizard").onclick = () => { $("pencilShortcutDialog")?.close(); wizard.open("pencil"); };
  setOpenSetupModules(() => { closeMenus(); wizard.open("modules"); });
  window.notecompleteWindows?.onSetupWizard?.(() => wizard.open());
  async function openEuroOfficeLauncher() {
    const bridge = window.notecompleteOffice;
    if (!bridge?.blankTemplate) return;
    const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
    const dlg = make("dialog", { className: "ocr-dialog open-with-dialog" });
    const startBlank = async (ext) => {
      dlg.close();
      try {
        const tpl = await bridge.blankTemplate(ext, "es-ES");
        const file = new File([tpl.bytes], tpl.name, { type: "application/octet-stream" });
        openOnceWith(file.name, "euro-office");
        await load(file);
      } catch (err) {
        status(`Euro-Office: ${err.message}`, true);
      }
    };
    const items = [
      { key: "1", ext: "docx", label: "Document (.docx)", about: "New Word document in Euro-Office" },
      { key: "2", ext: "xlsx", label: "Spreadsheet (.xlsx)", about: "New Excel spreadsheet in Euro-Office" },
      { key: "3", ext: "pptx", label: "Presentation (.pptx)", about: "New PowerPoint presentation in Euro-Office" },
    ];
    const choices = make("div", { className: "open-with-choices" }, ...items.map((it) => {
      const b = make("button", { type: "button", className: "open-with-choice" },
        make("span", { className: "open-with-choice-head" }, icon("office"), make("kbd", { textContent: it.key })),
        make("strong", { textContent: it.label }),
        make("span", { className: "open-with-choice-about", textContent: it.about }));
      b.onclick = () => void startBlank(it.ext);
      return b;
    }));
    const openBtn = make("button", { type: "button", textContent: "Open file…" });
    openBtn.onclick = () => { dlg.close(); $("open")?.click(); };
    const cancel = make("button", { type: "button", textContent: "Cancel" });
    cancel.onclick = () => dlg.close();
    dlg.append(
      make("h2", { textContent: "Euro-Office" }),
      make("p", { className: "muted open-with-name", textContent: "Create a new Office document or open an existing file." }),
      choices,
      make("div", { className: "ocr-actions" }, openBtn, make("span", { className: "spacer" }), cancel),
    );
    dlg.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const hit = items.find((it) => it.key === e.key);
      if (hit) { e.preventDefault(); void startBlank(hit.ext); }
    });
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }
  window.notecompleteWindows?.onEuroOfficeLaunch?.(() => void openEuroOfficeLauncher());
  const asked = new URLSearchParams(location.search).get("setup");
  if (asked) setTimeout(() => wizard.open(asked === "1" ? "" : asked), 300);
  else autoOpenSetup(wizard);
}

document.addEventListener("click", async (e) => {
  const a = e.target.closest?.(".chat-body a");
  if (!a) return;
  if (a.dataset.localFile) {
    e.preventDefault();
    const filePath = a.dataset.localFile;
    const targetPage = a.dataset.page ? Number(a.dataset.page) : 0;
    if (doc && (filePath === notePath || filePath === docMember?.path)) {
      for (const d of document.querySelectorAll("dialog[open]:not(.floating)")) d.close();
      showDocument();
      if (targetPage > 0) jump(Math.min(doc.pages, targetPage) - 1);
      return;
    }
    if (!window.notecompleteFiles?.readLocalNote) {
      status("Opening local file links is only available in the desktop app.", true);
      return;
    }
    if (busy() || !canReplace()) return;
    try {
      const opened = await window.notecompleteFiles.readLocalNote(filePath);
      if (!opened) return status(`File not found: ${filePath}`, true);
      for (const d of document.querySelectorAll("dialog[open]:not(.floating)")) d.close();
      const file = desktopFile(opened.bytes, opened.name);
      await load(file);
      await openedLocal(opened.path, opened.name, file);
      if (doc && targetPage > 0) jump(Math.min(doc.pages, targetPage) - 1);
    } catch (err) {
      status(err?.message || `Could not open ${filePath}`, true);
    }
    return;
  }
  if (a.dataset.page) {
    e.preventDefault();
    if (!doc) return;
    for (const d of document.querySelectorAll("dialog[open]:not(.floating)")) d.close();
    showDocument();
    jump(Math.min(doc.pages, Number(a.dataset.page)) - 1);
    return;
  }
  const url = a.dataset.aiImage || (a.dataset.aiFile && getAiFile(a.dataset.aiFile)?.url);
  if (a.dataset.aiFile || a.dataset.aiImage) {
    e.preventDefault();
    if (!url) return status("That image is no longer available.", true);
    const viewer = $("imageViewer");
    $("imageViewerImage").src = url; $("imageViewerImage").alt = a.textContent;
    viewer.onclick = () => viewer.close();
    viewer.showModal();
  }
});

let collabLoading = null;
const collabHost = {
  call: autosaveCall, applyShared, status, jump, cancelGesture, pinchBy, penActive, setZoom, notesApi, download, library,
  get ready() { return ready; },
  get busy() { return busy() || !!gesture; },
  get doc() { return doc; },
  get page() { return page; },
  get panels() { return panels; },
  get tool() { return tool; },
  get fingerprint() { return (doc && find.fingerprint) || sideFp; },
  get kind() { return doc ? "note" : sideView() ? "side" : null; },
  title: () => $("title").textContent,
  async studyMaterial() {
    let fingerprint = (doc && find.fingerprint) || sideFp, title = $("title").textContent;
    const { studyOf } = await import("./study-pack.js");
    if (!fingerprint) {
      const docs = [];
      for (const key of (await library.store.keys("settings").catch(() => [])).filter((k) => String(k).startsWith("doc:"))) docs.push([key.slice(4), await library.store.get("settings", key).catch(() => null)]);
      for (const [fp, record] of docs.sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))) {
        if (Object.keys(await studyOf(library.store, fp)).length) { fingerprint = fp; title = record?.title || "Study material"; break; }
      }
      if (!fingerprint) return null;
    }
    await notes?.flush?.();
    return { title, fingerprint, study: await studyOf(library.store, fingerprint) };
  },
  importStudyFile: () => $("studyPackFile").click(),
  async importStudyPack(pack) { return importStudyWithChoice(pack, { openAfter: true }); },
  textDocument: () => (!doc && textView.hasDocument ? { name: textView.key || textView.name, markdown: textView.markdown, content: textView.text } : null),
  get sharedText() { return sharedText; },
  async openSharedText({ name, markdown, content }) {
    if (sharedText && textView.hasDocument && textView.key === name) return textView.setText(content);
    reset({ opening: true });
    $("editor").hidden = true;
    await load(new File([content], name, { type: "text/plain" }), { kind: "text", title: name.replace(/\.[^.]+$/, ""), text: content, markdown, bytes: new ArrayBuffer(0) });
    sharedText = true;
    $("textEdit").hidden = $("textSave").hidden = true;
  },
  setCollab(value) { collab = value; },
  setTool(name) { document.querySelector(`[data-tool="${name}"]`)?.click(); },
  addPage: () => addBlankPage(page),
  palette: (name) => [...(palettes[name] || [])],
  async openProject(project, title) {
    cancelGesture();
    await load(new File([project], `${(title || "Shared note").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")}.nfedit`, { type: "application/json" }));
    dirty = changed = false;
    savedState();
  },
  closeDocument: () => reset(),
  openFile: (file, meta) => openImportedFile(file, meta),
  autosaveOn: () => autosave.pref(),
  async pickProjectOptions(currentOptions = null) {
    if (!doc || busy()) return null;
    await prepareProjectMetadata();
    const packed = await addedStore.packed();
    const breakdown = await call("projectBreakdown", packed);
    return chooseNfeditExport({ $, title: doc?.title || filename(), breakdown, initialOptions: currentOptions || {}, actionLabel: "Use for QR share" });
  },
  exportNote: (as = "project", options = null) => exportNoteBytes(as, options),
  exportAndDownload: (as = "project", options = null) => save(as === "noteful" || (as === "project" && !!options), as, options),
  setSharedAutosave: (on) => autosave.setShared(on),
  keepCopy: () => autosave.keepCopy(),
};
async function startCollab(mode) {
  try {
    const { openCollab } = await (collabLoading ||= import("./collab.js"));
    await openCollab(collabHost, mode);
  } catch (e) {
    collabLoading = null;
    status(e.message, true);
  }
}
$("shareNoteQr").onclick = async () => {
  closeMenus();
  try {
    const { openShareNoteQr } = await (collabLoading ||= import("./collab.js"));
    await openShareNoteQr(collabHost);
  } catch (e) {
    collabLoading = null;
    status(e.message, true);
  }
};
$("hubReceive").onclick = async () => {
  closeMenus();
  try {
    const { openReceiveNoteQr } = await (collabLoading ||= import("./collab.js"));
    await openReceiveNoteQr(collabHost);
  } catch (e) {
    collabLoading = null;
    status(e.message, true);
  }
};
$("hubOpen").onclick = () => $("open").click();
{
  const tabs = [...document.querySelectorAll("#exportDialog [data-export-tab]")];
  const panels = [...document.querySelectorAll("#exportDialog [data-export-panel]")];
  const VIEWS = ["open", "export", "share"];
  const setExportTab = (name) => {
    const mapped = (name === "notes" || name === "resources") ? "export" : name;
    const active = VIEWS.includes(mapped) ? mapped : "open";
    for (const t of tabs) t.setAttribute("aria-selected", String(t.dataset.exportTab === active));
    for (const p of panels) p.hidden = p.dataset.exportPanel !== active;
    try { localStorage.setItem("notecomplete-export-tab", active); } catch {   }
    numberExportItems();
  };
  const currentView = () => tabs.find((t) => t.getAttribute("aria-selected") === "true")?.dataset.exportTab || "open";
  const viewTab = (view) => tabs.find((t) => t.dataset.exportTab === view);
  const exportItems = () => [...$("exportDialog").querySelectorAll(".export-item")].filter((b) => !b.closest("[hidden]"));
  function numberExportItems() {
    for (const b of $("exportDialog").querySelectorAll(".export-item[data-num]")) { delete b.dataset.num; b.removeAttribute("aria-keyshortcuts"); }
    exportItems().slice(0, 9).forEach((b, i) => { b.dataset.num = String(i + 1); b.setAttribute("aria-keyshortcuts", String(i + 1)); });
  }
  const submenus = new MutationObserver(numberExportItems);
  for (const id of ["pdfKinds", "imageTypes"]) submenus.observe($(id), { attributes: true, attributeFilter: ["hidden"] });
  for (const t of tabs) t.onclick = () => setExportTab(t.dataset.exportTab);
  try { setExportTab(localStorage.getItem("notecomplete-export-tab") || "open"); } catch { setExportTab("open"); }
  $("exportOpen").addEventListener("click", () => {
    if (!doc && !textView.hasDocument && !htmlView.hasDocument && currentView() === "export") setExportTab("open");
    requestAnimationFrame(() => { if ($("exportDialog").open) viewTab(currentView())?.focus(); });
  });
  $("exportDialog").addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pdf = $("exportPdfMenu"), kinds = $("pdfKinds");
    const inPdf = !kinds.hidden && (e.target === pdf || kinds.contains(e.target));
    if (inPdf && e.key === "Escape") {
      e.preventDefault();
      pdf.click();
      pdf.focus();
      return;
    }
    if (e.target === $("pdfStylePreset")) return;
    if (e.key === "Tab") {
      if (inPdf) return;
      e.preventDefault();
      const at = VIEWS.indexOf(currentView());
      const next = VIEWS[(at + (e.shiftKey ? VIEWS.length - 1 : 1)) % VIEWS.length];
      setExportTab(next);
      viewTab(next)?.focus();
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      const item = exportItems()[Number(e.key) - 1];
      if (!item) return;
      e.preventDefault();
      if (item.disabled) { status(`${item.querySelector("b")?.textContent || "That"} needs a note open.`); return; }
      item.focus();
      item.click();
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step && !e.target.closest?.("[role=menu]")) {
      const options = inPdf ? [...kinds.querySelectorAll("button, input, select")].filter((el) => !el.closest("[hidden]")) : [];
      const items = options.length ? [pdf, ...options] : exportItems().filter((b) => !b.disabled);
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(e.target);
      items[i < 0 ? (step > 0 ? 0 : items.length - 1) : (i + step + items.length) % items.length].focus();
    }
  });
}
$("studyShare").onclick = async () => {
  closeMenus();
  try { const { openStudyShare } = await (collabLoading ||= import("./collab.js")); await openStudyShare(collabHost); } catch (e) { collabLoading = null; status(e.message, true); }
};
const quizIndexFp = () => (doc && !$("editor").hidden ? find.fingerprint : studyText() && textView.visible ? sideFp : "");
const { importStudyFile, importStudyWithChoice } = studyImport({
  $,
  library,
  quizIndex,
  quizIndexFp,
  quizzes,
  sideView,
  status,
  study,
  app: {
    get doc() { return doc; },
    get noteEntryKey() { return noteEntryKey; },
  },
});

async function openImportedFile(file, meta = {}) {
  if (!file) return;
  if (await openMediaFile(file)) return;
  if (busy()) return;
  try {
    const { classifyImport } = await import("./import-route.js");
    const kind = await classifyImport(file);
    if (kind === "study-pack" || kind === "quiz-markdown" || kind === "deck") {
      return importStudyFile(file, kind);
    }
  } catch {   }
  try {
    if (await openArchiveFile(file, { origin: meta?.origin || "Imported" })) return;
  } catch (error) { return status(error.message, true); }
  if (!canReplace()) return;
  notePath = noteEntryKey = "";
  try {
    await load(file);
    const entry = await library.rememberImported(file, {
      origin: meta?.origin || "Imported",
      folder: meta?.folder || "",
    }).catch(() => null);
    if (entry) {
      noteEntryKey = entry.key;
      activeCoverKeyOverride = entry.key;
      rememberDocument(entry.key);
      home.rememberFacts(entry.key, file);
      setDocMember({ key: entry.key, name: entry.name, source: "imported" });
      void Promise.resolve(home.rememberCover(entry.key, file)).then(() => ensureDocumentCover({ skipExisting: true }));
      if (home.visible) home.renderRecent();
    } else {
      setDocMember(null);
    }
  } catch {   }
}

$("studyPackFile").onchange = () => {
  const [file] = $("studyPackFile").files;
  $("studyPackFile").value = "";
  if (file) openImportedFile(file);
};
$("importAny").onclick = () => { closeMenus(); $("importAnyFile").click(); };
if ($("extendNotebook")) $("extendNotebook").onclick = () => {
  if (!doc || doc.canvas) return;
  closeMenus();
  if ($("exportDialog")?.open) $("exportDialog").close();
  openDocumentImport();
};
(() => {
  const dlg = $("noteLinkDialog"), openBtn = $("insertNoteLink");
  if (!dlg || !openBtn) return;
  const sel = $("noteLinkSelect"), pageInput = $("noteLinkPage"), st = $("noteLinkStatus");
  let entries = [];
  let activeTextarea = null;
  const buildHref = () => {
    const entry = entries[Number(sel.value)];
    if (!entry) return null;
    const params = new URLSearchParams();
    if (entry.key) params.set("key", entry.key);
    if (entry.name) params.set("name", entry.name);
    const pg = Math.max(0, Math.floor(Number(pageInput.value) || 0));
    if (pg > 0) params.set("page", String(pg));
    return { title: entryTitle(entry) || entry.name || "Note", href: `notecomplete:open?${params.toString()}` };
  };
  openBtn.onclick = async () => {
    closeMenus();
    activeTextarea = document.activeElement?.tagName === "TEXTAREA" ? document.activeElement : null;
    entries = (await library.recent(200).catch(() => [])).filter((e) => e.source !== "web" && e.source !== "archive");
    sel.replaceChildren();
    if (!entries.length) {
      sel.add(new Option("No stored documents in library", ""));
      st.textContent = "Open or import a document first so it appears in NoteComplete’s library.";
    } else {
      entries.forEach((e, i) => sel.add(new Option(`${entryTitle(e) || e.name}${e.name && entryTitle(e) !== e.name ? ` (${e.name})` : ""}`, String(i))));
      st.textContent = "";
    }
    pageInput.value = "";
    dlg.showModal();
  };
  $("noteLinkCancel").onclick = () => dlg.close();
  $("noteLinkCopy").onclick = async () => {
    const link = buildHref();
    if (!link) return;
    await navigator.clipboard?.writeText?.(link.href).catch(() => {});
    dlg.close();
    status(`Copied NoteComplete link to "${link.title}".`);
  };
  $("noteLinkConfirm").onclick = async () => {
    const link = buildHref();
    if (!link) return;
    dlg.close();
    const md = `[${link.title}](${link.href})`;
    if (activeTextarea && activeTextarea.isConnected) {
      const start = activeTextarea.selectionStart ?? activeTextarea.value.length;
      const end = activeTextarea.selectionEnd ?? start;
      activeTextarea.setRangeText(md, start, end, "end");
      activeTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      activeTextarea.focus();
      status(`Inserted link to "${link.title}".`);
      return;
    }
    if (doc && !doc.canvas && panels[page]?.view) {
      await textBox.placeText(panels[page], [60, 80], md);
      return;
    }
    await navigator.clipboard?.writeText?.(md).catch(() => {});
    status(`Copied Markdown link to "${link.title}".`);
  };
})();
$("importAnyFile").onchange = async () => {
  const [file] = $("importAnyFile").files;
  $("importAnyFile").value = "";
  if (file) await openImportedFile(file);
};
(() => {
  const dlg = $("appleNotesDialog");
  const openBtn = $("importAppleNotes");
  if (!dlg || !openBtn) return;
  const formatSel = $("appleNotesFormat");
  const formatLabel = $("appleNotesFormatLabel");
  const modeTabsEl = $("appleNotesModeTabs");
  const modeTabBtns = modeTabsEl ? [...modeTabsEl.querySelectorAll(".apple-notes-mode-tab")] : [];
  const modeDescEl = $("appleNotesModeDesc");
  const smartBreaksLabel = $("appleNotesSmartBreaksLabel");
  const smartBreaksEl = $("appleNotesSmartBreaks");
  const smoothEl = $("appleNotesUpscaleSmooth");
  const smoothValEl = $("appleNotesSmoothVal");
  const strokeScaleEl = $("appleNotesStrokeScale");
  const strokeValEl = $("appleNotesStrokeVal");
  const tracerPresetEl = $("appleNotesTracerPreset");
  const thinStrokesEl = $("appleNotesThinStrokes");
  const livePreviewCanvas = $("appleNotesLivePreview");
  const experimentalNotice = $("appleNotesExperimentalNotice");
  let selectedRenderMode = "hybrid";

  const renderLiveFilterPreview = () => {
    const smooth = Number(smoothEl?.value ?? 50) / 100;
    const scale = Number(strokeScaleEl?.value ?? 1);
    const preset = tracerPresetEl?.value || "v8";
    const thin = Boolean(thinStrokesEl?.checked);
    if (smoothValEl) {
      smoothValEl.textContent = smooth <= 0.15 ? `Pixelated ${Math.round(smooth * 100)}%`
        : (smooth >= 0.85 ? `Ultra smooth ${Math.round(smooth * 100)}%` : `Smooth ${Math.round(smooth * 100)}%`);
    }
    if (strokeValEl) strokeValEl.textContent = `${scale.toFixed(2)}×`;
    if (!livePreviewCanvas) return;
    const ctx = livePreviewCanvas.getContext("2d");
    if (!ctx) return;
    const W = livePreviewCanvas.width, H = livePreviewCanvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Draw a tiny low-res source sample upscaled with the chosen Smooth vs Pixelated filter when in Hybrid mode
    if (selectedRenderMode === "hybrid") {
      const lo = document.createElement("canvas");
      lo.width = 46; lo.height = 32;
      const lctx = lo.getContext("2d");
      lctx.fillStyle = "#ffffff";
      lctx.fillRect(0, 0, 46, 32);
      lctx.fillStyle = "#2b2f38";
      lctx.font = "bold 6px sans-serif";
      lctx.fillText("Ej. 5.1", 4, 8);
      lctx.fillStyle = "#f2c94c";
      lctx.fillRect(24, 18, 16, 8);
      lctx.fillStyle = "#1a1c20";
      lctx.font = "6px sans-serif";
      lctx.fillText("k=1/12", 25, 24);
      ctx.save();
      ctx.imageSmoothingEnabled = smooth > 0.15;
      ctx.imageSmoothingQuality = smooth >= 0.5 ? "high" : "low";
      ctx.filter = smooth >= 0.7 ? `blur(${((smooth - 0.65) * 1.1).toFixed(2)}px)` : "none";
      ctx.drawImage(lo, 0, 0, W, H);
      ctx.restore();
    }

    // Overlay sample vector strokes reflecting stroke thickness, thin preset, and v6 overlay alpha
    const mult = (thin ? 0.82 : 1.0) * scale;
    const alpha = (selectedRenderMode === "hybrid" && preset === "v6") ? 0.65 : 1.0;
    const strokePath = (color, baseW, pts) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(0.8, baseW * mult);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.restore();
    };
    strokePath("#c0263f", 3.0, [[16, 48], [26, 44], [38, 48], [52, 45], [68, 47]]);
    strokePath("#1f8a4c", 2.6, [[16, 72], [22, 62], [28, 76], [36, 66], [48, 70], [62, 68]]);
    strokePath("#1b6fd8", 2.6, [[16, 98], [30, 92], [44, 102], [58, 94], [78, 98], [98, 95]]);
    strokePath("#1a1c20", 2.4, [[104, 84], [116, 84], [126, 84], [148, 84]]);
  };
  const linkWrap = $("appleNotesLinkWrap");
  const linkInput = $("appleNotesLinkInput");
  const linkBtn = $("appleNotesFromLink");
  const macBtn = $("appleNotesFromMac");
  const sqliteBtn = $("appleNotesFromSqlite");
  const archiveBtn = $("appleNotesFromArchive");
  const fileInput = $("appleNotesFileInput");
  const keepFoldersEl = $("appleNotesKeepFolders");
  const stEl = $("appleNotesStatus");
  const openFirstBtn = $("appleNotesOpenFirst");
  const closeBtn = $("appleNotesClose");
  let firstImported = null;

  const syncFormatNotice = () => {
    const fmt = formatSel?.value || "nfedit";
    const showTabs = fmt === "nfedit" || fmt === "pdf";
    if (modeTabsEl) modeTabsEl.hidden = !showTabs;
    if (smartBreaksLabel) smartBreaksLabel.hidden = !showTabs;
    for (const btn of modeTabBtns) {
      const active = btn.dataset.mode === selectedRenderMode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    }
    const isExp = showTabs && selectedRenderMode !== "pdf";
    formatSel?.classList.toggle("is-experimental", isExp);
    formatLabel?.classList.toggle("is-experimental", isExp);
    if (experimentalNotice) experimentalNotice.hidden = !isExp;
    if (modeDescEl) {
      modeDescEl.textContent = selectedRenderMode === "hybrid"
        ? (fmt === "pdf"
          ? "Hybrid 100 PDF: renders crisp light-mode PDF with traced vector strokes on top — sharper than base PDF."
          : "Hybrid 100: crisp light-mode PDF underneath editable vector strokes.")
        : (fmt === "pdf"
          ? "Vector PDF: renders traced editable strokes onto clean white PDF pages."
          : "Vector only: reconstructs editable strokes on clean white pages (no PDF underlay).");
    }
  };
  for (const btn of modeTabBtns) {
    btn.onclick = () => {
      selectedRenderMode = btn.dataset.mode || "hybrid";
      syncFormatNotice();
      renderLiveFilterPreview();
    };
  }
  if (smoothEl) smoothEl.oninput = renderLiveFilterPreview;
  if (strokeScaleEl) strokeScaleEl.oninput = renderLiveFilterPreview;
  if (tracerPresetEl) tracerPresetEl.onchange = renderLiveFilterPreview;
  if (thinStrokesEl) thinStrokesEl.onchange = renderLiveFilterPreview;
  if (formatSel) formatSel.onchange = () => { syncFormatNotice(); renderLiveFilterPreview(); };
  syncFormatNotice();
  renderLiveFilterPreview();

  const setStatus = (t) => { if (stEl) stEl.textContent = t; };
  const setBusy = (on) => {
    if (formatSel) formatSel.disabled = on;
    if (linkInput) linkInput.disabled = on;
    if (linkBtn) linkBtn.disabled = on;
    if (macBtn) macBtn.disabled = on;
    if (sqliteBtn) sqliteBtn.disabled = on;
    if (archiveBtn) archiveBtn.disabled = on;
  };

  async function saveImportedAppleNotes(result) {
    const notes = result?.notes || [];
    if (!notes.length) {
      setStatus(result?.lockedCount ? `Found ${result.lockedCount} locked note(s), which cannot be decrypted.` : "No Apple Notes found in that source.");
      return;
    }
    const { sanitizeNoteFilename } = await import("./apple-notes-import.js");
    const keepFolders = keepFoldersEl ? keepFoldersEl.checked : true;
    const existingGroups = keepFolders && groups?.all ? await groups.all().catch(() => []) : [];
    const groupByName = new Map(existingGroups.filter((g) => g.kind === "folder").map((g) => [String(g.name || "").toLowerCase(), g]));
    const ensureGroup = async (folderName) => {
      const name = String(folderName || "Apple Notes").trim() || "Apple Notes";
      const key = name.toLowerCase();
      if (groupByName.has(key)) return groupByName.get(key);
      const created = await groups.create(name);
      groupByName.set(key, created);
      return created;
    };

    firstImported = null;
    let savedCount = 0;
    let totalVectorStrokes = 0;
    let totalFallbackPages = 0;
    const folderNames = new Set();
    const format = formatSel?.value || "markdown";
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      setStatus(`Importing ${i + 1} / ${notes.length}: ${n.title}…`);
      const fileName = sanitizeNoteFilename(n.title, `Apple Note ${i + 1}`);
      let file;
      const strokeWeight = thinStrokesEl?.checked ? "thin" : "normal";
      const strokeScale = Number(strokeScaleEl?.value ?? 1) || 1;
      const smoothness = Number(smoothEl?.value ?? 50) / 100;
      const tracerPreset = tracerPresetEl?.value || "v8";
      if (format === "nfedit") {
        const [{ buildAppleNoteNfedit }, { markdownPdfHtml, renderMarkdownPdf }] = await Promise.all([
          import("./apple-notes-nfedit.js"),
          import("./markdown-pdf.js"),
        ]);
        const nfMode = selectedRenderMode === "pdf" ? "nfedit" : "nfedit-vector";
        const built = await buildAppleNoteNfedit({
          note: n,
          mode: nfMode,
          strokeWeight,
          strokeScale,
          smoothness,
          tracerPreset,
          pdfUnderlay: selectedRenderMode === "hybrid",
          call,
          markdownPdfHtml,
          renderMarkdownPdf,
          readPdfSizes: measurePdfSizes,
        });
        file = new File([built.bytes], built.fileName, { type: "application/octet-stream" });
        totalVectorStrokes += built.stats?.vectorStrokes || 0;
        totalFallbackPages += built.stats?.fallbackPages || 0;
      } else if (format === "pdf") {
        const { markdownPdfHtml, renderMarkdownPdf } = await import("./markdown-pdf.js");
        let bytes;
        if (selectedRenderMode === "hybrid" || selectedRenderMode === "vector") {
          const { buildHybridPdf } = await import("./apple-notes-nfedit.js");
          bytes = await buildHybridPdf({
            note: n,
            includePdfBase: selectedRenderMode === "hybrid",
            strokeWeight,
            strokeScale,
            smoothness,
            tracerPreset,
            smartPageBreaks: smartBreaksEl ? smartBreaksEl.checked : true,
            call,
            markdownPdfHtml,
            renderMarkdownPdf,
          });
        } else {
          const html = await markdownPdfHtml({ fitImages: true, title: n.title, documentText: n.markdown, toHtml: text => call("markdownHtml", { text }) });
          bytes = await renderMarkdownPdf(html, n.title, { call });
        }
        file = new File([bytes], fileName.replace(/\.md$/i, ".pdf"), { type: "application/pdf" });
      } else {
        file = new File([n.markdown], fileName, { type: "text/markdown" });
      }
      const entry = await library.rememberImported(file, { origin: `Apple Notes · ${n.folder || "Notes"}` });
      if (entry) {
        savedCount++;
        if (!firstImported) firstImported = { file, entry };
        if (keepFolders && groups?.create && groups?.move) {
          const grp = await ensureGroup(n.folder || "Apple Notes");
          folderNames.add(grp.name);
          const diskPath = library?.pathOf ? await library.pathOf(entry).catch(() => "") : "";
          await groups.move({ key: entry.key, name: entry.name, source: entry.source || "import", ...(diskPath ? { path: diskPath } : {}) }, grp).catch(() => {});
        }
      }
    }
    if (typeof home?.renderRecent === "function") home.renderRecent();
    const lockedMsg = result?.lockedCount ? ` (${result.lockedCount} password-locked skipped)` : "";
    const folderMsg = folderNames.size ? ` into ${folderNames.size} folder${folderNames.size === 1 ? "" : "s"}` : "";
    const vectorMsg = format === "nfedit-vector"
      ? (totalVectorStrokes > 0
        ? ` · ${totalVectorStrokes} editable stroke${totalVectorStrokes === 1 ? "" : "s"} reconstructed${totalFallbackPages ? `, ${totalFallbackPages} fallback page${totalFallbackPages === 1 ? "" : "s"}` : ""}`
        : " · used clean page backgrounds")
      : "";
    setStatus(`Imported ${savedCount} Apple Note${savedCount === 1 ? "" : "s"}${folderMsg}${vectorMsg}${lockedMsg}.`);
    status(`Imported ${savedCount} Apple Note${savedCount === 1 ? "" : "s"}${vectorMsg}.`);
    if (openFirstBtn) openFirstBtn.hidden = !firstImported;
  }

  async function runImportLink(rawUrl, { autoOpen = false } = {}) {
    const bridge = window.notecompleteAppleNotes;
    if (!bridge?.importLink) {
      setStatus("Importing Apple Notes links requires the NoteComplete desktop app.");
      return;
    }
    const url = String(rawUrl || linkInput?.value || "").trim();
    if (!url) {
      setStatus("Paste an Apple Notes link (https://www.icloud.com/notes/…) first.");
      linkInput?.focus();
      return;
    }
    if (!dlg.open) {
      firstImported = null;
      if (openFirstBtn) openFirstBtn.hidden = true;
      if (linkWrap) linkWrap.hidden = false;
      if (sqliteBtn) sqliteBtn.hidden = !bridge?.pickSqlite;
      if (linkInput) linkInput.value = url;
      syncFormatNotice();
      dlg.showModal();
      linkBtn?.focus();
      return;
    }
    setBusy(true);
    setStatus("In the iCloud window, accept the invitation, sign in if prompted, and open the shared note.");
    try {
      const res = await bridge.importLink(url);
      if (!res) {
        setStatus("Import canceled.");
        return;
      }
      await saveImportedAppleNotes(res);
      if (autoOpen && firstImported?.file) {
        const target = firstImported;
        dlg.close();
        void openFile(target.file, { entry: target.entry });
      }
    } catch (e) {
      setStatus(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }
  importAppleNotesFromLink = runImportLink;

  openBtn.onclick = async () => {
    closeMenus();
    if ($("exportDialog")?.open) $("exportDialog").close();
    firstImported = null;
    if (openFirstBtn) openFirstBtn.hidden = true;
    setStatus("");
    syncFormatNotice();
    const bridge = window.notecompleteAppleNotes;
    if (linkWrap) linkWrap.hidden = !bridge?.importLink;
    if (linkInput) linkInput.value = "";
    if (sqliteBtn) sqliteBtn.hidden = !bridge?.pickSqlite;
    if (macBtn) {
      macBtn.hidden = true;
      if (bridge?.detectMac) {
        bridge.detectMac().then((d) => { if (d?.available) macBtn.hidden = false; }).catch(() => {});
      }
    }
    dlg.showModal();
    if (linkWrap && !linkWrap.hidden) linkInput?.focus();
  };
  if (linkBtn) linkBtn.onclick = () => { void runImportLink(linkInput?.value, { autoOpen: true }); };
  if (linkInput) {
    linkInput.onkeydown = (e) => {
      if (e.key === "Enter") { e.preventDefault(); void runImportLink(linkInput.value, { autoOpen: true }); }
    };
  }
  document.addEventListener("paste", (e) => {
    if (!window.notecompleteAppleNotes?.importLink) return;
    if (!document.body.classList.contains("on-home")) return;
    if (document.querySelector("dialog[open]")) return;
    const active = document.activeElement;
    if (active && (/^(INPUT|TEXTAREA)$/.test(active.tagName) || active.isContentEditable)) return;
    const text = e.clipboardData?.getData?.("text/plain") || "";
    if (!ICLOUD_NOTES_LINK_RE.test(text)) return;
    e.preventDefault();
    void runImportLink(text, { autoOpen: true });
  });
  if (closeBtn) closeBtn.onclick = () => dlg.close();
  if (openFirstBtn) {
    openFirstBtn.onclick = () => {
      const target = firstImported;
      dlg.close();
      if (target?.file) void openFile(target.file, { entry: target.entry });
    };
  }
  if (macBtn) {
    macBtn.onclick = async () => {
      setBusy(true);
      setStatus("Reading Apple Notes database from this Mac…");
      try {
        const res = await window.notecompleteAppleNotes.importMac();
        await saveImportedAppleNotes(res);
      } catch (e) { setStatus(e?.message || String(e)); }
      finally { setBusy(false); }
    };
  }
  if (sqliteBtn) {
    sqliteBtn.onclick = async () => {
      setBusy(true);
      setStatus("Choose NoteStore.sqlite…");
      try {
        const res = await window.notecompleteAppleNotes.pickSqlite();
        if (!res) { setStatus(""); return; }
        await saveImportedAppleNotes(res);
      } catch (e) { setStatus(e?.message || String(e)); }
      finally { setBusy(false); }
    };
  }
  if (archiveBtn) archiveBtn.onclick = () => fileInput?.click();
  if (fileInput) {
    fileInput.onchange = async () => {
      const files = [...(fileInput.files || [])];
      fileInput.value = "";
      if (!files.length) return;
      setBusy(true);
      setStatus(`Reading ${files.length} file${files.length === 1 ? "" : "s"}…`);
      try {
        const { parseAppleNotesFiles } = await import("./apple-notes-import.js");
        const res = await parseAppleNotesFiles(files);
        await saveImportedAppleNotes(res);
      } catch (e) { setStatus(e?.message || String(e)); }
      finally { setBusy(false); }
    };
  }
})();
(() => {
  const dlg = $("googleDocDialog");
  const openBtn = $("importGoogleDoc");
  if (!dlg || !openBtn) return;
  const linkInput = $("googleDocLinkInput");
  const formatSel = $("googleDocFormat");
  const stEl = $("googleDocStatus");
  const closeBtn = $("googleDocClose");
  const connectBtn = $("googleDocConnectDrive");
  const downloadBtn = $("googleDocDownloadBtn");

  const setStatus = (text) => { if (stEl) stEl.textContent = text; };
  const setBusy = (on) => {
    if (linkInput) linkInput.disabled = on;
    if (formatSel) formatSel.disabled = on;
    if (downloadBtn) downloadBtn.disabled = on;
    if (connectBtn) connectBtn.disabled = on;
  };

  async function runDownload(rawUrl) {
    const url = String(rawUrl || linkInput?.value || "").trim();
    const parsed = parseGoogleDocLink(url);
    if (!parsed) {
      setStatus("Paste a Google Docs, Sheets, Slides, Drawings, or Drive file link.");
      linkInput?.focus();
      return;
    }
    const format = formatSel?.value || "auto";
    setBusy(true);
    if (connectBtn) connectBtn.hidden = true;
    setStatus(`Downloading from ${parsed.label || "Google"}…`);
    try {
      let downloaded = null;
      let driveError = null;
      if (drive.client?.connected) {
        try {
          downloaded = await downloadGoogleDocViaDrive(drive.client, parsed, format);
        } catch (e) {
          driveError = e;
        }
      }
      if (!downloaded && window.notecompleteGoogleDocs?.downloadLink) {
        const res = await window.notecompleteGoogleDocs.downloadLink(parsed.url, format);
        if (res?.ok && res.bytes) {
          downloaded = {
            file: new File([res.bytes], res.name, { type: res.mime || "application/octet-stream" }),
            origin: res.origin || parsed.label || "Google Drive",
          };
        } else {
          if (res?.authRequired && connectBtn && !drive.client?.connected) connectBtn.hidden = false;
          throw Error(res?.error || driveError?.message || "Could not download this Google document.");
        }
      }
      if (!downloaded) {
        if (connectBtn && !drive.client?.connected) connectBtn.hidden = false;
        throw Error(driveError?.message || "Connect Google Drive in NoteComplete to download Google links.");
      }
      setStatus(`Installing ${downloaded.file.name} locally…`);
      const entry = await library.rememberImported(downloaded.file, { origin: downloaded.origin });
      if (typeof home?.renderRecent === "function") home.renderRecent();
      dlg.close();
      status(`Installed ${downloaded.file.name} locally from ${downloaded.origin}.`);
      await openFile(downloaded.file, { entry });
    } catch (e) {
      setStatus(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  function openDialogWithLink(rawUrl = "") {
    closeMenus();
    if ($("exportDialog")?.open) $("exportDialog").close();
    setStatus("");
    if (connectBtn) connectBtn.hidden = true;
    if (linkInput) linkInput.value = String(rawUrl || "").trim();
    if (!dlg.open) dlg.showModal();
    if (rawUrl && downloadBtn) downloadBtn.focus();
    else if (linkInput && !isTouchKeyboardHost()) linkInput.focus();
  }

  importGoogleDocFromLink = openDialogWithLink;
  openBtn.onclick = () => openDialogWithLink("");
  if (closeBtn) closeBtn.onclick = () => dlg.close();
  if (connectBtn) {
    connectBtn.onclick = () => {
      dlg.close();
      drive.show?.();
    };
  }
  if (downloadBtn) downloadBtn.onclick = () => { void runDownload(linkInput?.value); };
  if (linkInput) {
    linkInput.onkeydown = (e) => {
      if (e.key === "Enter") { e.preventDefault(); void runDownload(linkInput.value); }
    };
  }
  document.addEventListener("paste", (e) => {
    if (!window.notecompleteGoogleDocs?.downloadLink && !drive.client?.connected) return;
    if (!document.body.classList.contains("on-home")) return;
    if (document.querySelector("dialog[open]")) return;
    const active = document.activeElement;
    if (active && (/^(INPUT|TEXTAREA)$/.test(active.tagName) || active.isContentEditable)) return;
    const text = (e.clipboardData?.getData?.("text/plain") || "").trim();
    if (!isGoogleDocLink(text)) return;
    e.preventDefault();
    openDialogWithLink(text);
  });
})();
$("shareSession").hidden = !window.notecompleteCollab;
$("shareSession").onclick = () => startCollab("host");
$("joinTablet").onclick = () => startCollab("join-tablet");
$("joinNotes").onclick = () => startCollab("join-notes");
if (/^\/(join|tablet|send)$/.test(location.pathname) && location.hash.length > 1) startCollab("link");

$("viewport").addEventListener("pointerdown", (e) => {
  if (selection.item && e.button === 0 && !e.target.closest?.(".sheet, [data-selection-handle], .selection-options, .context-menu")) selection.clear();
});

{
  const control = $("batterySaverOn");
  const publish = window.notecompleteApp?.canIdleDisplayLink && (window.notecompleteTabs?.readerIdle
    || (window.ReactNativeWebView && (({ idle }) => window.ReactNativeWebView.postMessage(JSON.stringify({ type: "notecomplete-reader-idle", idle })))));
  idleRendering = batterySaver({
    publish,
    foreground: isTabForeground,
    playing: () => !audio.paused || Boolean(globalAudio.audio && !globalAudio.audio.paused)
      || [...document.querySelectorAll("video")].some(video => !video.paused && !video.ended),
    busy: () => busy() || gesture || pinch || renderPumping || debugOverlay.on || lagLog.on || webView.visible
      || panels.some(p => p.near && p.loading)
      || Boolean(document.querySelector('dialog[open], .pk-window:not([hidden]), :is(textarea, [contenteditable="true"], input:not([type]), input[type="text"], input[type="search"], input[type="number"]):focus'))
      || document.getAnimations?.().some(animation => animation.playState === "running"),
  });
  control.closest("label").hidden = !idleRendering.supported;
  $("qualityOpen").addEventListener("click", () => { control.checked = idleRendering.enabled; });
  $("qualityDialog").querySelector("form").addEventListener("submit", () => idleRendering.set(control.checked));
  $("qualityDialog").querySelector("[data-reset]").addEventListener("click", () => { control.checked = true; });
}
