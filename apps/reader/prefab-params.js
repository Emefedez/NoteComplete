/**
 * Generic Interactive Prefab Parameters
 *
 * Shared parameter schema, strict normalization/clamping, injection-safe
 * code/expression substitution, assignment candidate detection, debounced
 * live re-render runner, and collapsible parameter controls UI.
 *
 * Zero external dependencies — works in both browser and Node.js.
 */

export const PARAM_ID_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const PARAM_KINDS = Object.freeze(['slider', 'number', 'select', 'toggle', 'text']);
export const MAX_PARAMS = 24;

const MAX_ID_LEN = 40;
const MAX_LABEL_LEN = 64;
const MAX_UNIT_LEN = 24;
const MAX_TEXT_LEN = 200;
const MAX_OPTIONS = 32;
const FORBIDDEN_IDS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isValidParamId(id) {
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    id.length <= MAX_ID_LEN &&
    PARAM_ID_RE.test(id) &&
    !FORBIDDEN_IDS.has(id)
  );
}

function finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function defaultStepForRange(min, max) {
  const span = Math.abs(max - min);
  if (!(span > 0)) return 1;
  if (span <= 1) return 0.01;
  if (span <= 2) return 0.05;
  if (span <= 10) return 0.1;
  if (span <= 50) return 0.5;
  return 1;
}

function normalizeOptions(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (out.length >= MAX_OPTIONS) break;
    let value;
    let label;
    if (Array.isArray(item) && item.length >= 1) {
      value = String(item[0] ?? '').slice(0, MAX_TEXT_LEN);
      label = String(item[1] ?? item[0] ?? '').slice(0, MAX_LABEL_LEN);
    } else if (isPlainObject(item)) {
      value = String(item.value ?? item.id ?? '').slice(0, MAX_TEXT_LEN);
      label = String(item.label ?? item.value ?? item.id ?? '').slice(0, MAX_LABEL_LEN);
    } else if (item !== null && item !== undefined) {
      value = String(item).slice(0, MAX_TEXT_LEN);
      label = value.slice(0, MAX_LABEL_LEN);
    } else {
      continue;
    }
    if (seen.has(value)) continue;
    seen.add(value);
    out.push({ value, label: label || value });
  }
  return out;
}

function inferKind(entry) {
  if (typeof entry.kind === 'string' && PARAM_KINDS.includes(entry.kind)) {
    return entry.kind;
  }
  if (Array.isArray(entry.options) && entry.options.length > 0) return 'select';
  if (typeof entry.value === 'boolean') return 'toggle';
  if (finiteOrNull(entry.min) !== null && finiteOrNull(entry.max) !== null) return 'slider';
  if (typeof entry.value === 'number' && Number.isFinite(entry.value)) return 'number';
  return 'text';
}

/**
 * Validate and clamp an array of parameter descriptors.
 * Enforces strict identifier regex, bounded count/lengths, finite numeric
 * bounds, and zero code-injection surface.
 */
export function normalizeParams(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];

  for (const entry of raw) {
    if (out.length >= MAX_PARAMS) break;
    if (!isPlainObject(entry)) continue;

    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!isValidParamId(id) || seen.has(id)) continue;
    seen.add(id);

    const kind = inferKind(entry);
    const label = String(entry.label ?? id).trim().slice(0, MAX_LABEL_LEN) || id;
    const unit = String(entry.unit ?? '').trim().slice(0, MAX_UNIT_LEN);

    if (kind === 'slider' || kind === 'number') {
      let min = finiteOrNull(entry.min);
      let max = finiteOrNull(entry.max);
      let rawVal = finiteOrNull(entry.value);

      if (kind === 'slider') {
        if (min === null && max === null) {
          const base = rawVal ?? 0;
          min = base >= 0 && base <= 1 ? 0 : Math.min(0, Math.floor(base * 2));
          max = base >= 0 && base <= 1 ? 1 : Math.max(10, Math.ceil(Math.abs(base) * 2));
        } else if (min === null) {
          min = Math.min(0, max - 10);
        } else if (max === null) {
          max = min + 10;
        }
      }

      if (min !== null && max !== null && max < min) {
        [min, max] = [max, min];
      }
      if (kind === 'slider' && min !== null && max !== null && max === min) {
        max = min + 1;
      }

      let step = finiteOrNull(entry.step);
      if (step === null || step <= 0) {
        step = min !== null && max !== null ? defaultStepForRange(min, max) : 1;
      }

      let value = rawVal !== null ? rawVal : (min !== null ? min : 0);
      if (min !== null && value < min) value = min;
      if (max !== null && value > max) value = max;

      const param = { id, label, kind, value, step, unit };
      if (min !== null) param.min = min;
      if (max !== null) param.max = max;
      out.push(param);
      continue;
    }

    if (kind === 'toggle') {
      out.push({ id, label, kind, value: Boolean(entry.value), unit });
      continue;
    }

    if (kind === 'select') {
      let options = normalizeOptions(entry.options);
      const rawVal = String(entry.value ?? '').slice(0, MAX_TEXT_LEN);
      if (!options.length) {
        options = [{ value: rawVal, label: rawVal }];
      }
      const match = options.find((o) => o.value === rawVal);
      const value = match ? match.value : options[0].value;
      out.push({ id, label, kind, value, options, unit });
      continue;
    }

    // kind === 'text'
    const value = String(entry.value ?? '').slice(0, MAX_TEXT_LEN);
    out.push({ id, label, kind: 'text', value, unit });
  }

  return out;
}

