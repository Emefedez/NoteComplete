import { PRESETS, SPACE, UNITS_PER_POINT, blankSize, insertAt, pdfPages, unitsToMm } from "./insert-pages.js";
import { PAPER_TEMPLATES, PAPER_COLORS, findPaperColor, buildPaperPdf } from "./paper-template.js";
import { backgroundPlacement, openPdf } from "./pdf-background.js";
import { prepareDocument } from "./media-import.js";
import { packPages } from "./page-export.js";
import { buildPageBackgroundChanges, bytesToBase64, formatBytes, parsePageSelection, shouldSuggestCompact, usedPdfPageIndices } from "./page-background.js";
import { refreshSelects } from "./select.js";

export function pageDialogs({ $, action, busy, call, status, app }) {
  let insertPdfSource = null;
  let requestedPage = null;
  let insertPage = null;
  let insertTemplate = "blank";
  let insertColor = "#ffffff";
  let pageBgTemplate = "grid";
  let pageBgColor = "#ffffff";

  function mountPaperPicker(stripEl, swatchesEl, getState, setState) {
    if (!stripEl || !swatchesEl) return () => {};
    const checkSvg = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-6.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    stripEl.replaceChildren();
    for (const tpl of PAPER_TEMPLATES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nd-paper-card";
      btn.setAttribute("role", "radio");
      btn.dataset.template = tpl.id;
      btn.innerHTML = `<span class="nd-paper-thumb" data-template="${tpl.id}"><span class="nd-paper-check">${checkSvg}</span></span><span class="nd-paper-name">${tpl.label}</span>`;
      btn.onclick = () => { setState({ template: tpl.id }); sync(); };
      stripEl.append(btn);
    }
    swatchesEl.replaceChildren();
    for (const sw of PAPER_COLORS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nd-swatch";
      btn.setAttribute("role", "radio");
      btn.dataset.color = sw.hex;
      btn.title = sw.label;
      btn.setAttribute("aria-label", sw.label);
      btn.style.setProperty("--swatch-color", sw.hex);
      btn.onclick = () => { setState({ color: sw.hex }); sync(); };
      swatchesEl.append(btn);
    }
    const sync = () => {
      const { template, color } = getState();
      const sw = findPaperColor(color);
      stripEl.style.setProperty("--nd-paper-bg", sw.hex);
      stripEl.style.setProperty("--nd-paper-line", sw.line);
      for (const b of stripEl.querySelectorAll(".nd-paper-card")) b.setAttribute("aria-checked", String(b.dataset.template === template));
      for (const b of swatchesEl.querySelectorAll(".nd-swatch")) b.setAttribute("aria-checked", String(b.dataset.color.toLowerCase() === sw.hex.toLowerCase()));
    };
    sync();
    return sync;
  }

  const syncInsertPicker = mountPaperPicker(
    $("insertPaperStrip"),
    $("insertColorSwatches"),
    () => ({ template: insertTemplate, color: insertColor }),
    ({ template, color }) => { if (template) insertTemplate = template; if (color) insertColor = color; },
  );
  const syncPageBgPicker = mountPaperPicker(
    $("pageBgPaperStrip"),
    $("pageBgColorSwatches"),
    () => ({ template: pageBgTemplate, color: pageBgColor }),
    ({ template, color }) => { if (template) pageBgTemplate = template; if (color) pageBgColor = color; updatePageBgDialog(); },
  );

  for (const [value, { label }] of Object.entries(PRESETS)) $("insertPreset").add(new Option(label, value));
  for (const [value, { label }] of Object.entries(SPACE)) $("insertSpace").add(new Option(label, value));
  $("insertPreset").onchange = () => {
    $("insertCustom").hidden = $("insertPreset").value !== "custom";
  };
  function openInsert(source, targetPage = null) {
    if (targetPage && app.panels[targetPage.index] !== targetPage) return;
    insertPage = targetPage;
    insertPdfSource = source;
    const isPdf = source?.kind === "pdf";
    const isProject = source?.kind === "project";
    const isImage = source?.kind === "image";
    const count = isPdf ? source.sizes.length : isProject ? source.pageCount : 1;
    $("insertTitle").textContent = isProject ? "Extend with note pages" : isImage ? "Extend with image page" : isPdf ? "Extend with PDF pages" : "Insert pages";
    $("insertSource").textContent = isProject
      ? `${source.name}: ${count} ${count === 1 ? "page" : "pages"} (converted to .nfedit).`
      : isImage
      ? `${source.name}: 1 page.`
      : isPdf
      ? `${source.name}: ${count} ${count === 1 ? "page" : "pages"}. The PDF keeps its scale; extra space is blank paper beside it.`
      : "Choose a paper predesign (blank, grid, dotted, ruled, or tinted) and page size.";
    if (!source) {
      try {
        const savedTpl = localStorage.getItem("notecomplete-new-template");
        const savedCol = localStorage.getItem("notecomplete-new-color");
        if (savedTpl && PAPER_TEMPLATES.some((t) => t.id === savedTpl)) insertTemplate = savedTpl;
        if (savedCol) insertColor = findPaperColor(savedCol).hex;
      } catch {}
      syncInsertPicker();
    }
    $("insertBlankOptions").hidden = !!source;
    $("insertPdfOptions").hidden = !isPdf && !isProject;
    const spaceRow = $("insertSpace")?.closest("label");
    if (spaceRow) spaceRow.hidden = !isPdf;
    const position = $("insertWhere");
    const pageLabel = targetPage ? `page ${targetPage.index + 1}` : "the current page";
    position.querySelector('[value="after"]').textContent = `After ${pageLabel}`;
    position.querySelector('[value="before"]').textContent = `Before ${pageLabel}`;
    position.value = source && !targetPage ? "end" : "after";
    const [w, h] = (targetPage ?? app.panels[app.page]).size.map(unitsToMm);
    $("insertWidth").value = Math.round(w);
    $("insertHeight").value = Math.round(h);
    $("insertCustom").hidden = $("insertPreset").value !== "custom";
    if (isPdf || isProject) {
      $("insertFrom").max = $("insertTo").max = count;
      $("insertFrom").value = 1;
      $("insertTo").value = count;
    }
    $("insertStatus").textContent = "";
    $("insertDialog").showModal();
  }
  $("insertBlank").onclick = () => app.doc && openInsert(null);
  function openDocumentImport(targetPage = null) {
    if (!app.doc || app.doc.canvas || busy()) return;
    requestedPage = targetPage;
    $("pdfPagesFile").click();
  }
  $("insertPdf").onclick = () => openDocumentImport();
  $("pdfPagesFile").onchange = async (event) => {
    const targetPage = requestedPage;
    requestedPage = null;
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || !app.doc) return;
    try {
      status(`Preparing ${file.name}…`);
      const prepared = await prepareDocument(file);
      if (prepared.kind === "pdf") {
        openInsert({ kind: "pdf", name: file.name, bytes: new Uint8Array(prepared.bytes), sizes: prepared.sizes }, targetPage);
      } else if (prepared.kind === "image") {
        openInsert({ kind: "image", name: file.name, sizes: prepared.sizes, image: prepared.image }, targetPage);
      } else if (prepared.kind === "text" || prepared.kind === "html") {
        status("Segmenting and converting to PDF…");
        const { markdownPdfHtml, renderMarkdownPdf } = await import("./markdown-pdf.js");
        let html;
        if (prepared.kind === "html") {
          html = prepared.text;
        } else {
          const imageMap = new Map((prepared.images || []).map((img) => [img.name, img.blob]));
          const imageUrl = imageMap.size
            ? async (src) => {
                const name = String(src || "").split("/").pop();
                const blob = imageMap.get(name);
                return blob ? URL.createObjectURL(blob) : null;
              }
            : null;
          html = await markdownPdfHtml({
            title: prepared.title,
            documentText: prepared.text,
            toHtml: (text) => call("markdownHtml", { text }),
            imageUrl,
            keepSource: true,
          });
        }
        const pdfBytes = await renderMarkdownPdf(html, prepared.title, { call, keepSource: prepared.kind === "text" });
        const sizes = await readPdfSizes(pdfBytes);
        if (!sizes.length) throw Error("Converted PDF has no pages.");
        openInsert({ kind: "pdf", name: `${prepared.title}.pdf`, bytes: pdfBytes, sizes }, targetPage);
      } else if (["note", "project", "notecomplete", "notebook"].includes(prepared.kind)) {
        status(`Converting ${file.name} to .nfedit…`);
        const projectBytes = await call("convertToProject", {
          ...prepared,
          project: prepared.kind === "project",
          notecomplete: prepared.kind === "notecomplete",
          notebook: prepared.kind === "notebook",
          name: file.name,
        });
        const bytes = projectBytes instanceof Uint8Array ? projectBytes : new Uint8Array(projectBytes);
        const summary = await call("extractNoteSummary", { bytes, maxPages: 0 });
        if (!summary?.pages) throw Error(`${file.name} has no pages.`);
        openInsert({ kind: "project", name: file.name, bytes, pageCount: summary.pages }, targetPage);
      } else {
        throw Error(`Unsupported format for extending a notebook: ${file.name}`);
      }
      status("");
    } catch (error) {
      status(`Could not import ${file.name}: ${error.message}`, true);
    }
  };
  async function noteUnitsPerPoint(index = app.page) {
    const view = app.panels[index]?.view;
    if (!view?.pdf_background || !app.backgrounds) return UNITS_PER_POINT;
    try {
      const pdf = await app.backgrounds.document(view.pdf_background.resource_id);
      const p = await pdf.getPage(view.pdf_background.page_index + 1);
      const width = p.getViewport({ scale: 1 }).width;
      p.cleanup();
      const ratio = backgroundPlacement(view.pdf_background, view.size).width / width;
      return Number.isFinite(ratio) && ratio > 0 ? ratio : UNITS_PER_POINT;
    } catch {
      return UNITS_PER_POINT;
    }
  }
  $("insertCancel").onclick = () => $("insertDialog").close();
  $("insertConfirm").onclick = async () => {
    if (!app.doc || busy()) return;
    if (insertPage && app.panels[insertPage.index] !== insertPage) {
      $("insertStatus").textContent = "The pages have changed. Choose the destination page again.";
      return;
    }
    const anchor = insertPage?.index ?? app.page;
    const at = insertAt($("insertWhere").value, anchor, app.doc.pages);
    if (insertPdfSource?.kind === "project") {
      const count = insertPdfSource.pageCount;
      const from = Math.max(1, Math.min(count, Number($("insertFrom").value) || 1)) - 1;
      const to = Math.max(from + 1, Math.min(count, Number($("insertTo").value) || count)) - 1;
      $("insertDialog").close();
      await action("insertProjectPages", { at, bytes: insertPdfSource.bytes, from, to, focus: at });
      return;
    }
    if (insertPdfSource?.kind === "image") {
      $("insertDialog").close();
      await action("insertPages", { at, pages: [{ size: insertPdfSource.sizes[0] }], focus: at });
      await action("image", { page: at, image: { ...insertPdfSource.image, layer: app.activeLayer ?? 0 } });
      return;
    }
    let pages, pdf;
    if (insertPdfSource?.kind === "pdf") {
      const count = insertPdfSource.sizes.length;
      const from = Math.max(1, Math.min(count, Number($("insertFrom").value) || 1)) - 1;
      const to = Math.max(from + 1, Math.min(count, Number($("insertTo").value) || count)) - 1;
      const id = "pdf-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
      pages = pdfPages(id, insertPdfSource.sizes, from, to, $("insertSpace").value, await noteUnitsPerPoint(anchor));
      pdf = { id, base64: bytesToBase64(insertPdfSource.bytes) };
    } else {
      const size = blankSize($("insertPreset").value, app.panels[app.page].size, [Number($("insertWidth").value), Number($("insertHeight").value)]);
      if (size.some((v) => !(v >= 10))) {
        $("insertStatus").textContent = "Enter a width and height of at least 20 mm.";
        return;
      }
      const count = Math.max(1, Math.min(100, Number($("insertCount").value) || 1));
      const sizes = Array.from({ length: count }, () => size);
      const paperPdf = buildPaperPdf({ sizes, template: insertTemplate, color: insertColor });
      if (paperPdf.byteLength) {
        const id = "paper-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
        const upp = await noteUnitsPerPoint(anchor);
        const ptSizes = sizes.map(([w, h]) => [w / upp, h / upp]);
        pages = pdfPages(id, ptSizes, 0, count - 1, "none", upp);
        pdf = { id, base64: bytesToBase64(paperPdf) };
      } else {
        pages = sizes.map((s) => ({ size: s }));
      }
    }
    $("insertDialog").close();
    await action("insertPages", { at, pages, pdf, focus: at });
  };
  let pageBgState = { existing: [], uploaded: null, sizesCache: new Map(), compactTouched: false };
  async function readPdfSizes(bytes) {
    const pdf = await openPdf(bytes.slice());
    const sizes = [];
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i), viewport = p.getViewport({ scale: 1 });
        sizes.push([viewport.width, viewport.height]);
        p.cleanup();
      }
    } finally {
      await pdf.loadingTask.destroy();
    }
    return sizes;
  }
  async function ensureBgPdfSizes(sourceKey) {
    if (sourceKey === "none") return [];
    if (sourceKey === "uploaded") return pageBgState.uploaded?.sizes || [];
    if (pageBgState.sizesCache.has(sourceKey)) return pageBgState.sizesCache.get(sourceKey);
    if (!app.backgrounds) return [];
    const pdf = await app.backgrounds.document(sourceKey);
    const sizes = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i), viewport = p.getViewport({ scale: 1 });
      sizes.push([viewport.width, viewport.height]);
      p.cleanup();
    }
    pageBgState.sizesCache.set(sourceKey, sizes);
    return sizes;
  }
  async function extractPdfPagesAsCompactPdf(bytes, indices, title) {
    const src = await openPdf(bytes.slice());
    const drawn = [];
    try {
      for (const i of indices) {
        const p = await src.getPage(i + 1);
        const vp1 = p.getViewport({ scale: 1 });
        const scale = Math.min(2.2, Math.max(1, 2200 / Math.max(vp1.width, vp1.height)));
        const viewport = p.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await p.render({ canvasContext: ctx, viewport }).promise;
        p.cleanup();
        const blob = await new Promise((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(Error("Could not render PDF page."))), "image/jpeg", 0.86),
        );
        drawn.push({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          widthPx: canvas.width,
          heightPx: canvas.height,
          widthPt: vp1.width,
          heightPt: vp1.height,
        });
        canvas.width = canvas.height = 0;
      }
    } finally {
      await src.loadingTask.destroy();
    }
    const { data, layout } = packPages(drawn);
    return await call("jpegPagesPdf", { data, layout, title });
  }
  function updatePageBgDialog() {
    const sourceVal = $("pageBgSource").value;
    const isNone = sourceVal === "none";
    const isTemplate = sourceVal === "template";
    const isUploaded = sourceVal === "uploaded" && !!pageBgState.uploaded;
    $("pageBgPdfOptions").hidden = isNone || isTemplate;
    if ($("pageBgTemplateOptions")) $("pageBgTemplateOptions").hidden = !isTemplate;
    $("pageBgPicked").hidden = !isUploaded;
    if (isUploaded) {
      const up = pageBgState.uploaded;
      $("pageBgPicked").textContent = `${up.name} (${up.sizes.length} page${up.sizes.length === 1 ? "" : "s"}, ${formatBytes(up.bytes.length)})`;
    }
    const parsed = parsePageSelection($("pageBgTarget").value, app.doc?.pages || 0);
    $("pageBgError").hidden = !parsed.error;
    $("pageBgError").textContent = parsed.error || "";
    const sizes = isNone || isTemplate ? [] : isUploaded ? pageBgState.uploaded.sizes : pageBgState.sizesCache.get(sourceVal) || [];
    if (!isNone && !isTemplate && sizes.length) $("pageBgFrom").max = String(sizes.length);
    const noteEl = $("pageBgSizeNote");
    noteEl.classList.remove("warn");
    if (isNone) {
      $("pageBgCompactRow").hidden = true;
      noteEl.textContent = parsed.indices
        ? `Clears PDF background on ${parsed.indices.length} page${parsed.indices.length === 1 ? "" : "s"}. Unused PDFs are pruned when exporting or compacting.`
        : "Clears the PDF background to plain paper.";
      $("pageBgApply").disabled = !!parsed.error;
      return;
    }
    if (isTemplate) {
      $("pageBgCompactRow").hidden = true;
      const tplLabel = PAPER_TEMPLATES.find((t) => t.id === pageBgTemplate)?.label || "Blank";
      const colLabel = findPaperColor(pageBgColor).label;
      noteEl.textContent = parsed.indices
        ? `Applies ${colLabel} ${tplLabel.toLowerCase()} paper to ${parsed.indices.length} page${parsed.indices.length === 1 ? "" : "s"}.`
        : `Applies ${colLabel} ${tplLabel.toLowerCase()} paper.`;
      $("pageBgApply").disabled = !!parsed.error;
      return;
    }
    if (!sizes.length) {
      $("pageBgCompactRow").hidden = true;
      noteEl.textContent = isUploaded ? "" : "Loading PDF info…";
      $("pageBgApply").disabled = !!parsed.error || (sourceVal === "uploaded" && !isUploaded);
      return;
    }
    const startPdf = Math.max(0, Math.min(sizes.length - 1, (Number($("pageBgFrom").value) || 1) - 1));
    const used = usedPdfPageIndices({
      noteCount: parsed.indices?.length || 1,
      pdfPageCount: sizes.length,
      startPdfPage: startPdf,
      mode: $("pageBgMode").value,
    });
    if (isUploaded) {
      const up = pageBgState.uploaded;
      const suggest = shouldSuggestCompact(up.bytes.length, up.sizes.length, used.length);
      $("pageBgCompactRow").hidden = used.length >= up.sizes.length;
      if (!pageBgState.compactTouched) $("pageBgCompact").checked = suggest;
      const compact = !$("pageBgCompactRow").hidden && $("pageBgCompact").checked;
      if (compact) {
        noteEl.textContent = `Extracts ${used.length} of ${up.sizes.length} pages (~${formatBytes(used.length * 160 * 1024)} est. instead of ${formatBytes(up.bytes.length)}).`;
      } else if (suggest) {
        noteEl.textContent = `Warning: keeping full PDF embeds ${formatBytes(up.bytes.length)} even though only ${used.length} of ${up.sizes.length} pages are used.`;
        noteEl.classList.add("warn");
      } else {
        noteEl.textContent = `Embeds ${formatBytes(up.bytes.length)}${$("pageBgMode").value === "sequence" && parsed.indices && startPdf + parsed.indices.length > sizes.length ? " (PDF reaches its last page and repeats it)" : ""}.`;
        if (up.bytes.length >= 4 * 1024 * 1024) noteEl.classList.add("warn");
      }
    } else {
      $("pageBgCompactRow").hidden = true;
      const existing = pageBgState.existing.find((e) => e.id === sourceVal);
      noteEl.textContent = `Reuses PDF already in note (${existing ? formatBytes(existing.bytes) : "in note"}, +0 B added).`;
    }
    $("pageBgApply").disabled = !!parsed.error;
  }
  async function openPageBackground(initialTarget = String(app.page + 1)) {
    if (!app.doc || app.doc.canvas || busy()) return;
    pageBgState = {
      existing: await call("pdfResources").catch(() => []),
      uploaded: null,
      sizesCache: pageBgState.sizesCache,
      compactTouched: false,
    };
    const select = $("pageBgSource");
    select.replaceChildren();
    const currentRes = app.panels[app.page]?.view?.pdf_background?.resource_id;
    for (const [idx, item] of pageBgState.existing.entries()) {
      const label = `${item.id === currentRes ? "Current PDF in note" : `PDF #${idx + 1} in note`} (${formatBytes(item.bytes)}, +0 B)`;
      select.add(new Option(label, item.id));
    }
    select.add(new Option("Paper predesign (Grid / Dotted / Ruled / Color)", "template"));
    select.add(new Option("Plain white paper (clear PDF)", "none"));
    if (currentRes && pageBgState.existing.some((e) => e.id === currentRes)) select.value = currentRes;
    else select.value = "template";
    syncPageBgPicker();
    $("pageBgTarget").value = initialTarget;
    $("pageBgFrom").value = String((app.panels[app.page]?.view?.pdf_background?.page_index ?? 0) + 1);
    $("pageBgMode").value = "sequence";
    $("pageBgSizeMode").value = "fit";
    $("pageBgCompact").checked = false;
    refreshSelects($("pageBgDialog"));
    updatePageBgDialog();
    if (select.value !== "none" && select.value !== "template") {
      ensureBgPdfSizes(select.value).then(() => { if ($("pageBgDialog").open) updatePageBgDialog(); }).catch(() => {});
    }
    $("pageBgDialog").showModal();
  }
  $("changePageBg").onclick = () => openPageBackground(String(app.page + 1));
  $("pagesChangeBg").onclick = () => openPageBackground(String(app.page + 1));
  if ($("navPageBg")) $("navPageBg").onclick = () => openPageBackground(String(app.page + 1));
  $("pageBgTargetCurrent").onclick = () => { $("pageBgTarget").value = String(app.page + 1); updatePageBgDialog(); };
  $("pageBgTargetAll").onclick = () => { $("pageBgTarget").value = app.doc?.pages > 1 ? `1-${app.doc.pages}` : "1"; updatePageBgDialog(); };
  $("pageBgTarget").oninput = updatePageBgDialog;
  $("pageBgFrom").oninput = updatePageBgDialog;
  $("pageBgMode").onchange = updatePageBgDialog;
  $("pageBgSizeMode").onchange = updatePageBgDialog;
  $("pageBgCompact").onchange = () => { pageBgState.compactTouched = true; updatePageBgDialog(); };
  $("pageBgSource").onchange = () => {
    const val = $("pageBgSource").value;
    updatePageBgDialog();
    if (val !== "none" && val !== "template" && val !== "uploaded") {
      ensureBgPdfSizes(val).then(() => { if ($("pageBgDialog").open) updatePageBgDialog(); }).catch((e) => status(e.message, true));
    }
  };
  $("pageBgPick").onclick = () => $("pdfBgFile").click();
  $("pdfBgFile").onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || !app.doc) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sizes = await readPdfSizes(bytes);
      pageBgState.uploaded = { name: file.name, bytes, sizes };
      pageBgState.compactTouched = false;
      const select = $("pageBgSource");
      let opt = select.querySelector('option[value="uploaded"]');
      if (!opt) {
        opt = new Option("", "uploaded");
        select.prepend(opt);
      }
      opt.textContent = `${file.name} (${formatBytes(bytes.length)})`;
      select.value = "uploaded";
      refreshSelects($("pageBgDialog"));
      $("pageBgFrom").value = "1";
      updatePageBgDialog();
    } catch (error) {
      status(`Could not read that PDF: ${error.message}`, true);
    }
  };
  $("pageBgCancel").onclick = () => $("pageBgDialog").close();
  $("pageBgApply").onclick = async () => {
    if (!app.doc || busy()) return;
    const parsed = parsePageSelection($("pageBgTarget").value, app.doc.pages);
    if (parsed.error) return updatePageBgDialog();
    const noteIndices = parsed.indices;
    const currentSizes = app.panels.map((p) => p.size);
    const sourceVal = $("pageBgSource").value;
    if (sourceVal === "none") {
      $("pageBgDialog").close();
      const pages = buildPageBackgroundChanges({ noteIndices, currentSizes, source: { kind: "none" } });
      await action("setPageBackgrounds", { pages, focus: noteIndices[0] });
      return;
    }
    if (sourceVal === "template") {
      $("pageBgDialog").close();
      const targetSize = currentSizes[noteIndices[0]] || app.panels[app.page]?.size || [1091.34, 1543.46];
      const paperPdf = buildPaperPdf({ sizes: [targetSize], template: pageBgTemplate, color: pageBgColor });
      if (!paperPdf.byteLength) {
        const pages = buildPageBackgroundChanges({ noteIndices, currentSizes, source: { kind: "none" } });
        await action("setPageBackgrounds", { pages, focus: noteIndices[0] });
        return;
      }
      const upp = await noteUnitsPerPoint();
      const ptSize = [targetSize[0] / upp, targetSize[1] / upp];
      const id = "paper-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
      const pages = buildPageBackgroundChanges({
        noteIndices,
        currentSizes,
        source: { kind: "pdf", resourceId: id, pdfSizes: [ptSize] },
        startPdfPage: 0,
        mode: "repeat",
        sizeMode: "fit",
        unitsPerPoint: upp,
      });
      await action("setPageBackgrounds", { pages, pdf: { id, base64: bytesToBase64(paperPdf) }, focus: noteIndices[0] });
      return;
    }
    const startPdf = Math.max(0, (Number($("pageBgFrom").value) || 1) - 1);
    const mode = $("pageBgMode").value;
    const sizeMode = $("pageBgSizeMode").value;
    const upp = await noteUnitsPerPoint();
    if (sourceVal === "uploaded") {
      const up = pageBgState.uploaded;
      if (!up) return;
      const used = usedPdfPageIndices({ noteCount: noteIndices.length, pdfPageCount: up.sizes.length, startPdfPage: startPdf, mode });
      const useCompact = !$("pageBgCompactRow").hidden && $("pageBgCompact").checked && used.length < up.sizes.length;
      let pdfBytes = up.bytes;
      let remap = null;
      if (useCompact) {
        $("pageBgApply").disabled = true;
        $("pageBgSizeNote").textContent = `Extracting ${used.length} page${used.length === 1 ? "" : "s"}…`;
        try {
          pdfBytes = await extractPdfPagesAsCompactPdf(up.bytes, used, up.name);
          remap = new Map(used.map((srcIdx, i) => [srcIdx, i]));
        } catch (error) {
          updatePageBgDialog();
          return status(`Could not extract PDF pages: ${error.message}`, true);
        }
      }
      const id = "pdf-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
      const pages = buildPageBackgroundChanges({
        noteIndices,
        currentSizes,
        source: { kind: "pdf", resourceId: id },
        pdfSizesPt: up.sizes,
        startPdfPage: startPdf,
        mode,
        sizeMode,
        unitsPerPoint: upp,
        remapIndices: remap,
      });
      $("pageBgDialog").close();
      await action("setPageBackgrounds", { pages, pdf: { id, base64: bytesToBase64(pdfBytes) }, focus: noteIndices[0] });
      return;
    }
    const sizesPt = await ensureBgPdfSizes(sourceVal);
    const pages = buildPageBackgroundChanges({
      noteIndices,
      currentSizes,
      source: { kind: "pdf", resourceId: sourceVal },
      pdfSizesPt: sizesPt,
      startPdfPage: startPdf,
      mode,
      sizeMode,
      unitsPerPoint: upp,
    });
    $("pageBgDialog").close();
    await action("setPageBackgrounds", { pages, focus: noteIndices[0] });
  };
  async function appendPdf(bytes, name = "PDF") {
    if (!app.doc) throw Error("No note is open.");
    const sizes = await readPdfSizes(bytes);
    if (!sizes.length) throw Error(`${name} has no pages.`);
    const id = "pdf-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
    const at = app.doc.pages;
    const pages = pdfPages(id, sizes, 0, sizes.length - 1, "none", await noteUnitsPerPoint());
    await action("insertPages", { at, pages, pdf: { id, base64: bytesToBase64(bytes) }, focus: at });
    return sizes.length;
  }
  return { openPageBackground, appendPdf, openDocumentImport };
}
