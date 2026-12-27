import { BUILTIN_PRESET_LIST, CHEAT_SHEET, loadSavedStyles, printStyleCss, setupPrintStyles } from './print-styles.js';
import { codeCopyTab } from './code-copy.js';
import { UNITS_PER_POINT } from './insert-pages.js';
import { icon } from './icons.js';

import { splitMarkdownSections, parseDocumentStyleHint, filterMarkdownSections, markdownAssetResolver } from './print-reduced-color.js';

export const IMAGE_TYPES = [
  { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg', ext: 'jpg', quality: 0.88, hint: 'small, photos and scans' },
  { id: 'webp', label: 'WebP', mime: 'image/webp', ext: 'webp', quality: 0.85, hint: 'smallest' },
  { id: 'png', label: 'PNG', mime: 'image/png', ext: 'png', hint: 'lossless, larger' },
];
const PAGE_WIDTH = 1800;

export function packPages(pages) {
  const total = pages.reduce((n, p) => n + p.bytes.length, 0), data = new Uint8Array(total), layout = [];
  let offset = 0;
  for (const p of pages) {
    data.set(p.bytes, offset);
    layout.push({ offset, length: p.bytes.length, widthPx: p.widthPx, heightPx: p.heightPx, widthPt: p.widthPt, heightPt: p.heightPt });
    offset += p.bytes.length;
  }
  return { data, layout: JSON.stringify(layout) };
}

export async function pageSvg(p, { pdfImage, backgroundPlacement, chinese = null } = {}) {
  const svg = p.render.querySelector(':scope > svg').cloneNode(true);
  if (p.render.dataset.paper) {
    svg.querySelector('[data-background] > rect')?.setAttribute('fill', p.render.dataset.paper);
    svg.style.isolation = 'isolate';
  }
  if (chinese) {
    const ruby = chinese.ruby();
    if (ruby && !svg.querySelector('.zh-ruby')) await chinese.rubySvg(svg, { force: true }).catch(() => {});
    if (!ruby) for (const g of svg.querySelectorAll('.zh-ruby')) g.remove();
    await chinese.embedFont(svg);
  }
  for (const detail of svg.querySelectorAll('.pdf-detail')) detail.remove();
  const raster = p.render.querySelector(':scope > canvas.pdf-raster');
  const imgRaster = !raster && p.render.querySelector(':scope > img.pdf-raster');
  if (raster && p.view?.pdf_background && pdfImage && backgroundPlacement)
    svg.querySelector('[data-background]')?.append(pdfImage(raster.toDataURL('image/png'), backgroundPlacement(p.view.pdf_background, p.size)));
  else if (imgRaster && p.view?.pdf_background && pdfImage && backgroundPlacement)
    svg.querySelector('[data-background]')?.append(pdfImage(imgRaster.getAttribute('src'), backgroundPlacement(p.view.pdf_background, p.size)));
  for (const image of svg.querySelectorAll('image[href^="blob:"]')) {
    const blob = await (await fetch(image.getAttribute('href'))).blob();
    image.setAttribute('href', await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }));
  }
  return svg;
}

const blobOf = (canvas, type, quality) => new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(Error('This page could not be drawn.'))), type, quality));

export function trimTextLines(text, upToLine) {
  const limit = Math.floor(Number(upToLine));
  if (!text || !(limit >= 1)) return text || '';
  const lines = String(text).split('\n');
  return lines.length > limit ? lines.slice(0, limit).join('\n') : String(text);
}

export function lineLimitTexts({ documentText = '', notesText = '' } = {}, upToLine) {
  const limit = Math.floor(Number(upToLine));
  if (!(limit >= 1)) return { documentText, notesText };
  const docLines = String(documentText || '').split('\n').length;
  return {
    documentText: markdownAssetResolver(documentText)(trimTextLines(documentText, limit)),
    notesText: limit >= docLines ? notesText : '',
  };
}

const escapeAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const isLandscapePage = (img) => Number(img?.widthPt) > Number(img?.heightPt);

