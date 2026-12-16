import test from 'node:test';
import assert from 'node:assert/strict';
import { graphSpec, graphItems } from './graph.js';

test('graphSpec auto-populates slider params and graphItems plots parameterized curves with shaded integral', () => {
  const spec = graphSpec({
    functions: ['y = a * sin(b * x)'],
    params: { a: 2, b: 1 },
    x: [0, Math.PI],
    integral: { fn: 0, a: 0, b: Math.PI },
    showRoots: true,
    showExtrema: true,
  });
  assert.deepEqual(spec.params, { a: 2, b: 1 });
  const out = graphItems([0, 0, 300, 200], spec);
  assert.ok(out.lines.length > 5);
  assert.ok(Math.abs(out.integralArea - 4) < 1e-4); // integral of 2*sin(x) from 0 to pi = 4
});
