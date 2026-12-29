import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import {
  maybeGunzip,
  decodePencilKitDrawing,
  extractVectorPagesFromAttachments,
  traceRasterToStrokes,
  healHorizontalTileSeams,
} from './apple-notes-vectors.js';

function encodeVarint(n) {
  const out = [];
  let v = n >>> 0;
  while (v >= 0x80) { out.push((v & 0x7f) | 0x80); v >>>= 7; }
  out.push(v);
  return out;
}
function encodeZigZag(n) {
  return n >= 0 ? (n * 2) : ((-n) * 2 - 1);
}
function fieldVarint(num, val) {
  return [...encodeVarint((num << 3) | 0), ...encodeVarint(val)];
}
function fieldF32(num, val) {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setFloat32(0, val, true);
  return [...encodeVarint((num << 3) | 5), ...buf];
}
function fieldBytes(num, bytes) {
  const arr = typeof bytes === 'string' ? [...new TextEncoder().encode(bytes)] : [...bytes];
  return [...encodeVarint((num << 3) | 2), ...encodeVarint(arr.length), ...arr];
}

function makeColor(r, g, b, a = 1) {
  return [...fieldF32(1, r), ...fieldF32(2, g), ...fieldF32(3, b), ...fieldF32(4, a)];
}
function makeInk(identifier, rgba, width = 0) {
  const out = [...fieldBytes(1, makeColor(...rgba)), ...fieldBytes(2, identifier)];
  if (width > 0) out.push(...fieldF32(5, width));
  return out;
}
function makeRect(x, y, w, h) {
  return [...fieldF32(1, x), ...fieldF32(2, y), ...fieldF32(3, w), ...fieldF32(4, h)];
}
function makeTransform(a, b, c, d, tx, ty) {
  return [
    ...fieldF32(1, a), ...fieldF32(2, b), ...fieldF32(3, c),
    ...fieldF32(4, d), ...fieldF32(5, tx), ...fieldF32(6, ty),
  ];
}
function packCompressed20(pts) {
  const buf = new Uint8Array(pts.length * 20);
  const dv = new DataView(buf.buffer);
  pts.forEach((pt, i) => {
    const off = i * 20;
    dv.setFloat32(off, pt.x, true);
    dv.setFloat32(off + 4, pt.y, true);
    dv.setUint16(off + 8, Math.round((pt.radius ?? 4) * 100), true);
    dv.setUint16(off + 10, 100, true);
    dv.setUint16(off + 12, 0, true);
    dv.setUint16(off + 14, Math.round((pt.force ?? 0.5) * 1000), true);
    dv.setUint16(off + 16, 0, true);
    dv.setUint16(off + 18, 0, true);
  });
  return buf;
}

test('maybeGunzip handles gzipped, raw, and malformed gzip payloads', async () => {
  const raw = new TextEncoder().encode('hello pencilkit');
  const gz = new Uint8Array(gzipSync(raw));
  const outGz = await maybeGunzip(gz);
  assert.deepEqual(outGz, raw);

  const outRaw = await maybeGunzip(raw);
  assert.deepEqual(outRaw, raw);

  const bogusGz = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xde, 0xad, 0xbe, 0xef]);
  const outBogus = await maybeGunzip(bogusGz);
  assert.deepEqual(outBogus, bogusGz);
});

