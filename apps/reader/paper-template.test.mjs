import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_START_UNITS,
  PAPER_COLORS,
  buildPaperPdf,
  computePaperSize,
  findPaperColor,
} from './paper-template.js';

test('computePaperSize respects portrait, landscape, custom, and infinite canvas', () => {
  const a4p = computePaperSize({ preset: 'a4', orientation: 'portrait' });
  const a4l = computePaperSize({ preset: 'a4', orientation: 'landscape' });
  assert.ok(a4p[0] < a4p[1], 'A4 portrait should be taller than wide');
  assert.ok(a4l[0] > a4l[1], 'A4 landscape should be wider than tall');
  assert.ok(Math.abs(a4p[0] - a4l[1]) < 0.01);
  assert.ok(Math.abs(a4p[1] - a4l[0]) < 0.01);

  const customL = computePaperSize({ preset: 'custom', orientation: 'landscape', customMm: [150, 220] });
  assert.ok(customL[0] > customL[1]);

  const canvas = computePaperSize({ preset: 'a4', orientation: 'portrait', canvas: true });
  assert.deepEqual(canvas, CANVAS_START_UNITS);
});

test('buildPaperPdf returns empty buffer for default plain white blank paper', () => {
  const size = computePaperSize({ preset: 'a4', orientation: 'portrait' });
  const bytes = buildPaperPdf({ sizes: [size], template: 'blank', color: '#ffffff' });
  assert.equal(bytes.byteLength, 0);
});

test('buildPaperPdf emits valid multi-page PDF 1.4 for grid, dot, ruled, and tinted paper', () => {
  const size = computePaperSize({ preset: 'a4', orientation: 'portrait' });
  for (const template of ['blank', 'grid', 'dot', 'ruled', 'staff']) {
    const color = template === 'blank' ? '#fbf7ef' : '#26282e';
    const bytes = buildPaperPdf({ sizes: [size, size, size], template, color });
    assert.ok(bytes.byteLength > 200, `${template} should generate a non-empty PDF`);
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.includes('/Count 3'));
    assert.ok(text.includes('xref\n0 7\n'));
    assert.ok(text.includes('%%EOF\n'));
  }
  assert.equal(findPaperColor('cream').hex, PAPER_COLORS[1].hex);
});
