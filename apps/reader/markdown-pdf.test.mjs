import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKDOWN_PRINT_CSS, PRINT_CSS, PRINT_PREVIEW_CSS, markdownPdfHtml } from './markdown-pdf.js';

test('the print stylesheet keeps the app mark styles and page setup', () => {
  assert.match(PRINT_CSS, /@page\s*\{\s*size:\s*210mm 297mm/);
  assert.match(MARKDOWN_PRINT_CSS, /mark\.md-hl\s*\{[^}]*var\(--hl/);
  assert.match(MARKDOWN_PRINT_CSS, /mark\.md-hl\.md-ul\s*\{[^}]*underline/);
  assert.match(MARKDOWN_PRINT_CSS, /mark\.md-hl\.md-tc\s*\{[^}]*var\(--hl-strong/);
  assert.match(MARKDOWN_PRINT_CSS, /ruby rt/);
});

test('printing needs a Markdown renderer instead of silently making an empty PDF', async () => {
  await assert.rejects(() => markdownPdfHtml({ title: 'T', documentText: '# Hello' }), /Markdown rendering is not available/);
});

test('preview markup wraps each Markdown section and includes the preview stylesheet', async () => {
  const inertDoc = { createElement: (tag) => makeEl(inertDoc, tag) };
  const doc = {
    createElement: (tag) => makeEl(doc, tag),
    implementation: { createHTMLDocument: () => inertDoc },
    querySelectorAll: () => [],
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('', { status: 200 }); // KaTeX CSS is read from a file URL in the app.
  let html;
  try {
    html = await markdownPdfHtml({
      title: 'Doc', documentText: '# One\na\n# Two\nb', notesText: 'note',
      sections: [
        { index: 0, level: 1, title: 'One', startLine: 1, endLine: 2, text: '# One\na' },
        { index: 1, level: 1, title: 'Two', startLine: 3, endLine: 4, text: '# Two\nb' },
      ],
      previewCss: true, keepSource: false,
      toHtml: async (text) => `<p>${text}</p>`, doc,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.match(html, /class="md-doc nc-print-section" data-nc-section="0"/);
  assert.match(html, /class="md-doc nc-print-section" data-nc-section="1"/);
  assert.match(html, /data-nc-section="notes"/);
  assert.match(html, /<style id="nc-preview-only">/);
  assert.match(html, /Excluded/);
  assert.match(html, /background:\s*transparent\s*!important/);
  // The preview must read like the printed sheet: A4 width, @page margins, page edges.
  assert.match(html, /width:\s*210mm/);
  assert.match(html, /min-height:\s*297mm/);
  assert.match(html, /padding:\s*10mm 11mm/);
  assert.match(html, /\.nc-page-guide/);
});

function makeEl(ownerDocument, tag = 'div') {
  return {
    ownerDocument, tag, childNodes: [], children: [], dataset: {}, attrs: {},
    className: '', _html: '', textContent: '', style: {},
    get innerHTML() {
      return this.children.map((c) => {
        const attrs = [c.className ? `class="${c.className}"` : '',
          ...Object.entries(c.dataset || {}).map(([k, v]) => `data-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${v}"`)].filter(Boolean).join(' ');
        return `<${c.tag}${attrs ? ` ${attrs}` : ''}>${c._html || ''}</${c.tag}>`;
      }).join('') || this._html;
    },
    set innerHTML(value) { this._html = value; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    querySelectorAll() { return []; },
    append(...nodes) { this.children.push(...nodes); this.childNodes.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; this.childNodes = nodes; },
    addEventListener() {},
  };
}
