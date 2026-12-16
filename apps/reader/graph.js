import { compileFunction } from './math-eval.js';
import {
  extractPlotParams,
  compileParameterizedPlot,
  findPlotRoots,
  findPlotExtrema,
  adaptiveSimpsonIntegral,
} from './math/plot-analysis.js';

const GRID = [0.8, 0.84, 0.9, 1], AXIS = [0.2, 0.22, 0.27, 1], LABEL = [0.35, 0.37, 0.42, 1];
const LABEL_SIZE = 11;

export function niceStep(span, lines = 10) {
  const raw = span / lines, mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999);
}
const format = (v) => String(Math.round(v * 1e6) / 1e6).replace('-', '−');

function yRange(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  let lo = sorted[Math.floor(sorted.length * 0.04)], hi = sorted[Math.ceil(sorted.length * 0.96) - 1];
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  if (lo > 0 && lo < (hi - lo) * 0.6) lo = -(hi - lo) * 0.05;
  if (hi < 0 && -hi < (hi - lo) * 0.6) hi = (hi - lo) * 0.05;
  return [lo, hi];
}

const shapeLine = (a, b, kind, width, rgba, layer) => ({ points: [a, b], width, rgba, tool: 0, layer, shape: { kind, start: a, end: b } });
const textBox = (text, x, y, layer, { size = LABEL_SIZE, rgba = LABEL, math = false } = {}) => {
  const w = Math.ceil(text.length * size * 0.62 + 12), h = Math.ceil(size * 1.4 + 8);
  return { base64: '', mime: '', bounds: [x, y, w, h], layer, text: { text, font_size: size, rgba, bold: false, italic: false, font: 'Helvetica', ...(math ? { math: true } : {}) } };
};

export const GRAPH_DEFAULTS = Object.freeze({
  v: 1,
  functions: [],
  x: [-5, 5],
  y: null,
  grid: true,
  numbers: true,
  params: {},
  showRoots: false,
  showExtrema: false,
  integral: null,
});
const MORE = [[0.82, 0.29, 0.36, 1], [0.16, 0.62, 0.39, 1], [0.56, 0.31, 0.78, 1], [0.94, 0.55, 0, 1]];
export function graphSpec(value = {}) {
  const spec = { ...GRAPH_DEFAULTS, ...value };
  const range = (r, fallback) => (Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[1] > r[0] ? [r[0], r[1]] : fallback);
  const functions = (spec.functions || []).map((f) => String(f).trim()).filter(Boolean).slice(0, 6);
  const rawParams = spec.params && typeof spec.params === 'object' ? spec.params : {};
  const params = {};
  for (const name of extractPlotParams(functions)) {
    const val = Number(rawParams[name]);
    params[name] = Number.isFinite(val) ? val : 1;
  }
  const integral = spec.integral && Number.isFinite(Number(spec.integral.a)) && Number.isFinite(Number(spec.integral.b))
    ? { fn: Math.max(0, Math.min(functions.length - 1, Number(spec.integral.fn) || 0)), a: Number(spec.integral.a), b: Number(spec.integral.b) }
    : null;
  return {
    v: 1,
    functions,
    x: range(spec.x, [-5, 5]),
    y: spec.y == null ? null : range(spec.y, null),
    grid: spec.grid !== false,
    numbers: spec.numbers !== false,
    ...(Object.keys(params).length ? { params } : {}),
    ...(spec.showRoots ? { showRoots: true } : {}),
    ...(spec.showExtrema ? { showExtrema: true } : {}),
    ...(integral ? { integral } : {}),
  };
}

