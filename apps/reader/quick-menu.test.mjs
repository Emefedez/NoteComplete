import test from 'node:test';
import assert from 'node:assert/strict';
import { ring, fitCentre, slotAt, flickPick, moved, outerRadius, layoutSections, nearest, quickMenu } from './quick-menu.js';

test('items sit on a ring, the first at the top, clockwise', () => {
  assert.deepEqual(ring(4, 10), [{ x: 0, y: -10 }, { x: 10, y: 0 }, { x: 0, y: 10 }, { x: -10, y: 0 }]);
});

test('the menu moves in from the edges so it stays whole on screen', () => {
  const view = { width: 400, height: 800 };
  assert.deepEqual(fitCentre(10, 790, 140, view), { x: 148, y: 652 });
  assert.deepEqual(fitCentre(200, 400, 140, view), { x: 200, y: 400 });
  assert.deepEqual(fitCentre(10, 400, 250, view), { x: 200, y: 400 });
});

test('a lifted tool drops into the nearest place on the ring', () => {
  assert.equal(slotAt(0, -50, 8), 0);
  assert.equal(slotAt(50, 0, 8), 2);
  assert.equal(slotAt(-5, -50, 8), 0);
  assert.equal(slotAt(-50, -45, 8), 7);
  assert.deepEqual(moved(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moved(['a', 'b', 'c', 'd'], 3, 0), ['d', 'a', 'b', 'c']);
});

test('a crowded outer ring grows so its items keep a gap', () => {
  assert.equal(outerRadius(12), 94);
  assert.ok(outerRadius(15) > 94);
  const r = outerRadius(16), [a, b] = ring(16, r);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 41, 'neighbours at least item size + gap apart');
});

test('settings sit in the same places for every tool: colours on top, sizes below, small to large left to right', () => {
  const items = (n) => Array.from({ length: n }, (_, i) => ({ key: i }));
  for (const sections of [
    { top: items(5), bottom: items(4), left: items(1), right: items(2) },
    { top: items(5), bottom: items(4), left: items(3), right: items(2) },
    { top: items(5), bottom: items(5), left: items(3), right: items(2) },
    { bottom: items(4), right: items(2) },
  ]) {
    const { radius, positions, size } = layoutSections(sections);
    const xs = (k) => positions[k].map((p) => p.x), ys = (k) => positions[k].map((p) => p.y);
    if (sections.top) {
      assert.deepEqual(xs('top'), [...xs('top')].sort((a, b) => a - b), 'colours left to right');
      assert.ok(ys('top').every((y) => y < 0), 'colours above');
      assert.ok(Math.abs(positions.top[(sections.top.length - 1) / 2]?.x ?? 0) < 1, 'centred at 12 o’clock');
    }
    assert.deepEqual(xs('bottom'), [...xs('bottom')].sort((a, b) => a - b), 'sizes small to large, left to right');
    assert.ok(ys('bottom').every((y) => y > 0));
    if (sections.left) assert.deepEqual(ys('left'), [...ys('left')].sort((a, b) => a - b), 'modes top to bottom');
    const all = Object.values(positions).flat();
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++)
      assert.ok(Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y) >= size + 2, `no overlap (radius ${radius}, items ${size})`);
  }
  assert.equal(nearest([{ x: 0, y: -90 }, { x: 40, y: -80 }], 35, -70), 1);
});

test('a crowded ring tightens its items before it grows', () => {
  const items = (n) => Array.from({ length: n }, (_, i) => ({ key: i }));
  const crowded = { top: items(5), bottom: items(8), left: items(3), right: items(2) };
  const tight = layoutSections(crowded);
  assert.equal(tight.size, 32, 'smaller items');
  assert.ok(tight.radius < 130, `radius ${tight.radius}`);
  const roomy = layoutSections({ top: items(5), bottom: items(4), left: items(1), right: items(2) });
  assert.equal(roomy.size, 36, 'a pen keeps its full-size items');
  assert.equal(roomy.radius, 94);
});

test('flickPick selects radial slots between deadZone and outerLimit and returns null outside', () => {
  // Inside default deadZone (28)
  assert.equal(flickPick(0, 0, 8), null);
  assert.equal(flickPick(27, 0, 8), null);
  assert.equal(flickPick(19, 19, 8), null); // hypot ~26.87 < 28

  // Beyond default outerLimit (180)
  assert.equal(flickPick(181, 0, 8), null);
  assert.equal(flickPick(0, -200, 8), null);

  // Valid flicks including boundaries
  assert.equal(flickPick(0, -28, 4), 0);
  assert.equal(flickPick(60, 0, 4), 1);
  assert.equal(flickPick(0, 100, 4), 2);
  assert.equal(flickPick(-180, 0, 4), 3);
  assert.equal(flickPick(-50, -45, 8), slotAt(-50, -45, 8));

  // Custom options
  assert.equal(flickPick(15, 0, 4, { deadZone: 10, outerLimit: 50, start: 0 }), 0);
  assert.equal(flickPick(60, 0, 4, { deadZone: 10, outerLimit: 50 }), null);

  // Invalid counts / non-finite coordinates
  assert.equal(flickPick(50, 0, 0), null);
  assert.equal(flickPick(50, 0, -2), null);
  assert.equal(flickPick(NaN, 0, 4), null);
  assert.equal(flickPick(Infinity, 0, 4), null);
});

