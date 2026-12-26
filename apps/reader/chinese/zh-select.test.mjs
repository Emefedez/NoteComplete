import test from 'node:test';
import assert from 'node:assert/strict';
import { passageActions, copySelectionText, shouldKeepBarOnPointerDown } from './zh-select.js';

test('document selection actions only draft the chosen request and preserve the passage', async () => {
  for (const selector of ['#textBody', '#notesRender', '#textEditor', '#notesEditor', '.text-layer']) {
    const drafts = [];
    const near = { closest: query => query.split(', ').includes(selector) };
    const actions = passageActions(near, prompt => drafts.push(prompt));
    assert.deepEqual(drafts, []);
    const passage = 'En un lugar de la Mancha…\n第二行';
    for (const action of actions) await action.run(passage);
    assert.equal(drafts.length, 3);
    assert.match(drafts[0], /Summarize/);
    assert.match(drafts[1], /flashcards/);
    assert.match(drafts[2], /Mermaid/);
    assert.ok(drafts.every(prompt => prompt.endsWith(passage)));
  }
});

test('study actions stay out of unrelated selections and require a draft handler', () => {
  assert.deepEqual(passageActions({ closest: () => false }, () => {}), []);
  assert.deepEqual(passageActions({ closest: () => true }), []);
});

test('copySelectionText writes via Clipboard API and falls back to execCommand when unavailable', async () => {
  const written = [];
  const ok1 = await copySelectionText('Hello PDF', {
    clipboard: { async writeText(v) { written.push(v); } },
  });
  assert.equal(ok1, true);
  assert.deepEqual(written, ['Hello PDF']);

  // Empty text returns false
  assert.equal(await copySelectionText('', { clipboard: { async writeText() {} } }), false);

  // Fallback when clipboard rejects
  let removed = false;
  let execCalled = false;
  const fakeDoc = {
    body: { append() {} },
    createElement() {
      return {
        value: '',
        style: {},
        setAttribute() {},
        focus() {},
        select() {},
        setSelectionRange() {},
        remove() { removed = true; },
      };
    },
    execCommand(cmd) { execCalled = cmd === 'copy'; return true; },
  };
  const ok2 = await copySelectionText('Fallback text', {
    clipboard: { async writeText() { throw new Error('denied'); } },
    doc: fakeDoc,
  });
  assert.equal(ok2, true);
  assert.equal(execCalled, true);
  assert.equal(removed, true);
});

test('shouldKeepBarOnPointerDown preserves toolbar when interacting with bar or touch selection handles', () => {
  const withClosest = (matches) => ({
    closest: (sel) => sel.split(',').some((s) => matches.includes(s.trim())) ? {} : null,
  });
  assert.equal(shouldKeepBarOnPointerDown(withClosest(['.zh-select-bar'])), true);
  assert.equal(shouldKeepBarOnPointerDown(withClosest(['.pdf-touch-sel-handle'])), true);
  assert.equal(shouldKeepBarOnPointerDown(withClosest(['.sheet'])), false);
  assert.equal(shouldKeepBarOnPointerDown(null), false);
});
