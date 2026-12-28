import test from 'node:test';
import assert from 'node:assert/strict';
import {
  textAdvance,
  cssFont,
  textBoxSize,
  wrapText,
  hexColor,
  rgbaOf,
  textPayload,
  boxText,
  hideText,
  holdInk,
  letGo,
  keepHeld,
  textBoxController,
} from './text-box.js';

test('text metrics, wrapping, colours and payloads match the core contract', () => {
  const style = { font: 'Helvetica', size: 16, bold: true, italic: false, rgba: [0.12, 0.14, 0.16, 1] };
  assert.equal(textAdvance(16), 27.2);
  assert.match(cssFont(style), /^700 16px Helvetica/);
  const [w, h] = textBoxSize('hello\nworld!', style, (line) => line.length * 8);
  assert.equal(w, 48 + 12);
  assert.equal(h, Math.ceil(8 + 2 * 27.2));

  const wrapped = wrapText('one two three four', style, 60, (line) => line.length * 8);
  assert.equal(wrapped, 'one two\nthree\nfour');

  const hex = hexColor([1, 0, 0.5, 1]);
  assert.equal(hex, '#ff0080');
  const rgba = rgbaOf('#ff0080');
  assert.equal(rgba[0], 1);
  assert.equal(rgba[1], 0);
  assert.ok(Math.abs(rgba[2] - 128 / 255) < 0.01);
  assert.equal(rgba[3], 1);

  assert.deepEqual(textPayload('hi', { ...style, math: true }), {
    text: 'hi',
    font_size: 16,
    rgba: style.rgba,
    bold: true,
    italic: false,
    font: 'Helvetica',
    math: true,
  });
  assert.equal(boxText({ runs: [{ text: 'hel\u200blo ' }, { text: 'world' }] }), 'hello world');
});

test('holdInk, letGo and keepHeld manage pending ink and text placeholders across renders', () => {
  const itemEl = {
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
  };
  const makeNode = (name) => ({
    name,
    removed: false,
    parentNode: null,
    classList: { added: [], add(c) { this.added.push(c); } },
    remove() { this.removed = true; },
  });
  const overlay = {
    children: [],
    append(el) { el.parentNode = this; this.children.push(el); },
  };
  const pageEl = {
    children: [],
    append(el) { el.parentNode = this; this.children.push(el); },
  };
  const p = {
    el: pageEl,
    overlay,
    render: { querySelector: (sel) => (sel === '[data-item="42"]' ? itemEl : null) },
    held: [],
  };

  hideText(p, 42, true);
  assert.equal(itemEl.attrs.visibility, 'hidden');
  hideText(p, 42, false);
  assert.equal(itemEl.attrs.visibility, undefined);

  const stroke = makeNode('stroke');
  const heldStroke = holdInk(p, stroke);
  assert.deepEqual(stroke.classList.added, ['pending-ink']);
  assert.equal(p.held.length, 1);

  letGo(heldStroke);
  assert.equal(stroke.removed, true);
  assert.equal(p.held.length, 0);

  const stroke2 = makeNode('stroke2');
  const held2 = holdInk(p, stroke2);
  held2.revision = 5;
  keepHeld(p, 4, true);
  assert.equal(p.held.length, 1);
  keepHeld(p, 5, true);
  assert.equal(p.held.length, 0);
  assert.equal(stroke2.removed, true);
});

