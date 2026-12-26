import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureFloatingDialog } from './floating.js';
import { installModalDialogs } from './modal-dialogs.js';

function createMockDom() {
  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    add(...names) { for (const n of names) if (n) this._set.add(n); this._sync(); }
    remove(...names) { for (const n of names) this._set.delete(n); this._sync(); }
    contains(name) { return this._set.has(name); }
    toggle(name, force) {
      const on = force === undefined ? !this._set.has(name) : Boolean(force);
      if (on) this._set.add(name); else this._set.delete(name);
      this._sync();
      return on;
    }
    _sync() { this._el._className = [...this._set].join(' '); }
    _load(str) {
      this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
      this._sync();
    }
  }

  class MockElement {
    constructor(tagName, doc) {
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.ownerDocument = doc;
      this.children = [];
      this.childNodes = this.children;
      this.parentElement = null;
      this.dataset = {};
      this.attributes = new Map();
      this.style = {
        setProperty(k, v) { this[k] = v; },
        getPropertyValue(k) { return this[k] || ''; },
        removeProperty(k) { delete this[k]; },
      };
      this.classList = new MockClassList(this);
      this._className = '';
      this.id = '';
      this.textContent = '';
      this.hidden = false;
      this._listeners = new Map();
    }
    get className() { return this._className; }
    set className(val) { this.classList._load(val); }
    get firstChild() { return this.children[0] || null; }
    get lastElementChild() { return this.children[this.children.length - 1] || null; }
    setAttribute(k, v) {
      const val = String(v);
      this.attributes.set(k, val);
      if (k === 'id') this.id = val;
      if (k === 'class') this.className = val;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = val;
      }
    }
    getAttribute(k) {
      if (k === 'id' && this.id) return this.id;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (camel in this.dataset) return this.dataset[camel];
      }
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }
    hasAttribute(k) { return this.getAttribute(k) !== null; }
    _detach() {
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        n._detach?.();
        n.parentElement = this;
        this.children.push(n);
      }
    }
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        if (!n) continue;
        n._detach?.();
        n.parentElement = this;
        this.children.unshift(n);
      }
    }
    insertBefore(node, ref) {
      node._detach?.();
      node.parentElement = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx < 0) this.children.push(node);
      else this.children.splice(idx, 0, node);
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    dispatchEvent(ev) {
      const list = this._listeners.get(ev.type) || [];
      for (const fn of list) fn.call(this, ev);
      return !ev.defaultPrevented;
    }
    click() {
      this.dispatchEvent({ type: 'click', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
    }
    _matchesSingle(sel) {
      sel = sel.trim();
      if (!sel) return false;
      if (sel.startsWith(':scope > ')) sel = sel.slice(9).trim();
      if (sel === 'button:last-of-type') return this.tagName === 'BUTTON';
      if (sel === 'h2' || sel === 'h3') return this.tagName === sel.toUpperCase();
      if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
      if (sel.startsWith('[')) {
        const m = /^\[([^=\]]+)(?:="([^"]*)")?/.exec(sel);
        if (!m) return false;
        const val = this.getAttribute(m[1]);
        return m[2] === undefined ? val !== null : val === m[2];
      }
      if (sel.includes('[aria-label*=')) {
        const label = String(this.getAttribute('aria-label') || '').toLowerCase();
        return this.tagName === 'BUTTON' && label.includes('close');
      }
      if (sel === 'dialog[data-window][open]:not(.in-tray)') {
        return this.tagName === 'DIALOG' && this.dataset.window !== undefined && Boolean(this.open) && !this.classList.contains('in-tray');
      }
      return this.tagName === sel.toUpperCase();
    }
    matches(selector) {
      return selector.split(',').some(part => this._matchesSingle(part));
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (c.matches(selector)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    closest(selector) {
      for (let n = this; n; n = n.parentElement) {
        if (n.matches(selector)) return n;
      }
      return null;
    }
  }

  class MockDialog extends MockElement {
    constructor(doc) {
      super('DIALOG', doc);
      this.open = false;
      this.nativeShowCalls = 0;
      this.showCalls = 0;
      this.closeCalls = 0;
    }
    show() { this.open = true; this.showCalls++; }
    showModal() { this.open = true; this.nativeShowCalls++; }
    close(val) {
      if (val !== undefined) this.returnValue = val;
      this.open = false;
      this.closeCalls++;
      this.dispatchEvent({ type: 'close', defaultPrevented: false });
    }
  }

  const docListeners = new Map();
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    HTMLDialogElement: MockDialog,
    Event: class MockEvent {
      constructor(type, opts = {}) {
        this.type = type;
        this.cancelable = Boolean(opts.cancelable);
        this.defaultPrevented = false;
      }
      preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
    },
    Node: { DOCUMENT_POSITION_PRECEDING: 2 },
    navigator: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64', maxTouchPoints: 0 },
    addEventListener() {},
    getComputedStyle(el) { return { zIndex: el.style.zIndex || '27' }; },
  };
  const doc = {
    defaultView: win,
    documentElement: new MockElement('HTML', null),
    body: new MockElement('BODY', null),
    createElement(tag) {
      return String(tag).toLowerCase() === 'dialog' ? new MockDialog(doc) : new MockElement(tag, doc);
    },
    getElementById(id) {
      const find = (node) => {
        if (node.id === id) return node;
        for (const c of node.children) {
          const hit = find(c);
          if (hit) return hit;
        }
        return null;
      };
      return find(doc.body);
    },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchKeydown(ev) {
      for (const fn of docListeners.get('keydown') || []) fn(ev);
    },
  };
  doc.documentElement.ownerDocument = doc;
  doc.body.ownerDocument = doc;
  return { doc, win, MockDialog };
}

