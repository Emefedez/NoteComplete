// Build the reader and cargo build -p noteful-cli first.
// NOTEFUL_BIN and CHROMIUM can override the local CLI and Playwright browser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, openReader, startReader } from './e2e_common.mjs';

const cli = process.env.NOTEFUL_BIN || fileURLToPath(new URL('../target/debug/noteful', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'nc-asset-test-'));
const config = join(root, 'staging');
const scope = 'timers';
function invoke(name, args, expectError = false) {
  // A new server process per request also checks persistence across sessions.
  const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n';
  const reply = JSON.parse(execFileSync(cli, ['mcp'], {
    env: { ...process.env, NOTECOMPLETE_CONFIG: config, NOTECOMPLETE_LIBRARY: root }, input, encoding: 'utf8',
  }));
  assert.ok(reply.result, JSON.stringify(reply.error));
  const text = reply.result.content[0].text;
  assert.equal(!!reply.result.isError, expectError, text);
  if (!expectError) return JSON.parse(text);
}

let browser, server;
try {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', event => { if (/Content Security Policy/i.test(event.text())) errors.push(event.text()); });
  const urls = await page.evaluate(() => ['image/png', 'image/jpeg'].map((type, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = 40 + i * 10;
    canvas.height = 24;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = i ? 'red' : 'blue';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(type);
  }));
  const files = urls.map(url => ({ data: url.split(',')[1] }));
  invoke('import_assets', { scope, files: [files[0], { data: Buffer.from('not an image').toString('base64') }] }, true);
  assert.deepEqual(invoke('list_assets', { scope }).assets, [], 'invalid batch must not publish partial results');
  const { assets, newBlobs } = invoke('import_assets', { scope, files });
  assert.equal(newBlobs, 2);
  assert.equal(invoke('import_assets', { scope, files }).newBlobs, 0);
  assert.equal(invoke('list_assets', { scope }).assets.length, 2);
  const refs = { clock: assets[0].id, diagram: assets[1].id };
  const out = join(root, 'Timers.md');
  const args = { title: 'Timers', out, assets: { scope, refs } };
  const conflict = `[NC-${refs.clock}]: relative-link.png\n\n{{asset:clock}}`;
  for (const markdown of ['{{asset:unknown}}', '{{asset:clock}', '{{asset:../clock}}', conflict]) {
    invoke('create_markdown', { ...args, markdown }, true);
    assert.ok(!existsSync(out), 'invalid references must not publish files');
  }
  const markdown = '# Registers\n\n{{asset:clock}}\n\n# Diagram\n\n{{asset:diagram}}\n\n# Counters\n\n{{asset:clock}}';
  const result = invoke('create_markdown', { ...args, markdown });
  assert.equal(result.assets_embedded, 2);
  const text = readFileSync(out, 'utf8');
  for (const url of urls) assert.equal(text.split(url).length, 2, 'one definition per unique image');
  assert.ok(!text.includes(root) && !text.includes('{{asset:'));
  rmSync(config, { recursive: true });

  server = await startReader({ port: 0 });
  await openReader(page, server.origin);
  await page.setInputFiles('#file', out);
  const expected = [[urls[0], 40, 24], [urls[1], 50, 24], [urls[0], 40, 24]];
  async function check(container) {
    await container.locator('img').first().waitFor();
    assert.deepEqual(await container.evaluate(async el => {
      const images = [...el.querySelectorAll('img')];
      await Promise.all(images.map(img => img.decode()));
      return images.map(img => [img.src, img.naturalWidth, img.naturalHeight]);
    }), expected);
    assert.equal(await container.locator('.md-image-missing').count(), 0);
    assert.doesNotMatch(await container.innerText(), /\[nc-[a-f0-9]{64}\]/);
  }
  await check(page.locator('#textBody'));
  await page.evaluate(() => {
    window.notecompleteFiles = { printHtml: html => { window.printed = html; } };
    document.getElementById('printDoc').click();
  });
  const preview = page.frameLocator('#printFrame').locator('.exam-flow');
  await check(preview);
  await page.locator('#printSectionList input').last().uncheck();
  await page.click('#printDialogGo');
  await page.waitForFunction(() => window.printed);
  const printedImages = () => page.evaluate(() => {
    const doc = new DOMParser().parseFromString(window.printed, 'text/html');
    return [...doc.querySelectorAll('.md-doc img')].map(img => img.src);
  });
  assert.deepEqual(await printedImages(), urls, 'excluding the last heading retains earlier reference images');
  await page.evaluate(() => {
    window.printed = '';
    document.getElementById('printMarkdown').click();
  });
  await page.waitForFunction(() => window.printed);
  assert.deepEqual(await printedImages(), urls, 'direct print uses the same exclusions and assets');
  await page.evaluate(() => {
    window.printed = '';
    document.getElementById('printUpToLine').value = '3';
    document.getElementById('printMarkdown').click();
  });
  await page.waitForFunction(() => window.printed);
  assert.deepEqual(await printedImages(), [urls[0]], 'line limit retains the first image without its trailing definition');
  assert.deepEqual(errors, []);
  console.log('Portable MCP images survived reader import, preview, section filtering and direct print.');
} finally {
  await browser?.close();
  await server?.stop();
  rmSync(root, { force: true, recursive: true });
}
