import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  joinWordsSmart,
  cleanLineBreaks,
  preprocessGrabCrop,
  formatTextStats,
  buildGrabCopyPanel,
} from './grab-ocr.js';
import { recognizeGrabRegion } from './ocr.js';

function makeDomEnv() {
  function makeEl(tag = 'div') {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      type: '',
      value: '',
      textContent: '',
      placeholder: '',
      title: '',
      rows: 0,
      spellcheck: false,
      hidden: false,
      disabled: false,
      selectionStart: 0,
      selectionEnd: 0,
      dataset: {},
      style: {},
      children: [],
      parentNode: null,
      isConnected: true,
      focused: false,
      get className() { return [...classes].join(' '); },
      set className(val) {
        classes.clear();
        for (const c of String(val || '').split(/\s+/).filter(Boolean)) classes.add(c);
      },
      classList: {
        add: (...c) => c.forEach(x => classes.add(x)),
        remove: (...c) => c.forEach(x => classes.delete(x)),
        toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
        contains: c => classes.has(c),
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.get(k) ?? null,
      append(...nodes) {
        for (const n of nodes) {
          if (n && typeof n === 'object') n.parentNode = el;
          el.children.push(n);
        }
      },
      replaceChildren(...nodes) {
        el.children = [];
        el.append(...nodes);
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, event = {}) {
        const ev = {
          type,
          preventDefault() { ev.defaultPrevented = true; },
          stopPropagation() { ev.propagationStopped = true; },
          ...event,
        };
        for (const fn of listeners.get(type) || []) fn(ev);
        return ev;
      },
      focus() { el.focused = true; },
      querySelector(sel) {
        const walk = node => {
          for (const ch of node.children || []) {
            if (!ch || typeof ch !== 'object') continue;
            if (
              (sel.startsWith('.') && ch.classList?.contains(sel.slice(1))) ||
              (sel.startsWith('[data-action="') && ch.dataset?.action === sel.slice(14, -2)) ||
              ch.tagName?.toLowerCase() === sel.toLowerCase()
            ) return ch;
            const nested = walk(ch);
            if (nested) return nested;
          }
          return null;
        };
        return walk(el);
      },
    };
    return el;
  }

  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: tag => makeEl(tag),
  };
  return {
    makeEl,
    restore() { globalThis.document = prevDoc; },
  };
}

test('joinWordsSmart joins CJK without spurious spaces and preserves Latin word spacing and reading order', () => {
  const cjk = [
    { text: '世', box: [40, 10, 12, 14] },
    { text: '你', box: [10, 10, 12, 14] },
    { text: '，', box: [32, 10, 8, 14] },
    { text: '好', box: [22, 11, 12, 14] },
    { text: '界', box: [52, 10, 12, 14] },
    { text: '！', box: [64, 10, 8, 14] },
  ];
  assert.equal(joinWordsSmart(cjk), '你好，世界！');

  const mixedTwoLines = [
    { text: 'world', x: 55, y: 15, h: 12 },
    { text: 'Hello', x: 10, y: 14, h: 12 },
    { text: '第', x: 10, y: 38, h: 14 },
    { text: '3', x: 25, y: 39, h: 14 },
    { text: '章', x: 38, y: 38, h: 14 },
  ];
  assert.equal(joinWordsSmart(mixedTwoLines), 'Hello world\n第 3 章');
});

test('joinWordsSmart keeps slightly tilted handwriting and subscripts on the same line', () => {
  const tilted = [
    { text: 'x', box: [10, 20, 10, 14] },
    { text: '2', box: [22, 26, 8, 10] },
    { text: '+', box: [36, 22, 10, 14] },
    { text: 'y', box: [52, 24, 10, 14] },
    { text: 'next', box: [10, 56, 24, 14] },
    { text: 'line', box: [40, 58, 24, 14] },
  ];
  assert.equal(joinWordsSmart(tilted), 'x 2 + y\nnext line');
});

test('cleanLineBreaks joins soft wraps, fixes hyphenation, preserves paragraphs, CJK, and lists', () => {
  const raw = 'This is a recog-\nnition test across\ntwo lines.\n\n中文第一行\n第二行\n\n- item one\n- item two';
  assert.equal(
    cleanLineBreaks(raw),
    'This is a recognition test across two lines.\n\n中文第一行第二行\n\n- item one\n- item two',
  );
});

