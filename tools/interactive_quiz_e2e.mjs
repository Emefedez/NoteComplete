import { chromium, openReader, startReader } from './e2e_common.mjs';
import assert from 'node:assert/strict';

const server = await startReader({ port: 0 });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const title = 'Computer architecture';
const q = {
  id: 'b'.repeat(32), title, created: Date.now(), at: 0, answers: {},
  questions: [
    { question: 'Which register holds the prescaler?', options: ['PSC', 'ARR', 'CNT', 'DIER'], answer: 0,
      source: { page: 2, quote: 'PSC divides the timer input.' }, explanation: { text: 'The divisor is PSC + 1.', withAnswer: true } },
    { question: 'Which values are powers of two?', options: ['4', '5', '8'], answer: 0, answers: [0, 2], multi: true,
      explanation: { text: 'Both can be written as 2 raised to an integer power.', withAnswer: true } },
  ],
};
const pack = { format: 'notecomplete-study', version: 1, interactive: true, title, created: q.created, quizzes: [q] };
const file = { name: 'Timers.ncstudy', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) };
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 820 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    const shot = async name => {
      if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/' + width + '-' + name + '.png'});
    };
    await openReader(page, server.origin);
    const open = async () => {
      await page.setInputFiles('#file', file);
      await page.waitForSelector('#quizPanel');
    };
    await open();
    const panel = page.locator('#quizPanel');
    assert.equal(await page.isVisible('#importTargetDialog'), false);
    assert.equal(await page.textContent('#quizTitle'), title);
    assert.doesNotMatch(await panel.textContent(), /divisor|divides/);
    const options = page.locator('#quizPanelOptions button');
    assert.equal(await options.count(), 4);
    await shot('question');
    const before = await panel.boundingBox();
    assert.ok(before.x >= 0 && before.x + before.width <= width + 1);
    await page.click('#quizHintButton');
    assert.match(await page.textContent('#quizHint'), /divides/);
    await page.keyboard.press('1');
    await page.waitForSelector('#quizFeedback');
    assert.match(await page.textContent('#quizFeedback'), /1 point.*divisor/);
    await shot('correct');
    await page.click('#quizNextButton');
    assert.doesNotMatch(await panel.textContent(), /integer power/);
    await options.nth(1).click();
    assert.equal(await page.isVisible('#quizFeedback'), false);
    await page.click('.quiz-submit');
    assert.match(await page.textContent('#quizFeedback'), /Incorrect.*1, 3.*integer power/);
    await shot('wrong');
    await page.click('#quizNextButton');
    await page.waitForSelector('#quizRestart');
    assert.match(await page.textContent('#quizPanelQuestion'), /1 of 4/);
    assert.equal(await page.isVisible('#quizDispute'), false);
    assert.deepEqual(await panel.boundingBox(), before);
    await page.click('#quizPanelClose');
    await open();
    await page.waitForSelector('#quizRestart');
    await page.click('#quizPanelClose');
    await page.evaluate(() => document.getElementById('studyOpenDeck').click());
    await page.click('#masteryView');
    await page.waitForSelector('.mastery-tile');
    assert.deepEqual(await page.locator('.mastery-tile b').allTextContents(), ['25%', '25%']);
    await page.click('#resourcesView');
    await page.click('#all-quizzes .saved-open');
    await page.click('#quizRestart');
    assert.doesNotMatch(await panel.textContent(), /divisor|integer power/);
    await options.first().click();
    await page.click('#quizNextButton');
    await options.first().click();
    await options.nth(2).click();
    await page.click('.quiz-submit');
    await page.click('#quizNextButton');
    assert.match(await page.textContent('#quizPanelQuestion'), /4 of 4/);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  await server.stop();
}