export function graphItems(box, spec = {}, { rgba = [0.14, 0.42, 0.81, 1], width = 2, layer = 0, id = `g${Date.now().toString(36)}` } = {}) {
  spec = graphSpec(spec);
  const [bx, by, bw, bh] = box;
  const [x0, x1] = spec.x;
  const params = spec.params || {};
  const hasParams = Object.keys(params).length > 0;
  const fns = spec.functions.map((tex) => {
    try {
      if (hasParams) {
        const compiled = compileParameterizedPlot(tex);
        return (x) => compiled(x, params);
      }
      return compileFunction(tex);
    } catch (error) {
      throw new Error(`${tex}: ${error.message}`);
    }
  });
  const samples = fns.map((fn) => Array.from({ length: 481 }, (_, i) => { const x = x0 + (x1 - x0) * i / 480; return [x, fn(x)]; }));
  samples.forEach((s, i) => { if (!s.some((p) => Number.isFinite(p[1]))) throw new Error(`${spec.functions[i]}: no values between ${format(x0)} and ${format(x1)}.`); });
  const half = (x1 - x0) * bh / bw / 2;
  const [y0, y1] = spec.y || (fns.length && yRange(samples.flat().map((s) => s[1]))) || [-half, half];
  const px = (x) => bx + (x - x0) / (x1 - x0) * bw, py = (y) => by + bh - (y - y0) / (y1 - y0) * bh;
  const frame = { points: [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh], [bx, by]], width: 0.7, rgba: GRID, tool: 0, layer, shape: { kind: 'rectangle', start: [bx, by], end: [bx + bw, by + bh] } };
  const lines = [frame], images = [];
  const sx = niceStep(x1 - x0), sy = niceStep(y1 - y0, fns.length ? 8 : Math.max(4, Math.round(10 * bh / bw)));
  if (spec.grid) {
    for (let x = Math.ceil(x0 / sx) * sx; x <= x1 + 1e-9; x += sx) lines.push(shapeLine([px(x), by], [px(x), by + bh], 'line', 0.7, GRID, layer));
    for (let y = Math.ceil(y0 / sy) * sy; y <= y1 + 1e-9; y += sy) lines.push(shapeLine([bx, py(y)], [bx + bw, py(y)], 'line', 0.7, GRID, layer));
  }
  const ax = y0 <= 0 && y1 >= 0 ? py(0) : by + bh, ay = x0 <= 0 && x1 >= 0 ? px(0) : bx;
  lines.push(shapeLine([bx, ax], [bx + bw + 10, ax], 'arrow', 1.4, AXIS, layer));
  lines.push(shapeLine([ay, by + bh], [ay, by - 10], 'arrow', 1.4, AXIS, layer));
  images.push(textBox('x', bx + bw + 6, ax + 2, layer, { size: 13, rgba: AXIS }));
  images.push(textBox('y', ay + 6, by - 24, layer, { size: 13, rgba: AXIS }));
  if (spec.numbers) {
    const every = (step, span) => (span / step > 7 ? 2 : 1);
    const ex = every(sx, x1 - x0), ey = every(sy, y1 - y0);
    const labelled = (v, step, each) => Math.abs(v) > step / 2 && Math.round(v / step) % each === 0;
    for (let x = Math.ceil(x0 / sx) * sx; x <= x1 - sx * 0.5; x += sx) if (labelled(x, sx, ex)) images.push(textBox(format(x), px(x) - 6, ax + 2, layer));
    for (let y = Math.ceil(y0 / sy) * sy; y <= y1 - sy * 0.5; y += sy) if (labelled(y, sy, ey)) images.push(textBox(format(y), ay + 3, py(y) - 18, layer));
  }
  samples.forEach((points, f) => {
    const colour = f ? MORE[(f - 1) % MORE.length] : rgba;
    let run = [];
    const flush = () => { if (run.length > 1) lines.push({ points: run, width, rgba: colour, tool: 0, layer }); run = []; };
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i], prev = points[i - 1];
      const inside = Number.isFinite(y) && y >= y0 && y <= y1;
      const jump = prev && Number.isFinite(prev[1]) && Number.isFinite(y) && Math.abs(y - prev[1]) > (y1 - y0) * 0.9;
      if (jump) flush();
      if (inside) {
        if (!run.length && prev && Number.isFinite(prev[1]) && !jump) run.push(edgePoint(prev, [x, y], y0, y1, px, py));
        run.push([px(x), py(y)]);
      } else if (run.length) {
        if (Number.isFinite(y) && !jump) run.push(edgePoint(prev, [x, y], y0, y1, px, py));
        flush();
      }
    }
    flush();
  });
  // Optional shaded definite integral & numerical area readout
  let integralArea = null;
  if (spec.integral && fns[spec.integral.fn]) {
    const fn = fns[spec.integral.fn];
    const { area, polygon } = adaptiveSimpsonIntegral(fn, spec.integral.a, spec.integral.b, { shadeSamples: 48 });
    if (Number.isFinite(area) && polygon.length >= 3) {
      integralArea = area;
      const shadeRgba = [rgba[0], rgba[1], rgba[2], 0.22];
      const clamped = polygon.map(([x, y]) => [px(x), py(Math.max(y0, Math.min(y1, y)))]);
      lines.push({ points: clamped, width: 1, rgba: shadeRgba, fill: shadeRgba, tool: 0, layer });
      images.push(textBox(`∫ = ${format(area)}`, px((spec.integral.a + spec.integral.b) / 2) - 24, by + 6, layer, { size: 11, rgba }));
    }
  }
  // Optional root & extrema annotations
  if (spec.showRoots && fns[0]) {
    for (const r of findPlotRoots(fns[0], x0, x1).slice(0, 8)) {
      images.push(textBox(`• ${format(r)}`, px(r) - 4, ax - 14, layer, { size: 10, rgba }));
    }
  }
  if (spec.showExtrema && fns[0]) {
    for (const ex of findPlotExtrema(fns[0], x0, x1).slice(0, 8)) {
      if (ex.y >= y0 && ex.y <= y1) {
        images.push(textBox(`${ex.kind === 'max' ? '▲' : '▼'} (${format(ex.x)}, ${format(ex.y)})`, px(ex.x) - 18, py(ex.y) - 16, layer, { size: 10, rgba }));
      }
    }
  }
  for (const item of [...lines, ...images]) item.part = { id, kind: 'graph', ...(item === frame ? { spec: JSON.stringify(spec) } : {}) };
  return { lines, images, range: { x: [x0, x1], y: [y0, y1] }, spec, ...(integralArea != null ? { integralArea } : {}) };
}
function edgePoint(a, b, y0, y1, px, py) {
  const edge = (b[1] > y1 || a[1] > y1) ? y1 : y0, t = (edge - a[1]) / (b[1] - a[1]);
  return [px(a[0] + (b[0] - a[0]) * t), py(edge)];
}
