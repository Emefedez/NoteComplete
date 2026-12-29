import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAppleNoteNfedit,
  buildHybridPdf,
  findSmartPageBreaks,
  normalizeStrokeLine,
  DEFAULT_PAGE_SIZE_UNITS,
} from './apple-notes-nfedit.js';
import { UNITS_PER_POINT } from './insert-pages.js';

const FAKE_PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // "%PDF-1.4"
const FAKE_ARCHIVE = new Uint8Array([0x6e, 0x66, 0x65, 0x64, 0x69, 0x74]); // "nfedit"

test('mode=nfedit uses FallbackPDF attachment bytes directly when present', async () => {
  const calls = [];
  let renderedMarkdown = false;
  const result = await buildAppleNoteNfedit({
    note: {
      title: 'Physics Lecture: Kinematics?',
      markdown: '# Physics\nSome text',
      attachments: [{ id: 'att-1', pdfBytes: FAKE_PDF }],
    },
    mode: 'nfedit',
    call: async (op, args) => {
      calls.push({ op, args });
      return FAKE_ARCHIVE;
    },
    markdownPdfHtml: async () => { renderedMarkdown = true; return '<html/>'; },
    renderMarkdownPdf: async () => { renderedMarkdown = true; return FAKE_PDF; },
    readPdfSizes: async (pdf) => {
      assert.deepEqual(pdf, FAKE_PDF);
      return [[1091, 1543], [1091, 1543]];
    },
  });

  assert.equal(renderedMarkdown, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'createPdfNoteWithTapes');
  assert.equal(calls[0].args.title, 'Physics Lecture: Kinematics?');
  assert.deepEqual(calls[0].args.sizes, [[1091, 1543], [1091, 1543]]);
  assert.deepEqual(calls[0].args.pdf, FAKE_PDF);
  assert.deepEqual(calls[0].args.tapes, []);
  assert.equal(result.fileName, 'Physics Lecture Kinematics.nfedit');
  assert.deepEqual(result.bytes, FAKE_ARCHIVE);
  assert.deepEqual(result.stats, {
    mode: 'nfedit',
    pages: 2,
    vectorStrokes: 0,
    fallbackPages: 2,
  });
});

test('mode=nfedit renders clean Markdown to PDF when no FallbackPDF attachment exists', async () => {
  const calls = [];
  let htmlOpts = null;
  const result = await buildAppleNoteNfedit({
    note: {
      title: 'Meeting Notes',
      markdown: '# Meeting\n- Item 1',
      attachments: [],
    },
    mode: 'nfedit',
    call: async (op, args) => {
      calls.push({ op, args });
      if (op === 'markdownHtml') return '<h1>Meeting</h1>';
      if (op === 'createPdfNoteWithTapes') return FAKE_ARCHIVE;
      throw new Error(`Unexpected op ${op}`);
    },
    markdownPdfHtml: async (opts) => {
      htmlOpts = opts;
      const body = await opts.toHtml(opts.documentText);
      return `<html><body>${body}</body></html>`;
    },
    renderMarkdownPdf: async (html, title) => {
      assert.match(html, /<h1>Meeting<\/h1>/);
      assert.equal(title, 'Meeting Notes');
      return FAKE_PDF;
    },
    readPdfSizes: async () => [[1091, 1543]],
  });

  assert.equal(htmlOpts.fitImages, true);
  assert.equal(calls.map((c) => c.op).join(','), 'markdownHtml,createPdfNoteWithTapes');
  assert.equal(result.fileName, 'Meeting Notes.nfedit');
  assert.deepEqual(result.stats, {
    mode: 'nfedit',
    pages: 1,
    vectorStrokes: 0,
    fallbackPages: 1,
  });
});

