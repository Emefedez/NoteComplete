import { parseAst, evalAst, collectVars, formatNumber, asSimpleFraction } from './cas.js';

const ASSIGN_LHS_RE = /^([A-Za-z](?:_(?:\{[A-Za-z0-9]+\}|[A-Za-z0-9]))?|\\[A-Za-z]+)$/;

function stripDollars(raw) {
  return String(raw ?? '').replace(/^\s*\$+|\$+\s*$/g, '').trim();
}

function normalizeVarName(raw) {
  const s = raw.trim();
  const sub = /^([A-Za-z])_\{?([A-Za-z0-9]+)\}?$/.exec(s);
  if (sub) return `${sub[1]}_{${sub[2]}}`;
  return s;
}

/**
 * Classify a single Live Math statement.
 * Supported forms:
 *   - "S = 1600"          -> { kind: 'assign', name: 'S', expr: '1600' }
 *   - "S / t ="           -> { kind: 'eval', expr: 'S / t' }
 *   - "v = S / t ="       -> { kind: 'assign-eval', name: 'v', expr: 'S / t' }
 *   - "x^2 - 5x + 6 = 0"  -> { kind: 'equation', lhs: 'x^2 - 5x + 6', rhs: '0' }
 *   - "# comment" / ""    -> { kind: 'empty' }
 */
export function parseLiveLine(raw) {
  const text = stripDollars(raw);
  if (!text || text.startsWith('#') || text.startsWith('//')) {
    return { kind: 'empty', raw: text };
  }

  const trailingEq = /=\s*$/.test(text);
  const body = trailingEq ? text.replace(/=\s*$/, '').trim() : text;
  const parts = body.split('=').map((p) => p.trim());

  if (trailingEq) {
    if (parts.length === 1) {
      if (!parts[0]) return { kind: 'empty', raw: text };
      return { kind: 'eval', expr: parts[0], raw: text };
    }
    if (parts.length === 2 && ASSIGN_LHS_RE.test(parts[0]) && parts[1]) {
      return {
        kind: 'assign-eval',
        name: normalizeVarName(parts[0]),
        expr: parts[1],
        raw: text,
      };
    }
    return { kind: 'error', message: 'Invalid statement before trailing "=".', raw: text };
  }

  if (parts.length === 2) {
    if (ASSIGN_LHS_RE.test(parts[0]) && parts[1]) {
      const name = normalizeVarName(parts[0]);
      // If RHS also references the LHS variable itself (e.g. x = 2x - 3), treat as equation only if not self-assign?
      // Standard spreadsheet semantics: "name = expr" is an assignment (self-reference triggers cycle detection).
      return { kind: 'assign', name, expr: parts[1], raw: text };
    }
    if (parts[0] && parts[1]) {
      return { kind: 'equation', lhs: parts[0], rhs: parts[1], raw: text };
    }
  }

  return { kind: 'noop', raw: text };
}

/**
 * Exact linear/quadratic solver via point-evaluation interpolation, falling back to
 * dense sign-change + touching-zero bracketed bisection and Newton refinement.
 */
