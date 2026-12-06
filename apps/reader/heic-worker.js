let lib = null;
async function library() {
  if (!lib) {
    const { default: factory } = await import('./vendor/libheif/libheif-bundle.mjs');
    lib = factory();
    if (lib.ready) await lib.ready;
  }
  return lib;
}
function decodeBase64(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

self.onmessage = async ({ data: { id, bytes, base64 } }) => {
  let canvas = null;
  try {
    const heif = await library();
    const decoder = new heif.HeifDecoder();
    const raw = bytes ? new Uint8Array(bytes) : decodeBase64(base64 || '');
    const images = decoder.decode(raw);
    if (!images?.length) throw Error('No picture in this HEIC file');
    const image = images[0];
    const width = image.get_width(), height = image.get_height();
    const pixels = await new Promise((resolve, reject) => image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (out) => (out ? resolve(out) : reject(Error('Could not decode this HEIC photo')))));
    for (const img of images) img.free?.();
    canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d').putImageData(new ImageData(pixels.data, width, height), 0, 0);
    let blob = null;
    try {
      const webp = await canvas.convertToBlob({ type: 'image/webp', quality: 0.88 });
      if (webp && webp.type === 'image/webp') blob = webp;
    } catch {}
    if (!blob) blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.90 });
    self.postMessage({ id, blob, width, height });
  } catch (error) {
    self.postMessage({ id, error: error?.message || String(error) });
  } finally {
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
};