/**
 * Extract normalized interactive parameter descriptors from any prefab spec.
 * Supports both `spec.params` (array) and `spec.paramDefs` (array, used by
 * r_figure where `spec.params` is a legacy key-value preset dictionary).
 */
export function extractSpecParams(spec) {
  if (!isPlainObject(spec)) return [];
  if (Array.isArray(spec.params)) return normalizeParams(spec.params);
  if (Array.isArray(spec.paramDefs)) return normalizeParams(spec.paramDefs);
  if (isPlainObject(spec.spec)) return extractSpecParams(spec.spec);
  return [];
}

/**
 * Build a safe `{ [id]: value }` lookup map from normalized parameter descriptors.
 */
export function paramsToValues(params) {
  const list = normalizeParams(params);
  const out = Object.create(null);
  for (const p of list) out[p.id] = p.value;
  return out;
}

/**
 * Clamp a raw candidate value against its parameter descriptor.
 */
export function clampParamValue(param, rawValue) {
  if (!isPlainObject(param)) return rawValue;
  if (param.kind === 'slider' || param.kind === 'number') {
    let n = Number(rawValue);
    if (!Number.isFinite(n)) n = Number.isFinite(param.value) ? param.value : 0;
    if (Number.isFinite(param.min) && n < param.min) n = param.min;
    if (Number.isFinite(param.max) && n > param.max) n = param.max;
    return n;
  }
  if (param.kind === 'toggle') return Boolean(rawValue);
  if (param.kind === 'select') {
    const s = String(rawValue ?? '').slice(0, MAX_TEXT_LEN);
    const opts = Array.isArray(param.options) ? param.options : [];
    const hit = opts.find((o) => o.value === s);
    return hit ? hit.value : (opts[0]?.value ?? s);
  }
  return String(rawValue ?? '').slice(0, MAX_TEXT_LEN);
}

/**
 * Return a shallow-cloned spec with updated parameter values, without mutating
 * the input spec. Works for both `spec.params` (array) and `r_figure`
 * (`spec.paramDefs` + preset `spec.params` map).
 */
export function applyParamValuesToSpec(spec, values) {
  if (!isPlainObject(spec)) return spec;
  const valMap = isPlainObject(values) ? values : {};
  const next = { ...spec };

  if (Array.isArray(spec.params)) {
    const normalized = normalizeParams(spec.params);
    next.params = normalized.map((p) => (
      Object.prototype.hasOwnProperty.call(valMap, p.id)
        ? { ...p, value: clampParamValue(p, valMap[p.id]) }
        : { ...p }
    ));
    return next;
  }

  if (Array.isArray(spec.paramDefs)) {
    const normalized = normalizeParams(spec.paramDefs);
    next.paramDefs = normalized.map((p) => (
      Object.prototype.hasOwnProperty.call(valMap, p.id)
        ? { ...p, value: clampParamValue(p, valMap[p.id]) }
        : { ...p }
    ));
    if (isPlainObject(spec.params)) {
      const merged = { ...spec.params };
      for (const p of next.paramDefs) {
        if (Object.prototype.hasOwnProperty.call(merged, p.id)) {
          merged[p.id] = p.value;
        }
      }
      next.params = merged;
    }
    return next;
  }

  return next;
}

function escapeRString(str) {
  const s = String(str ?? '').slice(0, MAX_TEXT_LEN);
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (code < 0x20 || code === 0x7f) continue;
    else out += ch;
  }
  return `${out}"`;
}

function formatRLiteral(value) {
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'string') return escapeRString(value);
  return null;
}

function formatJsLiteral(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'string') {
    return JSON.stringify(value.slice(0, MAX_TEXT_LEN))
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }
  return null;
}

function coerceEntries(values) {
  if (Array.isArray(values)) {
    return normalizeParams(values).map((p) => [p.id, p.value]);
  }
  if (!isPlainObject(values)) return [];
  const out = [];
  for (const key of Object.keys(values)) {
    if (!isValidParamId(key)) continue;
    if (out.length >= MAX_PARAMS) break;
    out.push([key, values[key]]);
  }
  return out;
}

