import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStandalone,
  normalizeRelayBase,
  shareMethod,
  shortcutEndpoint,
  shortcutPlist,
  SHORTCUT_ICLOUD_URL,
  WEB_APP_UNSUPPORTED_MESSAGE,
} from './pencil-shortcut.js';

test('standalone detection', () => {
  const mm = (m) => () => ({ matches: m });
  assert.equal(isStandalone({ matchMedia: mm(true), navigator: {} }), true);
  assert.equal(isStandalone({ matchMedia: mm(false), navigator: { standalone: true } }), true);
  assert.equal(isStandalone({ matchMedia: mm(false), navigator: { standalone: false } }), false);
  assert.equal(isStandalone({}), false);
  assert.equal(isStandalone({ matchMedia() { throw Error('x'); } }), false);
});

test('relay URL normalization and endpoint construction', () => {
  assert.equal(normalizeRelayBase('https://relay.example.workers.dev'), 'https://relay.example.workers.dev/');
  assert.equal(normalizeRelayBase('https://relay.example.workers.dev///'), 'https://relay.example.workers.dev/');
  assert.equal(normalizeRelayBase('javascript:alert(1)'), '');
  assert.equal(normalizeRelayBase('not a url'), '');
  assert.equal(
    shortcutEndpoint('a'.repeat(32), 'https://relay.example.workers.dev', 'https://emefedez.github.io/NoteComplete/'),
    `https://relay.example.workers.dev/pen-shortcut/${'a'.repeat(32)}`,
  );
  assert.equal(
    shortcutEndpoint('b'.repeat(32), '', 'https://emefedez.github.io/NoteComplete/'),
    `https://emefedez.github.io/NoteComplete/pen-shortcut/${'b'.repeat(32)}`,
  );
});

test('shareMethod only uses signed icloud links, never unsigned file downloads', () => {
  assert.equal(SHORTCUT_ICLOUD_URL, '');
  assert.equal(shareMethod({}), 'manual');
  assert.equal(shareMethod({ icloudUrl: 'https://www.icloud.com/shortcuts/abc' }), 'icloud');
  assert.equal(shareMethod({ icloudUrl: 'http://evil/shortcuts/abc' }), 'manual');
  assert.match(WEB_APP_UNSUPPORTED_MESSAGE, /Cloudflare Worker relay/i);
});

test('plist escapes url', () => assert.match(shortcutPlist('http://a/?x=1&y=<'), /x=1&amp;y=&lt;/));
