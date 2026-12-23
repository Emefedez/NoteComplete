import test from 'node:test';
import assert from 'node:assert/strict';
import { masterySummary } from './mastery.js';

const quiz = { id: 'q1', title: 'Timers', questions: [
  { answer: 0 }, { answer: 1 }, { answer: 2 }, { answer: 2, disputed: true }, { answer: 0 },
], answers: { 0: { choice: 0 }, 1: { choice: 1, hinted: true }, 2: { choice: 1 }, 3: { choice: 2 } } };

test('only answered, undisputed questions count, with half credit after hints', () => {
  const summary = masterySummary([quiz]);
  assert.equal(summary.answered, 3);
  assert.equal(summary.max, 6);
  assert.equal(summary.points, 3);
  assert.equal(summary.cells[0].calculated, 50);
  assert.equal(summary.calculated, 50);
});

test('manual ratings are independent of calculated results and zero is a rating', () => {
  const summary = masterySummary([quiz], { earned: 3, possible: 4, manual: 80, quizzes: { q1: 0 } });
  assert.equal(summary.calculated, 60);
  assert.equal(summary.manual, 80);
  assert.equal(summary.cells[0].manual, 0);
  assert.equal(summary.cells[0].calculated, 50);
  assert.equal(masterySummary([], { manual: 0 }).manual, 0);
  assert.equal(masterySummary([], { manual: 0 }).calculated, null);
});

test('malformed items and invalid paper or manual scores cannot inflate totals', () => {
  const summary = masterySummary([null, {}, { id: 'bad', questions: [null] }], { earned: 2, possible: 1, manual: -1 });
  assert.equal(summary.calculated, null);
  assert.equal(summary.manual, null);
  assert.equal(summary.cells.length, 0);
});

test('multiple quizzes use weighted points, including corrections and multi-select', () => {
  const second = { id: 'q2', questions: [{ answer: 0, correction: { answers: [1, 2] } }], answers: { 0: { choices: [2, 1] } } };
  assert.equal(masterySummary([quiz, second]).calculated, 63);
  assert.equal(masterySummary([{ ...second, answers: { 0: { choices: [1] } } }]).calculated, 0);
});
