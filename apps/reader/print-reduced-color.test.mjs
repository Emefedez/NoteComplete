import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REDUCED_COLOR_PRINT_CSS,
  splitMarkdownSections,
  filterMarkdownSections,
  reduceSvgColorForPrint,
} from './print-reduced-color.js';

test('splitMarkdownSections and filterMarkdownSections split headings, ignore fenced comments, and omit excluded sections', () => {
  const md = [
    'Intro line',
    '',
    '# Part 1',
    'Body 1',
    '```r',
    '# not a heading',
    '```',
    '## Sub 1.1',
    'Details',
    '# Part 2',
    'Body 2',
  ].join('\n');

  const sections = splitMarkdownSections(md);
  assert.equal(sections.length, 4);
  assert.equal(sections[0].title, 'Introduction / Preamble');
  assert.equal(sections[1].title, 'Part 1');
  assert.equal(sections[2].title, 'Sub 1.1');
  assert.equal(sections[3].title, 'Part 2');

  const filtered = filterMarkdownSections(md, [0, 2]);
  assert.match(filtered, /# Part 1/);
  assert.match(filtered, /# Part 2/);
  assert.doesNotMatch(filtered, /Intro line/);
  assert.doesNotMatch(filtered, /Sub 1\.1/);
});

test('reduceSvgColorForPrint turns flowchart boxes into white cards with corner color dots and shaded regions into patterns', () => {
  const svg = `<svg viewBox="0 0 400 200">
    <rect x="10" y="10" width="160" height="60" rx="8" fill="#eef4ff" stroke="#245dc4"/>
    <rect x="200" y="10" width="24" height="80" fill="#245dc4"/>
    <polygon points="10,150 90,150 50,100" fill="#99edc7" stroke="none"/>
  </svg>`;

  const out = reduceSvgColorForPrint(svg);
  // Flowchart box -> white fill + dark outline + corner dot preserving #245dc4
  assert.match(out, /<rect[^>]*width="160"[^>]*fill="#ffffff"[^>]*stroke="#222222"/);
  assert.match(out, /<circle[^>]*fill="#245dc4"/);
  // Narrow bar + polygon -> distinct patterns + pattern defs injected
  assert.match(out, /url\(#nc-rc-pat-0\)/);
  assert.match(out, /url\(#nc-rc-pat-1\)/);
  assert.match(out, /<pattern id="nc-rc-pat-0"/);
});

test('REDUCED_COLOR_PRINT_CSS turns highlights into underlines and strips background fills without touching raster photos', () => {
  assert.match(REDUCED_COLOR_PRINT_CSS, /mark\.md-hl\s*\{[^}]*background:\s*none/i);
  assert.match(REDUCED_COLOR_PRINT_CSS, /text-decoration:\s*underline/i);
  assert.doesNotMatch(REDUCED_COLOR_PRINT_CSS, /img\s*\{[^}]*grayscale/i);
});
