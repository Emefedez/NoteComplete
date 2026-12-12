import assert from 'node:assert/strict';
import { chromium, openReader, samplePath, startReader } from './e2e_common.mjs';

const file = process.argv[2] || samplePath('Examen wuolah.pdf');
const pages = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [1, 2];
const server = await startReader({ port: 0 });
let browser;
try {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const p = await browser.newPage({ viewport: { width: 1512, height: 950 }, deviceScaleFactor: 2 });
  await openReader(p, server.origin);
  await p.evaluate(async () => {
    const { PdfBackgrounds } = await import('./pdf-background.js');
    const save = PdfBackgrounds.prototype.backUpPage;
    PdfBackgrounds.prototype.backUpPage = async function (...args) {
      window.pdfOwner = this;
      await save.apply(this, args);
    };
  });
  await p.setInputFiles('#file', file);
  await p.waitForSelector('.sheet .pdf-raster');
  await p.locator('#pagesToggle').evaluate(button => {
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
  });
  await p.waitForFunction(() => window.pdfOwner?.backup?.pageIndex === 0);
  const warm = await p.evaluate(async () => {
    const owner = window.pdfOwner;
    const { width, height, blob } = owner.backup;
    const sheet = document.querySelector('.sheet[data-page="0"]');
    const canvas = sheet.querySelector('canvas.pdf-raster');
    const start = performance.now();
    canvas.width = 0;
    while (performance.now() - start < 2000) {
      await new Promise(requestAnimationFrame);
      const image = sheet.querySelector('img.pdf-raster');
      if (image?.naturalWidth !== width || image.naturalHeight !== height) continue;
      await image.decode();
      await new Promise(requestAnimationFrame);
      return { elapsed: performance.now() - start, bytes: blob.size };
    }
    return null;
  });
  assert(warm && warm.bytes <= 4 * 1024 * 1024, 'Expected a bounded full-resolution page backup');
  console.log(`Warm recovery: ${Math.round(warm.elapsed)} ms, ${warm.bytes} encoded bytes.`);
  assert(warm.elapsed < 100, 'Warm recovery exceeded 100 ms');
  const resumed = await p.evaluate(async () => {
    const owner = window.pdfOwner;
    const { width, height } = owner.backup;
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(resolve => setTimeout(resolve, 5300));
    if (owner.rasters.size) throw Error('Tab did not release its decoded rasters');
    delete document.visibilityState;
    const start = performance.now();
    document.dispatchEvent(new Event('visibilitychange'));
    while (performance.now() - start < 2000) {
      const image = document.querySelector('.sheet[data-page="0"] img.pdf-raster');
      if (image?.naturalWidth === width && image.naturalHeight === height) {
        await image.decode();
        await new Promise(requestAnimationFrame);
        return performance.now() - start;
      }
      await new Promise(requestAnimationFrame);
    }
    throw Error('Missing full-resolution image on tab resume');
  });
  console.log(`Tab resume: ${Math.round(resumed)} ms.`);
  assert(resumed < 100, 'Tab resume exceeded 100 ms');
  // Reopen without a backup to exercise thumbnail fallback on both kinds of canvas loss.
  await p.goto("about:blank");
  await openReader(p, server.origin);
  await p.evaluate(async () => {
    const { PdfBackgrounds } = await import('./pdf-background.js');
    PdfBackgrounds.prototype.backUpPage = () => {};
  });
  await p.setInputFiles('#file', file);
  await p.waitForSelector('.sheet .pdf-raster');
  await p.locator('#pagesToggle').evaluate(button => {
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
  });
  for (const [i, number] of pages.entries()) {
    await p.evaluate(number => {
      const input = document.getElementById('pageNumber');
      input.value = String(number);
      input.dispatchEvent(new Event('change'));
    }, number);
    const sheet = `.sheet[data-page="${number - 1}"]`;
    const thumb = `#pageList [data-page-index="${number - 1}"] .page-thumb img`;
    await p.waitForSelector(`${sheet} canvas.pdf-raster`);
    await p.waitForFunction(selector => document.querySelector(selector)?.naturalWidth > 0, thumb);
    const selector = `${sheet} .pdf-raster`;
    const elapsed = await p.evaluate(async ({ sheet, selector, thumb, i }) => {
      const { PdfBackgrounds } = await import('./pdf-background.js');
      const rasterize = PdfBackgrounds.prototype.raster;
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      const before = document.querySelector(selector);
      const start = performance.now();
      PdfBackgrounds.prototype.raster = async function (...args) {
        await gate;
        return rasterize.apply(this, args);
      };
      let thumbnail;
      try {
        if (i % 2 === 0) before.width = 0;
        else before.dispatchEvent(new Event('contextlost'));
        while (performance.now() - start < 2000) {
          await new Promise(requestAnimationFrame);
          const preview = document.querySelector(`${sheet} .pdf-thumbnail-preview`);
          if (preview?.naturalWidth > 0 && preview.src === document.querySelector(thumb)?.src) {
            thumbnail = performance.now() - start;
            break;
          }
        }
      } finally {
        PdfBackgrounds.prototype.raster = rasterize;
        release();
      }
      while (performance.now() - start < 6000) {
        await new Promise(requestAnimationFrame);
        const raster = document.querySelector(selector);
        if (raster?.localName !== 'img' || raster.naturalWidth <= 1) continue;
        const sample = document.createElement('canvas');
        sample.width = sample.height = 64;
        const ctx = sample.getContext('2d');
        ctx.drawImage(raster, 0, 0, 64, 64);
        const pixels = ctx.getImageData(0, 0, 64, 64).data;
        if (!document.querySelector(`${sheet} .pdf-thumbnail-preview`)
          && pixels.some((v, j) => j % 4 === 0 && v < 220 && pixels[j + 3] > 0)) {
          return { thumbnail, full: performance.now() - start };
        }
      }
      return null;
    }, { sheet, selector, thumb, i });
    assert(elapsed?.full, `Page ${number} failed to recover visible PDF pixels`);
    assert(Number.isFinite(elapsed.thumbnail), `Page ${number} did not show its sidebar thumbnail during recovery`);
    console.log(`Page ${number}: sidebar preview at ${Math.round(elapsed.thumbnail)} ms, full PDF at ${Math.round(elapsed.full)} ms.`);
  }
} finally {
  await browser?.close();
  await server.stop();
}