test('decodePencilKitDrawing decodes PKDrawing v2 with indexed inks, compressed points, transforms, and skips erasers', async () => {
  const inkPen = makeInk('com.apple.ink.pen', [0.1, 0.2, 0.8, 1.0], 3.5);
  const inkMarker = makeInk('com.apple.ink.marker', [1.0, 0.9, 0.0, 0.45], 16);
  const inkEraser = makeInk('com.apple.ink.objectEraser', [0, 0, 0, 1]);

  const path1 = [
    ...fieldBytes(2, packCompressed20([
      { x: 10, y: 20, radius: 3.5, force: 0.6 },
      { x: 30, y: 40, radius: 3.5, force: 0.8 },
    ])),
    ...fieldVarint(3, 2),
  ];
  // Stroke 1: pen (ink 0) with translation transform (+100, +50)
  const stroke1 = [
    ...fieldVarint(1, 0),
    ...fieldBytes(5, path1),
    ...fieldBytes(6, makeTransform(1, 0, 0, 1, 100, 50)),
  ];

  const path2 = [
    ...fieldBytes(2, packCompressed20([
      { x: 5, y: 5, radius: 16, force: 0.5 },
      { x: 55, y: 5, radius: 16, force: 0.5 },
    ])),
    ...fieldVarint(3, 2),
  ];
  // Stroke 2: marker (ink 1)
  const stroke2 = [
    ...fieldVarint(1, 1),
    ...fieldBytes(5, path2),
  ];

  // Stroke 3: eraser (ink 2) -> should be skipped
  const stroke3 = [
    ...fieldVarint(1, 2),
    ...fieldBytes(5, path2),
  ];

  const drawing = new Uint8Array([
    ...fieldVarint(1, 2),
    ...fieldBytes(4, makeRect(0, 0, 600, 800)),
    ...fieldBytes(6, inkPen),
    ...fieldBytes(6, inkMarker),
    ...fieldBytes(6, inkEraser),
    ...fieldBytes(5, stroke1),
    ...fieldBytes(5, stroke2),
    ...fieldBytes(5, stroke3),
  ]);

  const res = await decodePencilKitDrawing(drawing);
  assert.ok(res);
  assert.equal(res.width, 600);
  assert.equal(res.height, 800);
  assert.equal(res.originX, 0);
  assert.equal(res.originY, 0);
  assert.equal(res.strokes.length, 2);

  assert.equal(res.strokes[0].tool, 'pen');
  assert.equal(res.strokes[0].color, '#1a33cc');
  assert.equal(res.strokes[0].opacity, 1);
  assert.equal(res.strokes[0].width, 3.5);
  assert.deepEqual(res.strokes[0].points, [
    { x: 110, y: 70, p: 0.6 },
    { x: 130, y: 90, p: 0.8 },
  ]);

  assert.equal(res.strokes[1].tool, 'marker');
  assert.equal(res.strokes[1].color, '#ffe500');
  assert.equal(res.strokes[1].opacity, 0.45);
  assert.equal(res.strokes[1].width, 16);
});

test('decodePencilKitDrawing decodes gzipped PKDrawing with repeated Point messages and delta-encoded paths', async () => {
  const inlinePencil = makeInk('com.apple.ink.pencil', [0.2, 0.2, 0.2, 0.85], 2.5);
  const pt1 = [...fieldF32(1, 12), ...fieldF32(2, 24), ...fieldF32(3, 0.7)];
  const pt2 = [...fieldF32(1, 42), ...fieldF32(2, 64), ...fieldF32(3, 0.9)];
  const strokeRepeated = [
    ...fieldBytes(2, inlinePencil),
    ...fieldBytes(5, pt1),
    ...fieldBytes(5, pt2),
  ];

  // Delta-encoded zigzag varints (scale = 10): (10.0, 20.0) -> (+5.0, -2.5) = (15.0, 17.5)
  const deltaBytes = [
    ...encodeVarint(encodeZigZag(100)), ...encodeVarint(encodeZigZag(200)),
    ...encodeVarint(encodeZigZag(50)), ...encodeVarint(encodeZigZag(-25)),
  ];
  const deltaPath = [
    ...fieldBytes(2, deltaBytes),
    ...fieldVarint(6, 1), // deltaEncoded = true
    ...fieldVarint(7, 10), // scale = 10
    ...fieldF32(4, 4),
  ];
  const inlineMono = makeInk('com.apple.ink.monoline', [0, 0.5, 0, 1]);
  const strokeDelta = [
    ...fieldBytes(2, inlineMono),
    ...fieldBytes(5, deltaPath),
  ];

  const proto = new Uint8Array([
    ...fieldBytes(5, strokeRepeated),
    ...fieldBytes(5, strokeDelta),
  ]);
  const res = await decodePencilKitDrawing(gzipSync(proto));
  assert.ok(res);
  assert.equal(res.strokes.length, 2);
  assert.equal(res.strokes[0].tool, 'pencil');
  assert.equal(res.strokes[0].points.length, 2);
  assert.deepEqual(res.strokes[0].points[0], { x: 12, y: 24, p: 0.7 });
  assert.equal(res.strokes[1].tool, 'monoline');
  assert.equal(res.strokes[1].color, '#008000');
  assert.deepEqual(res.strokes[1].points, [
    { x: 10, y: 20, p: 0.5 },
    { x: 15, y: 17.5, p: 0.5 },
  ]);
  // Bounds computed automatically from points when Rectangle is omitted
  assert.ok(res.width > 30);
  assert.ok(res.height > 40);
});