test('textBoxController opens, formats, commits and discards a text box', async () => {
  globalThis.Option = class Option {
    constructor(text, value) { this.text = text; this.value = value; }
  };
  globalThis.requestAnimationFrame = (fn) => fn();

  const makeEl = (tag = 'div') => ({
    tag,
    value: '',
    hidden: false,
    style: { setProperty() {} },
    dataset: {},
    attrs: {},
    children: [],
    options: [],
    listeners: {},
    classList: {
      classes: new Set(),
      add(c) { this.classes.add(c); },
      remove(c) { this.classes.delete(c); },
      toggle(c, on) { if (on ?? !this.classes.has(c)) { this.classes.add(c); return true; } this.classes.delete(c); return false; },
      contains(c) { return this.classes.has(c); },
    },
    add(opt) { this.options.push(opt); },
    append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } },
    remove() { this.removed = true; },
    focus() {},
    blur() {},
    contains() { return false; },
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { this.listeners[type] = fn; },
    getBoundingClientRect() { return { left: 10, right: 110, top: 10, bottom: 40, width: 100, height: 30 }; },
  });

  const els = new Map();
  for (const id of ['textSize', 'textSwatches', 'textFormat', 'toolOptions', 'viewport', 'textFont', 'textWrap', 'textBold', 'textItalic', 'textMath', 'textColor', 'textFormatDock', 'pages']) {
    els.set(id, makeEl(id));
  }
  const fakeDoc = {
    body: makeEl('body'),
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        return { getContext: () => ({ font: '', measureText: (s) => ({ width: s.length * 8 }) }) };
      }
      return makeEl(tag);
    },
    querySelector() { return { click() {} }; },
    querySelectorAll() { return []; },
  };
  globalThis.document = fakeDoc;

  const actions = [];
  const statuses = [];
  const p = {
    index: 0,
    size: [600, 800],
    view: { texts: [] },
    el: Object.assign(makeEl('page'), { clientWidth: 600 }),
    render: { querySelector: () => null },
  };

  const controller = textBoxController({
    call: async () => null,
    action: async (op, args, hold) => { actions.push({ op, args, hold }); },
    status: (msg) => { statuses.push(msg); },
    selection: { item: null, clear() {}, async selectId() {} },
    swatches: ['#1f2328', '#246bce'],
    getDoc: () => ({ edit_count: 1, layers: [{ id: 0, visible: true, locked: false }] }),
    getActiveLayer: () => 0,
    getTool: () => 'text',
    getPanels: () => [p],
    getPage: () => 0,
    $: (id) => els.get(id),
    doc: fakeDoc,
  });

  await controller.open(p, [100, 120]);
  assert.equal(controller.active, true);
  const area = p.el.children.find((c) => c.className === 'text-editor');
  assert.ok(area);
  area.value = 'Hello note';
  els.get('textBold').onclick();

  await controller.commit();
  assert.equal(controller.active, false);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].op, 'image');
  assert.equal(actions[0].args.image.text.text, 'Hello note');
  assert.equal(actions[0].args.image.text.bold, true);
  await controller.open(p, [100, 120]);
  const editor = p.el.children.findLast(c => c.className === 'text-editor');
  const handle = p.el.children.findLast(c => c.className === 'text-width-handle');
  const initialWidth = editor.style.width;
  const font = editor.style.font;
  editor.value = 'Texto con un párrafo largo para comprobar el ajuste.\nSegundo párrafo.';
  editor.oninput();
  assert.equal(editor.style.width, initialWidth);
  assert.equal(editor.style.font, font);
  handle.onkeydown({key: 'ArrowRight', shiftKey: true, preventDefault() {}, stopPropagation() {}});
  const wider = parseFloat(initialWidth) + 10;
  assert.equal(parseFloat(editor.style.width), wider);
  els.get('textWrap').onclick();
  assert.equal(editor.wrap, 'off');
  assert.ok(parseFloat(editor.style.width) > wider);
  els.get('textWrap').onclick();
  assert.equal(parseFloat(editor.style.width), wider);
  await controller.commit();
  const saved = actions.at(-1).args.image;
  assert.equal(saved.bounds[2], wider);
  assert.equal(saved.text.layout.source, editor.value);
  assert.ok(saved.text.text.split('\n').length > 2);
  await controller.open(p, [100, 120], { id: 'test', bounds: saved.bounds, layout: saved.text.layout,
    runs: [{text: saved.text.text, font_size: 16, rgba: [0,0,0,1]}] });
  const reopened = p.el.children.findLast(c => c.className === 'text-editor');
  assert.equal(reopened.value, editor.value);
  els.get('textWrap').onclick();
  await controller.commit();
  assert.equal(actions.at(-1).args.text.layout.wrap, false);
  assert.equal(actions.at(-1).args.text.text, editor.value);

});

test('textBoxSize handles very large text boxes without stack overflow', () => {
  const big = Array.from({ length: 75000 }, (_, i) => `line ${i}`).join('\n');
  const [w, h] = textBoxSize(big, { size: 16 }, (line) => line.length * 8);
  assert.ok(w > 0 && h > 0);
});

test('Chinese wraps between characters, never before closing punctuation', async () => {
  const { wrapText, wrapPieces } = await import('./text-box.js');
  assert.deepEqual(wrapPieces('我不知道。'), ['我', '不', '知', '道。']);
  assert.deepEqual(wrapPieces('「你好」'), ['「你', '好」']);
  assert.equal(wrapText('我不知道银行在哪里，你呢？ hello', { size: 16 }, 40, (l) => [...l].length * 10), '我不知道\n银行在哪\n里，你\n呢？\nhello');
});

test('isLightInk and styleField ensure high contrast in dark themes and light inks', async () => {
  const { isLightInk } = await import('./text-box.js');
  const { styleField } = await import('./math-field.js');
  assert.equal(isLightInk([0.12, 0.14, 0.16, 1]), false);
  assert.equal(isLightInk([0.98, 0.98, 0.98, 1]), true);
  assert.equal(isLightInk([1, 1, 1, 0]), false);

  const props = new Map();
  const mf = { style: { setProperty: (k, v) => props.set(k, v) } };
  styleField(mf, { size: 20, rgba: [0.1, 0.2, 0.3, 1] });
  assert.equal(mf.style.fontSize, '20px');
  assert.equal(props.get('--text-color'), 'rgba(26,51,77,1)');
  assert.equal(props.get('--smart-fence-color'), 'rgba(26,51,77,1)');
  assert.equal(props.get('--placeholder-color'), 'rgba(26,51,77,1)');
});

