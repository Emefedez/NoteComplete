import { printStyleCss } from './print-styles.js';
import { PAPER_COPY_CSS } from './code-copy.js';
import { renderMarkdown } from './rich-text.js';
import { rubyElement } from './chinese/ruby.js';
import { renderExamPdfAndTapes } from './exam-pdf.js';
import { EXAM_PRINT_CSS } from './exam-html.js';
import { markdownAssetResolver, REDUCED_COLOR_PRINT_CSS, applyReducedColorToDom } from './print-reduced-color.js';

export const MARKDOWN_PRINT_CSS = `
  /* Native paper flow: the exam paginator only knows exam blocks and clipped this content. */
  @page { size: 210mm 297mm; margin: 10mm 11mm; }
  html, body { margin: 0; padding: 0; font-size: 11.5pt; line-height: 1.52; }
  .exam-flow { padding: 0; }
  h1, h2, h3, h4 { break-after: avoid; }
  p, li, blockquote { orphans: 2; widows: 2; }
  table, pre, figure, blockquote, .katex-display { break-inside: avoid; }
  thead { display: table-header-group; }
  tr, img, ruby { break-inside: avoid; }
  .md-doc { margin-bottom: 1em; }
  /* Markdown headings are plain text, not exam section bars: keep the preview the same as the printout. */
  h1, h2, h3, h4 { line-height: 1.25; margin: .8em 0 .35em; background: transparent !important; color: inherit !important; padding: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
  h1 { font-size: 20pt; } h2 { font-size: 15.5pt; } h3 { font-size: 13pt; } h4 { font-size: 11.5pt; }
  p, ul, ol, blockquote { margin: .4em 0; }
  a { color: inherit; text-decoration: underline; }
  pre { padding: 8px; border-radius: 5px; background: #f4f5f7; white-space: pre-wrap; overflow-wrap: anywhere; }
  code { font-family: ui-monospace, "JetBrains Mono", monospace; font-size: .92em; }
  :not(pre) > code { padding: 1px 3px; border-radius: 3px; background: #f4f5f7; }
  table { width: 100%; max-width: 100%; border-collapse: collapse; margin: .6em 0; }
  th, td { border: 1px solid #aaa; padding: 4px 7px; text-align: left; vertical-align: top; overflow-wrap: break-word; }
  th code, td code { overflow-wrap: anywhere; word-break: break-word; }
  blockquote { padding-left: 10px; border-left: 3px solid #ccc; color: #555; }
  blockquote.markdown-alert { --alert-color: #0969da; margin: .6em 0; padding: .55em .9em; border-left: 3.5px solid var(--alert-color); border-radius: 0 8px 8px 0; background: color-mix(in srgb, var(--alert-color) 7%, transparent); color: #242830; break-inside: avoid; }
  blockquote.markdown-alert.markdown-alert-note { --alert-color: #0969da; }
  blockquote.markdown-alert.markdown-alert-tip { --alert-color: #1a7f37; }
  blockquote.markdown-alert.markdown-alert-important { --alert-color: #8250df; }
  blockquote.markdown-alert.markdown-alert-warning { --alert-color: #9a6700; }
  blockquote.markdown-alert.markdown-alert-caution { --alert-color: #cf222e; }
  blockquote.markdown-alert > :first-child { margin-top: 0; }
  blockquote.markdown-alert > :last-child { margin-bottom: 0; }
  blockquote.markdown-alert .markdown-alert-title { display: flex; align-items: center; gap: .45em; margin: 0 0 .35em; font-weight: 600; line-height: 1.25; color: var(--alert-color); }
  blockquote.markdown-alert .markdown-alert-title:last-child { margin-bottom: 0; }
  blockquote.markdown-alert .markdown-alert-icon { width: 15px; height: 15px; flex: 0 0 auto; fill: currentColor; }
  img { max-width: 100%; height: auto; }
  .md-doc img { max-height: 245mm; object-fit: contain; }
  .md-doc > p > img:only-child, .md-doc figure > img, .md-doc .nc-prefab-figure > img, .md-doc .nc-prefab-figure > svg { display: block; margin: .4em auto; max-width: 100%; height: auto; }
  @media print { html, body { width: 100% !important; min-width: 0 !important; } }
  ruby rt { font-size: .6em; }
  /* The same three marks as style.css (md-highlight.js sets --hl / --hl-strong). */
  mark.md-hl { background: color-mix(in srgb, var(--hl, #fff169) 78%, transparent); border-radius: 3px; padding: 0 1px; -webkit-box-decoration-break: clone; }
  mark.md-hl.md-ul { background: none; text-decoration: underline 2px var(--hl-strong, #c99700); }
  mark.md-hl.md-tc { background: none; color: var(--hl-strong, #d92d20); }
  .math-display { display: block; text-align: center; margin: .7em 0; }
  .md-page { border-bottom: 1px solid #ddd; color: #666; font-size: 9pt; }
`;
export const PRINT_CSS = `${EXAM_PRINT_CSS}\n${MARKDOWN_PRINT_CSS}`;

