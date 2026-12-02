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

test('reduceSvgColorForPrint handles all prefab families: flowchart cards, wide bar charts, sticky notes, textual analysis, graph nodes, and neutral arrowheads', () => {
  // 1. Flowchart box -> white fill + dark outline + corner dot; neutral slate arrowhead untouched
  const fc = `<svg viewBox="0 0 400 200">
    <rect x="10" y="10" width="160" height="60" rx="8" fill="#eef4ff" stroke="#245dc4"/>
    <polygon points="0,0 10,5 0,10" fill="#0f172a"/>
  </svg>`;
  const fcOut = reduceSvgColorForPrint(fc);
  assert.match(fcOut, /<rect[^>]*width="160"[^>]*fill="#ffffff"[^>]*stroke="#222222"/);
  assert.match(fcOut, /<circle[^>]*fill="#245dc4"/);
  assert.match(fcOut, /<polygon[^>]*fill="#0f172a"/);

  // 2. Wide bar chart -> pattern fill (NOT corner dot) even when width >= 65
  const bar = `<svg data-nc-prefab-spec="{&quot;type&quot;:&quot;bar&quot;}" viewBox="0 0 400 200">
    <rect x="20" y="20" width="110" height="150" fill="#4f83f1"/>
    <polygon points="10,150 90,150 50,100" fill="rgb(36, 93, 196)" fill-opacity="0.22" stroke="none"/>
  </svg>`;
  const barOut = reduceSvgColorForPrint(bar);
  assert.match(barOut, /url\(#nc-rc-pat-0\)/);
  assert.match(barOut, /url\(#nc-rc-pat-1\)/);
  assert.match(barOut, /fill-opacity="1"/);
  assert.doesNotMatch(barOut, /<circle[^>]*fill="#4f83f1"/);

  // 3. Sticky note -> white body, keeps colored fold
  const sticky = `<svg data-nc-prefab-spec="{&quot;type&quot;:&quot;stickynote&quot;}" viewBox="0 0 256 256">
    <path d="M0 0 H256 V256 H0 Z" fill="rgb(250,231,120)" stroke="rgb(210,190,80)"/>
    <polygon points="220,256 220,220 256,220" fill="rgb(230,210,100)"/>
  </svg>`;
  const stickyOut = reduceSvgColorForPrint(sticky);
  assert.match(stickyOut, /<path[^>]*fill="#ffffff"/);
  assert.match(stickyOut, /<polygon[^>]*fill="rgb\(230,210,100\)"/);

  // 4. Textual analysis -> highlight rect turned into 2.2px underline
  const ta = `<svg data-nc-prefab-spec="{&quot;type&quot;:&quot;textual-analysis&quot;}" viewBox="0 0 400 100">
    <rect x="10" y="20" width="60" height="18" rx="4" fill="#fff169" fill-opacity="0.88"/>
  </svg>`;
  assert.match(reduceSvgColorForPrint(ta), /height="2\.2"/);

  // 5. Graph circular node -> white circle + colored rim dot
  const graph = `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="22" fill="#99edc7" stroke="#1e293b"/></svg>`;
  const graphOut = reduceSvgColorForPrint(graph);
  assert.match(graphOut, /<circle[^>]*r="22"[^>]*fill="#ffffff"/);
  assert.match(graphOut, /<circle[^>]*r="4\.5"[^>]*fill="#99edc7"/);
});

test('REDUCED_COLOR_PRINT_CSS turns highlights into underlines and strips background fills without touching raster photos', () => {
  assert.match(REDUCED_COLOR_PRINT_CSS, /mark\.md-hl\s*\{[^}]*background:\s*none/i);
  assert.match(REDUCED_COLOR_PRINT_CSS, /text-decoration:\s*underline/i);
  assert.doesNotMatch(REDUCED_COLOR_PRINT_CSS, /img\s*\{[^}]*grayscale/i);
});
