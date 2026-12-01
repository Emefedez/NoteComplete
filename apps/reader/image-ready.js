export function imageReady(img, src) {
  const loaded = new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error('The picture could not be drawn.'));
  });
  img.src = src;
  return loaded.then(() => (typeof img.decode === 'function' ? img.decode().catch(() => {}) : null)).then(() => img);
}
