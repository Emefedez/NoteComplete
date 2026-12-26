import test from 'node:test';
import assert from 'node:assert/strict';
import { stripPrefabNoiseForSearch, contentSearcher, contentIndex } from './content-search.js';

test('stripPrefabNoiseForSearch removes base64/SVG prefab payloads while preserving readable prefab titles', () => {
  const md = [
    '# Estadística',
    '![notecomplete-prefab:{"kind":"uml","title":"Inferencia Tema 4","elements":[{"id":"a"}]}](data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0Lz48L3N2Zz4=)',
    'Normal paragraph about Normal Z.',
    '![Vaccines chart](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==)',
  ].join('\n');

  const cleaned = stripPrefabNoiseForSearch(md);
  assert.match(cleaned, /Inferencia Tema 4/);
  assert.match(cleaned, /Normal paragraph about Normal Z/);
  assert.match(cleaned, /Vaccines chart/);
  assert.doesNotMatch(cleaned, /PHN2Zy/);
  assert.doesNotMatch(cleaned, /iVBORw0KGgo/);
  assert.doesNotMatch(cleaned, /notecomplete-prefab/);
  assert.doesNotMatch(cleaned, /data:image/);
});

test('contentSearcher does not return base64 prefab garbage hits for Markdown files', async () => {
  const md = [
    '# Apuntes',
    '![notecomplete-prefab:{"kind":"plot","title":"Curva Gaussiana"}](data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M0%200%22%2F%3E%3C%2Fsvg%3E)',
    'Texto real sobre probabilidad.',
  ].join('\n');
  const library = {
    open: async () => ({ size: md.length, text: async () => md }),
    store: { get: async () => null, set: async () => {} },
    searchData: async () => null,
  };
  const searcher = contentSearcher(library);
  const entry = { key: 'doc1', name: 'apuntes.md', source: 'local', size: md.length, modifiedTime: 1 };

  const garbage = await searcher.search([entry], 'xmlns');
  assert.equal(garbage.results.length, 0);

  const titleHit = await searcher.search([entry], 'Gaussiana');
  assert.equal(titleHit.results.length, 1);

  const bodyHit = await searcher.search([entry], 'probabilidad');
  assert.equal(bodyHit.results.length, 1);
});

test('contentIndex indexes both legacy array OCR entries and fast-OCR { words, fast: true } entries', () => {
  const idx = contentIndex({
    pages: { 0: 0 },
    ocr: { 0: { words: [{ text: 'Eigenvalue', box: [0, 0, 10, 10] }], fast: true } },
  });
  const hits = idx.search('Eigenvalue');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].source, 'ocr');
});
