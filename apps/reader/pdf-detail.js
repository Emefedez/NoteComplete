import { backgroundPlacement, DETAIL_MAX_SIDE, rasterTarget } from "./pdf-background.js";

export function pdfDetail({ $, INK_HEAVY, ns, placeRaster, app }) {
  const DETAIL_PAUSE_MS = 120, DETAIL_MARGIN = 0.15;
  let detailTimer = 0, detailBusy = false, detailAgain = false, detailToken = 0;
  const rasterWidthFor = (width, viewportWidth) =>
    (app.zoomDetail && !app.zoomRaster ? Math.min(width, Math.max(1, viewportWidth ?? $("viewport").clientWidth)) : width);
  const ZOOM_DETAIL_PAUSE_MS = 320;
  let zoomHoldUntil = 0;
  function scheduleDetail(pause = DETAIL_PAUSE_MS) {
    if (!app.zoomDetail || !app.doc) return;
    const now = performance.now();
    if (pause > DETAIL_PAUSE_MS) zoomHoldUntil = now + pause;
    detailToken++;
    clearTimeout(detailTimer);
    detailTimer = setTimeout(drawDetail, Math.max(0, pause, zoomHoldUntil - now));
  }
  async function drawDetail() {
    if (detailBusy) { detailAgain = true; return; }
    detailBusy = true;
    const token = detailToken;
    try {
      const middle = $("viewport").getBoundingClientRect(), y = (middle.top + middle.bottom) / 2;
      const near = [];
      const far = [];
      for (const p of app.panels) {
        if (!p.near) { far.push(p); continue; }
        const r = p.el.getBoundingClientRect();
        near.push({ panel: p, dist: Math.abs((r.top + r.bottom) / 2 - y) });
      }
      for (const p of far) dropDetail(p);
      near.sort((a, b) => a.dist - b.dist);
      for (const { panel: p } of near.slice(2)) dropDetail(p);
      for (const { panel: p } of near.slice(0, 2)) {
        if (token !== detailToken || app.pinch || !app.zoomDetail) break;
        await drawPageDetail(p).catch(() => {   });
      }
    } finally {
      detailBusy = false;
      if (detailAgain) { detailAgain = false; scheduleDetail(); }
    }
  }
  const pageDetail = (p) => {
    const render = p.render;
    if (!render) return null;
    return render.querySelector(":scope > .pdf-detail") || render.querySelector("[data-background]")?.querySelector(":scope > .pdf-detail") || null;
  };
  function dropDetail(p) {
    const old = pageDetail(p);
    if (!old) return;
    if (old.localName === "canvas") {
      old.width = 0;
      old.height = 0;
    }
    old.remove();
    if (old.localName === "image") URL.revokeObjectURL(old.getAttribute("href"));
    else if (old.localName === "img") URL.revokeObjectURL(old.getAttribute("src"));
  }
  function detailBox(pdf, view, margin) {
    const mx = view.width * margin, my = view.height * margin;
    return [
      (Math.max(view.left - mx, pdf.left) - pdf.left) / pdf.width,
      (Math.max(view.top - my, pdf.top) - pdf.top) / pdf.height,
      (Math.min(view.right + mx, pdf.left + pdf.width) - pdf.left) / pdf.width,
      (Math.min(view.bottom + my, pdf.top + pdf.height) - pdf.top) / pdf.height,
    ];
  }
  async function drawPageDetail(p) {
    const background = p.view?.pdf_background, render = p.render;
    if (!background || !render || p.loading || !p.pdfReady) return;
    const width = p.el.clientWidth;
    const place = backgroundPlacement(background, p.size);
    const targetWidth = rasterWidthFor(width);
    const renderedWidth = p.rasterWidth > 0 ? Math.min(p.rasterWidth, targetWidth) : targetWidth;
    const capped = rasterTarget({ width: place.width, height: place.height }, renderedWidth * place.share, globalThis.devicePixelRatio || 1, app.displayQuality).capped;
    if (width <= renderedWidth * 1.22 && !capped) return dropDetail(p);
    const r = p.el.getBoundingClientRect(), view = $("viewport").getBoundingClientRect();
    const kx = r.width / p.size[0], ky = r.height / p.size[1];
    const pdf = { left: r.left + place.x * kx, top: r.top + place.y * ky, width: place.width * kx, height: place.height * ky };
    const seen = detailBox(pdf, view, 0);
    if (seen[2] <= seen[0] || seen[3] <= seen[1]) return dropDetail(p);
    const key = JSON.stringify([background, width, app.displayQuality?.scale, app.displayQuality?.megapixels, app.displayQuality?.webpPdf, globalThis.devicePixelRatio || 1]);
    const detail = pageDetail(p)?.detail;
    const have = detail?.key === key ? detail.box : null;
    const needsHorizontalDetail = have && (have[0] > seen[0] + 1e-3 || have[2] < seen[2] - 1e-3);
    if (have && !needsHorizontalDetail && have[1] <= seen[1] + 1e-3 && have[3] >= seen[3] - 1e-3) return;
    const kind = !app.displayQuality?.webpPdf && render.dataset.paper && !(p.inkItems > INK_HEAVY) ? "canvas" : "url";
    // Sharpen the visible region on zoom. Expand only if a later sideways pan needs more detail.
    const full = needsHorizontalDetail && rasterTarget(place, pdf.width, undefined, app.displayQuality);
    const box = full && !full.capped && Math.max(full.width, full.height) <= DETAIL_MAX_SIDE && full.width * full.height <= 6_000_000
      ? [0, 0, 1, 1]
      : detailBox(pdf, view, DETAIL_MARGIN);
    const stillCurrent = () => p.render === render && render.isConnected && p.el.clientWidth === width && app.zoomDetail;
    const tile = await app.backgrounds.region(background, pdf.width, box, app.displayQuality, kind, () => stillCurrent() && p.near);
    if (!stillCurrent()) {
      if (typeof tile.raster === "string") URL.revokeObjectURL(tile.raster);
      else if (tile.raster?.localName === "canvas") { tile.raster.width = 0; tile.raster.height = 0; }
      return;
    }
    const [x0, y0, x1, y1] = tile.box;
    const at = { x: place.x + x0 * place.width, y: place.y + y0 * place.height, width: (x1 - x0) * place.width, height: (y1 - y0) * place.height };
    let el;
    if (typeof tile.raster === "string") {
      if (render.dataset.paper) {
        const img = document.createElement("img");
        img.src = tile.raster;
        img.alt = "";
        img.draggable = false;
        el = placeRaster(img, at, p.size);
        el.className = "pdf-detail";
      } else {
        el = pdfImage(tile.raster, at);
        el.classList.add("pdf-detail");
      }
    } else {
      el = placeRaster(tile.raster, at, p.size);
      el.className = "pdf-detail";
    }
    el.detail = { key, box: tile.box };
    dropDetail(p);
    if (el.localName === "image") render.querySelector("[data-background]")?.append(el);
    else render.querySelector(":scope > svg")?.before(el);
  }
  function pdfImage(href, place) {
    const el = document.createElementNS(ns, "image");
    for (const [k, v] of Object.entries({ href, x: place.x, y: place.y, width: place.width, height: place.height, preserveAspectRatio: "none" }))
      el.setAttribute(k, v);
    return el;
  }
  return { ZOOM_DETAIL_PAUSE_MS, dropDetail, pdfImage, rasterWidthFor, scheduleDetail };
}
