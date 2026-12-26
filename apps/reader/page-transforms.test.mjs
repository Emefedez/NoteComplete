import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  identityTransform,
  normalizeTransform,
  isIdentityTransform,
  effectiveScaleMode,
  pageWidthMultiplier,
  transformedPageSize,
  sourceToDisplayPoint,
  displayToSourcePoint,
  sourceToDisplayRect,
  displayToSourceRect,
  splitRectAcrossGaps,
  pdfSlices,
  mapTextWords,
  mapStrokePoints,
  mapEraserHits,
  detectWhitespaceGaps,
  snapSplitY,
  detectContentBounds,
  computeSmartCrop,
  computeBatchSmartCrop,
  renderTransformedCanvas,
  createTransformStore,
} from './page-transforms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function approx(a, b, eps = 1e-4) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (diff ${Math.abs(a - b)})`);
}

function makeWhiteRgba(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255);
  return data;
}

function fillRectRgba(data, width, height, x0, y0, w, h, r = 20, g = 20, b = 20, a = 255) {
  const xEnd = Math.min(width, x0 + w);
  const yEnd = Math.min(height, y0 + h);
  for (let y = Math.max(0, y0); y < yEnd; y++) {
    for (let x = Math.max(0, x0); x < xEnd; x++) {
      const off = (y * width + x) * 4;
      data[off] = r;
      data[off + 1] = g;
      data[off + 2] = b;
      data[off + 3] = a;
    }
  }
}

test('identityTransform, normalizeTransform, isIdentityTransform, and transformedPageSize', () => {
  const id = identityTransform([612, 792]);
  assert.equal(id.version, 1);
  assert.deepEqual(id.sourceSize, [612, 792]);
  assert.equal(id.crop, null);
  assert.deepEqual(id.margins, { top: 0, right: 0, bottom: 0, left: 0 });
  assert.deepEqual(id.gaps, []);
  assert.equal(isIdentityTransform(id), true);
  assert.deepEqual(transformedPageSize(id), [612, 792]);

  // Full-page crop normalizes back to identity
  const fullCrop = normalizeTransform({ crop: [0, 0, 612, 792], margins: { top: -5 }, gaps: [{ sourceY: 100, height: 0 }] }, [612, 792]);
  assert.equal(isIdentityTransform(fullCrop), true);
  assert.equal(fullCrop.crop, null);

  // Combined margins + crop + unsorted gaps
  const combined = normalizeTransform({
    crop: [50, 40, 400, 600],
    margins: { top: 20, right: 100, bottom: 30, left: 10 },
    gaps: [
      { id: 'g2', sourceY: 400, height: 60 },
      { id: 'g1', sourceY: 200, height: 40 },
    ],
  }, [612, 792]);
  assert.equal(isIdentityTransform(combined), false);
  assert.deepEqual(combined.gaps.map((g) => g.id), ['g1', 'g2']);
  assert.deepEqual(transformedPageSize(combined), [10 + 400 + 100, 20 + 600 + 40 + 60 + 30]);
});

