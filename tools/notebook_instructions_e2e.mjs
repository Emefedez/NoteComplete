import { chromium, openReader, startReader } from './e2e_common.mjs';
import assert from 'node:assert/strict';

const server = await startReader({ port: 0 });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.requests = [];
    window.notecompleteAI = {
      providers: async () => [{ id: 'claude', label: 'Claude Code', available: true }],
      models: async () => [], cancel() {},
      run: async request => { window.requests.push(request.prompt); if (window.delayReply) await new Promise(resolve => { window.releaseReply = resolve; });
        return { text: request.prompt.includes('"First"') ? 'First-only-token' : 'Ready.' }; },
    };
  });
  const doc = async name => {
    await page.setInputFiles('#file', { name: name + '.md', mimeType: 'text/plain', buffer: Buffer.from('# Mechanics') });
    await page.waitForFunction(title => document.getElementById('textTitle').textContent.startsWith(title), name);
    if (!await page.isVisible('#chatPanel')) await page.click('#chatToggle');
    await page.waitForSelector('#chatInput');
  };
  const ask = async () => {
    const n = await page.evaluate(() => window.requests.length);
    await page.fill('#chatInput', 'Explain.');
    await page.click('#chatSend');
    await page.waitForFunction(i => window.requests.length > i, n);
    return page.evaluate(() => window.requests.at(-1));
  };
  const prefs = async () => {
    await page.click('#chatInstructions');
    await page.locator('#instructionsDialog').evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
  };
  const shot = async name => {
    if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/' + name + '.png'});
  };
  await openReader(page, server.origin);
  await doc('First');
  assert.doesNotMatch(await ask(), /Ask AI preferences/);
  await prefs();
  await page.fill('#personalityText', 'Explain using analogies.');
  await page.fill('#personalityName', 'Coach');
  await page.click('#personalitySave');
  await shot('personality');
  await page.locator('#personaTab').press('ArrowRight');
  await page.fill('#notebookInstructions', 'Use SI units.');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const panel = page.locator('#instructionsDialog');
    const before = await panel.boundingBox();
    for (const id of ['personaTab', 'instructionsTab', 'previewTab']) {
      await page.click('#' + id);
      assert.deepEqual(await panel.boundingBox(), before);
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1));
      await shot(id + width);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const preview = await page.inputValue('#instructionsPreview');
  assert.match(preview, /Explain using analogies[\s\S]+Use SI units/);
  await page.click('#instructionsApply');
  assert.ok((await ask()).includes(preview));
  assert.equal((await ask()).split('Use SI units.').length, 2);
  await page.evaluate(() => { window.delayReply = true; });
  await ask();
  await doc('Second');
  await page.evaluate(() => { window.delayReply = false; window.releaseReply(); });
  assert.doesNotMatch(await ask(), /Use SI units|using analogies|First-only-token|Conversation so far/);
  await prefs();
  await page.selectOption('#personalityChoice', 'Coach');
  await page.click('#instructionsApply');
  assert.match(await ask(), /Explain using analogies/);
  await doc('First');
  assert.match(await ask(), /Use SI units/);
  await prefs();
  await page.click('#instructionsReset');
  await page.click('#instructionsCancel');
  assert.match(await ask(), /Use SI units/);
  await prefs();
  await page.click('#instructionsReset');
  await page.click('#instructionsApply');
  assert.doesNotMatch(await ask(), /Ask AI preferences/);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.stop();
}
