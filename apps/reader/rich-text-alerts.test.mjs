import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decorateGithubAlerts } from './rich-text.js';
import { MARKDOWN_PRINT_CSS } from './markdown-pdf.js';

// Minimal DOM: enough for decorateGithubAlerts (elements, text nodes, classList, attributes).
class Text {
  constructor(value) { this.nodeType = 3; this.nodeValue = value; this.parentNode = null; }
  get textContent() { return this.nodeValue; }
  remove() { this.parentNode?.removeChild(this); }
}
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = tag.toUpperCase(); this.childNodes = []; this.attrs = {}; this.parentNode = null; this.ownerDocument = doc;
    const cls = new Set();
    this.classList = { add: (...c) => c.forEach((x) => cls.add(x)), contains: (c) => cls.has(c), toString: () => [...cls].join(' ') };
  }
  get className() { return this.classList.toString(); }
  set className(v) { String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this.attrs[k] = String(v); }
  getAttribute(k) { return k === 'class' ? this.className : (this.attrs[k] ?? null); }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.childNodes.push(n); } }
  prepend(...nodes) { for (const n of nodes.reverse()) { n.parentNode = this; this.childNodes.unshift(n); } }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); n.parentNode = null; }
  remove() { this.parentNode?.removeChild(this); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { this.childNodes = [new Text(v)]; }
  querySelectorAll(sel) {
    const tag = sel.toUpperCase(), out = [];
    const walk = (n) => { for (const c of n.childNodes) if (c.nodeType === 1) { if (c.tagName === tag) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
}
const doc = { createElement: (t) => new El(t, doc), createElementNS: (_ns, t) => new El(t, doc) };
const el = (tag, ...kids) => { const e = new El(tag, doc); e.append(...kids.map((k) => (typeof k === 'string' ? new Text(k) : k))); return e; };
const title = (bq) => bq.childNodes[0];

test('all five GitHub alert types get classes, icon and default title', () => {
  for (const [marker, kind, label] of [['NOTE', 'note', 'Note'], ['TIP', 'tip', 'Tip'], ['IMPORTANT', 'important', 'Important'], ['WARNING', 'warning', 'Warning'], ['CAUTION', 'caution', 'Caution']]) {
    const bq = el('blockquote', el('p', `[!${marker}]\nBody text`));
    const root = el('div', bq);
    decorateGithubAlerts(root);
    assert.ok(bq.classList.contains('markdown-alert'));
    assert.ok(bq.classList.contains(`markdown-alert-${kind}`));
    assert.equal(bq.getAttribute('data-alert'), kind);
    assert.ok(title(bq).classList.contains('markdown-alert-title'));
    assert.equal(title(bq).childNodes[0].tagName, 'SVG');
    assert.equal(title(bq).textContent, label);
    assert.equal(bq.childNodes[1].textContent, 'Body text');
    assert.doesNotMatch(bq.textContent, /\[!/);
  }
});

test('markers are case-insensitive and aliases keep their own label', () => {
  const cases = [['warning', 'warning', 'Warning'], ['info', 'note', 'Info'], ['Danger', 'caution', 'Danger'], ['EXAMPLE', 'important', 'Example'], ['hint', 'tip', 'Hint']];
  for (const [marker, kind, label] of cases) {
    const bq = el('blockquote', el('p', `[!${marker}]\nx`));
    decorateGithubAlerts(el('div', bq));
    assert.ok(bq.classList.contains(`markdown-alert-${kind}`), marker);
    assert.equal(title(bq).textContent, label);
  }
});

test('inline body, custom titles and <br> separated bodies', () => {
  const inline = el('blockquote', el('p', '[!WARNING] Watch out'));
  decorateGithubAlerts(el('div', inline));
  assert.equal(title(inline).textContent, 'Warning');
  assert.equal(inline.childNodes[1].textContent, 'Watch out');

  const custom = el('blockquote', el('p', '[!TIP] Faster builds\nUse the cache.'));
  decorateGithubAlerts(el('div', custom));
  assert.equal(title(custom).textContent, 'Faster builds');
  assert.equal(custom.childNodes[1].textContent, 'Use the cache.');

  const br = el('blockquote', el('p', '[!NOTE]', el('br'), '\nSecond line'));
  decorateGithubAlerts(el('div', br));
  assert.equal(title(br).textContent, 'Note');
  assert.equal(br.childNodes[1].textContent, 'Second line');
});

test('nested lists and code survive, marker-only paragraph is removed', () => {
  const list = el('ul', el('li', 'one'), el('li', 'two'));
  const code = el('pre', el('code', 'x <- 1'));
  const bq = el('blockquote', el('p', '[!IMPORTANT]'), list, code);
  decorateGithubAlerts(el('div', bq));
  assert.equal(bq.childNodes.length, 3);
  assert.equal(bq.childNodes[1], list);
  assert.equal(bq.childNodes[2], code);
});

test('ordinary and unknown blockquotes are untouched; decorating twice is idempotent', () => {
  const plain = el('blockquote', el('p', 'Just a quote'));
  const unknown = el('blockquote', el('p', '[!FOOBAR] nope'));
  const alert = el('blockquote', el('p', '[!NOTE]\nhi'));
  const root = el('div', plain, unknown, alert);
  decorateGithubAlerts(root);
  decorateGithubAlerts(root);
  assert.equal(plain.childNodes.length, 1);
  assert.ok(!plain.classList.contains('markdown-alert'));
  assert.equal(unknown.textContent, '[!FOOBAR] nope');
  assert.equal(alert.querySelectorAll('svg').length, 1);
});

test('reader and PDF styles include the GitHub alert look in light and dark', () => {
  assert.match(MARKDOWN_PRINT_CSS, /markdown-alert-warning/);
  assert.match(MARKDOWN_PRINT_CSS, /break-inside:\s*avoid/);
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  assert.match(css, /\.markdown-alert/);
  assert.match(css, /markdown-alert-caution/);
  const rich = readFileSync(new URL('./rich-text.js', import.meta.url), 'utf8');
  assert.match(rich, /decorateGithubAlerts\(element\)/);
});
