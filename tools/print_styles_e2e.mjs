import assert from 'node:assert/strict';
import { chromium, openReader, startReader } from './e2e_common.mjs';

const server = await startReader({ port: 0 });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openReader(page, server.origin);
  const asset = 'nc-' + 'a'.repeat(64);
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const text = '# Clock tree\n\nSignal path.\n\n![clock][' + asset + ']\n\n```c\nint main(void) { return 0; }\n```\n\n# Timer\n\nPrescaler.\n\nCounter.\n\n[' + asset + ']: ' + image;
  await page.setInputFiles('#file', { name: 'Timer.md', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await page.waitForSelector('#textBody pre');
  const preview = page.frameLocator('#printFrame');
  const mask = () => preview.locator('#nc-print-style').getAttribute('data-mask');
  const rect = () => page.locator('#printDialog').boundingBox();
  const open = async () => {
    await page.evaluate(() => document.getElementById('printDoc').click());
    await preview.locator('.md-doc pre').waitFor();
    await page.locator("#printDialog").evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
  };
  await open();
  assert.equal(await mask(), '0');
  assert.equal(await preview.locator('img[alt=clock]').getAttribute('src'), image);
  const initial = await rect();
  const content = await preview.locator('.exam-flow').textContent();
  await page.locator('#printSectionsTab').press('ArrowRight');
  await page.selectOption('#printStylePreset', 'sheet');
  assert.equal(await mask(), '15');
  assert.deepEqual(await rect(), initial);
  assert.equal(await preview.locator('.exam-flow').textContent(), content);
  const columns = () => preview.locator('.md-doc').first().evaluate(el => getComputedStyle(el).columnCount);
  assert.equal(await columns(), '2');
  await page.click('#printStyleUndo');
  assert.equal(await mask(), '0');
  await page.getByLabel('Spacing', { exact: true }).check();
  await page.getByLabel('Two columns', { exact: true }).check();
  assert.equal(await mask(), '10');
  await page.fill('#printStyleName', 'Revision');
  await page.click('#printStyleSave');
  assert.equal(await page.locator('#printStylePreset option:checked').innerText(), 'Revision');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const panel = page.locator('#printStyles');
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1));
    const box = await rect();
    const frameBox = await page.locator('#printFrame').boundingBox();
    await page.click('#printSectionsTab');
    assert.deepEqual(await rect(), box);
    assert.deepEqual(await page.locator('#printFrame').boundingBox(), frameBox);
    await page.click('#printStylesTab');
    if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/styles-' + width + '.png'});
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.click('#printSectionsTab');
  await page.locator('#printSectionList input').last().uncheck();
  await page.click('#printStylesTab');
  await page.click('#printInkToggle');
  await page.waitForFunction(() => {
    const doc = document.getElementById('printFrame').contentDocument;
    return doc?.querySelector('#nc-print-style[data-mask="10"]') && doc.querySelector('[data-excluded="true"]');
  });
  await page.evaluate(() => { window.notecompleteFiles = { printHtml: html => { window.printed = html; } }; });
  await page.click('#printDialogGo');
  await page.waitForFunction(() => window.printed);
  const html = await page.evaluate(() => window.printed);
  assert.ok(html.includes(image));
  assert.match(html, /data-mask="10"/);
  assert.doesNotMatch(html, /Prescaler|nc-preview-only/);
  await page.evaluate(() => {
    const select = document.getElementById('pdfStylePreset');
    window.printed = '';
    select.value = '10';
    document.getElementById('printMarkdown').click();
  });
  await page.waitForFunction(() => window.printed);
  assert.ok(await page.evaluate(image => window.printed.includes(image), image));
  assert.match(await page.evaluate(() => window.printed), /data-mask="10"/);
  await open();
  await page.click('#printStylesTab');
  assert.equal(await page.locator('#printStylePreset option:checked').innerText(), 'Revision');
  await page.selectOption('#printStylePreset', 'sheet');
  await page.click('#printStyleUndo');
  assert.equal(await page.locator('#printStylePreset option:checked').innerText(), 'Revision');
  await page.click('#printStyleRemove');
  assert.equal(await page.locator('#pdfStylePreset').inputValue(), '0');
  await page.selectOption('#printStylePreset', 'default');
  assert.equal(await mask(), '0');
  await page.selectOption('#printStylePreset', 'sheet');
  await page.evaluate(() => {
    window.notecompleteFiles.renderHtmlPdf = html => {
      window.savedHtml = html;
      return { pdf: new Uint8Array([37, 80, 68, 70]) };
    };
  });
  await page.click('#printDialogPdf');
  await page.waitForFunction(() => window.savedHtml);
  const saved = await page.evaluate(() => window.savedHtml);
  assert.match(saved, /data-mask="15"/);
  assert.match(saved, /column-count: 2/);
  assert.ok(saved.includes(image));
  assert.doesNotMatch(saved, /nc-preview-only|Prescaler/);
  await page.evaluate(() => {
    window.savedHtml = '';
    document.getElementById('pdfStylePreset').value = '15';
    document.getElementById('exportMarkdownPdf').click();
  });
  await page.waitForFunction(() => window.savedHtml);
  assert.ok(await page.evaluate(image => window.savedHtml.includes(image), image));
  assert.match(await page.evaluate(() => window.savedHtml), /data-mask="15"/);
  // Inspect the web fallback just before it hands the raster pages to the PDF writer.
  const raster = await page.evaluate(async () => {
    const { renderMarkdownPdf } = await import('./markdown-pdf.js');
    let layout;
    await renderMarkdownPdf(window.savedHtml, 'Timer', {
      keepSource: false, bridge: null, call: (method, opts) => {
        if (method !== 'jpegPagesPdf') throw Error(method);
        const first = JSON.parse(opts.layout)[0];
        const page = document.querySelector('.exam-page .md-doc');
        layout = { columns: getComputedStyle(page).columnCount, bytes: first.length,
          width: first.widthPx, marker: Array.from(opts.data.subarray(0, 2)) };
        return new Uint8Array();
      },
    });
    return layout;
  });
  assert.equal(raster.columns, '2');
  assert.equal(raster.width, 1488);
  assert.deepEqual(raster.marker, [255, 216]);
  assert.ok(raster.bytes > 1024);
  await page.setInputFiles('#file', { name: 'Another.md', mimeType: 'text/plain', buffer: Buffer.from('# Test') });
  await page.waitForFunction(() => document.getElementById('textTitle').textContent.startsWith('Another'));
  assert.equal(await page.locator('#pdfStylePreset').inputValue(), '0');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.stop();
}