test('preprocessGrabCrop stretches low-contrast ink, inverts dark themes, and leaves blank crops clean', () => {
  // Low-contrast pencil on gray paper: background 210, ink 140
  const w = 40, h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = i < 40 ? 140 : 210;
    rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255;
  }
  const copy = new Uint8ClampedArray(rgba);
  const prep = preprocessGrabCrop(rgba, w, h);
  assert.deepEqual(rgba, copy, 'input rgba is not mutated');
  assert.equal(prep.inverted, false);
  assert.equal(prep.upscale, 2);
  assert.equal(prep.padding, 24);
  assert.equal(prep.data[0], 0, 'ink stretched to black');
  assert.equal(prep.data[(w * h - 1) * 4], 255, 'background stretched to white');

  // Dark theme: dark background 25, light text 220
  const dark = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = i < 40 ? 220 : 25;
    dark[i * 4] = v; dark[i * 4 + 1] = v; dark[i * 4 + 2] = v; dark[i * 4 + 3] = 255;
  }
  const darkPrep = preprocessGrabCrop(dark, w, h);
  assert.equal(darkPrep.inverted, true);
  assert.equal(darkPrep.data[0], 0, 'light text inverted to dark ink');
  assert.equal(darkPrep.data[(w * h - 1) * 4], 255, 'dark background inverted to white');

  // Uniform blank crop: no noise amplification
  const blank = new Uint8ClampedArray(w * h * 4).fill(245);
  for (let i = 3; i < blank.length; i += 4) blank[i] = 255;
  const blankPrep = preprocessGrabCrop(blank, w, h);
  assert.equal(blankPrep.contrastSpan, 0);
  assert.equal(blankPrep.data[0], 245);

  // Large crop should not upscale
  const large = new Uint8ClampedArray(300 * 240 * 4).fill(255);
  const largePrep = preprocessGrabCrop(large, 300, 240);
  assert.equal(largePrep.upscale, 1);
});

test('formatTextStats reports accurate counts for Latin, CJK, mixed, and empty text', () => {
  assert.equal(formatTextStats(''), '0 words');
  assert.equal(formatTextStats('Hello'), '1 word');
  assert.equal(formatTextStats('Hello world from OCR'), '4 words');
  assert.equal(formatTextStats('你'), '1 char');
  assert.equal(formatTextStats('你好，世界！'), '4 chars');
  assert.equal(formatTextStats('Read 第3章 notes'), '3 words · 2 chars');
});

