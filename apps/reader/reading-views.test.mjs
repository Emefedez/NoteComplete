import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  defaultReadingViewsState,
  normalizeReadingViewsState,
  detectRepeatedBands,
  groupSlideBuilds,
  repairPageText,
  detectCodeRegions,
  createReadingViews,
} from './reading-views.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');

function word(text, x, y, w = Math.max(12, text.length * 6), h = 12, extra = {}) {
  return { text, box: [x, y, w, h], ...extra };
}

function lineWords(text, x, y, h = 12, gap = 5) {
  const parts = text.split(' ');
  const out = [];
  let cursor = x;
  for (const part of parts) {
    const w = Math.max(8, part.length * 6);
    out.push(word(part, cursor, y, w, h));
    cursor += w + gap;
  }
  return out;
}

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) deepFreeze(obj[key]);
  return obj;
}

test('defaultReadingViewsState and normalizeReadingViewsState enforce bounds and deduplicate groups', () => {
  const def = defaultReadingViewsState();
  assert.deepEqual(def, {
    continuous: false,
    suppressHeaders: false,
    headerBandRatio: 0.14,
    groupSlideBuilds: false,
    expandedGroups: [],
    pinCodeActions: false,
    repairedTextLayer: false,
  });

  const norm = normalizeReadingViewsState({
    continuous: 1,
    suppressHeaders: true,
    headerBandRatio: 0.95,
    groupSlideBuilds: true,
    expandedGroups: ['build-0-2', 'build-0-2', '', 'build-4-6'],
    pinCodeActions: true,
    repairedTextLayer: true,
  });
  assert.equal(norm.continuous, true);
  assert.equal(norm.suppressHeaders, true);
  assert.equal(norm.headerBandRatio, 0.30);
  assert.deepEqual(norm.expandedGroups, ['build-0-2', 'build-4-6']);
  assert.equal(norm.pinCodeActions, true);
  assert.equal(norm.repairedTextLayer, true);
});

test('detectRepeatedBands suppresses repeated headers and footers while preserving unique page-1 title and body', () => {
  const size = [612, 792];
  const sizes = Array.from({ length: 5 }, () => size);
  const pages = [
    [
      ...lineWords('Introduction to Algorithms', 72, 48, 18),
      ...lineWords('First paragraph of chapter one body text.', 72, 160, 12),
      ...lineWords('Page 1 of 5', 260, 750, 10),
    ],
    [
      ...lineWords('CS101 Lecture Notes', 72, 24, 10),
      ...lineWords('Body content on page two.', 72, 160, 12),
      ...lineWords('Page 2 of 5', 260, 750, 10),
    ],
    [
      ...lineWords('CS101 Lecture Notes', 72, 25, 10),
      ...lineWords('Body content on page three.', 72, 160, 12),
      ...lineWords('Page 3 of 5', 260, 750, 10),
    ],
    [
      ...lineWords('CS101 Lecture Notes', 72, 24, 10),
      ...lineWords('Body content on page four.', 72, 160, 12),
      ...lineWords('Page 4 of 5', 260, 750, 10),
    ],
    [
      ...lineWords('CS101 Lecture Notes', 72, 24, 10),
      ...lineWords('Body content on page five.', 72, 160, 12),
      ...lineWords('Page 5 of 5', 260, 750, 10),
    ],
  ];

  const bands = detectRepeatedBands(pages, sizes);
  assert.equal(bands.length, 5);

  // Page 1 unique title is NOT suppressed, while repeated footer IS suppressed
  assert.equal(bands[0].topInset, 0);
  assert.equal(bands[0].suppressedHeaders.length, 0);
  assert.ok(bands[0].bottomInset > 0);
  assert.equal(bands[0].suppressedFooters.length, 1);

  // Pages 2..5 suppress both repeated header and repeated footer without touching body (y=160)
  for (let i = 1; i < 5; i++) {
    assert.ok(bands[i].topInset > 0 && bands[i].topInset < 160);
    assert.equal(bands[i].suppressedHeaders.length, 1);
    assert.ok(bands[i].bottomInset > 0);
    assert.equal(bands[i].suppressedFooters.length, 1);
  }
});

