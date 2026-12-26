import test from 'node:test';
import assert from 'node:assert/strict';
import { chineseLines } from './pick.js';
import { templates, matches } from './handwrite.js';

test('workbook spacing and non-Chinese lines', () => {
  assert.equal(chineseLines('Vocabulary\n电 话\n \n 手 机 \n𠀀'), '电话\n手机\n𠀀');
});
test('match rescaled, reordered strokes and show similar shapes', () => {
  const index = templates([
    ['一', [[0,50,100,50]]],
    ['十', [[0,50,100,50],[50,100,50,0]]],
    ['二', [[0,90,100,90],[0,20,100,20]]],
  ]);
  assert.deepEqual(matches([], index), []);
  const hits = matches([[[120,20],[121,150],[120,220]],[[20,120],[220,120]]], index);
  assert.equal(hits[0], '十');
  assert.ok(hits.includes('一'));
  assert.equal(matches([[[10,4],[100,4]]], index)[0], '一');
});

import { compose, formatCharHover } from './radicals.js';
test('composition respects repeated components and alternate radical forms', () => {
  const entries = [
    {char:'林', parts:['木','木']}, {char:'休', parts:['亻','木']},
    {char:'森', parts:['木','木','木']}, {char:'好', parts:['女','子']},
  ];
  assert.deepEqual(compose(entries,'木木'), ['林','森']);
  assert.deepEqual(compose(entries,'人木'), ['休']);
  assert.deepEqual(compose(entries,'女+子'), ['好']);
  assert.equal(formatCharHover('好', { readings: ['hǎo', 'hào'], definition: 'good, well' }), '好 · hǎo / hào — good, well');
  assert.equal(formatCharHover('好', { readings: ['hǎo'], definition: '' }), '好 · hǎo');
  assert.equal(formatCharHover('好', null), '');
});

import { radicalSearch } from './radical-names.js';
test('guide search accepts Spanish without accents, English and variants', () => {
  for (const q of ['water', 'AGUA', '水']) assert.ok(radicalSearch(q).includes('氵'));
  for (const q of ['arbol', 'tree']) assert.ok(radicalSearch(q).includes('木'));
  assert.ok(radicalSearch('corazon').includes('忄'));
});

import { pdfCrop, analyzeGrabResult, copyStyledToClipboard } from './pick.js';
test('PDF recognition uses a padded 300 dpi crop with the page placement offset', async t => {
  const prior = globalThis.document;
  t.after(() => { if (prior) globalThis.document = prior; else delete globalThis.document; });
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  let render;
  const page = {
    getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }),
    render: options => { render = options; return { promise: Promise.resolve() }; },
  };
  const backgrounds = { document: async () => ({ getPage: async () => page }) };
  const canvas = await pdfCrop(backgrounds, { page_index: 0 }, {x: 10, y: 20, width: 600, height: 800}, [34, 68, 72, 36]);
  assert.equal(canvas.width, 348);
  assert.equal(canvas.height, 198);
  assert.deepEqual(render.transform, [1, 0, 0, 1, -76, -176]);
});

test('chineseLines accepts structured OCR result objects and analyzeGrabResult preserves Pinyin', () => {
  assert.equal(chineseLines({ text: 'Vocabulary\n电 话\n手 机', lines: [] }), '电话\n手机');
  const py = analyzeGrabResult({ text: 'nǐ hǎo shì jiè', lines: [{ text: 'nǐ hǎo shì jiè', bbox: { x0: 0, y0: 0, x1: 100, y1: 20 } }] });
  assert.equal(py.mode, 'pinyin');
  assert.equal(py.pinyinText, 'nǐ hǎo shì jiè');

  const paired = analyzeGrabResult('nǐ hǎo\n你好');
  assert.equal(paired.mode, 'paired');
  assert.deepEqual(paired.pairs, [{ han: '你好', pinyin: 'nǐ hǎo', source: 'above' }]);
});

test('copyStyledToClipboard writes rich text/plain + text/html ruby when ClipboardItem is supported', async t => {
  const priorItem = globalThis.ClipboardItem;
  t.after(() => { if (priorItem) globalThis.ClipboardItem = priorItem; else delete globalThis.ClipboardItem; });
  globalThis.ClipboardItem = class FakeClipboardItem {
    constructor(data) { this.data = data; }
  };

  let writtenItems = null;
  let writtenText = null;
  const clipboard = {
    async write(items) { writtenItems = items; },
    async writeText(text) { writtenText = text; },
  };

  const rubyRes = await copyStyledToClipboard('你好', 'nǐ hǎo', 'ruby', clipboard);
  assert.equal(rubyRes.rich, true);
  assert.equal(rubyRes.plain, '你好[nǐ hǎo]');
  assert.equal(rubyRes.html, '<ruby>你<rt>nǐ</rt>好<rt>hǎo</rt></ruby>');
  assert.equal(writtenItems.length, 1);
  assert.equal(await writtenItems[0].data['text/plain'].text(), '你好[nǐ hǎo]');
  assert.equal(await writtenItems[0].data['text/html'].text(), '<ruby>你<rt>nǐ</rt>好<rt>hǎo</rt></ruby>');

  // Fallback to writeText when ClipboardItem is absent
  delete globalThis.ClipboardItem;
  const fallbackRes = await copyStyledToClipboard('你好', 'nǐ hǎo', 'ruby', clipboard);
  assert.equal(fallbackRes.rich, false);
  assert.equal(writtenText, '你好[nǐ hǎo]');

  // Plain Pinyin copy
  await copyStyledToClipboard('你好', 'ni3 hao3', 'pinyin', clipboard);
  assert.equal(writtenText, 'nǐ hǎo');
});
