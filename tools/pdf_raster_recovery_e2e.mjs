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
  for (const [i, number] of pages.entries()) {
    await p.evaluate(number => {
      const input = document.getElementById('pageNumber');
      input.value = String(number);
      input.dispatchEvent(new Event('change'));
    }, number);
    const sheet = `.sheet[data-page="${number - 1}"]`;
    await p.waitForSelector(`${sheet} canvas.pdf-raster`);
    const selector = `${sheet} .pdf-raster`;
    const elapsed = await p.evaluate(async ({ selector, i }) => {
      const before = document.querySelector(selector);
      const start = performance.now();
      if (i % 2 === 0) before.width = 0;
      else before.dispatchEvent(new Event('contextlost'));
      while (performance.now() - start < 6000) {
        await new Promise(requestAnimationFrame);
        const raster = document.querySelector(selector);
        if (raster?.localName !== 'img' || raster.naturalWidth <= 1) continue;
        const sample = document.createElement('canvas');
        sample.width = sample.height = 64;
        const ctx = sample.getContext('2d');
        ctx.drawImage(raster, 0, 0, 64, 64);
        const pixels = ctx.getImageData(0, 0, 64, 64).data;
        if (pixels.some((v, j) => j % 4 === 0 && v < 220 && pixels[j + 3] > 0)) return performance.now() - start;
      }
      return null;
    }, { selector, i });
    assert(elapsed !== null, `Page ${number} failed to recover visible PDF pixels`);
    console.log(`Page ${number} recovered in ${Math.round(elapsed)} ms after ${i % 2 === 0 ? 'canvas size loss' : 'context loss'}.`);
  }
} finally {
  await browser?.close();
  await server.stop();
}