test('mode=nfedit-vector builds native vector .nfedit via createVectorNote when strokes decode', async () => {
  const calls = [];
  const result = await buildAppleNoteNfedit({
    note: {
      title: 'Apple Pencil Sketch',
      markdown: 'Sketch note',
      attachments: [{ id: 'draw-1', uti: 'com.apple.drawing.2' }],
    },
    mode: 'nfedit-vector',
    call: async (op, args) => {
      calls.push({ op, args });
      return FAKE_ARCHIVE;
    },
    decodeVectors: async (attachments) => {
      assert.equal(attachments.length, 1);
      return [
        {
          width: 600,
          height: 800,
          units: 'pt',
          strokes: [
            {
              points: [[10, 20], [30, 40], [50, 60]],
              width: 3,
              rgba: [0.1, 0.2, 0.9, 1],
              tool: 0,
              pressure: [0.5, 0.8, 0.6],
              unknownExtraField: 'must-be-stripped',
            },
            {
              points: [[100, 100], [200, 100]],
              width: 12,
              color: '#ffee00',
              tool: 'highlighter',
              pressure: [1, 1], // must be stripped for tool !== 0
            },
          ],
        },
        {
          size: [...DEFAULT_PAGE_SIZE_UNITS],
          strokes: [],
        },
      ];
    },
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'createVectorNote');
  const payload = calls[0].args;
  assert.equal(payload.sizes.length, 2);
  assert.ok(Math.abs(payload.sizes[0][0] - 600 * UNITS_PER_POINT) < 1e-6);
  assert.ok(Math.abs(payload.sizes[0][1] - 800 * UNITS_PER_POINT) < 1e-6);
  assert.equal(payload.strokes.length, 2);

  const s0 = payload.strokes[0];
  assert.equal(s0.page, 0);
  assert.equal('unknownExtraField' in s0.line, false);
  assert.equal(s0.line.tool, 0);
  assert.deepEqual(s0.line.pressure, [0.5, 0.8, 0.6]);
  assert.ok(Math.abs(s0.line.points[0][0] - 10 * UNITS_PER_POINT) < 1e-6);

  const s1 = payload.strokes[1];
  assert.equal(s1.page, 0);
  assert.equal(s1.line.tool, 1);
  assert.equal('pressure' in s1.line, false);
  assert.deepEqual(s1.line.rgba, [1, 0xee / 255, 0, 1]);

  assert.equal(result.fileName, 'Apple Pencil Sketch.nfedit');
  assert.deepEqual(result.stats, {
    mode: 'nfedit-vector',
    pages: 2,
    vectorStrokes: 2,
    vectorPages: 1,
    fallbackPages: 1,
    usedFallback: false,
  });
});

test('mode=nfedit-vector falls back cleanly to PDF-backed .nfedit when no strokes decode', async () => {
  const calls = [];
  const result = await buildAppleNoteNfedit({
    note: {
      title: 'Text Only Note',
      markdown: '# Hello',
      attachments: [{ id: 'pdf-1', pdfBytes: FAKE_PDF }],
    },
    mode: 'nfedit-vector',
    call: async (op, args) => {
      calls.push({ op, args });
      return FAKE_ARCHIVE;
    },
    readPdfSizes: async () => [[1091, 1543]],
    decodeVectors: async () => [],
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'createPdfNoteWithTapes');
  assert.equal(result.fileName, 'Text Only Note.nfedit');
  assert.deepEqual(result.stats, {
    mode: 'nfedit-vector',
    pages: 1,
    vectorStrokes: 0,
    vectorPages: 0,
    fallbackPages: 1,
    usedFallback: true,
  });
});

test('mode=nfedit-vector falls back cleanly when decodeVectors throws', async () => {
  const calls = [];
  const result = await buildAppleNoteNfedit({
    note: {
      title: 'Corrupt Drawing',
      markdown: 'Fallback body',
      attachments: [{ id: 'bad' }],
    },
    mode: 'nfedit-vector',
    call: async (op, args) => {
      calls.push({ op, args });
      if (op === 'markdownHtml') return '<p>Fallback body</p>';
      return FAKE_ARCHIVE;
    },
    markdownPdfHtml: async ({ documentText, toHtml }) => toHtml(documentText),
    renderMarkdownPdf: async () => FAKE_PDF,
    readPdfSizes: async () => [[1091, 1543]],
    decodeVectors: async () => { throw new Error('protobuf decode failed'); },
  });

  assert.equal(calls.at(-1).op, 'createPdfNoteWithTapes');
  assert.equal(result.stats.usedFallback, true);
  assert.equal(result.stats.vectorStrokes, 0);
  assert.equal(result.stats.fallbackPages, 1);
});

test('normalizeStrokeLine downsamples >8192 points and clamps invalid values', () => {
  const pts = [];
  const pressure = [];
  for (let i = 0; i < 9000; i++) {
    pts.push([i * 0.1, i * 0.2]);
    pressure.push(0.5);
  }
  const line = normalizeStrokeLine({
    points: pts,
    pressure,
    width: 500, // exceeds pen max 100
    rgba: [255, 128, 0, 255],
    tool: 0,
    extra: 123,
  });

  assert.equal(line.points.length, 8192);
  assert.equal(line.pressure.length, 8192);
  assert.deepEqual(line.points[0], [0, 0]);
  assert.deepEqual(line.points[8191], [8999 * 0.1, 8999 * 0.2]);
  assert.equal(line.width, 100);
  assert.deepEqual(line.rgba, [1, 128 / 255, 0, 1]);
  assert.equal('extra' in line, false);
});

test('mode=nfedit-vector handles apple-notes-vectors.js page shape (originX/Y, opacity, inline {x,y,p})', async () => {
  const calls = [];
  const result = await buildAppleNoteNfedit({
    note: { title: 'PencilKit Drawing', markdown: '', attachments: [{ id: 'a1' }] },
    mode: 'nfedit-vector',
    call: async (op, args) => {
      calls.push({ op, args });
      return FAKE_ARCHIVE;
    },
    decodeVectors: async () => ([
      {
        id: 'a1',
        uti: 'com.apple.drawing.2',
        width: 500,
        height: 700,
        originX: 10,
        originY: 20,
        strokes: [
          {
            tool: 'pen',
            color: '#336699',
            opacity: 0.5,
            width: 4,
            points: [{ x: 10, y: 20, p: 0.4 }, { x: 20, y: 40, p: 0.9 }],
          },
        ],
        fallbackPngDataUrl: null,
        fallbackPdfBytes: null,
      },
    ]),
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'createVectorNote');
  const { sizes, strokes } = calls[0].args;
  assert.ok(Math.abs(sizes[0][0] - 500 * UNITS_PER_POINT) < 1e-6);
  assert.ok(Math.abs(sizes[0][1] - 700 * UNITS_PER_POINT) < 1e-6);
  assert.equal(strokes.length, 1);
  assert.deepEqual(strokes[0].line.points[0], [0, 0]);
  assert.ok(Math.abs(strokes[0].line.points[1][0] - 10 * UNITS_PER_POINT) < 1e-6);
  assert.ok(Math.abs(strokes[0].line.points[1][1] - 20 * UNITS_PER_POINT) < 1e-6);
  assert.deepEqual(strokes[0].line.pressure, [0.4, 0.9]);
  assert.ok(Math.abs(strokes[0].line.rgba[3] - 0.5) < 1e-6);
  assert.equal(result.stats.vectorStrokes, 1);
  assert.equal(result.stats.usedFallback, false);
});

test('mode=nfedit-vector with pdfUnderlay embeds aligned light-mode PDF underneath vector strokes', async () => {
  const calls = [];
  const result = await buildAppleNoteNfedit({
    note: { title: 'Hybrid Note', markdown: '', attachments: [{ id: 'a1' }] },
    mode: 'nfedit-vector',
    pdfUnderlay: true,
    call: async (op, args) => {
      calls.push({ op, args });
      return FAKE_ARCHIVE;
    },
    decodeVectors: async () => ([
      {
        id: 'a1',
        width: 500,
        height: 700,
        strokes: [{ tool: 'pen', color: '#111111', width: 2, points: [[10, 20], [30, 40]] }],
        fallbackPngDataUrl: 'data:image/png;base64,AAA',
      },
    ]),
    buildUnderlayPdf: async () => FAKE_PDF,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'createVectorNote');
  assert.deepEqual(calls[0].args.pdf, FAKE_PDF);
  assert.equal(calls[0].args.strokes.length, 1);
  assert.equal(result.stats.hasPdfUnderlay, true);
});

test('buildHybridPdf falls back to renderMarkdownPdf when no drawing images exist', async () => {
  const bytes = await buildHybridPdf({
    note: { title: 'Plain Note', markdown: '# Hello', attachments: [] },
    includePdfBase: true,
    call: async (op, args) => (op === 'markdownHtml' ? `<h1>${args.text}</h1>` : FAKE_PDF),
    markdownPdfHtml: async ({ documentText, toHtml }) => toHtml(documentText),
    renderMarkdownPdf: async () => FAKE_PDF,
  });
  assert.deepEqual(bytes, FAKE_PDF);
});

test('findSmartPageBreaks splits on whitespace gaps without cutting through ink bands and trims blank tails', () => {
  const w = 100, h = 450;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const paintBand = (y0, y1) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = 10; x < 90; x++) {
        const i = (y * w + x) * 4;
        rgba[i] = 20; rgba[i + 1] = 20; rgba[i + 2] = 20; rgba[i + 3] = 255;
      }
    }
  };
  // Ink bands around targetH = 141: band right across 130..155, whitespace gap at 156..170, ink at 171..300, blank tail 301..449
  paintBand(10, 155);
  paintBand(171, 300);
  const breaks = findSmartPageBreaks(rgba, w, h);
  assert.equal(breaks[0], 0);
  // First break must land inside the whitespace gap (156..170), NOT at 141 inside the ink band!
  assert.ok(breaks[1] >= 156 && breaks[1] <= 170, `expected break in gap 156..170, got ${breaks[1]}`);
  // Trailing blank space 301..449 should be trimmed well below 450
  assert.ok(breaks.at(-1) < 340, `expected trimmed tail < 340, got ${breaks.at(-1)}`);
});


