import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_START_UNITS,
  PAPER_COLORS,
  buildPaperPdf,
  computePaperSize,
  findPaperColor,
  staffPaperPreview,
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

test('staff preview and PDF use the same page dimensions and staff positions', () => {
  for (const [options, staves] of [
    [{ preset: 'a4' }, 5],
    [{ preset: 'a4', orientation: 'landscape' }, 3],
    [{ preset: 'custom', customMm: [100, 160] }, 2],
  ]) {
    const size = computePaperSize(options);
    const preview = decodeURIComponent(staffPaperPreview(size, '#ffffff').split(',')[1]);
    const [, width, height] = preview.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const pdf = new TextDecoder().decode(buildPaperPdf({ sizes: [size], template: 'staff' }));
    assert.ok(pdf.includes(`/MediaBox [0 0 ${width} ${height}]`));
    const segments = [...preview.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)];
    assert.equal(segments.length, 7 * staves);
    assert.equal(Number(segments[1][2]) - Number(segments[0][2]), 24);
    assert.equal(Number(segments[7][2]) - Number(segments[0][2]), 162);
    for (const [, x1, y1, x2, y2] of segments) {
      const pdfLine = `${x1} ${(Number(height) - Number(y1)).toFixed(2)} m ${x2} ${(Number(height) - Number(y2)).toFixed(2)} l`;
      assert.ok(pdf.includes(pdfLine), pdfLine);
    }
  }
});

test('a short custom sheet still fits one staff', () => {
  const size = computePaperSize({ preset: 'custom', customMm: [25, 30] });
  const preview = decodeURIComponent(staffPaperPreview(size, '#ffffff').split(',')[1]);
  assert.equal([...preview.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)].length, 7);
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
