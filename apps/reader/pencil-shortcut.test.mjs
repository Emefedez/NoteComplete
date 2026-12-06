import test from 'node:test';
import assert from 'node:assert/strict';
import { isStandalone, shareMethod, shortcutPlist, SHORTCUT_ICLOUD_URL, WEB_APP_UNSUPPORTED_MESSAGE } from './pencil-shortcut.js';

test('standalone detection', () => {
  const mm = (m) => () => ({ matches: m });
  assert.equal(isStandalone({ matchMedia: mm(true), navigator: {} }), true);
  assert.equal(isStandalone({ matchMedia: mm(false), navigator: { standalone: true } }), true);
  assert.equal(isStandalone({ matchMedia: mm(false), navigator: { standalone: false } }), false);
  assert.equal(isStandalone({}), false);
  assert.equal(isStandalone({ matchMedia() { throw Error('x'); } }), false);
});

test('shareMethod only uses signed icloud links, never unsigned file downloads', () => {
  assert.equal(SHORTCUT_ICLOUD_URL, '');
  assert.equal(shareMethod({}), 'manual');
  assert.equal(shareMethod({ icloudUrl: 'https://www.icloud.com/shortcuts/abc' }), 'icloud');
  assert.equal(shareMethod({ icloudUrl: 'http://evil/shortcuts/abc' }), 'manual');
  assert.match(WEB_APP_UNSUPPORTED_MESSAGE, /not supported in the standalone web app/i);
});

test('plist escapes url', () => assert.match(shortcutPlist('http://a/?x=1&y=<'), /x=1&amp;y=&lt;/));