// Screen-only styling for the print preview window: the document is shown as the
// printed A4 sheet (same paper size, @page margins and type size) centred on a desk,
// so it reads like the page that comes out. Sections keep the quiz/flashcard hover
// and gray-out idiom, and dashed guides mark where pages break.
export const PRINT_PREVIEW_CSS = `
  ${PAPER_COPY_CSS}
  .md-doc pre { position: relative; }
  @media screen {
    html {
      background: #dde1e8;
      height: 100%;
      overflow-y: auto;
      overflow-x: hidden;
      scrollbar-gutter: stable;
      scrollbar-width: thin;
      scrollbar-color: rgba(100, 110, 130, 0.45) transparent;
    }
    html::-webkit-scrollbar { width: 10px; height: 10px; }
    html::-webkit-scrollbar-track { background: transparent; }
    html::-webkit-scrollbar-thumb {
      background: rgba(100, 110, 130, 0.42);
      border-radius: 999px;
      border: 2px solid transparent;
      background-clip: padding-box;
    }
    html::-webkit-scrollbar-thumb:hover {
      background: rgba(100, 110, 130, 0.7);
      background-clip: padding-box;
    }
    body {
      position: relative; box-sizing: border-box;
      width: min(210mm, calc(100% - 32px)); min-height: 297mm;
      margin: 18px auto 36px; padding: 10mm 11mm; background: #fff;
      border-radius: 3px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.14), 0 10px 28px rgba(15, 23, 42, 0.16);
      overflow-x: hidden;
    }
    .nc-print-section {
      position: relative; margin: 4px -6mm; padding: 6px 6mm; border-radius: 6px;
      border: 1px solid transparent; cursor: pointer; scroll-margin-top: 14px;
      transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease;
    }
    .nc-print-section:hover { background: var(--accent-soft, #eaf0fc); border-color: color-mix(in srgb, var(--accent, #245dc4) 40%, transparent); }
    .nc-print-section[data-excluded="true"] { opacity: .34; filter: grayscale(1); background: #00000010; }
    .nc-print-section[data-excluded="true"]::after {
      content: "Excluded"; position: absolute; top: 6px; right: 6mm; padding: 1px 7px;
      border-radius: 999px; background: #6b7280; color: #fff; font: 10px/1.6 system-ui, sans-serif;
    }
    /* Block-trim mode: click a start block/row, then an end block/row to take out everything between them (inclusive). */
    body.nc-block-mode .nc-print-section { cursor: default; }
    body.nc-block-mode .nc-print-section:hover { background: none; border-color: transparent; }
    body.nc-block-mode .nc-print-block { position: relative; border-radius: 4px; outline: 1px solid transparent; cursor: crosshair; transition: background-color 90ms ease, outline-color 90ms ease; }
    body.nc-block-mode .nc-print-block:hover { outline: 1.5px dashed #dc2626; background: rgba(254, 226, 226, 0.42); }
    body.nc-block-mode .nc-print-block[data-trim-anchor="true"] { outline: 2px solid #dc2626 !important; background: rgba(254, 202, 202, 0.58) !important; }
    body.nc-block-mode .nc-print-block[data-trim-anchor="true"]::before {
      content: "Start — click end"; position: absolute; top: -18px; left: 0; z-index: 4;
      padding: 1px 7px; border-radius: 999px; background: #dc2626; color: #fff;
      font: 600 10px/1.5 system-ui, sans-serif; white-space: nowrap; pointer-events: none;
    }
    body.nc-block-mode .nc-print-block[data-trim-preview="true"] {
      background: rgba(254, 202, 202, 0.36) !important;
      outline: 1.5px dashed #dc2626 !important;
    }
    .nc-print-block[data-excluded="true"] { opacity: .26; filter: grayscale(1); text-decoration: line-through; outline: 1px dashed #9ca3af; }
    /* Page edges: the sheet is continuous, so show where each A4 page ends. */
    .nc-page-guide { position: absolute; left: 0; right: 0; border-top: 1px dashed #c9ced8; pointer-events: none; }
    .nc-page-guide::after {
      content: "Page " attr(data-nc-page); position: absolute; right: 11mm; top: 3px;
      font: 10px/1.4 system-ui, sans-serif; color: #9aa1ad; letter-spacing: .02em;
    }
  }
  @media print {
    .nc-print-section { border: 0 !important; background: none !important; opacity: 1 !important; filter: none !important; margin: 0 !important; padding: 0 !important; }
    .nc-print-section[data-excluded="true"], .nc-print-block[data-excluded="true"] { display: none !important; }
    .nc-print-block::before, .nc-print-section::after { display: none !important; }
    .nc-page-guide { display: none !important; }
  }
`;
const KATEX_CSS_URL = new URL('./vendor/katex/katex.min.css', import.meta.url);
export const base64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
};
let katexCssPromise = null;
export function katexCssWithFonts() {
  return katexCssPromise ||= (async () => {
    const css = await (await fetch(KATEX_CSS_URL)).text();
    const urls = [...new Set([...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1].replace(/["']/g, '').trim()))];
    let out = css;
    for (const url of urls) {
      try {
        const data = await (await fetch(new URL(url, KATEX_CSS_URL))).arrayBuffer();
        out = out.replaceAll(url, `data:font/woff2;base64,${base64(data)}`);
      } catch {   }
    }
    return out;
  })().catch((error) => { katexCssPromise = null; throw error; });
}
export async function fullPrintCss() {
  return `${PRINT_CSS}\n${await katexCssWithFonts()}`;
}
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function inlineBlobs(root) {
  for (const img of root.querySelectorAll('img[src^="blob:"]')) {
    try {
      const blob = await (await fetch(img.getAttribute('src'))).blob();
      img.setAttribute('src', await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      }));
    } catch {   }
  }
}

const clampByte = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToRgb(h, s, l) {
  const hn = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(hn + 1 / 3) * 255, hue2rgb(hn) * 255, hue2rgb(hn - 1 / 3) * 255];
}

export function detectBackgroundColor(data, width, height) {
  if (!data?.length || width <= 0 || height <= 0) return { r: 255, g: 255, b: 255, dark: false };
  const pts = [
    [0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1],
    [width >> 1, 0], [width >> 1, height - 1], [0, height >> 1], [width - 1, height >> 1],
  ];
  const rs = [], gs = [], bs = [];
  for (const [x, y] of pts) {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 128) continue;
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  }
  if (!rs.length) return { r: 255, g: 255, b: 255, dark: false };
  const med = (arr) => arr.sort((a, b) => a - b)[arr.length >> 1];
  const r = med(rs), g = med(gs), b = med(bs);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { r, g, b, dark: lum < 80 };
}

