function makePreset(values, flags) {
  const obj = { ...values };
  for (const [k, v] of Object.entries(flags)) {
    Object.defineProperty(obj, k, { value: v, enumerable: false });
  }
  return obj;
}
export const presets = {
  performance: makePreset(
    { scale: 1, megapixels: 4, contrast: 100, brightness: 100, preloadPages: 1, keptPages: 0 },
    { zoomDetail: false, rasterOnZoom: false, fastLiveInk: true },
  ),
  balanced: makePreset(
    { scale: 2, megapixels: 10, contrast: 100, brightness: 100, preloadPages: 2, keptPages: 2 },
    { zoomDetail: true, rasterOnZoom: false, fastLiveInk: true },
  ),
  sharp: makePreset(
    { scale: 3, megapixels: 18, contrast: 104, brightness: 100, preloadPages: 3, keptPages: 1 },
    { zoomDetail: true, rasterOnZoom: false, fastLiveInk: true },
  ),
  ultra: makePreset(
    { scale: 4, megapixels: 36, contrast: 105, brightness: 100, preloadPages: 4, keptPages: 2 },
    { zoomDetail: true, rasterOnZoom: true, fastLiveInk: false },
  ),
};
export const presetZoomDetail = (name) => presets[name]?.zoomDetail ?? true;
export const presetRasterOnZoom = (name) => presets[name]?.rasterOnZoom ?? false;
export const presetFastLiveInk = (name) => presets[name]?.fastLiveInk ?? true;
export const MAX_PDF_RASTERS = 24;
export const normalizeRasterCachePages = (value) => Number.isFinite(value)
  ? Math.max(1, Math.min(MAX_PDF_RASTERS, Math.round(value)))
  : MAX_PDF_RASTERS;
export function normalizeQuality(value = {}) {
  const limits = {
    scale: [1, 4],
    megapixels: [4, 48],
    contrast: [75, 150],
    brightness: [75, 125],
    preloadPages: [0, 20],
    keptPages: [0, 12],
  };
  const quality = Object.fromEntries(Object.entries(limits).map(([key, [min, max]]) => {
    const n = value?.[key];
    const clamped = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : presets.balanced[key];
    return [key, key === "preloadPages" || key === "keptPages" ? Math.round(clamped) : clamped];
  }));
  return { ...quality, rasterCachePages: normalizeRasterCachePages(value?.rasterCachePages) };
}
export function presetOf(value) {
  const { rasterCachePages, ...quality } = normalizeQuality(value);
  const v = JSON.stringify(quality);
  return Object.keys(presets).find(name => JSON.stringify(presets[name]) === v) || null;
}
const storageKey = "notecomplete-quality-v1";
export function loadQuality() {
  try { return normalizeQuality(JSON.parse(localStorage.getItem(storageKey))); }
  catch { return normalizeQuality(); }
}
const detailKey = "notecomplete-zoom-detail-v1";
const rasterKey = "notecomplete-pdf-raster-zoom-v1";
const fastInkKey = "notecomplete-fast-live-ink-v1";
// Capture support before the compatibility build installs its own polyfills.
export const requiresPdfCompatibility =
  typeof globalThis.Iterator !== "function" ||
  typeof Promise.withResolvers !== "function" ||
  typeof Promise.try !== "function" ||
  typeof URL.parse !== "function" ||
  typeof AbortSignal?.any !== "function" ||
  typeof ArrayBuffer.prototype.transferToFixedLength !== "function";
const compatibilityKey = "notecomplete-pdf-compatibility-v1";
let forceCompatibility = false;
try { forceCompatibility = localStorage.getItem(compatibilityKey) === "1"; } catch {}
export function usePdfCompatibility() {
  return requiresPdfCompatibility || forceCompatibility;
}
function setPdfCompatibility(on) {
  forceCompatibility = !!on;
  try { localStorage.setItem(compatibilityKey, on ? "1" : "0"); } catch {}
}
const multiCorePdfKey = "notecomplete-multicore-pdf-v1";
export function rasterOnZoomFrom(stored) {
  return stored === true || stored === "1";
}
export function loadRasterOnZoom() {
  try { return rasterOnZoomFrom(localStorage.getItem(rasterKey)); }
  catch { return false; }
}
export function zoomDetailFrom(stored) {
  return stored === null || stored === undefined || stored === "1";
}
export function loadZoomDetail() {
  try { return zoomDetailFrom(localStorage.getItem(detailKey)); }
  catch { return true; }
}
export function fastLiveInkFrom(stored) {
  return stored === null || stored === undefined || stored === true || stored === "1";
}
export function loadFastLiveInk() {
  try { return fastLiveInkFrom(localStorage.getItem(fastInkKey)); }
  catch { return true; }
}
export function multiCorePdfFrom(stored) {
  return stored === null || stored === undefined || stored === true || stored === "1";
}
export function loadMultiCorePdf() {
  try { return multiCorePdfFrom(localStorage.getItem(multiCorePdfKey)); }
  catch { return true; }
}
const webpKey = "notecomplete-webp-pdf-v1";
export function loadWebpPdf() {
  try { return localStorage.getItem(webpKey) === "1"; }
  catch { return false; }
}

