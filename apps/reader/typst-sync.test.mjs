import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTypstName,
  TYPST_COVER_MARKER,
  isTypstCoverUrl,
  typstCoverDataUrl,
  stripTypstMarkup,
  indexTypstSource,
  findPreviewMatchForLine,
  findSourceLineForPreviewClick,
  formatDiagnostics,
  scopeSvgIds,
} from './typst-sync.js';

const SAMPLE_CV = `#set page(paper: "a4", margin: 1.5cm)
#set text(font: "Inter", size: 10pt)
#let author = "María José Fernández"
#let role = "Ingeniera de Software Senior"
#let location = [Madrid, España]

// Header comment should be ignored
= Currículum Vitae

== Experiencia Profesional

- *Arquitecta de Sistemas* en #link("https://example.com")[Acme Tech] (2022–2026)
- Lideró la migración de _microservicios distribuidos_ y #strong[observabilidad en tiempo real].
- #emph[Optimización de latencia] en bases de datos analíticas.

== Educación y Formación

- Grado en Ingeniería Informática — Universidad Politécnica de Madrid.
- Máster en Diseño de Sistemas Distribuidos.

/* Multi-line comment
   = Heading Inside Comment
   Should not be indexed
*/

== Publicaciones

Artículo sobre compilación incremental y sincronización bidireccional.
`;

test('isTypstName recognizes .typ files case-insensitively', () => {
  assert.equal(isTypstName('cv.typ'), true);
  assert.equal(isTypstName('THESIS.TYP'), true);
  assert.equal(isTypstName('/home/user/docs/paper.Typ'), true);
  assert.equal(isTypstName('notes.md'), false);
  assert.equal(isTypstName('typst.txt'), false);
  assert.equal(isTypstName('typ'), false);
  assert.equal(isTypstName(''), false);
  assert.equal(isTypstName(null), false);
});

test('stripTypstMarkup removes bold, italic, emph, strong, link and comments', () => {
  assert.equal(
    stripTypstMarkup('- *Bold* and _italic_ with #emph[emphasis] and #strong[strength] // trailing'),
    'Bold and italic with emphasis and strength',
  );
  assert.equal(
    stripTypstMarkup('Visit #link("https://typst.app")[Typst Docs] now'),
    'Visit Typst Docs now',
  );
  assert.equal(
    stripTypstMarkup('Check https://example.com/page // keep url, drop comment'),
    'Check https://example.com/page',
  );
});

test('indexTypstSource indexes headings, #let strings, and meaningful text lines while skipping preamble/comments', () => {
  const idx = indexTypstSource(SAMPLE_CV);
  assert.equal(idx.totalLines, SAMPLE_CV.split('\n').length);

  // Preamble #set lines should not be indexed
  assert.equal(idx.byLine.get(1), undefined);
  assert.equal(idx.byLine.get(2), undefined);

  // #let string and content values
  const authorEntry = idx.byLine.get(3);
  assert.equal(authorEntry?.kind, 'let');
  assert.equal(authorEntry?.varName, 'author');
  assert.equal(authorEntry?.text, 'María José Fernández');

  const roleEntry = idx.byLine.get(4);
  assert.equal(roleEntry?.kind, 'let');
  assert.equal(roleEntry?.text, 'Ingeniera de Software Senior');

  const locEntry = idx.byLine.get(5);
  assert.equal(locEntry?.kind, 'let');
  assert.equal(locEntry?.text, 'Madrid, España');

  // Headings
  const h1 = idx.byLine.get(8);
  assert.equal(h1?.kind, 'heading');
  assert.equal(h1?.level, 1);
  assert.equal(h1?.text, 'Currículum Vitae');

  const h2 = idx.byLine.get(16);
  assert.equal(h2?.kind, 'heading');
  assert.equal(h2?.level, 2);
  assert.equal(h2?.text, 'Educación y Formación');

  // Block comment heading must NOT be indexed
  assert.equal(idx.entries.some((e) => e.text.includes('Heading Inside Comment')), false);

  // Body text with stripped markup
  const bodyEntry = idx.byLine.get(12);
  assert.equal(bodyEntry?.kind, 'text');
  assert.match(bodyEntry.text, /Arquitecta de Sistemas en Acme Tech/);
});

