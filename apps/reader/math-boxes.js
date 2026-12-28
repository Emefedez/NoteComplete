import { loadKatex } from './rich-text.js';
import { createRenderCache, renderCacheKey } from './render-cache.js';
import { evaluateLiveMathSheet } from './math/live-math.js';

const XHTML = 'http://www.w3.org/1999/xhtml', SVG = 'http://www.w3.org/2000/svg';
const katexCache = createRenderCache({ maxEntries: 1500, maxBytes: 6 * 1024 * 1024 });

const DELIM_RE = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;

export function mathSegments(text) {
  const source = String(text ?? '');
  if (!/(^|[^\\])\$|\\\[|\\\(/s.test(source)) return source.trim() ? [{ tex: source.trim(), display: true }] : [];
  const parts = [];
  let at = 0;
  for (const m of source.matchAll(DELIM_RE)) {
    if (m.index > at) parts.push({ text: source.slice(at, m.index).replaceAll('\\$', '$') });
    if (m[1] != null) parts.push({ tex: m[1].trim(), display: true });
    else if (m[2] != null) parts.push({ tex: m[2].trim(), display: true });
    else if (m[3] != null) parts.push({ tex: m[3].trim(), display: false });
    else parts.push({ tex: m[4].trim(), display: false });
    at = m.index + m[0].length;
  }
  if (at < source.length) parts.push({ text: source.slice(at).replaceAll('\\$', '$') });
  return parts.filter((p) => p.tex || p.text);
}

// Detect LaTeX commands and inline math tokens in plain text and wrap only those parts in $...$.
const LATEX_CMD = /\\[a-zA-Z]+(?:\s*(?:\[[^\]\n]*\]|\{(?:[^{}]|\{[^{}]*\})*\}|[_^](?:\{(?:[^{}]|\{[^{}]*\})*\}|[a-zA-Z0-9])))*/;
const SUB_SUP = /\b[a-zA-Z0-9)]+(?:[_^](?:\{(?:[^{}]|\{[^{}]*\})*\}|[a-zA-Z0-9+-]+))+/;
const MATH_ATOM = `(?:${LATEX_CMD.source}|${SUB_SUP.source})`;
const LATEX_OP = `\\\\(?:le|ge|leq|geq|neq|ne|approx|equiv|sim|cdot|times|div|pm|mp|to|rightarrow|Rightarrow|leftarrow|Leftarrow|iff|in|notin|subset|subseteq|cup|cap|land|lor|dots|ldots|cdots|,)\\b`;
const MATH_OP = `(?:\\s*(?:[=+\\-*/<>|,:;]|${LATEX_OP})\\s*)`;
const MATH_RHS = `(?:${MATH_ATOM}|[a-zA-Z0-9]+\\([^()\n]{1,40}\\)|\\([^()\n]{1,60}\\)|[0-9]+(?:\\.[0-9]+)?|[a-zA-Z](?![a-zA-Z]))`;
const MATH_LHS = `(?:[a-zA-Z](?:\\([a-zA-Z0-9,\\s]{1,16}\\))?\\s*=\\s*|(?:\\b[a-zA-Z](?![a-zA-Z])|\\b[0-9]+(?:\\.[0-9]+)?)\\s+(?=${LATEX_OP}))`;
const MATH_EXPR_RE = new RegExp(
  `(?:(?:${MATH_LHS})?${MATH_ATOM}(?:\\s+${MATH_RHS}|${MATH_OP}${MATH_RHS})*)`,
  'g',
);

export function wrapLatexParts(text) {
  const source = String(text ?? '');
  if (!source.trim()) return source;
  // Preserve existing $...$, $$...$$, and normalize \(...\) / \[...\] into $...$ / $$...$$.
  let out = '';
  let at = 0;
  const wrapPlain = (chunk) => chunk.replace(MATH_EXPR_RE, (match) => {
    const trimmed = match.trim();
    if (!trimmed) return match;
    const lead = match.slice(0, match.indexOf(trimmed));
    const trail = match.slice(match.indexOf(trimmed) + trimmed.length);
    return `${lead}$${trimmed}$${trail}`;
  });
  for (const m of source.matchAll(DELIM_RE)) {
    if (m.index > at) out += wrapPlain(source.slice(at, m.index));
    if (m[1] != null) out += `$$${m[1]}$$`;
    else if (m[2] != null) out += `$$${m[2].trim()}$$`;
    else if (m[3] != null) out += `$${m[3].trim()}$`;
    else out += `$${m[4]}$`;
    at = m.index + m[0].length;
  }
  if (at < source.length) out += wrapPlain(source.slice(at));
  return out;
}

