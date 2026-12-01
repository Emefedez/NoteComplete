import { backgroundPlacement, openPdf } from "./pdf-background.js";
import { pdfFontName, pdfFontHash, isRegistered, registerFont } from "./fonts.js";
import { textBoxSize } from "./text-box.js";
import { overrides, spansOf, spansFor } from "./rich-spans.js";

const ns = "http://www.w3.org/2000/svg";
const OBJECT_NAMES = { image: "image", drawing: "drawing", form: "graphic", field: "form field", annotation: "annotation" };

export function toPage([x, y], transform, viewport, place) {
  const vx = transform[0] * x + transform[2] * y + transform[4];
  const vy = transform[1] * x + transform[3] * y + transform[5];
  return [place.x + (vx * place.width) / viewport.width, place.y + (vy * place.height) / viewport.height];
}
export function rectOnPage([x0, y0, x1, y1], transform, viewport, place) {
  const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map((c) => toPage(c, transform, viewport, place));
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

export function assignText(blocks, items) {
  const usable = (items || []).filter((i) => i?.str && Array.isArray(i.transform));
  for (const block of blocks) {
    for (const line of block.lines) {
      const tol = Math.max(1, block.size * 0.35);
      const parts = line.parts || [];
      let mine = usable
        .filter((i) => Math.abs(i.transform[5] - line.base) < tol && i.transform[4] >= line.x0 - tol && i.transform[4] <= line.x1 + tol * 0.5)
        .sort((a, b) => a.transform[4] - b.transform[4]);
      const engine = parts.map((p) => ({ str: p.text || "", transform: [1, 0, 0, 1, p.x0, line.base], width: p.x1 - p.x0 }));
      const bare = (list) => list.map((i) => i.str).join("").replace(/\s+/g, "");
      if (!mine.length || (bare(engine) && bare(engine) === bare(mine))) mine = engine;
      if (!mine.length) { line.pieces = [{ text: line.text, part: null }]; continue; }
      const partAt = (x) => parts.find((p) => x >= p.x0 - tol * 0.3 && x < p.x1 - tol * 0.1) || parts.slice().sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - x) - Math.abs((b.x0 + b.x1) / 2 - x))[0] || null;
      const raw = [];
      let end = null;
      for (const item of mine) {
        const gap = end == null ? 0 : item.transform[4] - end;
        const space = end != null && gap > block.size * 0.15 && !/\s$/.test(raw.at(-1)?.text || "") && !/^\s/.test(item.str);
        if (space) raw.at(-1).text += " ";
        raw.push({ text: item.str, part: partAt(item.transform[4]) });
        end = item.transform[4] + (item.width || 0);
      }
      const pieces = [];
      let lastSpace = true;
      for (const piece of raw) {
        let text = "";
        for (const c of piece.text) {
          const sp = /\s/.test(c);
          if (sp && lastSpace) continue;
          text += sp ? " " : c;
          lastSpace = sp;
        }
        if (!text) continue;
        const prev = pieces.at(-1);
        if (prev && prev.part === piece.part) prev.text += text;
        else pieces.push({ text, part: piece.part });
      }
      while (pieces.length && /\s$/.test(pieces.at(-1).text)) {
        pieces.at(-1).text = pieces.at(-1).text.replace(/\s+$/, "");
        if (!pieces.at(-1).text) pieces.pop();
      }
      line.pieces = pieces;
      line.text = pieces.map((p) => p.text).join("");
    }
  }
  return blocks;
}

export function nearestFamily(block) {
  if (block.mono) return "Courier New";
  if (block.serif) return "Times New Roman";
  return "Helvetica";
}

export function textBoxFor(block, { origin, scale, font, fontOf = null, layer = 0 }) {
  const text = block.lines.map((l) => l.text).join("\n");
  const size = Math.round(block.size * scale * 100) / 100;
  const lineHeight = block.lines.length > 1 && block.leading > 0 ? Math.round(block.leading * scale * 100) / 100 : 0;
  const ok = lineHeight >= size * 0.5 && lineHeight <= size * 6;
  const style = { font, size, bold: !!block.bold, italic: !!block.italic, rgba: block.rgba || [0, 0, 0, 1], ...(ok ? { lineHeight } : {}) };
  const align = block.align === 1 || block.align === 2 ? block.align : 0;
  const [x, base] = origin;
  const pieces = block.lines.flatMap((l, i) => [
    ...(l.pieces || [{ text: l.text, part: null }]).map((p) => ({ text: p.text, style: p.part ? overrides({ bold: p.part.bold, italic: p.part.italic, rgba: p.part.rgba, font: fontOf ? fontOf(p.part) : font }, style) : {} })),
    ...(i < block.lines.length - 1 ? [{ text: "\n", style: null }] : []),
  ]);
  for (let i = 0; i < pieces.length; i++) if (pieces[i].style === null) pieces[i].style = pieces[i - 1]?.style || {};
  const spans = spansFor(text, spansOf(pieces));
  return { text, style, align, spans, at: [x - 5, base - 8 - size] };
}