test('textBoxController docks format bar for Text tool and keeps Tab inside the box', async () => {
  globalThis.Option = class Option { constructor(text, value) { this.text = text; this.value = value; } };
  globalThis.requestAnimationFrame = (fn) => fn();
  globalThis.cancelAnimationFrame = () => {};
  const makeEl = (tag = 'div') => ({
    tag, value: '', hidden: true, style: { setProperty() {} }, dataset: {}, attrs: {}, children: [], options: [], listeners: {},
    classList: { classes: new Set(), add(c) { this.classes.add(c); }, remove(c) { this.classes.delete(c); }, toggle(c, on) { if (on ?? !this.classes.has(c)) { this.classes.add(c); return true; } this.classes.delete(c); return false; }, contains(c) { return this.classes.has(c); } },
    add(o) { this.options.push(o); },
    append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } },
    remove() {}, focus() {}, blur() {}, contains() { return false; },
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    querySelectorAll() { return []; }, addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    setRangeText(txt, start, end) { this.value = this.value.slice(0, start) + txt + this.value.slice(end); },
    getBoundingClientRect() { return { left: 10, right: 110, top: 10, bottom: 40, width: 100, height: 30 }; },
  });
  const els = new Map();
  for (const id of ['textSize', 'textSwatches', 'textFormat', 'toolOptions', 'viewport', 'textFont', 'textBold', 'textItalic', 'textMath', 'textColor', 'textFormatDock', 'pages']) {
    els.set(id, makeEl(id));
  }
  const fakeDoc = {
    body: makeEl('body'), activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') return { getContext: () => ({ font: '', measureText: (s) => ({ width: s.length * 8 }) }) };
      return makeEl(tag);
    },
    querySelector() { return { click() {} }; }, querySelectorAll() { return []; },
  };
  globalThis.document = fakeDoc;
  let tool = 'text';
  const p = { index: 0, size: [600, 800], view: { texts: [] }, el: Object.assign(makeEl('page'), { clientWidth: 600 }), render: { querySelector: () => null } };
  const controller = textBoxController({
    call: async () => null, action: async () => {}, status: () => {}, selection: { item: null, clear() {}, async selectId() {} },
    swatches: ['#1f2328'], getDoc: () => ({ edit_count: 1, layers: [{ id: 0, visible: true, locked: false }] }),
    getActiveLayer: () => 0, getTool: () => tool, getPanels: () => [p], getPage: () => 0, $: (id) => els.get(id), doc: fakeDoc,
  });

  controller.syncFormat({ quiet: true });
  assert.equal(els.get('textFormat').hidden, false);
  assert.equal(els.get('textFormat').parentElement, els.get('toolOptions'));

  await controller.open(p, [100, 120]);
  const area = p.el.children.find((c) => c.className === 'text-editor');
  const drag = p.el.children.find((c) => c.className === 'text-drag');
  assert.ok(drag, 'drag handle is mounted');
  area.value = 'abc';
  area.selectionStart = area.selectionEnd = 3;
  let prevented = false;
  for (const fn of area.listeners.keydown || []) fn({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
  assert.equal(area.value, 'abc  ');
  await controller.close();
});

test('lineHeightRatioOf, truncateTextToBox, and fitTextStyleToBox handle line spacing, truncation, and fitting', async () => {
  const { lineHeightRatioOf, truncateTextToBox, fitTextStyleToBox } = await import('./text-box.js');
  assert.equal(lineHeightRatioOf({ size: 16 }), '');
  assert.equal(lineHeightRatioOf({ size: 16, lineHeight: 24 }), '1.5');
  assert.equal(lineHeightRatioOf({ size: 20, lineHeight: 23 }), '1.15');

  const measure = (line, st = { size: 16 }) => line.length * (st.size * 0.5);
  const longText = 'Esta es una frase bastante larga que no cabe en una caja pequena de una sola linea.';
  const truncated = truncateTextToBox(longText, { size: 16, wrap: true }, 120, 40, (l) => measure(l, { size: 16 }));
  assert.ok(truncated.endsWith('…'));
  assert.ok(truncated.length < longText.length);

  const fitted = fitTextStyleToBox(longText, { size: 24, lineHeight: 36, wrap: true }, 140, 80, measure);
  assert.ok(fitted.size < 24);
  assert.ok(fitted.size >= 4);
  assert.ok(Math.abs(fitted.lineHeight / fitted.size - 1.5) < 0.05);
});
