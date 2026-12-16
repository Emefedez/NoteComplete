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

import { pdfCrop } from './pick.js';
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