export function pdfEditController({ call, action, status, getPanels, getDoc, getActiveLayer, backgrounds, point, openText, selectNew, isBusy = () => false }) {
  let active = false;
  const cache = new Map();
  let hovered = null, lastDown = null;

  const key = (bg) => `${bg.resource_id}#${bg.page_index}`;
  async function pageInfo(p) {
    const bg = p.view?.pdf_background;
    if (!bg) return null;
    const k = key(bg);
    if (!cache.has(k)) {
      cache.set(k, (async () => {
        const [raw, pdf] = await Promise.all([
          call("pdfBlocks", { resource: bg.resource_id, pageIndex: bg.page_index }),
          backgrounds().document(bg.resource_id),
        ]);
        const page = await pdf.getPage(bg.page_index + 1);
        try {
          const viewport = page.getViewport({ scale: 1 });
          const content = await page.getTextContent().catch(() => ({ items: [] }));
          return { raw: assignText(raw.blocks, content.items), rawObjects: raw.objects || [], skipped: raw.skipped, viewport: { width: viewport.width, height: viewport.height, transform: viewport.transform, rotation: viewport.rotation } };
        } finally { page.cleanup(); }
      })().catch((e) => { cache.delete(k); throw e; }));
    }
    const info = await cache.get(k);
    const place = backgroundPlacement(bg, p.view.size);
    const onPage = (b) => ({ ...b, rect: rectOnPage(b.bbox, info.viewport.transform, info.viewport, place) });
    const blocks = info.raw.map(onPage), objects = info.rawObjects.map(onPage);
    return { ...info, bg, place, blocks, objects };
  }

  async function outline(p) {
    if (!active || !p?.view) return null;
    const info = await pageInfo(p).catch((e) => { status(e.message, true); return null; });
    if (!active || !info) return info;
    const stamp = `${key(info.bg)}|${p.view.size.join()}|${(info.bg.rect || []).join()}`;
    let layer = p.el.querySelector(":scope > .pdf-edit-layer");
    if (layer?.dataset.stamp === stamp) return info;
    layer?.remove();
    layer = document.createElementNS(ns, "svg");
    layer.setAttribute("class", "pdf-edit-layer");
    layer.setAttribute("viewBox", `0 0 ${p.view.size[0]} ${p.view.size[1]}`);
    layer.setAttribute("preserveAspectRatio", "none");
    layer.dataset.stamp = stamp;
    for (const b of [...info.objects, ...info.blocks]) {
      const r = document.createElementNS(ns, "rect");
      if (b.kind) { r.setAttribute("class", "object"); r.dataset.kind = b.kind; }
      const pad = 3;
      r.setAttribute("x", b.rect[0] - pad);
      r.setAttribute("y", b.rect[1] - pad);
      r.setAttribute("width", b.rect[2] + pad * 2);
      r.setAttribute("height", b.rect[3] + pad * 2);
      r.setAttribute("rx", 3);
      r.dataset.block = b.id;
      layer.append(r);
    }
    p.el.append(layer);
    return info;
  }

  const blockAt = (info, [x, y]) => {
    const pad = 4;
    return [...info.blocks, ...info.objects]
      .filter((b) => x >= b.rect[0] - pad && x <= b.rect[0] + b.rect[2] + pad && y >= b.rect[1] - pad && y <= b.rect[1] + b.rect[3] + pad)
      .sort((a, b) => a.rect[2] * a.rect[3] - b.rect[2] * b.rect[3])[0];
  };
  function mark(p, id) {
    for (const r of p.el.querySelectorAll(":scope > .pdf-edit-layer rect")) r.classList.toggle("hover", r.dataset.block === String(id));
  }

  async function hover(e, p) {
    if (!active || !p?.view?.pdf_background) return;
    const info = await outline(p);
    if (!info) return;
    const b = blockAt(info, point(e, p));
    const id = b ? `${p.index}:${b.id}` : null;
    if (id === hovered) return;
    if (hovered && !hovered.startsWith(`${p.index}:`)) for (const q of getPanels()) mark(q, null);
    hovered = id;
    mark(p, b?.id);
  }

  async function down(e, p) {
    if (!active) return false;
    e.preventDefault();
    if (!p.view?.pdf_background) {
      status("This page has no PDF behind it: Edit PDF works on pages from a PDF.");
      return true;
    }
    const info = await outline(p);
    if (!info) return true;
    const b = blockAt(info, point(e, p));
    if (!b) {
      lastDown = null;
      if (!info.blocks.length && !info.objects.length) status(info.skipped?.invisible ? "This page is a scan with a hidden OCR layer: nothing on it to edit." : "This page has no text or objects to edit.");
      else if (!info.blocks.length) status("This page has no text to edit (a scan, or text drawn as shapes); its objects can be moved.");
      return true;
    }
    mark(p, b.id);
    const now = Date.now(), again = lastDown && lastDown.page === p.index && lastDown.block === b.id && now - lastDown.at < 450;
    lastDown = { page: p.index, block: b.id, at: now };
    if (again) {
      lastDown = null;
      await (b.kind ? convertObject(p, info, b) : convert(p, info, b));
    } else status(b.kind ? `Double-click the ${OBJECT_NAMES[b.kind] || "object"} to move it.` : "Double-click the block to edit its text.");
    return true;
  }

  async function convert(p, info, b) {
    const doc = getDoc(), layerId = getActiveLayer(), layer = doc?.layers?.find((l) => l.id === layerId);
    if (!doc || isBusy()) return;
    if (!layer?.visible || layer.locked) return status("Select a visible, unlocked layer first.", true);
    if (info.viewport.rotation % 360 !== 0) return status("Pages turned in their PDF cannot be edited yet.", true);
    const { bg, place, viewport } = info;
    const scale = place.width / viewport.width;
    const text = b.lines.map((l) => l.text).join("\n");
    if (!text.trim()) return;
    const partKey = (st) => (st ? [st.font, st.program, !!st.bold, !!st.italic, !!st.serif, !!st.mono].join("|") : "");
    const resolveFont = async (st, chars) => {
      if (!st?.program) return nearestFamily(st || {});
      try {
        const missing = await call("pdfFontMissing", { resource: bg.resource_id, hash: st.program, text: chars });
        if (missing) return nearestFamily(st);
        const name = pdfFontName(st.font, st.program);
        const bytes = await call("pdfFont", { resource: bg.resource_id, pageIndex: bg.page_index, hash: st.program });
        return (await registerFont(name, bytes, { weight: st.bold ? "700" : "400", style: st.italic ? "italic" : "normal" })) ? name : nearestFamily(st);
      } catch { return nearestFamily(st); }
    };
    const groups = new Map();
    for (const line of b.lines) for (const piece of line.pieces || []) {
      if (!piece.part) continue;
      const g = groups.get(partKey(piece.part)) || { part: piece.part, text: "" };
      g.text += piece.text;
      groups.set(partKey(piece.part), g);
    }
    const resolved = new Map();
    for (const [k, g] of groups) resolved.set(k, await resolveFont(g.part, g.text));
    const font = resolved.get(partKey(b)) ?? await resolveFont(b, text);
    const fontOf = (part) => resolved.get(partKey(part)) || font;
    const first = b.lines[0];
    const origin = toPage([first.x0, first.base], viewport.transform, viewport, place);
    const box = textBoxFor(b, { origin, scale, font, fontOf, layer: layerId });
    const [w, h] = textBoxSize(box.text, box.style);
    const bounds = [box.at[0], box.at[1], Math.max(w, b.rect[2] + 12), h];
    status("Making the page without that text…");
    const bytes = await call("pdfWithout", { resource: bg.resource_id, pageIndex: bg.page_index, ops: b.ops });
    const id = `pdfedit-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      text: box.text, font_size: box.style.size, rgba: box.style.rgba, bold: box.style.bold, italic: box.style.italic, font: box.style.font,
      ...(box.align ? { align: box.align } : {}),
      ...(box.style.lineHeight ? { line_height: box.style.lineHeight } : {}),
      ...(box.spans.length ? { spans: box.spans } : {}),
    };
    await action("replacePdfText", {
      page: p.index,
      pages: [{ page: p.index, size: [...p.view.size], pdf: { resource: id, page_index: 0, ...(bg.rect ? { rect: bg.rect } : {}) } }],
      pdf: { id, base64: base64Of(bytes) },
      images: [{ base64: "", mime: "", bounds, layer: layerId, text: payload }],
    });
    status("The text is a text box now: type to change it. Undo puts the PDF's text back.");
    openText?.(p, [bounds[0] + 6, bounds[1] + 8 + box.style.size * 0.6]);
  }

  async function convertObject(p, info, o) {
    const doc = getDoc(), layerId = getActiveLayer(), layer = doc?.layers?.find((l) => l.id === layerId);
    if (!doc || isBusy()) return;
    if (!layer?.visible || layer.locked) return status("Select a visible, unlocked layer first.", true);
    const { bg } = info;
    status(`Taking the ${OBJECT_NAMES[o.kind] || "object"} out of the PDF…`);
    const alone = await call("pdfIsolate", { resource: bg.resource_id, pageIndex: bg.page_index, ops: o.ops, annots: o.annots });
    const png = await drawAlone(alone, o.bbox);
    if (!png) return status("That object draws nothing that can be shown on its own.", true);
    const bytes = await call("pdfWithout", { resource: bg.resource_id, pageIndex: bg.page_index, ops: o.ops, annots: o.annots });
    const id = `pdfedit-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const [x, y, w, h] = o.rect;
    await action("replacePdfText", {
      page: p.index,
      pages: [{ page: p.index, size: [...p.view.size], pdf: { resource: id, page_index: 0, ...(bg.rect ? { rect: bg.rect } : {}) } }],
      pdf: { id, base64: base64Of(bytes) },
      images: [{ base64: png.base64, mime: "image/png", bounds: [x, y, Math.max(w, 1), Math.max(h, 1)], layer: layerId }],
    });
    status("It is a picture on the page now: drag it to move it. Undo puts it back in the PDF.");
    selectNew?.(p);
  }

  async function drawAlone(bytes, bbox) {
    const pdf = await openPdf(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    try {
      const page = await pdf.getPage(1);
      const longer = Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1], 1);
      const scale = Math.min(6, Math.max(2, 2400 / longer));
      const viewport = page.getViewport({ scale });
      const [cx, cy, cw, ch] = rectOnPage(bbox, viewport.transform, viewport, { x: 0, y: 0, width: viewport.width, height: viewport.height });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(cw));
      canvas.height = Math.max(1, Math.ceil(ch));
      const context = canvas.getContext("2d");
      await page.render({ canvasContext: context, viewport, transform: [1, 0, 0, 1, -cx, -cy], background: "rgba(0,0,0,0)" }).promise;
      page.cleanup();
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let seen = false;
      for (let i = 3; i < pixels.length; i += 4 * 7) if (pixels[i]) { seen = true; break; }
      if (!seen) return null;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      canvas.width = canvas.height = 0;
      return { base64: base64Of(new Uint8Array(await blob.arrayBuffer())) };
    } finally {
      await pdf.loadingTask.destroy().catch(() => {   });
    }
  }

  function base64Of(bytes) {
    let s = "";
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function enter() {
    active = true;
    hovered = null;
    lastDown = null;
    status("Edit PDF: double-click text to edit it, or an image or drawing to move it.");
    for (const p of getPanels()) if (p.view?.pdf_background && (p.near || p.el.getBoundingClientRect().bottom > 0)) outline(p);
  }
  function leave() {
    if (!active) return;
    active = false;
    hovered = null;
    for (const layer of document.querySelectorAll(".pdf-edit-layer")) layer.remove();
    call("pdfEditClose").catch(() => {   });
  }
  function reset() {
    cache.clear();
    for (const layer of document.querySelectorAll(".pdf-edit-layer")) layer.remove();
  }
  const fontsAsked = new Set();
  async function fontsFor(p) {
    const bg = p?.view?.pdf_background;
    if (!bg) return;
    const wanted = new Set();
    for (const t of p.view.texts || []) for (const r of t.runs || []) if (pdfFontHash(r.font_family) && !isRegistered(r.font_family)) wanted.add(r.font_family);
    for (const family of wanted) {
      const asked = `${family}@${bg.resource_id}`;
      if (fontsAsked.has(asked)) continue;
      fontsAsked.add(asked);
      try {
        const bytes = await call("pdfFont", { resource: bg.resource_id, pageIndex: bg.page_index, hash: pdfFontHash(family) });
        const run = p.view.texts.flatMap((t) => t.runs || []).find((r) => r.font_family === family);
        await registerFont(family, bytes, { weight: run?.bold ? "700" : "400", style: run?.italic ? "italic" : "normal" });
      } catch {   }
    }
  }
  function refresh(p) {
    p?.el.querySelector(":scope > .pdf-edit-layer")?.remove();
    if (active && p?.view?.pdf_background) outline(p);
  }
  return { enter, leave, reset, refresh, fontsFor, hover, down, get active() { return active; } };
}
