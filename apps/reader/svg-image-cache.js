// Externalizes large inline data:image/...;base64,... URIs out of page SVG strings
// into cached blob: URLs, compresses heavy prefabs/pictures (>250 KB) to compact WebP,
// persists compressed blobs in IndexedDB so reopening the note never re-decodes huge PNGs,
// and replaces live SVG <image> elements in-place on render.

const DATA_IMAGE_RE = /(href=["'])(data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]{16384,}))(["'])/g;
const MAX_CACHE_ENTRIES = 64;
const DOWNSCALE_BYTES = 250_000; // 250 KB threshold: compress any heavy prefab/picture
const MAX_DIM = 1600;
const IDB_NAME = 'notecomplete-svg-image-cache';
const IDB_STORE = 'blobs';
const IDB_MAX = 120;

const cache = new Map(); // key -> { url, decoded, optimizing, compressed }
let dbPromise = null;

function openCacheDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: 'key' });
          store.createIndex('at', 'at');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet(key) {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result?.blob || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key, blob) {
  const db = await openCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put({ key, blob, at: Date.now() });
    const countReq = store.count();
    countReq.onsuccess = () => {
      if (countReq.result <= IDB_MAX) return;
      let toDrop = countReq.result - IDB_MAX;
      const cur = store.index('at').openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c || toDrop <= 0) return;
        c.delete();
        toDrop--;
        c.continue();
      };
    };
  } catch {
    // Ignore quota/private-mode IndexedDB errors.
  }
}

function fingerprint(mime, b64) {
  const n = b64.length;
  const mid = n >> 1;
  return `${mime}:${n}:${b64.slice(0, 48)}:${b64.slice(mid, mid + 48)}:${b64.slice(-48)}`;
}

function base64ToBlob(mime, b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: `image/${mime}` });
}

function touchCache(key, entry) {
  cache.delete(key);
  cache.set(key, entry);
  while (cache.size > MAX_CACHE_ENTRIES) {
    const [oldKey, oldEntry] = cache.entries().next().value;
    cache.delete(oldKey);
    try { URL.revokeObjectURL(oldEntry.url); } catch {}
  }
}

function swapLiveUrl(key, entry, nextBlob) {
  const prevUrl = entry.url;
  const nextUrl = URL.createObjectURL(nextBlob);
  if (cache.get(key) !== entry) {
    URL.revokeObjectURL(nextUrl);
    return;
  }
  entry.url = nextUrl;
  entry.decoded = false;
  entry.compressed = true;
  if (typeof document !== 'undefined') {
    for (const el of document.querySelectorAll(`image[href="${prevUrl}"]`)) {
      el.setAttribute('href', nextUrl);
    }
  }
  setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch {} }, 5000);
}

async function optimizeLargeBlob(key, entry, blob) {
  if (entry.optimizing || entry.compressed) return;
  entry.optimizing = true;
  try {
    const cachedBlob = await idbGet(key);
    if (cachedBlob && cachedBlob.size < blob.size) {
      swapLiveUrl(key, entry, cachedBlob);
      return;
    }
    if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return;
    const bmp = await createImageBitmap(blob);
    try {
      const scale = Math.min(1, MAX_DIM / Math.max(bmp.width || 1, bmp.height || 1));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bmp, 0, 0, w, h);
      let compact = null;
      for (const q of [0.86, 0.72]) {
        try { compact = await canvas.convertToBlob({ type: 'image/webp', quality: q }); } catch {}
        if (compact && compact.size <= 350_000) break;
      }
      if (!compact || compact.size >= blob.size * 0.85) {
        try { compact = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.84 }); } catch {}
      }
      if (!compact || compact.size >= blob.size * 0.85) return;
      void idbPut(key, compact);
      swapLiveUrl(key, entry, compact);
    } finally {
      bmp.close?.();
    }
  } catch {
    // Keep original blob URL on any unsupported browser/format.
  }
}

export function externalizeSvgDataImages(svg) {
  if (typeof svg !== 'string' || !svg.includes('data:image/') || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return svg;
  }
  return svg.replace(DATA_IMAGE_RE, (full, pre, _uri, mime, b64, post) => {
    const key = fingerprint(mime, b64);
    let entry = cache.get(key);
    if (entry) {
      touchCache(key, entry);
      return `${pre}${entry.url}${post}`;
    }
    try {
      const blob = base64ToBlob(mime, b64);
      const url = URL.createObjectURL(blob);
      entry = { url, decoded: false, optimizing: false, compressed: false };
      touchCache(key, entry);
      if (blob.size >= DOWNSCALE_BYTES) {
        setTimeout(() => { void optimizeLargeBlob(key, entry, blob); }, 30);
      }
      return `${pre}${url}${post}`;
    } catch {
      return full;
    }
  });
}

export function markSvgImageDecoded(url) {
  for (const entry of cache.values()) {
    if (entry.url === url) { entry.decoded = true; return; }
  }
}

export function isSvgImageDecoded(url) {
  for (const entry of cache.values()) {
    if (entry.url === url) return entry.decoded;
  }
  return false;
}

export function clearSvgImageCache() {
  for (const entry of cache.values()) {
    try { URL.revokeObjectURL(entry.url); } catch {}
  }
  cache.clear();
}
