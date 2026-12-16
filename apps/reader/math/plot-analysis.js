import { parseAst, evalAst, collectVars } from './cas.js';

function stripFunctionPrefix(expr) {
  return String(expr ?? '')
    .replace(/^\s*\$+|\$+\s*$/g, '')
    .replace(/^\s*(?:y|[a-zA-Z]\s*\(\s*x\s*\))\s*=\s*/i, '')
    .trim();
}

/**
 * Extract tunable parameter names (excluding the independent variable, e.g. 'x', and constants).
 * Example: ["a*sin(b*x) + c"] -> ['a', 'b', 'c']
 */
export function extractPlotParams(expressions, independentVar = 'x') {
  const list = Array.isArray(expressions) ? expressions : [expressions];
  const seen = new Set();
  for (const raw of list) {
    const cleaned = stripFunctionPrefix(raw);
    if (!cleaned) continue;
    try {
      const ast = parseAst(cleaned);
      for (const v of collectVars(ast)) {
        if (v !== independentVar && v !== 'e') seen.add(v);
      }
    } catch {
      // Ignore incomplete expressions while user is typing.
    }
  }
  return [...seen].sort();
}

/**
 * Compile a plot expression supporting arbitrary parameter bindings (for live sliders).
 */
export function compileParameterizedPlot(expr, { independentVar = 'x', angleUnit = 'rad' } = {}) {
  const cleaned = stripFunctionPrefix(expr);
  const ast = parseAst(cleaned);
  return (x, params = {}) => evalAst(ast, { ...params, [independentVar]: x }, { angleUnit });
}

/**
 * Find real roots of f(x) in [xMin, xMax] using sign-change scan + bisection.
 */
export function findPlotRoots(fn, xMin, xMax, { samples = 400, tol = 1e-6 } = {}) {
  const roots = [];
  const push = (r) => {
    if (!Number.isFinite(r)) return;
    const clean = Math.abs(r) < 1e-10 ? 0 : r;
    if (!roots.some((u) => Math.abs(u - clean) < 1e-4)) roots.push(clean);
  };
  const step = (xMax - xMin) / samples;
  let px = xMin, py = fn(xMin);
  if (Number.isFinite(py) && Math.abs(py) < tol) push(px);
  for (let i = 1; i <= samples; i++) {
    const x = xMin + i * step;
    const y = fn(x);
    if (Number.isFinite(y) && Math.abs(y) < tol) {
      push(x);
    } else if (Number.isFinite(py) && Number.isFinite(y) && py * y < 0) {
      let lo = px, hi = x, yLo = py;
      for (let it = 0; it < 48; it++) {
        const mid = 0.5 * (lo + hi);
        const ym = fn(mid);
        if (!Number.isFinite(ym)) break;
        if (Math.abs(ym) < 1e-12) { lo = hi = mid; break; }
        if (yLo * ym <= 0) hi = mid; else { lo = mid; yLo = ym; }
      }
      const root = 0.5 * (lo + hi);
      if (Math.abs(fn(root)) < 1e-3) push(root);
    }
    px = x; py = y;
  }
  return roots.sort((a, b) => a - b);
}

/**
 * Find local minima & maxima of f(x) in [xMin, xMax] via central-difference derivative roots.
 */
export function findPlotExtrema(fn, xMin, xMax, { samples = 400 } = {}) {
  const h = Math.max(1e-5, (xMax - xMin) * 1e-5);
  const df = (x) => (fn(x + h) - fn(x - h)) / (2 * h);
  const crit = findPlotRoots(df, xMin + h, xMax - h, { samples, tol: 1e-5 });
  const extrema = [];
  for (const x of crit) {
    const y = fn(x);
    const d2 = (fn(x + h) - 2 * y + fn(x - h)) / (h * h);
    if (!Number.isFinite(y) || !Number.isFinite(d2) || Math.abs(d2) < 1e-4) continue;
    extrema.push({ x, y, kind: d2 > 0 ? 'min' : 'max' });
  }
  return extrema;
}

/**
 * Find intersections between two functions f1(x) and f2(x) in [xMin, xMax].
 */
export function findPlotIntersections(f1, f2, xMin, xMax, opts = {}) {
  const xs = findPlotRoots((x) => f1(x) - f2(x), xMin, xMax, opts);
  return xs
    .map((x) => ({ x, y: f1(x) }))
    .filter((pt) => Number.isFinite(pt.y));
}

/**
 * Adaptive Simpson definite integral over [a, b], plus polygon samples for shading.
 */
export function adaptiveSimpsonIntegral(fn, a, b, { tol = 1e-6, maxDepth = 12, shadeSamples = 80 } = {}) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Invalid bounds');
  const sign = a <= b ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  if (lo === hi) return { area: 0, polygon: [] };

  function simpson(x0, x2, y0, y1, y2) {
    return ((x2 - x0) / 6) * (y0 + 4 * y1 + y2);
  }

  function recurse(x0, x2, y0, y1, y2, whole, depth) {
    const mid = 0.5 * (x0 + x2);
    const leftMid = 0.5 * (x0 + mid);
    const rightMid = 0.5 * (mid + x2);
    const yL = fn(leftMid);
    const yR = fn(rightMid);
    if (!Number.isFinite(yL) || !Number.isFinite(yR)) return NaN;
    const left = simpson(x0, mid, y0, yL, y1);
    const right = simpson(mid, x2, y1, yR, y2);
    const delta = left + right - whole;
    if (depth <= 0 || Math.abs(delta) <= 15 * tol) {
      return left + right + delta / 15;
    }
    return (
      recurse(x0, mid, y0, yL, y1, left, depth - 1) +
      recurse(mid, x2, y1, yR, y2, right, depth - 1)
    );
  }

  const yLo = fn(lo);
  const yMid = fn(0.5 * (lo + hi));
  const yHi = fn(hi);
  if (!Number.isFinite(yLo) || !Number.isFinite(yMid) || !Number.isFinite(yHi)) {
    return { area: NaN, polygon: [] };
  }
  const whole = simpson(lo, hi, yLo, yMid, yHi);
  const area = sign * recurse(lo, hi, yLo, yMid, yHi, whole, maxDepth);

  // Build closed polygon for SVG area shading: (lo, 0) -> curve -> (hi, 0)
  const polygon = [[lo, 0]];
  const n = Math.max(8, shadeSamples);
  for (let i = 0; i <= n; i++) {
    const x = lo + ((hi - lo) * i) / n;
    const y = fn(x);
    if (Number.isFinite(y)) polygon.push([x, y]);
  }
  polygon.push([hi, 0]);
  return { area, polygon };
}
