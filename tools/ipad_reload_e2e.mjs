import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { startReader } from './e2e_common.mjs';
const { webkit, devices } = createRequire(import.meta.url)('playwright');

const server = await startReader({ port: 0 });
const browser = await webkit.launch();
try {
  const page = await browser.newPage(devices['iPad Pro 11']);
  page.on('pageerror', e => console.error(e.message.slice(0, 180)));
  await page.addInitScript(() => {
    if (window !== parent) return;
    window.notecompleteApp = { platform: 'ios', bundledReader: true };
    window.ReactNativeWebView = { postMessage(message) {
      if (JSON.parse(message).type === 'noteful-ready') window.readerReady = true;
    } };
    localStorage.setItem('notecomplete-setup', JSON.stringify({ completed: true, version: 2 }));
  });
  const ready = async () => {
    await page.waitForFunction(() => window.readerReady, undefined, { timeout: 10000 });
    assert.equal(await page.frameLocator('iframe:not([hidden])').locator('#open').isEnabled(), true);
  };
  await page.goto(server.origin + '/tabs.html');
  await ready();
  console.log('Initial load passed');
  for (const asset of ['worker.js', 'noteful_wasm_bg.wasm']) {
    await page.evaluate(() => window.notecompleteTabHost.saveForReload());
    let interrupted = false;
    await page.route(url => url.pathname.endsWith('/' + asset), route => {
      interrupted = true;
      return route.abort();
    }, { times: 1 });
    await page.reload();
    await ready();
    assert.ok(interrupted);
    console.log('Recovered from interrupted ' + asset);
  }
} finally {
  await browser.close();
  await server.stop();
}