// Halo-free, overshoot-clamped luminance sharpening + optional dark-to-light paper normalization.
export function enhancePrintPixels(data, width, height, { scale = 1, bg = null, normalizeLight = false } = {}) {
  const n = width * height;
  if (n < 9) return;
  const background = bg || detectBackgroundColor(data, width, height);
  const lum = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    lum[p] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  const strength = Math.min(2.2, 1.15 + 0.45 * Math.max(1, scale));
  const satBoost = background.dark ? 1.24 : 1.12;
  const bgLum = 0.2126 * background.r + 0.7152 * background.g + 0.0722 * background.b;
  const invSpan = 255 / Math.max(1, 255 - bgLum);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const p = row + x;
      const l00 = lum[p - width - 1], l01 = lum[p - width], l02 = lum[p - width + 1];
      const l10 = lum[p - 1],         l11 = lum[p],         l12 = lum[p + 1];
      const l20 = lum[p + width - 1], l21 = lum[p + width], l22 = lum[p + width + 1];
      const avg = (l00 + 2 * l01 + l02 + 2 * l10 + 4 * l11 + 2 * l12 + l20 + 2 * l21 + l22) / 16;
      const minL = Math.min(l00, l01, l02, l10, l11, l12, l20, l21, l22);
      const maxL = Math.max(l00, l01, l02, l10, l11, l12, l20, l21, l22);
      const detail = l11 - avg;
      let newL = l11;
      if (Math.abs(detail) >= 2) {
        newL = l11 + strength * detail;
        if (newL < minL) newL = minL;
        else if (newL > maxL) newL = maxL;
      }
      const i = p * 4;
      let r = data[i], g = data[i + 1], b = data[i + 2];
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (background.dark && chroma < 8 && Math.abs(r - background.r) < 8 && Math.abs(g - background.g) < 8 && Math.abs(b - background.b) < 8) {
        if (normalizeLight) { data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; }
        else { data[i] = background.r; data[i + 1] = background.g; data[i + 2] = background.b; }
        continue;
      }
      const dL = newL - l11;
      r += dL; g += dL; b += dL;
      if (background.dark && normalizeLight) {
        // Match the vector tracer's clean light-mode ink palette: map dark-mode ink via HSL
        // and blend smoothly by ink coverage onto pure white (#ffffff) paper.
        const distBg = Math.hypot(r - background.r, g - background.g, b - background.b);
        const cov = Math.max(0, Math.min(1, (distBg - 8) / Math.max(1, 220 - bgLum)));
        if (chroma < 22) {
          const ink = 26;
          r = 255 * (1 - cov) + ink * cov;
          g = 255 * (1 - cov) + ink * cov;
          b = 255 * (1 - cov) + ink * cov;
        } else {
          const [hue, s, l] = rgbToHsl(clampByte(r), clampByte(g), clampByte(b));
          const [ir, ig, ib] = hslToRgb(
            hue,
            Math.min(0.92, Math.max(0.65, s)),
            Math.min(0.44, Math.max(0.28, 1 - l * 0.78)),
          );
          const cCov = Math.min(1, cov * 1.25);
          r = 255 * (1 - cCov) + ir * cCov;
          g = 255 * (1 - cCov) + ig * cCov;
          b = 255 * (1 - cCov) + ib * cCov;
        }
      } else if (chroma >= 16) {
        r = newL + (r - newL) * satBoost;
        g = newL + (g - newL) * satBoost;
        b = newL + (b - newL) * satBoost;
      }
      data[i] = clampByte(r);
      data[i + 1] = clampByte(g);
      data[i + 2] = clampByte(b);
    }
  }
  // Clean 1px border when normalizing dark-mode drawings to white paper.
  if (background.dark && normalizeLight) {
    for (let x = 0; x < width; x++) {
      for (const y of [0, height - 1]) {
        const i = (y * width + x) * 4;
        data[i] = 255; data[i + 1] = 255; data[i + 2] = 255;
      }
    }
    for (let y = 0; y < height; y++) {
      for (const x of [0, width - 1]) {
        const i = (y * width + x) * 4;
        data[i] = 255; data[i + 1] = 255; data[i + 2] = 255;
      }
    }
  }
}