test('findPreviewMatchForLine prioritizes exact phrase > token overlap > proportional fallback', () => {
  const idx = indexTypstSource(SAMPLE_CV);
  const pageTexts = [
    [
      { text: 'María José Fernández', ratioY: 0.08 },
      { text: 'Currículum Vitae', ratioY: 0.16 },
      { text: 'Experiencia Profesional', ratioY: 0.28 },
      { text: 'Arquitecta de Sistemas en Acme Tech (2022–2026)', ratioY: 0.40 },
    ],
    [
      { text: 'Educación y Formación', ratioY: 0.12 },
      { text: 'Grado en Ingeniería Informática', ratioY: 0.25 },
      { text: 'Publicaciones', ratioY: 0.65 },
      { text: 'compilación incremental sincronización', ratioY: 0.78 },
    ],
  ];

  // Exact match on #let string
  const mLet = findPreviewMatchForLine(idx, 3, pageTexts);
  assert.equal(mLet.pageIndex, 0);
  assert.equal(mLet.snippetIndex, 0);
  assert.equal(mLet.strategy, 'exact');

  // Exact match on heading on page 2 (index 1)
  const mHeading = findPreviewMatchForLine(idx, 16, pageTexts);
  assert.equal(mHeading.pageIndex, 1);
  assert.equal(mHeading.snippetIndex, 0);
  assert.equal(mHeading.strategy, 'exact');

  // Token overlap match (partial words on line 28)
  const mTokens = findPreviewMatchForLine(idx, 28, pageTexts);
  assert.equal(mTokens.pageIndex, 1);
  assert.equal(mTokens.snippetIndex, 3);
  assert.equal(mTokens.strategy, 'tokens');

  // Proportional fallback when SVG has no <text> (e.g. Typst glyph-path SVG)
  const mFallback = findPreviewMatchForLine(idx, 28, [[], []]);
  assert.equal(mFallback.strategy, 'fallback');
  assert.equal(mFallback.pageIndex, 1);
  assert.ok(mFallback.ratioY > 0.7 && mFallback.ratioY <= 0.96);
});

test('findSourceLineForPreviewClick matches headings, #let strings, body text, Spanish accents, and fallback ratio', () => {
  const idx = indexTypstSource(SAMPLE_CV);

  // #let string match (accent-insensitive!)
  assert.equal(findSourceLineForPreviewClick(idx, 'Maria Jose Fernandez', 0, 2, 0.1), 3);
  assert.equal(findSourceLineForPreviewClick(idx, 'Madrid, Espana', 0, 2, 0.15), 5);

  // Heading match with accents stripped
  assert.equal(findSourceLineForPreviewClick(idx, 'Educacion y Formacion', 1, 2, 0.15), 16);
  assert.equal(findSourceLineForPreviewClick(idx, 'Curriculum Vitae', 0, 2, 0.2), 8);

  // Body text match
  assert.equal(findSourceLineForPreviewClick(idx, 'observabilidad en tiempo real', 0, 2, 0.5), 13);
  assert.equal(findSourceLineForPreviewClick(idx, 'Diseno de Sistemas Distribuidos', 1, 2, 0.4), 19);

  // Fallback ratio when clickedText is empty (glyph-only SVG)
  const topLine = findSourceLineForPreviewClick(idx, '', 0, 2, 0.05);
  const bottomLine = findSourceLineForPreviewClick(idx, '', 1, 2, 0.95);
  assert.ok(topLine >= 3 && topLine <= 8, `expected near top content, got ${topLine}`);
  assert.ok(bottomLine >= 24 && bottomLine <= 29, `expected near bottom content, got ${bottomLine}`);
});

