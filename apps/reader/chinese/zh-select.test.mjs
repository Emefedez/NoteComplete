import test from 'node:test';
import assert from 'node:assert/strict';
import { passageActions } from './zh-select.js';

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
