import test from 'node:test';
import assert from 'node:assert/strict';
import { documentScope, effectiveInstructions, notebookInstructions } from './notebook-instructions.js';
import { withLocalAI, LOCAL_ID } from './local-ai.js';
import { runAI } from './small-model.js';

test('scopes distinguish copies with the same content and archive members, while stable paths survive edits', () => {
  assert.equal(documentScope(null), '');
  assert.equal(documentScope({ title: 'Untitled' }), '');
  for (const resource of [{ fingerprint: 'same' }, { entryKey: 'imported:same' }]) {
    assert.notEqual(documentScope({ ...resource, name: 'A' }), documentScope({ ...resource, name: 'B' }));
  }
  assert.notEqual(documentScope({ entryKey: 'archive:A#x' }), documentScope({ entryKey: 'archive:A#y' }));
  assert.equal(documentScope({ entryKey: 'local:/a', fingerprint: '1' }),
    documentScope({ entryKey: 'local:/a', fingerprint: '2' }));
});

test('disabled and blank preferences contribute zero bytes and duplicate text appears at most once', () => {
  assert.equal(notebookInstructions(''), '');
  assert.equal(effectiveInstructions(' ', null), '');
  assert.equal(effectiveInstructions('Hints', ' Hints ').split('Hints').length, 2);
  assert.match(effectiveInstructions('Use examples', 'Use equations'), /Use examples\nNotebook override: Use equations/);
});

test('local and external providers receive the same prompt without an extra model call', async () => {
  const prompts = [];
  const stub = { async run(request) { prompts.push(request.prompt); return { text: 'Answer' }; } };
  const ai = withLocalAI(stub, { gpu: true, runtime: stub });
  const prompt = effectiveInstructions('Guide me', 'Use SI units') + '\nStudent: explain.';
  await runAI(ai, { provider: LOCAL_ID, prompt }, null, { small: true });
  await runAI(ai, { provider: 'codex', prompt });
  assert.deepEqual(prompts, [prompt, prompt]);
});
