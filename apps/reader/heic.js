const done = new Map();
const blobUrls = new Map(), dataUrls = new Map();
let worker = null, next = 0, idleTimer = 0;
const waiting = new Map();
const IDLE_MS = 60_000;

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
export function heicBlob(bytes) {
  return decode(new Uint8Array(bytes));
}
const keyOf = (href) => `${href.length}:${href.slice(0, 160)}:${href.slice(-160)}`;

function decoded(href) {
  const key = keyOf(href);
  if (!done.has(key)) {
    const comma = href.indexOf(',');
    const binary = atob(href.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const job = decode(bytes);
    job.catch(() => done.delete(key));
    done.set(key, job);
  }
  return done.get(key);
}
function cached(map, key, make) {
  if (!map.has(key)) {
    const job = Promise.resolve().then(make);
    job.catch(() => map.delete(key));
    map.set(key, job);
  }
  return map.get(key);
}

export function heicUrl(href) {
  return cached(blobUrls, keyOf(href), () => decoded(href).then((blob) => URL.createObjectURL(blob)));
}

export function heicDataUrl(href) {
  return cached(dataUrls, keyOf(href), async () => {
    const blob = await decoded(href);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return `data:${blob.type || "image/jpeg"};base64,${btoa(binary)}`;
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
  if (!first || await showsHeic(first)) return;
  await Promise.all(pictures.map(async (image) => {
    const href = image.getAttribute('href') || '';
    if (!href.startsWith('data:image/heic')) return;
    try {
      const url = await (dataUrl ? heicDataUrl(href) : heicUrl(href));
      if (image.getAttribute('href') !== href) return;
      image.setAttribute('href', url);
      image.setAttribute('data-converted', 'heic');
    } catch (error) {
      console.warn('HEIC photo not shown:', error.message);
    }
  }));
}
