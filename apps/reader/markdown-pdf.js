// Markdown and its notes as one styled PDF. The Rust core renders Markdown to HTML but has
// no CSS engine, so the existing Chromium print path (apps/desktop/html-pdf.js, with the
// JPEG fallback in exam-pdf.js) is used: the same DOM the app shows is rendered with the
// app's mark colours, KaTeX math and pinyin, then printed with the background on.
import { renderMarkdown } from './rich-text.js';
import { rubyElement } from './chinese/ruby.js';
import { renderExamPdfAndTapes } from './exam-pdf.js';

export const MARKDOWN_PRINT_CSS = `
  @page { size: A4; margin: 16mm; }
  html, body { background: #fff; color: #1a202c; }
  body { font: 10.5pt/1.55 system-ui, sans-serif; }
  .md-doc { break-after: page; }
  .md-doc:last-child, .md-doc:only-child { break-after: auto; }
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
export async function markdownPdfHtml({ title = '', documentText = '', notesText = '', toHtml, imageUrl = null, doc = typeof document !== 'undefined' ? document : null }) {
  if (!toHtml) throw Error('Markdown rendering is not available.');
  const holder = doc.createElement('div');
  const documentEl = doc.createElement('div'), notesEl = doc.createElement('div');
  documentEl.className = 'md-doc';
  notesEl.className = 'md-doc';
  holder.append(documentEl, notesEl);
  for (const [host, text, own] of [[documentEl, documentText, true], [notesEl, notesText, false]]) {
    if (!text) continue;
    await renderMarkdown(host, text, toHtml, { document: own, imageUrl, katexOutput: 'mathml' });
    if (/\p{Script=Han}/u.test(text)) await rubyElement(host).catch(() => {});
  }
  await inlineBlobs(holder);
  const heading = title ? `<h1>${escapeHtml(title)}</h1>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>${MARKDOWN_PRINT_CSS}</style></head><body>${heading}${holder.innerHTML}</body></html>`;
}

export async function renderMarkdownPdf(html, title, { bridge = globalThis.notecompleteFiles, call, css = MARKDOWN_PRINT_CSS } = {}) {
  // On the desktop this goes through webContents.printToPDF with all the styles; elsewhere
  // exam-pdf.js rasterises the same HTML and binds the rasters with jpegPagesPdf.
  const { pdf } = await renderExamPdfAndTapes(html, { title, bridge, call, css });
  return pdf;
}
