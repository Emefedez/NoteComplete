import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKDOWN_PRINT_CSS, PRINT_CSS, markdownPdfHtml } from './markdown-pdf.js';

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
