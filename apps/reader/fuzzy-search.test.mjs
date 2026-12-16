import test from 'node:test';
import assert from 'node:assert/strict';
import { nameMatcher, fuzzyEnabled } from './fuzzy-search.js';
import { SearchIndex } from './search-index.js';
import { findAll } from './text-find.js';

test('file searches fold accents and allow one typo by default', () => {
  assert.equal(fuzzyEnabled(), true);
  const match = nameMatcher('examenes 2026');
  for (const name of ['Exámenes', 'Examenes', 'Exámenes', 'Examens'])
    assert.ok(match(`2026/${name}.md`));
  assert.ok(!match('Exámenes 2025.md'));
  assert.ok(!nameMatcher('examenes', false)('Exámenes'));
  assert.ok(nameMatcher('examenes', false)('Examenes'));
  assert.ok(!nameMatcher('casa')('cosa'));
});

test('indexed notes support strict accents, typo tolerance and regex without typo expansion', () => {
  const index = new SearchIndex();
  index.add({ page: 0, source: 'pdf', words: [{ text: 'Exámenes' }, { text: 'Examens' }] });
  assert.equal(index.search('examenes', 10, { fuzzy: true }).length, 2);
  assert.equal(index.search('examenes', 10, { fuzzy: false }).length, 0);
  assert.equal(index.search('exámenes', 10, { fuzzy: false }).length, 1);
  assert.equal(index.search('examenes', 10, { fuzzy: true, regex: true }).length, 1);
});

test('text highlighting retains offsets across nodes and word lengths', () => {
  assert.deepEqual(findAll(['Los Exá', 'menes y Examens'], 'examenes', true), [
    { from: [0, 4], to: [1, 5] }, { from: [1, 8], to: [1, 15] },
  ]);
  assert.deepEqual(findAll(['Exámenes'], 'examenes', false), []);
});