function withDom(run) {
  const saved = {
    document: globalThis.document,
    innerWidth: globalThis.innerWidth,
    innerHeight: globalThis.innerHeight,
    addEventListener: globalThis.addEventListener,
    removeEventListener: globalThis.removeEventListener,
  };
  const winListeners = new Map();
  const makeEl = (tag) => {
    const classes = new Set();
    const attrs = new Map();
    const elListeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      children: [],
      dataset: {},
      style: { setProperty() {} },
      set className(v) { classes.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c); },
      get className() { return [...classes].join(' '); },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)) : (force ? (classes.add(c), true) : (classes.delete(c), false))),
      },
      setAttribute: (k, v) => attrs.set(k, v),
      getAttribute: (k) => attrs.get(k) ?? null,
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      remove() { this._removed = true; },
      focus() {},
      contains(node) { return node === this || this.children.some((c) => c.contains?.(node)); },
      querySelectorAll(sel) {
        const cls = sel.startsWith('.') ? sel.slice(1) : null;
        return cls ? this.children.filter((c) => c.classList?.contains(cls)) : [];
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; },
      addEventListener(type, fn) {
        if (!elListeners.has(type)) elListeners.set(type, new Set());
        elListeners.get(type).add(fn);
      },
      dispatch(type, event = {}) {
        for (const fn of elListeners.get(type) || []) fn(event);
      },
    };
    return el;
  };
  const body = makeEl('body');
  globalThis.document = {
    documentElement: { style: { zoom: '' } },
    body,
    createElement: makeEl,
  };
  globalThis.innerWidth = 1000;
  globalThis.innerHeight = 1000;
  globalThis.addEventListener = (type, fn) => {
    if (!winListeners.has(type)) winListeners.set(type, new Set());
    winListeners.get(type).add(fn);
  };
  globalThis.removeEventListener = (type, fn) => { winListeners.get(type)?.delete(fn); };
  const fireWindow = (type, event = {}) => {
    for (const fn of [...(winListeners.get(type) || [])]) fn(event);
  };
  try {
    return run({ body, fireWindow, winListeners });
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  }
}

test('quickMenu with flick: true commits on pointerup in flick zone and preserves tap-to-pick', () => {
  withDom(({ body, fireWindow, winListeners }) => {
    const picked = [];
    const tools = ['pen', 'highlighter', 'eraser', 'lasso'].map((key) => ({
      key,
      label: key,
      run: () => picked.push(key),
    }));
    const menu = quickMenu({ inner: tools, outer: {}, flick: true });

    // 1. Flick right (slot 1 = highlighter): move highlights, pointerup commits & closes
    menu.open(500, 500);
    assert.equal(menu.isOpen, true);
    const root = body.children.at(-1);
    fireWindow('pointermove', { clientX: 560, clientY: 500 });
    const innerButtons = root.querySelectorAll('.qm-inner');
    assert.equal(innerButtons[1].classList.contains('qm-flick-active'), true);
    assert.equal(innerButtons[0].classList.contains('qm-flick-active'), false);
    fireWindow('pointerup', { clientX: 560, clientY: 500, preventDefault() {} });
    assert.deepEqual(picked, ['highlighter']);
    assert.equal(menu.isOpen, false);
    assert.equal(winListeners.get('pointerup')?.size ?? 0, 0, 'listeners cleaned up on close');

    // 2. Release inside deadZone or beyond outerLimit does NOT commit or close
    menu.open(500, 500);
    fireWindow('pointerup', { clientX: 510, clientY: 505, preventDefault() {} });
    assert.equal(menu.isOpen, true);
    fireWindow('pointerup', { clientX: 750, clientY: 500, preventDefault() {} });
    assert.equal(menu.isOpen, true);
    assert.deepEqual(picked, ['highlighter']);

    // 3. Normal tap-to-pick on a button fires run() exactly once (not double-committed by flick)
    const root2 = body.children.at(-1);
    const eraserBtn = root2.querySelectorAll('.qm-inner')[2];
    root2.dispatch('pointerdown', { target: eraserBtn, button: 0, preventDefault() {}, stopPropagation() {} });
    fireWindow('pointerup', { clientX: 500, clientY: 550, preventDefault() {} });
    eraserBtn.onclick({ stopPropagation() {} });
    assert.deepEqual(picked, ['highlighter', 'eraser']);
    assert.equal(menu.isOpen, false);

    // 4. release(x, y) commits flick slot programmatically
    menu.open(500, 500);
    assert.equal(menu.release(505, 505), false, 'inside deadZone');
    assert.equal(menu.isOpen, true);
    assert.equal(menu.release(500, 440), true, 'slot 0 = pen');
    assert.deepEqual(picked, ['highlighter', 'eraser', 'pen']);
    assert.equal(menu.isOpen, false);

    // 5. Default flick: false does not commit on pointerup
    const tapOnly = quickMenu({ inner: tools, outer: {} });
    tapOnly.open(500, 500);
    fireWindow('pointerup', { clientX: 560, clientY: 500, preventDefault() {} });
    assert.equal(tapOnly.isOpen, true);
    assert.deepEqual(picked, ['highlighter', 'eraser', 'pen']);
    tapOnly.close();
  });
});
