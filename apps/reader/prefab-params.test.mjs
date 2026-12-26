import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PARAM_ID_RE,
  MAX_PARAMS,
  normalizeParams,
  extractSpecParams,
  paramsToValues,
  applyParamValuesToSpec,
  substituteParams,
  detectParamCandidates,
  createParamRunner,
  ensurePrefabParamStyles,
  mountPrefabParamControls,
} from './prefab-params.js';
import { wrapPrefabPayload, unwrapPrefabPayload, embedPrefabMetaInSvg, extractPrefabMetaFromSvg } from './prefab-meta.js';
import { renderVisualSvg } from './prefabs/charts/render.js';
import { render as renderLiveMath } from './prefabs/live-math/render.js';
import { buildPresetRCode, render as renderRMath, normalize as normalizeRMath } from './prefabs/r-math/render.js';
import { markdownForOffice, prefabMarkdown } from './markdown-prefab.js';
import { listModules, loadModule } from './prefab-registry.js';

await Promise.all(listModules().filter((m) => !m.loaded && m.manifest.id !== 'mermaid').map((m) => loadModule(m)));

// --- 1. Normalization & Clamping ---

test('normalizeParams validates identifiers, clamps numeric bounds, and caps count/lengths', () => {
  const raw = [
    { id: 'a', label: 'Amplitude', kind: 'slider', min: 10, max: -10, step: 0.5, value: 999, unit: 'm' },
    { id: 'a', label: 'Duplicate ignored', kind: 'number', value: 1 },
    { id: 'n', kind: 'number', min: 1, max: 100, step: 0, value: -5 },
    { id: 'mode', kind: 'select', options: ['linear', 'log', 'linear'], value: 'invalid' },
    { id: 'showGrid', kind: 'toggle', value: 1 },
    { id: 'titleText', kind: 'text', value: 'x'.repeat(500) },
    // Invalid / dangerous IDs must be rejected
    { id: '1bad', kind: 'number', value: 1 },
    { id: 'x; system("id")', kind: 'number', value: 1 },
    { id: 'foo-bar', kind: 'number', value: 1 },
    { id: '__proto__', kind: 'number', value: 1 },
    { id: 'constructor', kind: 'number', value: 1 },
    { id: '', kind: 'number', value: 1 },
  ];

  const out = normalizeParams(raw);
  assert.equal(out.length, 5);

  const a = out[0];
  assert.equal(a.id, 'a');
  assert.equal(a.min, -10);
  assert.equal(a.max, 10);
  assert.equal(a.value, 10, 'value clamped to max after min/max swap');
  assert.equal(a.unit, 'm');

  const n = out[1];
  assert.equal(n.id, 'n');
  assert.equal(n.value, 1, 'clamped to min');
  assert.ok(n.step > 0, 'non-positive step replaced with positive default');

  const mode = out[2];
  assert.equal(mode.kind, 'select');
  assert.equal(mode.options.length, 2, 'duplicate options removed');
  assert.equal(mode.value, 'linear', 'invalid select value falls back to first option');

  assert.equal(out[3].kind, 'toggle');
  assert.equal(out[3].value, true);

  assert.equal(out[4].kind, 'text');
  assert.equal(out[4].value.length, 200, 'text length capped');

  // Equal slider min/max gets expanded so slider is usable
  const flat = normalizeParams([{ id: 'k', kind: 'slider', min: 5, max: 5, value: 5 }]);
  assert.equal(flat[0].min, 5);
  assert.equal(flat[0].max, 6);

  // Max count cap
  const many = Array.from({ length: MAX_PARAMS + 10 }, (_, i) => ({ id: `p${i}`, kind: 'number', value: i }));
  assert.equal(normalizeParams(many).length, MAX_PARAMS);
  assert.deepEqual(normalizeParams(null), []);
  assert.deepEqual(normalizeParams({ not: 'an array' }), []);
  assert.ok(PARAM_ID_RE.test('valid_id_1'));
  assert.ok(!PARAM_ID_RE.test('bad id'));
});

// --- 2. Injection Safety & R/JS/Math Substitution ---

