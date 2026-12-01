import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { sourceStream, domStream, alignStreams, buildSourceMap } from './md-source-map.js';

const parse = (html) => new DOMParser().parseFromString(`<div>${html}</div>`, 'text/xml').documentElement;
const shown = (stream) => stream.map((t) => t.ch).join('');

test('the source stream drops Markdown syntax and keeps source offsets', () => {
  const md = '# Tema\nSome **bold** and [a link](https://x.test) and =={pink}marked==.\n- item 1\n- item 2\n';
  const s = sourceStream(md);
  assert.equal(shown(s), 'Tema Some bold and a link and marked. item 1 item 2');
  for (const t of s) if (t.ch !== ' ') assert.equal(md[t.at], t.ch, `offset ${t.at}`);
});

test('every highlight tag, including the * underline prefix, keeps its offsets', () => {
  for (const tag of ['', '{_}', '{*mint}', '{.red}']) {
    const md = `a ==${tag}word== b`;
    const stream = sourceStream(md);
    assert.equal(shown(stream), 'a word b', tag);
    for (const t of stream) if (t.ch !== ' ') assert.equal(md[t.at], t.ch, tag);
  }
});

test('code, maths, pictures and page chips are one character each', () => {
  const s = sourceStream('a `code b` $x^2$ ![pic](f.png)\n<!-- page 3 -->\nc');
  assert.equal(shown(s), 'a code b \uFFFC \uFFFC \uFFFC c');
  const stream = domStream(parse('<p>a <code>code b</code> <span class="math"><span class="katex">x^2</span></span> <img src="f.png"></p>\n<div class="md-page" data-page="3">Page 3</div>\n<p>c</p>'));
  assert.equal(shown(stream), 'a code b \uFFFC \uFFFC \uFFFC c');
});

test('fenced code keeps its contents and resumes Markdown parsing after the closing fence', () => {
  const markdown = '~~~~text\n**literal**\n~~~~~\n**formatted**';
  assert.equal(shown(sourceStream(markdown)), ' **literal** formatted');
});

test('dom stream skips KaTeX duplicates and ruby annotations', () => {
  const stream = domStream(parse('<p>a <span class="math"><span class="katex"><span class="katex-mathml">x y</span><span class="katex-html">x</span></span></span><ruby>字<rt>zì</rt></ruby></p>'));
  assert.equal(shown(stream), 'a \uFFFC字');
});

test('the map converts source positions to DOM points and back', () => {
  const md = '# Tema\nSome **bold** and =={pink}marked== text.\n- first item\n- second item\n';
  const html = '<h1>Tema</h1>\n<p>Some <strong>bold</strong> and <mark class="md-hl">marked</mark> text.</p>\n<ul>\n<li>first item</li>\n<li>second item</li>\n</ul>';
  const parsed = parse(html);
  const map = buildSourceMap(parsed, md);
  assert.equal(map.size > 20, true);
  assert.equal(map.lineAt(map.sourceForNode(parsed.getElementsByTagName('li')[0])), 3);
  for (const token of sourceStream(md)) {
    if (token.ch === ' ') continue;
    const point = map.fromSource(token.at);
    assert.ok(point, `no preview point for ${token.at}`);
    const back = map.toSource(point.node, point.offset);
    assert.ok(back != null && Math.abs(back - token.at) <= 2, `${md.slice(token.at, token.at + 8)} → ${back}`);
  }
  const bold = md.indexOf('bold');
  const point = map.fromSource(bold);
  assert.equal(point.node.data.slice(point.offset, point.offset + 4), 'bold');
});

test('row/column helpers agree with the source indices', () => {
  const map = buildSourceMap(null, 'one\ntwo\nthree\n');
  for (const index of [0, 2, 3, 4, 8, 13, 14]) {
    assert.equal(map.indexFromRowCol(map.rowColFromIndex(index)), index);
  }
  assert.equal(map.indexFromRowCol({ row: 0, col: 99 }), 3);
  assert.equal(map.indexFromRowCol({ row: 20, col: 0 }), 14);
});

test('preview numbers follow missing pictures and table cells back to the source', () => {
  const md = '<!-- page 3 -->\n\n![Photo](fig.png)\n\n| A | B |\n| --- | --- |\n| one | two |\n\nDetail';
  const body = parse('<div class="md-page">Page 3</div>\n<p><span class="md-image-missing">Photo</span></p>\n<table><tr><th>A</th><th>B</th></tr><tr><td>one</td><td>two</td></tr></table>\n<p>Detail</p>');
  const map = buildSourceMap(body, md);
  const sourceLine = node => map.lineAt(map.sourceForNode(node));
  assert.equal(sourceLine(body.getElementsByTagName('div')[0]), 1);
  assert.equal(sourceLine(body.getElementsByTagName('p')[0]), 3);
  assert.deepEqual(Array.from(body.getElementsByTagName('tr'), sourceLine), [5, 7]);
  assert.equal(sourceLine(body.getElementsByTagName('p')[1]), 9);
});

test('greedy alignment survives small edits in either stream', () => {
  const a = sourceStream('Hello **world** and ==words==');
  const b = domStream(parse('<p>Hello <strong>world</strong> and <mark>words</mark></p>'));
  const { s2d, d2s } = alignStreams(a, b);
  assert.equal(s2d.filter((j) => j >= 0).length, shown(a).length);
  assert.equal(d2s.filter((i) => i >= 0).length, shown(b).length);
});

test('alignment recovers from characters present on only one side', () => {
  const stream = (text) => [...text].map((ch) => ({ ch }));
  for (const [a, b] of [['aXb', 'ab'], ['tabla | con | celdas texto', 'tabla con celdas texto']]) {
    const map = alignStreams(stream(a), stream(b));
    assert.ok(map.d2s.every((i) => i >= 0), `every DOM char of ${b} maps back to ${a}`);
  }
  for (const [a, b] of [['ab', 'aXb'], ['tabla con celdas texto', 'tabla | con | celdas texto']]) {
    const map = alignStreams(stream(a), stream(b));
    assert.ok(map.s2d.every((j) => j >= 0), `every source char of ${a} maps to ${b}`);
  }
  const map = alignStreams(stream('aXXb'), stream('aYYb'));
  assert.equal(map.d2s[3], 3);
});

test('a highlight around a formula is one rendered character', () => {
  const s = sourceStream('See =={_}$x^2$== now');
  assert.equal(shown(s), 'See \uFFFC now');
});
