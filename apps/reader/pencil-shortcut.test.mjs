import test from 'node:test';
import assert from 'node:assert/strict';
import { isStandalone, shareMethod, shortcutPlist, SHORTCUT_ICLOUD_URL } from './pencil-shortcut.js';

test('standalone detection', () => {
  const mm = (m) => () => ({ matches: m });
  assert.equal(isStandalone({ matchMedia: mm(true), navigator: {} }), true);
  assert.equal(isStandalone({ matchMedia: mm(false), navigator: { standalone: true } }), true);
  assert.equal(isStandalone({ matchMedia: mm(false), navigator: { standalone: false } }), false);
  assert.equal(isStandalone({}), false);
  assert.equal(isStandalone({ matchMedia() { throw Error('x'); } }), false);
});

test('share vs download decision', () => {
  const file = {};
  const nav = { share() {}, canShare: () => true };
  assert.equal(SHORTCUT_ICLOUD_URL, '');
  assert.equal(shareMethod({ nav, file }), 'share');
  assert.equal(shareMethod({ nav: { share() {}, canShare: () => false }, file }), 'download');
  assert.equal(shareMethod({ nav: { canShare: () => true }, file }), 'download');
  assert.equal(shareMethod({ nav: {}, file }), 'download');
  assert.equal(shareMethod({ nav, file, icloudUrl: 'https://www.icloud.com/shortcuts/abc' }), 'icloud');
  assert.equal(shareMethod({ nav, file, icloudUrl: 'http://evil/shortcuts/abc' }), 'share');
});

test('plist escapes url', () => assert.match(shortcutPlist('http://a/?x=1&y=<'), /x=1&amp;y=&lt;/));
