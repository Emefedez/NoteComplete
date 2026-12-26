import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SELECTION_BAR_DELAY_MS,
  passageActions,
  copySelectionText,
  shouldKeepBarOnPointerDown,
  installZhSelection,
  showBar,
} from './zh-select.js';

test('document selection actions only draft the chosen request and preserve the passage', async () => {
  for (const selector of ['#textBody', '#notesRender', '#textEditor', '#notesEditor', '.text-layer']) {
    const drafts = [];
    const near = { closest: query => query.split(', ').includes(selector) };
    const actions = passageActions(near, prompt => drafts.push(prompt));
    assert.deepEqual(drafts, []);
    const passage = 'En un lugar de la Mancha…\n第二行';
    for (const action of actions) await action.run(passage);
    assert.equal(drafts.length, 3);
    assert.match(drafts[0], /Summarize/);
    assert.match(drafts[1], /flashcards/);
    assert.match(drafts[2], /Mermaid/);
    assert.ok(drafts.every(prompt => prompt.endsWith(passage)));
  }
});

test('study actions stay out of unrelated selections and require a draft handler', () => {
  assert.deepEqual(passageActions({ closest: () => false }, () => {}), []);
  assert.deepEqual(passageActions({ closest: () => true }), []);
});

test('copySelectionText writes via Clipboard API and falls back to execCommand when unavailable', async () => {
  const written = [];
  const ok1 = await copySelectionText('Hello PDF', {
    clipboard: { async writeText(v) { written.push(v); } },
  });
  assert.equal(ok1, true);
  assert.deepEqual(written, ['Hello PDF']);

  // Empty text returns false
  assert.equal(await copySelectionText('', { clipboard: { async writeText() {} } }), false);

  // Fallback when clipboard rejects
  let removed = false;
  let execCalled = false;
  const fakeDoc = {
    body: { append() {} },
    createElement() {
      return {
        value: '',
        style: {},
        setAttribute() {},
        focus() {},
        select() {},
        setSelectionRange() {},
        remove() { removed = true; },
      };
    },
    execCommand(cmd) { execCalled = cmd === 'copy'; return true; },
  };
  const ok2 = await copySelectionText('Fallback text', {
    clipboard: { async writeText() { throw new Error('denied'); } },
    doc: fakeDoc,
  });
  assert.equal(ok2, true);
  assert.equal(execCalled, true);
  assert.equal(removed, true);
});

test('shouldKeepBarOnPointerDown preserves toolbar when interacting with bar or touch selection handles', () => {
  const withClosest = (matches) => ({
    closest: (sel) => sel.split(',').some((s) => matches.includes(s.trim())) ? {} : null,
  });
  assert.equal(shouldKeepBarOnPointerDown(withClosest(['.zh-select-bar'])), true);
  assert.equal(shouldKeepBarOnPointerDown(withClosest(['.pdf-touch-sel-handle'])), true);
  assert.equal(shouldKeepBarOnPointerDown(withClosest(['.sheet'])), false);
  assert.equal(shouldKeepBarOnPointerDown(null), false);
});

test('SELECTION_BAR_DELAY_MS provides a gentle appearance delay (>= 200 ms)', () => {
  assert.equal(typeof SELECTION_BAR_DELAY_MS, 'number');
  assert.ok(SELECTION_BAR_DELAY_MS >= 200, `expected >= 200, got ${SELECTION_BAR_DELAY_MS}`);
  assert.equal(SELECTION_BAR_DELAY_MS, 240);
});

function createMockDom() {
  const docListeners = new Map();
  class MockClassList {
    constructor(el) { this.el = el; this.set = new Set(); }
    add(...names) { for (const n of names) if (n) this.set.add(n); this._sync(); }
    remove(...names) { for (const n of names) this.set.delete(n); this._sync(); }
    contains(n) { return this.set.has(n); }
    _sync() { this.el._className = [...this.set].join(' '); }
  }
  const matchesSimple = (node, selector) => {
    for (const part of selector.split(',').map((s) => s.trim()).filter(Boolean)) {
      let sel = part;
      let requireNotHidden = false;
      if (sel.endsWith(':not([hidden])')) {
        requireNotHidden = true;
        sel = sel.slice(0, -':not([hidden])'.length);
      }
      if (requireNotHidden && node.hidden) continue;
      if (sel.startsWith('.')) {
        const classes = sel.slice(1).split('.');
        if (classes.every((c) => node.classList?.contains(c))) return true;
      } else if (sel.startsWith('#')) {
        if (node.id === sel.slice(1)) return true;
      }
    }
    return false;
  };
  class MockElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentElement = null;
      this.style = {};
      this.attrs = {};
      this.listeners = new Map();
      this.classList = new MockClassList(this);
      this._className = '';
      this.hidden = false;
      this.textContent = '';
      this.offsetWidth = 180;
      this.offsetHeight = 34;
    }
    get className() { return this._className; }
    set className(v) {
      this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean));
      this._className = [...this.classList.set].join(' ');
    }
    get previousElementSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx > 0 ? this.parentElement.children[idx - 1] : null;
    }
    get firstElementChild() { return this.children[0] ?? null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    focus() {}
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        if (n.parentElement) n.remove();
        n.parentElement = this;
        this.children.push(n);
      }
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentElement = null;
      this.children = [];
      this.append(...nodes);
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchesSimple(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const visit = (node) => {
        for (const c of node.children) {
          if (matchesSimple(c, selector)) out.push(c);
          visit(c);
        }
      };
      visit(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
  }
  const body = new MockElement('body');
  const documentElement = new MockElement('html');
  const doc = {
    body,
    documentElement,
    createElement: (tag) => new MockElement(tag),
    createElementNS: (_ns, tag) => new MockElement(tag),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatch(type, event) {
      for (const fn of docListeners.get(type) || []) fn(event);
    },
  };
  return { doc, MockElement };
}

