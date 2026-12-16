/**
 * Centralized Two-Phase Bitmap/Canvas Memory Budget (inspired by MobiXournal).
 *
 * Coordinates PDF page rasters, zoom-detail tiles, and cached ink rasters under one
 * shared byte ceiling so pools never evict each other into zoom-flicker loops.
 *
 * Phase 1: Reclaim unpinned / off-screen entries (LRU) and `softSpared` stand-ins.
 * Phase 2: Only if still over budget, reclaim pinned entries ordered by ascending
 *          `priority` (e.g. cached ink yields before visible PDF tiles).
 */
export function createBitmapBudget({ maxBytes = 128 * 1024 * 1024 } = {}) {
  const entries = new Map(); // key -> { key, bytes, priority, pinned, softSpared, lastUsed, evict }
  let usedBytes = 0;
  let tick = 0;
  let interactiveZoomDepth = 0;

  function remove(key, invokeEvict = true) {
    const entry = entries.get(key);
    if (!entry) return false;
    entries.delete(key);
    usedBytes = Math.max(0, usedBytes - entry.bytes);
    if (invokeEvict && typeof entry.evict === 'function') {
      try { entry.evict(key); } catch { /* ignore listener errors */ }
    }
    return true;
  }

  function reclaim(neededBytes = 0, protectedKey = null) {
    const target = Math.max(0, maxBytes - neededBytes);
    if (usedBytes <= target) return 0;
    let freed = 0;

    // Phase 1: unpinned or softSpared stand-ins, oldest first
    const phase1 = [...entries.values()]
      .filter((e) => e.key !== protectedKey && (!e.pinned || e.softSpared))
      .sort((a, b) => a.lastUsed - b.lastUsed);

    for (const e of phase1) {
      if (usedBytes <= target) break;
      freed += e.bytes;
      remove(e.key, true);
    }

    if (usedBytes <= target) return freed;

    // Phase 2: pinned entries, lowest priority first, then oldest first
    const phase2 = [...entries.values()]
      .filter((e) => e.key !== protectedKey && e.pinned && !e.softSpared)
      .sort((a, b) => (a.priority - b.priority) || (a.lastUsed - b.lastUsed));

    for (const e of phase2) {
      if (usedBytes <= target) break;
      freed += e.bytes;
      remove(e.key, true);
    }

    return freed;
  }

  return {
    register(key, { bytes, priority = 10, pinned = false, softSpared = false, evict = null }) {
      const size = Math.max(0, Number(bytes) || 0);
      if (entries.has(key)) remove(key, false);
      if (size > 0 && usedBytes + size > maxBytes) {
        reclaim(size, key);
      }
      entries.set(key, {
        key,
        bytes: size,
        priority,
        pinned: Boolean(pinned),
        softSpared: Boolean(softSpared),
        lastUsed: ++tick,
        evict,
      });
      usedBytes += size;
    },

    touch(key, { pinned, softSpared, priority } = {}) {
      const entry = entries.get(key);
      if (!entry) return false;
      entry.lastUsed = ++tick;
      if (pinned !== undefined) entry.pinned = Boolean(pinned);
      if (softSpared !== undefined) entry.softSpared = Boolean(softSpared);
      if (priority !== undefined) entry.priority = priority;
      return true;
    },

    update(key, { pinned, softSpared, priority } = {}) {
      const entry = entries.get(key);
      if (!entry) return false;
      if (pinned !== undefined) entry.pinned = Boolean(pinned);
      if (softSpared !== undefined) entry.softSpared = Boolean(softSpared);
      if (priority !== undefined) entry.priority = priority;
      return true;
    },

    release(key) {
      return remove(key, false);
    },

    beginInteractiveZoom() {
      interactiveZoomDepth++;
    },

    endInteractiveZoom() {
      interactiveZoomDepth = Math.max(0, interactiveZoomDepth - 1);
    },

    get shouldDeferRaster() {
      return interactiveZoomDepth > 0;
    },

    stats() {
      return { usedBytes, maxBytes, count: entries.size, deferring: interactiveZoomDepth > 0 };
    },
  };
}
