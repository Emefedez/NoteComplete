// Externalizes large inline data:image/...;base64,... URIs out of page SVG strings
// into cached blob: URLs (and asynchronously downscales/WebP-compresses multi-MB
// images off the critical path) so DOM parsing & re-renders never parse 30+ MB of base64.

const DATA_IMAGE_RE = /(href=["'])(data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]{16384,}))(["'])/g;
const MAX_CACHE_ENTRIES = 64;
const DOWNSCALE_BYTES = 1_500_000; // 1.5 MB raw decoded bytes threshold
const MAX_DIM = 2200;

const cache = new Map(); // key -> { url, decoded, optimizing }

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

async function optimizeLargeBlob(key, entry, blob) {
  if (entry.optimizing || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return;
  entry.optimizing = true;
  try {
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
      try { compact = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 }); } catch {}
      if (!compact || compact.size >= blob.size * 0.85) {
        try { compact = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 }); } catch {}
      }
      if (!compact || compact.size >= blob.size * 0.85) return;
      const prevUrl = entry.url;
      const nextUrl = URL.createObjectURL(compact);
      if (cache.get(key) !== entry) {
        URL.revokeObjectURL(nextUrl);
        return;
      }
      entry.url = nextUrl;
      entry.decoded = false;
      // Swap any live SVG <image> elements currently pointing at the huge uncompressed blob.
      if (typeof document !== 'undefined') {
        for (const el of document.querySelectorAll(`image[href="${prevUrl}"]`)) {
          el.setAttribute('href', nextUrl);
        }
      }
      setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch {} }, 5000);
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
      entry = { url, decoded: false, optimizing: false };
      touchCache(key, entry);
      if (blob.size >= DOWNSCALE_BYTES) {
        // Defer compression slightly so initial paint isn't blocked.
        setTimeout(() => { void optimizeLargeBlob(key, entry, blob); }, 80);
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
