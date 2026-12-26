import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  hanAt,
  snapshotSize,
  MIN_CONFIDENCE,
  ocrLanguagesFor,
  extractOcrLines,
  openOcrWorker,
  recognizeRegion,
} from './zh-picture.js';

const sym = (text, x0, confidence = 90) => ({ text, confidence, bbox: { x0, y0: 10, x1: x0 + 30, y1: 40 } });
const data = (symbols) => ({ blocks: [{ paragraphs: [{ lines: [{ words: symbols.map((s) => ({ symbols: [s] })) }] }] }] });
const LINE = data([sym('你', 0), sym('好', 32), sym('，', 64), sym('世', 96), sym('界', 128)]);

test('the character under the pointer, in its line of Chinese', () => {
  assert.deepEqual(hanAt(LINE, [40, 20]), { text: '你好世界', index: 1 });
  assert.deepEqual(hanAt(LINE, [130, 25]), { text: '你好世界', index: 3 });
});
test('near a character (within half its height) still counts; farther does not', () => {
  assert.deepEqual(hanAt(LINE, [10, 50]), { text: '你好世界', index: 0 });
  assert.equal(hanAt(LINE, [10, 80]), null);
});
test('a doubtful read is not offered, nor Latin text', () => {
  assert.equal(hanAt(data([sym('你', 0, MIN_CONFIDENCE - 1)]), [10, 20]), null);
  assert.equal(hanAt(data([sym('A', 0)]), [10, 20]), null);
  assert.equal(hanAt({}, [0, 0]), null);
});
test('the snapshot is a strip a few characters wide, sized to the page within bounds', () => {
  assert.deepEqual(snapshotSize(1000), { width: 300, height: 100 });
  assert.equal(snapshotSize(100).height, 96);
  assert.equal(snapshotSize(10000).height, 260);
});

test('ocrLanguagesFor prefers multi-script +eng with single-script fallback', () => {
  assert.deepEqual(ocrLanguagesFor('simplified'), ['chi_sim+eng', 'chi_sim']);
  assert.deepEqual(ocrLanguagesFor('traditional'), ['chi_tra+eng', 'chi_tra']);
});

test('openOcrWorker falls back to single-script when +eng fails to load', async () => {
  const tried = [];
  const fakeWorker = { params: null, async setParameters(p) { this.params = p; } };
  const opened = await openOcrWorker('simplified', async (lang) => {
    tried.push(lang);
    if (lang.includes('+eng')) throw new Error('missing eng traineddata');
    return fakeWorker;
  });
  assert.deepEqual(tried, ['chi_sim+eng', 'chi_sim']);
  assert.equal(opened.lang, 'chi_sim');
  assert.equal(opened.worker, fakeWorker);
  assert.deepEqual(fakeWorker.params, { tessedit_pageseg_mode: '6' });
});

test('extractOcrLines and recognizeRegion return structured { text, lines } with bboxes', async () => {
  const tesseractData = {
    text: 'nǐ hǎo\n你好\n',
    blocks: [{
      paragraphs: [{
        lines: [
          { text: ' nǐ hǎo ', confidence: 92, bbox: { x0: 10, y0: 5, x1: 90, y1: 25 } },
          { text: '你好', confidence: 96, bbox: { x0: 12, y0: 30, x1: 88, y1: 68 } },
        ],
      }],
    }],
  };
  assert.deepEqual(extractOcrLines(tesseractData), [
    { text: 'nǐ hǎo', confidence: 92, bbox: { x0: 10, y0: 5, x1: 90, y1: 25 } },
    { text: '你好', confidence: 96, bbox: { x0: 12, y0: 30, x1: 88, y1: 68 } },
  ]);

  const canvas = { width: 200, height: 100 };
  const fakeWorker = {
    async recognize(_c, _opts, output) {
      assert.deepEqual(output, { text: true, blocks: true });
      return { data: tesseractData };
    },
  };
  const result = await recognizeRegion(
    async () => canvas,
    'simplified',
    '6',
    () => true,
    { getWorker: async () => fakeWorker },
  );
  assert.equal(result.text, 'nǐ hǎo\n你好\n');
  assert.equal(result.lines.length, 2);
  assert.equal(result.lines[0].text, 'nǐ hǎo');
  assert.equal(canvas.width, 0);
  assert.equal(canvas.height, 0);
});