const R_TOP_ASSIGN_RE = /^([ \t]*)([A-Za-z_][A-Za-z0-9_]*)([ \t]*(?:<-|=)[ \t]*)(.+?)[ \t]*(#.*)?$/;
const JS_TOP_ASSIGN_RE = /^([ \t]*)(const|let|var)[ \t]+([A-Za-z_][A-Za-z0-9_]*)([ \t]*=[ \t]*)(.+?)(;?[ \t]*(?:\/\/.*)?)$/;
const LIVE_MATH_ASSIGN_RE = /^([ \t]*)([A-Za-z_][A-Za-z0-9_]*)([ \t]*=[ \t]*)(.+?)$/;

function isSimpleLiteralRhs(rhs, lang) {
  const s = String(rhs ?? '').trim().replace(/;$/, '').trim();
  if (!s) return false;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return true;
  if (lang === 'r' && /^(?:TRUE|FALSE|T|F)$/.test(s)) return true;
  if (lang === 'js' && /^(?:true|false)$/.test(s)) return true;
  if ((s.startsWith('"') && s.endsWith('"') && s.length >= 2) || (s.startsWith("'") && s.endsWith("'") && s.length >= 2)) {
    const inner = s.slice(1, -1);
    const quote = s[0];
    // Reject unescaped quotes inside the string (avoid matching multi-expression lines like `"a" + "b"`)
    for (let i = 0; i < inner.length; i++) {
      if (inner[i] === '\\') { i++; continue; }
      if (inner[i] === quote) return false;
    }
    return true;
  }
  return false;
}

/**
 * Safely inject parameter values into R, JS, live-math, or math expression source.
 * Never concatenates untrusted text into executable code: every identifier is
 * checked against PARAM_ID_RE and every value is serialized as a safe literal.
 */
export function substituteParams(source, values, lang = 'js') {
  const src = String(source ?? '');
  const entries = coerceEntries(values);
  if (!entries.length) return src;

  const mode = String(lang || 'js').toLowerCase();

  if (mode === 'math') {
    const numMap = new Map();
    for (const [id, val] of entries) {
      const n = Number(val);
      if (Number.isFinite(n)) numMap.set(id, n);
    }
    if (!numMap.size) return src;
    return src.replace(/\b([A-Za-z_][A-Za-z0-9_]*)\b(?!\s*\()/g, (match, id) => {
      if (!numMap.has(id)) return match;
      const n = numMap.get(id);
      return n < 0 ? `(${n})` : String(n);
    });
  }

  if (mode === 'live-math') {
    const valMap = new Map();
    for (const [id, val] of entries) {
      const n = Number(val);
      if (Number.isFinite(n)) valMap.set(id, String(n));
    }
    if (!valMap.size) return src;
    const replaced = new Set();
    const lines = src.split(/\r?\n/);
    const outLines = lines.map((line) => {
      if (/=\s*$/.test(line)) return line;
      const m = LIVE_MATH_ASSIGN_RE.exec(line);
      if (!m || m[1].length > 0) return line;
      const id = m[2];
      if (!valMap.has(id) || !isSimpleLiteralRhs(m[4], 'math')) return line;
      replaced.add(id);
      return `${id} = ${valMap.get(id)}`;
    });
    const prelude = [];
    for (const [id, lit] of valMap) {
      if (!replaced.has(id)) prelude.push(`${id} = ${lit}`);
    }
    return [...prelude, ...outLines].join('\n');
  }

  if (mode === 'r') {
    const litMap = new Map();
    for (const [id, val] of entries) {
      const lit = formatRLiteral(val);
      if (lit !== null) litMap.set(id, lit);
    }
    if (!litMap.size) return src;
    const replaced = new Set();
    const lines = src.split(/\r?\n/);
    const outLines = lines.map((line) => {
      const m = R_TOP_ASSIGN_RE.exec(line);
      if (!m || m[1].length > 0) return line;
      const id = m[2];
      if (!litMap.has(id) || !isSimpleLiteralRhs(m[4], 'r')) return line;
      replaced.add(id);
      return `${id} <- ${litMap.get(id)}${m[5] ? ` ${m[5]}` : ''}`;
    });
    const prelude = [];
    for (const [id, lit] of litMap) {
      if (!replaced.has(id)) prelude.push(`${id} <- ${lit}`);
    }
    return prelude.length ? `${prelude.join('\n')}\n${outLines.join('\n')}` : outLines.join('\n');
  }

  // Default: 'js'
  const litMap = new Map();
  for (const [id, val] of entries) {
    const lit = formatJsLiteral(val);
    if (lit !== null) litMap.set(id, lit);
  }
  if (!litMap.size) return src;
  const replaced = new Set();
  const lines = src.split(/\r?\n/);
  const outLines = lines.map((line) => {
    const m = JS_TOP_ASSIGN_RE.exec(line);
    if (!m || m[1].length > 0) return line;
    const id = m[3];
    if (!litMap.has(id) || !isSimpleLiteralRhs(m[5], 'js')) return line;
    replaced.add(id);
    return `${m[2]} ${id} = ${litMap.get(id)};`;
  });
  const prelude = [];
  for (const [id, lit] of litMap) {
    if (!replaced.has(id)) prelude.push(`const ${id} = ${lit};`);
  }
  return prelude.length ? `${prelude.join('\n')}\n${outLines.join('\n')}` : outLines.join('\n');
}

function unquoteStringLiteral(raw) {
  const s = raw.trim();
  const quote = s[0];
  let out = '';
  for (let i = 1; i < s.length - 1; i++) {
    if (s[i] === '\\' && i + 1 < s.length - 1) {
      const nxt = s[++i];
      if (nxt === 'n') out += '\n';
      else if (nxt === 'r') out += '\r';
      else if (nxt === 't') out += '\t';
      else out += nxt;
    } else {
      out += s[i];
    }
  }
  return out;
}

function makeNumericCandidate(id, num) {
  let min;
  let max;
  let step;
  if (num > 0 && num < 1) {
    min = 0;
    max = 1;
    step = 0.05;
  } else if (num === 0) {
    min = -10;
    max = 10;
    step = 0.5;
  } else if (Number.isInteger(num)) {
    min = num > 0 ? 0 : Math.floor(num * 2);
    max = num > 0 ? Math.max(10, Math.ceil(num * 2)) : Math.max(10, Math.abs(num));
    step = 1;
  } else {
    min = num > 0 ? 0 : Number((num * 2).toPrecision(2));
    max = Number((Math.abs(num) * 2).toPrecision(2));
    if (max <= min) max = min + 10;
    step = Number((Math.abs(num) / 20).toPrecision(1)) || 0.1;
  }
  return { id, label: id, kind: 'slider', min, max, step, value: num, unit: '' };
}

/**
 * Detect top-level numeric, boolean, and string literal assignments in R, JS,
 * or live-math code so users can turn them into interactive sliders/fields in 1 click.
 */
export function detectParamCandidates(source, lang = 'auto') {
  const src = String(source ?? '');
  if (!src.trim()) return [];
  const mode = String(lang || 'auto').toLowerCase();
  const lines = src.split(/\r?\n/);
  const found = [];
  const seen = new Set();

  for (const rawLine of lines) {
    if (found.length >= MAX_PARAMS) break;
    // Only top-level statements (no leading indentation)
    if (!rawLine || /^[ \t]/.test(rawLine)) continue;
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    let id = null;
    let rhs = null;
    let detectedLang = mode;

    if (mode === 'js' || (mode === 'auto' && /^(?:const|let|var)\s+/.test(line))) {
      const m = JS_TOP_ASSIGN_RE.exec(rawLine);
      if (m) {
        id = m[3];
        rhs = m[5].trim().replace(/;$/, '').trim();
        detectedLang = 'js';
      }
    }

    if (!id && (mode === 'r' || mode === 'auto')) {
      if (!/=\s*$/.test(line)) {
        const m = R_TOP_ASSIGN_RE.exec(rawLine);
        if (m) {
          id = m[2];
          rhs = m[4].trim();
          detectedLang = 'r';
        }
      }
    }

    if (!id && (mode === 'live-math' || mode === 'math')) {
      if (!/=\s*$/.test(line)) {
        const m = LIVE_MATH_ASSIGN_RE.exec(rawLine);
        if (m) {
          id = m[2];
          rhs = m[4].trim();
          detectedLang = 'math';
        }
      }
    }

    if (!id || !isValidParamId(id) || seen.has(id) || !rhs) continue;

    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(rhs)) {
      const num = Number(rhs);
      if (Number.isFinite(num)) {
        seen.add(id);
        found.push(makeNumericCandidate(id, num));
      }
      continue;
    }

    if ((detectedLang === 'r' && /^(?:TRUE|FALSE)$/.test(rhs)) || (detectedLang === 'js' && /^(?:true|false)$/.test(rhs))) {
      seen.add(id);
      found.push({ id, label: id, kind: 'toggle', value: rhs === 'TRUE' || rhs === 'true', unit: '' });
      continue;
    }

    if (isSimpleLiteralRhs(rhs, detectedLang) && (rhs.startsWith('"') || rhs.startsWith("'"))) {
      seen.add(id);
      found.push({ id, label: id, kind: 'text', value: unquoteStringLiteral(rhs).slice(0, MAX_TEXT_LEN), unit: '' });
    }
  }

  return normalizeParams(found);
}

/**
 * Debounced re-render scheduler that cancels stale runs and keeps the last
 * good output visible while computing.
 */
export function createParamRunner({ render, delayMs = 60 } = {}) {
  if (typeof render !== 'function') {
    throw new TypeError('createParamRunner requires a render function.');
  }
  const wait = Math.max(0, Number.isFinite(Number(delayMs)) ? Number(delayMs) : 60);
  let timer = null;
  let runId = 0;
  let activeController = null;
  let lastResult = undefined;
  let pendingValues = null;
  let pendingResolve = null;

  function settlePending(payload) {
    const fn = pendingResolve;
    pendingResolve = null;
    if (fn) fn(payload);
  }

  async function execute(values, myRunId) {
    if (activeController) {
      try { activeController.abort(); } catch {}
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : { signal: { aborted: false }, abort() { this.signal.aborted = true; } };
    activeController = controller;

    try {
      const result = await render(values, { signal: controller.signal, runId: myRunId });
      if (myRunId !== runId || controller.signal.aborted) {
        return { ok: false, stale: true, result: lastResult };
      }
      lastResult = result;
      return { ok: true, stale: false, result };
    } catch (error) {
      if (myRunId !== runId || controller.signal.aborted) {
        return { ok: false, stale: true, result: lastResult };
      }
      return { ok: false, stale: false, error, result: lastResult };
    } finally {
      if (activeController === controller) activeController = null;
    }
  }

  function schedule(values) {
    const myRunId = ++runId;
    pendingValues = values;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
      settlePending({ ok: false, stale: true, result: lastResult });
    }
    if (activeController) {
      try { activeController.abort(); } catch {}
      activeController = null;
    }

    return new Promise((resolve) => {
      pendingResolve = resolve;
      timer = setTimeout(async () => {
        timer = null;
        const vals = pendingValues;
        const done = pendingResolve;
        pendingValues = null;
        pendingResolve = null;
        const out = await execute(vals, myRunId);
        if (done) done(out);
      }, wait);
    });
  }

  async function flush() {
    if (timer === null) return { ok: true, stale: false, result: lastResult };
    clearTimeout(timer);
    timer = null;
    const vals = pendingValues;
    const done = pendingResolve;
    pendingValues = null;
    pendingResolve = null;
    const myRunId = runId;
    const out = await execute(vals, myRunId);
    if (done) done(out);
    return out;
  }

  function cancel() {
    runId++;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pendingValues = null;
    if (activeController) {
      try { activeController.abort(); } catch {}
      activeController = null;
    }
    settlePending({ ok: false, stale: true, result: lastResult });
  }

  return {
    schedule,
    flush,
    cancel,
    isPending: () => timer !== null || activeController !== null,
    getLastResult: () => lastResult,
  };
}

/**
 * Inject idempotent styles for interactive parameter controls.
 * Controls are hidden automatically in `@media print` so PDF/print exports
 * never show interactive chrome.
 */
export function ensurePrefabParamStyles(doc = globalThis.document) {
  if (!doc?.head) return;
  if (doc.querySelector('style[data-nc-prefab-params-css]')) return;
  const style = doc.createElement('style');
  style.dataset.ncPrefabParamsCss = '1';
  style.textContent = `
.nc-prefab-params {
  margin-top: 8px;
  border: 1px solid color-mix(in srgb, var(--line, #d0d7de) 85%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--surface, #f8fafc) 92%, transparent);
  color: var(--ink, #1f2328);
  font: 400 12px/1.35 system-ui, -apple-system, sans-serif;
}
.nc-prefab-params > summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  cursor: pointer;
  user-select: none;
  font-weight: 600;
  list-style: none;
}
.nc-prefab-params > summary::-webkit-details-marker {
  display: none;
}
.nc-prefab-params-caret {
  display: inline-block;
  font-size: 10px;
  transition: transform 120ms ease;
}
.nc-prefab-params[open] .nc-prefab-params-caret {
  transform: rotate(90deg);
}
.nc-prefab-params-actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.nc-prefab-params-btn {
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid var(--line, #d0d7de);
  background: var(--surface, #ffffff);
  color: inherit;
  font: 500 11px/1.3 system-ui, -apple-system, sans-serif;
  cursor: pointer;
}
.nc-prefab-params-btn:hover {
  border-color: var(--accent, #2563eb);
  color: var(--accent, #2563eb);
}
.nc-prefab-params-btn.primary {
  background: var(--accent, #2563eb);
  border-color: var(--accent, #2563eb);
  color: #ffffff;
}
.nc-prefab-params-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 8px 12px;
  padding: 6px 10px 10px;
  border-top: 1px solid color-mix(in srgb, var(--line, #d0d7de) 60%, transparent);
}
.nc-prefab-param-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.nc-prefab-param-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.nc-prefab-param-label {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nc-prefab-param-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: var(--muted, #57606a);
  white-space: nowrap;
}
.nc-prefab-param-row input[type="range"] {
  width: 100%;
  accent-color: var(--accent, #2563eb);
  margin: 0;
}
.nc-prefab-param-row input[type="number"],
.nc-prefab-param-row input[type="text"],
.nc-prefab-param-row select {
  width: 100%;
  box-sizing: border-box;
  padding: 3px 6px;
  border: 1px solid var(--line, #d0d7de);
  border-radius: 5px;
  background: var(--surface, #ffffff);
  color: inherit;
  font: inherit;
}
.nc-prefab-param-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.nc-prefab-param-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
}
.nc-prefab-param-editor-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.nc-prefab-param-editor-item {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 6px;
  padding: 6px 8px;
  border: 1px solid var(--line, #d0d7de);
  border-radius: 6px;
  background: color-mix(in srgb, var(--surface, #ffffff) 90%, transparent);
}
.nc-prefab-param-editor-item-head {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 6px;
}
.nc-prefab-param-editor-item input,
.nc-prefab-param-editor-item select {
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 2px 5px;
  border: 1px solid var(--line, #d0d7de);
  border-radius: 4px;
  background: var(--surface, #ffffff);
  color: inherit;
  font-size: 11.5px;
}
@media print {
  .nc-prefab-params {
    display: none !important;
  }
}
`;
  doc.head.append(style);
}

function formatReadout(value, unit = '') {
  const numStr = typeof value === 'number' && Number.isFinite(value)
    ? String(Number(value.toFixed(4)))
    : String(value ?? '');
  return unit ? `${numStr} ${unit}` : numStr;
}

/**
 * Mount a compact, collapsible interactive parameter control strip inside
 * `container` for any prefab spec that defines `params` (or `paramDefs`).
 * Returns null if the spec has no interactive parameters.
 */
export function mountPrefabParamControls(
  container,
  spec,
  { onChange = null, onKeep = null, onReset = null, collapsed = false } = {}
) {
  const params = extractSpecParams(spec);
  if (!params.length || !container) return null;

  const doc = container.ownerDocument || globalThis.document;
  if (!doc?.createElement) return null;
  ensurePrefabParamStyles(doc);

  let initialValues = { ...paramsToValues(params) };
  let currentValues = { ...initialValues };
  const controlRefs = new Map();

  const details = doc.createElement('details');
  details.className = 'nc-prefab-params';
  details.dataset.ncPrefabParams = '1';
  if (!collapsed) details.open = true;

  const summary = doc.createElement('summary');
  const caret = doc.createElement('span');
  caret.className = 'nc-prefab-params-caret';
  caret.textContent = '▸';
  const title = doc.createElement('span');
  title.textContent = `Parameters (${params.length})`;

  const actions = doc.createElement('span');
  actions.className = 'nc-prefab-params-actions';

  const resetBtn = doc.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'nc-prefab-params-btn';
  resetBtn.textContent = 'Reset';
  resetBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    reset();
  });
  actions.append(resetBtn);

  let keepBtn = null;
  if (typeof onKeep === 'function') {
    keepBtn = doc.createElement('button');
    keepBtn.type = 'button';
    keepBtn.className = 'nc-prefab-params-btn primary';
    keepBtn.textContent = 'Keep values';
    keepBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      initialValues = { ...currentValues };
      onKeep({ ...currentValues });
    });
    actions.append(keepBtn);
  }

  summary.append(caret, title, actions);

  const grid = doc.createElement('div');
  grid.className = 'nc-prefab-params-grid';

  function emitChange(changedParam) {
    if (typeof onChange === 'function') {
      onChange({ ...currentValues }, changedParam || null);
    }
  }

  for (const p of params) {
    const row = doc.createElement('div');
    row.className = 'nc-prefab-param-row';
    row.dataset.paramId = p.id;

    if (p.kind === 'toggle') {
      const label = doc.createElement('label');
      label.className = 'nc-prefab-param-toggle';
      const input = doc.createElement('input');
      input.type = 'checkbox';
      input.checked = Boolean(currentValues[p.id]);
      input.addEventListener('change', () => {
        currentValues[p.id] = input.checked;
        emitChange(p);
      });
      const text = doc.createElement('span');
      text.className = 'nc-prefab-param-label';
      text.textContent = p.label;
      label.append(input, text);
      row.append(label);
      controlRefs.set(p.id, {
        param: p,
        sync: (v) => { input.checked = Boolean(v); },
      });
      grid.append(row);
      continue;
    }

    const head = doc.createElement('div');
    head.className = 'nc-prefab-param-head';
    const label = doc.createElement('span');
    label.className = 'nc-prefab-param-label';
    label.textContent = p.label;
    head.append(label);

    if (p.kind === 'slider') {
      const output = doc.createElement('output');
      output.className = 'nc-prefab-param-val';
      output.textContent = formatReadout(currentValues[p.id], p.unit);
      head.append(output);

      const input = doc.createElement('input');
      input.type = 'range';
      input.min = String(p.min);
      input.max = String(p.max);
      input.step = String(p.step);
      input.value = String(currentValues[p.id]);
      input.setAttribute('aria-label', p.label);
      input.addEventListener('input', () => {
        const nextVal = clampParamValue(p, input.value);
        currentValues[p.id] = nextVal;
        output.textContent = formatReadout(nextVal, p.unit);
        emitChange(p);
      });
      row.append(head, input);
      controlRefs.set(p.id, {
        param: p,
        sync: (v) => {
          input.value = String(v);
          output.textContent = formatReadout(v, p.unit);
        },
      });
    } else if (p.kind === 'number') {
      if (p.unit) {
        const unitEl = doc.createElement('span');
        unitEl.className = 'nc-prefab-param-val';
        unitEl.textContent = p.unit;
        head.append(unitEl);
      }
      const input = doc.createElement('input');
      input.type = 'number';
      if (Number.isFinite(p.min)) input.min = String(p.min);
      if (Number.isFinite(p.max)) input.max = String(p.max);
      if (Number.isFinite(p.step)) input.step = String(p.step);
      input.value = String(currentValues[p.id]);
      input.setAttribute('aria-label', p.label);
      input.addEventListener('input', () => {
        if (input.value === '' || input.value === '-') return;
        const nextVal = clampParamValue(p, input.value);
        currentValues[p.id] = nextVal;
        emitChange(p);
      });
      row.append(head, input);
      controlRefs.set(p.id, {
        param: p,
        sync: (v) => { input.value = String(v); },
      });
    } else if (p.kind === 'select') {
      const select = doc.createElement('select');
      select.setAttribute('aria-label', p.label);
      for (const opt of p.options || []) {
        const o = doc.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === currentValues[p.id]) o.selected = true;
        select.append(o);
      }
      select.addEventListener('change', () => {
        currentValues[p.id] = clampParamValue(p, select.value);
        emitChange(p);
      });
      row.append(head, select);
      controlRefs.set(p.id, {
        param: p,
        sync: (v) => { select.value = String(v); },
      });
    } else {
      const input = doc.createElement('input');
      input.type = 'text';
      input.value = String(currentValues[p.id] ?? '');
      input.setAttribute('aria-label', p.label);
      input.addEventListener('input', () => {
        currentValues[p.id] = clampParamValue(p, input.value);
        emitChange(p);
      });
      row.append(head, input);
      controlRefs.set(p.id, {
        param: p,
        sync: (v) => { input.value = String(v ?? ''); },
      });
    }

    grid.append(row);
  }

  details.append(summary, grid);
  container.append(details);

  function setValues(nextValues, { silent = false } = {}) {
    if (!isPlainObject(nextValues)) return;
    for (const p of params) {
      if (!Object.prototype.hasOwnProperty.call(nextValues, p.id)) continue;
      const clamped = clampParamValue(p, nextValues[p.id]);
      currentValues[p.id] = clamped;
      controlRefs.get(p.id)?.sync(clamped);
    }
    if (!silent) emitChange(null);
  }

  function reset() {
    setValues(initialValues, { silent: true });
    if (typeof onReset === 'function') onReset({ ...currentValues });
    emitChange(null);
  }

  return {
    el: details,
    getValues: () => ({ ...currentValues }),
    setValues,
    reset,
    destroy: () => details.remove(),
  };
}

