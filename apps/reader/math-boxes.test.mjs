import test from 'node:test';
import assert from 'node:assert/strict';
import { mathSegments, wrapLatexParts } from './math-boxes.js';

test('text with no $ is one display formula', () => {
  assert.deepEqual(mathSegments('\\frac{a}{b} = c'), [{ tex: '\\frac{a}{b} = c', display: true }]);
  assert.deepEqual(mathSegments('   '), []);
});

test('$…$ inline and $$…$$ display parts among words', () => {
  assert.deepEqual(mathSegments('Area: $\\pi r^2$ and $$E = mc^2$$ done'), [
    { text: 'Area: ' }, { tex: '\\pi r^2', display: false }, { text: ' and ' }, { tex: 'E = mc^2', display: true }, { text: ' done' },
  ]);
});

test('an escaped dollar is a dollar sign, not math', () => {
  assert.deepEqual(mathSegments('Costs \\$5, and $x$'), [{ text: 'Costs $5, and ' }, { tex: 'x', display: false }]);
});

test('\\(…\\) and \\[…\\] delimiters are parsed cleanly', () => {
  assert.deepEqual(mathSegments('Sea \\(x^2 + 1\\) y \\[\\int_0^1 x\\,dx\\]'), [
    { text: 'Sea ' }, { tex: 'x^2 + 1', display: false }, { text: ' y ' }, { tex: '\\int_0^1 x\\,dx', display: true },
  ]);
});

test('wrapLatexParts wraps only LaTeX formulas and preserves surrounding prose', () => {
  assert.equal(
    wrapLatexParts('Sea f(x) = \\frac{x^2 + 1}{2} para x \\ge 0'),
    'Sea $f(x) = \\frac{x^2 + 1}{2}$ para $x \\ge 0$',
  );
  assert.equal(
    wrapLatexParts('Ya tiene $a + b$ y \\(c^2\\)'),
    'Ya tiene $a + b$ y $c^2$',
  );
  assert.equal(wrapLatexParts('Solo texto normal sin formulas'), 'Solo texto normal sin formulas');
});
