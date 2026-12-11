import assert from 'node:assert/strict';
import { chromium, samplePath, startReader } from './e2e_common.mjs';

const server = await startReader({ port: 0 });
let browser;
try {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const p = await browser.newPage({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  const tokens = ['a'.repeat(32), 'b'.repeat(32), 'c'.repeat(32)];
  for (const [i, file] of ['nota_1linea.noteful', 'nota_2lineas.noteful', 'nota_1linea.noteful'].entries()) {
    await p.route(`**/incoming/${tokens[i]}`, route => route.fulfill({ path: samplePath(file), contentType: 'application/octet-stream' }));
  }
  await p.addInitScript((tokens) => {
    if (window !== window.top) return;
    window.notecompleteApp = { platform: 'android', bundledReader: true };
    const deliver = id => document.dispatchEvent(new MessageEvent('message', {
      data: JSON.stringify({ type: 'noteful-import', id, name: `notebook-${id}.noteful`, url: `/incoming/${tokens[id - 1]}` }),
    }));
    window.nativeImports = { messages: [], deliver };
    window.ReactNativeWebView = {
      postMessage(json) {
        const message = JSON.parse(json);
        window.nativeImports.messages.push(message);
        if (message.type === 'noteful-ready') deliver(1);
        else if (message.type === 'notecomplete-pick-file') deliver(2);
      },
    };
  }, tokens);
  await p.goto(`${server.origin}/tabs.html`);
  async function check(id, strokes) {
    await p.waitForFunction(({ id, strokes }) => {
      const current = document.querySelector('#tabs iframe:not([hidden])')?.contentDocument;
      const result = window.nativeImports.messages.find(message => message.type === 'noteful-import-result' && message.id === id);
      return result && !result.error && current?.querySelectorAll('.sheet[data-page="0"] .render [data-item^="stroke:"]').length === strokes;
    }, { id, strokes });
  }
  await check(1, 1);
  console.log('Cold Android Open with reaches the reader and renders the real notebook.');
  await p.frameLocator('#tabs iframe:not([hidden])').locator('#open').evaluate(button => button.click());
  await check(2, 2);
  console.log('The Android in-app Open action uses the native picker and renders its result.');
  await p.evaluate(() => {
    window.notecompleteTabHost.open({ title: 'Imported tab', fresh: true });
    window.nativeImports.deliver(3);
  });
  await check(3, 1);
  console.log('An Open with delivered to a new tab waits for that tab to be ready.');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.stop();
}
