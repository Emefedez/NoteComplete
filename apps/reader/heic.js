const done = new Map();
const blobUrls = new Map(), dataUrls = new Map();
let worker = null, next = 0, idleTimer = 0;
const waiting = new Map();
const IDLE_MS = 15_000;
const MEM_LRU_MAX = 64;
const IDB_NAME = 'notecomplete-heic-cache-v1';
const IDB_STORE = 'webp';
const IDB_MAX = 150;
let dbPromise = null;

function openCacheDb() {
  if (dbPromise !== null) return dbPromise;
  if (typeof indexedDB === 'undefined') { dbPromise = Promise.resolve(null); return dbPromise; }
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
    } catch { resolve(null); }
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
    } catch { resolve(null); }
  });
}

async function idbPut(key, blob) {
  const db = await openCacheDb();
  if (!db || !blob) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put({ key, blob, at: Date.now() });
    const countReq = store.count();
    countReq.onsuccess = () => {
      const excess = (countReq.result || 0) - IDB_MAX;
      if (excess <= 0) return;
      let left = excess;
      const curReq = store.index('at').openCursor();
      curReq.onsuccess = () => {
        const cur = curReq.result;
        if (!cur || left-- <= 0) return;
        cur.delete();
        cur.continue();
      };
    };
  } catch {}
}

function decoder() {
  clearTimeout(idleTimer);
  if (!worker) {
    worker = new Worker(new URL('./heic-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      waiting.delete(data.id);
      if (job) data.error ? job.reject(Error(data.error)) : job.resolve(data.blob);
      if (!waiting.size) idleTimer = setTimeout(stop, IDLE_MS);
    };
    worker.onerror = (event) => {
      for (const job of waiting.values()) job.reject(Error(event.message || 'HEIC decoder failed'));
      waiting.clear();
      stop();
    };
  }
  return worker;
}
function stop() {
  worker?.terminate();
  worker = null;
}
function decode(bytes) {
  return new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject });
    decoder().postMessage({ id, bytes: bytes.buffer }, [bytes.buffer]);
  });
}
function decodeBase64InWorker(base64) {
  return new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject });
    decoder().postMessage({ id, base64 });
  });
}
export function heicBlob(bytes) {
  return decode(new Uint8Array(bytes));
}
export const keyOf = (href) => `${href.length}:${href.slice(0, 160)}:${href.slice(-160)}`;

function evictLru(map, onEvict) {
  while (map.size > MEM_LRU_MAX) {
    const [oldestKey, oldestVal] = map.entries().next().value;
    map.delete(oldestKey);
    if (onEvict) Promise.resolve(oldestVal).then(onEvict).catch(() => {});
  }
}

function decoded(href) {
  const key = keyOf(href);
  if (!done.has(key)) {
    const comma = href.indexOf(',');
    const b64 = href.slice(comma + 1);
    const job = (async () => {
      const hit = await idbGet(key);
      if (hit) return hit;
      const blob = await decodeBase64InWorker(b64);
      void idbPut(key, blob);
      return blob;
    })();
    job.catch(() => done.delete(key));
    done.set(key, job);
    evictLru(done);
  }
  return done.get(key);
}
function cached(map, key, make, onEvict) {
  if (!map.has(key)) {
    const job = Promise.resolve().then(make);
    job.catch(() => map.delete(key));
    map.set(key, job);
    evictLru(map, onEvict);
  }
  return map.get(key);
}

export function heicUrl(href) {
  return cached(blobUrls, keyOf(href), () => decoded(href).then((blob) => URL.createObjectURL(blob)), (u) => {
    if (typeof u === 'string' && u.startsWith('blob:')) URL.revokeObjectURL(u);
  });
}

export function heicDataUrl(href) {
  return cached(dataUrls, keyOf(href), async () => {
    const blob = await decoded(href);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return `data:${blob.type || "image/webp"};base64,${btoa(binary)}`;
  });
}

let native = null;
function showsHeic(href) {
  native ??= (async () => {
    const image = new Image();
    image.src = href;
    try { await image.decode(); return image.naturalWidth > 0; } catch { return false; }
  })();
  return native;
}

export async function showHeicPictures(root, { dataUrl = false } = {}) {
  const pictures = [...root.querySelectorAll('image[data-format="heic"]')];
  const first = pictures.map((image) => image.getAttribute('href') || '').find((href) => href.startsWith('data:image/heic'));
  if (!first) return;
  const nativeOk = await showsHeic(first);
  await Promise.all(pictures.map(async (image) => {
    const href = image.getAttribute('href') || '';
    if (!href.startsWith('data:image/heic')) return;
    try {
      // Even on Safari/iPadOS with native HEIC support, use any already-cached fast WebP immediately
      if (nativeOk && !dataUrl) {
        const key = keyOf(href);
        if (!blobUrls.has(key)) {
          const hit = await idbGet(key);
          if (!hit) return;
          blobUrls.set(key, Promise.resolve(URL.createObjectURL(hit)));
          evictLru(blobUrls, (u) => { if (typeof u === 'string' && u.startsWith('blob:')) URL.revokeObjectURL(u); });
        }
      }
      const url = await (dataUrl ? heicDataUrl(href) : heicUrl(href));
      if (image.getAttribute('href') !== href) return;
      image.setAttribute('href', url);
      image.setAttribute('data-converted', 'heic');
    } catch (error) {
      console.warn('HEIC photo not shown:', error.message);
    }
  }));
}
