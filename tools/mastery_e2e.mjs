import assert from 'node:assert/strict';
import { chromium, startReader, openReader } from './e2e_common.mjs';

const server = await startReader({ port: 0 });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1250, height: 840 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  async function openResources() {
    await page.waitForFunction(() => typeof document.querySelector('#studyOpenDeck')?.onclick === 'function');
    await page.evaluate(() => {
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
      document.querySelector('#studyOpenDeck').click();
    });
    await page.waitForSelector('#all-quizzes li');
  }
  await openReader(page, server.origin);
  await page.evaluate(async () => {
    const store = (await import('./library.js')).idbStore();
    await store.set('settings', 'doc:abcd', { title: 'Computer architecture' });
    await store.set('settings', 'quizzes:abcd', [
      { id: 'one', title: 'Clock trees', questions: [{ answer: 0 }, { answer: 0 }, { answer: 0 }],
        answers: { 0: { choice: 0 }, 1: { choice: 0, hinted: true }, 2: { choice: 1 } } },
      { id: 'two', title: 'Interrupts', questions: [{ answer: 0 }], answers: { 0: { choice: 0 } } },
    ]);
  });
  await openResources();
  const height = () => page.locator('#allQuizzesDialog').evaluate(el => el.offsetHeight);
  const before = await height();
  await page.click('#masteryView');
  assert.equal(await height(), before);
  const marks = () => page.locator('.mastery-tile:visible b').allTextContents();
  assert.deepEqual(await marks(), ['63%', '50%', '100%']);
  const notebook = page.locator('.mastery-tile').first();
  await notebook.click();
  await page.getByLabel('Manual rating (%)').fill('80');
  await page.getByLabel('Test points earned').fill('3');
  await page.getByLabel('Test points possible').fill('4');
  async function save() {
    await page.click('.mastery-edit .primary');
    await page.waitForSelector('.mastery-edit', { state: 'detached' });
  }
  await save();
  await page.click('#resourcesView');
  await page.click('#masteryView');
  await page.fill('#allQuizzesFilter', 'clock');
  assert.deepEqual(await marks(), ['80%', '50%']);
  await page.reload();
  await openResources();
  await page.click('#masteryView');
  assert.deepEqual(await marks(), ['80%', '50%', '100%']);
  await page.setViewportSize({ width: 390, height: 800 });
  await notebook.click();
  assert.ok(await page.locator('#masteryPanel').evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.getByText('Use calculated', { exact: true }).click();
  await save();
  assert.equal((await marks())[0], '67%');
  assert.deepEqual(errors, []);
  console.log('Mastery persistence, layout and weighted scoring passed');
} finally {
  await browser.close();
  await server.stop();
}