test('ensureFloatingDialog upgrades static & dynamic dialogs with .float-head, close button, data-window, and floating class', () => {
  const { doc } = createMockDom();
  const dlg = doc.createElement('dialog');
  dlg.id = 'sampleDialog';
  const h2 = doc.createElement('h2');
  h2.id = 'sampleTitle';
  h2.textContent = 'Sample Settings';
  const p = doc.createElement('p');
  p.textContent = 'Body content';
  dlg.append(h2, p);
  doc.body.append(dlg);

  const calls = [];
  const api = ensureFloatingDialog(dlg, {
    doc,
    register(el, opts) {
      calls.push({ el, opts });
      return { place() {}, putAway() {} };
    },
  });

  assert.ok(api);
  assert.equal(calls.length, 1);
  assert.equal(dlg.dataset.window, '');
  assert.equal(dlg.classList.contains('float-dialog'), true);
  assert.equal(dlg.classList.contains('floating'), true);
  assert.equal(dlg.classList.contains('auto-float-dialog'), true);

  const head = dlg.children[0];
  assert.equal(head.classList.contains('float-head'), true);
  assert.equal(head.children[0], h2, 'existing h2 should be moved into .float-head');
  const closeBtn = head.querySelector('.float-close');
  assert.ok(closeBtn, 'uniform close button should be created');
  assert.equal(closeBtn.textContent, '×');
  assert.equal(calls[0].opts.key, 'notecomplete-dlg-sampleDialog');
  assert.equal(calls[0].opts.label, 'Sample Settings');
  assert.equal(calls[0].opts.scroll, true);

  // Clicking the close button closes the dialog
  dlg.open = true;
  closeBtn.click();
  assert.equal(dlg.open, false);
  assert.equal(dlg.closeCalls, 1);
});