test('buildGrabCopyPanel supports editing, selective copy, clean breaks, auto-scan, and keyboard shortcuts', async () => {
  const env = makeDomEnv();
  try {
    const root = env.makeEl('section');
    const copied = [];
    const changes = [];
    let closed = 0;
    let scanCalls = 0;

    const ctrl = buildGrabCopyPanel(root, {
      initialText: 'First line\nsecond line',
      source: 'PDF text',
      copyText: async txt => { copied.push(txt); },
      onChange: txt => { changes.push(txt); },
      close: () => { closed++; },
      scanRegion: async () => {
        scanCalls++;
        return { text: 'Scanned handwriting', source: 'Region OCR' };
      },
    });

    const badge = root.querySelector('.grab-ocr-badge');
    const stats = root.querySelector('.grab-ocr-stats');
    const textarea = root.querySelector('textarea');
    const copyBtn = root.querySelector('[data-action="copy"]');
    const scanBtn = root.querySelector('[data-action="scan"]');
    const cleanBtn = root.querySelector('[data-action="clean"]');

    assert.equal(badge.textContent, 'PDF text');
    assert.equal(stats.textContent, '4 words');
    assert.equal(copyBtn.textContent, 'Copy');
    assert.equal(scanBtn.textContent, 'Re-scan');

    // Highlight substring -> copies only selection
    textarea.selectionStart = 0;
    textarea.selectionEnd = 5;
    textarea.dispatch('select');
    assert.equal(copyBtn.textContent, 'Copy selection');
    copyBtn.dispatch('click');
    await Promise.resolve();
    assert.deepEqual(copied, ['First']);

    // Toggle clean breaks on and off
    cleanBtn.dispatch('click');
    assert.equal(textarea.value, 'First line second line');
    assert.equal(cleanBtn.getAttribute('aria-pressed'), 'true');
    cleanBtn.dispatch('click');
    assert.equal(textarea.value, 'First line\nsecond line');
    assert.equal(cleanBtn.getAttribute('aria-pressed'), 'false');

    // Re-scan updates text and source badge
    scanBtn.dispatch('click');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(scanCalls, 1);
    assert.equal(textarea.value, 'Scanned handwriting');
    assert.equal(badge.textContent, 'Region OCR');
    assert.equal(changes.at(-1), 'Scanned handwriting');

    // Ctrl+Enter copies full text & closes
    textarea.selectionStart = 0;
    textarea.selectionEnd = 0;
    root.dispatch('keydown', { key: 'Enter', ctrlKey: true });
    await Promise.resolve();
    assert.equal(copied.at(-1), 'Scanned handwriting');
    assert.equal(closed, 1);

    // Escape closes
    root.dispatch('keydown', { key: 'Escape' });
    assert.equal(closed, 2);

    ctrl.destroy();

    // Auto-scan when empty
    const root2 = env.makeEl('section');
    let autoScanned = 0;
    const ctrl2 = buildGrabCopyPanel(root2, {
      initialText: '',
      autoScan: true,
      scanRegion: async onProgress => {
        autoScanned++;
        onProgress({ progress: 0.5 });
        return { text: '你好世界', source: 'Region OCR' };
      },
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(autoScanned, 1);
    assert.equal(root2.querySelector('textarea').value, '你好世界');
    assert.equal(root2.querySelector('.grab-ocr-stats').textContent, '4 chars');
    ctrl2.destroy();
  } finally {
    env.restore();
  }
});

test('recognizeGrabRegion preprocesses with padding and falls back from PSM 6 to PSM 11 when empty', async () => {
  const prevDoc = globalThis.document;
  const createdCanvases = [];
  function makeCanvas(w = 0, h = 0) {
    const c = {
      width: w,
      height: h,
      _data: new Uint8ClampedArray(w * h * 4).fill(255),
      getContext() {
        return {
          fillStyle: '',
          imageSmoothingEnabled: false,
          imageSmoothingQuality: 'low',
          getImageData: () => ({ data: c._data }),
          createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4) }),
          putImageData: () => {},
          fillRect: () => {},
          drawImage: () => {},
        };
      },
    };
    createdCanvases.push(c);
    return c;
  }
  globalThis.document = { createElement: () => makeCanvas() };
  try {
    const src = makeCanvas(50, 30);
    // Add dark ink pixels so contrast stretch runs
    for (let i = 0; i < 60; i++) {
      src._data[i * 4] = 20; src._data[i * 4 + 1] = 20; src._data[i * 4 + 2] = 20; src._data[i * 4 + 3] = 255;
    }

    const modes = [];
    const mockWorker = {
      async setParameters({ tessedit_pageseg_mode }) { modes.push(tessedit_pageseg_mode); },
      async recognize() {
        if (modes.at(-1) === '6') return { data: { text: '', blocks: [], confidence: 0 } };
        return {
          data: {
            text: '你 好',
            confidence: 88,
            blocks: [{
              paragraphs: [{
                lines: [{
                  words: [
                    { text: '你', confidence: 90, bbox: { x0: 24, y0: 24, x1: 44, y1: 54 } },
                    { text: '好', confidence: 86, bbox: { x0: 46, y0: 24, x1: 66, y1: 54 } },
                  ],
                }],
              }],
            }],
          },
        };
      },
    };

    const res = await recognizeGrabRegion(src, { langs: 'chi_sim,eng', worker: mockWorker });
    assert.deepEqual(modes, ['6', '11']);
    assert.equal(res.text, '你好');
    assert.equal(res.confidence, 88);
    assert.equal(res.words.length, 2);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('reader integration wires #grabCopyPanel, mutual exclusivity with #grabZhPanel, and #grabCopyImage words fallback', () => {
  const indexHtml = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const styleCss = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const findJs = readFileSync(new URL('./find.js', import.meta.url), 'utf8');

  assert.match(indexHtml, /id="grabCopy"[^>]*aria-controls="grabCopyPanel"/);
  assert.match(styleCss, /\.grab-menu \.grab-ocr-panel/);
  assert.match(styleCss, /\.grab-menu\.zh-up \.grab-ocr-panel/);
  assert.match(findJs, /joinWordsSmart/);
  assert.match(appJs, /async function openGrabCopyPanel\(target\)/);
  assert.match(appJs, /buildGrabCopyPanel/);
  assert.match(appJs, /recognizeGrabRegion/);
  assert.match(appJs, /if \(grabbed\.copyPanel\) grabbed\.copyPanel\.hidden = true;/);
  assert.match(appJs, /if \(typeof target\.text !== "string" && target\.words\)/);
});