export function solveSingleVariable(lhs, rhs, vars = {}, { angleUnit = 'rad', min = -100, max = 100 } = {}) {
  const ast = parseAst(`(${lhs}) - (${rhs})`);
  const free = [...collectVars(ast)].filter((v) => !Object.prototype.hasOwnProperty.call(vars, v));
  if (free.length === 0) return { variable: null, roots: [], exact: false };
  if (free.length > 1) return { variable: null, roots: [], missing: free };
  const variable = free[0];
  const f = (x) => evalAst(ast, { ...vars, [variable]: x }, { angleUnit });

  // Test if f(x) is quadratic/linear: f(x) = a*x^2 + b*x + c using 5 sample points.
  const y0 = f(0), y1 = f(1), ym1 = f(-1), y2 = f(2), ym2 = f(-2);
  if ([y0, y1, ym1, y2, ym2].every(Number.isFinite)) {
    const c = y0;
    const a = 0.5 * (y1 + ym1) - c;
    const b = 0.5 * (y1 - ym1);
    const p2 = a * 4 + b * 2 + c;
    const pm2 = a * 4 - b * 2 + c;
    const scale = Math.max(1, Math.abs(y0), Math.abs(y1), Math.abs(ym1), Math.abs(y2), Math.abs(ym2));
    if (Math.abs(p2 - y2) < 1e-8 * scale && Math.abs(pm2 - ym2) < 1e-8 * scale) {
      if (Math.abs(a) < 1e-11 * scale) {
        if (Math.abs(b) < 1e-11 * scale) return { variable, roots: [], exact: true };
        const r = -c / b;
        return { variable, roots: [Math.abs(r) < 1e-12 ? 0 : r], exact: true };
      }
      const disc = b * b - 4 * a * c;
      if (disc < -1e-10 * scale * scale) return { variable, roots: [], exact: true };
      if (Math.abs(disc) <= 1e-10 * scale * scale) {
        const r = -b / (2 * a);
        return { variable, roots: [Math.abs(r) < 1e-12 ? 0 : r], exact: true };
      }
      const sqrtD = Math.sqrt(disc);
      // Numerically stable quadratic roots
      const q = -0.5 * (b + (b >= 0 ? sqrtD : -sqrtD));
      const r1 = q / a;
      const r2 = c / q;
      const roots = [r1, r2]
        .map((r) => (Math.abs(r) < 1e-12 ? 0 : r))
        .sort((u, v) => u - v);
      return { variable, roots, exact: true };
    }
  }

  // Numerical fallback: sign-change + touching-zero scan with bisection + Newton polish.
  const roots = [];
  const pushRoot = (r) => {
    if (!Number.isFinite(r)) return;
    const clean = Math.abs(r) < 1e-10 ? 0 : r;
    if (!roots.some((existing) => Math.abs(existing - clean) < 1e-5)) roots.push(clean);
  };

  const samples = 2000;
  const step = (max - min) / samples;
  let prevX = min;
  let prevY = f(min);
  if (Number.isFinite(prevY) && Math.abs(prevY) < 1e-9) pushRoot(prevX);

  for (let i = 1; i <= samples && roots.length < 32; i++) {
    const x = min + i * step;
    const y = f(x);
    if (Number.isFinite(y) && Math.abs(y) < 1e-9) {
      pushRoot(x);
    } else if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y < 0) {
      let lo = prevX, hi = x, yLo = prevY;
      for (let it = 0; it < 60; it++) {
        const mid = 0.5 * (lo + hi);
        const yMid = f(mid);
        if (!Number.isFinite(yMid)) break;
        if (Math.abs(yMid) < 1e-13) { lo = hi = mid; break; }
        if (yLo * yMid <= 0) hi = mid; else { lo = mid; yLo = yMid; }
      }
      let root = 0.5 * (lo + hi);
      // 3 Newton steps for extra precision
      const h = 1e-6;
      for (let n = 0; n < 3; n++) {
        const yr = f(root);
        const df = (f(root + h) - f(root - h)) / (2 * h);
        if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
        const next = root - yr / df;
        if (next >= lo && next <= hi) root = next;
      }
      if (Math.abs(f(root)) < 1e-5) pushRoot(root);
    }
    prevX = x;
    prevY = y;
  }

  roots.sort((a, b) => a - b);
  return { variable, roots, exact: false };
}

/**
 * Evaluate a list of Live Math items ({ id, text }) with topological variable dependency resolution.
 * Items can define variables in any order; outputs are never destructive and never throw.
 */
