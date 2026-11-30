import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document = { createElement: () => ({}), getElementById: () => null, addEventListener() {}, querySelectorAll: () => [] };
const { kindOf, exportPlan } = await import('./batch-recent.js');

const e = (name, extra = {}) => ({ key: name, name, ...extra });

test('entries are told apart by what they are', () => {
  assert.equal(kindOf(e('a.nfedit')), 'note');
  assert.equal(kindOf(e('a.pdf')), 'pdf');
  assert.equal(kindOf(e('SOI_texto.md')), 'text');
  assert.equal(kindOf(e('pic.png')), 'file');
  assert.equal(kindOf(e('x.md', { source: 'web' })), 'none');
});

test('notes, PDFs and Markdown export together, each with the formats that fit', () => {
  const entries = [e('n.nfedit'), e('s.pdf'), e('t.md'), e('p.png'), e('w.md', { source: 'web' })];
  const { jobs, skipped } = exportPlan(entries, ['pdf', 'noteful', 'original']);
  const by = Object.fromEntries(jobs.map((j) => [j.entry.name, j.formats]));
  assert.deepEqual(by['n.nfedit'], ['pdf', 'noteful', 'original']);
  assert.deepEqual(by['s.pdf'], ['pdf', 'original']);
  assert.deepEqual(by['t.md'], ['pdf', 'original']);
  assert.deepEqual(by['p.png'], ['original']);
  assert.deepEqual(skipped.map((x) => x.name), ['w.md']);
});
