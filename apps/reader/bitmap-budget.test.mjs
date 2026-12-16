import test from 'node:test';
import assert from 'node:assert/strict';
import { createBitmapBudget } from './bitmap-budget.js';

test('createBitmapBudget evicts unpinned/softSpared in Phase 1 before pinned by priority in Phase 2', () => {
  const evicted = [];
  const budget = createBitmapBudget({ maxBytes: 100 });

  budget.register('offscreen', { bytes: 40, priority: 20, pinned: false, evict: (k) => evicted.push(k) });
  budget.register('ink-visible', { bytes: 40, priority: 5, pinned: true, evict: (k) => evicted.push(k) });
  budget.register('pdf-visible', { bytes: 20, priority: 30, pinned: true, evict: (k) => evicted.push(k) });

  // Adding 30 bytes must evict 'offscreen' first (Phase 1)
  budget.register('tile-1', { bytes: 30, priority: 30, pinned: true, evict: (k) => evicted.push(k) });
  assert.deepEqual(evicted, ['offscreen']);
  assert.equal(budget.stats().usedBytes, 90);

  // Adding 40 more bytes must evict lowest-priority pinned entry ('ink-visible'), NOT 'pdf-visible'
  budget.register('tile-2', { bytes: 40, priority: 30, pinned: true, evict: (k) => evicted.push(k) });
  assert.deepEqual(evicted, ['offscreen', 'ink-visible']);
  assert.equal(budget.stats().usedBytes, 90);
});

test('interactive zoom deferral tracks nested zoom gestures cleanly', () => {
  const budget = createBitmapBudget();
  assert.equal(budget.shouldDeferRaster, false);
  budget.beginInteractiveZoom();
  assert.equal(budget.shouldDeferRaster, true);
  budget.endInteractiveZoom();
  assert.equal(budget.shouldDeferRaster, false);
});
