import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySelection,
  extractCsv,
  extractLatex,
  tryEvaluateMath,
  runPdfAction,
} from './pdf-actions.js';

// --- 1. Six actionable content kinds ---

test('classifies fenced and unfenced code snippets accurately', () => {
  const fenced = classifySelection('```python\ndef fib(n):\n    return n if n < 2 else fib(n-1) + fib(n-2)\n```');
  assert.equal(fenced.kind, 'code');
  assert.ok(fenced.confidence >= 0.9);
  assert.equal(fenced.meta.language, 'python');
  assert.deepEqual(fenced.actions.map((a) => a.id), ['copy-code', 'explain-code', 'edit-copy']);

  const js = classifySelection('const sum = (a, b) => {\n  return a + b;\n};');
  assert.equal(js.kind, 'code');
  assert.equal(js.meta.language, 'js');

  const cpp = classifySelection('#include <iostream>\nint main() { std::cout << "hi"; return 0; }');
  assert.equal(cpp.kind, 'code');
  assert.equal(cpp.meta.language, 'c');

  const rust = classifySelection('pub fn add(a: i32, b: i32) -> i32 { a + b }');
  assert.equal(rust.kind, 'code');
  assert.equal(rust.meta.language, 'rust');
});

test('classifies LaTeX, Unicode math, and plottable equations', () => {
  const latex = classifySelection('$\\int_0^1 x^2 \\, dx = \\frac{1}{3}$');
  assert.equal(latex.kind, 'equation');
  assert.ok(latex.confidence >= 0.9);
  assert.deepEqual(latex.actions.map((a) => a.id), ['copy-latex', 'evaluate-math', 'explain-math']);

  const plottable = classifySelection('f(x) = x² + 2x - 1');
  assert.equal(plottable.kind, 'equation');
  assert.equal(plottable.meta.plottable, true);
  assert.equal(plottable.meta.plotExpr, 'x^2 + 2x - 1');
  assert.ok(plottable.actions.some((a) => a.id === 'plot-math'));

  const yEq = classifySelection('y = sin(x) + 0.5');
  assert.equal(yEq.kind, 'equation');
  assert.equal(yEq.meta.plottable, true);
  assert.equal(yEq.meta.plotExpr, 'sin(x) + 0.5');

  const evaluable = classifySelection('(3 + 5) × 2³');
  assert.equal(evaluable.kind, 'equation');
  assert.deepEqual(evaluable.meta.eval, { ok: true, value: 64 });
  assert.equal(evaluable.actions.find((a) => a.id === 'evaluate-math')?.label, '= 64');
});

test('classifies pipe, TSV, and space-aligned tables', () => {
  const md = classifySelection('| Name | Score |\n| --- | --- |\n| Ana | 95 |\n| Luis | 88 |');
  assert.equal(md.kind, 'table');
  assert.equal(md.meta.rows, 3);
  assert.equal(md.meta.cols, 2);
  assert.deepEqual(md.actions.map((a) => a.id), ['copy-csv', 'open-table']);

  const tsv = classifySelection('Item\tQty\tPrice\nApple\t3\t1.50\nBread\t1\t2.25');
  assert.equal(tsv.kind, 'table');
  assert.equal(tsv.meta.rows, 3);
  assert.equal(tsv.meta.cols, 3);

  const aligned = classifySelection('Ciudad      Población   País\nMadrid      3300000     España\nValencia    800000      España');
  assert.equal(aligned.kind, 'table');
  assert.equal(aligned.meta.rows, 3);
  assert.equal(aligned.meta.cols, 3);
});

test('classifies English and Spanish exercises and numbered problems', () => {
  const en = classifySelection('Exercise 3.2: Find all eigenvalues of the matrix A = [[2, 1], [1, 2]].');
  assert.equal(en.kind, 'exercise');
  assert.equal(en.meta.number, '3.2');
  assert.deepEqual(en.actions.map((a) => a.id), ['hint-exercise', 'solve-exercise', 'similar-exercise']);

  const es = classifySelection('Problema 2. Calcula la integral definida de f(x) = x^2 entre 0 y 3.');
  assert.equal(es.kind, 'exercise');
  assert.equal(es.meta.number, '2');

  const q = classifySelection('Q4. Prove that √2 is irrational.');
  assert.equal(q.kind, 'exercise');
  assert.equal(q.meta.number, '4');

  const verbQ = classifySelection('Compute the derivative of ln(x^2 + 1) with respect to x?');
  assert.equal(verbQ.kind, 'exercise');
});

