const $ = (id) => document.getElementById(id);
let installed = false, scale = 1, current = null;

function setup() {
  const viewer = $('imageViewer');
  if (!viewer || installed) return viewer;
  installed = true;
  const img = $('imageViewerImage');
  const stage = document.createElement('div');
  stage.className = 'image-viewer-stage';
  const zoom = document.createElement('div');
  zoom.className = 'image-viewer-zoom';
  zoom.append(img);
  stage.append(zoom);
  const bar = document.createElement('div');
  bar.className = 'image-viewer-bar';
  const label = document.createElement('span');
  label.className = 'muted image-viewer-label';
  const out = document.createElement('button'), value = document.createElement('button'), into = document.createElement('button'), fit = document.createElement('button');
  out.type = into.type = fit.type = value.type = 'button';
  out.textContent = '−'; into.textContent = '+'; fit.textContent = 'Fit';
  const editor = document.createElement('button');
  editor.type = 'button'; editor.textContent = 'Open in editor';
  editor.className = 'image-viewer-edit';
  editor.onclick = () => {
    const edit = current?.edit;
    viewer.close();
    edit?.();
  };
  const external = document.createElement('button');
  external.type = 'button'; external.textContent = 'Open in local viewer';
  const close = document.createElement('button');
  close.type = 'button'; close.textContent = '×';
  close.setAttribute('aria-label', 'Close');
  bar.append(out, value, into, fit, label, editor, external, close);
  viewer.replaceChildren(bar, stage);
  viewer.addEventListener('click', (event) => { if (event.target === viewer || event.target === stage) viewer.close(); });
  viewer.addEventListener('close', () => { scale = 1; current = null; apply(); });
  close.onclick = () => viewer.close();
  out.onclick = () => zoomBy(1 / 1.25);
  into.onclick = () => zoomBy(1.25);
  fit.onclick = () => { scale = 1; apply(); stage.scrollLeft = stage.scrollTop = 0; };
  value.onclick = () => { scale = 1; apply(); };
  external.onclick = () => openLocal(current);
  img.onclick = (event) => { event.stopPropagation(); zoomBy(1.25); };
  stage.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.clientX, event.clientY);
  }, { passive: false });
  let drag = null;
  stage.addEventListener('pointerdown', (event) => { drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop }; stage.setPointerCapture?.(event.pointerId); });
  stage.addEventListener('pointermove', (event) => { if (!drag) return; stage.scrollLeft = drag.left - (event.clientX - drag.x); stage.scrollTop = drag.top - (event.clientY - drag.y); });
  const stop = () => { drag = null; };
  stage.addEventListener('pointerup', stop); stage.addEventListener('pointercancel', stop);
  return viewer;
}
function apply() {
  const img = $('imageViewerImage');
  if (!img) return;
  img.style.width = scale === 1 ? '' : `${Math.round(img.naturalWidth * scale)}px`;
  img.style.maxWidth = img.style.maxHeight = 'none';
  const value = document.querySelector('.image-viewer-bar button:nth-child(2)');
  if (value) value.textContent = `${Math.round(scale * 100)}%`;
}
function zoomBy(multiplier, x, y) {
  const stage = document.querySelector('.image-viewer-stage'), img = $('imageViewerImage');
  if (!img?.naturalWidth) return;
  const before = scale;
  scale = Math.max(0.05, Math.min(12, scale * multiplier));
  const atX = x == null ? stage.clientWidth / 2 : x - stage.getBoundingClientRect().left;
  const atY = y == null ? stage.clientHeight / 2 : y - stage.getBoundingClientRect().top;
  const left = (stage.scrollLeft + atX) * (scale / before) - atX;
  const top = (stage.scrollTop + atY) * (scale / before) - atY;
  apply();
  stage.scrollLeft = left; stage.scrollTop = top;
}
export function imageBytes(src) {
  const comma = src.startsWith('data:') ? src.indexOf(',') : -1;
  const data = src.slice(comma + 1);
  if (comma >= 0 && !/;base64$/i.test(src.slice(0, comma))) {
    return new TextEncoder().encode(decodeURIComponent(data));
  }
  const binary = atob(data), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function openLocal(info) {
  if (!info) return;
  const bridge = globalThis.notecompleteFiles;
  if (info.path && bridge?.openExternalPath) return bridge.openExternalPath(info.path);
  if (bridge?.openImageExternal && info.src) {
    const bytes = imageBytes(info.src);
    return bridge.openImageExternal({ name: info.name || 'image.svg', bytes, mime: info.mime || 'image/svg+xml' });
  }
  window.open(info.src, '_blank', 'noopener');
}
export function openImagePreview(src, alt = '', { path = '', name = '', mime = '', edit = null } = {}) {
  const viewer = setup();
  if (!viewer || !src) return;
  viewer.querySelector('.image-viewer-edit').hidden = !edit;
  current = { src, path, edit, name: name || alt || 'image', mime: mime || (src.match(/^data:(image\/[\w+.-]+)/) || [])[1] || '' };
  const img = $('imageViewerImage');
  img.src = src; img.alt = alt || '';
  const label = document.querySelector('.image-viewer-label');
  if (label) label.textContent = current.name;
  scale = 1; apply();
  viewer.showModal?.() ?? (viewer.hidden = false);
}
