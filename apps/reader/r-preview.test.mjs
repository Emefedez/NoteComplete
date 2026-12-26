import test from 'node:test';
import assert from 'node:assert/strict';
import { presetPreview, dnorm, dt, dchisq, dbinom, quantile } from './prefabs/r-math/preview.js';
import { render, normalize, buildPresetRCode, resolveBoxplotGroups, safeColor, COLOR_PALETTES } from './prefabs/r-math/render.js';

const integrate = (fn, lo, hi, n = 20000) => { let s = 0; const h = (hi - lo) / n; for (let i = 0; i < n; i++) s += fn(lo + (i + 0.5) * h) * h; return s; };

test('R preview densities are the distributions R draws', () => {
  assert.ok(Math.abs(integrate((x) => dnorm(x, 3, 2), -20, 26) - 1) < 1e-6);
  assert.ok(Math.abs(dt(0, 1) - 1 / Math.PI) < 1e-9, 't with 1 df is Cauchy');
  assert.ok(Math.abs(integrate((x) => dt(x, 12), -200, 200) - 1) < 1e-4);
  assert.ok(Math.abs(dchisq(2, 2) - 0.5 * Math.exp(-1)) < 1e-9);
  assert.ok(Math.abs(integrate((x) => dchisq(x, 5), 0, 80) - 1) < 1e-5);
  const pmf = Array.from({ length: 16 }, (_, k) => dbinom(k, 15, 0.4));
  assert.ok(Math.abs(pmf.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(Math.abs(dbinom(6, 15, 0.4) - 0.2065976) < 1e-6, 'dbinom(6, 15, 0.4) in R');
  assert.deepEqual([0.25, 0.5, 0.75].map((q) => quantile([14, 15, 16, 17, 18, 19, 21], q)), [15.5, 17, 18.5]);
});

test('each preset previews its own plot, from its parameters', () => {
  const box = [50, 40, 450, 240];
  const of = (preset, params = {}, extra = {}) => presetPreview(normalize({ preset, params, ...extra }), box);
  assert.match(of('normal'), /<polygon[^>]*fill-opacity="0.22"/, 'normal: shaded region');
  assert.doesNotMatch(of('normal', { region: 'none' }), /<polygon/, 'no region: no shading');
  assert.match(of('t', { df: 4 }), /df = 4/);
  assert.match(of('chisq', { df: 1 }), /<polyline/, 'chi-squared with 1 df still draws');
  assert.equal((of('binomial', { size: 10, prob: 0.5 }).match(/<rect/g) || []).length, 11, 'binomial: a bar per k');
  const hist = of('histogram', { values: '1 2 2 3 3 3 4 4 5', bins: 5 });
  assert.equal((hist.match(/<rect/g) || []).length, 5, 'histogram: a bar per bin');
  assert.match(hist, /<polyline/, 'with its density line');
  assert.doesNotMatch(of('histogram', { density: false }), /<polyline/);
  const boxes = of('boxplot', { labelA: 'Antes', labelB: 'Después' });
  assert.equal((boxes.match(/<rect/g) || []).length, 2, 'boxplot: two boxes');
  assert.match(boxes, /Antes/);
  assert.match(boxes, /Después/);
  const scatter = of('scatter', { x: '1 2 3', y: '2 4 6' });
  assert.equal((scatter.match(/<circle/g) || []).length, 3);
  assert.match(scatter, /y = 0 \+ 2x/, 'the fitted line, as lm gives it');
  assert.match(of('custom', {}, { rCode: 'curve(sin, 0, pi)\nabline(h = 0)' }), /curve\(sin, 0, pi\)/, 'custom: its code');
  for (const preset of ['normal', 't', 'chisq', 'binomial', 'histogram', 'boxplot', 'scatter', 'custom']) assert.doesNotMatch(of(preset), /NaN|Infinity/, preset);
});

test('the card before R has run shows the preset preview; a rendered figure is kept', () => {
  assert.match(render({ preset: 'binomial' }).svg, /Binomial PMF[\s\S]*<rect[\s\S]*<rect/);
  assert.match(render({ preset: 'boxplot' }).svg, /Group A/);
});

test('an emptied data field uses the preset data, in R code and preview alike', async () => {
  assert.match(buildPresetRCode({ preset: 'histogram', params: { values: '' } }), /v <- c\(12, 15/);
  assert.match(buildPresetRCode({ preset: 'scatter', params: { x: ' ', y: '' } }), /x <- c\(1, 2, 3/);
  assert.equal((presetPreview(normalize({ preset: 'boxplot', params: { groupA: '' } }), [0, 0, 400, 200]).match(/<rect/g) || []).length, 2);
});

test('boxplot comparison supports 3+ arbitrary groups with distinct per-group colors in R code and SVG preview', () => {
  const spec = {
    preset: 'boxplot',
    title: 'Multi-Group Study',
    params: {
      groups: [
        { name: 'Control', values: '10, 12, 14, 15, 13', color: '#245dc4' },
        { name: 'Low Dose', values: '15, 17, 18, 20, 19', color: '#d97706' },
        { name: 'High Dose', values: '21, 24, 25, 23, 27', color: '#16a34a' },
        { name: 'Follow-up', values: '18, 20, 22, 19, 21', color: '#9333ea' },
      ],
      ylab: 'Response',
      showMean: true,
    },
  };
  const rCode = buildPresetRCode(spec);
  assert.match(rCode, /box_cols <- c\("#245dc4", "#d97706", "#16a34a", "#9333ea"\)/);
  assert.match(rCode, /"Control" = c\(10, 12, 14, 15, 13\)/);
  assert.match(rCode, /"Follow-up" = c\(18, 20, 22, 19, 21\)/);
  assert.match(rCode, /col = adjustcolor\(box_cols, alpha\.f = 0\.35\), border = box_cols/);
  assert.match(rCode, /points\(seq_along\(groups\), sapply\(groups, mean\)/);

  const preview = presetPreview(normalize(spec), [50, 40, 450, 240]);
  assert.equal((preview.match(/<rect/g) || []).length, 4, 'draws one box per group');
  assert.match(preview, /fill="#245dc4"[^>]*stroke="#245dc4"/);
  assert.match(preview, /fill="#d97706"[^>]*stroke="#d97706"/);
  assert.match(preview, /fill="#16a34a"[^>]*stroke="#16a34a"/);
  assert.match(preview, /fill="#9333ea"[^>]*stroke="#9333ea"/);
  assert.match(preview, /Control/);
  assert.match(preview, /Low Dose/);
  assert.match(preview, /High Dose/);
  assert.doesNotMatch(preview, /NaN|Infinity/);

  // Also works when colors are passed as a separate params.colors array
  const withColorsArray = {
    preset: 'boxplot',
    params: {
      groups: [
        { name: 'A', values: '1, 2, 3, 4' },
        { name: 'B', values: '5, 6, 7, 8' },
        { name: 'C', values: '9, 10, 11, 12' },
      ],
      colors: ['#0072b2', '#e69f00', '#009e73'],
    },
  };
  assert.match(buildPresetRCode(withColorsArray), /box_cols <- c\("#0072b2", "#e69f00", "#009e73"\)/);
  const previewColorsArr = presetPreview(normalize(withColorsArray), [50, 40, 450, 240]);
  assert.match(previewColorsArr, /fill="#0072b2"/);
  assert.match(previewColorsArr, /fill="#e69f00"/);
  assert.match(previewColorsArr, /fill="#009e73"/);
});

test('legacy boxplot spec with single color stays backward compatible', () => {
  const legacy = {
    preset: 'boxplot',
    params: {
      labelA: 'Baseline',
      groupA: '14, 16, 15, 19, 18',
      labelB: 'Post',
      groupB: '20, 22, 24, 21, 25',
      ylab: 'Score',
      color: '#b83228',
    },
  };
  const groups = resolveBoxplotGroups(legacy.params);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].color, '#b83228');
  assert.equal(groups[1].color, '#1d7a4a');

  const rCode = buildPresetRCode(legacy);
  assert.match(rCode, /box_cols <- c\("#b83228", "#1d7a4a"\)/);
  assert.match(rCode, /print\(t\.test\(groups\[\[1\]\], groups\[\[2\]\]\)\)/);

  const preview = presetPreview(normalize(legacy), [50, 40, 450, 240]);
  assert.equal((preview.match(/<rect/g) || []).length, 2);
  assert.match(preview, /fill="#b83228"/);
  assert.match(preview, /fill="#1d7a4a"/);
  assert.match(preview, /Baseline/);
  assert.match(preview, /Post/);
});

test('boxplot options (horizontal, notch, grid) emit valid R code and clean SVG preview', () => {
  const spec = {
    preset: 'boxplot',
    params: {
      groups: [
        { name: 'North', values: '12, 15, 14, 18', color: '#0072b2' },
        { name: 'South', values: '19, 22, 20, 25', color: '#e69f00' },
      ],
      horizontal: true,
      notch: true,
      grid: false,
      ylab: 'Temp',
    },
  };
  const rCode = buildPresetRCode(spec);
  assert.match(rCode, /horizontal = TRUE/);
  assert.match(rCode, /notch = TRUE/);
  assert.doesNotMatch(rCode, /grid\(/);

  const preview = presetPreview(normalize(spec), [50, 40, 450, 240]);
  assert.equal((preview.match(/<rect/g) || []).length, 2);
  assert.doesNotMatch(preview, /NaN|Infinity/);
});

test('palette and color sanitization rejects invalid colors and R code injection', () => {
  assert.equal(safeColor('#245dc4'), '#245dc4');
  assert.equal(safeColor('  #AABBCC  '), '#AABBCC');
  assert.equal(safeColor('#ff0000"); system("id")', '#123456'), '#123456');
  assert.equal(safeColor('red; unlink("/")', '#123456'), '#123456');
  assert.equal(safeColor('javascript:alert(1)', '#123456'), '#123456');
  assert.equal(safeColor('#fff', '#123456'), '#123456');

  const malicious = {
    preset: 'boxplot',
    params: {
      palette: 'colorblind',
      groups: [
        { name: 'A', values: '1, 2, 3', color: '#ff0000"); system("rm -rf /")' },
        { name: 'B', values: '4, 5, 6', color: 'not-a-hex' },
        { name: 'C', values: '7, 8, 9', color: '#16a34a' },
      ],
      colors: ['evil()', 'url(javascript:alert(1))'],
    },
  };
  const rCode = buildPresetRCode(malicious);
  assert.doesNotMatch(rCode, /system\(|rm -rf|not-a-hex|evil\(|javascript:/);
  assert.match(
    rCode,
    new RegExp(`box_cols <- c\\("${COLOR_PALETTES.colorblind.colors[0]}", "${COLOR_PALETTES.colorblind.colors[1]}", "#16a34a"\\)`),
  );

  const preview = presetPreview(normalize(malicious), [50, 40, 450, 240]);
  assert.doesNotMatch(preview, /system\(|javascript:|not-a-hex|evil\(/);
  assert.match(preview, new RegExp(`fill="${COLOR_PALETTES.colorblind.colors[0]}"`));
  assert.match(preview, new RegExp(`fill="${COLOR_PALETTES.colorblind.colors[1]}"`));
  assert.match(preview, /fill="#16a34a"/);
});
