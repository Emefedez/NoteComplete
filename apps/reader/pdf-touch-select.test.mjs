import test from 'node:test';
import assert from 'node:assert/strict';
import { textLines } from './text-layer.js';
import { readingOrder } from './text-highlight.js';
import { wordAtPoint, extractWordsText, selectionRange, createTouchPdfSelection } from './pdf-touch-select.js';

const word = (text, x, y, w, h, extra = {}) => ({ text, box: [x, y, w, h], ...extra });

function makeWords(pdf, ocr = []) {
  return readingOrder(textLines({ pdf, ocr }));
}

test('wordAtPoint hits words inside bbox, within touch tolerance, and returns -1 on blank space', () => {
  const words = makeWords([
    word('Hello', 50, 100, 40, 14),
    word('world', 100, 100, 42, 14),
    word('Second', 50, 130, 50, 14),
    word('line', 110, 130, 30, 14),
  ]);

  // Direct hit inside bbox
  assert.equal(wordAtPoint(words, [65, 107]), 0);
  assert.equal(wordAtPoint(words, [120, 107]), 1);
  // Slight pad hit just outside word edge
  assert.equal(wordAtPoint(words, [47, 107]), 0);
  // Touch tolerance hit (~15 units away on same line)
  assert.equal(wordAtPoint(words, [155, 107]), 1);
  // Blank space far from any word (> 28 units)
  assert.equal(wordAtPoint(words, [300, 300]), -1);
  assert.equal(wordAtPoint(words, [10, 10]), -1);
  // Custom tighter maxDistance
  assert.equal(wordAtPoint(words, [155, 107], { maxDistance: 5 }), -1);
  // Invalid inputs
  assert.equal(wordAtPoint([], [50, 100]), -1);
  assert.equal(wordAtPoint(words, [NaN, 100]), -1);
});

test('selectionRange normalizes forward/backward indices, computes bands, handles, and bounds', () => {
  const words = makeWords([
    word('Alpha', 40, 80, 40, 12),
    word('Beta', 90, 80, 36, 12),
    word('Gamma', 40, 104, 48, 12),
    word('Delta', 96, 104, 40, 12),
  ]);

  const fwd = selectionRange(words, 1, 2);
  const bwd = selectionRange(words, 2, 1);
  assert.deepEqual(fwd, bwd);
  assert.equal(fwd.start, 1);
  assert.equal(fwd.end, 2);
  assert.equal(fwd.bands.length, 2);
  assert.equal(fwd.text, 'Beta\nGamma');

  // Start handle at bottom-left of first selected word ('Beta')
  assert.deepEqual(fwd.startHandle, { x: 90, y: 92, top: 80, height: 12 });
  // End handle at bottom-right of last selected word ('Gamma')
  assert.deepEqual(fwd.endHandle, { x: 88, y: 116, top: 104, height: 12 });
  // Overall bounds cover both bands
  assert.deepEqual(fwd.bounds, { x0: 40, y0: 80, x1: 126, y1: 116 });

  // Invalid indices return null
  assert.equal(selectionRange(words, -1, 1), null);
  assert.equal(selectionRange(words, 0, 99), null);
  assert.equal(selectionRange([], 0, 0), null);
});

test('extractWordsText preserves Latin spacing, removes spurious CJK spaces, and keeps line breaks', () => {
  // CJK individual glyphs with slight horizontal gaps should join without spaces
  const cjk = makeWords([
    word('你', 20, 40, 14, 14),
    word('好', 38, 40, 14, 14),
    word('，', 56, 40, 14, 14),
    word('世', 74, 40, 14, 14),
    word('界', 92, 40, 14, 14),
    word('こ', 20, 66, 14, 14),
    word('ん', 38, 66, 14, 14),
    word('に', 56, 66, 14, 14),
    word('ち', 74, 66, 14, 14),
    word('は', 92, 66, 14, 14),
  ]);
  assert.equal(extractWordsText(cjk, 0, cjk.length - 1), '你好，世界\nこんにちは');

  // Mixed Latin + CJK on one line
  const mixed = makeWords([
    word('Study', 20, 40, 38, 12),
    word('汉字', 64, 40, 24, 12),
    word('now', 94, 40, 24, 12),
  ]);
  assert.equal(extractWordsText(mixed, 0, 2), 'Study 汉字 now');
});

// Lightweight mock DOM for controller tests in Node
function makeMockDom() {
  const docListeners = new Map();
  class MockClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...names) { for (const n of names) if (n) this.set.add(n); this._sync(); }
    remove(...names) { for (const n of names) this.set.delete(n); this._sync(); }
    contains(n) { return this.set.has(n); }
    _sync() { this.el._className = [...this.set].join(' '); }
  }
  class MockElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.attrs = {};
      this.listeners = new Map();
      this.classList = new MockClassList(this);
      this._className = '';
      this._isConnected = false;
      this.captured = new Set();
    }
    get className() { return this._className; }
    set className(v) {
      this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean));
      this._className = [...this.classList.set].join(' ');
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur._isConnected) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...nodes) {
      for (const n of nodes) {
        if (n.tagName === '#FRAGMENT') {
          this.append(...n.children);
          n.children = [];
          continue;
        }
        if (n.parentNode) n.remove();
        n.parentNode = this;
        this.children.push(n);
      }
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this.append(...nodes);
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatch(type, event) {
      for (const fn of this.listeners.get(type) || []) fn(event);
    }
    setPointerCapture(id) { this.captured.add(id); }
    releasePointerCapture(id) { this.captured.delete(id); }
    closest(selector) {
      const classes = selector.split(',').map((s) => s.trim()).filter((s) => s.startsWith('.')).map((s) => s.slice(1));
      let cur = this;
      while (cur) {
        if (classes.some((c) => cur.classList?.contains(c))) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelector(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1).split('.') : [];
      const visit = (node) => {
        for (const c of node.children) {
          if (cls.length && cls.every((k) => c.classList.contains(k))) return c;
          const found = visit(c);
          if (found) return found;
        }
        return null;
      };
      return visit(this);
    }
  }
  const doc = {
    createElement: (tag) => new MockElement(tag),
    createDocumentFragment: () => new MockElement('#FRAGMENT'),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatch(type, event) {
      for (const fn of docListeners.get(type) || []) fn(event);
    },
  };
  return { doc, MockElement };
}

