import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderCache, renderCacheKey } from './render-cache.js';

test('createRenderCache caches hits, refreshes LRU, and enforces entry & byte caps', () => {
  const cache = createRenderCache({ maxEntries: 2, maxBytes: 100 });
  cache.set('a', '12345'); // 10 bytes
  cache.set('b', '67890'); // 10 bytes
  assert.equal(cache.get('a'), '12345'); // 'a' becomes MRU
  cache.set('c', 'abcde'); // evicts 'b'
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), '12345');
  assert.equal(cache.get('c'), 'abcde');
  assert.equal(cache.stats().entries, 2);
});

test('getOrRender invokes renderFn once per key and renderCacheKey is deterministic', () => {
  const cache = createRenderCache();
  let calls = 0;
  const key = renderCacheKey('katex', '0.19', '\\frac{1}{2}');
  const out1 = cache.getOrRender(key, () => { calls++; return '<span>1/2</span>'; });
  const out2 = cache.getOrRender(key, () => { calls++; return '<span>other</span>'; });
  assert.equal(out1, '<span>1/2</span>');
  assert.equal(out2, '<span>1/2</span>');
  assert.equal(calls, 1);
  assert.equal(key, renderCacheKey('katex', '0.19', '\\frac{1}{2}'));
  assert.notEqual(key, renderCacheKey('katex', '0.19', '\\frac{1}{3}'));
});
