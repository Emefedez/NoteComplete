/**
 * Bounded LRU render cache for expensive deterministic HTML/SVG renders (KaTeX, Mermaid, etc.).
 * Keeps hot entries in memory and enforces both entry-count and byte-size ceilings.
 */
export function createRenderCache({ maxEntries = 2000, maxBytes = 8 * 1024 * 1024 } = {}) {
  const map = new Map(); // key -> { value, bytes }
  let totalBytes = 0;
  let hits = 0;
  let misses = 0;

  function byteLength(str) {
    return typeof str === 'string' ? str.length * 2 : 0;
  }

  function evictIfNeeded() {
    while (map.size > maxEntries || totalBytes > maxBytes) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      const entry = map.get(oldestKey);
      map.delete(oldestKey);
      totalBytes -= entry.bytes;
    }
  }

  return {
    get(key) {
      const entry = map.get(key);
      if (!entry) {
        misses++;
        return undefined;
      }
      hits++;
      // Refresh LRU order
      map.delete(key);
      map.set(key, entry);
      return entry.value;
    },

    set(key, value) {
      const bytes = byteLength(value);
      if (bytes > maxBytes) return false;
      const existing = map.get(key);
      if (existing) {
        totalBytes -= existing.bytes;
        map.delete(key);
      }
      map.set(key, { value, bytes });
      totalBytes += bytes;
      evictIfNeeded();
      return true;
    },

    getOrRender(key, renderFn) {
      const cached = this.get(key);
      if (cached !== undefined) return cached;
      const rendered = renderFn();
      if (typeof rendered === 'string') this.set(key, rendered);
      return rendered;
    },

    clear() {
      map.clear();
      totalBytes = 0;
    },

    stats() {
      return { entries: map.size, bytes: totalBytes, hits, misses };
    },
  };
}

/**
 * Fast deterministic FNV-1a 64-bit-like hex hash for cache keys (no async SubtleCrypto overhead).
 */
export function renderCacheKey(kind, version, source) {
  const input = `${kind}\0${version}\0${source}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${kind}:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}:${input.length}`;
}
