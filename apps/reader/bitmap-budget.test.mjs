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

test('headless microbenchmark: scroll + pinch-zoom churn (unbounded vs naive LRU vs two-phase BitmapBudget)', (t) => {
  const MB = 1024 * 1024;
  const MAX_BYTES = 96 * MB;
  const PDF_PAGE_BYTES = 16 * MB;
  const INK_CACHE_BYTES = 8 * MB;
  const STANDIN_BYTES = 4 * MB;
  const ZOOM_TILE_BYTES = 12 * MB;
  const STEPS = 30;

  // Build deterministic workload: scroll across 30 pages with lookahead preloads, ink caches, and pinch-zoom gestures
  const visiblePagesAt = (p) => new Set([p, p + 1]);

  // 1) Unbounded baseline
  function runUnbounded() {
    const cache = new Map();
    let used = 0, peak = 0, rasterOps = 0;
    for (let p = 0; p < STEPS; p++) {
      for (const [k, bytes] of [
        [`pdf:${p}`, PDF_PAGE_BYTES],
        [`pdf:${p + 1}`, PDF_PAGE_BYTES],
        [`ink:${p}`, INK_CACHE_BYTES],
        [`standin:${p}`, STANDIN_BYTES],
        [`pdf:${p + 2}`, PDF_PAGE_BYTES],
        [`pdf:${p + 3}`, PDF_PAGE_BYTES],
      ]) {
        if (!cache.has(k)) { cache.set(k, bytes); used += bytes; rasterOps++; }
        if (used > peak) peak = used;
      }
      if (p % 3 === 0) {
        for (let frame = 1; frame <= 5; frame++) {
          const k = `zoom:${p}:f${frame}`;
          cache.set(k, ZOOM_TILE_BYTES);
          used += ZOOM_TILE_BYTES;
          rasterOps++;
          if (used > peak) peak = used;
        }
      }
    }
    return { peakBytes: peak, visiblePdfEvictions: 0, rasterOps };
  }

  // 2) Naive LRU capped at MAX_BYTES (no priority, no pinning, no zoom deferral)
  function runNaiveLru() {
    const cache = new Map(); // insertion order = LRU
    let used = 0, peak = 0, visiblePdfEvictions = 0, rasterOps = 0;
    const put = (key, bytes, visibleSet) => {
      if (cache.has(key)) {
        const b = cache.get(key);
        cache.delete(key);
        cache.set(key, b);
        return;
      }
      while (used + bytes > MAX_BYTES && cache.size > 0) {
        const [victimKey, victimBytes] = cache.entries().next().value;
        cache.delete(victimKey);
        used -= victimBytes;
        if (victimKey.startsWith('pdf:')) {
          const page = Number(victimKey.slice(4));
          if (visibleSet.has(page)) visiblePdfEvictions++;
        }
      }
      cache.set(key, bytes);
      used += bytes;
      rasterOps++;
      if (used > peak) peak = used;
    };

    for (let p = 0; p < STEPS; p++) {
      const vis = visiblePagesAt(p);
      put(`pdf:${p}`, PDF_PAGE_BYTES, vis);
      put(`pdf:${p + 1}`, PDF_PAGE_BYTES, vis);
      put(`ink:${p}`, INK_CACHE_BYTES, vis);
      put(`standin:${p}`, STANDIN_BYTES, vis);
      // Lookahead preloads + offscreen churn
      put(`pdf:${p + 2}`, PDF_PAGE_BYTES, vis);
      put(`pdf:${p + 3}`, PDF_PAGE_BYTES, vis);
      put(`ink:${p + 2}`, INK_CACHE_BYTES, vis);
      if (p % 3 === 0) {
        for (let frame = 1; frame <= 5; frame++) {
          put(`zoom:${p}:f${frame}`, ZOOM_TILE_BYTES, vis);
        }
      }
    }
    return { peakBytes: peak, visiblePdfEvictions, rasterOps };
  }

  // 3) Two-phase BitmapBudget with priority, pinned, softSpared, and shouldDeferRaster
  function runBitmapBudget() {
    const budget = createBitmapBudget({ maxBytes: MAX_BYTES });
    const live = new Set();
    let peak = 0, visiblePdfEvictions = 0, rasterOps = 0, deferredZoomRasters = 0;
    let currentVisible = visiblePagesAt(0);

    const ensure = (key, opts) => {
      if (live.has(key)) {
        budget.touch(key, opts);
        return;
      }
      live.add(key);
      rasterOps++;
      budget.register(key, {
        ...opts,
        evict: (evictedKey) => {
          live.delete(evictedKey);
          if (evictedKey.startsWith('pdf:')) {
            const page = Number(evictedKey.slice(4));
            if (currentVisible.has(page)) visiblePdfEvictions++;
          }
        },
      });
      const { usedBytes } = budget.stats();
      if (usedBytes > peak) peak = usedBytes;
    };

    const t0 = performance.now();
    for (let p = 0; p < STEPS; p++) {
      currentVisible = visiblePagesAt(p);
      // Unpin pages that scrolled out of view
      for (const k of live) {
        if (k.startsWith('pdf:')) {
          const page = Number(k.slice(4));
          budget.update(k, { pinned: currentVisible.has(page), priority: currentVisible.has(page) ? 30 : 10 });
        } else if (k.startsWith('ink:')) {
          const page = Number(k.slice(4));
          budget.update(k, { pinned: currentVisible.has(page), priority: 5 });
        }
      }
      ensure(`pdf:${p}`, { bytes: PDF_PAGE_BYTES, priority: 30, pinned: true });
      ensure(`pdf:${p + 1}`, { bytes: PDF_PAGE_BYTES, priority: 30, pinned: true });
      ensure(`ink:${p}`, { bytes: INK_CACHE_BYTES, priority: 5, pinned: true });
      ensure(`standin:${p}`, { bytes: STANDIN_BYTES, priority: 15, pinned: true, softSpared: true });
      ensure(`pdf:${p + 2}`, { bytes: PDF_PAGE_BYTES, priority: 10, pinned: false });
      ensure(`pdf:${p + 3}`, { bytes: PDF_PAGE_BYTES, priority: 10, pinned: false });
      ensure(`ink:${p + 2}`, { bytes: INK_CACHE_BYTES, priority: 5, pinned: false });

      if (p % 3 === 0) {
        budget.beginInteractiveZoom();
        for (let frame = 1; frame <= 4; frame++) {
          if (budget.shouldDeferRaster) {
            deferredZoomRasters++;
            continue;
          }
          ensure(`zoom:${p}:f${frame}`, { bytes: ZOOM_TILE_BYTES, priority: 25, pinned: true });
        }
        budget.endInteractiveZoom();
        // Final settled detail tile after pinch gesture ends
        ensure(`zoom:${p}:f5`, { bytes: ZOOM_TILE_BYTES, priority: 25, pinned: true });
      }
    }
    const elapsedMs = performance.now() - t0;
    return { peakBytes: peak, visiblePdfEvictions, rasterOps, deferredZoomRasters, elapsedMs };
  }

  const unbounded = runUnbounded();
  const naive = runNaiveLru();
  const budgeted = runBitmapBudget();

  t.diagnostic(
    `[BitmapBudget bench] max=${MAX_BYTES / MB}MB | ` +
    `unbounded: peak=${(unbounded.peakBytes / MB).toFixed(0)}MB, ops=${unbounded.rasterOps} | ` +
    `naiveLRU: peak=${(naive.peakBytes / MB).toFixed(0)}MB, visiblePdfEvictions=${naive.visiblePdfEvictions}, ops=${naive.rasterOps} | ` +
    `BitmapBudget: peak=${(budgeted.peakBytes / MB).toFixed(0)}MB, visiblePdfEvictions=${budgeted.visiblePdfEvictions}, ops=${budgeted.rasterOps}, deferredZoom=${budgeted.deferredZoomRasters}, time=${budgeted.elapsedMs.toFixed(2)}ms`
  );

  // Unbounded exceeds budget massively
  assert.ok(unbounded.peakBytes > MAX_BYTES * 5, 'unbounded grows far past 96 MB');
  // Both bounded strategies stay strictly within MAX_BYTES
  assert.ok(budgeted.peakBytes <= MAX_BYTES, `BitmapBudget peak ${budgeted.peakBytes} <= ${MAX_BYTES}`);
  // Two-phase BitmapBudget eliminates visible-page PDF evictions compared to naive LRU
  assert.ok(naive.visiblePdfEvictions > 0, `naive LRU evicts visible PDF pages (${naive.visiblePdfEvictions})`);
  assert.equal(budgeted.visiblePdfEvictions, 0, 'two-phase BitmapBudget keeps 0 visible PDF evictions');
  // Interactive zoom deferral skips all 40 intermediate pinch frames
  assert.equal(budgeted.deferredZoomRasters, 40);
  assert.ok(budgeted.rasterOps < naive.rasterOps, 'fewer total raster allocations thanks to zoom deferral');
});