test('forward <-> inverse point & rect round-trip across margins, crop, and gaps', () => {
  const t = normalizeTransform({
    crop: [40, 50, 500, 700],
    margins: { top: 30, right: 80, bottom: 20, left: 25 },
    gaps: [
      { id: 'g1', sourceY: 250, height: 50 },
      { id: 'g2', sourceY: 500, height: 100 },
    ],
  }, [612, 792]);

  const samplePoints = [
    [40, 50],
    [120, 180],
    [300, 249.5],
    [300, 250],
    [450, 499],
    [450, 500],
    [540, 750],
  ];

  for (const pt of samplePoints) {
    const disp = sourceToDisplayPoint(t, pt);
    const inv = displayToSourcePoint(t, disp);
    approx(inv.x, pt[0]);
    approx(inv.y, pt[1]);
    assert.equal(inv.inGap, false);
    assert.equal(inv.inMargin, false);
  }

  // Point strictly inside first gap: display Y for sourceY=250 is 30 + (250 - 50) = 230 .. 280
  const inGapPt = displayToSourcePoint(t, [100, 255]);
  assert.equal(inGapPt.inGap, true);
  assert.equal(inGapPt.inMargin, false);
  approx(inGapPt.y, 250);

  // Point in left margin
  const inLeftMargin = displayToSourcePoint(t, [5, 100]);
  assert.equal(inLeftMargin.inMargin, true);
  assert.equal(inLeftMargin.inGap, false);

  // Rect round-trip above gap, below gap, and straddling gap
  const rAbove = [100, 100, 80, 40];
  const dAbove = sourceToDisplayRect(t, rAbove);
  assert.deepEqual(dAbove, [25 + 60, 30 + 50, 80, 40]);
  assert.deepEqual(displayToSourceRect(t, dAbove), rAbove);

  const rBelow = [100, 520, 80, 30];
  const dBelow = sourceToDisplayRect(t, rBelow);
  assert.deepEqual(dBelow, [25 + 60, 30 + (520 - 50) + 150, 80, 30]);
  assert.deepEqual(displayToSourceRect(t, dBelow), rBelow);

  // Rect straddling gap at y=250
  const rCross = [100, 230, 80, 40];
  const dCross = sourceToDisplayRect(t, rCross);
  assert.deepEqual(dCross, [25 + 60, 30 + (230 - 50), 80, 40 + 50]);
  assert.deepEqual(displayToSourceRect(t, dCross), rCross);

  const splits = splitRectAcrossGaps(t, rCross);
  assert.equal(splits.length, 2);
  assert.deepEqual(splits[0], [25 + 60, 210, 80, 20]);
  assert.deepEqual(splits[1], [25 + 60, 280, 80, 20]);

  // Rect completely outside crop returns null
  assert.equal(sourceToDisplayRect(t, [0, 0, 20, 20]), null);
});

test('pdfSlices splits PDF background cleanly by crop and vertical gaps', () => {
  const t = normalizeTransform({
    crop: [20, 40, 400, 600],
    margins: { top: 10, right: 20, bottom: 10, left: 30 },
    gaps: [
      { id: 'a', sourceY: 240, height: 50 },
      { id: 'b', sourceY: 440, height: 30 },
    ],
  }, [600, 800]);

  const slices = pdfSlices(t, { rect: [0, 0, 600, 800] });
  assert.equal(slices.length, 3);
  assert.deepEqual(slices[0], { srcRect: [20, 40, 400, 200], dstRect: [30, 10, 400, 200] });
  assert.deepEqual(slices[1], { srcRect: [20, 240, 400, 200], dstRect: [30, 260, 400, 200] });
  assert.deepEqual(slices[2], { srcRect: [20, 440, 400, 200], dstRect: [30, 490, 400, 200] });
});

test('mapTextWords clips cropped words, shifts words across gaps, and preserves links', () => {
  const t = normalizeTransform({
    crop: [50, 50, 400, 500],
    margins: { top: 15, right: 0, bottom: 0, left: 20 },
    gaps: [{ id: 'g1', sourceY: 200, height: 60 }],
  }, [600, 800]);

  const words = [
    { text: 'CroppedOut', box: [0, 0, 30, 12] },
    { text: 'Above', box: [100, 100, 50, 14], link: 'https://example.com' },
    { text: 'Below', box: [100, 250, 60, 14] },
  ];

  const mapped = mapTextWords(t, words);
  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].text, 'Above');
  assert.equal(mapped[0].link, 'https://example.com');
  assert.deepEqual(mapped[0].box, [20 + 50, 15 + 50, 50, 14]);
  assert.equal(mapped[1].text, 'Below');
  assert.deepEqual(mapped[1].box, [20 + 50, 15 + 200 + 60, 60, 14]);
});