export function mathHtml(katex, text) {
  const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return mathSegments(text).map((p) => {
    if (p.tex == null) return escape(p.text);
    const key = renderCacheKey('katex', p.display ? 'd' : 'i', p.tex);
    return katexCache.getOrRender(key, () =>
      katex.renderToString(p.tex, { displayMode: p.display, throwOnError: false, output: 'html' })
    );
  }).join('');
}

function boxStyle(el, { size = 16, rgba = [0, 0, 0, 1], align = 0 } = {}) {
  Object.assign(el.style, {
    fontSize: `${size}px`,
    color: `rgba(${rgba.slice(0, 3).map((c) => Math.round(c * 255)).join(',')},${rgba[3] ?? 1})`,
    textAlign: ['left', 'center', 'right'][align] || 'left',
  });
}

export async function mathSize(text, style) {
  const katex = await loadKatex();
  const probe = document.createElement('div');
  probe.className = 'math-box math-probe';
  boxStyle(probe, style);
  probe.innerHTML = mathHtml(katex, text);
  document.body.append(probe);
  const size = [Math.ceil(probe.scrollWidth + 12), Math.ceil(probe.scrollHeight + 10)];
  probe.remove();
  return size;
}

export async function typesetMath(render, texts) {
  const boxes = (texts || []).filter((t) => t.math && t.id != null);
  if (!boxes.length || !render) return;
  let katex;
  try { katex = await loadKatex(); } catch { return; }
  const ordered = boxes
    .map((t) => ({
      t,
      raw: (t.runs || []).map((r) => r.text).join('').replaceAll('​', ''),
      y: t.frame?.[1] ?? t.bounds?.[1] ?? 0,
      x: t.frame?.[0] ?? t.bounds?.[0] ?? 0,
    }))
    .sort((a, b) => (Math.abs(a.y - b.y) > 12 ? a.y - b.y : a.x - b.x));
  const live = evaluateLiveMathSheet(ordered.map((o) => ({ id: String(o.t.id), text: o.raw })));
  const liveById = new Map(live.results.map((r) => [r.id, r]));

  for (const { t, raw } of ordered) {
    const item = render.querySelector(`[data-item="${CSS.escape(t.id)}"]`), group = item?.querySelector('g[data-box]');
    if (!group || group.querySelector(':scope > foreignObject')) continue;
    const [w, h] = group.dataset.box.split(' ').map(Number), run = t.runs?.[0];
    const fo = document.createElementNS(SVG, 'foreignObject');
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: w, height: h })) fo.setAttribute(k, v);
    const box = document.createElementNS(XHTML, 'div');
    box.className = 'math-box';
    boxStyle(box, { size: run?.font_size, rgba: run?.rgba, align: run?.alignment });
    box.innerHTML = mathHtml(katex, raw);
    const res = liveById.get(String(t.id));
    if (res && res.display != null && (res.kind === 'eval' || res.kind === 'assign-eval')) {
      const badge = document.createElementNS(XHTML, 'span');
      badge.className = 'math-live-result';
      badge.dataset.state = res.state;
      badge.textContent = ` ${res.display}`;
      badge.style.cssText = 'opacity:0.72;font-weight:600;margin-left:4px;color:var(--accent,#2563eb);';
      box.append(badge);
    }
    fo.append(box);
    group.append(fo);
    for (const el of group.querySelectorAll(':scope > text')) el.setAttribute('visibility', 'hidden');
    const fit = Math.min(1, (w - 4) / Math.max(1, box.scrollWidth), (h - 2) / Math.max(1, box.scrollHeight));
    if (fit < 0.999) box.style.transform = `scale(${fit})`;
  }
}

export async function previewMath(el, text, style) {
  const katex = await loadKatex();
  boxStyle(el, style);
  el.innerHTML = text.trim() ? mathHtml(katex, text) : '';
}