export function evaluateLiveMathSheet(items, { angleUnit = 'rad', precision = 6, initialVars = {} } = {}) {
  const entries = items.map((item, idx) => {
    const id = item?.id ?? `line-${idx}`;
    const raw = typeof item === 'string' ? item : (item?.text ?? '');
    const parsed = parseLiveLine(raw);
    let ast = null;
    let deps = [];
    let parseError = null;
    if (parsed.kind === 'assign' || parsed.kind === 'eval' || parsed.kind === 'assign-eval') {
      try {
        ast = parseAst(parsed.expr);
        deps = [...collectVars(ast)];
      } catch (err) {
        parseError = err?.message || 'Parse error';
      }
    }
    return { id, index: idx, raw, parsed, ast, deps, parseError };
  });

  // Map variable name -> defining entry (last definition wins if duplicated, matching spreadsheet/notebook order).
  const defByVar = new Map();
  for (const e of entries) {
    if (!e.parseError && (e.parsed.kind === 'assign' || e.parsed.kind === 'assign-eval')) {
      defByVar.set(e.parsed.name, e);
    }
  }

  const scope = { ...initialVars };
  const varStatus = new Map(); // name -> { state: 'ok'|'cycle'|'missing'|'undefined'|'error', value?, missing?, cycle? }
  const visiting = new Set();

  function resolveVar(name, stack = []) {
    if (Object.prototype.hasOwnProperty.call(scope, name)) {
      return { state: 'ok', value: scope[name] };
    }
    if (varStatus.has(name)) return varStatus.get(name);
    const def = defByVar.get(name);
    if (!def) return { state: 'missing', missing: [name] };
    if (visiting.has(name)) {
      const cycleStart = stack.indexOf(name);
      const cycle = cycleStart >= 0 ? [...stack.slice(cycleStart), name] : [name, name];
      return { state: 'cycle', cycle };
    }

    visiting.add(name);
    const missing = [];
    let cycleInfo = null;
    let upstreamUndefined = false;

    for (const dep of def.deps) {
      const res = resolveVar(dep, [...stack, name]);
      if (res.state === 'cycle') { cycleInfo = res.cycle; break; }
      if (res.state === 'missing') missing.push(...(res.missing || [dep]));
      else if (res.state === 'undefined' || res.state === 'error') upstreamUndefined = true;
    }
    visiting.delete(name);

    let outcome;
    if (cycleInfo) {
      outcome = { state: 'cycle', cycle: cycleInfo };
    } else if (missing.length) {
      outcome = { state: 'missing', missing: [...new Set(missing)] };
    } else if (upstreamUndefined) {
      outcome = { state: 'undefined' };
    } else {
      const val = evalAst(def.ast, scope, { angleUnit });
      if (!Number.isFinite(val)) {
        outcome = { state: 'undefined' };
      } else {
        scope[name] = val;
        outcome = { state: 'ok', value: val };
      }
    }
    varStatus.set(name, outcome);
    return outcome;
  }

  // Resolve all defined variables first so out-of-order references work cleanly.
  for (const name of defByVar.keys()) resolveVar(name);

  const results = entries.map((e) => {
    const base = { id: e.id, index: e.index, kind: e.parsed.kind, raw: e.raw };
    if (e.parsed.kind === 'empty' || e.parsed.kind === 'noop') {
      return { ...base, state: 'idle' };
    }
    if (e.parseError || e.parsed.kind === 'error') {
      return { ...base, state: 'error', display: '!', message: e.parseError || e.parsed.message };
    }
    if (e.parsed.kind === 'assign' || e.parsed.kind === 'assign-eval') {
      const outcome = resolveVar(e.parsed.name);
      const showOutput = e.parsed.kind === 'assign-eval';
      if (outcome.state === 'ok') {
        const text = formatNumber(outcome.value, precision);
        const fraction = asSimpleFraction(outcome.value);
        return {
          ...base,
          name: e.parsed.name,
          state: 'ok',
          value: outcome.value,
          text,
          fraction,
          display: showOutput ? text : null,
          latex: fraction ? `${fraction.latex} \\approx ${text}` : text,
        };
      }
      if (outcome.state === 'cycle') {
        return { ...base, name: e.parsed.name, state: 'cycle', cycle: outcome.cycle, display: 'Loop' };
      }
      if (outcome.state === 'missing') {
        return { ...base, name: e.parsed.name, state: 'missing', missing: outcome.missing, display: '?' };
      }
      return { ...base, name: e.parsed.name, state: 'undefined', display: 'Undefined' };
    }

    if (e.parsed.kind === 'eval') {
      const missing = [];
      let cycle = null;
      let undef = false;
      for (const dep of e.deps) {
        const res = resolveVar(dep);
        if (res.state === 'cycle') { cycle = res.cycle; break; }
        if (res.state === 'missing') missing.push(...(res.missing || [dep]));
        else if (res.state === 'undefined' || res.state === 'error') undef = true;
      }
      if (cycle) return { ...base, state: 'cycle', cycle, display: 'Loop' };
      if (missing.length) return { ...base, state: 'missing', missing: [...new Set(missing)], display: '?' };
      if (undef) return { ...base, state: 'undefined', display: 'Undefined' };
      const val = evalAst(e.ast, scope, { angleUnit });
      if (!Number.isFinite(val)) return { ...base, state: 'undefined', display: 'Undefined' };
      const text = formatNumber(val, precision);
      const fraction = asSimpleFraction(val);
      return {
        ...base,
        state: 'ok',
        value: val,
        text,
        fraction,
        display: text,
        latex: fraction ? `${fraction.latex} \\approx ${text}` : text,
      };
    }

    if (e.parsed.kind === 'equation') {
      try {
        const solved = solveSingleVariable(e.parsed.lhs, e.parsed.rhs, scope, { angleUnit });
        if (solved.missing) return { ...base, state: 'missing', missing: solved.missing, display: '?' };
        if (!solved.variable) return { ...base, state: 'idle' };
        const formattedRoots = solved.roots.map((r) => formatNumber(r, precision));
        return {
          ...base,
          state: 'ok',
          variable: solved.variable,
          roots: solved.roots,
          exact: solved.exact,
          display: formattedRoots.length
            ? `${solved.variable} = ${formattedRoots.join(', ')}`
            : 'No real roots',
        };
      } catch (err) {
        return { ...base, state: 'error', display: '!', message: err?.message || 'Solve error' };
      }
    }

    return { ...base, state: 'idle' };
  });

  return { results, scope };
}

/**
 * Compare two Live Math evaluations to drive highlight flashes and subtle update toasts.
 */
export function diffLiveMath(prev, next) {
  const prevMap = new Map((prev?.results || []).map((r) => [r.id, r]));
  const changedIds = [];
  const changedVars = [];

  for (const [k, v] of Object.entries(next?.scope || {})) {
    const oldV = prev?.scope?.[k];
    if (oldV !== undefined && oldV !== v) changedVars.push(k);
  }

  for (const r of next?.results || []) {
    if (r.display == null) continue;
    const old = prevMap.get(r.id);
    if (!old || old.display !== r.display || old.state !== r.state) {
      changedIds.push(r.id);
    }
  }

  let toast = null;
  if (changedVars.length && changedIds.length) {
    const varLabel = changedVars.slice(0, 2).join(', ');
    toast = `${varLabel} changed — ${changedIds.length} answer${changedIds.length === 1 ? '' : 's'} updated`;
  }

  return { changedIds, changedVars, toast };
}
