import { UNITS_PER_POINT } from './insert-pages.js';
import { icon } from './icons.js';

import { splitMarkdownSections, filterMarkdownSections } from './print-reduced-color.js';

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
  if (raster && p.view?.pdf_background && pdfImage && backgroundPlacement)
    svg.querySelector('[data-background]')?.append(pdfImage(raster.toDataURL('image/png'), backgroundPlacement(p.view.pdf_background, p.size)));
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
    documentText: trimTextLines(documentText, limit),
    notesText: limit >= docLines ? notesText : '',
  };
}

const escapeAttr = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function pagesPrintHtml(images, title = '') {
  const css = images.map((_, i) => `@page p${i} { size: ${Math.round(images[i].widthPt || 595)}pt ${Math.round(images[i].heightPt || 842)}pt; margin: 5mm; }`).join('\n');
  const pages = images.map((img, i) => `<div class="ink-page" style="page:p${i}"><img src="${escapeAttr(img.src)}" alt="" /></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeAttr(title || 'Document')}</title><style>
@page { margin: 5mm; }
html, body { margin: 0; padding: 0; }
.ink-page { page-break-after: always; break-after: page; text-align: center; }
.ink-page:last-child { page-break-after: auto; break-after: auto; }
.ink-page img { max-width: 100%; max-height: 100%; }
${css}
</style></head><body>${pages}</body></html>`;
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
  async function pdf() {
    const { pages, title } = documentInfo();
    if (!pages) return;
    const name = filename();
    const withMd = Boolean($?.('pdfWithMd')?.checked);
    let stopped = false;
    const job = jobs.start('PDF', { pages, batches: 1, kind: 'export', cancel: () => { stopped = true; } });
    try {
      const companion = withMd
        ? Promise.resolve().then(markdownPdfInfo).then(
            info => ({ text: [info.documentText, info.notesText].filter(Boolean).join('\n\n---\n\n') }),
            error => ({ error }),
          )
        : null;
      const drawn = [];
      for (let i = 0; i < pages && !stopped; i++) {
        const { canvas, widthPt, heightPt } = await draw(i);
        const bytes = new Uint8Array(await (await blobOf(canvas, 'image/jpeg', 0.88)).arrayBuffer());
        drawn.push({ bytes, widthPx: canvas.width, heightPx: canvas.height, widthPt, heightPt });
        canvas.width = canvas.height = 0;
        job.prepared(i + 1);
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
      job.finish(`PDF exported: ${pages} page${pages === 1 ? '' : 's'}${suffix}.`);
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
    for (const id of ['printPartsSummary', 'printDialogPartsSummary']) {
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
  function readReducedColor() {
    return Boolean($?.('printReducedColor')?.checked);
  }
  async function markdownPdf({ keepSource = true, upToLine = undefined, reducedColor = readReducedColor() } = {}) {
    const job = jobs.start('PDF', { pages: 1, batches: 1, kind: 'export' });
    try {
      const raw = applySectionFilter(await markdownPdfInfo());
      const info = { ...raw, ...lineLimitTexts(raw, upToLine) };
      if (!info.documentText?.trim() && !info.notesText?.trim()) return job.fail('There is no document text or Markdown to export.');
      const name = String(info.title || filename()).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'Document';
      const html = await import('./markdown-pdf.js').then((m) => m.markdownPdfHtml({
        ...info,
        toHtml: info.toHtml || toHtml || ((text) => call('markdownHtml', { text })),
        imageUrl: info.imageUrl || imageUrl,
        keepSource,
        reducedColor,
      }));
      job.set(0.6, 'rendering the PDF');
      const bytes = await import('./markdown-pdf.js').then((m) => m.renderMarkdownPdf(html, info.title, { call, keepSource }));
      await download(bytes, `${name}-text.pdf`, 'application/pdf');
      job.finish('Markdown and notes exported as a styled PDF.');
    } catch (error) {
      job.fail(error.message);
    }
  }
  async function printMarkdown({ upToLine = undefined, reducedColor = readReducedColor() } = {}) {
    try {
      const raw = applySectionFilter(await markdownPdfInfo());
      const info = { ...raw, ...lineLimitTexts(raw, upToLine) };
      if (!info.documentText?.trim() && !info.notesText?.trim()) return status('There is no document text or Markdown to print.', true);
      const html = await import('./markdown-pdf.js').then((m) => m.markdownPdfHtml({
        ...info,
        toHtml: info.toHtml || toHtml || ((text) => call('markdownHtml', { text })),
        imageUrl: info.imageUrl || imageUrl,
        keepSource: false,
        reducedColor,
      }));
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
  // File → Print / Ctrl+P: offer the print options before opening the system dialog,
  // so section trimming, the line limit and ink-saver mode are reachable here too.
  function openPrintDialog() {
    const dialog = $?.('printDialog');
    if (!dialog?.showModal || busy()) return printDocument();
    if ($('printDialogStyled')) $('printDialogStyled').checked = true;
    if ($('printDialogPages')) $('printDialogPages').checked = false;
    if ($('printDialogReduced')) $('printDialogReduced').checked = readReducedColor();
    if ($('printDialogUpTo')) $('printDialogUpTo').value = $('printUpToLine')?.value || '';
    const summary = $('printDialogPartsSummary');
    if (summary) summary.textContent = $('printPartsSummary')?.textContent || 'All sections included';
    dialog.showModal();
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
    if ($('printMarkdown')) $('printMarkdown').onclick = () => { closeMenus(); if (!busy()) printMarkdown({ upToLine: readUpToLine() }); };
    if ($('printDoc')) $('printDoc').onclick = () => { closeMenus(); if (!busy()) openPrintDialog(); };
    if ($('printDialog')) {
      if ($('printDialogCancel')) $('printDialogCancel').onclick = () => $('printDialog')?.close();
      if ($('printDialogGo')) $('printDialogGo').onclick = () => {
        const pages = Boolean($('printDialogPages')?.checked);
        const reducedColor = Boolean($('printDialogReduced')?.checked);
        const value = Number($('printDialogUpTo')?.value);
        const upToLine = value >= 1 ? Math.floor(value) : undefined;
        $('printDialog')?.close();
        if (pages) printInk();
        else printMarkdown({ upToLine, reducedColor });
      };
    }
    if (($('printSelectParts') || $('printDialogParts')) && $('printPartsDialog') && doc) {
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
      if ($('printDialogParts')) $('printDialogParts').onclick = openPartsSelector;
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
