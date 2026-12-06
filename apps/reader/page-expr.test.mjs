import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePageExpr, formatPageExpr, selectionRangeForPageExpr } from './page-expr.js';

test('parsePageExpr parses plain integers and addition/subtraction expressions', () => {
  const plain = parsePageExpr('42', 200);
  assert.equal(plain.page, 42);
  assert.equal(plain.hasOp, false);
  assert.equal(plain.offset, 0);
  assert.equal(plain.leftEnd, 2);

  const add = parsePageExpr('97+3', 200);
  assert.equal(add.page, 100);
  assert.equal(add.hasOp, true);
  assert.equal(add.offset, 3);
  assert.equal(add.leftStart, 0);
  assert.equal(add.leftEnd, 2);

  const sub = parsePageExpr('100-5', 200);
  assert.equal(sub.page, 95);
  assert.equal(sub.hasOp, true);
  assert.equal(sub.offset, -5);
  assert.equal(sub.leftStart, 0);
  assert.equal(sub.leftEnd, 3);

  const chain = parsePageExpr('12 + 4 - 2', 200);
  assert.equal(chain.page, 14);
  assert.equal(chain.hasOp, true);
  assert.equal(chain.offset, 2);
  assert.equal(chain.leftStart, 0);
  assert.equal(chain.leftEnd, 2);
});

test('parsePageExpr clamps to 1..maxPage and rejects invalid expressions', () => {
  assert.equal(parsePageExpr('97+3', 50).page, 50);
  assert.equal(parsePageExpr('5-20', 200).page, 1);
  assert.equal(parsePageExpr('0', 200).page, 1);
  assert.equal(parsePageExpr('97−3', 200).page, 94);
  assert.equal(parsePageExpr(''), null);
  assert.equal(parsePageExpr('abc'), null);
  assert.equal(parsePageExpr('97+'), null);
  assert.equal(parsePageExpr('+3'), null);
  assert.equal(parsePageExpr('10*2'), null);
});

test('formatPageExpr formats page with active offset', () => {
  assert.equal(formatPageExpr(100, 0), '100');
  assert.equal(formatPageExpr(100, 3), '97+3');
  assert.equal(formatPageExpr(123, 3), '120+3');
  assert.equal(formatPageExpr(95, -5), '100-5');
  assert.equal(formatPageExpr(2, 3), '2');
});

test('selectionRangeForPageExpr selects only the left operand when an operator is present', () => {
  assert.deepEqual(selectionRangeForPageExpr('97+3'), [0, 2]);
  assert.deepEqual(selectionRangeForPageExpr('120-5'), [0, 3]);
  assert.deepEqual(selectionRangeForPageExpr('12+4-2'), [0, 2]);
  assert.deepEqual(selectionRangeForPageExpr('42'), [0, 2]);
  assert.deepEqual(selectionRangeForPageExpr('  97 + 3'), [2, 4]);
});
