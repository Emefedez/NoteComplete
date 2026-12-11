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