test('decodePencilKitDrawing unwraps legacy com.apple.drawing CRDT and com.apple.paper containers', async () => {
  const innerDrawing = new Uint8Array([
    ...fieldBytes(4, makeRect(0, 0, 300, 200)),
    ...fieldBytes(6, makeInk('com.apple.ink.pen', [0, 0, 0, 1], 2)),
    ...fieldBytes(5, [
      ...fieldVarint(1, 0),
      ...fieldBytes(5, [...fieldBytes(2, packCompressed20([{ x: 1, y: 2 }, { x: 50, y: 60 }])), ...fieldVarint(3, 2)]),
    ]),
  ]);

  // Legacy CRDT wrapper: MergeableDataProto(field 2 -> field 3 -> field 3 -> field 9 = gzipped PKDrawing)
  const crdtWrapper = gzipSync(new Uint8Array(
    fieldBytes(2, fieldBytes(3, fieldBytes(3, fieldBytes(9, gzipSync(innerDrawing))))),
  ));
  const decodedCrdt = await decodePencilKitDrawing(crdtWrapper);
  assert.ok(decodedCrdt);
  assert.equal(decodedCrdt.strokes.length, 1);
  assert.equal(decodedCrdt.width, 300);

  // PaperKit container: arbitrary prefix bytes + embedded gzipped PKDrawing
  const paperBlob = new Uint8Array([
    0x50, 0x41, 0x50, 0x45, 0x52, 0x00, 0x01, 0x02,
    ...gzipSync(innerDrawing),
  ]);
  const decodedPaper = await decodePencilKitDrawing(paperBlob);
  assert.ok(decodedPaper);
  assert.equal(decodedPaper.strokes.length, 1);
  assert.deepEqual(decodedPaper.strokes[0].points[1], { x: 50, y: 60, p: 0.5 });

  assert.equal(await decodePencilKitDrawing(new Uint8Array([1, 2, 3, 4])), null);
  assert.equal(await decodePencilKitDrawing(null), null);
});