export function webpControl(checked, onChange) {
  const row = document.getElementById("webpControl").content.firstElementChild.cloneNode(true);
  const input = row.querySelector("input");
  input.checked = checked;
  if (onChange) input.onchange = () => onChange(input.checked);
  return row;
}

export function qualitySettings(onApply) {
  const dialog = document.getElementById("qualityDialog");
  const form = dialog.querySelector("form");
  const fastInkEl = () => form.elements.fastLiveInk || dialog.querySelector("#qualityFastInk") || document.getElementById("qualityFastInk");
  const multiCoreEl = () => form.elements.multiCorePdf || dialog.querySelector("#qualityMultiCorePdf");
  let current = loadQuality(), detail = loadZoomDetail(), rasterOnZoom = loadRasterOnZoom(), fastLiveInk = loadFastLiveInk(), multiCorePdf = loadMultiCorePdf();
  let webpPdf = loadWebpPdf();
  const webpRow = webpControl(webpPdf);
  form.querySelector(".quality-options").append(webpRow);
  const webpInput = webpRow.querySelector("input");
  const read = () => normalizeQuality(Object.fromEntries(Object.keys(current).map(key => [key, Number(form.elements[key]?.value)])));
  function formatValue(key, n) {
    if (key === "scale") return `${n}×`;
    if (key === "megapixels") return `${n} MP`;
    if (key === "preloadPages") return n === 0 ? "0 (visible only)" : `${n} ${n === 1 ? "page" : "pages"}`;
    if (key === "keptPages") return n === 0 ? "Off" : `${n} ${n === 1 ? "page" : "pages"}`;
    if (key === "rasterCachePages") return String(n);
    return `${n}%`;
  }
  function fill(value) {
    for (const [key, n] of Object.entries(value)) {
      if (form.elements[key]) form.elements[key].value = n;
    }
    update();
  }
  function update() {
    const value = read();
    for (const [key, n] of Object.entries(value)) {
      const out = dialog.querySelector(`[data-value="${key}"]`);
      if (out) out.textContent = formatValue(key, n);
    }
    const preset = presetOf(value);
    for (const button of dialog.querySelectorAll("[data-preset]")) button.setAttribute("aria-pressed", String(preset === button.dataset.preset));
    dialog.querySelector(".quality-sample").style.filter = `contrast(${value.contrast}%) brightness(${value.brightness}%)`;
  }
  document.getElementById("qualityOpen").onclick = () => {
    fill(current);
    webpInput.checked = webpPdf;
    webpRow.querySelector("details").open = false;
    form.elements.zoomDetail.checked = detail;
    if (form.elements.rasterOnZoom) form.elements.rasterOnZoom.checked = rasterOnZoom;
    const fastInk = fastInkEl();
    if (fastInk) fastInk.checked = fastLiveInk;
    const mc = multiCoreEl();
    if (mc) mc.checked = multiCorePdf;
    form.elements.pdfCompatibility.checked = forceCompatibility;
    dialog.showModal();
  };
  dialog.querySelector("[data-cancel]").onclick = () => dialog.close();
  const resetBtn = dialog.querySelector("[data-reset]");
  if (resetBtn) {
    resetBtn.onclick = () => {
      fill(normalizeQuality(presets.balanced));
      form.elements.zoomDetail.checked = presetZoomDetail("balanced");
      if (form.elements.rasterOnZoom) form.elements.rasterOnZoom.checked = presetRasterOnZoom("balanced");
      const fastInk = fastInkEl();
      if (fastInk) fastInk.checked = presetFastLiveInk("balanced");
      const mc = multiCoreEl();
      if (mc) mc.checked = true;
      form.elements.pdfCompatibility.checked = false;
      webpInput.checked = false;
    };
  }
  for (const button of dialog.querySelectorAll("[data-preset]")) button.onclick = () => {
    const name = button.dataset.preset;
    fill(presets[name]);
    if (form.elements.zoomDetail) form.elements.zoomDetail.checked = presetZoomDetail(name);
    if (form.elements.rasterOnZoom) form.elements.rasterOnZoom.checked = presetRasterOnZoom(name);
    const fastInk = fastInkEl();
    if (fastInk) fastInk.checked = presetFastLiveInk(name);
  };
  form.oninput = update;
  function save(next, nextDetail, nextRaster = rasterOnZoom, nextFastInk = fastLiveInk, nextMultiCore = multiCorePdf, nextWebp = webpPdf) {
    const rasterOn = nextRaster === true;
    const fastInkOn = nextFastInk !== false;
    const multiCoreOn = nextMultiCore !== false;
    const rasterChanged = nextWebp !== webpPdf || next.scale !== current.scale || next.megapixels !== current.megapixels || nextDetail !== detail || rasterOn !== rasterOnZoom;
    const preloadChanged = next.preloadPages !== current.preloadPages || next.keptPages !== current.keptPages;
    current = next;
    detail = nextDetail;
    rasterOnZoom = rasterOn;
    fastLiveInk = fastInkOn;
    multiCorePdf = multiCoreOn;
    webpPdf = nextWebp;
    try {
      localStorage.setItem(webpKey, webpPdf ? "1" : "0");
      localStorage.setItem(storageKey, JSON.stringify(current));
      localStorage.setItem(detailKey, detail ? "1" : "0");
      localStorage.setItem(rasterKey, rasterOnZoom ? "1" : "0");
      localStorage.setItem(fastInkKey, fastLiveInk ? "1" : "0");
      localStorage.setItem(multiCorePdfKey, multiCorePdf ? "1" : "0");
    } catch {   }
    onApply({ ...current, webpPdf }, rasterChanged, detail, preloadChanged, rasterOnZoom, fastLiveInk, multiCorePdf);
  }
  form.onsubmit = event => {
    event.preventDefault();
    const fastInk = fastInkEl();
    const mc = multiCoreEl();
    setPdfCompatibility(form.elements.pdfCompatibility.checked);
    save(
      read(),
      form.elements.zoomDetail.checked,
      form.elements.rasterOnZoom?.checked ?? rasterOnZoom,
      fastInk ? fastInk.checked : fastLiveInk,
      mc ? mc.checked : multiCorePdf,
      webpInput.checked,
    );
    dialog.close();
  };
  onApply({ ...current, webpPdf }, false, detail, false, rasterOnZoom, fastLiveInk, multiCorePdf);
  return {
    get: () => ({ quality: { ...current }, detail, rasterOnZoom, fastLiveInk, multiCorePdf, webpPdf }),
    pdfCompatibility: { get: () => forceCompatibility, set: setPdfCompatibility, required: requiresPdfCompatibility },
    setWebp: on => save(current, detail, rasterOnZoom, fastLiveInk, multiCorePdf, on),
    set: (next, nextDetail = detail, nextRaster = rasterOnZoom, nextFastInk = fastLiveInk, nextMultiCore = multiCorePdf) =>
      save(normalizeQuality({ rasterCachePages: current.rasterCachePages, ...next }), nextDetail === true, nextRaster, nextFastInk, nextMultiCore),
  };
}

// Mobile browsers can lose large canvases. Electron can transfer the bitmap
// directly within the same render budget, avoiding a full WebP encode/decode.
export const CANVAS_MAX_SIDE = 4096;
export const CANVAS_MAX_PIXELS = 16_000_000;
const electron = /Electron\//i.test(globalThis.navigator?.userAgent || '');
export function rasterKind(kind, { width, height }, desktop = electron) {
  if (kind !== "canvas") return kind;
  const maxSide = desktop ? 8192 : CANVAS_MAX_SIDE;
  const maxPixels = desktop ? 48 * 1024 * 1024 : CANVAS_MAX_PIXELS;
  return Math.max(width, height) > maxSide || width * height > maxPixels ? "url" : "canvas";
}