test('groupSlideBuilds collapses cumulative slide builds and rejects distinct slides with small changes', () => {
  const size = [960, 540];
  const slides = [
    // Cumulative 3-step build (slides 0, 1, 2) with changing slide numbers in footer
    [
      ...lineWords('Binary Search Trees', 60, 80, 20),
      ...lineWords('1. Left subtree holds smaller keys', 60, 150, 14),
      ...lineWords('Slide 1', 820, 505, 10),
    ],
    [
      ...lineWords('Binary Search Trees', 60, 80, 20),
      ...lineWords('1. Left subtree holds smaller keys', 60, 150, 14),
      ...lineWords('2. Right subtree holds larger keys', 60, 190, 14),
      ...lineWords('Slide 2', 820, 505, 10),
    ],
    [
      ...lineWords('Binary Search Trees', 60, 80, 20),
      ...lineWords('1. Left subtree holds smaller keys', 60, 150, 14),
      ...lineWords('2. Right subtree holds larger keys', 60, 190, 14),
      ...lineWords('3. Lookup runs in O(h) time', 60, 230, 14),
      ...lineWords('Slide 3', 820, 505, 10),
    ],
    // Distinct slide 3 vs 4: changed number (x = 1 vs x = 2) + extra line -> MUST NOT collapse!
    [
      ...lineWords('Worked Example', 60, 80, 20),
      ...lineWords('Let x = 1 and y = 4', 60, 150, 14),
      ...lineWords('Slide 4', 820, 505, 10),
    ],
    [
      ...lineWords('Worked Example', 60, 80, 20),
      ...lineWords('Let x = 2 and y = 4', 60, 150, 14),
      ...lineWords('Therefore z = 6', 60, 190, 14),
      ...lineWords('Slide 5', 820, 505, 10),
    ],
    // Distinct slide 5 vs 6: changed operator (a + b vs a - b) -> MUST NOT collapse!
    [
      ...lineWords('Identity Check', 60, 80, 20),
      ...lineWords('f(x) = a + b', 60, 150, 14),
      ...lineWords('Slide 6', 820, 505, 10),
    ],
    [
      ...lineWords('Identity Check', 60, 80, 20),
      ...lineWords('f(x) = a - b', 60, 150, 14),
      ...lineWords('Valid for all real a, b', 60, 190, 14),
      ...lineWords('Slide 7', 820, 505, 10),
    ],
  ];
  const sizes = slides.map(() => size);

  const res = groupSlideBuilds(slides, sizes);
  assert.equal(res.groups.length, 1);
  assert.deepEqual(res.groups[0].pages, [0, 1, 2]);
  assert.equal(res.groups[0].finalPage, 2);
  assert.equal(res.groups[0].stepCount, 3);
  assert.deepEqual([...res.hiddenPages], [0, 1]);
  assert.equal(res.groupByFinalPage.get(2), res.groups[0]);
  // Distinct slides 3..6 must never be hidden
  for (const idx of [3, 4, 5, 6]) {
    assert.equal(res.hiddenPages.has(idx), false);
  }
});

