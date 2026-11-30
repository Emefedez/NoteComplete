import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLink, linkTitle, webViewer } from './web-view.js';

test('links: web addresses only, https added when missing', () => {
  assert.equal(normalizeLink('www.notion.so/uni/Tema-1-abc'), 'https://www.notion.so/uni/Tema-1-abc');
  assert.equal(normalizeLink(' https://curso.notion.site/Temario '), 'https://curso.notion.site/Temario');
  assert.equal(normalizeLink('http://example.org'), 'http://example.org/');
  for (const bad of ['', 'javascript:alert(1)', 'file:///etc/passwd', 'notecomplete://reader/', 'not a link', 'localhost']) assert.equal(normalizeLink(bad), null, bad);
  assert.equal(linkTitle('https://www.notion.so/uni/Tema-1/'), 'notion.so/uni/Tema-1');
});

test('the browser clears only the open site and reloads', async () => {
  const previousDoc = globalThis.document, previousBridge = globalThis.notecompleteFiles;
  const cleared = [];
  let reloaded = 0;
  const session = {
    clearCache: async () => cleared.push(['cache']),
    clearStorageData: async (options) => cleared.push(['storage', options]),
  };
  const view = {
    setAttribute() {}, addEventListener() {}, setZoomFactor() {},
    canGoBack: () => false, canGoForward: () => false,
    getSession: () => session, reload: () => { reloaded++; },
  };
  globalThis.document = { createElement: () => view };
  globalThis.notecompleteFiles = {};
  const button = { hidden: false, disabled: false, onclick: null };
  const messages = [];
  try {
    const viewer = webViewer({
      root: { hidden: true }, host: { replaceChildren() {} }, title: { textContent: '' },
      address: { textContent: '', title: '' }, back: { disabled: false }, forward: null,
      reload: {}, external: {}, fallback: { hidden: false }, clearCache: button,
      status: (message) => messages.push(message),
    });
    viewer.open({ url: 'https://example.com/course', name: 'Course' });
    assert.equal(button.hidden, false);
    await button.onclick();
    assert.deepEqual(cleared.map(([kind]) => kind), ['cache', 'storage']);
    assert.equal(cleared[1][1].origin, 'https://example.com');
    assert.equal(reloaded, 1);
    assert.equal(button.disabled, false);
    assert.match(messages[0], /example\.com/);
  } finally {
    globalThis.document = previousDoc;
    globalThis.notecompleteFiles = previousBridge;
  }
});
