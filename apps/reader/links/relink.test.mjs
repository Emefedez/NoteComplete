import test from 'node:test';
import assert from 'node:assert/strict';
import { rewriteLinksForRename } from './relink.js';

test('rewriteLinksForRename updates wikilinks and markdown links while preserving style, anchors, aliases, and code', () => {
  const input = [
    'See [[Old Note#Sec 1|My Alias]] and ![[Old Note.nfedit#page-2]].',
    'Markdown: [Read](Old%20Note.md#top).',
    'Inline `[[Old Note]]` stays untouched.',
    '```',
    '[[Old Note]]',
    '```',
  ].join('\n');

  const { content, count } = rewriteLinksForRename(input, 'Old Note', 'New Title');
  assert.equal(count, 3);
  assert.match(content, /\[\[New Title#Sec 1\|My Alias\]\]/);
  assert.match(content, /!\[\[New Title\.nfedit#page-2\]\]/);
  assert.match(content, /\[Read\]\(New%20Title\.md#top\)/);
  assert.match(content, /Inline `\[\[Old Note\]\]`/);
  assert.match(content, /```\n\[\[Old Note\]\]\n```/);
});
