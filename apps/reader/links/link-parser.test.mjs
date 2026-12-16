import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLinksAndTags,
  findBacklinks,
  findUnlinkedMentions,
} from './link-parser.js';

test('extractLinksAndTags extracts wikilinks, embeds, relative md links, and tags while skipping code', () => {
  const md = [
    'See [[Mitosis#Anaphase|Anaphase stage]] and ![[Cell Diagram.nfedit#page-3]].',
    'Also check [Lab Notes](Lab%20Notes.md#results) and [Web](https://example.com).',
    'Tags: #biology/cells #exam-2026',
    '```js',
    'const ignored = "[[FakeLink]] #notatag";',
    '```',
    'Inline `[[AlsoIgnored]] #nope` here.',
  ].join('\n');

  const { links, tags } = extractLinksAndTags(md);
  assert.equal(links.length, 3);
  assert.equal(links[0].kind, 'wiki');
  assert.equal(links[0].targetKey, 'mitosis');
  assert.equal(links[0].anchor, 'Anaphase');
  assert.equal(links[0].alias, 'Anaphase stage');

  assert.equal(links[1].kind, 'embed');
  assert.equal(links[1].targetKey, 'cell diagram');
  assert.equal(links[1].anchor, 'page-3');

  assert.equal(links[2].kind, 'md');
  assert.equal(links[2].targetKey, 'lab notes');
  assert.equal(links[2].anchor, 'results');

  assert.deepEqual(tags.sort(), ['biology/cells', 'exam-2026']);
});

test('findBacklinks aggregates both Markdown links and .nfedit ink object links', () => {
  const notes = [
    { id: 'n1', title: 'Mitosis', links: [] },
    { id: 'n2', title: 'Lecture 1', links: extractLinksAndTags('Review [[Mitosis#Prophase]]').links },
    { id: 'n3', title: 'Lab.nfedit', links: [], inkLinks: [{ target: 'Mitosis#page-2', page: 4, itemId: 's9' }] },
  ];
  const back = findBacklinks(notes, 'n1', 'Mitosis');
  assert.equal(back.length, 2);
  assert.equal(back[0].sourceId, 'n2');
  assert.equal(back[1].sourceId, 'n3');
  assert.equal(back[1].hits[0].kind, 'ink');
  assert.equal(back[1].hits[0].page, 4);
});

test('findUnlinkedMentions finds plain mentions without duplicating already-linked text', () => {
  const notes = [
    { id: 'n1', title: 'Mitosis', body: '' },
    { id: 'n2', title: 'Summary', body: 'Already linked [[Mitosis]] here.\nPlain mitosis occurs in somatic cells.' },
  ];
  const mentions = findUnlinkedMentions(notes, 'n1', 'Mitosis');
  assert.equal(mentions.length, 1);
  assert.equal(mentions[0].mentions.length, 1);
  assert.equal(mentions[0].mentions[0].line, 2);
});