test('mapStrokePoints and mapEraserHits split cleanly across gaps and margins', () => {
  const t = normalizeTransform({
    margins: { top: 20, right: 40, bottom: 20, left: 30 },
    gaps: [{ id: 'g1', sourceY: 200, height: 80 }],
  }, [600, 800]);

  const srcPts = [[100, 100, 0.5], [100, 250, 0.8]];
  const dispPts = mapStrokePoints(t, srcPts, 'sourceToDisplay');
  assert.deepEqual(dispPts, [[130, 120, 0.5], [130, 350, 0.8]]);
  const backPts = mapStrokePoints(t, dispPts, 'displayToSource');
  assert.deepEqual(backPts, srcPts);

  // Eraser sweep from left margin -> above gap -> inside gap -> below gap
  const eraserSweep = [
    [10, 100],   // in left margin (skipped)
    [130, 120],  // source (100, 100)
    [150, 150],  // source (120, 130)
    [150, 250],  // in gap (220..300) -> splits segment!
    [150, 280],  // still in gap
    [150, 350],  // source (120, 250)
  ];
  const segments = mapEraserHits(t, eraserSweep, 12);
  assert.equal(segments.length, 2);
  assert.deepEqual(segments[0], { points: [[100, 100], [120, 130]], radius: 12 });
  assert.deepEqual(segments[1], { points: [[120, 250]], radius: 12 });
});

test('detectWhitespaceGaps and snapSplitY find clean bands and snap accurately', () => {
  const w = 100;
  const h = 200;
  const rgba = makeWhiteRgba(w, h);
  // Two dark content blocks separated by whitespace at y=60..110
  fillRectRgba(rgba, w, h, 10, 20, 80, 40);
  fillRectRgba(rgba, w, h, 10, 110, 80, 60);

  const bands = detectWhitespaceGaps(rgba, w, h, { sourceHeight: 800, minBandHeight: 10 });
  assert.equal(bands.length, 1);
  // Band pixel range 60..110 -> scaled *4 -> 240..440, centerY = 340
  approx(bands[0].yStart, 240);
  approx(bands[0].yEnd, 440);
  approx(bands[0].centerY, 340);

  // Inside band snaps to center
  const s1 = snapSplitY(300, bands, 40);
  assert.equal(s1.snapped, true);
  approx(s1.y, 340);

  // Just outside band within maxSnap snaps to center
  const s2 = snapSplitY(220, bands, 40);
  assert.equal(s2.snapped, true);
  approx(s2.y, 340);

  // Far outside band does not snap
  const s3 = snapSplitY(50, bands, 40);
  assert.equal(s3.snapped, false);
  approx(s3.y, 50);
});