test('classifies definitions, theorems, lemmas, and Spanish definitions', () => {
  const def = classifySelection('Definition 1.4 (Compactness): A topological space is compact if every open cover has a finite subcover.');
  assert.equal(def.kind, 'definition');
  assert.equal(def.meta.term, 'Compactness');
  assert.deepEqual(def.actions.map((a) => a.id), ['flashcard-definition', 'explain-definition']);

  const thm = classifySelection('Theorem: Every bounded monotonic sequence of real numbers converges.');
  assert.equal(thm.kind, 'definition');

  const esDef = classifySelection('La entropía se define como una medida del desorden o incertidumbre de un sistema.');
  assert.equal(esDef.kind, 'definition');
  assert.equal(esDef.meta.term, 'entropía');

  const colon = classifySelection('Idempotence: An operation that produces the same result when applied multiple times.');
  assert.equal(colon.kind, 'definition');
  assert.equal(colon.meta.term, 'Idempotence');
});

test('classifies citations, DOIs, arXiv IDs, ISBNs, and URLs as references', () => {
  const bib = classifySelection('[1] A. Vaswani et al., Attention Is All You Need, NeurIPS 2017.');
  assert.equal(bib.kind, 'reference');
  assert.deepEqual(bib.actions.map((a) => a.id), ['copy-citation']);

  const authorYear = classifySelection('(Smith et al., 2024)');
  assert.equal(authorYear.kind, 'reference');

  const esCite = classifySelection('(García y López, 2023, pp. 12–18)');
  assert.equal(esCite.kind, 'reference');

  const doi = classifySelection('doi:10.1038/s41586-020-2649-2');
  assert.equal(doi.kind, 'reference');
  assert.equal(doi.meta.url, 'https://doi.org/10.1038/s41586-020-2649-2');
  assert.deepEqual(doi.actions.map((a) => a.id), ['copy-citation', 'open-link']);

  const arxiv = classifySelection('arXiv:2303.08774v2');
  assert.equal(arxiv.kind, 'reference');
  assert.equal(arxiv.meta.url, 'https://arxiv.org/abs/2303.08774v2');

  const isbn = classifySelection('ISBN 978-0-262-03384-8');
  assert.equal(isbn.kind, 'reference');

  const url = classifySelection('https://example.org/docs/paper.pdf');
  assert.equal(url.kind, 'reference');
  assert.equal(url.meta.url, 'https://example.org/docs/paper.pdf');
});

// --- 2. Plain prose non-false-positives ---

test('keeps plain prose, dates, bare numbers, and mixed-script sentences as prose', () => {
  const cases = [
    '',
    '   ',
    'The quick brown fox jumps over the lazy dog.',
    'The function of a class in society is to const-antly evolve over time.',
    'En un lugar de la Mancha, de cuyo nombre no quiero acordarme.',
    'What time does the library close today?',
    '2024',
    '2024-12-24',
    '12/24/2026',
    'Note: remember to review chapter three before Friday.',
    '学习笔记 and ordinary English prose mixed together without formulas.',
  ];
  for (const sample of cases) {
    const res = classifySelection(sample);
    assert.equal(res.kind, 'prose', `expected prose for: ${JSON.stringify(sample)}, got ${res.kind}`);
    assert.equal(res.actions.length, 0);
  }
});

// --- 3. extractCsv ---

test('extractCsv outputs clean RFC-4180 CSV with proper escaping', () => {
  const md = '| Item | Note | Price |\n|---|---|---|\n| Coffee, dark | "Roast" | 4.50 |\n| Tea | Green | 3.00 |';
  assert.equal(
    extractCsv(md),
    'Item,Note,Price\n"Coffee, dark","""Roast""",4.50\nTea,Green,3.00',
  );

  const tsv = 'A\tB\n1\t2,3';
  assert.equal(extractCsv(tsv), 'A,B\n1,"2,3"');
  assert.equal(extractCsv('not a table'), '');
});

// --- 4. extractLatex ---

test('extractLatex converts Unicode symbols, Greek, scripts, and roots to LaTeX', () => {
  assert.equal(extractLatex('$\\frac{a}{b}$'), '\\frac{a}{b}');
  assert.equal(extractLatex('α² + β² ≤ γ'), '\\alpha^2 + \\beta^2 \\le \\gamma');
  assert.equal(extractLatex('∑ a₁₀ · √(x + 1) ≠ ∞'), '\\sum a_{10} \\cdot \\sqrt{x + 1} \\neq \\infty');
  assert.equal(extractLatex('½ × 4 = 2'), '\\frac{1}{2} \\times 4 = 2');
});

