import test from 'node:test';
import assert from 'node:assert/strict';
import { markerLine, indentNotes } from './notes.js';

test('Follow finds the line of a page marker', () => {
  const text = '# Notas\n<!-- page 2 -->\nuno\n  <!--page 10-->  \ndos';
  assert.equal(markerLine(text, 2), 1);
  assert.equal(markerLine(text, 10), 3);
  assert.equal(markerLine(text, 3), null);
});

test('Tab indents and Shift+Tab outdents whole Markdown lines', () => {
  const text = '# One\n- two\n  - three';
  assert.deepEqual(indentNotes(text, 1, 2), { text: '# One\n  - two\n    - three', delta: 2 });
  assert.deepEqual(indentNotes(text, 1, 2, true), { text: '# One\n- two\n- three', delta: 0 });
  // The first line's caret moves with its own indent.
  assert.deepEqual(indentNotes(text, 1, 1), { text: '# One\n  - two\n  - three', delta: 2 });
  assert.deepEqual(indentNotes(text, 2, 2, true), { text: '# One\n- two\n- three', delta: -2 });
  // Lines that are already outdented are left alone.
  assert.deepEqual(indentNotes('# One', 0, 0, true), { text: '# One', delta: 0 });
});