test('detectContentBounds, computeSmartCrop, and computeBatchSmartCrop strictly preserve marginal ink', () => {
  const w = 100;
  const h = 100;
  const rgba = makeWhiteRgba(w, h);
  // PDF content centered in [30..70, 30..70] -> in [600, 800] source coords: [180..420, 240..560]
  fillRectRgba(rgba, w, h, 30, 30, 40, 40);

  const bounds = detectContentBounds(rgba, w, h, { sourceSize: [600, 800] });
  assert.deepEqual(bounds, [180, 240, 240, 320]);

  // Marginal ink written far in the left & bottom margins!
  const marginalInk = [
    [25, 300, 40, 30],   // left margin note
    [460, 710, 90, 40],  // bottom-right margin note
  ];
  const crop = computeSmartCrop(rgba, w, h, marginalInk, [600, 800], { padding: 10 });
  assert.ok(crop, 'smart crop should return a crop box');
  const [cx, cy, cw, ch] = crop;
  // Every marginal ink box must be strictly contained inside the crop!
  for (const [ix, iy, iw, ih] of marginalInk) {
    assert.ok(cx <= ix, `left edge ${cx} must not clip ink ${ix}`);
    assert.ok(cy <= iy, `top edge ${cy} must not clip ink ${iy}`);
    assert.ok(cx + cw >= ix + iw, `right edge ${cx + cw} must not clip ink ${ix + iw}`);
    assert.ok(cy + ch >= iy + ih, `bottom edge ${cy + ch} must not clip ink ${iy + ih}`);
  }
  // And top unused whitespace should still be cropped!
  assert.ok(cy > 150, `top whitespace should be cropped (got cy=${cy})`);

  // Batch smart crop (both per-page and uniform) preserves marginal ink on every page
  const page1Ink = [[15, 250, 30, 20]];
  const page2Ink = [[500, 100, 60, 30]];
  const batchPages = [
    { slot: 0, rgba, width: w, height: h, inkBounds: page1Ink, sourceSize: [600, 800] },
    { slot: 1, rgba, width: w, height: h, inkBounds: page2Ink, sourceSize: [600, 800] },
  ];

  const perPage = computeBatchSmartCrop(batchPages, { uniform: false, padding: 10 });
  assert.equal(perPage.length, 2);
  assert.ok(perPage[0].crop[0] <= 15);
  assert.ok(perPage[1].crop[0] + perPage[1].crop[2] >= 560);

  const uniform = computeBatchSmartCrop(batchPages, { uniform: true, padding: 10 });
  assert.equal(uniform.length, 2);
  // Uniform crop must preserve BOTH page1's left-margin ink and page2's top-right ink
  assert.ok(uniform[0].crop[0] <= 15);
  assert.ok(uniform[0].crop[1] <= 100);
  assert.ok(uniform[0].crop[0] + uniform[0].crop[2] >= 560);
  assert.deepEqual(uniform[0].crop, uniform[1].crop);
});

test('renderTransformedCanvas composites slices onto output canvas at displaySize', () => {
  const draws = [];
  const fills = [];
  const createCanvas = (w, h) => ({
    width: w,
    height: h,
    getContext() {
      return {
        fillStyle: '',
        fillRect(...args) { fills.push(args); },
        drawImage(...args) { draws.push(args); },
      };
    },
  });

  const srcCanvas = { width: 1200, height: 1600 }; // 2x scale of [600, 800]
  const t = normalizeTransform({
    crop: [50, 100, 500, 600],
    margins: { top: 20, right: 30, bottom: 20, left: 10 },
    gaps: [{ id: 'g1', sourceY: 400, height: 50 }],
  }, [600, 800]);

  const out = renderTransformedCanvas(srcCanvas, t, { createCanvas });
  assert.deepEqual(out.size, [540, 690]);
  assert.equal(out.canvas.width, 1080);
  assert.equal(out.canvas.height, 1380);
  assert.equal(fills.length, 1);
  assert.equal(draws.length, 2);
  // First slice: src [50, 100, 500, 300] * 2 -> dst [10, 20, 500, 300] * 2
  assert.deepEqual(draws[0].slice(1), [100, 200, 1000, 600, 20, 40, 1000, 600]);
  // Second slice: src [50, 400, 500, 300] * 2 -> dst [10, 370, 500, 300] * 2
  assert.deepEqual(draws[1].slice(1), [100, 800, 1000, 600, 20, 740, 1000, 600]);
});

