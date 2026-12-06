import test from 'node:test';
import assert from 'node:assert/strict';
import { externalizeSvgDataImages, clearSvgImageCache } from './svg-image-cache.js';

test('externalizeSvgDataImages replaces large inline base64 images with cached blob URLs', () => {
  clearSvgImageCache();
  const bigB64 = 'A'.repeat(20000);
  const svg = `<svg><image href="data:image/png;base64,${bigB64}" width="100" height="100"/></svg>`;
  const out1 = externalizeSvgDataImages(svg);
  const out2 = externalizeSvgDataImages(svg);
  assert.match(out1, /href="blob:/);
  assert.ok(out1.length < 200, 'SVG should be drastically smaller after externalizing base64');
  assert.equal(out1, out2, 'Repeated renders should reuse the exact same cached blob URL');
  clearSvgImageCache();
});

test('externalizeSvgDataImages leaves small data URIs untouched', () => {
  const smallSvg = '<svg><image href="data:image/png;base64,AAAA" width="10" height="10"/></svg>';
  assert.equal(externalizeSvgDataImages(smallSvg), smallSvg);
});
