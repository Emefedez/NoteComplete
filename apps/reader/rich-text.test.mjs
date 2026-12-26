import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainText, texToText, normalizeMarkdown, renderMarkdown, parseWikilinkHref, htmlImagesToMarkdown } from './rich-text.js';

test('AI answers become plain text for a text box', () => {
  const answer = '1. Root Directory (5 clusters): Empieza en 02 $\\rightarrow$ ocupa 02, 03.\n* Cadena en la FAT: 02$\\rightarrow$03(FF)\n**Total**: `0F` y $x^{2} \\le \\frac{a}{b}$';
  assert.equal(plainText(answer), '1. Root Directory (5 clusters): Empieza en 02 → ocupa 02, 03.\n• Cadena en la FAT: 02→03(FF)\nTotal: 0F y x^2 ≤ (a)/(b)');
  assert.equal(texToText('\\alpha + \\unknown'), 'α + unknown');
});

test('normalizeMarkdown rewrites wikilinks outside code spans and fenced blocks', () => {
  const md = [
    'See [[Algebra]], [[Linear Algebra|LinAlg]], and [[Notes (1)#Section 2|Sec 2]].',
    'Inline `[[NotALink]]` and ``[[AlsoNotALink]]`` stay literal.',
    '```js',
    'const x = "[[InFence]]";',
    '```',
    '~~~',
    '[[InTildeFence]]',
    '~~~',
    'Embed ![[Diagram.png]] is untouched.',
  ].join('\n');

  const out = normalizeMarkdown(md);
  assert.match(out, /\[Algebra\]\(#wikilink:Algebra\)/);
  assert.match(out, /\[LinAlg\]\(#wikilink:Linear%20Algebra\)/);
  assert.match(out, /\[Sec 2\]\(#wikilink:Notes%20%281%29%23Section%202\)/);
  assert.match(out, /`\[\[NotALink\]\]`/);
  assert.match(out, /``\[\[AlsoNotALink\]\]``/);
  assert.match(out, /const x = "\[\[InFence\]\]";/);
  assert.match(out, /\[\[InTildeFence\]\]/);
  assert.match(out, /!\[\[Diagram\.png\]\]/);
  assert.equal(plainText('See [[Algebra]] and [[Linear Algebra|LinAlg]]'), 'See Algebra and LinAlg');
});

function createAnchorDomShim() {
  // Minimal DOM shim sufficient for renderMarkdown() anchor & inert container handling
  const makeNode = (tag, attrs = {}, text = '') => {
    const classSet = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
    const dataset = {};
    const node = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      attrs: { ...attrs },
      dataset,
      textContent: text,
      childNodes: [],
      classList: {
        add: (...cls) => cls.forEach(c => classSet.add(c)),
        contains: c => classSet.has(c),
        toString: () => [...classSet].join(' '),
      },
      get className() { return [...classSet].join(' '); },
      set className(v) { classSet.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classSet.add(c)); },
      getAttribute: k => (k in node.attrs ? node.attrs[k] : null),
      setAttribute: (k, v) => { node.attrs[k] = String(v); },
      querySelectorAll(sel) {
        if (sel === 'a') return node.childNodes.filter(c => c.tagName === 'A');
        return [];
      },
      replaceChildren(...nodes) { node.childNodes = [...nodes]; },
    };
    return node;
  };
  const decodeEntities = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const parseAnchors = html => {
    const anchors = [];
    for (const m of html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      anchors.push(makeNode('a', { href: decodeEntities(m[1]) }, decodeEntities(m[2])));
    }
    return anchors;
  };
  const inertDoc = {
    createElement: tag => {
      const el = makeNode(tag);
      let rawHtml = '';
      Object.defineProperty(el, 'innerHTML', {
        get: () => rawHtml,
        set: v => {
          rawHtml = String(v);
          el.childNodes = parseAnchors(rawHtml);
        },
      });
      return el;
    },
    createTreeWalker: () => ({ nextNode: () => null }),
  };
  const ownerDocument = {
    implementation: { createHTMLDocument: () => inertDoc },
    createElement: tag => makeNode(tag),
    createTreeWalker: () => ({ nextNode: () => null }),
  };
  const root = makeNode('div');
  root.ownerDocument = ownerDocument;
  return root;
}

test('renderMarkdown produces safe nc-wikilink anchors with data-wikilink and skips code', async () => {
  const { default: init, markdown_html } = await import('./pkg/noteful_wasm.js');
  await init({ module_or_path: readFileSync(new URL('./pkg/noteful_wasm_bg.wasm', import.meta.url)) });

  const md = [
    'Link [[Target]], [[Target|Alias]], [[Target#Anchor|Custom]], and [[Page 5]].',
    'XSS test: [[<script>alert(1)</script>|<b>Safe</b>]].',
    'Code: `[[CodeLink]]`',
    '```',
    '[[FenceLink]]',
    '```',
  ].join('\n\n');

  const root = createAnchorDomShim();
  await renderMarkdown(root, md, markdown_html, { document: true, decorateCodeAndRuby: false });

  const anchors = root.querySelectorAll('a');
  assert.equal(anchors.length, 5);

  assert.equal(anchors[0].classList.contains('nc-wikilink'), true);
  assert.equal(anchors[0].getAttribute('href'), '#wikilink:Target');
  assert.equal(anchors[0].dataset.wikilink, 'Target');
  assert.equal(anchors[0].textContent, 'Target');

  assert.equal(anchors[1].classList.contains('nc-wikilink'), true);
  assert.equal(anchors[1].getAttribute('href'), '#wikilink:Target');
  assert.equal(anchors[1].dataset.wikilink, 'Target');
  assert.equal(anchors[1].textContent, 'Alias');

  assert.equal(anchors[2].classList.contains('nc-wikilink'), true);
  assert.equal(anchors[2].getAttribute('href'), '#wikilink:Target%23Anchor');
  assert.equal(anchors[2].dataset.wikilink, 'Target#Anchor');
  assert.equal(anchors[2].dataset.wikilinkAnchor, 'Anchor');
  assert.equal(anchors[2].textContent, 'Custom');

  // [[Page 5]] must stay a wikilink, not be hijacked as a page link
  assert.equal(anchors[3].classList.contains('nc-wikilink'), true);
  assert.equal(anchors[3].dataset.wikilink, 'Page 5');
  assert.equal(anchors[3].getAttribute('href'), '#wikilink:Page%205');

  // XSS payloads are safely encoded in href and escaped in text
  assert.equal(anchors[4].classList.contains('nc-wikilink'), true);
  assert.equal(anchors[4].dataset.wikilink, '<script>alert(1)</script>');
  assert.equal(anchors[4].textContent, '<b>Safe</b>');
  assert.equal(parseWikilinkHref(anchors[4].getAttribute('href')).target, '<script>alert(1)</script>');
});

test('htmlImagesToMarkdown converts HTML img tags (including centered paragraphs and linked badges) and skips code', () => {
  const input = [
    '<p align="center"><img src="docs/images/home.png" alt="NoteComplete Home screen" width="100%"></p>',
    '<p align="center"><a href="https://example.com"><img src="docs/images/badge.svg" alt="Badge"></a></p>',
    'Inline `<img src="ignored.png" alt="no">` and fence:',
    '```html',
    '<img src="also-ignored.png">',
    '```',
  ].join('\n');
  const out = htmlImagesToMarkdown(input);
  assert.match(out, /!\[NoteComplete Home screen\]\(docs\/images\/home\.png\)/);
  assert.match(out, /\[!\[Badge\]\(docs\/images\/badge\.svg\)\]\(https:\/\/example\.com\)/);
  assert.match(out, /`<img src="ignored\.png" alt="no">`/);
  assert.match(out, /```html\n<img src="also-ignored\.png">\n```/);
  assert.doesNotMatch(out, /<p align="center">/);
});

test('normalizeMarkdown escapes pipes inside inline math on Markdown table rows so GFM tables do not split formulas', () => {
  const md = [
    '| Tipo | Fórmula |',
    '| --- | --- |',
    '| Intervalo | $P(a\\le X\\le b)$, $P(|X|>k)$ y hallar $c$ con $P(|X-\\mu|\\le c)=1-\\alpha$. |',
    '',
    'Outside table: $P(|X|>k)$ stays untouched.',
  ].join('\n');
  const out = normalizeMarkdown(md, { links: false });
  assert.match(out, /\$P\(\\vert X\\vert>k\)\$/);
  assert.match(out, /\$P\(\\vert X-\\mu\\vert\\le c\)=1-\\alpha\$/);
  assert.match(out, /Outside table: \$P\(\|X\|>k\)\$ stays untouched\./);
});

test('htmlImagesToMarkdown converts centered <p><code>...</code></p> badges into clean Markdown inline code', () => {
  const input = '<p align="center">\n  <code>.nfedit</code> · <code>.notecomp / .notepart</code> · <code>Typst (.typ)</code>\n</p>';
  const out = htmlImagesToMarkdown(input);
  assert.match(out, /`\.nfedit` · `\.notecomp \/ \.notepart` · `Typst \(\.typ\)`/);
  assert.doesNotMatch(out, /<p align="center">/);
  assert.doesNotMatch(out, /<code>/);
});
