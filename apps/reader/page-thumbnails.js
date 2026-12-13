import { backgroundPlacement } from "./pdf-background.js";
import { imageReady } from "./image-ready.js";

const THUMB_LRU_MAX = 40;

export function pageThumbnails({ call, paintTapes, pdfImage, syncPageMoveMenus, onReady, app }) {
  const thumbQueue = new Set();
  const thumbLru = new Map();
  let generation = 0;
  let thumbBusy = false;
  function resetThumbnails() {
    generation++;
    clearTimeout(thumbsTimer);
    thumbQueue.clear();
    thumbsDue.clear();
    markedPage = -1;
    for (const [panel, url] of thumbLru) {
      if (panel.thumbUrl === url) panel.thumbUrl = "";
      URL.revokeObjectURL(url);
    }
    thumbLru.clear();
  }
  function touchThumbUrl(panel) {
    const url = thumbLru.get(panel);
    if (!url) return;
    thumbLru.delete(panel);
    thumbLru.set(panel, url);
  }
  function recordThumbUrl(panel, url) {
    if (panel.thumbUrl && panel.thumbUrl !== url) URL.revokeObjectURL(panel.thumbUrl);
    thumbLru.delete(panel);
    panel.thumbUrl = url;
    thumbLru.set(panel, url);
    while (thumbLru.size > THUMB_LRU_MAX) {
      const [oldestPanel, oldestUrl] = thumbLru.entries().next().value;
      thumbLru.delete(oldestPanel);
      if (oldestPanel.thumbUrl === oldestUrl) {
        oldestPanel.thumbUrl = "";
        oldestPanel.thumbnailReady = false;
        oldestPanel.pageButton?.querySelector(".page-thumb")?.replaceChildren();
      }
      URL.revokeObjectURL(oldestUrl);
    }
  }
  function queueThumbnail(panel) { thumbQueue.add(panel); pumpThumbnails(); }
  async function pumpThumbnails() {
    if (thumbBusy) return;
    let next;
    for (const panel of thumbQueue) if (!next || panel.index < next.index) next = panel;
    if (!next) return;
    thumbQueue.delete(next);
    thumbBusy = true;
    try { await renderThumbnail(next); } finally { thumbBusy = false; pumpThumbnails(); }
  }
  async function renderThumbnail(panel) {
    if (panel.thumbnailLoading || panel.thumbnailReady || !app.doc) return;
    panel.thumbnailLoading = true;
    const note = generation, edits = pageEdits(panel), cache = app.backgrounds;
    try {
      const result = panel.view || (await call("view", { page: panel.index }));
      if (note !== generation) return;
      const render = document.createElement("div");
      render.innerHTML = result.svg;
      paintTapes(render, `t${panel.index}`);
      let cachedDrawable = null;
      let cachedPlace = null;
      if (result.pdf_background) {
        const place = backgroundPlacement(result.pdf_background, panel.size);
        const peeked = cache?.peekRaster?.(result.pdf_background) || null;
        if (typeof peeked === "string" && peeked) {
          try {
            const bgImage = new Image();
            await imageReady(bgImage, peeked);
            if (note !== generation) return;
            cachedDrawable = bgImage;
            cachedPlace = place;
          } catch {
            cachedDrawable = null;
          }
        } else if (peeked && peeked.width > 0 && peeked.height > 0) {
          cachedDrawable = peeked;
          cachedPlace = place;
        }
        if (!cachedDrawable) {
          const thumb = panel.pageButton.querySelector(".page-thumb");
          const width = Math.max(80, thumb?.clientWidth || 128);
          const image = await cache.image(result.pdf_background, panel.size, Math.min(width, 160) * place.share);
          if (note !== generation) return;
          render.querySelector("[data-background]")?.append(pdfImage(image, place));
        }
      }
      const source = render.querySelector(":scope > svg");
      const target = panel.pageButton.querySelector(".page-thumb");
      if (source && target) {
        const width = 256, height = Math.max(1, Math.round(width * panel.size[1] / panel.size[0]));
        let paperFill = "#ffffff";
        if (cachedDrawable) {
          const paperRect = source.querySelector("[data-background] > rect");
          if (paperRect) {
            paperFill = paperRect.getAttribute("fill") || "#ffffff";
            paperRect.setAttribute("fill", "none");
          }
        }
        source.setAttribute("width", width);
        source.setAttribute("height", height);
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(source)], { type: "image/svg+xml" }));
        const image = new Image();
        try {
          await imageReady(image, url);
          if (note !== generation || edits !== pageEdits(panel)) return;
          const canvas = document.createElement("canvas");
          canvas.width = width; canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (cachedDrawable && cachedPlace) {
            ctx.fillStyle = paperFill;
            ctx.fillRect(0, 0, width, height);
            const sx = width / panel.size[0], sy = height / panel.size[1];
            ctx.drawImage(cachedDrawable, cachedPlace.x * sx, cachedPlace.y * sy, cachedPlace.width * sx, cachedPlace.height * sy);
          }
          ctx.drawImage(image, 0, 0, width, height);
          const blob = await new Promise((done) => canvas.toBlob(done, "image/webp", 0.78));
          canvas.width = canvas.height = 0;
          if (!blob || note !== generation || edits !== pageEdits(panel)) return;
          const preview = new Image();
          preview.alt = "";
          preview.src = URL.createObjectURL(blob);
          recordThumbUrl(panel, preview.src);
          target.replaceChildren(preview);
        } finally { URL.revokeObjectURL(url); }
        panel.thumbnailReady = true;
        panel.thumbnailEdits = edits;
        panel.thumbnailPdf = Boolean(result.pdf_background);
        onReady?.(panel);
      }
    } catch {
    } finally {
      panel.thumbnailLoading = false;
      if (note === generation && edits !== pageEdits(panel)) updatePagePreview(panel, true);
    }
  }
  const thumbsDue = new Set();
  let thumbsTimer = 0;
  function refreshThumbnailsSoon() { clearTimeout(thumbsTimer); thumbsTimer = setTimeout(refreshThumbnails, 1200); }
  const pageEdits = (panel) => panel.edits || 0;
  function updatePagePreview(panel, drawing = false) {
    if (!(panel.thumbnailReady || drawing) || panel.thumbnailEdits === pageEdits(panel)) return;
    thumbsDue.add(panel);
    clearTimeout(thumbsTimer);
    thumbsTimer = setTimeout(refreshThumbnails, 1200);
  }
  function refreshThumbnails() {
    if (app.gesture || app.mutationPending > 0) { thumbsTimer = setTimeout(refreshThumbnails, 600); return; }
    const due = [...thumbsDue];
    thumbsDue.clear();
    for (const panel of due) {
      if (!app.panels.includes(panel) || panel.thumbnailEdits === pageEdits(panel)) continue;
      panel.thumbnailReady = false;
      queueThumbnail(panel);
    }
  }
  let markedPage = -1;
  function markPage() {
    app.panels[markedPage]?.pageButton?.removeAttribute("aria-current");
    if (markedPage < 0) for (const panel of app.panels) panel.pageButton?.removeAttribute("aria-current");
    app.panels[app.page]?.pageButton?.setAttribute("aria-current", "page");
    if (app.panels[app.page]) touchThumbUrl(app.panels[app.page]);
    markedPage = app.page;
    syncPageMoveMenus();
  }
  return { resetThumbnails, markPage, pageEdits, queueThumbnail, refreshThumbnailsSoon, thumbQueue, thumbsDue, updatePagePreview };
}