test('findSourceLineForPreviewClick disambiguates repeated text using pageIndex & ratioY', () => {
  const src = `= Intro\n\nSummary section\n\n#pagebreak()\n\n= Chapter 2\n\nSummary section\n`;
  const idx = indexTypstSource(src);
  assert.equal(findSourceLineForPreviewClick(idx, 'Summary section', 0, 2, 0.4), 3);
  assert.equal(findSourceLineForPreviewClick(idx, 'Summary section', 1, 2, 0.8), 9);
});

test('formatDiagnostics formats errors and font warnings compactly with errors first', () => {
  const items = formatDiagnostics(
    [
      { severity: 'error', message: '  unclosed   delimiter  ', line: 14, col: 9, hint: 'add a closing `]`' },
      { severity: 'error', message: 'unknown variable: foo', line: 22 },
    ],
    [
      { severity: 'warning', message: 'unknown font family: inter', line: 2, col: 17, hint: 'falling back to Libertinus Serif' },
    ],
  );

  assert.equal(items.length, 3);
  assert.deepEqual(items[0], {
    severity: 'error',
    label: 'unclosed delimiter',
    line: 14,
    col: 9,
    hint: 'add a closing `]`',
  });
  assert.deepEqual(items[1], {
    severity: 'error',
    label: 'unknown variable: foo',
    line: 22,
    col: null,
    hint: '',
  });
  assert.deepEqual(items[2], {
    severity: 'warning',
    label: 'unknown font family: inter',
    line: 2,
    col: 17,
    hint: 'falling back to Libertinus Serif',
  });
});

test('scopeSvgIds prefixes SVG IDs and references per page', () => {
  const svg = '<svg><defs><path id="g1"/><clipPath id="c0"/></defs><g clip-path="url(#c0)"><use xlink:href="#g1"/><use href="#g1"/></g></svg>';
  const scoped = scopeSvgIds(svg, 2);
  assert.match(scoped, /id="tp2_g1"/);
  assert.match(scoped, /id="tp2_c0"/);
  assert.match(scoped, /url\(#tp2_c0\)/);
  assert.match(scoped, /xlink:href="#tp2_g1"/);
  assert.match(scoped, /href="#tp2_g1"/);
});

test('typstCoverDataUrl tags compiled SVG with marker, validates input, and is idempotent', () => {
  assert.equal(typstCoverDataUrl(''), null);
  assert.equal(typstCoverDataUrl('   '), null);
  assert.equal(typstCoverDataUrl(null), null);
  assert.equal(typstCoverDataUrl('<div>not an svg</div>'), null);

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140"><rect width="100" height="140"/></svg>';
  const url = typstCoverDataUrl(svg);
  assert.ok(url?.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.equal(isTypstCoverUrl(url), true);
  const decoded = decodeURIComponent(url.slice('data:image/svg+xml;charset=utf-8,'.length));
  assert.ok(decoded.includes(TYPST_COVER_MARKER));
  assert.equal(decoded.split(TYPST_COVER_MARKER).length - 1, 1);

  // Idempotent when marker is already present
  const url2 = typstCoverDataUrl(decoded);
  assert.equal(url2, url);
  const decoded2 = decodeURIComponent(url2.slice('data:image/svg+xml;charset=utf-8,'.length));
  assert.equal(decoded2.split(TYPST_COVER_MARKER).length - 1, 1);
});

test('isTypstCoverUrl recognizes both raw and URI-encoded markers', () => {
  assert.equal(isTypstCoverUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg ${TYPST_COVER_MARKER}></svg>`)}`), true);
  assert.equal(isTypstCoverUrl(`data:image/svg+xml;utf8,<svg ${TYPST_COVER_MARKER}></svg>`), true);
  assert.equal(isTypstCoverUrl('data:image/svg+xml;utf8,%3Csvg%20data-cover%3D%22text2%22%3E%3C%2Fsvg%3E'), false);
  assert.equal(isTypstCoverUrl(''), false);
  assert.equal(isTypstCoverUrl(null), false);
});
