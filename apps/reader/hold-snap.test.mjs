import test from 'node:test';
import assert from 'node:assert/strict';
import {
  recognizeHoldShape,
  adjustSnappedShape,
  createHoldSnapController,
} from './hold-snap.js';

function makeLine(x0, y0, x1, y1, n = 20) {
  return Array.from({ length: n }, (_, i) => ({
    x: x0 + ((x1 - x0) * i) / (n - 1),
    y: y0 + ((y1 - y0) * i) / (n - 1),
  }));
}

function makeCircle(cx, cy, r, n = 48) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

function makeRect(x, y, w, h) {
  return [
    ...makeLine(x, y, x + w, y, 10),
    ...makeLine(x + w, y, x + w, y + h, 10).slice(1),
    ...makeLine(x + w, y + h, x, y + h, 10).slice(1),
    ...makeLine(x, y + h, x, y, 10).slice(1),
  ];
}

test('recognizeHoldShape recognizes lines, circles, and squat rectangles without misclassifying as triangles', () => {
  const line = recognizeHoldShape(makeLine(0, 0, 120, 40));
  assert.equal(line?.kind, 'line');

  const circle = recognizeHoldShape(makeCircle(100, 100, 45));
  assert.equal(circle?.kind, 'circle');
  assert.ok(Math.abs(circle.rx - 45) < 2);

  // Squat rectangle (wide & short) must remain rectangle, not triangle
  const rect = recognizeHoldShape(makeRect(10, 10, 160, 40));
  assert.equal(rect?.kind, 'rectangle');
  assert.equal(rect.vertices.length, 4);
});

test('createHoldSnapController triggers after 300ms dwell and supports live post-snap drag adjustment', () => {
  const ctrl = createHoldSnapController({ dwellMs: 300, slopPt: 4 });
  const raw = makeLine(0, 0, 100, 0);
  const tip = raw[raw.length - 1];

  assert.equal(ctrl.update(tip, 1000, raw).mode, 'raw');
  assert.equal(ctrl.update({ x: tip.x + 1, y: tip.y }, 1200, raw).mode, 'raw');
  const snap = ctrl.update({ x: tip.x + 1, y: tip.y }, 1320, raw);
  assert.equal(snap.mode, 'snapped');
  assert.equal(snap.shape.kind, 'line');

  // Post-snap drag adjusts endpoint with optional 15-degree angle snap
  const adj = ctrl.update({ x: 100, y: 102 }, 1400, raw, { snapAngle: true });
  assert.equal(adj.mode, 'adjust');
  assert.ok(Math.abs(adj.shape.end.x - adj.shape.end.y) < 1e-6); // snapped to 45 deg
});

test('adjustSnappedShape scales closed shapes cleanly around center', () => {
  const circle = recognizeHoldShape(makeCircle(50, 50, 40));
  const bigger = adjustSnappedShape(circle, { x: 90, y: 50 }, { x: 130, y: 50 });
  assert.ok(Math.abs(bigger.rx - 80) < 1e-4);
});
