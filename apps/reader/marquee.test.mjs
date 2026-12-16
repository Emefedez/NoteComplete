import test from 'node:test';
import assert from 'node:assert/strict';
import { clippedFileTitle, slideDistance, slideSeconds } from './marquee.js';

test('only an overflowing name slides, at a steady speed', () => {
  assert.equal(slideDistance(100, 120), 0);
  assert.equal(slideDistance(300.4, 120), 181);
  assert.equal(slideSeconds(10), 0.6);
  assert.equal(slideSeconds(140), 2);
});

test('file titles detect both two-line card clipping and single-line list overflow', () => {
  const title = { clientWidth: 140, scrollWidth: 140, clientHeight: 36, scrollHeight: 36 };
  assert.equal(clippedFileTitle(title), false);
  assert.equal(clippedFileTitle({ ...title, scrollHeight: 54 }), true);
  assert.equal(clippedFileTitle({ ...title, scrollWidth: 275 }), true);
});
