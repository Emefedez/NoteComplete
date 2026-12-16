onmessage = async ({ data: { id, bitmap, useWebp } }) => {
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    bitmap.close();
    let blob = null;
    if (useWebp) try {
      const webp = await canvas.convertToBlob({ type: "image/webp", quality: 0.92 });
      if (webp && webp.type === "image/webp") blob = webp;
    } catch {}
    if (!blob) blob = await canvas.convertToBlob({ type: "image/png" });
    canvas.width = canvas.height = 0;
    postMessage({ id, blob });
  } catch (error) {
    bitmap?.close?.();
    postMessage({ id, error: String(error) });
  }
};
