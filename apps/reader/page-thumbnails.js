import { backgroundPlacement } from "./pdf-background.js";
import { imageReady } from "./image-ready.js";

export function pageThumbnails({ call, paintTapes, pdfImage, syncPageMoveMenus, app }) {
  const thumbQueue = new Set();
  let thumbBusy = false;
  function queueThumbnail(panel) { thumbQueue.add(panel); pumpThumbnails(); }
  async function pumpThumbnails() {
    if (thumbBusy) return;
    const next = [...thumbQueue].sort((a, b) => a.index - b.index)[0];
    if (!next) return;
    thumbQueue.delete(next);
    thumbBusy = true;
    try { await renderThumbnail(next); } finally { thumbBusy = false; pumpThumbnails(); }
  }
  async function renderThumbnail(panel) {
    if (panel.thumbnailLoading || panel.thumbnailReady || !app.doc) return;
    panel.thumbnailLoading = true;
    const note = app.epoch, edits = pageEdits(panel), cache = app.backgrounds;
    try {
      const result = panel.view || (await call("view", { page: panel.index }));
      if (note !== app.epoch) return;
      const render = document.createElement("div");
      render.innerHTML = result.svg;
      paintTapes(render, `t${panel.index}`);
      if (result.pdf_background) {
        const thumb = panel.pageButton.querySelector(".page-thumb");
        const width = Math.max(80, thumb?.clientWidth || 128);
        const place = backgroundPlacement(result.pdf_background, panel.size);
        const image = await cache.image(result.pdf_background, panel.size, Math.min(width, 160) * place.share);
        render.querySelector("[data-background]")?.append(pdfImage(image, place));
      }
      const source = render.querySelector(":scope > svg");
      const target = panel.pageButton.querySelector(".page-thumb");
      if (source && target) {
        const width = 256, height = Math.max(1, Math.round(width * panel.size[1] / panel.size[0]));
        source.setAttribute("width", width);
        source.setAttribute("height", height);
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(source)], { type: "image/svg+xml" }));
        const image = new Image();
        try {
          await imageReady(image, url);
          if (note !== app.epoch || edits !== pageEdits(panel)) return;
          const canvas = document.createElement("canvas");
          canvas.width = width; canvas.height = height;
          canvas.getContext("2d").drawImage(image, 0, 0, width, height);
          const blob = await new Promise((done) => canvas.toBlob(done, "image/webp", 0.78));
          canvas.width = canvas.height = 0;
          if (!blob || note !== app.epoch || edits !== pageEdits(panel)) return;
          const preview = new Image();
          preview.alt = "";
          preview.src = URL.createObjectURL(blob);
          if (panel.thumbUrl) URL.revokeObjectURL(panel.thumbUrl);
          panel.thumbUrl = preview.src;
          target.replaceChildren(preview);
        } finally { URL.revokeObjectURL(url); }
        panel.thumbnailReady = true;
        panel.thumbnailEdits = edits;
      }
    } catch {
    } finally {
      panel.thumbnailLoading = false;
      if (note === app.epoch && edits !== pageEdits(panel)) updatePagePreview(panel, true);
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
    markedPage = app.page;
    syncPageMoveMenus();
  }
  return { markPage, pageEdits, queueThumbnail, refreshThumbnailsSoon, thumbQueue, thumbsDue, updatePagePreview };
}
