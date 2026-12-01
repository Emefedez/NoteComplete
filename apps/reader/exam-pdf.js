import { EXAM_PRINT_CSS } from './exam-html.js';
import { packPages } from './page-export.js';

import { A4_PT, A4_UNITS, paginateAndMeasureDom, tapeLinesFromNormalized } from './exam-pagination.js';

export { A4_UNITS, paginateAndMeasureDom, tapeLinesFromNormalized };
const A4_RASTER = [1488, 2104];

async function pageElementToJpeg(pageEl, css) {
  const [widthPx, heightPx] = A4_RASTER;
  const clone = pageEl.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  const xhtml = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="794" height="1123" viewBox="0 0 794 1123">`
    + `<foreignObject x="0" y="0" width="794" height="1123">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;background:#fff;width:794px;height:1123px;">`
    + `<style>${css.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</style>${xhtml}</div></foreignObject></svg>`;
  const img = new Image();
  img.width = widthPx;
  img.height = heightPx;
  const loaded = new Promise((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(Error('SVG foreignObject rasterization failed'));
  });
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await loaded;
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);
  ctx.drawImage(img, 0, 0, widthPx, heightPx);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  return new Uint8Array(await blob.arrayBuffer());
}

async function waitForHostImages(host) {
  const imgs = Array.from(host.querySelectorAll('img'));
  await Promise.all(imgs.map((im) => {
    if (im.complete && im.naturalWidth > 0) return Promise.resolve();
    if (typeof im.decode === 'function') return im.decode().catch(() => {});
    return new Promise((resolve) => {
      im.addEventListener('load', resolve, { once: true });
      im.addEventListener('error', resolve, { once: true });
    });
  }));
}

async function webFallbackPdf(html, title, call, css = EXAM_PRINT_CSS) {
  const host = document.createElement('div');
  Object.assign(host.style, {
    position: 'fixed', left: '-10000px', top: '0', width: '794px', visibility: 'hidden', pointerEvents: 'none',
  });
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const styleEl = document.createElement('style');
  styleEl.textContent = css;
  host.append(styleEl);
  for (const child of Array.from(doc.body.children)) {
    if (child.tagName !== 'SCRIPT') host.append(document.importNode(child, true));
  }
  document.body.append(host);
  try {
    await waitForHostImages(host);
    const { pages, tapes } = paginateAndMeasureDom(host);
    const jpegs = [];
    const [widthPx, heightPx] = A4_RASTER, [widthPt, heightPt] = A4_PT;
    for (const p of pages) {
      jpegs.push({ bytes: await pageElementToJpeg(p, css), widthPx, heightPx, widthPt, heightPt });
    }
    const { data, layout } = packPages(jpegs);
    const pdfOut = await call('jpegPagesPdf', {
      data,
      layout,
      title: title || 'Exam',
    }, [data.buffer]);
    const pdf = pdfOut instanceof Uint8Array ? pdfOut : new Uint8Array(pdfOut);
    const sizes = pages.map(() => [...A4_UNITS]);
    return { pdf, sizes, pageCount: pages.length, tapes: tapeLinesFromNormalized(tapes, sizes) };
  } finally {
    host.remove();
  }
}

export async function renderExamPdfAndTapes(html, { title = 'Exam', bridge = globalThis.notecompleteFiles, call, css = EXAM_PRINT_CSS } = {}) {
  if (typeof bridge?.renderHtmlPdf === 'function') {
    const res = await bridge.renderHtmlPdf(html);
    const pdf = res.pdf instanceof Uint8Array ? res.pdf : new Uint8Array(res.pdf);
    const sizes = res.sizes?.length ? res.sizes : Array.from({ length: res.pageCount || 1 }, () => [...A4_UNITS]);
    return { pdf, sizes, pageCount: sizes.length, tapes: res.tapes || [] };
  }
  return webFallbackPdf(html, title, call, css);
}
