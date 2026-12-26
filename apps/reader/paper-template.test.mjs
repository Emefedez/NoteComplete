import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_START_UNITS,
  PAPER_COLORS,
  PAPER_TEMPLATES,
  buildPaperPdf,
  computePaperSize,
  findPaperColor,
  isStaffTemplate,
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
  for (const template of ['blank', 'grid', 'dot', 'ruled', 'staff', 'staff-compact']) {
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

test('isStaffTemplate identifies staff and staff-compact only', () => {
  assert.equal(isStaffTemplate('staff'), true);
  assert.equal(isStaffTemplate('staff-compact'), true);
  for (const id of ['blank', 'grid', 'dot', 'ruled', '', null, undefined, 'staff-other']) {
    assert.equal(isStaffTemplate(id), false, `expected false for ${String(id)}`);
  }
  const staffIdx = PAPER_TEMPLATES.findIndex((t) => t.id === 'staff');
  assert.equal(PAPER_TEMPLATES[staffIdx + 1]?.id, 'staff-compact');
});

test('staff-compact renders exactly 10 compact staves on A4 portrait in preview and PDF', () => {
  const size = computePaperSize({ preset: 'a4', orientation: 'portrait' });
  const compactPreview = decodeURIComponent(staffPaperPreview(size, '#ffffff', 'staff-compact').split(',')[1]);
  const regularPreview = decodeURIComponent(staffPaperPreview(size, '#ffffff', 'staff').split(',')[1]);
  const [, width, height] = compactPreview.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const pdf = new TextDecoder().decode(buildPaperPdf({ sizes: [size], template: 'staff-compact' }));

  assert.ok(pdf.includes(`/MediaBox [0 0 ${width} ${height}]`));

  const compactSegs = [...compactPreview.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)];
  const regularSegs = [...regularPreview.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)];
  assert.equal(compactSegs.length, 70, '10 staves x (5 horizontal + 2 vertical) = 70 segments');

  // Compact staff height (~34 pt) is much shorter than regular staff height (~96 pt).
  const compactStaffHeight = Number(compactSegs[4][2]) - Number(compactSegs[0][2]);
  const regularStaffHeight = Number(regularSegs[4][2]) - Number(regularSegs[0][2]);
  assert.equal(compactStaffHeight, 34);
  assert.equal(regularStaffHeight, 96);
  assert.ok(compactStaffHeight < regularStaffHeight);

  // Symmetric top and bottom margins (~64 pt each) and 75.5 pt pitch.
  const firstTop = Number(compactSegs[0][2]);
  const lastBottom = Number(compactSegs[compactSegs.length - 1][4]);
  const bottomMargin = Number(height) - lastBottom;
  assert.equal(firstTop, 64);
  assert.ok(Math.abs(firstTop - bottomMargin) < 1, `margins should be symmetric (${firstTop} vs ${bottomMargin})`);
  assert.equal(Number(compactSegs[7][2]) - Number(compactSegs[0][2]), 75.5);

  const fmtCoord = (n) => Number(n).toFixed(2).replace(/\.00$/, '');
  for (const [, x1, y1, x2, y2] of compactSegs) {
    const pdfLine = `${x1} ${fmtCoord(Number(height) - Number(y1))} m ${x2} ${fmtCoord(Number(height) - Number(y2))} l`;
    assert.ok(pdf.includes(pdfLine), pdfLine);
  }
});

test('a short custom sheet still fits at least one compact staff with valid coordinates', () => {
  const size = computePaperSize({ preset: 'custom', customMm: [25, 30] });
  const preview = decodeURIComponent(staffPaperPreview(size, '#ffffff', 'staff-compact').split(',')[1]);
  const segments = [...preview.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)];
  assert.equal(segments.length, 7);
  for (const [, x1, y1, x2, y2] of segments) {
    for (const v of [x1, y1, x2, y2].map(Number)) {
      assert.ok(Number.isFinite(v) && v >= 0, `invalid coordinate: ${v}`);
    }
  }
});