test('createTransformStore atomic undo/redo and serialize/deserialize round-trip', () => {
  const store = createTransformStore();
  assert.equal(store.canUndo(), false);
  assert.equal(store.canRedo(), false);

  store.set(0, { sourceSize: [600, 800], margins: { top: 0, right: 80, bottom: 0, left: 0 } });
  assert.equal(store.has(0), true);
  assert.equal(store.canUndo(), true);

  store.setBatch([
    { slot: 0, transform: { sourceSize: [600, 800], margins: { top: 10, right: 10, bottom: 10, left: 10 } } },
    { slot: 1, transform: { sourceSize: [600, 800], crop: [20, 20, 560, 760] } },
  ]);
  assert.equal(store.has(1), true);

  // Serialize & deserialize into a fresh store
  const payload = JSON.parse(JSON.stringify(store.serialize()));
  const restored = createTransformStore();
  restored.deserialize(payload);
  assert.deepEqual(restored.get(0, [600, 800]).margins, { top: 10, right: 10, bottom: 10, left: 10 });
  assert.deepEqual(restored.get(1, [600, 800]).crop, [20, 20, 560, 760]);

  // Atomic undo reverts batch in one step
  assert.equal(store.undo(), true);
  assert.equal(store.has(1), false);
  assert.equal(store.get(0, [600, 800]).margins.right, 80);
  assert.equal(store.canRedo(), true);

  // Second undo reverts to empty
  assert.equal(store.undo(), true);
  assert.equal(store.has(0), false);

  // Redo restores first step, then batch
  assert.equal(store.redo(), true);
  assert.equal(store.get(0, [600, 800]).margins.right, 80);
  assert.equal(store.redo(), true);
  assert.equal(store.has(1), true);
});

test('HTML, CSS, find.js, and app.js wire Writing Room controls and integration cleanly', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
  const findSrc = fs.readFileSync(path.join(__dirname, 'find.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');

  // HTML dialog & menu button
  assert.match(html, /id="writingRoom"/);
  assert.match(html, /id="writingRoomDialog"/);
  assert.match(html, /data-wr-tab="margins"/);
  assert.match(html, /data-wr-tab="crop"/);
  assert.match(html, /data-wr-tab="gaps"/);
  assert.match(html, /id="wrSmartCropPage"/);
  assert.match(html, /id="wrSmartCropAll"/);
  assert.match(html, /id="wrStartSplit"/);
  assert.match(html, /id="wrUndo"/);
  assert.match(html, /id="wrResetPage"/);
  assert.match(html, /id="wrDone"/);

  // CSS fixed-height panels & slice styles
  assert.match(css, /\.wr-panels\s*\{[^}]*height:\s*204px/);
  assert.match(css, /\.wr-slices/);
  assert.match(css, /\.wr-split-guide/);

  // find.js integration
  assert.match(findSrc, /pageTransform\s*=\s*\(\)\s*=>\s*null/);
  assert.match(findSrc, /mapTextWords/);
  assert.match(findSrc, /sourceToDisplayRect/);

  // app.js integration
  assert.match(appSrc, /createTransformStore/);
  assert.match(appSrc, /renderTransformedCanvas/);
  assert.match(appSrc, /mapEraserHits/);
  assert.match(appSrc, /writing-room:\$\{fp\}/);
  assert.match(appSrc, /"Writing room…"/);
});