test('extractVectorPagesFromAttachments decodes vector data and preserves PNG/PDF fallbacks', async () => {
  const drawing = new Uint8Array([
    ...fieldBytes(4, makeRect(10, 20, 400, 500)),
    ...fieldBytes(6, makeInk('com.apple.ink.pen', [1, 0, 0, 1], 3)),
    ...fieldBytes(5, [
      ...fieldVarint(1, 0),
      ...fieldBytes(5, [...fieldBytes(2, packCompressed20([{ x: 10, y: 20 }, { x: 80, y: 90 }])), ...fieldVarint(3, 2)]),
    ]),
  ]);
  const pdf = new TextEncoder().encode('%PDF-1.4\n%%EOF');

  const pages = await extractVectorPagesFromAttachments([
    {
      id: 'att-vec',
      uti: 'com.apple.drawing.2',
      vectorData: [gzipSync(drawing)],
      pngDataUrl: 'data:image/png;base64,AAA',
      pdfBytes: pdf,
      width: 200,
      height: 250,
    },
    {
      id: 'att-raster',
      uti: 'com.apple.paper',
      vectorData: [new Uint8Array([0, 1, 2, 3])],
      pngDataUrl: 'data:image/png;base64,BBB',
      width: 800,
      height: 600,
    },
  ]);

  assert.equal(pages.length, 2);
  assert.equal(pages[0].id, 'att-vec');
  assert.equal(pages[0].width, 400);
  assert.equal(pages[0].height, 500);
  assert.equal(pages[0].strokes.length, 1);
  assert.equal(pages[0].strokes[0].color, '#ff0000');
  assert.equal(pages[0].fallbackPngDataUrl, 'data:image/png;base64,AAA');
  assert.deepEqual(pages[0].fallbackPdfBytes, pdf);

  assert.equal(pages[1].id, 'att-raster');
  assert.equal(pages[1].width, 800);
  assert.equal(pages[1].height, 600);
  assert.deepEqual(pages[1].strokes, []);
  assert.equal(pages[1].fallbackPngDataUrl, 'data:image/png;base64,BBB');
  assert.equal(pages[1].fallbackPdfBytes, null);
});

test('traceRasterToStrokes supports normal (fuller) and thin strokeWeight options', () => {
  const w = 60, h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 28; rgba[i + 1] = 28; rgba[i + 2] = 30; rgba[i + 3] = 255;
  }
  // Draw a 4px-tall bright blue horizontal stroke on dark background
  for (let y = 18; y <= 21; y++) {
    for (let x = 8; x <= 52; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = 80; rgba[i + 1] = 170; rgba[i + 2] = 255; rgba[i + 3] = 255;
    }
  }
  const normal = traceRasterToStrokes(rgba, w, h, { targetWidthPt: 60, lightMode: true, strokeWeight: 'normal' });
  const thin = traceRasterToStrokes(rgba, w, h, { targetWidthPt: 60, lightMode: true, strokeWeight: 'thin' });
  assert.ok(normal?.strokes.length >= 1);
  assert.ok(thin?.strokes.length >= 1);
  const maxNormal = Math.max(...normal.strokes.map((s) => s.width));
  const maxThin = Math.max(...thin.strokes.map((s) => s.width));
  assert.ok(maxNormal > maxThin,
    `expected normal width (${maxNormal}) > thin width (${maxThin})`);
  for (const preset of ['v8', 'v6', 'v7']) {
    const res = traceRasterToStrokes(rgba, w, h, { targetWidthPt: 60, lightMode: true, tracerPreset: preset });
    assert.ok(res?.strokes.length >= 1, `expected preset ${preset} to produce strokes`);
  }
});

test('healHorizontalTileSeams repairs 2px horizontal iCloud tile seams crossing ink strokes', () => {
  const w = 40, h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 28; rgba[i + 1] = 28; rgba[i + 2] = 30; rgba[i + 3] = 255;
  }
  // Paint vertical ink bars across rows 3..16, then punch a 2px blank tile seam at rows 9..10
  for (let y = 3; y <= 16; y++) {
    if (y === 9 || y === 10) continue;
    for (let x = 5; x < 30; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = 240; rgba[i + 1] = 240; rgba[i + 2] = 240; rgba[i + 3] = 255;
    }
  }
  const healed = healHorizontalTileSeams(rgba, w, h);
  assert.equal(healed, 2);
  // Seam rows 9 and 10 at x=12 should now be interpolated back to bright ink
  const p9 = (9 * w + 12) * 4;
  const p10 = (10 * w + 12) * 4;
  assert.ok(rgba[p9] > 200 && rgba[p10] > 200, `expected healed ink > 200, got (${rgba[p9]}, ${rgba[p10]})`);
});
