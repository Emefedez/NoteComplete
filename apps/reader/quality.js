export const presets = {
  performance: { scale: 1, megapixels: 4, contrast: 100, brightness: 100, preloadPages: 1, keptPages: 0 },
  balanced: { scale: 2, megapixels: 12, contrast: 100, brightness: 100, preloadPages: 2, keptPages: 0 },
  sharp: { scale: 3, megapixels: 20, contrast: 105, brightness: 100, preloadPages: 4, keptPages: 0 },
  ultra: { scale: 4, megapixels: 48, contrast: 105, brightness: 100, preloadPages: 4, keptPages: 2 },
};
export const presetRasterOnZoom = (name) => name === "ultra";
export function normalizeQuality(value = {}) {
  const limits = {
    scale: [1, 4],
    megapixels: [4, 48],
    contrast: [75, 150],
    brightness: [75, 125],
    preloadPages: [0, 20],
    keptPages: [0, 12],
  };
  return Object.fromEntries(Object.entries(limits).map(([key, [min, max]]) => {
    const n = value?.[key];
    const clamped = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : presets.balanced[key];
    return [key, key === "preloadPages" || key === "keptPages" ? Math.round(clamped) : clamped];
  }));
}
export function presetOf(value) {
  const v = JSON.stringify(normalizeQuality(value));
  return Object.keys(presets).find(name => JSON.stringify(presets[name]) === v) || null;
}
const storageKey = "notecomplete-quality-v1";
export function loadQuality() {
  try { return normalizeQuality(JSON.parse(localStorage.getItem(storageKey))); }
  catch { return { ...presets.balanced }; }
}
const detailKey = "notecomplete-zoom-detail-v1";
const rasterKey = "notecomplete-pdf-raster-zoom-v1";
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
export function qualitySettings(onApply) {
  const dialog = document.getElementById("qualityDialog");
  const form = dialog.querySelector("form");
  let current = loadQuality(), detail = loadZoomDetail(), rasterOnZoom = loadRasterOnZoom();
  const read = () => normalizeQuality(Object.fromEntries(Object.keys(current).map(key => [key, Number(form.elements[key]?.value)])));
  function formatValue(key, n) {
    if (key === "scale") return `${n}×`;
    if (key === "megapixels") return `${n} MP`;
    if (key === "preloadPages") return n === 0 ? "0 (visible only)" : `${n} ${n === 1 ? "page" : "pages"}`;
    if (key === "keptPages") return n === 0 ? "Off" : `${n} ${n === 1 ? "page" : "pages"}`;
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
    for (const button of dialog.querySelectorAll("[data-preset]")) button.setAttribute("aria-pressed", String(JSON.stringify(value) === JSON.stringify(presets[button.dataset.preset])));
    dialog.querySelector(".quality-sample").style.filter = `contrast(${value.contrast}%) brightness(${value.brightness}%)`;
  }
  document.getElementById("qualityOpen").onclick = () => { fill(current); form.elements.zoomDetail.checked = detail; if (form.elements.rasterOnZoom) form.elements.rasterOnZoom.checked = rasterOnZoom; dialog.showModal(); };
  dialog.querySelector("[data-cancel]").onclick = () => dialog.close();
  const resetBtn = dialog.querySelector("[data-reset]");
  if (resetBtn) {
    resetBtn.onclick = () => {
      fill(presets.balanced);
      form.elements.zoomDetail.checked = true;
      if (form.elements.rasterOnZoom) form.elements.rasterOnZoom.checked = false;
    };
  }
  for (const button of dialog.querySelectorAll("[data-preset]")) button.onclick = () => {
    const name = button.dataset.preset;
    fill(presets[name]);
    if (form.elements.rasterOnZoom) form.elements.rasterOnZoom.checked = presetRasterOnZoom(name);
    if (name === "ultra" && form.elements.zoomDetail) form.elements.zoomDetail.checked = true;
  };
  form.oninput = update;
  function save(next, nextDetail, nextRaster = rasterOnZoom) {
    const rasterOn = nextRaster === true;
    const rasterChanged = next.scale !== current.scale || next.megapixels !== current.megapixels || nextDetail !== detail || rasterOn !== rasterOnZoom;
    const preloadChanged = next.preloadPages !== current.preloadPages || next.keptPages !== current.keptPages;
    current = next;
    detail = nextDetail;
    rasterOnZoom = rasterOn;
    try {
      localStorage.setItem(storageKey, JSON.stringify(current));
      localStorage.setItem(detailKey, detail ? "1" : "0");
      localStorage.setItem(rasterKey, rasterOnZoom ? "1" : "0");
    } catch {   }
    onApply(current, rasterChanged, detail, preloadChanged, rasterOnZoom);
  }
  form.onsubmit = event => {
    event.preventDefault();
    save(read(), form.elements.zoomDetail.checked, form.elements.rasterOnZoom?.checked ?? rasterOnZoom);
    dialog.close();
  };
  onApply(current, false, detail, false, rasterOnZoom);
  return {
    get: () => ({ quality: { ...current }, detail, rasterOnZoom }),
    set: (next, nextDetail = detail, nextRaster = rasterOnZoom) => save(normalizeQuality(next), nextDetail === true, nextRaster),
  };
}
