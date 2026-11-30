import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpinner } from './parse-spinner.js';

function fakeDoc() {
  const jobArea = { children: [], append(...els) { this.children.push(...els); } };
  const doc = {
    getElementById: (id) => (id === 'jobArea' ? jobArea : null),
    body: { append() {} },
    createElement: () => ({ hidden: true, className: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, innerHTML: '' }),
  };
  return { doc, jobArea };
}

test('the spinner appears only for a parse longer than the delay, and hides when it ends', async () => {
  const { doc, jobArea } = fakeDoc();
  const spinner = parseSpinner({ doc, delay: 20 });
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  const running = spinner.whileParsing(pending);
  assert.equal(jobArea.children.length, 0);
  await new Promise((resolve) => setTimeout(resolve, 45));
  const mark = jobArea.children[0];
  assert.ok(mark, 'a slow parse adds the spinner to the command bar');
  assert.equal(mark.hidden, false);
  assert.equal(mark.className, 'parse-spinner');
  release();
  await running;
  assert.equal(mark.hidden, true);
  assert.equal(spinner.active, 0);
});

test('a quick parse never shows the spinner', async () => {
  const { doc, jobArea } = fakeDoc();
  const spinner = parseSpinner({ doc, delay: 20 });
  assert.equal(await spinner.whileParsing(Promise.resolve('done')), 'done');
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(jobArea.children.length, 0);
});

test('overlapping parses keep one spinner until the last one ends', async () => {
  const { doc, jobArea } = fakeDoc();
  const spinner = parseSpinner({ doc, delay: 15 });
  let releaseA, releaseB;
  const a = spinner.whileParsing(new Promise((r) => { releaseA = r; }));
  const b = spinner.whileParsing(new Promise((r) => { releaseB = r; }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(jobArea.children.length, 1);
  releaseA();
  await a;
  assert.equal(jobArea.children[0].hidden, false);
  releaseB();
  await b;
  assert.equal(jobArea.children[0].hidden, true);
});