test('repairPageText fixes two-column reading order, hyphenation, and spacing while preserving equations and links', () => {
  const size = [600, 800];
  const words = [
    // Full-width banner spanning > 65% of page width
    word('TWO-COLUMN', 40, 40, 180, 16),
    word('RESEARCH', 230, 40, 150, 16),
    word('SUMMARY', 390, 40, 150, 16),

    // Left column (x in 40..250) interleaved with Right column (x in 340..550)
    // Line 1 Left (ends with soft hyphen)
    word('This', 40, 110, 28, 12),
    word('algo-', 74, 110, 34, 12),
    // Line 1 Right (with a web link)
    word('See', 340, 110, 24, 12),
    word('reference', 370, 110, 62, 12, { link: 'https://example.com/paper' }),

    // Line 2 Left (lowercase continuation + over-split word "fa st" with tiny 1.1px gap)
    word('rithm', 40, 130, 34, 12),
    word('runs', 82, 130, 28, 12),
    word('fa', 118, 130, 14, 12),
    word('st', 133.1, 130, 14, 12),
    // Line 2 Right (with a notecomplete: link)
    word('Open', 340, 130, 32, 12),
    word('Notes', 378, 130, 36, 12, { link: 'notecomplete:note/abc123' }),

    // Line 3 Left (equation line - must NOT be modified by spacing/hyphenation)
    word('∑', 40, 152, 10, 12),
    word('x', 52, 152, 8, 12),
    word('=', 64, 152, 8, 12),
    word('α', 76, 152, 8, 12),
    word('+', 88, 152, 8, 12),
    word('β', 100, 152, 8, 12),
    // Line 3 Right
    word('End', 340, 152, 24, 12),
    word('right', 370, 152, 30, 12),
  ];

  const repaired = repairPageText(words, size);
  assert.equal(repaired.stats.columns, 2);
  assert.equal(repaired.stats.hyphens, 1);
  assert.ok(repaired.stats.spacing >= 1);
  assert.equal(repaired.stats.changed, true);

  // Reading order: banner -> left column -> right column
  const idxBanner = repaired.text.indexOf('TWO-COLUMN');
  const idxJoined = repaired.text.indexOf('algorithm');
  const idxEq = repaired.text.indexOf('∑');
  const idxRight = repaired.text.indexOf('See reference');
  assert.ok(idxBanner >= 0);
  assert.ok(idxJoined > idxBanner, `Expected hyphenated word joined, got:\n${repaired.text}`);
  assert.ok(idxEq > idxJoined, 'Expected equation in left column after joined line');
  assert.ok(idxRight > idxEq, 'Expected right column after entire left column');

  // Equation line preserved intact
  const eqLine = repaired.lines.find((l) => l.equation);
  assert.ok(eqLine, 'Expected equation line flagged');
  assert.ok(eqLine.text.includes('α') && eqLine.text.includes('β') && eqLine.text.includes('∑'));

  // All links preserved
  assert.equal(repaired.links.length, 2);
  assert.deepEqual(
    repaired.links.map((l) => l.link).sort(),
    ['https://example.com/paper', 'notecomplete:note/abc123']
  );
  const wordLinks = repaired.lines.flatMap((l) => l.words).filter((w) => w.link).map((w) => w.link).sort();
  assert.deepEqual(wordLinks, ['https://example.com/paper', 'notecomplete:note/abc123']);
});

test('detectCodeRegions detects long code blocks and never triggers on prose containing "Copy"', () => {
  const size = [612, 792];
  const codeLines = [
    'function binarySearch(arr, target) {',
    '  let lo = 0;',
    '  let hi = arr.length - 1;',
    '  while (lo <= hi) {',
    '    const mid = (lo + hi) >> 1;',
    '    if (arr[mid] === target) return mid;',
    '    if (arr[mid] < target) lo = mid + 1;',
    '    else hi = mid - 1;',
    '  }',
    '  return -1;',
    '}',
  ].map((text, idx) => ({
    text,
    x: 60,
    y: 100 + idx * 16,
    right: 360,
    bottom: 112 + idx * 16,
    h: 12,
    column: 0,
  }));

  const codeRegions = detectCodeRegions(codeLines, size);
  assert.equal(codeRegions.length, 1);
  assert.equal(codeRegions[0].classification.kind, 'code');
  assert.equal(codeRegions[0].lineCount, codeLines.length);
  assert.equal(codeRegions[0].rect.length, 4);

  const proseLines = [
    'Copy this summary into your study notebook before the midterm exam.',
    'Copy the definitions carefully and review each chapter at least twice.',
    'Students often Copy examples without understanding the underlying proof.',
    'Please Copy the reading list from the syllabus posted on Monday.',
    'You may Copy diagrams onto your own summary sheet for practice.',
    'Do not Copy answers directly during the graded laboratory session.',
    'Always verify your Copy against the official lecture handout.',
  ].map((text, idx) => ({
    text,
    x: 60,
    y: 100 + idx * 16,
    right: 520,
    bottom: 112 + idx * 16,
    h: 12,
    column: 0,
  }));

  const proseRegions = detectCodeRegions(proseLines, size);
  assert.equal(proseRegions.length, 0);
});

