import test from 'node:test';
import assert from 'node:assert/strict';
import { installModalDialogs, isTouchKeyboardHost } from './modal-dialogs.js';

test('isTouchKeyboardHost detects iPadOS desktop-mode UA and iOS UAs', () => {
  assert.equal(isTouchKeyboardHost({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }), true);
  assert.equal(isTouchKeyboardHost({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isTouchKeyboardHost({ userAgent: 'Mozilla/5.0 (X11; Linux aarch64)', platform: 'Linux aarch64', maxTouchPoints: 0 }), false);
  assert.equal(isTouchKeyboardHost({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }), false);
});

test('installModalDialogs tracks visualViewport keyboard inset and toggles kb-open', () => {
  const props = new Map();
  const classes = new Set();
  const vvListeners = new Map();
  const vv = {
    height: 820,
    offsetTop: 0,
    addEventListener(type, fn) { vvListeners.set(type, fn); },
  };
  class FakeDialog {
    showModal() {}
    close() {}
  }
  const win = {
    innerHeight: 820,
    visualViewport: vv,
    HTMLDialogElement: FakeDialog,
    navigator: { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)' },
    addEventListener() {},
  };
  const doc = {
    defaultView: win,
    documentElement: {
      style: {
        setProperty(k, v) { props.set(k, v); },
        getPropertyValue(k) { return props.get(k) || ''; },
        removeProperty(k) { props.delete(k); },
      },
    },
    body: {
      classList: {
        toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
        contains(name) { return classes.has(name); },
        remove(name) { classes.delete(name); },
      },
    },
    addEventListener() {},
    getElementById() { return null; },
  };
  const api = installModalDialogs({ doc });
  assert.ok(api);
  assert.equal(classes.has('kb-open'), false);
  assert.equal(props.get('--kb-inset'), '0px');

  // Simulate iPad software keyboard opening (360px tall)
  vv.height = 460;
  vvListeners.get('resize')();
  assert.equal(classes.has('kb-open'), true);
  assert.equal(props.get('--vv-h'), '460px');
  assert.equal(props.get('--kb-inset'), '360px');

  // Simulate keyboard closing
  vv.height = 820;
  vvListeners.get('resize')();
  assert.equal(classes.has('kb-open'), false);
  assert.equal(props.get('--kb-inset'), '0px');
});
