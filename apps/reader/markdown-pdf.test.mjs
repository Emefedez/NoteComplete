import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKDOWN_PRINT_CSS, PRINT_CSS, PRINT_PREVIEW_CSS, markdownPdfHtml, detectBackgroundColor, enhancePrintPixels } from './markdown-pdf.js';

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

test('enhancePrintPixels sharpens dark-mode handwriting without black halos and preserves colored ink saturation', () => {
  const w = 11, h = 7;
  const data = new Uint8ClampedArray(w * h * 4);
  // Fill dark Apple Notes background (#1c1c1e = 28,28,30)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 28; data[i + 1] = 28; data[i + 2] = 30; data[i + 3] = 255;
  }
  const setPx = (x, y, r, g, b) => {
    const i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  };
  // Soft upscaled white stroke on row 2 (blurred edge at x=4, x=6; peak at x=5)
  setPx(4, 2, 110, 110, 112);
  setPx(5, 2, 245, 245, 245);
  setPx(6, 2, 110, 110, 112);
  // Washed-out salmon/blue ink stroke on row 4
  setPx(4, 4, 100, 145, 195);
  setPx(5, 4, 130, 185, 235);
  setPx(6, 4, 100, 145, 195);

  const bg = detectBackgroundColor(data, w, h);
  assert.deepEqual(bg, { r: 28, g: 28, b: 30, dark: true });

  const beforeBlueChroma = 235 - 130;
  enhancePrintPixels(data, w, h, { scale: 2, bg });

  // No pixel anywhere may drop below the dark background (zero black halo!)
  for (let i = 0; i < data.length; i += 4) {
    assert.ok(data[i] >= 28 && data[i + 1] >= 28 && data[i + 2] >= 30,
      `pixel ${i / 4} dropped below background: (${data[i]},${data[i + 1]},${data[i + 2]})`);
  }
  // White stroke center stays crisp and bright
  const peak = (2 * w + 5) * 4;
  assert.ok(data[peak] >= 245);
  // Colored stroke gets richer saturation (higher chroma) while preserving blue dominance
  const blue = (4 * w + 5) * 4;
  assert.ok(data[blue + 2] > data[blue + 1] && data[blue + 1] > data[blue]);
  assert.ok((data[blue + 2] - data[blue]) > beforeBlueChroma);
});

test('enhancePrintPixels normalizeLight maps dark-mode ink to rich non-inverted light-mode palette', () => {
  const w = 11, h = 7;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 28; data[i + 1] = 28; data[i + 2] = 30; data[i + 3] = 255;
  }
  const setPx = (x, y, r, g, b) => {
    const i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  };
  // White neutral ink at (5,2) and bright blue ink at (5,4)
  setPx(5, 2, 245, 245, 245);
  setPx(5, 4, 80, 175, 255);

  const bg = detectBackgroundColor(data, w, h);
  enhancePrintPixels(data, w, h, { scale: 2, bg, normalizeLight: true });

  // Background becomes pure white paper
  assert.equal(data[0], 255);
  assert.equal(data[1], 255);
  assert.equal(data[2], 255);
  // White neutral ink becomes dark charcoal
  const ink = (2 * w + 5) * 4;
  assert.ok(data[ink] < 50 && data[ink + 1] < 50 && data[ink + 2] < 50);
  // Blue ink stays rich blue (NOT inverted to orange!)
  const blue = (4 * w + 5) * 4;
  assert.ok(data[blue + 2] > data[blue] + 80, `expected blue dominance, got (${data[blue]},${data[blue + 1]},${data[blue + 2]})`);
});
