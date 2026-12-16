import test from 'node:test';
import assert from 'node:assert/strict';
import { snapMagneticHighlight } from './magnetic-highlight.js';

const twoColumnWords = [
  // Left column (x: 40..190)
  { x: 40, y: 100, w: 40, h: 12 },
  { x: 85, y: 100, w: 50, h: 12 },
  { x: 140, y: 100, w: 45, h: 12 },
  // Right column (x: 260..390) — gutter = 75px (> 2.4 * 12)
  { x: 260, y: 100, w: 55, h: 12 },
  { x: 320, y: 100, w: 60, h: 12 },
];

test('snapMagneticHighlight snaps cleanly to left column without crossing column gutter', () => {
  const stroke = [{ x: 45, y: 106 }, { x: 175, y: 107 }, { x: 270, y: 107 }];
  const strips = snapMagneticHighlight(stroke, twoColumnWords);
  assert.equal(strips?.length, 1);
  assert.equal(strips[0].x, 40);
  assert.equal(strips[0].w, 145); // 185 - 40, stops before gutter
  assert.equal(strips[0].strokeWidth, 12);
});

test('snapMagneticHighlight returns null for vertical strokes so freehand works normally', () => {
  const vertical = [{ x: 60, y: 80 }, { x: 62, y: 150 }];
  assert.equal(snapMagneticHighlight(vertical, twoColumnWords), null);
});