test('ensureFloatingDialog handles form > h2, .exam-dlg-head, and aria-label-only dialogs', () => {
  const { doc } = createMockDom();

  // 1. form > h2 (like #qualityDialog)
  const qDlg = doc.createElement('dialog');
  qDlg.id = 'qualityDialog';
  const form = doc.createElement('form');
  const qTitle = doc.createElement('h2');
  qTitle.textContent = 'Display quality';
  form.append(qTitle);
  qDlg.append(form);
  doc.body.append(qDlg);
  ensureFloatingDialog(qDlg, { doc, register: () => ({ ok: true }) });
  assert.equal(qDlg.children[0].classList.contains('float-head'), true);
  assert.equal(qDlg.children[0].children[0], qTitle);

  // 2. .exam-dlg-head (like expand.js)
  const expDlg = doc.createElement('dialog');
  expDlg.id = 'expandDialog';
  const examHead = doc.createElement('div');
  examHead.className = 'exam-dlg-head';
  const expTitle = doc.createElement('h2');
  expTitle.textContent = 'Expand with AI';
  const oldClose = doc.createElement('button');
  oldClose.className = 'dlg-close';
  let oldCloseClicked = false;
  oldClose.addEventListener('click', () => { oldCloseClicked = true; expDlg.close(); });
  examHead.append(expTitle, oldClose);
  expDlg.append(examHead);
  doc.body.append(expDlg);

  ensureFloatingDialog(expDlg, { doc, register: () => ({ ok: true }) });
  assert.equal(examHead.hidden, true, 'redundant .exam-dlg-head should be hidden');
  assert.equal(expDlg.children[0].children[0], expTitle);
  expDlg.open = true;
  expDlg.children[0].querySelector('.float-close').click();
  assert.equal(oldCloseClicked, true, 'close button should delegate to existing close handler');
  assert.equal(expDlg.open, false);

  // 3. aria-label-only dynamic dialog
  const anonDlg = doc.createElement('dialog');
  anonDlg.setAttribute('aria-label', 'Quick Notice');
  doc.body.append(anonDlg);
  let capturedOpts = null;
  ensureFloatingDialog(anonDlg, { doc, register: (_el, opts) => { capturedOpts = opts; return { ok: true }; } });
  assert.equal(capturedOpts.label, 'Quick Notice');
  assert.equal(capturedOpts.key, 'notecomplete-dlg-quick-notice');
  assert.equal(anonDlg.children[0].querySelector('h2').textContent, 'Quick Notice');
});

test('ensureFloatingDialog skips data-modal="native" dialogs (#paletteDialog, #imageViewer)', () => {
  const { doc } = createMockDom();
  for (const id of ['paletteDialog', 'imageViewer']) {
    const dlg = doc.createElement('dialog');
    dlg.id = id;
    dlg.setAttribute('data-modal', 'native');
    doc.body.append(dlg);
    let registered = false;
    const res = ensureFloatingDialog(dlg, { doc, register: () => { registered = true; return {}; } });
    assert.equal(res, null);
    assert.equal(registered, false);
    assert.equal(dlg.dataset.window, undefined);
    assert.equal(dlg.classList.contains('floating'), false);
    assert.equal(dlg.querySelector('.float-head'), null);
  }
});

test('ensureFloatingDialog is idempotent and does not duplicate .float-head or close buttons', () => {
  const { doc } = createMockDom();
  const dlg = doc.createElement('dialog');
  dlg.id = 'idemDialog';
  const h2 = doc.createElement('h2');
  h2.textContent = 'Idempotent';
  dlg.append(h2);
  doc.body.append(dlg);

  let registerCount = 0;
  const register = () => { registerCount++; return { id: registerCount }; };

  const first = ensureFloatingDialog(dlg, { doc, register });
  const second = ensureFloatingDialog(dlg, { doc, register });
  assert.equal(first, second);
  assert.equal(registerCount, 1);
  assert.equal(dlg.querySelectorAll('.float-head').length, 1);
  assert.equal(dlg.querySelectorAll('.float-close').length, 1);

  // Also test a dialog that already ships with .float-head
  const preDlg = doc.createElement('dialog');
  preDlg.id = 'preBuiltDialog';
  const preHead = doc.createElement('div');
  preHead.className = 'float-head';
  const preH2 = doc.createElement('h2');
  preH2.textContent = 'Prebuilt';
  const preClose = doc.createElement('button');
  preClose.setAttribute('aria-label', 'Close');
  preHead.append(preH2, preClose);
  preDlg.append(preHead);
  doc.body.append(preDlg);

  let preReg = 0;
  ensureFloatingDialog(preDlg, { doc, register: (_el, opts) => { preReg++; assert.equal(opts.head, preHead); assert.equal(opts.close, preClose); return {}; } });
  ensureFloatingDialog(preDlg, { doc, register: () => { preReg++; return {}; } });
  assert.equal(preReg, 1);
  assert.equal(preDlg.querySelectorAll('.float-head').length, 1);
  assert.equal(preHead.children.length, 2);
});