test('createTouchPdfSelection starts on word, drags handles across/past each other, selects all, and dismisses cleanly', () => {
  const { doc } = makeMockDom();
  const events = [];
  const ctrl = createTouchPdfSelection({ doc, onChange: (sel) => events.push(sel) });

  const sheet = doc.createElement('div');
  sheet.className = 'sheet';
  sheet._isConnected = true;
  sheet.getBoundingClientRect = () => ({ left: 100, top: 50, width: 400, height: 600, right: 500, bottom: 650 });

  const textLayer = doc.createElement('svg');
  textLayer.className = 'text-layer';
  textLayer.pdf = [
    word('One', 40, 100, 40, 16),
    word('Two', 100, 100, 40, 16),
    word('Three', 160, 100, 50, 16),
    word('Four', 40, 140, 44, 16),
  ];
  textLayer.ocr = [];
  sheet.append(textLayer);

  // Page size matches client rect 1:1 (400x600) so clientX = 100 + pageX, clientY = 50 + pageY
  const page = { index: 0, size: [400, 600], el: sheet, textLayer };

  // Long-press on blank space returns false and mounts nothing
  assert.equal(ctrl.startAt(page, 450, 550), false);
  assert.equal(ctrl.getSelection(), null);

  // Long-press on 'Two' (page x=120, y=108 -> client x=220, y=158)
  assert.equal(ctrl.startAt(page, 220, 158), true);
  let sel = ctrl.getSelection();
  assert.equal(sel.text, 'Two');
  assert.equal(sel.isTouch, true);
  assert.equal(sel.start, 1);
  assert.equal(sel.end, 1);
  assert.ok(sheet.querySelector('.pdf-touch-sel'));

  // Drag end handle forward to 'Four' (page x=60, y=148 -> client x=160, y=198)
  const endHandle = sheet.querySelector('.pdf-touch-sel-handle.end');
  const startHandle = sheet.querySelector('.pdf-touch-sel-handle.start');
  assert.ok(endHandle && startHandle);

  const ev = (clientX, clientY, target = endHandle) => ({
    pointerId: 7,
    clientX,
    clientY,
    target,
    preventDefault() {},
    stopPropagation() {},
  });

  // Grab end handle at its bottom-right (page x=140, y=116 -> client x=240, y=166)
  endHandle.dispatch('pointerdown', ev(240, 166));
  assert.equal(ctrl.isDragging(), true);

  // Move to 'Four' (dy = +40, dx = -80 -> client x=160, y=206)
  endHandle.dispatch('pointermove', ev(160, 206));
  sel = ctrl.getSelection();
  assert.equal(sel.text, 'Two Three\nFour');
  assert.equal(sel.start, 1);
  assert.equal(sel.end, 3);

  // Drag end handle backward PAST start handle onto 'One' (page x=60, y=108 -> client x=160, y=166)
  endHandle.dispatch('pointermove', ev(160, 166));
  sel = ctrl.getSelection();
  assert.equal(sel.text, 'One Two');
  assert.equal(sel.start, 0);
  assert.equal(sel.end, 1);

  endHandle.dispatch('pointerup', ev(160, 166));
  assert.equal(ctrl.isDragging(), false);

  // Select all
  assert.equal(ctrl.selectAll(), true);
  assert.equal(ctrl.getSelection().text, 'One Two Three\nFour');

  // Pointerdown on handle or toolbar does NOT dismiss
  doc.dispatch('pointerdown', { target: startHandle });
  assert.ok(ctrl.getSelection());

  const fakeBar = doc.createElement('div');
  fakeBar.className = 'zh-select-bar';
  const fakeBtn = doc.createElement('button');
  fakeBar.append(fakeBtn);
  doc.dispatch('pointerdown', { target: fakeBtn });
  assert.ok(ctrl.getSelection());

  // Pointerdown outside dismisses
  const outside = doc.createElement('div');
  doc.dispatch('pointerdown', { target: outside });
  assert.equal(ctrl.getSelection(), null);
  assert.equal(sheet.querySelector('.pdf-touch-sel'), null);

  // Escape key dismisses
  assert.equal(ctrl.startAt(page, 160, 158), true);
  assert.equal(ctrl.getSelection().text, 'One');
  doc.dispatch('keydown', { key: 'Escape' });
  assert.equal(ctrl.getSelection(), null);

  ctrl.destroy();
  assert.ok(events.length >= 5);
});
