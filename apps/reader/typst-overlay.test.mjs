import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNITS_PER_POINT,
  buildTypstRecompilePlan,
  typstOverlayFileName,
} from './typst-overlay.js';

test('buildTypstRecompilePlan updates backgrounds in place when page counts match', () => {
  const plan = buildTypstRecompilePlan({
    existingPageCount: 2,
    pdfSizes: [
      { width: 595 * UNITS_PER_POINT, height: 842 * UNITS_PER_POINT },
      { width: 612 * UNITS_PER_POINT, height: 792 * UNITS_PER_POINT },
    ],
    pdfResourceId: 'typst-pdf-1',
    pdfBase64: 'JVBERi0xLjQ=',
  });

  assert.deepEqual(plan.pagesToInsert, []);
  assert.equal(plan.extraExistingPages, 0);
  assert.deepEqual(plan.pdf, { id: 'typst-pdf-1', base64: 'JVBERi0xLjQ=' });
  assert.equal(plan.backgroundPages.length, 2);
  assert.deepEqual(plan.backgroundPages[0], {
    page: 0,
    size: [595 * UNITS_PER_POINT, 842 * UNITS_PER_POINT],
    pdf: {
      resource: 'typst-pdf-1',
      page_index: 0,
      rect: [0, 0, 595 * UNITS_PER_POINT, 842 * UNITS_PER_POINT],
    },
  });
  assert.deepEqual(plan.backgroundPages[1], {
    page: 1,
    size: [612 * UNITS_PER_POINT, 792 * UNITS_PER_POINT],
    pdf: {
      resource: 'typst-pdf-1',
      page_index: 1,
      rect: [0, 0, 612 * UNITS_PER_POINT, 792 * UNITS_PER_POINT],
    },
  });
});

test('buildTypstRecompilePlan appends extra pages when compiled PDF grows', () => {
  const plan = buildTypstRecompilePlan({
    existingPageCount: 1,
    pdfSizes: [
      { width: 1000, height: 1400 },
      { width: 1000, height: 1400 },
      { width: 1200, height: 900 },
    ],
    pdfResourceId: 'typst-pdf-2',
    pdfBase64: 'AAAA',
  });

  assert.deepEqual(plan.pagesToInsert, [
    { afterPage: 0, width: 1000, height: 1400 },
    { afterPage: 1, width: 1200, height: 900 },
  ]);
  assert.equal(plan.extraExistingPages, 0);
  assert.equal(plan.backgroundPages.length, 3);
  assert.equal(plan.backgroundPages[2].page, 2);
  assert.deepEqual(plan.backgroundPages[2].size, [1200, 900]);
  assert.deepEqual(plan.backgroundPages[2].pdf, {
    resource: 'typst-pdf-2',
    page_index: 2,
    rect: [0, 0, 1200, 900],
  });
});

test('buildTypstRecompilePlan preserves trailing pages when compiled PDF shrinks', () => {
  const plan = buildTypstRecompilePlan({
    existingPageCount: 4,
    pdfSizes: [
      { width: 1000, height: 1400 },
      { width: 1000, height: 1400 },
    ],
    pdfResourceId: 'typst-pdf-3',
    pdfBase64: 'BBBB',
  });

  assert.deepEqual(plan.pagesToInsert, []);
  assert.equal(plan.extraExistingPages, 2);
  assert.equal(plan.backgroundPages.length, 2);
  assert.equal(plan.backgroundPages[0].page, 0);
  assert.equal(plan.backgroundPages[1].page, 1);
});

test('buildTypstRecompilePlan handles zero existing pages and empty pdfSizes', () => {
  const fromEmpty = buildTypstRecompilePlan({
    existingPageCount: 0,
    pdfSizes: [{ width: 800, height: 1100 }],
    pdfResourceId: 'p0',
    pdfBase64: 'CCCC',
  });
  assert.deepEqual(fromEmpty.pagesToInsert, [{ afterPage: -1, width: 800, height: 1100 }]);
  assert.equal(fromEmpty.extraExistingPages, 0);
  assert.equal(fromEmpty.backgroundPages.length, 1);

  const emptyPdf = buildTypstRecompilePlan({
    existingPageCount: 2,
    pdfSizes: [],
    pdfResourceId: 'p1',
    pdfBase64: '',
  });
  assert.deepEqual(emptyPdf.pagesToInsert, []);
  assert.deepEqual(emptyPdf.backgroundPages, []);
  assert.equal(emptyPdf.extraExistingPages, 2);
});

test('typstOverlayFileName replaces .typ extension with .nfedit', () => {
  assert.equal(typstOverlayFileName('notes.typ'), 'notes.nfedit');
  assert.equal(typstOverlayFileName('LECTURE.TYP'), 'LECTURE.nfedit');
  assert.equal(typstOverlayFileName('folder/sub/report.typ'), 'folder/sub/report.nfedit');
  assert.equal(typstOverlayFileName('already.nfedit'), 'already.nfedit');
  assert.equal(typstOverlayFileName('plain-name'), 'plain-name.nfedit');
  assert.equal(typstOverlayFileName(''), 'Untitled.nfedit');
  assert.equal(typstOverlayFileName('   '), 'Untitled.nfedit');
});
