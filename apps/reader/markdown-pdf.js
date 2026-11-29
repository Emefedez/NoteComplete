// Markdown and its notes as one styled PDF. The Rust core renders Markdown to HTML but has
// no CSS engine, so the existing Chromium print path (apps/desktop/html-pdf.js, with the
// JPEG fallback in exam-pdf.js) is used: the same DOM the app shows is rendered with the
// app's mark colours, KaTeX math and pinyin, then printed with the background on.
import { renderMarkdown } from './rich-text.js';
import { rubyElement } from './chinese/ruby.js';
import { renderExamPdfAndTapes } from './exam-pdf.js';
import { EXAM_PRINT_CSS } from './exam-html.js';

export const MARKDOWN_PRINT_CSS = `
  /* Native paper flow: the exam paginator only knows exam blocks and clipped this content. */
  @page { size: 210mm 297mm; margin: 10mm 11mm; }
  html, body { margin: 0; padding: 0; }
  .exam-flow { padding: 0; }
  h1, h2, h3, h4 { break-after: avoid; }
  p, li, blockquote { orphans: 2; widows: 2; }
  table, pre, figure, blockquote, .katex-display { break-inside: avoid; }
  thead { display: table-header-group; }
  tr, img, ruby { break-inside: avoid; }
  .md-doc { margin-bottom: 1em; }
  h1, h2, h3, h4 { line-height: 1.25; margin: .8em 0 .35em; }
  h1 { font-size: 18pt; } h2 { font-size: 14pt; } h3 { font-size: 12pt; }
  p, ul, ol, blockquote { margin: .4em 0; }
  a { color: inherit; text-decoration: underline; }
  pre { padding: 8px; border-radius: 5px; background: #f4f5f7; white-space: pre-wrap; overflow-wrap: anywhere; }
  code { font-family: ui-monospace, "JetBrains Mono", monospace; font-size: .92em; }
  :not(pre) > code { padding: 1px 3px; border-radius: 3px; background: #f4f5f7; }
  table { border-collapse: collapse; margin: .6em 0; }
  th, td { border: 1px solid #aaa; padding: 4px 7px; text-align: left; }
  blockquote { padding-left: 10px; border-left: 3px solid #ccc; color: #555; }
  img { max-width: 100%; }
  ruby rt { font-size: .6em; }
  /* The same three marks as style.css (md-highlight.js sets --hl / --hl-strong). */
  mark.md-hl { background: color-mix(in srgb, var(--hl, #fff169) 78%, transparent); border-radius: 3px; padding: 0 1px; -webkit-box-decoration-break: clone; }
  mark.md-hl.md-ul { background: none; text-decoration: underline 2px var(--hl-strong, #c99700); }
  mark.md-hl.md-tc { background: none; color: var(--hl-strong, #d92d20); }
  .math-display { display: block; text-align: center; margin: .7em 0; }
  .md-page { border-bottom: 1px solid #ddd; color: #666; font-size: 9pt; }
`;
// The page box and pagination rules are the exam printer's; the Markdown rules add the marks.
export const PRINT_CSS = `${EXAM_PRINT_CSS}\n${MARKDOWN_PRINT_CSS}`;
const KATEX_CSS_URL = new URL('./vendor/katex/katex.min.css', import.meta.url);
export const base64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
};
// The desktop printer loads the exported HTML from a data: URL, so relative font URLs in
// KaTeX's stylesheet cannot resolve. Without those fonts Chrome flattens MathML constructs
// such as \overset (the label lands beside the arrow instead of above it). Embed them.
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
      } catch { /* Keep the original URL if a font cannot be read. */ }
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
    } catch { /* A picture that is gone stays as it was shown. */ }
  }
}

// Build a self-contained HTML document from the Markdown text and/or the notes.
export async function markdownPdfHtml({ title = '', documentText = '', notesText = '', toHtml, imageUrl = null, keepSource = true, doc = typeof document !== 'undefined' ? document : null }) {
  if (!toHtml) throw Error('Markdown rendering is not available.');
  const holder = doc.createElement('div');
  const documentEl = doc.createElement('div'), notesEl = doc.createElement('div');
  documentEl.className = 'md-doc';
  notesEl.className = 'md-doc';
  holder.append(documentEl, notesEl);
  for (const [host, text, own] of [[documentEl, documentText, true], [notesEl, notesText, false]]) {
    if (!text) continue;
    // KaTeX's HTML layout keeps constructs like \overset stacked in print; its MathML output
    // is flattened by Chromium's print path (the label lands beside the arrow).
    await renderMarkdown(host, text, toHtml, { document: own, imageUrl, katexOutput: 'html' });
    if (/\p{Script=Han}/u.test(text)) await rubyElement(host).catch(() => {});
  }
  await inlineBlobs(holder);
  const heading = title ? `<h1>${escapeHtml(title)}</h1>` : '';
  // exam-pdf.js paginates .exam-flow into .exam-pages (both on desktop and in the
  // rasterising fallback), so the document must carry that structure.
  // The desktop printer uses native CSS pagination (data-paginate="off"); the web/Android
  // raster fallback still needs .exam-flow/.exam-pages for its page-by-page JPEG binding.
  // The source travels inside the PDF as an embedded file (added after printing), so the
  // styled export can be turned back into Markdown. The meta is only a carrier for the bytes.
  let sourceMeta = '';
  if (keepSource) {
    const markdown = `<!-- notecomplete-source v1 -->\n${documentText || ''}${notesText ? `\n\n<!-- NOTES -->\n\n${notesText}` : ''}`;
    const bytes = new TextEncoder().encode(markdown);
    sourceMeta = bytes.byteLength <= (8 << 20)
      ? `<meta name="notecomplete:markdown" content="${base64(bytes.buffer)}" data-bytes="${bytes.byteLength}">`
      : '<meta name="notecomplete:markdown" content="" data-skipped="too-large">';
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title || 'Document')}</title>${sourceMeta}<style>${await fullPrintCss()}</style></head><body data-paginate="off"><div class="exam-flow">${heading}${holder.innerHTML}</div><div class="exam-pages"></div></body></html>`;
}

export async function renderMarkdownPdf(html, title, { bridge = globalThis.notecompleteFiles, call, css = MARKDOWN_PRINT_CSS, keepSource = true } = {}) {
  // On the desktop this goes through webContents.printToPDF with all the styles; elsewhere
  // exam-pdf.js rasterises the same HTML and binds the rasters with jpegPagesPdf.
  const { pdf } = await renderExamPdfAndTapes(html, { title, bridge, call, css: css || await fullPrintCss() });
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