test('showBar groups Study actions into a compact Study ▾ dropdown on the same single row as Copy', () => {
  const prevDoc = globalThis.document;
  const prevInnerWidth = globalThis.innerWidth;
  const prevInnerHeight = globalThis.innerHeight;
  const prevAddEventListener = globalThis.addEventListener;
  const { doc } = createMockDom();
  globalThis.document = doc;
  globalThis.innerWidth = 1024;
  globalThis.innerHeight = 768;
  globalThis.addEventListener = () => {};

  try {
    const drafts = [];
    const ctrl = installZhSelection({ draftSelection: (prompt) => drafts.push(prompt) });
    const textLayer = doc.createElement('div');
    textLayer.className = 'text-layer';
    const rect = { left: 100, right: 260, top: 120, bottom: 140 };

    showBar('Sample PDF passage', rect, textLayer, true, null, false, '', null, 'Sample PDF passage', {
      selectAll() {},
    });

    const bar = doc.body.querySelector('.zh-select-bar');
    assert.ok(bar, 'selection bar should be mounted');
    assert.equal(bar.hidden, false);

    // Single-line by default: only one .sel-bar-row containing Copy, Select all, and Study ▾
    const rows = bar.querySelectorAll('.sel-bar-row');
    assert.equal(rows.length, 1);

    const row = rows[0];
    const copyBtn = row.querySelector('.sel-bar-copy');
    const studyToggle = row.querySelector('.zh-select-study-toggle');
    const studyMenu = row.querySelector('.zh-select-study-menu');
    assert.ok(copyBtn, 'Copy button should be on the primary row');
    assert.ok(studyToggle, 'Study ▾ dropdown toggle should be on the same row as Copy');
    assert.ok(studyMenu, 'Study dropdown menu should be present');

    assert.equal(studyToggle.type, 'button');
    assert.equal(studyToggle.textContent, 'Study ▾');
    assert.equal(studyToggle.getAttribute('aria-haspopup'), 'menu');
    assert.equal(studyToggle.getAttribute('aria-expanded'), 'false');

    // Study actions are collapsed inside the hidden menu rather than expanded inline on the row
    assert.equal(studyMenu.getAttribute('role'), 'menu');
    assert.equal(studyMenu.hidden, true);
    assert.equal(studyMenu.style.display, 'none');

    const directButtons = row.children.filter((c) => c.tagName === 'BUTTON');
    assert.equal(directButtons.length, 2, 'only Copy and Select all should be direct inline buttons alongside the Study dropdown');

    const menuItems = studyMenu.querySelectorAll('.zh-select-study-item');
    assert.equal(menuItems.length, 4);
    assert.deepEqual(
      menuItems.map((b) => b.getAttribute('role')),
      ['menuitem', 'menuitem', 'menuitem', 'menuitem'],
    );
    assert.deepEqual(
      menuItems.map((b) => b.children.at(-1)?.textContent),
      ['Translate', 'Summary', 'Cards', 'Diagram'],
    );

    // Clicking Study ▾ opens the popover menu
    studyToggle.onclick({ stopPropagation() {} });
    assert.equal(studyMenu.hidden, false);
    assert.equal(studyMenu.style.display, 'flex');
    assert.equal(studyToggle.getAttribute('aria-expanded'), 'true');

    // First Escape closes only the dropdown menu, keeping the bar open
    doc.dispatch('keydown', { key: 'Escape' });
    assert.equal(studyMenu.hidden, true);
    assert.equal(studyMenu.style.display, 'none');
    assert.equal(studyToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(bar.hidden, false);

    // Second Escape closes the bar
    doc.dispatch('keydown', { key: 'Escape' });
    assert.equal(bar.hidden, true);

    // Non-PDF passage (#textBody) renders a single compact row with the Study ▾ dropdown
    const textBody = doc.createElement('div');
    textBody.id = 'textBody';
    showBar('Reading passage text', rect, textBody, true);
    assert.equal(bar.hidden, false);
    assert.equal(bar.querySelectorAll('.sel-bar-row').length, 1);
    assert.ok(bar.querySelector('.zh-select-study-toggle'));
    ctrl.hide();
  } finally {
    globalThis.document = prevDoc;
    globalThis.innerWidth = prevInnerWidth;
    globalThis.innerHeight = prevInnerHeight;
    globalThis.addEventListener = prevAddEventListener;
  }
});
