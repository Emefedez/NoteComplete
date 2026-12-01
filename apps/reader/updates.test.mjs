import test from 'node:test';
import assert from 'node:assert/strict';
import { updateNotice } from './updates.js';

test('downloaded updates hand off to the OS only after the user acts', async t => {
  const elements = new Map(), handoffs = [];
  function element(id) {
    if (!elements.has(id)) elements.set(id, { dataset: {}, setAttribute() {} });
    return elements.get(id);
  }
  t.mock.method(globalThis, 'setTimeout', () => {});
  t.mock.method(globalThis, 'setInterval', () => {});
  t.after(() => { delete globalThis.document; });
  globalThis.document = { getElementById: element, querySelectorAll: () => [] };
  let release = { current: '1', version: '2', install: 'downloaded' };
  const bridge = {
    settings: async () => ({ current: '1', checkOnOpen: true }),
    check: async () => release,
    reveal: async version => handoffs.push(version),
    openDownloads: async () => handoffs.push('Android Downloads'),
    openPage: async url => handoffs.push(url),
  };
  updateNotice({ bridge, status() {} });
  async function check() {
    element('updateCheck').onclick();
    await Promise.resolve();
  }
  await check();
  assert.equal(element('updateGo').textContent, 'Show installer');
  assert.deepEqual(handoffs, []);
  await element('updateGo').onclick();
  release = { ...release, install: 'apk', downloadState: 'queued' };
  await check();
  assert.match(element('updateText').textContent, /Downloading/);
  assert.equal(element('updateGo').textContent, 'Open Downloads');
  await element('updateGo').onclick();
  release.downloadState = 'ready';
  await check();
  assert.match(element('updateText').textContent, /downloaded/);
  release = { ...release, install: 'page', page: 'https://example.com/release' };
  await check();
  await element('updateGo').onclick();
  assert.deepEqual(handoffs, ['2', 'Android Downloads', release.page]);
});
