import assert from 'node:assert/strict';
import { chromium, startReader, openReader, samplePath } from './e2e_common.mjs';

const server = await startReader({ port: 0 });
const browser = await chromium.launch();
try {
  for (const mode of ['modern', 'missing', 'forced']) {
    const page = await browser.newPage();
    const urls = [];
    page.on('request', req => {
      if (/vendor\/pdfjs\/.*pdf(\.worker)?\.mjs/.test(req.url())) urls.push(req.url());
    });
    if (mode === 'missing') {
      await page.addInitScript(() => { delete globalThis.Iterator; });
      await page.route('**/pdf.worker.mjs', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: 'delete globalThis.Iterator;\n' + await response.text() });
      });
    }
    await openReader(page, server.origin);
    if (mode === 'forced') {
      await page.setViewportSize({ width: 390, height: 740 });
      await page.evaluate(() => document.querySelector('#setupWizardOpen').click());
      await page.locator('.wizard-step').filter({ hasText: 'PDFs' }).click();
      const step = page.locator('.setup-wizard.is-pdf-step');
      await step.waitFor();
      const bounds = await step.boundingBox();
      assert.ok(bounds.width <= 390 && bounds.height < 700, JSON.stringify(bounds));
      await step.locator('.wizard-body input').check();
      await step.locator('.wizard-foot .primary').click();
      await page.locator('.setup-wizard .wizard-close').click();
      await page.reload();
      await page.waitForFunction(() => !document.getElementById('open').disabled);
      await page.evaluate(() => document.querySelector('#qualityOpen').click());
      assert.ok(await page.isChecked('[name=pdfCompatibility]'));
      await page.uncheck('[name=pdfCompatibility]');
      await page.check('[name=pdfCompatibility]');
      await page.evaluate(() => document.querySelector('#qualityDialog form').requestSubmit());
    }
    await page.setInputFiles('#file', samplePath('Examen wuolah.pdf'));
    await page.waitForSelector('.sheet .pdf-raster, .sheet [data-background] > image');
    assert.ok(urls.some(url => url.endsWith('/pdf.mjs')), mode);
    assert.ok(urls.some(url => url.endsWith('/pdf.worker.mjs')), mode);
    assert.ok(urls.every(url => url.includes('/legacy/') === (mode !== 'modern')), urls.join(', '));
    await page.close();
    console.log(mode, 'passed');
  }
} finally {
  await browser.close();
  await server.stop();
}
