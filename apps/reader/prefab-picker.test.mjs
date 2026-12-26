import test from 'node:test';
import assert from 'node:assert/strict';

function createMockElement(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    tagName: String(tag).toUpperCase(),
    className: '',
    textContent: '',
    value: '',
    title: '',
    hidden: false,
    disabled: false,
    open: false,
    dataset: {},
    children: [],
    parentNode: null,
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === globalThis.document?.body) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    classList: {
      add(...cls) {
        const set = new Set((el.className || '').split(/\s+/).filter(Boolean));
        for (const c of cls) set.add(c);
        el.className = [...set].join(' ');
      },
      contains(c) { return (el.className || '').split(/\s+/).includes(c); },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    append(...nodes) {
      for (const n of nodes) {
        if (n == null || n === '') continue;
        if (typeof n === 'object') {
          n.parentNode = el;
          el.children.push(n);
        } else {
          el.children.push({ textContent: String(n), parentNode: el });
        }
      }
    },
    replaceChildren(...nodes) {
      for (const c of el.children) if (c && typeof c === 'object') c.parentNode = null;
      el.children = [];
      el.append(...nodes);
    },
    replaceWith(node) {
      if (!el.parentNode) return;
      const idx = el.parentNode.children.indexOf(el);
      if (idx >= 0) {
        el.parentNode = null;
        if (node && typeof node === 'object') node.parentNode = el.parentNode;
        el.parentNode?.children.splice(idx, 1, node);
      }
    },
    remove() {
      if (!el.parentNode) return;
      const idx = el.parentNode.children.indexOf(el);
      if (idx >= 0) el.parentNode.children.splice(idx, 1);
      el.parentNode = null;
    },
    querySelectorAll(sel) {
      const out = [];
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      const walk = (node) => {
        for (const c of node.children || []) {
          if (cls && c.classList?.contains(cls)) out.push(c);
          walk(c);
        }
      };
      walk(el);
      return out;
    },
    showModal() { el.open = true; },
    close() { el.open = false; },
    focus() {},
    blur() {},
    scrollIntoView() {},
    click() { el.onclick?.(); },
  };
  return el;
}

function installMockDom() {
  const body = createMockElement('body');
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.document = {
    body,
    createElement: (tag) => createMockElement(tag),
  };
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  return () => {
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
  };
}

test('choosePrefab does not loop on graph/table cards and hydrates lazy algorithms and graphs', async () => {
  const restore = installMockDom();
  try {
    const { choosePrefab } = await import('./prefabs.js');

    let gridRebuilds = 0;
    const origCreate = globalThis.document.createElement;
    let capturedGrid = null;
    globalThis.document.createElement = (tag) => {
      const el = origCreate(tag);
      const origReplace = el.replaceChildren;
      el.replaceChildren = (...args) => {
        if (el.className.includes('prefab-grid')) {
          capturedGrid = el;
          gridRebuilds++;
        }
        return origReplace.call(el, ...args);
      };
      return el;
    };

    const pickPromise = choosePrefab();
    // Let microtasks and short timers settle; an infinite loop would hang or explode gridRebuilds.
    await new Promise((r) => setTimeout(r, 80));

    assert.ok(capturedGrid, 'prefab grid was rendered');
    assert.ok(gridRebuilds <= 15, `expected bounded grid renders, got ${gridRebuilds}`);

    const cardButtons = capturedGrid.querySelectorAll('.prefab-card');
    const ids = cardButtons.map((b) => b.dataset.id);
    assert.ok(ids.includes('graph'), 'Function graph card is present');
    assert.ok(ids.includes('tree'), 'Tree or node graph card is present');
    assert.ok(ids.includes('algorithm-bfs'), 'Algorithm BFS card is present');

    // Click an algorithm card and verify it hydrates its spec before resolving.
    const bfsBtn = cardButtons.find((b) => b.dataset.id === 'algorithm-bfs');
    bfsBtn.click();
    const chosen = await pickPromise;
    assert.equal(chosen?.id, 'algorithm-bfs');
    assert.equal(chosen?.spec?.type, 'algorithm');
    assert.equal(chosen?.spec?.algorithm, 'bfs');

    // Now test Markdown mode where 'table' (also spec-less) is first.
    gridRebuilds = 0;
    const mdPick = choosePrefab({ only: (c) => c.kind === 'prefab' || c.kind === 'uml' || c.kind === 'table', markdownTables: true });
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(gridRebuilds <= 5, `expected bounded grid renders in markdown mode, got ${gridRebuilds}`);
    const dialog = globalThis.document.body.children.at(-1);
    const closeBtn = dialog.querySelectorAll('.dlg-close')[0];
    closeBtn.click();
    assert.equal(await mdPick, null);
  } finally {
    restore();
  }
});

test('prefab picker supports reordering and collapsing category sections + quiz checkboxes use fixed-width CSS', async () => {
  const { readFileSync } = await import('node:fs');
  const {
    orderPrefabGroups,
    movePrefabGroup,
    reorderPrefabGroups,
    togglePrefabGroupCollapsed,
    savePrefabGroupOrder,
    loadPrefabGroupOrder,
    savePrefabGroupCollapsed,
    loadPrefabGroupCollapsed,
  } = await import('./prefabs.js');

  const sample = [['tables', 'Tables'], ['diagrams', 'Diagrams'], ['notes', 'Notes'], ['r', 'Statistics & R']];
  assert.deepEqual(orderPrefabGroups(sample, ['r', 'notes']).map(([id]) => id), ['r', 'notes', 'tables', 'diagrams']);
  assert.deepEqual(movePrefabGroup(sample, 'notes', -1), ['tables', 'notes', 'diagrams', 'r']);
  assert.deepEqual(movePrefabGroup(sample, 'tables', -1), ['tables', 'diagrams', 'notes', 'r']);
  assert.deepEqual(reorderPrefabGroups(sample, 'r', 'tables'), ['r', 'tables', 'diagrams', 'notes']);

  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  savePrefabGroupOrder(['r', 'notes'], storage);
  assert.deepEqual(loadPrefabGroupOrder(storage), ['r', 'notes']);

  let collapsed = togglePrefabGroupCollapsed(new Set(), 'notes');
  assert.equal(collapsed.has('notes'), true);
  savePrefabGroupCollapsed(collapsed, storage);
  assert.equal(loadPrefabGroupCollapsed(storage).has('notes'), true);
  collapsed = togglePrefabGroupCollapsed(collapsed, 'notes');
  assert.equal(collapsed.has('notes'), false);

  // Verify quiz multi-choice checkboxes use uniform fixed-width CSS (no mismatched ☐/☑ emoji).
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  assert.match(css, /\.quiz-options button\[data-multi\]::before\s*\{[\s\S]*?width:\s*16px;/);
  assert.doesNotMatch(css, /content:\s*"[☐☑]"/);
});
