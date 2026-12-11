import test from 'node:test';
import assert from 'node:assert/strict';
import { TabList, tabHost } from './tab-host.js';

test('web tabs: open in front or behind, close to the neighbour, reorder, rename', () => {
  const tabs = new TabList();
  const welcome = tabs.add({ title: 'Welcome' });
  const home = tabs.add({ activate: false });
  assert.deepEqual(tabs.list().map((t) => [t.title, t.current]), [['Welcome', true], ['Home', false]]);
  tabs.update(home.id, { title: 'Apuntes', dirty: true });
  tabs.move(home.id, 0);
  assert.deepEqual(tabs.list().map((t) => t.title), ['Apuntes', 'Welcome']);
  assert.equal(tabs.remove(welcome.id), true);
  assert.equal(tabs.current, home.id);
  assert.equal(tabs.list()[0].dirty, true);
  assert.equal(tabs.remove(home.id), false);
  assert.equal(tabs.current, null);
});

test('a background tab playing audio keeps native rendering active', (t) => {
  const saved = [globalThis.document, globalThis.notecompleteApp, globalThis.ReactNativeWebView];
  t.after(() => {
    [globalThis.document, globalThis.notecompleteApp, globalThis.ReactNativeWebView] = saved;
  });
  const messages = [];
  globalThis.document = { createElement: () => ({ remove() {} }) };
  globalThis.notecompleteApp = { canIdleDisplayLink: true };
  globalThis.ReactNativeWebView = { postMessage: (data) => messages.push(JSON.parse(data).idle) };
  const host = tabHost({ container: { append() {} }, prewarm: false });
  const active = host.open();
  const background = host.open({}, { activate: false });
  host.bridge(active).readerIdle({ idle: true, playing: false });
  host.bridge(background).readerIdle({ idle: false, playing: true });
  host.bridge(background).readerIdle({ idle: false, playing: false });
  assert.deepEqual(messages, [true, false, true]);
});

test('native imports wait for the active reader and ignore messages from child frames', (t) => {
  const saved = [globalThis.window, globalThis.document, globalThis.ReactNativeWebView];
  t.after(() => {
    [globalThis.window, globalThis.document, globalThis.ReactNativeWebView] = saved;
  });
  let dispatch;
  const sent = [], received = [];
  globalThis.window = { addEventListener() {} };
  globalThis.document = {
    createElement: () => ({ remove() {} }),
    addEventListener(type, receive) { if (type === 'message') dispatch = receive; },
  };
  globalThis.ReactNativeWebView = { postMessage: (data) => sent.push(JSON.parse(data)) };
  const host = tabHost({ container: { append() {} }, prewarm: false });
  const active = host.open();
  const background = host.open({}, { activate: false });
  host.bridge(background).nativeReaderReady(() => assert.fail('inactive reader received the file'));
  dispatch({ source: {}, data: { type: 'noteful-import', id: 1 } });
  dispatch({ data: JSON.stringify({ type: 'noteful-import', id: 2 }) });
  assert.deepEqual(sent, []);
  host.bridge(active).nativeReaderReady(({ data }) => received.push(data.id));
  assert.deepEqual(sent, [{ type: 'noteful-ready' }]);
  assert.deepEqual(received, [2]);
});

test('tab strip calls onCurrent when clicking the current tab or switching back to it', async () => {
  const nodes = new Map();
  const makeEl = () => {
    const classes = new Set();
    return {
      hidden: true, className: '', textContent: '', title: '', dataset: {}, children: [],
      classList: { toggle(c, on) { on ? classes.add(c) : classes.delete(c); } },
      setAttribute() {}, addEventListener() {}, scrollIntoView() {},
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      querySelector(sel) { return sel === '.tab.current' ? this.children.find(c => c.className?.includes('current')) : null; },
      contains() { return false; },
    };
  };
  globalThis.document = {
    body: makeEl(),
    getElementById(id) { if (!nodes.has(id)) nodes.set(id, makeEl()); return nodes.get(id); },
    createElement: makeEl,
    addEventListener() {},
  };
  const { tabStrip } = await import('./tab-strip.js');
  let listHandler = null, activated = [], currentReturned = 0;
  const bridge = {
    list: async () => [{ id: 1, title: 'Lecture 1', dirty: false, current: true }, { id: 2, title: 'Lecture 2', dirty: false, current: false }],
    onList: fn => { listHandler = fn; },
    onCloseRequest() {},
    activate: id => activated.push(id),
    close() {}, open() {}, move() {}, detach() {}, update: async () => {},
  };
  tabStrip(bridge, { dirty: () => false, onCurrent: () => { currentReturned++; } });
  await new Promise(r => setTimeout(r, 0));
  const strip = nodes.get('tabStrip');
  assert.equal(strip.children.length, 3);
  strip.children[0].onclick();
  assert.equal(currentReturned, 1);
  assert.deepEqual(activated, []);
  strip.children[1].onclick();
  assert.deepEqual(activated, [2]);
  listHandler([{ id: 1, title: 'Lecture 1', dirty: false, current: true, active: false }, { id: 2, title: 'Lecture 2', dirty: false, current: false, active: true }]);
  assert.equal(currentReturned, 1);
  listHandler([{ id: 1, title: 'Lecture 1', dirty: false, current: true, active: true }, { id: 2, title: 'Lecture 2', dirty: false, current: false, active: false }]);
  assert.equal(currentReturned, 2);
});
