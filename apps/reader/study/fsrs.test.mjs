import test from 'node:test';
import assert from 'node:assert/strict';
import { createCard, scheduleCard, retrievability, Rating } from './fsrs.js';

test('FSRS-6 schedules monotonically longer intervals for Good/Easy and resets on Again', () => {
  const t0 = 1_700_000_000_000;
  const c0 = createCard(t0);

  const rGood = scheduleCard(c0, Rating.Good, { nowMs: t0 });
  const rEasy = scheduleCard(c0, Rating.Easy, { nowMs: t0 });
  const rAgain = scheduleCard(c0, Rating.Again, { nowMs: t0 });

  assert.ok(rGood.intervalDays >= 1);
  assert.ok(rEasy.intervalDays > rGood.intervalDays);
  assert.equal(rAgain.intervalDays, 0);
  assert.equal(rAgain.card.state, 'learning');

  // Second successful review increases stability & interval
  const t1 = rGood.card.due;
  const r2 = scheduleCard(rGood.card, Rating.Good, { nowMs: t1 });
  assert.ok(r2.card.stability > rGood.card.stability);
  assert.ok(r2.intervalDays > rGood.intervalDays);

  // Forgetting triggers relearning and increments lapses
  const rLapse = scheduleCard(r2.card, Rating.Again, { nowMs: r2.card.due });
  assert.equal(rLapse.card.lapses, 1);
  assert.equal(rLapse.card.state, 'relearning');
  assert.ok(rLapse.card.stability <= r2.card.stability);
});

test('retrievability decays smoothly from 1.0 at t=0 to ~0.9 at t=stability', () => {
  assert.ok(Math.abs(retrievability(0, 10) - 1) < 1e-9);
  assert.ok(Math.abs(retrievability(10, 10) - 0.9) < 1e-6);
});