test('installModalDialogs auto-upgrades non-native dialogs on showModal, skips native modals, and supports Escape', async () => {
  const { doc } = createMockDom();
  const registered = [];
  installModalDialogs({
    doc,
    floatingOptions: {
      register(el, opts) {
        registered.push({ el, opts });
        return { place() {} };
      },
    },
  });

  // Nested dialog inside a header gets upgraded and reparented to body
  const header = doc.createElement('header');
  const dlg = doc.createElement('dialog');
  dlg.id = 'exportDialog';
  const h2 = doc.createElement('h2');
  h2.textContent = 'Export';
  dlg.append(h2);
  header.append(dlg);
  doc.body.append(header);

  dlg.showModal();
  assert.equal(registered.length, 1);
  assert.equal(dlg.open, true);
  assert.equal(dlg.showCalls, 1);
  assert.equal(dlg.nativeShowCalls, 0);
  assert.equal(dlg.parentElement, doc.body);

  // Native modal is NOT upgraded
  const nativeDlg = doc.createElement('dialog');
  nativeDlg.id = 'paletteDialog';
  nativeDlg.setAttribute('data-modal', 'native');
  doc.body.append(nativeDlg);
  nativeDlg.showModal();
  assert.equal(registered.length, 1);
  assert.equal(nativeDlg.nativeShowCalls, 1);
  assert.equal(nativeDlg.dataset.window, undefined);

  // Escape closes the open floating dialog via cancelable cancel event
  let cancelSeen = false;
  dlg.addEventListener('cancel', () => { cancelSeen = true; });
  doc.dispatchKeydown({ key: 'Escape', isComposing: false, defaultPrevented: false, target: dlg });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(cancelSeen, true);
  assert.equal(dlg.open, false);
});

test('Open folder and skipRecent are wired across index.html, app.js, preload.cjs, and main.js', () => {
  const indexHtml = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const preloadCjs = readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8');
  const mainJs = readFileSync(new URL('../desktop/main.js', import.meta.url), 'utf8');

  // File menu exposes Open folder… and Browse folder (no Recent)…
  assert.match(indexHtml, /id="fileOpenFolder"[^>]*>Open folder…<\/button>/);
  assert.match(indexHtml, /id="fileBrowseFolderNoRecent"[^>]*>Browse folder \(no Recent\)…<\/button>/);
  assert.match(indexHtml, /id="openFolderSkipRecent"[^>]*type="checkbox"/);
  assert.match(indexHtml, /id="folderInput"[^>]*webkitdirectory/);

  // app.js supports skipRecent in openedLocal, transientFolders, openFolderFlow, and web fallbacks
  assert.match(appJs, /async function openedLocal\(path, name, file, \{ skipRecent = false \} = \{\}\)/);
  assert.match(appJs, /const transientFolders = new Map\(\);/);
  assert.match(appJs, /async function openFolderFlow\(\{ skipRecent = false \} = \{\}\)/);
  assert.match(appJs, /window\.notecompleteFiles\.openFolder\(\{ skipRecent \}\)/);
  assert.match(appJs, /typeof window\.showDirectoryPicker === "function"/);
  assert.match(appJs, /\$\("fileOpenFolder"\)\.onclick = \(\) => openFolderFlow\(\{ skipRecent: false \}\)/);
  assert.match(appJs, /\$\("fileBrowseFolderNoRecent"\)\.onclick = \(\) => openFolderFlow\(\{ skipRecent: true \}\)/);

  // Desktop IPC passes options/skipRecent through preload -> main
  assert.match(preloadCjs, /openFolder:\s*\(options\)\s*=>\s*ipcRenderer\.invoke\('files:open-folder',\s*options\)/);
  assert.match(mainJs, /ipcMain\.handle\('files:open-folder',\s*guarded\(async \(event, options\)/);
  assert.match(mainJs, /const skipRecent = options\?\.skipRecent === true;/);
});