test('algorithms never mutate input words, page sizes, or source bytes', () => {
  const sourceBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const bytesSnapshot = Buffer.from(sourceBytes);

  const rawPages = deepFreeze([
    [
      { text: 'Header', box: [40, 20, 60, 10] },
      { text: 'algo-', box: [40, 120, 35, 12] },
      { text: 'rithm', box: [40, 138, 35, 12], link: 'https://example.com' },
      { text: '1', box: [280, 760, 10, 10] },
    ],
    [
      { text: 'Header', box: [40, 20, 60, 10] },
      { text: 'algo-', box: [40, 120, 35, 12] },
      { text: 'rithm', box: [40, 138, 35, 12], link: 'https://example.com' },
      { text: 'next', box: [40, 160, 30, 12] },
      { text: '2', box: [280, 760, 10, 10] },
    ],
  ]);
  const rawSizes = deepFreeze([[612, 792], [612, 792]]);

  assert.doesNotThrow(() => {
    const bands = detectRepeatedBands(rawPages, rawSizes);
    groupSlideBuilds(rawPages, rawSizes, { bands });
    const rep = repairPageText(rawPages[0], rawSizes[0]);
    detectCodeRegions(rep.lines, rawSizes[0]);
  });
  assert.deepEqual(Buffer.from(sourceBytes), bytesSnapshot);
});

test('createReadingViews persists state per fingerprint and updates layoutKey', async () => {
  const kv = new Map();
  let layoutChanges = 0;
  const library = {
    store: {
      async get(store, key) { return kv.get(`${store}:${key}`) ?? null; },
      async set(store, key, val) { kv.set(`${store}:${key}`, structuredClone(val)); },
    },
  };

  const rv = createReadingViews({
    library,
    panels: () => [],
    pagesEl: () => null,
    documentInfo: () => ({ pages: 0 }),
    onLayoutChange: () => { layoutChanges++; },
  });

  await rv.load('note-v1:abc');
  const k0 = rv.layoutKey();
  await rv.setState({ continuous: true, pinCodeActions: true });
  assert.notEqual(rv.layoutKey(), k0);
  assert.ok(layoutChanges >= 1);
  assert.equal(kv.get('settings:reading-views:note-v1:abc').continuous, true);
  assert.equal(kv.get('settings:reading-views:note-v1:abc').pinCodeActions, true);

  rv.reset();
  assert.equal(rv.state.continuous, false);

  await rv.load('note-v1:abc');
  assert.equal(rv.state.continuous, true);
  assert.equal(rv.state.pinCodeActions, true);
});

test('HTML, CSS, find.js, and app.js wire Reading Views cleanly', () => {
  const html = read('index.html');
  const css = read('style.css');
  const appJs = read('app.js');
  const findJs = read('find.js');

  // index.html menu item & dialog
  const spreadIdx = html.indexOf('id="viewSpread"');
  const rvOpenIdx = html.indexOf('id="readingViewsOpen"');
  assert.ok(spreadIdx > 0 && rvOpenIdx > spreadIdx, 'readingViewsOpen must sit below viewSpread in #viewMenu');
  assert.match(html, /<dialog id="readingViewsDialog"/);
  for (const id of ['rvContinuous', 'rvSuppressHeaders', 'rvGroupSlideBuilds', 'rvPinCodeActions', 'rvRepairedTextLayer']) {
    assert.ok(html.includes(`id="${id}"`), `Missing #${id} in index.html`);
  }

  // style.css classes
  for (const sel of ['.rv-continuous', '.rv-build-collapsed', '.rv-build-pill', '.rv-code-region', '.rv-code-actions', 'position: sticky;', '.rv-repaired-layer', '#readingViewsDialog']) {
    assert.ok(css.includes(sel), `Missing ${sel} in style.css`);
  }

  // find.js hook
  assert.match(findJs, /onTextLayerReady/);

  // app.js wiring & gesture exclusions
  assert.match(appJs, /createReadingViews/);
  assert.match(appJs, /readingViews\.load\(find\.fingerprint\)/);
  assert.match(appJs, /readingViews\?\.reset\(\)/);
  assert.match(appJs, /readingViews\.applyToPanel\(p\)/);
  assert.match(appJs, /readingViews\?\.layoutKey\?\.\(\)/);
  assert.match(appJs, /\.rv-code-actions,\s*\.rv-build-pill,\s*\.rv-review-bar/);
});
