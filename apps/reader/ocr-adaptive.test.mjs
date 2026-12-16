import test from 'node:test';
import assert from 'node:assert/strict';
import { wordTilt, retryWords, ocrPasses, readPagePasses } from './ocr.js';
import { reviewedWords } from './find.js';

test('deskew detects small positive and negative baselines and leaves flat words alone', () => {
  for (const degree of [-6, 0, 4]) {
    const gray = new Uint8ClampedArray(220 * 60).fill(255);
    for (let x = 0; x < 220; x++) {
      const row = 28 + Math.round(x * Math.tan(degree * Math.PI / 180));
      for (let dy = 0; dy < 4; dy++) gray[(row + dy) * 220 + x] = 0;
    }
    assert.equal(wordTilt(gray, 220, 60), degree * Math.PI / 180);
  }
  assert.equal(wordTilt(new Uint8ClampedArray(200), 20, 10), 0);
});

test('retry budget, confidence gain and cancellation protect good words and original boxes', async () => {
  const words = Array.from({length: 12}, (_, i) => ({ box: [i, 1, 5, 6], text: 'old', confidence: 40 + i }));
  words[0].confidence = 90;
  const seen = [];
  await retryWords(words, async ([x]) => {
    seen.push(x);
    return { text: x === 1 ? 'split words' : 'new', confidence: x === 2 ? 68 : 90 };
  });
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(words.slice(0, 4).map(w => w.text), ['old', 'old', 'old', 'new']);
  assert.deepEqual(words[3].box, [3, 1, 5, 6]);
  await retryWords(words, () => assert.fail('cancelled'), () => false);
});

test('only high OCR retries, once per whole and ink pass family including progressive mode', async () => {
  for (const [quality, extra, count] of [['normal', false, 0], ['high', false, 2], ['high', true, 2]]) {
    let calls = 0;
    await readPagePasses(0, ocrPasses(quality, { extra }), {
      pageCanvas: () => ({ canvas: {}, scale: 1 }),
      read: (canvas, scale, { adaptive }) => { if (adaptive) calls++; return []; },
    });
    assert.equal(calls, count);
  }
});

test('review corrections remove stale alternatives and retain page geometry without modifying input', () => {
  const original = ['red', 'b1ue', 'noise'].map((text, i) => ({ text, confidence: 42, alts: ['a'], box: [i, 1, 5, 6] }));
  const words = reviewedWords(original, ['red', ' blue ', '']);
  assert.deepEqual(words, [original[0], { text: 'blue', box: [1, 1, 5, 6], confidence: 100 }]);
  assert.equal(original[1].text, 'b1ue');
});