test('substituteParams safely escapes quotes, newlines, backticks, and rejects invalid ids', () => {
  const malicious = {
    'x; system("rm -rf /")': 1,
    '__proto__': 'evil',
    label: 'hello"\nsystem("pwn")\n`date`\\end',
    n: 250,
    flag: true,
    badNum: Number.NaN,
    infNum: Number.POSITIVE_INFINITY,
  };

  const rSrc = 'n <- 100\nplot(rnorm(n), main = label)';
  const rOut = substituteParams(rSrc, malicious, 'r');
  assert.ok(!rOut.includes('rm -rf'), 'invalid id rejected');
  assert.ok(!rOut.includes('__proto__'), 'prototype key rejected');
  assert.ok(!rOut.includes('badNum') && !rOut.includes('infNum'), 'non-finite numbers rejected');
  assert.match(rOut, /^label <- "hello\\"\\nsystem\(\\"pwn\\"\)\\n`date`\\\\end"/m);
  assert.match(rOut, /^flag <- TRUE$/m);
  assert.match(rOut, /^n <- 250$/m, 'top-level R assignment updated in place');
  assert.ok(!rOut.includes('n <- 100'), 'old top-level R literal replaced');
  // Ensure the escaped string stays on a single line (no raw newline breakout)
  const labelLine = rOut.split('\n').find((l) => l.startsWith('label <- '));
  assert.ok(labelLine && !labelLine.includes('\n'));

  const jsSrc = 'const k = 2;\nconsole.log(k, label);';
  const jsOut = substituteParams(jsSrc, { k: 5, label: 'a" + process.exit(1) + "`\n' }, 'js');
  assert.match(jsOut, /^const k = 5;$/m);
  assert.match(jsOut, /^const label = "a\\" \+ process\.exit\(1\) \+ \\"`\\n";$/m);

  // Math expression substitution never corrupts function names like sin(x)
  const mathOut = substituteParams('a * sin(x) + b', { a: 2.5, b: -3, sin: 99 }, 'math');
  assert.equal(mathOut, '2.5 * sin(x) + (-3)');

  // Live-math substitution updates top-level literal lines and leaves formula lines intact
  const lmOut = substituteParams('S = 1600\nt = 40\nv = S / t =', { S: 2400, t: 60 }, 'live-math');
  assert.equal(lmOut, 'S = 2400\nt = 60\nv = S / t =');
});

// --- 3. Candidate Detection ---

test('detectParamCandidates detects top-level R, JS, and live-math literals while ignoring comments and nested code', () => {
  const rCode = [
    '# comment: ignored <- 5',
    'n <- 100',
    'p = 0.3',
    'show_fit <- TRUE',
    'title <- "Sample"',
    'x <- seq(0, 10, length.out = 200)',
    'f <- function() {',
    '  inner <- 42',
    '}',
  ].join('\n');
  const rCands = detectParamCandidates(rCode, 'r');
  assert.deepEqual(rCands.map((c) => [c.id, c.kind, c.value]), [
    ['n', 'slider', 100],
    ['p', 'slider', 0.3],
    ['show_fit', 'toggle', true],
    ['title', 'text', 'Sample'],
  ]);
  assert.equal(rCands[1].min, 0);
  assert.equal(rCands[1].max, 1);

  const jsCode = 'const k = 2;\nlet active = false;\n  const nested = 9;\n// const commented = 1;';
  const jsCands = detectParamCandidates(jsCode, 'js');
  assert.deepEqual(jsCands.map((c) => [c.id, c.kind, c.value]), [
    ['k', 'slider', 2],
    ['active', 'toggle', false],
  ]);

  const lmCode = 'S = 1600\nt = 40\nv = S / t =';
  const lmCands = detectParamCandidates(lmCode, 'live-math');
  assert.deepEqual(lmCands.map((c) => [c.id, c.value]), [['S', 1600], ['t', 40]]);
});

// --- 4. Debounced Runner & Cancellation ---

test('createParamRunner debounces rapid updates, cancels stale async runs, and keeps last good output', async () => {
  const calls = [];
  const signals = [];
  const runner = createParamRunner({
    delayMs: 20,
    render: async (vals, { signal }) => {
      calls.push(vals.a);
      signals.push(signal);
      await new Promise((r) => setTimeout(r, vals.waitMs ?? 5));
      if (signal.aborted) return 'aborted';
      return `rendered:${vals.a}`;
    },
  });

  // Rapid burst within debounce window: only the last one executes
  const p1 = runner.schedule({ a: 1 });
  const p2 = runner.schedule({ a: 2 });
  const p3 = runner.schedule({ a: 3, waitMs: 5 });
  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
  assert.equal(r1.stale, true);
  assert.equal(r2.stale, true);
  assert.equal(r3.ok, true);
  assert.equal(r3.result, 'rendered:3');
  assert.equal(runner.getLastResult(), 'rendered:3');
  assert.deepEqual(calls, [3]);

  // Slow in-flight run gets aborted when a newer schedule arrives, while last good result stays intact
  const slow = runner.schedule({ a: 4, waitMs: 60 });
  await new Promise((r) => setTimeout(r, 30)); // let slow start executing
  assert.equal(runner.getLastResult(), 'rendered:3', 'last good output stays visible while computing');
  const fast = runner.schedule({ a: 5, waitMs: 5 });
  const [rSlow, rFast] = await Promise.all([slow, fast]);
  assert.equal(signals[1].aborted, true, 'stale in-flight run aborted');
  assert.equal(rSlow.stale, true);
  assert.equal(rFast.ok, true);
  assert.equal(rFast.result, 'rendered:5');
  assert.equal(runner.getLastResult(), 'rendered:5');

  // Cancel prevents pending run
  const pCancel = runner.schedule({ a: 6 });
  runner.cancel();
  const rCancel = await pCancel;
  assert.equal(rCancel.stale, true);
  assert.equal(runner.isPending(), false);
});

// --- 5. Prefab Integration (Plot, Histogram, Live-Math, R-Math, v2 Meta) & Backward Compatibility ---

test('plot, histogram, live-math, and r-math render with parameters and leave legacy prefabs untouched', () => {
  // Legacy plot without params works identically
  const legacyPlot = { type: 'plot', title: 'Legacy', xMin: -2, xMax: 2, yMin: -2, yMax: 4, functions: [{ expr: 'x^2', label: 'x^2' }] };
  const legacyOut = renderVisualSvg(legacyPlot);
  assert.ok(legacyOut?.svg.startsWith('<svg'));
  assert.equal(extractSpecParams(legacyPlot).length, 0);

  // Parameterized plot updates curve when parameter changes
  const paramPlot = {
    type: 'plot',
    title: 'Parabola',
    xMin: -4,
    xMax: 4,
    yMin: -4,
    yMax: 10,
    functions: [{ expr: 'a * x^2 + b', label: 'f(x)' }],
    params: [
      { id: 'a', label: 'a', kind: 'slider', min: -3, max: 3, step: 0.5, value: 1 },
      { id: 'b', label: 'b', kind: 'slider', min: -3, max: 3, step: 0.5, value: 0 },
    ],
  };
  const svgA1 = renderVisualSvg(paramPlot).svg;
  const svgA2 = renderVisualSvg(applyParamValuesToSpec(paramPlot, { a: 2, b: 1 })).svg;
  assert.notEqual(svgA1, svgA2, 'changing plot parameter changes rendered curve');

  // Parameterized bar chart
  const paramBar = {
    type: 'bar',
    title: 'Scaled',
    bins: [{ label: 'A', value: 'k * 2' }, { label: 'B', value: 'k * 5' }],
    params: [{ id: 'k', kind: 'slider', min: 1, max: 10, step: 1, value: 2 }],
  };
  assert.match(renderVisualSvg(paramBar).svg, />4<\/text>/);
  assert.match(renderVisualSvg(applyParamValuesToSpec(paramBar, { k: 3 })).svg, />15<\/text>/);

  // Live-Math with params
  const lmSpec = {
    type: 'live-math',
    title: 'Speed',
    lines: ['S = 1600', 't = 40', 'v = S / t ='],
    params: [
      { id: 'S', kind: 'slider', min: 100, max: 5000, step: 100, value: 2000 },
      { id: 't', kind: 'slider', min: 10, max: 100, step: 10, value: 50 },
    ],
  };
  assert.match(renderLiveMath(lmSpec).svg, />40<\/text>/);
  assert.match(renderLiveMath(applyParamValuesToSpec(lmSpec, { S: 3000, t: 30 })).svg, />100<\/text>/);

  // R-Math custom & preset with paramDefs
  const rCustom = {
    type: 'r_figure',
    preset: 'custom',
    rCode: 'n <- 50\nhist(rnorm(n))',
    paramDefs: [{ id: 'n', kind: 'slider', min: 10, max: 500, step: 10, value: 200 }],
  };
  assert.match(buildPresetRCode(rCustom), /^n <- 200$/m);
  assert.match(renderRMath(rCustom).svg, /n &lt;- 200/);

  const rNormal = normalizeRMath({
    type: 'r_figure',
    preset: 'normal',
    params: { mean: 0, sd: 1, from: -1.96, to: 1.96, region: 'between' },
    paramDefs: [{ id: 'mean', kind: 'slider', min: -5, max: 5, step: 0.5, value: 2.5 }],
  });
  assert.match(buildPresetRCode(rNormal), /mean = 2\.5/);
  assert.match(renderRMath(rNormal).svg, /N\(2\.5, 1\)/);

  // v2 metadata container carries params cleanly without touching legacy specs
  const wrapped = wrapPrefabPayload(paramPlot);
  assert.ok(wrapped.interpreter.capabilities.includes('interactive-params'));
  assert.equal(wrapped.params.length, 2);
  const unwrapped = unwrapPrefabPayload(wrapped);
  assert.equal(unwrapped.params.length, 2);
  const svgWithMeta = embedPrefabMetaInSvg(svgA1, wrapped);
  assert.equal(extractPrefabMetaFromSvg(svgWithMeta).params.length, 2);

  const wrappedLegacy = wrapPrefabPayload(legacyPlot);
  assert.ok(!wrappedLegacy.interpreter.capabilities.includes('interactive-params'));
  assert.equal(wrappedLegacy.params, undefined);
});

// --- 6. Export Exclusion of Controls & DOM Control Mounting ---

test('static exports never include interactive control chrome and print CSS hides .nc-prefab-params', async () => {
  const paramPlot = {
    type: 'plot',
    title: 'Export Check',
    xMin: -4,
    xMax: 4,
    yMin: -4,
    yMax: 10,
    functions: [{ expr: 'a * x^2', label: 'f(x)' }],
    params: [{ id: 'a', label: 'Scale', kind: 'slider', min: 0.5, max: 3, step: 0.5, value: 1.5, unit: 'x' }],
  };

  // Markdown + Office export
  const md = (await prefabMarkdown({ spec: paramPlot })).trim();
  let exportedSvg = '';
  await markdownForOffice(md, async (uri) => {
    exportedSvg = decodeURIComponent(uri.slice(uri.indexOf(',') + 1));
    return 'data:image/png;base64,AAAA';
  });
  assert.ok(exportedSvg.startsWith('<svg'));
  assert.ok(!exportedSvg.includes('nc-prefab-params'), 'static export SVG has no param control strip');
  assert.ok(!/<input\b|<select\b|<button\b/i.test(exportedSvg), 'static export SVG has no form controls');

  // Minimal DOM mock to verify print CSS rule + mountPrefabParamControls behavior
  const makeEl = (tag, doc) => {
    const el = {
      tagName: tag.toUpperCase(),
      ownerDocument: doc,
      className: '',
      dataset: {},
      style: {},
      attrs: {},
      children: [],
      listeners: {},
      textContent: '',
      value: '',
      checked: false,
      open: false,
      append(...nodes) { this.children.push(...nodes); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      dispatch(ev) { for (const fn of this.listeners[ev] || []) fn({ preventDefault() {}, stopPropagation() {} }); },
      remove() { this._removed = true; },
    };
    return el;
  };
  const fakeDoc = {
    head: {
      children: [],
      append(node) { this.children.push(node); },
    },
    querySelector(sel) {
      if (sel.includes('data-nc-prefab-params-css')) {
        return this.head.children.find((n) => n.dataset.ncPrefabParamsCss === '1') || null;
      }
      return null;
    },
    createElement(tag) { return makeEl(tag, this); },
  };

  ensurePrefabParamStyles(fakeDoc);
  ensurePrefabParamStyles(fakeDoc); // idempotent
  assert.equal(fakeDoc.head.children.length, 1);
  assert.match(fakeDoc.head.children[0].textContent, /@media print[\s\S]*\.nc-prefab-params[\s\S]*display:\s*none\s*!important/);

  // Legacy prefab without params mounts nothing
  const host = makeEl('div', fakeDoc);
  assert.equal(mountPrefabParamControls(host, { type: 'plot' }), null);
  assert.equal(host.children.length, 0);

  // Parameterized prefab mounts controls, handles change, reset, and keep
  const changes = [];
  const kept = [];
  const handle = mountPrefabParamControls(host, paramPlot, {
    onChange: (vals) => changes.push(vals),
    onKeep: (vals) => kept.push(vals),
  });
  assert.ok(handle);
  assert.equal(host.children.length, 1);
  assert.deepEqual(handle.getValues(), { a: 1.5 });

  handle.setValues({ a: 2.5 });
  assert.deepEqual(handle.getValues(), { a: 2.5 });
  assert.deepEqual(changes.at(-1), { a: 2.5 });

  handle.reset();
  assert.deepEqual(handle.getValues(), { a: 1.5 });

  // Trigger Keep values button
  const summary = handle.el.children[0];
  const actions = summary.children[2];
  const keepBtn = actions.children[1];
  handle.setValues({ a: 3 });
  keepBtn.dispatch('click');
  assert.deepEqual(kept, [{ a: 3 }]);
  handle.reset();
  assert.deepEqual(handle.getValues(), { a: 3 }, 'Reset restores kept values after Keep values');
});
