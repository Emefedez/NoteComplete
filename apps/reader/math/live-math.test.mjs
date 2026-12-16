import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLiveLine,
  solveSingleVariable,
  evaluateLiveMathSheet,
  diffLiveMath,
} from './live-math.js';

test('parseLiveLine classifies assign, eval, assign-eval, equation, and comments', () => {
  assert.equal(parseLiveLine('S = 1600').kind, 'assign');
  assert.equal(parseLiveLine('S / t =').kind, 'eval');
  assert.deepEqual(parseLiveLine('v = S / t ='), {
    kind: 'assign-eval',
    name: 'v',
    expr: 'S / t',
    raw: 'v = S / t =',
  });
  assert.equal(parseLiveLine('x^2 - 5x + 6 = 0').kind, 'equation');
  assert.equal(parseLiveLine('# notes').kind, 'empty');
});

test('evaluateLiveMathSheet resolves out-of-order dependencies topologically', () => {
  const sheet = evaluateLiveMathSheet([
    { id: '1', text: 'v = S / t =' },
    { id: '2', text: 'S = 1600' },
    { id: '3', text: 't = 40' },
    { id: '4', text: '2 * v =' },
  ]);
  assert.equal(sheet.scope.S, 1600);
  assert.equal(sheet.scope.t, 40);
  assert.equal(sheet.scope.v, 40);
  assert.equal(sheet.results[0].display, '40');
  assert.equal(sheet.results[3].display, '80');
});

test('evaluateLiveMathSheet flags missing variables, cycles, and division by zero cleanly', () => {
  const sheet = evaluateLiveMathSheet([
    { id: 'missing', text: 'a + b =' },
    { id: 'c1', text: 'p = q + 1 =' },
    { id: 'c2', text: 'q = p + 1 =' },
    { id: 'div0', text: '1 / 0 =' },
  ]);
  assert.equal(sheet.results[0].state, 'missing');
  assert.equal(sheet.results[0].display, '?');
  assert.deepEqual(sheet.results[0].missing.sort(), ['a', 'b']);

  assert.equal(sheet.results[1].state, 'cycle');
  assert.equal(sheet.results[1].display, 'Loop');
  assert.equal(sheet.results[2].state, 'cycle');

  assert.equal(sheet.results[3].state, 'undefined');
  assert.equal(sheet.results[3].display, 'Undefined');
});

test('solveSingleVariable solves linear, quadratic (exact), and transcendental equations', () => {
  const lin = solveSingleVariable('3x - 9', '0');
  assert.equal(lin.exact, true);
  assert.deepEqual(lin.roots, [3]);

  const quad = solveSingleVariable('x^2 - 5x + 6', '0');
  assert.equal(quad.exact, true);
  assert.deepEqual(quad.roots, [2, 3]);

  const trans = solveSingleVariable('cos(x)', 'x', {}, { min: -2, max: 2 });
  assert.equal(trans.exact, false);
  assert.equal(trans.roots.length, 1);
  assert.ok(Math.abs(trans.roots[0] - 0.7390851332) < 1e-6);
});

test('diffLiveMath reports changed outputs and builds concise update toast', () => {
  const prev = evaluateLiveMathSheet([
    { id: 's', text: 'S = 1600' },
    { id: 't', text: 't = 40' },
    { id: 'v', text: 'v = S / t =' },
    { id: 'd', text: 'v * 2 =' },
  ]);
  const next = evaluateLiveMathSheet([
    { id: 's', text: 'S = 2000' },
    { id: 't', text: 't = 40' },
    { id: 'v', text: 'v = S / t =' },
    { id: 'd', text: 'v * 2 =' },
  ]);
  const diff = diffLiveMath(prev, next);
  assert.deepEqual(diff.changedVars, ['S', 'v']);
  assert.deepEqual(diff.changedIds, ['v', 'd']);
  assert.match(diff.toast, /2 answers updated/);
});
