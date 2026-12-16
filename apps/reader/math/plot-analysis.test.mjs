import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPlotParams,
  compileParameterizedPlot,
  findPlotRoots,
  findPlotExtrema,
  findPlotIntersections,
  adaptiveSimpsonIntegral,
} from './plot-analysis.js';

test('extractPlotParams finds free slider parameters and excludes x and constants', () => {
  assert.deepEqual(extractPlotParams(['y = a*sin(b*x) + c']), ['a', 'b', 'c']);
  assert.deepEqual(extractPlotParams(['x^2 + pi', 'e^x']), []);
  assert.deepEqual(extractPlotParams(['k*x + m', 'a*x^2 + k']), ['a', 'k', 'm']);
});

test('compileParameterizedPlot evaluates dynamically with slider parameter values', () => {
  const fn = compileParameterizedPlot('y = a * x^2 + b');
  assert.equal(fn(2, { a: 3, b: 1 }), 13);
  assert.equal(fn(2, { a: -1, b: 5 }), 1);
});

test('findPlotRoots, findPlotExtrema, and findPlotIntersections locate accurate features', () => {
  const f = compileParameterizedPlot('x^2 - 4');
  const roots = findPlotRoots((x) => f(x), -5, 5);
  assert.equal(roots.length, 2);
  assert.ok(Math.abs(roots[0] + 2) < 1e-5);
  assert.ok(Math.abs(roots[1] - 2) < 1e-5);

  const extrema = findPlotExtrema((x) => f(x), -5, 5);
  assert.equal(extrema.length, 1);
  assert.equal(extrema[0].kind, 'min');
  assert.ok(Math.abs(extrema[0].x) < 1e-4);
  assert.ok(Math.abs(extrema[0].y + 4) < 1e-4);

  const g = compileParameterizedPlot('x - 2');
  const hits = findPlotIntersections((x) => f(x), (x) => g(x), -5, 5);
  assert.equal(hits.length, 2);
  assert.ok(Math.abs(hits[0].x + 1) < 1e-4);
  assert.ok(Math.abs(hits[1].x - 2) < 1e-4);
});

test('adaptiveSimpsonIntegral computes accurate definite integral and shading polygon', () => {
  const sinFn = compileParameterizedPlot('sin(x)');
  const { area, polygon } = adaptiveSimpsonIntegral((x) => sinFn(x), 0, Math.PI);
  assert.ok(Math.abs(area - 2) < 1e-6);
  assert.deepEqual(polygon[0], [0, 0]);
  assert.deepEqual(polygon[polygon.length - 1], [Math.PI, 0]);
  assert.ok(polygon.length > 20);
});