export function pagesPrintHtml(images, title = '') {
  const css = images.map((img, i) => `@page p${i} { size: ${isLandscapePage(img) ? 'A4 landscape' : 'A4'}; margin: 0; }`).join('\n');
  const pages = images.map((img, i) => `<div class="ink-page${isLandscapePage(img) ? ' landscape' : ''}" style="page:p${i}"><img src="${escapeAttr(img.src)}" alt="" /></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeAttr(title || 'Document')}</title><style>
@page { size: A4; margin: 0; }
html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
.ink-page { width: 210mm; height: 297mm; margin: 0; padding: 0; box-sizing: border-box; overflow: hidden; display: flex; align-items: center; justify-content: center; page-break-after: always; break-after: page; page-break-inside: avoid; break-inside: avoid; }
.ink-page.landscape { width: 297mm; height: 210mm; }
.ink-page:last-child { page-break-after: auto; break-after: auto; }
.ink-page img { display: block; width: 100%; height: 100%; object-fit: contain; margin: 0; padding: 0; }
${css}
</style></head><body>${pages}</body></html>`;
}

export function pagesPreviewHtml(images, title = '') {
  const css = images.map((img, i) => `@page p${i} { size: ${isLandscapePage(img) ? 'A4 landscape' : 'A4'}; margin: 0; }`).join('\n');
  const pages = images.map((img, i) => `<div class="nc-print-section ink-page${isLandscapePage(img) ? ' landscape' : ''}" data-nc-section="${i}" style="page:p${i}"><span class="ink-page-num">Page ${i + 1}</span><img src="${escapeAttr(img.src)}" alt="Page ${i + 1}" /></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeAttr(title || 'Document')}</title><style>
@page { size: A4; margin: 0; }
html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
.ink-page { width: 210mm; height: 297mm; margin: 0; padding: 0; box-sizing: border-box; overflow: hidden; display: flex; align-items: center; justify-content: center; page-break-after: always; break-after: page; page-break-inside: avoid; break-inside: avoid; }
.ink-page.landscape { width: 297mm; height: 210mm; }
.ink-page:last-child { page-break-after: auto; break-after: auto; }
.ink-page img { display: block; width: 100%; height: 100%; object-fit: contain; margin: 0; padding: 0; }
.ink-page-num { display: none; }
${css}
</style><style id="nc-preview-only">
@media screen {
  html {
    background: #dde1e8; height: 100%; overflow-y: auto; overflow-x: hidden;
    scrollbar-gutter: stable; scrollbar-width: thin;
    scrollbar-color: rgba(100, 110, 130, 0.45) transparent;
  }
  html::-webkit-scrollbar { width: 10px; height: 10px; }
  html::-webkit-scrollbar-track { background: transparent; }
  html::-webkit-scrollbar-thumb { background: rgba(100, 110, 130, 0.42); border-radius: 999px; border: 2px solid transparent; background-clip: padding-box; }
  body { height: auto; padding: 18px 16px 36px; display: flex; flex-direction: column; align-items: center; gap: 18px; }
  .nc-print-section.ink-page, .nc-print-section.ink-page.landscape {
    position: relative; width: min(210mm, calc(100% - 16px)); height: auto; background: #fff;
    border-radius: 4px; padding: 8px; box-sizing: border-box;
    border: 2px solid transparent; cursor: pointer;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.14), 0 10px 26px rgba(15, 23, 42, 0.14);
    transition: opacity 120ms ease, border-color 120ms ease, filter 120ms ease;
  }
  .nc-print-section.ink-page img { width: 100%; height: auto; }
  .nc-print-section.ink-page:hover { border-color: rgba(36, 93, 196, 0.55); }
  .nc-print-section.ink-page[data-excluded="true"] { opacity: .32; filter: grayscale(1); }
  .nc-print-section.ink-page[data-excluded="true"]::after {
    content: "Excluded"; position: absolute; top: 12px; right: 12px; padding: 2px 9px;
    border-radius: 999px; background: #6b7280; color: #fff; font: 600 11px/1.6 system-ui, sans-serif;
  }
  .ink-page-num {
    display: inline-block; position: absolute; top: 12px; left: 12px; padding: 1px 8px;
    border-radius: 999px; background: rgba(15, 23, 42, 0.65); color: #fff;
    font: 600 11px/1.6 system-ui, sans-serif;
  }
}
@media print {
  .nc-print-section[data-excluded="true"], .ink-page-num { display: none !important; }
}
</style></head><body>${pages}</body></html>`;
}

export function markdownPdfTarget({ sourceName, title } = {}) {
  const leaf = sourceName?.split(/[\\/]/).pop() || '';
  const markdown = /\.(md|markdown)$/i.test(leaf);
  const base = markdown ? leaf.slice(0, leaf.lastIndexOf('.')) : title;
  const name = String(base || 'Document').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'Document';
  return { title: name, downloadName: markdown ? `${name}.pdf` : `${name}-text.pdf` };
}

export function pageExporter({
  pageCanvas,
  call,
  documentInfo,
  currentPage,
  currentPanel = () => null,
  pdfImage,
  backgroundPlacement,
  chinese = null,
  filename,
  download,
  jobs,
  status,
  markdownPdfInfo = () => ({ title: '', documentText: '', notesText: '' }),
  markdownPdfHtml = null,
  toHtml = null,
  imageUrl = null,
  save = () => {},
  busy = () => false,
  closeMenus = () => {},
  $ = null,
  doc = typeof document !== 'undefined' ? document : null,
}) {
  async function draw(index) {
    const { canvas, scale } = await pageCanvas(index, PAGE_WIDTH, { exporting: true });
    const widthPt = canvas.width / scale / UNITS_PER_POINT, heightPt = canvas.height / scale / UNITS_PER_POINT;
    return { canvas, widthPt, heightPt };
  }
  async function pdf(pageIndices = null) {
    const { pages, title } = documentInfo();
    if (!pages) return;
    const indices = Array.isArray(pageIndices) && pageIndices.length
      ? pageIndices.filter((i) => i >= 0 && i < pages)
      : Array.from({ length: pages }, (_, i) => i);
    if (!indices.length) return status('No pages selected to export.', true);
    const name = filename();
    const withMd = Boolean($?.('pdfWithMd')?.checked);
    let stopped = false;
    const job = jobs.start('PDF', { pages: indices.length, batches: 1, kind: 'export', cancel: () => { stopped = true; } });
    try {
      const companion = withMd
        ? Promise.resolve().then(markdownPdfInfo).then(
            info => ({ text: [info.documentText, info.notesText].filter(Boolean).join('\n\n---\n\n') }),
            error => ({ error }),
          )
        : null;
      const drawn = [];
      for (let k = 0; k < indices.length && !stopped; k++) {
        const { canvas, widthPt, heightPt } = await draw(indices[k]);
        const bytes = new Uint8Array(await (await blobOf(canvas, 'image/jpeg', 0.88)).arrayBuffer());
        drawn.push({ bytes, widthPx: canvas.width, heightPx: canvas.height, widthPt, heightPt });
        canvas.width = canvas.height = 0;
        job.prepared(k + 1);
      }
      if (stopped) return job.fail('PDF export stopped.');
      job.set(0.95, 'binding the PDF');
      const { data, layout } = packPages(drawn);
      const bytes = await call('jpegPagesPdf', { data, layout, title });
      if (stopped) return job.fail('PDF export stopped.');
      await download(bytes, `${name}.pdf`, 'application/pdf');
      let suffix = '';
      if (companion) {
        job.set(0.98, 'saving the accompanying Markdown');
        try {
          const { text, error } = await companion;
          if (error) throw error;
          if (text?.trim()) {
            await download(text, `${name}.md`, 'text/markdown');
            suffix = ' with an accompanying .md';
          } else suffix = '. No Markdown or notes to accompany it';
        } catch (error) { suffix = `. Accompanying .md failed: ${error.message}`; }
      }
      job.finish(`PDF exported: ${indices.length} page${indices.length === 1 ? '' : 's'}${suffix}.`);
    } catch (error) {
      job.fail(error.message);
    }
  }
  let excludedSections = new Set();
  let excludedForKey = '';
  function updatePartsSummary(total) {
    const text = excludedSections.size
      ? `${Math.max(0, total - excludedSections.size)} of ${total} sections selected`
      : 'All sections included';
    for (const id of ['printPartsSummary']) {
      const el = $?.(id);
      if (el) el.textContent = text;
    }
  }
  function syncExcludedKey(raw) {
    const key = `${raw?.title || ''}::${(raw?.documentText || '').length}`;
    if (key !== excludedForKey) {
      excludedForKey = key;
      excludedSections = new Set();
      updatePartsSummary(0);
    }
  }
  function applySectionFilter(raw) {
    syncExcludedKey(raw);
    if (!excludedSections.size || !raw?.documentText) return raw;
    return { ...raw, documentText: filterMarkdownSections(raw.documentText, [...excludedSections]) };
  }
  function readPdfStylePreset() {
    const raw = $?.('pdfStylePreset')?.value;
    if (raw === undefined || raw === null || raw === '' || raw === '0' || raw === 'default') return 0;
    if (/^\d+$/.test(String(raw))) return Number(raw);
    if (String(raw).startsWith('theme:')) return String(raw).slice(6);
    return String(raw);
  }
  function composeStyleSpec(docStyle, sectionOverrides = null) {
    const overrides = {};
    if (sectionOverrides) {
      for (const [k, v] of Object.entries(sectionOverrides)) {
        if (v && v !== 'inherit') overrides[k] = v;
      }
    }
    const hasOverrides = Object.keys(overrides).length > 0;
    if (!hasOverrides) return docStyle;
    if (typeof docStyle === 'number') {
      return { base: docStyle === CHEAT_SHEET ? 'cheatsheet' : 'default', mask: docStyle, sectionOverrides: overrides };
    }
    if (typeof docStyle === 'string') {
      return { base: docStyle || 'default', sectionOverrides: overrides };
    }
    if (docStyle && typeof docStyle === 'object') {
      return { ...docStyle, sectionOverrides: { ...(docStyle.sectionOverrides || {}), ...overrides } };
    }
    return { base: 'default', sectionOverrides: overrides };
  }
  function sectionHintsFrom(sections) {
    const overrides = {};
    for (const sec of sections || []) {
      if (sec.styleHint) overrides[sec.index] = sec.styleHint;
    }
    return overrides;
  }
  function printStyleOptions(info) {
    const text = info.documentText || '';
    const sections = splitMarkdownSections(text);
    const docHint = parseDocumentStyleHint(text);
    const selected = readPdfStylePreset();
    const docStyle = selected || docHint || 0;
    const sectionOverrides = sectionHintsFrom(sections);
    const hasOverrides = Object.keys(sectionOverrides).length > 0;
    if (!docStyle && !hasOverrides) return {};
    return { printStyle: composeStyleSpec(docStyle, sectionOverrides), sections };
  }
  function readReducedColor() {
    const box = $?.('printReducedColor');
    return box ? Boolean(box.checked) : true;
  }
  async function markdownPdf({ keepSource = true, upToLine = undefined, reducedColor = readReducedColor(), html = null, previewInfo = null } = {}) {
    const job = jobs.start('PDF', { pages: 1, batches: 1, kind: 'export' });
    try {
      const raw = previewInfo || applySectionFilter(await markdownPdfInfo());
      const { title, downloadName } = markdownPdfTarget({ ...raw, title: raw.title || filename() });
      let docHtml = html;
      if (!docHtml) {
        const info = { ...raw, ...lineLimitTexts(raw, upToLine) };
        if (!info.documentText?.trim() && !info.notesText?.trim()) return job.fail('There is no document text or Markdown to export.');
        docHtml = await import('./markdown-pdf.js').then((m) => m.markdownPdfHtml({
          ...info,
          ...printStyleOptions(info),
          toHtml: info.toHtml || toHtml || ((text) => call('markdownHtml', { text })),
          imageUrl: info.imageUrl || imageUrl,
          keepSource,
          reducedColor,
        }));
      }
      job.set(0.6, 'rendering the PDF');
      const bytes = await import('./markdown-pdf.js').then((m) => m.renderMarkdownPdf(docHtml, title, { call, keepSource }));
      await download(bytes, downloadName, 'application/pdf');
      job.finish('Markdown and notes exported as a styled PDF.');
    } catch (error) {
      job.fail(error.message);
    }
  }
  async function printMarkdown({ upToLine = undefined, reducedColor = readReducedColor(), html = null } = {}) {
    try {
      const raw = applySectionFilter(await markdownPdfInfo());
      const info = { ...raw, ...lineLimitTexts(raw, upToLine) };
      if (!html && !info.documentText?.trim() && !info.notesText?.trim()) return status('There is no document text or Markdown to print.', true);
      const buildHtml = markdownPdfHtml || (await import('./markdown-pdf.js')).markdownPdfHtml;
      html ||= await buildHtml({
        ...info,
        ...printStyleOptions(info),
        toHtml: info.toHtml || toHtml || ((text) => call('markdownHtml', { text })),
        imageUrl: info.imageUrl || imageUrl,
        keepSource: false,
        reducedColor,
      });
      status('Opening the print dialog…');
      await import('./markdown-pdf.js').then((m) => m.printStyledHtml(html, { doc }));
    } catch (error) {
      status(error.message, true);
    }
  }
  async function printInk() {
    const { pages, title } = documentInfo();
    if (!pages) return;
    try {
      status('Preparing the print dialog…');
      const images = [];
      for (let i = 0; i < pages; i++) {
        const { canvas, widthPt, heightPt } = await draw(i);
        images.push({ src: canvas.toDataURL('image/jpeg', 0.88), widthPt, heightPt });
        canvas.width = canvas.height = 0;
      }
      const html = pagesPrintHtml(images, title);
      await import('./markdown-pdf.js').then((m) => m.printStyledHtml(html, { doc }));
    } catch (error) {
      status(error.message, true);
    }
  }
  async function printDocument() {
    if (documentInfo().pages) return printInk();
    return printMarkdown({ upToLine: readUpToLine() });
  }
  // File → Print / Ctrl+P: a proper preview window. Sections can be unchecked or clicked
  // in the preview to gray them out, reduced color re-renders it, and Style PDF is Step 2.
  let preview = null;
  function syncPrintSteps(step = 'sections') {
    const isMd = preview?.kind === 'markdown';
    const onStyles = isMd && step === 'styles';
    if ($('printStepNext')) $('printStepNext').hidden = !isMd || onStyles;
    if ($('printStepBack')) $('printStepBack').hidden = !onStyles;
    if ($('printDialogGo')) $('printDialogGo').classList?.toggle?.('primary', !isMd || onStyles);
  }
  const styles = $ && setupPrintStyles($, nextStyle => {
    if (preview?.kind !== 'markdown') return;
    preview.printStyle = nextStyle;
    const frameDoc = $('printFrame')?.contentDocument;
    updatePreviewStyle(frameDoc);
    updatePageCount(markPageBreaks());
  }, (step) => syncPrintSteps(step));
  function buildPreviewStyleSpec() {
    if (!preview) return 0;
    return composeStyleSpec(preview.printStyle, preview.sectionOverrides);
  }
  function updatePreviewStyle(frameDoc) {
    const style = frameDoc?.getElementById?.('nc-print-style');
    if (!style || preview?.kind !== 'markdown') return;
    const spec = buildPreviewStyleSpec();
    const css = printStyleCss(spec, preview.reduced);
    const styleMask = Number.isInteger(spec) ? spec : (Number.isInteger(spec?.mask) ? spec.mask : 0);
    const styleName = typeof spec === 'string' ? spec : (typeof spec?.base === 'string' ? spec.base : '');
    if (style.textContent === css && style.dataset.reduced === String(Boolean(preview.reduced))) return;
    style.dataset.mask = String(styleMask);
    if (styleName) style.dataset.style = styleName;
    else delete style.dataset.style;
    style.dataset.reduced = String(Boolean(preview.reduced));
    style.textContent = css;
  }
  function previewExcluded() {
    return preview?.excluded || excludedSections;
  }
  function setPreviewSection(index, include) {
    if (!preview) return;
    if (include) preview.excluded.delete(index);
    else preview.excluded.add(index);
    const row = $('printSectionList')?.querySelector?.(`[data-section="${index}"]`);
    if (row) row.dataset.excluded = String(!include);
    const box = row?.querySelector?.('input[type="checkbox"]');
    if (box) box.checked = include;
    applyPreviewState();
  }
  function collectTrimmableBlocks(frameDoc) {
    const all = [...(frameDoc?.querySelectorAll?.(
      '.nc-print-section h1, .nc-print-section h2, .nc-print-section h3, .nc-print-section h4, .nc-print-section h5, .nc-print-section h6, ' +
      '.nc-print-section p, .nc-print-section li, .nc-print-section tbody > tr, .nc-print-section pre, ' +
      '.nc-print-section blockquote, .nc-print-section figure, .nc-print-section .math-display, .nc-print-section hr'
    ) || [])];
    // Keep only leaf trimmables so clicking a list item or blockquote doesn't double-match nested <p>.
    const set = new Set(all);
    return all.filter((el) => {
      let p = el.parentElement;
      while (p) {
        if (set.has(p)) return false;
        p = p.parentElement;
      }
      return true;
    });
  }
  function updateTrimRangePreview(frameDoc) {
    const blocks = collectTrimmableBlocks(frameDoc);
    const anchor = preview?.trimAnchor;
    const hover = preview?.trimHover;
    const hasRange = preview?.blockMode && anchor != null && hover != null;
    const lo = hasRange ? Math.min(anchor, hover) : -1;
    const hi = hasRange ? Math.max(anchor, hover) : -1;
    blocks.forEach((blk, idx) => {
      if (preview?.blockMode && anchor === idx) blk.dataset.trimAnchor = 'true';
      else delete blk.dataset.trimAnchor;
      if (hasRange && idx >= lo && idx <= hi && idx !== anchor) blk.dataset.trimPreview = 'true';
      else delete blk.dataset.trimPreview;
    });
  }
  function setElTextPreservingIcon(el, text) {
    if (!el) return;
    const textNode = [...(el.childNodes || [])].find((n) => n.nodeType === 3);
    if (textNode) textNode.nodeValue = text;
    else el.textContent = text;
  }
  function applyPreviewState() {
    const frame = $('printFrame');
    let frameDoc = null;
    try { frameDoc = frame?.contentDocument || null; } catch { /* cross-origin preview */ }
    if (frameDoc?.body) {
      frameDoc.body.classList?.toggle?.('nc-block-mode', Boolean(preview?.blockMode && preview?.kind !== 'pages'));
    }
    const sections = frameDoc?.querySelectorAll?.('.nc-print-section') || [];
    for (const el of sections) {
      const key = el.dataset.ncSection;
      el.dataset.excluded = String(previewExcluded().has(key === 'notes' ? 'notes' : Number(key)));
      if (!el.dataset.ncBound) {
        el.dataset.ncBound = '1';
        el.addEventListener?.('click', () => {
          if (preview?.blockMode) return;
          const i = el.dataset.ncSection === 'notes' ? 'notes' : Number(el.dataset.ncSection);
          setPreviewSection(i, !previewExcluded().has(i));
        });
      }
    }
    let excludedBlocksCount = 0;
    if (preview?.kind !== 'pages') {
      const blocks = collectTrimmableBlocks(frameDoc);
      blocks.forEach((blk, idx) => {
        blk.classList?.add?.('nc-print-block');
        blk.dataset.trimIdx = String(idx);
        const isEx = Boolean(preview?.excludedBlocks?.has(idx));
        blk.dataset.excluded = String(isEx);
        if (isEx) excludedBlocksCount += 1;
        if (!blk.dataset.ncBlockBound) {
          blk.dataset.ncBlockBound = '1';
          blk.addEventListener?.('mouseenter', () => {
            if (!preview?.blockMode || preview.trimAnchor == null) return;
            preview.trimHover = idx;
            updateTrimRangePreview(frameDoc);
          });
          blk.addEventListener?.('click', (ev) => {
            if (!preview?.blockMode) return;
            ev.stopPropagation();
            if (preview.trimAnchor == null) {
              preview.trimAnchor = idx;
              preview.trimHover = idx;
            } else if (preview.trimAnchor === idx) {
              if (preview.excludedBlocks.has(idx)) preview.excludedBlocks.delete(idx);
              else preview.excludedBlocks.add(idx);
              preview.trimAnchor = null;
              preview.trimHover = null;
            } else {
              const lo = Math.min(preview.trimAnchor, idx);
              const hi = Math.max(preview.trimAnchor, idx);
              const shouldExclude = !preview.excludedBlocks.has(preview.trimAnchor);
              for (let k = lo; k <= hi; k += 1) {
                if (shouldExclude) preview.excludedBlocks.add(k);
                else preview.excludedBlocks.delete(k);
              }
              preview.trimAnchor = null;
              preview.trimHover = null;
            }
            applyPreviewState();
          });
        }
      });
      updateTrimRangePreview(frameDoc);
    }
    const count = preview?.sections?.length || 0;
    const kept = Math.max(0, count - [...previewExcluded()].filter((i) => i !== 'notes').length);
    const pageEst = preview?.kind === 'pages' ? kept : markPageBreaks();
    if ($('printSectionCount')) $('printSectionCount').textContent = `${kept} / ${count}`;
    updatePageCount(pageEst, excludedBlocksCount);
  }
  function updatePageCount(pageEst, excludedBlocksCount = preview?.excludedBlocks.size) {
    const pagePill = $('printPagePill');
    if (pagePill) {
      pagePill.hidden = !pageEst;
      if (pageEst) {
        pagePill.textContent = preview?.kind === 'pages'
          ? `${pageEst} page${pageEst === 1 ? '' : 's'}`
          : `~${pageEst} page${pageEst === 1 ? '' : 's'}`;
      }
    }
    const modeHint = $('printModeHint');
    if (modeHint) {
      let hintText = 'Click any section on the sheet to exclude it';
      if (preview?.kind === 'pages') {
        hintText = 'Click any page on the sheet (or uncheck on the left) to exclude it';
      } else if (preview?.blockMode) {
        hintText = preview.trimAnchor != null
          ? 'Start selected — click the end line/block to take out everything between them (or click start again for just one)'
          : 'Trim passes: click a start line/block, then an end line/block to take out everything between them';
      }
      setElTextPreservingIcon(modeHint, hintText);
    }
    if ($('printStatus')) {
      const parts = [];
      if (pageEst) parts.push(`${preview?.kind === 'pages' ? '' : '~'}${pageEst} page${pageEst === 1 ? '' : 's'}`);
      if (preview?.excluded.size) {
        const unit = preview?.kind === 'pages' ? 'page' : 'section';
        parts.push(`${preview.excluded.size} ${unit}${preview.excluded.size === 1 ? '' : 's'} excluded`);
      }
      if (excludedBlocksCount) parts.push(`${excludedBlocksCount} block${excludedBlocksCount === 1 ? '' : 's'} trimmed`);
      if (preview?.reduced) parts.push('Reduced color');
      $('printStatus').textContent = parts.join(' · ');
    }
  }
  // The preview shows one continuous sheet, so mark where A4 pages break
  // (297mm paper minus the @page top/bottom margins). Screen only; stripped on print.
  function markPageBreaks() {
    const frame = $('printFrame');
    let doc;
    try { doc = frame?.contentDocument; } catch { return 0; }
    const body = doc?.body;
    const flow = doc?.querySelector?.('.exam-flow');
    if (!body?.append || !flow?.getBoundingClientRect || !doc.createElement) return 0;
    for (const old of body.querySelectorAll?.('.nc-page-guide') || []) old.remove();
    const rect = flow.getBoundingClientRect();
    const page = (277 * 96) / 25.4;
    const est = Math.max(1, Math.ceil(rect.height / page));
    if (!(rect.height > page + 4)) return est;
    const top = rect.top - body.getBoundingClientRect().top;
    for (let y = page; y < rect.height - 4; y += page) {
      const guide = doc.createElement('div');
      guide.className = 'nc-page-guide';
      guide.style.top = `${top + y}px`;
      guide.setAttribute?.('data-nc-page', String(Math.round(y / page) + 1));
      body.append(guide);
    }
    return est;
  }
  function renderPreview() {
    const frame = $('printFrame');
    if (!frame || !preview) return;
    let scroll = 0;
    try { scroll = frame.contentWindow?.scrollY || 0; } catch { /* cross-origin preview */ }
    const buttons = [$('printDialogPdf'), $('printDialogGo')].filter(Boolean);
    for (const button of buttons) button.disabled = true;
    frame.onload = () => {
      try { frame.contentWindow.scrollTo(0, scroll); } catch { /* same-origin only */ }
      // Attach only to the live preview, including code nested inside other trim targets.
      const doc = frame.contentDocument;
      updatePreviewStyle(doc);
      for (const button of buttons) button.disabled = false;
      for (const code of doc?.querySelectorAll?.('.md-doc pre > code') || []) {
        code.parentElement.prepend(codeCopyTab(doc, code.textContent));
      }
      applyPreviewState();
    };
    frame.srcdoc = preview.reduced ? preview.reducedHtml : preview.html;
    applyPreviewState();
  }
  // Print exactly what the user sees: take the preview document, drop preview-only
  // styling and the sections they excluded, and hand that HTML to the printer.
  function previewHtml() {
    const frame = $('printFrame');
    let root;
    try { root = frame?.contentDocument?.documentElement; } catch { return null; }
    if (!root?.cloneNode) return null;
    const clone = root.cloneNode(true);
    for (const el of clone.querySelectorAll?.('pre > .code-copy') || []) el.remove();
    for (const el of clone.querySelectorAll?.('#nc-preview-only') || []) el.remove();
    for (const el of clone.querySelectorAll?.('[data-excluded="true"]') || []) el.remove();
    for (const el of clone.querySelectorAll?.('.nc-page-guide') || []) el.remove();
    for (const el of clone.querySelectorAll?.('[data-nc-bound]') || []) el.removeAttribute('data-nc-bound');
    for (const el of clone.querySelectorAll?.('[data-nc-block-bound]') || []) el.removeAttribute('data-nc-block-bound');
    for (const el of clone.querySelectorAll?.('[data-trim-anchor]') || []) el.removeAttribute('data-trim-anchor');
    for (const el of clone.querySelectorAll?.('[data-trim-preview]') || []) el.removeAttribute('data-trim-preview');
    for (const el of clone.querySelectorAll?.('[data-trim-idx]') || []) el.removeAttribute('data-trim-idx');
    clone.querySelector?.('body')?.classList?.remove?.('nc-block-mode');
    return `<!doctype html>${clone.outerHTML}`;
  }
  function availableStyleChoices() {
    if (styles?.getStyleChoices) return styles.getStyleChoices();
    const saved = loadSavedStyles();
    return [
      ...BUILTIN_PRESET_LIST.map((p) => ({ id: p.id, name: p.name })),
      ...saved.map((s) => ({ id: s.id, name: s.name })),
    ];
  }
  function populateSectionList(sections, hasNotes) {
    const list = $('printSectionList');
    if (!list) return;
    list.replaceChildren();
    const isMarkdown = preview?.kind === 'markdown';
    const choices = isMarkdown ? availableStyleChoices() : [];
    const makeSectionSelect = (secKey, hint) => {
      const sel = doc.createElement('select');
      sel.className = 'nc-section-style';
      sel.setAttribute?.('aria-label', 'Section style override');
      sel.style && (sel.style.cssText = 'font-size:11px;max-width:110px;margin-left:auto;');
      const inheritOpt = doc.createElement('option');
      inheritOpt.value = '';
      inheritOpt.textContent = 'Inherit';
      sel.append(inheritOpt);
      const currentVal = preview.sectionOverrides?.[secKey] || '';
      let matched = !currentVal;
      for (const ch of choices) {
        const opt = doc.createElement('option');
        opt.value = ch.id;
        opt.textContent = ch.name;
        if (currentVal && (ch.id.toLowerCase() === String(currentVal).toLowerCase() || ch.name.toLowerCase() === String(currentVal).toLowerCase())) {
          opt.selected = true;
          matched = true;
        }
        sel.append(opt);
      }
      if (!matched && currentVal) {
        const customOpt = doc.createElement('option');
        customOpt.value = String(currentVal);
        customOpt.textContent = String(currentVal);
        customOpt.selected = true;
        sel.append(customOpt);
      }
      sel.value = matched && currentVal
        ? (choices.find((c) => c.id.toLowerCase() === String(currentVal).toLowerCase() || c.name.toLowerCase() === String(currentVal).toLowerCase())?.id || String(currentVal))
        : String(currentVal || '');
      if (hint) {
        sel.dataset.mdHint = hint;
        sel.title = `Section style (Markdown hint: ${hint})`;
      } else {
        sel.title = 'Override style for this section';
      }
      sel.onclick = (e) => e?.stopPropagation?.();
      sel.onchange = () => {
        if (!preview) return;
        preview.sectionOverrides ||= {};
        if (sel.value) preview.sectionOverrides[secKey] = sel.value;
        else delete preview.sectionOverrides[secKey];
        updatePreviewStyle($('printFrame')?.contentDocument);
        updatePageCount(markPageBreaks());
      };
      return sel;
    };
    for (const sec of sections) {
      const li = doc.createElement('li');
      li.dataset.section = String(sec.index);
      if (sec.level) li.dataset.level = String(Math.min(4, Math.max(1, sec.level)));
      li.dataset.excluded = String(preview.excluded.has(sec.index));
      const label = doc.createElement('label');
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.checked = !preview.excluded.has(sec.index);
      box.onchange = () => setPreviewSection(sec.index, box.checked);
      const text = doc.createElement('span');
      text.textContent = sec.title;
      label.append(box, text);
      if (sec.startLine && sec.endLine) {
        const range = doc.createElement('small');
        range.textContent = `L${sec.startLine}–${sec.endLine}`;
        label.append(range);
      }
      li.append(label);
      if (isMarkdown) li.append(makeSectionSelect(sec.index, sec.styleHint));
      list.append(li);
    }
    if (hasNotes) {
      const li = doc.createElement('li');
      li.dataset.section = 'notes';
      li.dataset.excluded = String(preview.excluded.has('notes'));
      const label = doc.createElement('label');
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.checked = !preview.excluded.has('notes');
      box.onchange = () => setPreviewSection('notes', box.checked);
      const span = doc.createElement('span');
      span.textContent = 'Notes';
      label.append(box, span);
      li.append(label);
      if (isMarkdown) li.append(makeSectionSelect('notes', null));
      list.append(li);
    }
  }
  async function rebuildPreviewForLine(upToLine) {
    if (!preview) return;
    const raw = preview.raw;
    const limited = { ...raw, ...lineLimitTexts(raw, upToLine) };
    const sections = splitMarkdownSections(limited?.documentText || '');
    const buildHtml = markdownPdfHtml || (await import('./markdown-pdf.js')).markdownPdfHtml;
    const renderHtml = raw?.toHtml || toHtml || ((text) => call('markdownHtml', { text }));
    preview.sectionOverrides = { ...sectionHintsFrom(sections), ...(preview.sectionOverrides || {}) };
    const printStyle = buildPreviewStyleSpec();
    const args = { ...limited, printStyle, toHtml: renderHtml, imageUrl: raw?.imageUrl || imageUrl, keepSource: false, sections, previewCss: true };
    preview.sections = sections;
    preview.upToLine = upToLine;
    preview.html = await buildHtml({ ...args, reducedColor: false });
    preview.reducedHtml = await buildHtml({ ...args, reducedColor: true });
    populateSectionList(sections, Boolean(limited?.notesText));
    renderPreview();
  }
  async function openPrintDialog({ initialStep = 'sections' } = {}) {
    const dialog = $?.('printDialog');
    if (!dialog?.showModal || busy()) return printDocument();
    const { pages, title } = documentInfo();
    try {
      if (pages > 0) {
        status('Preparing print preview…');
        const images = [];
        for (let i = 0; i < pages; i++) {
          const { canvas, widthPt, heightPt } = await draw(i);
          images.push({ src: canvas.toDataURL('image/jpeg', 0.88), widthPt, heightPt });
          canvas.width = canvas.height = 0;
        }
        const sections = images.map((_, i) => ({ index: i, title: `Page ${i + 1}` }));
        preview = {
          kind: 'pages',
          title: title || filename(),
          images,
          sections,
          html: pagesPreviewHtml(images, title || filename()),
          reducedHtml: null,
          excluded: new Set(),
          excludedBlocks: new Set(),
          blockMode: false,
          trimAnchor: null,
          trimHover: null,
          reduced: false,
        };
        styles?.open(false);
        syncPrintSteps('sections');
        if ($('printMdTools')) $('printMdTools').hidden = true;
        if ($('printMdSep')) $('printMdSep').hidden = true;
        if ($('printLineWrap')) $('printLineWrap').hidden = true;
        setElTextPreservingIcon($('printSectionsTitle'), 'Pages');
        if ($('printDocName')) $('printDocName').textContent = String(title || filename());
        populateSectionList(sections, false);
        renderPreview();
        dialog.showModal();
        return;
      }
      const raw = await markdownPdfInfo();
      const upToLine = readUpToLine();
      const limited = { ...raw, ...lineLimitTexts(raw, upToLine) };
      const sections = splitMarkdownSections(limited?.documentText || '');
      const docHint = parseDocumentStyleHint(limited?.documentText || '');
      const initialStyle = readPdfStylePreset() || docHint || 0;
      const initialOverrides = sectionHintsFrom(sections);
      const buildHtml = markdownPdfHtml || (await import('./markdown-pdf.js')).markdownPdfHtml;
      const renderHtml = raw?.toHtml || toHtml || ((text) => call('markdownHtml', { text }));
      const args = {
        ...limited,
        printStyle: composeStyleSpec(initialStyle, initialOverrides),
        toHtml: renderHtml,
        imageUrl: raw?.imageUrl || imageUrl,
        keepSource: false,
        sections,
        previewCss: true,
      };
      preview = {
        kind: 'markdown',
        raw, sections, upToLine, printStyle: initialStyle,
        sectionOverrides: initialOverrides,
        html: await buildHtml({ ...args, reducedColor: false }),
        reducedHtml: await buildHtml({ ...args, reducedColor: true }),
        excluded: new Set(excludedSections),
        excludedBlocks: new Set(),
        blockMode: false,
        trimAnchor: null,
        trimHover: null,
        reduced: readReducedColor(),
      };
      styles?.open(true, preview.printStyle, { initialStep });
      syncPrintSteps(initialStep);
      if ($('printMdTools')) $('printMdTools').hidden = false;
      if ($('printMdSep')) $('printMdSep').hidden = false;
      if ($('printLineWrap')) $('printLineWrap').hidden = false;
      setElTextPreservingIcon($('printSectionsTitle'), 'Sections');
      if ($('printDocName')) $('printDocName').textContent = String(raw?.title || filename());
      if ($('printInkToggle')) $('printInkToggle').setAttribute('aria-pressed', String(preview.reduced));
      if ($('printBlockToggle')) $('printBlockToggle').setAttribute('aria-pressed', 'false');
      if ($('printPreviewLine')) $('printPreviewLine').value = upToLine ? String(upToLine) : '';
      populateSectionList(sections, Boolean(limited?.notesText));
      renderPreview();
      dialog.showModal();
    } catch (error) {
      status(error.message, true);
    }
  }
  function readUpToLine() {
    const value = Number($?.('printUpToLine')?.value);
    return value >= 1 ? Math.floor(value) : undefined;
  }
  async function image(typeId) {
    const type = IMAGE_TYPES.find(t => t.id === typeId) || IMAGE_TYPES[0], page = currentPage();
    try {
      const { canvas } = await draw(page);
      const blob = await blobOf(canvas, type.mime, type.quality);
      canvas.width = canvas.height = 0;
      if (blob.type !== type.mime) throw Error(`${type.label} images are not supported here.`);
      await download(blob, `${filename()}-p${page + 1}.${type.ext}`, type.mime);
      status(`Page ${page + 1} exported as ${type.label} (${Math.round(blob.size / 1024)} KB).`);
    } catch (error) { status(error.message, true); }
  }
  async function svg() {
    const p = currentPanel();
    if (p?.pdfReady && !busy()) {
      try {
        const el = await pageSvg(p, { pdfImage, backgroundPlacement, chinese });
        await download(new XMLSerializer().serializeToString(el), `${filename()}-p${currentPage() + 1}.svg`, 'image/svg+xml');
      } catch (e) {
        status(e.message, true);
      }
    }
  }

  const exportRequest = { kind: '', key: '' };
  async function exportRequested(key, opened) {
    const { kind, key: wanted } = exportRequest;
    exportRequest.kind = exportRequest.key = '';
    if (!opened || !kind || wanted !== key || !documentInfo().pages) return;
    if (kind === 'pdf') return $ ? $('exportPdf')?.click() : pdf();
    await save(true, kind);
  }

  if ($) {
    for (const help of doc?.querySelectorAll?.('[data-format-help]') || []) {
      help.onclick = (e) => { e.preventDefault(); e.stopPropagation(); closeMenus(); $('formatsDialog')?.showModal(); };
    }
    if ($('formatsClose')) $('formatsClose').onclick = () => $('formatsDialog')?.close();
    if ($('native')) $('native').onclick = () => save(true);
    if ($('nativeMarkdown')) $('nativeMarkdown').onclick = () => save(true, 'markdown');
    if ($('exportProject')) $('exportProject').onclick = () => save(true, 'project');
    if ($('exportPdf')) $('exportPdf').onclick = () => { closeMenus(); if (!busy()) pdf(); };
    if ($('exportPdfMenu')) $('exportPdfMenu').onclick = (e) => {
      e.stopPropagation();
      const types = $('pdfKinds');
      if (!types) return;
      const open = types.hidden;
      if (open && $('imageTypes') && !$('imageTypes').hidden) $('exportImage').click();
      types.hidden = !open;
      $('exportPdfMenu').setAttribute('aria-expanded', String(open));
    };
    if ($('exportMarkdownPdf')) $('exportMarkdownPdf').onclick = () => {
      closeMenus();
      markdownPdf({ keepSource: $('keepMarkdownSource')?.checked !== false, upToLine: readUpToLine() });
    };
    if ($('printPages')) $('printPages').onclick = () => { closeMenus(); if (!busy()) printInk(); };
    if ($('printMarkdown')) $('printMarkdown').onclick = () => {
      closeMenus();
      if (busy()) return;
      if ($('printDialog')?.showModal) return openPrintDialog({ initialStep: 'styles' });
      printMarkdown({ upToLine: readUpToLine() });
    };
    if ($('printDoc')) $('printDoc').onclick = () => { closeMenus(); if (!busy()) openPrintDialog(); };
    if ($('printStepNext')) $('printStepNext').onclick = () => styles?.openStep?.('styles');
    if ($('printStepBack')) $('printStepBack').onclick = () => styles?.openStep?.('sections');
    if ($('printDialog')) {
      for (const id of ['printDialogCancel', 'printDialogClose']) {
        if ($(id)) $(id).onclick = () => $('printDialog').close();
      }
      if ($('printInkToggle')) $('printInkToggle').onclick = () => {
        if (!preview) return;
        preview.reduced = !preview.reduced;
        $('printInkToggle').setAttribute('aria-pressed', String(preview.reduced));
        if ($('printReducedColor')) $('printReducedColor').checked = preview.reduced;
        renderPreview();
      };
      $('printDialog').addEventListener?.('cancel', (ev) => {
        if (preview?.trimAnchor != null) {
          ev.preventDefault();
          preview.trimAnchor = null;
          preview.trimHover = null;
          applyPreviewState();
        }
      });
      if ($('printBlockToggle')) $('printBlockToggle').onclick = () => {
        if (!preview) return;
        preview.blockMode = !preview.blockMode;
        preview.trimAnchor = null;
        preview.trimHover = null;
        $('printBlockToggle').setAttribute('aria-pressed', String(preview.blockMode));
        applyPreviewState();
      };
      if ($('printPreviewLine')) $('printPreviewLine').onchange = () => {
        if (!preview) return;
        const val = Number($('printPreviewLine').value);
        const line = val >= 1 ? Math.floor(val) : undefined;
        if ($('printUpToLine')) $('printUpToLine').value = line ? String(line) : '';
        void rebuildPreviewForLine(line);
      };
      if ($('printAllSections')) $('printAllSections').onclick = () => {
        if (!preview) return;
        preview.excluded.clear();
        preview.excludedBlocks?.clear();
        preview.trimAnchor = null;
        preview.trimHover = null;
        for (const row of $('printSectionList')?.querySelectorAll?.('[data-section]') || []) {
          row.dataset.excluded = 'false';
          const box = row.querySelector?.('input[type="checkbox"]');
          if (box) box.checked = true;
        }
        applyPreviewState();
      };
      if ($('printNoneSections')) $('printNoneSections').onclick = () => {
        if (!preview) return;
        preview.trimAnchor = null;
        preview.trimHover = null;
        for (const row of $('printSectionList')?.querySelectorAll?.('[data-section]') || []) {
          const key = row.dataset.section === 'notes' ? 'notes' : Number(row.dataset.section);
          preview.excluded.add(key);
          row.dataset.excluded = 'true';
          const box = row.querySelector?.('input[type="checkbox"]');
          if (box) box.checked = false;
        }
        applyPreviewState();
      };
      if ($('printDialogPdf')) $('printDialogPdf').onclick = () => {
        if (preview?.kind === 'pages') {
          const keptIndices = preview.images.map((_, i) => i).filter((i) => !preview.excluded.has(i));
          $('printDialog').close();
          if (!keptIndices.length) return status('No pages selected to export.', true);
          return pdf(keptIndices);
        }
        if (preview) {
          excludedSections = new Set(preview.excluded);
          excludedForKey = `${preview.raw?.title || ''}::${(preview.raw?.documentText || '').length}`;
        }
        const html = previewHtml(), previewInfo = preview?.raw;
        $('printDialog').close();
        markdownPdf({ keepSource: $('keepMarkdownSource')?.checked !== false, reducedColor: Boolean(preview?.reduced), html, previewInfo });
      };
      if ($('printDialogGo')) $('printDialogGo').onclick = () => {
        const isIos = /iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '')
          || (/Macintosh/i.test(globalThis.navigator?.userAgent || '') && Number(globalThis.navigator?.maxTouchPoints) > 1);
        if (isIos && $('printDialogPdf')) return $('printDialogPdf').onclick();
        if (preview?.kind === 'pages') {
          const keptImages = preview.images.filter((_, i) => !preview.excluded.has(i));
          $('printDialog').close();
          if (!keptImages.length) return status('No pages selected to print.', true);
          status('Opening the print dialog…');
          const html = pagesPrintHtml(keptImages, preview.title);
          import('./markdown-pdf.js').then((m) => m.printStyledHtml(html, { doc })).catch((e) => status(e.message, true));
          return;
        }
        if (preview) {
          excludedSections = new Set(preview.excluded);
          excludedForKey = `${preview.raw?.title || ''}::${(preview.raw?.documentText || '').length}`;
        }
        const html = previewHtml();
        $('printDialog').close();
        printMarkdown({ reducedColor: Boolean(preview?.reduced), html });
      };
    }
    if ($('printSelectParts') && $('printPartsDialog') && doc) {
      const openPartsSelector = async (e) => {
        e.stopPropagation();
        const raw = await markdownPdfInfo();
        syncExcludedKey(raw);
        const sections = splitMarkdownSections(raw?.documentText || '');
        const list = $('printPartsList');
        if (!list) return;
        list.replaceChildren();
        if (!sections.length) {
          const p = doc.createElement('p');
          p.className = 'muted';
          p.textContent = 'No Markdown sections found in this document.';
          list.append(p);
        } else {
          for (const sec of sections) {
            const row = doc.createElement('label');
            row.style.cssText = `display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:6px;cursor:pointer;padding-left:${8 + Math.max(0, sec.level - 1) * 14}px`;
            const cb = doc.createElement('input');
            cb.type = 'checkbox';
            cb.checked = !excludedSections.has(sec.index);
            const span = doc.createElement('span');
            span.textContent = `${sec.title} (L${sec.startLine}–${sec.endLine})`;
            const syncRow = () => {
              span.style.textDecoration = cb.checked ? '' : 'line-through';
              span.style.opacity = cb.checked ? '1' : '0.45';
            };
            syncRow();
            cb.onchange = () => {
              if (cb.checked) excludedSections.delete(sec.index);
              else excludedSections.add(sec.index);
              syncRow();
              updatePartsSummary(sections.length);
            };
            row.append(cb, span);
            list.append(row);
          }
        }
        updatePartsSummary(sections.length);
        $('printPartsDialog').showModal();
      };
      if ($('printSelectParts')) $('printSelectParts').onclick = openPartsSelector;
      if ($('printPartsAll')) $('printPartsAll').onclick = () => {
        for (const cb of $('printPartsList')?.querySelectorAll('input[type="checkbox"]') || []) {
          if (!cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change')); }
        }
      };
      if ($('printPartsNone')) $('printPartsNone').onclick = () => {
        for (const cb of $('printPartsList')?.querySelectorAll('input[type="checkbox"]') || []) {
          if (cb.checked) { cb.checked = false; cb.dispatchEvent(new Event('change')); }
        }
      };
      if ($('printPartsClose')) $('printPartsClose').onclick = () => $('printPartsDialog')?.close();
      if ($('printPartsDone')) $('printPartsDone').onclick = () => $('printPartsDialog')?.close();
    }
    if ($('imageTypes') && doc) {
      $('imageTypes').replaceChildren(...IMAGE_TYPES.map((t) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'export-item image-kind';
        b.setAttribute('role', 'menuitem');
        b.dataset.palette = `Export page as ${t.label}`;
        const label = doc.createElement('b');
        label.textContent = t.label;
        const svg = icon('image', doc);
        if (svg) b.prepend(svg);
        b.append(label);
        b.title = `Export this page as ${t.label}`;
        b.onclick = () => { closeMenus(); image(t.id); };
        return b;
      }));
    }
    if ($('exportImage')) {
      $('exportImage').onclick = (e) => {
        e.stopPropagation();
        const types = $('imageTypes');
        if (!types) return;
        const open = types.hidden;
        if (open && $('pdfKinds') && !$('pdfKinds').hidden) $('exportPdfMenu').click();
        types.hidden = !open;
        $('exportImage').setAttribute('aria-expanded', String(open));
      };
    }
    if ($('svg')) $('svg').onclick = () => svg();
    if ($('exportOpen')) $('exportOpen').onclick = () => { closeMenus(); $('exportDialog')?.showModal(); };
    if ($('exportClose')) $('exportClose').onclick = () => $('exportDialog')?.close();
    $('exportDialog')?.addEventListener?.('close', closeMenus);
    $('exportDialog')?.addEventListener?.('click', (e) => {
      const b = e.target?.closest?.('button');
      if (!b || b.id === 'exportImage' || b.id === 'exportPdfMenu' || b.id === 'exportClose' || b.id === 'printSelectParts' || b.hasAttribute?.('data-format-help') || b.hasAttribute?.('data-export-tab') || b.getAttribute?.('role') === 'tab') return;
      setTimeout(() => $('exportDialog')?.close(), 0);
    });
  }

  return { pdf, markdownPdf, printInk, printMarkdown, printDocument, openPrintDialog, image, svg, exportRequest, exportRequested };
}