// --- 5. tryEvaluateMath (including unsafe input rejection) ---

test('tryEvaluateMath evaluates valid arithmetic, trig, and LaTeX safely', () => {
  assert.deepEqual(tryEvaluateMath('2 + 3 * 4'), { ok: true, value: 14 });
  assert.deepEqual(tryEvaluateMath('(2 + 3) * 4'), { ok: true, value: 20 });
  assert.deepEqual(tryEvaluateMath('2^3^2'), { ok: true, value: 512 });
  assert.deepEqual(tryEvaluateMath('-3^2 + 10'), { ok: true, value: 1 });
  assert.deepEqual(tryEvaluateMath('5! / 10'), { ok: true, value: 12 });
  assert.deepEqual(tryEvaluateMath('sin(pi / 2) + cos(0)'), { ok: true, value: 2 });
  assert.deepEqual(tryEvaluateMath('sin(pi)'), { ok: true, value: 0 });
  assert.deepEqual(tryEvaluateMath('0.1 + 0.2'), { ok: true, value: 0.3 });
  assert.deepEqual(tryEvaluateMath('$\\frac{3 + 5}{2} + \\sqrt{9}$'), { ok: true, value: 7 });
  assert.deepEqual(tryEvaluateMath('2³ + √16 ='), { ok: true, value: 12 });
  assert.deepEqual(tryEvaluateMath('2(3 + 4)'), { ok: true, value: 14 });
});

test('tryEvaluateMath rejects unsafe, symbolic, or malformed inputs', () => {
  const bad = [
    'process.exit(1)',
    'globalThis.constructor("return 1")()',
    'eval("2+2")',
    'alert(1)',
    '__proto__',
    'constructor',
    'x + 1',
    'y = 2 + 2',
    '1 / 0',
    'sqrt(-1)',
    '(-1)!',
    '('.repeat(40) + '1' + ')'.repeat(40),
    '1+'.repeat(200) + '1',
    '',
  ];
  for (const expr of bad) {
    assert.deepEqual(tryEvaluateMath(expr), { ok: false }, `expected rejection for: ${expr}`);
  }
});

// --- 6. runPdfAction dispatch ---

test('runPdfAction dispatches actions to host capabilities cleanly', async () => {
  const copied = [];
  const drafts = [];
  const plotted = [];
  const tables = [];
  const cards = [];
  const notes = [];
  const opened = [];
  const statuses = [];

  const host = {
    copyText: async (v) => copied.push(v),
    draftSelection: async (p) => drafts.push(p),
    plotFunction: async (e) => plotted.push(e),
    openAsTable: async (m) => tables.push(m),
    createFlashcard: async (c) => cards.push(c),
    insertCodeNote: async (code, lang) => notes.push({ code, lang }),
    openExternal: (u) => opened.push(u),
    status: (m) => statuses.push(m),
  };

  const eq = classifySelection('f(x) = x^2 - 1');
  await runPdfAction('plot-math', eq, host);
  assert.deepEqual(plotted, ['x^2 - 1']);

  const arith = classifySelection('2 + 3 * 4');
  await runPdfAction('evaluate-math', arith, host);
  assert.equal(copied.at(-1), '14');

  const tbl = classifySelection('A\tB\n1\t2');
  await runPdfAction('open-table', tbl, host);
  assert.equal(tables.length, 1);
  assert.deepEqual(tables[0].cells, [['A', 'B'], ['1', '2']]);

  const def = classifySelection('Definition (Group): A set with an associative binary operation.');
  await runPdfAction('flashcard-definition', def, host);
  assert.deepEqual(cards, [{ front: 'Group', back: 'A set with an associative binary operation.' }]);

  const code = classifySelection('```js\nconst x = 1;\n```');
  await runPdfAction('edit-copy', code, host);
  assert.deepEqual(notes, [{ code: 'const x = 1;', lang: 'js' }]);

  const ref = classifySelection('doi:10.1000/xyz123');
  await runPdfAction('open-link', ref, host);
  assert.deepEqual(opened, ['https://doi.org/10.1000/xyz123']);

  const ex = classifySelection('Exercise 1: Prove that 1 + 1 = 2.');
  await runPdfAction('hint-exercise', ex, host);
  assert.match(drafts.at(-1), /hint/i);
});
