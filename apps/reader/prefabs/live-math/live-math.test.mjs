import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, render } from './render.js';

test('live-math prefab normalizes specs and renders reactive SVG output', () => {
  const spec = normalize({ title: 'Physics', lines: ['S = 1600', 't = 40', 'v = S / t ='] });
  assert.equal(spec.type, 'live-math');
  assert.equal(spec.lines.length, 3);

  const out = render(spec);
  assert.ok(out.width >= 220);
  assert.ok(out.height > 80);
  assert.match(out.svg, /Physics/);
  assert.match(out.svg, />40<\/text>/);
});