/**
 * Build a compact Parameters editor section (Add, Suggest from code, edit, remove)
 * for prefab editors (`prefabs.js`, `r-math/editor.js`).
 */
export function buildParamEditorSection(
  doc,
  { params = [], getSource = null, lang = 'auto', onChange = null } = {}
) {
  if (!doc?.createElement) return null;
  ensurePrefabParamStyles(doc);

  let list = normalizeParams(params);
  const root = doc.createElement('div');
  root.className = 'nc-prefab-param-editor';

  const bar = doc.createElement('div');
  bar.className = 'nc-prefab-param-editor-bar';

  const addBtn = doc.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'nc-prefab-params-btn';
  addBtn.textContent = '+ Add parameter';
  addBtn.addEventListener('click', () => {
    const used = new Set(list.map((p) => p.id));
    let n = 1;
    let id = 'a';
    const letters = 'abckmnpqrstuvwxyz';
    for (const ch of letters) {
      if (!used.has(ch)) { id = ch; break; }
    }
    while (used.has(id)) id = `p${n++}`;
    list = normalizeParams([...list, { id, label: id, kind: 'slider', min: -10, max: 10, step: 0.5, value: 1, unit: '' }]);
    renderList();
    onChange?.(list);
  });
  bar.append(addBtn);

  if (typeof getSource === 'function') {
    const suggestBtn = doc.createElement('button');
    suggestBtn.type = 'button';
    suggestBtn.className = 'nc-prefab-params-btn';
    suggestBtn.textContent = 'Suggest from code';
    suggestBtn.addEventListener('click', () => {
      const detected = detectParamCandidates(getSource() || '', lang);
      if (!detected.length) return;
      const existing = new Set(list.map((p) => p.id));
      const added = detected.filter((c) => !existing.has(c.id));
      if (!added.length) return;
      list = normalizeParams([...list, ...added]);
      renderList();
      onChange?.(list);
    });
    bar.append(suggestBtn);
  }

  const itemsBox = doc.createElement('div');
  itemsBox.style.display = 'flex';
  itemsBox.style.flexDirection = 'column';
  itemsBox.style.gap = '6px';

  function commit(idx, patch, rebuild = false) {
    const updated = list.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    list = normalizeParams(updated);
    if (rebuild) renderList();
    onChange?.(list);
  }

  function renderList() {
    itemsBox.replaceChildren();
    list.forEach((p, idx) => {
      const card = doc.createElement('div');
      card.className = 'nc-prefab-param-editor-item';

      const head = doc.createElement('div');
      head.className = 'nc-prefab-param-editor-item-head';

      const idIn = doc.createElement('input');
      idIn.type = 'text';
      idIn.value = p.id;
      idIn.placeholder = 'id';
      idIn.title = 'Identifier (e.g. a, n, prob)';
      idIn.addEventListener('change', () => {
        const nextId = idIn.value.trim();
        if (isValidParamId(nextId)) commit(idx, { id: nextId }, true);
        else idIn.value = p.id;
      });

      const kindSel = doc.createElement('select');
      for (const k of PARAM_KINDS) {
        const o = doc.createElement('option');
        o.value = k;
        o.textContent = k;
        if (k === p.kind) o.selected = true;
        kindSel.append(o);
      }
      kindSel.addEventListener('change', () => commit(idx, { kind: kindSel.value }, true));

      const rmBtn = doc.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'nc-prefab-params-btn';
      rmBtn.textContent = '×';
      rmBtn.title = 'Remove parameter';
      rmBtn.addEventListener('click', () => {
        list = list.filter((_, i) => i !== idx);
        renderList();
        onChange?.(list);
      });

      head.append(idIn, kindSel, rmBtn);
      card.append(head);

      const labelIn = doc.createElement('input');
      labelIn.type = 'text';
      labelIn.value = p.label;
      labelIn.placeholder = 'Label';
      labelIn.addEventListener('input', () => commit(idx, { label: labelIn.value }, false));

      const unitIn = doc.createElement('input');
      unitIn.type = 'text';
      unitIn.value = p.unit || '';
      unitIn.placeholder = 'Unit (optional)';
      unitIn.addEventListener('input', () => commit(idx, { unit: unitIn.value }, false));
      card.append(labelIn, unitIn);

      if (p.kind === 'slider' || p.kind === 'number') {
        const valIn = doc.createElement('input');
        valIn.type = 'number';
        valIn.value = String(p.value);
        valIn.step = 'any';
        valIn.placeholder = 'Value';
        valIn.addEventListener('input', () => {
          const n = Number(valIn.value);
          if (Number.isFinite(n)) commit(idx, { value: n }, false);
        });

        const stepIn = doc.createElement('input');
        stepIn.type = 'number';
        stepIn.value = String(p.step ?? 1);
        stepIn.step = 'any';
        stepIn.placeholder = 'Step';
        stepIn.addEventListener('input', () => {
          const n = Number(stepIn.value);
          if (Number.isFinite(n) && n > 0) commit(idx, { step: n }, false);
        });

        const minIn = doc.createElement('input');
        minIn.type = 'number';
        minIn.value = Number.isFinite(p.min) ? String(p.min) : '';
        minIn.step = 'any';
        minIn.placeholder = 'Min';
        minIn.addEventListener('change', () => {
          const n = finiteOrNull(minIn.value);
          commit(idx, { min: n }, false);
        });

        const maxIn = doc.createElement('input');
        maxIn.type = 'number';
        maxIn.value = Number.isFinite(p.max) ? String(p.max) : '';
        maxIn.step = 'any';
        maxIn.placeholder = 'Max';
        maxIn.addEventListener('change', () => {
          const n = finiteOrNull(maxIn.value);
          commit(idx, { max: n }, false);
        });

        card.append(valIn, stepIn, minIn, maxIn);
      } else if (p.kind === 'select') {
        const optsIn = doc.createElement('input');
        optsIn.type = 'text';
        optsIn.style.gridColumn = '1 / -1';
        optsIn.value = (p.options || []).map((o) => o.value).join(', ');
        optsIn.placeholder = 'Options (comma-separated)';
        optsIn.addEventListener('change', () => {
          const opts = optsIn.value.split(',').map((s) => s.trim()).filter(Boolean);
          commit(idx, { options: opts }, true);
        });
        card.append(optsIn);
      } else if (p.kind === 'toggle') {
        const chk = doc.createElement('input');
        chk.type = 'checkbox';
        chk.checked = Boolean(p.value);
        chk.addEventListener('change', () => commit(idx, { value: chk.checked }, false));
        const wrap = doc.createElement('label');
        wrap.className = 'nc-prefab-param-toggle';
        wrap.style.gridColumn = '1 / -1';
        wrap.append(chk, ' Default ON');
        card.append(wrap);
      } else {
        const valIn = doc.createElement('input');
        valIn.type = 'text';
        valIn.style.gridColumn = '1 / -1';
        valIn.value = String(p.value ?? '');
        valIn.placeholder = 'Default text';
        valIn.addEventListener('input', () => commit(idx, { value: valIn.value }, false));
        card.append(valIn);
      }

      itemsBox.append(card);
    });
  }

  renderList();
  root.append(bar, itemsBox);
  return {
    el: root,
    getParams: () => list,
    setParams: (next) => { list = normalizeParams(next); renderList(); },
  };
}