function sharpenPrintImage(canvas, scale, bg) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  enhancePrintPixels(imgData.data, canvas.width, canvas.height, { scale, bg, normalizeLight: !!bg?.dark });
  ctx.putImageData(imgData, 0, 0);
}

// A drawing-only Apple Note already has page boundaries: one attachment per sheet.
async function fitAttachmentPages(holder) {
  const images = [...holder.querySelectorAll('img')];
  if (!images.length || holder.textContent.trim() || !images.every(img => img.src.startsWith('data:image/'))) return '';
  const styles = ['.exam-pages { display: none !important; }'];
  const sheets = [];
  for (const [index, img] of images.entries()) {
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    const widthMm = Math.min(280, 190 * Math.max(1, w / h));
    const heightMm = widthMm * h / w;
    const page = 'drawing' + index;
    styles.push(`@page ${page} { size: ${widthMm + 8}mm ${heightMm + 8}mm; margin: 4mm; }`);
    // Resample small originals to print resolution (up to 4.5x / 300 DPI, bounded by 25 MP).
    const scale = Math.min(4.5, widthMm * 300 / (25.4 * w), Math.sqrt(25000000 / (w * h)));
    if (scale > 1) {
      const probe = holder.ownerDocument.createElement('canvas');
      probe.width = Math.min(w, 64);
      probe.height = Math.min(h, 64);
      const pctx = probe.getContext('2d', { willReadFrequently: true });
      pctx.drawImage(img, 0, 0, probe.width, probe.height);
      const bg = detectBackgroundColor(pctx.getImageData(0, 0, probe.width, probe.height).data, probe.width, probe.height);
      const canvas = holder.ownerDocument.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = `rgb(${bg.r}, ${bg.g}, ${bg.b})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      sharpenPrintImage(canvas, scale, bg);
      img.src = canvas.toDataURL('image/png');
    }
    const sheet = holder.ownerDocument.createElement('div');
    sheet.style.page = page;
    img.style.cssText = `display:block;width:${widthMm}mm;height:auto;max-height:none;max-width:none`;
    sheet.append(img);
    sheets.push(sheet);
  }
  holder.replaceChildren(...sheets);
  return styles.join('\n');
}

export async function markdownPdfHtml({ printStyle = 0, fitImages = false, title = '', documentText = '', notesText = '', toHtml, imageUrl = null, keepSource = true, reducedColor = false, sections = null, previewCss = false, doc = typeof document !== 'undefined' ? document : null }) {
  if (!toHtml) throw Error('Markdown rendering is not available.');
  const holder = doc.createElement('div');
  const render = async (host, text, own) => {
    if (!text) return;
    await renderMarkdown(host, text, toHtml, { document: own, imageUrl, katexOutput: 'html', decorateRuby: false });
    // Preserve token spans, but never serialize interactive controls into the PDF.
    for (const control of host.querySelectorAll('pre.code-block > :is(.code-copy, .code-run, .code-result)')) control.remove();
    if (/\p{Script=Han}/u.test(text)) await rubyElement(host).catch(() => {});
  };
  if (sections?.length) {
    // Each heading section gets its own wrapper so the preview can select it,
    // gray it out, and omit it from the printed page independently.
    const withAssets = markdownAssetResolver(documentText);
    for (const sec of sections) {
      const host = doc.createElement('section');
      host.className = 'md-doc nc-print-section';
      host.dataset.ncSection = String(sec.index);
      await render(host, withAssets(sec.text), true);
      holder.append(host);
    }
    if (notesText) {
      const notes = doc.createElement('section');
      notes.className = 'md-doc nc-print-section';
      notes.dataset.ncSection = 'notes';
      await render(notes, notesText, false);
      holder.append(notes);
    }
  } else {
    const documentEl = doc.createElement('div'), notesEl = doc.createElement('div');
    documentEl.className = 'md-doc';
    notesEl.className = 'md-doc';
    holder.append(documentEl, notesEl);
    await render(documentEl, documentText, true);
    await render(notesEl, notesText, false);
  }
  await inlineBlobs(holder);
  if (reducedColor) applyReducedColorToDom(holder);
  const pageStyles = fitImages ? await fitAttachmentPages(holder) : '';
  const heading = title && !pageStyles ? `<h1>${escapeHtml(title)}</h1>` : '';
  let sourceMeta = '';
  if (keepSource) {
    const markdown = `<!-- notecomplete-source v1 -->\n${documentText || ''}${notesText ? `\n\n<!-- NOTES -->\n\n${notesText}` : ''}`;
    const bytes = new TextEncoder().encode(markdown);
    sourceMeta = bytes.byteLength <= (8 << 20)
      ? `<meta name="notecomplete:markdown" content="${base64(bytes.buffer)}" data-bytes="${bytes.byteLength}">`
      : '<meta name="notecomplete:markdown" content="" data-skipped="too-large">';
  }
  const css = `${await fullPrintCss()}${reducedColor ? `\n${REDUCED_COLOR_PRINT_CSS}` : ''}`;
  // Keep preview-only styling in its own element so printing the preview can drop it.
  const styleMask = Number.isInteger(printStyle) ? printStyle : (Number.isInteger(printStyle?.mask) ? printStyle.mask : 0);
  const styleName = typeof printStyle === 'string' ? printStyle : (typeof printStyle?.base === 'string' ? printStyle.base : '');
  const styleAttr = styleName ? ` data-style="${escapeHtml(styleName)}"` : '';
  const style = `<style id="nc-print-style" data-mask="${styleMask}"${styleAttr} data-reduced="${!!reducedColor}">${printStyleCss(printStyle, reducedColor)}</style>`;
  const previewStyle = previewCss ? `<style id="nc-preview-only">${PRINT_PREVIEW_CSS}</style>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title || 'Document')}</title>${sourceMeta}<style>${css}\n${pageStyles}</style>${style}${previewStyle}</head><body data-paginate="off"><div class="exam-flow">${heading}${holder.innerHTML}</div><div class="exam-pages"></div></body></html>`;
}

export function printViaIframe(html, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.body) throw Error('Printing is not available here.');
  const iframe = doc.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  // Give the hidden print iframe full A4 dimensions so images/SVGs and multi-column
  // layouts are never constrained to a 0x0 viewport before print pagination.
  iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:210mm;height:297mm;border:0;visibility:hidden;pointer-events:none';
  doc.body.appendChild(iframe);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    iframe.remove();
  };
  const fail = (error) => { finish(); throw error; };
  iframe.onload = async () => {
    const win = iframe.contentWindow;
    if (!win) return fail(Error('Printing is not available here.'));
    try {
      const imgs = [...(iframe.contentDocument?.querySelectorAll?.('img') || [])];
      if (imgs.length) {
        await Promise.race([
          Promise.all(imgs.map((img) => img.decode?.().catch(() => {}))),
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      }
    } catch { /* proceed with print */ }
    win.focus();
    win.onafterprint = finish;
    try { win.print(); } catch (error) { return fail(error); }
    setTimeout(finish, 1000);
  };
  iframe.srcdoc = String(html || '');
}

export async function printStyledHtml(html, { bridge = globalThis.notecompleteFiles, doc = null } = {}) {
  if (typeof bridge?.printHtml === 'function') return bridge.printHtml(html);
  return printViaIframe(html, doc);
}

const UNSAFE_STYLE_RE = /@import|url\s*\(|expression\s*\(|<\/style/i;

export function extractPrintStyleCss(html) {
  const match = String(html ?? '').match(/<style\b[^>]*\bid="nc-print-style"[^>]*>([\s\S]*?)<\/style>/i);
  if (!match) return { reduced: false, css: '' };
  const openTag = match[0].slice(0, match[0].indexOf('>') + 1);
  const reduced = /\bdata-reduced="true"/i.test(openTag);
  const rawBody = match[1] || '';
  if (rawBody.trim() && !UNSAFE_STYLE_RE.test(rawBody)) {
    return { reduced, css: rawBody };
  }
  const maskMatch = openTag.match(/\bdata-mask="(\d+)"/i);
  const styleMatch = openTag.match(/\bdata-style="([^"]+)"/i);
  if (styleMatch?.[1]) {
    return { reduced, css: printStyleCss(styleMatch[1], reduced) };
  }
  if (maskMatch) {
    return { reduced, css: printStyleCss(Number(maskMatch[1]), reduced) };
  }
  return { reduced, css: '' };
}

export async function renderMarkdownPdf(html, title, { bridge = globalThis.notecompleteFiles, call, css = null, keepSource = true } = {}) {
  const { reduced, css: styleCss } = extractPrintStyleCss(html);
  const extra = (reduced ? `\n${REDUCED_COLOR_PRINT_CSS}` : '') + (styleCss ? `\n${styleCss}` : '');
  const { pdf } = await renderExamPdfAndTapes(html, { title, bridge, call, css: (css || await fullPrintCss()) + extra });
  const meta = keepSource && html?.match?.(/<meta name="notecomplete:markdown" content="([^"]*)"/);
  if (!meta?.[1] || !call) return pdf;
  try {
    const binary = atob(meta[1]);
    const source = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) source[i] = binary.charCodeAt(i);
    const bytes = pdf.slice();
    const result = await call('attachPdfSource', {
      pdf: bytes, source, name: `${title || 'document'}.md`,
    }, [bytes.buffer, source.buffer]);
    return result instanceof Uint8Array ? result : new Uint8Array(result);
  } catch (error) {
    console.warn('Could not embed the Markdown source:', error);
    return pdf;
  }
}