test('scaleMode, effectiveScaleMode, and pageWidthMultiplier handle auto, expand, and fit cleanly', () => {
  const id = identityTransform([600, 800]);
  assert.equal(id.scaleMode, 'auto');
  assert.equal(effectiveScaleMode(id), 'fit');
  assert.equal(pageWidthMultiplier(id), 1);

  // Invalid scaleMode normalizes to 'auto'
  const bad = normalizeTransform({ margins: { right: 150 }, scaleMode: 'bogus' }, [600, 800]);
  assert.equal(bad.scaleMode, 'auto');
  assert.equal(effectiveScaleMode(bad), 'expand');
  approx(pageWidthMultiplier(bad), 750 / 600);

  // Vertical-only margins or gaps also resolve 'auto' -> 'expand' (keeps 1:1 width)
  const gapOnly = normalizeTransform({ gaps: [{ id: 'g1', sourceY: 200, height: 80 }] }, [600, 800]);
  assert.equal(effectiveScaleMode(gapOnly), 'expand');
  approx(pageWidthMultiplier(gapOnly), 1);

  const topMarginOnly = normalizeTransform({ margins: { top: 40 } }, [600, 800]);
  assert.equal(effectiveScaleMode(topMarginOnly), 'expand');
  approx(pageWidthMultiplier(topMarginOnly), 1);

  // Crop-only resolves 'auto' -> 'fit' so cropped content fills viewport width
  const cropOnly = normalizeTransform({ crop: [50, 50, 400, 600] }, [600, 800]);
  assert.equal(effectiveScaleMode(cropOnly), 'fit');
  assert.equal(pageWidthMultiplier(cropOnly), 1);

  // Explicit 'expand' on crop keeps 1:1 source scale (< 1 multiplier)
  const cropExpand = normalizeTransform({ crop: [50, 50, 400, 600], scaleMode: 'expand' }, [600, 800]);
  assert.equal(effectiveScaleMode(cropExpand), 'expand');
  approx(pageWidthMultiplier(cropExpand), 400 / 600);

  // Explicit 'fit' on margins forces multiplier = 1
  const marginFit = normalizeTransform({ margins: { right: 150 }, scaleMode: 'fit' }, [600, 800]);
  assert.equal(effectiveScaleMode(marginFit), 'fit');
  assert.equal(pageWidthMultiplier(marginFit), 1);

  // Store serialize/deserialize and undo/redo preserve scaleMode
  const store = createTransformStore();
  store.set(0, { sourceSize: [600, 800], margins: { right: 120 }, scaleMode: 'fit' });
  const restored = createTransformStore();
  restored.deserialize(JSON.parse(JSON.stringify(store.serialize())));
  assert.equal(restored.get(0, [600, 800]).scaleMode, 'fit');
  assert.equal(pageWidthMultiplier(restored.get(0, [600, 800])), 1);
});

test('resize-bar Writing Room button and movable floatingWindow dialogs are wired cleanly', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const radicalsSrc = fs.readFileSync(path.join(__dirname, 'chinese', 'radicals.js'), 'utf8');
  const handwriteSrc = fs.readFileSync(path.join(__dirname, 'chinese', 'handwrite.js'), 'utf8');

  // Scale selector in Writing Room dialog & multiplier in resize()
  assert.match(html, /id="wrScaleMode"/);
  assert.match(html, /value="auto"/);
  assert.match(html, /value="expand"/);
  assert.match(html, /value="fit"/);
  assert.match(appSrc, /pageWidthMultiplier\(t\)/);

  // Border-drag resize bar Writing Room button
  assert.match(appSrc, /wrBtn\.className = "page-resize-wr"/);
  assert.match(appSrc, /wrBtn\.textContent = "Writing room…"/);
  assert.match(appSrc, /wrBtn\.title = "Margins, Crop & Whitespace gaps"/);
  assert.match(css, /\.page-resize-label \.page-resize-wr/);

  // Floating window registration & .float-head markup for all upgraded dialogs
  for (const [id, xId, key] of [
    ['writingRoomDialog', 'writingRoomX', 'writing-room'],
    ['readingViewsDialog', 'readingViewsX', 'reading-views'],
    ['resizeDialog', 'resizeX', 'page-size'],
    ['ocrDialog', 'ocrX', 'ocr'],
  ]) {
    assert.match(html, new RegExp(`<dialog id="${id}"[^>]*float-dialog floating[^>]*data-window`));
    assert.match(html, new RegExp(`id="${xId}"`));
    assert.match(appSrc, new RegExp(`\\["${id}",\\s*"${xId}",\\s*"${key}"`));
  }

  // Chinese Compose & Handwriting Draw popups use .float-head + floatingWindow
  assert.match(radicalsSrc, /floatingWindow\(dialog,/);
  assert.match(radicalsSrc, /class="float-head"/);
  assert.match(radicalsSrc, /dialog\.dataset\.window\s*=/);
  assert.match(handwriteSrc, /floatingWindow\(dialog,/);
  assert.match(handwriteSrc, /class="float-head"/);
  assert.match(handwriteSrc, /dialog\.dataset\.window\s*=/);
});
