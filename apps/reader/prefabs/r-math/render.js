import { escapeHtml } from '../kit/svg.js';
import { presetPreview, COLOR_PALETTES, DEFAULT_GROUP_COLORS, safeColor, resolveBoxplotGroups } from './preview.js';
import { normalizeParams, paramsToValues, substituteParams } from '../../prefab-params.js';

export { COLOR_PALETTES, DEFAULT_GROUP_COLORS, safeColor, resolveBoxplotGroups };

export const PRESET_LABELS = {
  normal: 'Normal distribution',
  t: 'Student t distribution',
  chisq: 'Chi-squared distribution',
  binomial: 'Binomial PMF',
  histogram: 'Histogram + Density',
  boxplot: 'Boxplot comparison',
  scatter: 'Scatterplot + Fit',
  custom: 'Custom R plot',
};

const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

function parseNumList(raw, fallback) {
  const nums = String(raw ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((s) => Number(s))
    .filter(Number.isFinite);
  return nums.length ? nums : fallback;
}

const rStr = (s) => JSON.stringify(String(s ?? ''));

export function normalize(raw = {}) {
  const preset = PRESET_LABELS[raw.preset] ? raw.preset : 'normal';
  const width = Math.round(clamp(raw.width, 200, 1200, 480));
  const height = Math.round(clamp(raw.height, 140, 900, 300));
  const paramDefs = Array.isArray(raw.paramDefs)
    ? normalizeParams(raw.paramDefs)
    : Array.isArray(raw.params)
      ? normalizeParams(raw.params)
      : [];
  const params = raw.params && typeof raw.params === 'object' && !Array.isArray(raw.params)
    ? { ...raw.params }
    : {};
  const cache = raw.cache && typeof raw.cache === 'object' && typeof raw.cache.svg === 'string'
    ? {
        svg: raw.cache.svg,
        stdout: String(raw.cache.stdout ?? ''),
        generatedAt: String(raw.cache.generatedAt ?? ''),
        rVersion: String(raw.cache.rVersion ?? ''),
      }
    : null;
  return {
    type: 'r_figure',
    schemaVersion: 1,
    preset,
    title: String(raw.title ?? '').slice(0, 120),
    params,
    ...(paramDefs.length ? { paramDefs } : {}),
    rCode: typeof raw.rCode === 'string' ? raw.rCode.slice(0, 20000) : '',
    width,
    height,
    ...(cache ? { cache } : {}),
  };
}

export function formatRTitle(title, width = 480) {
  const t = String(title || '').trim();
  const maxChars = Math.max(28, Math.floor((width - 90) / 7.5));
  if (t.length <= maxChars) return { text: t, cex: 1.05, lines: 1 };
  const words = t.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > maxChars) { lines.push(cur); cur = w; }
    else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return { text: lines.join('\n'), cex: lines.length > 2 ? 0.85 : 0.95, lines: lines.length };
}

export function buildPresetRCode(rawSpec) {
  const s = normalize(rawSpec);
  const interactiveValues = s.paramDefs?.length ? paramsToValues(s.paramDefs) : null;
  if (s.preset === 'custom') {
    const base = s.rCode || 'plot(1:10, main = "Custom R Plot")';
    return interactiveValues ? substituteParams(base, interactiveValues, 'r') : base;
  }
  const p = interactiveValues ? { ...s.params, ...interactiveValues } : s.params;
  const col = safeColor(p.color, '#245dc4');
  const showGrid = p.grid !== false;
  const tf = formatRTitle(s.title || PRESET_LABELS[s.preset], s.width);
  const title = tf.text;
  const topMar = Math.min(4.8, 2.0 + tf.lines * 0.9);
  const basePar = `par(mar = c(4.1, 4.2, ${topMar.toFixed(1)}, 1.2), cex.main = ${tf.cex}, family = "sans", bg = "#ffffff")`;

  if (s.preset === 'normal') {
    const mean = clamp(p.mean, -1e6, 1e6, 0);
    const sd = clamp(p.sd, 1e-6, 1e6, 1);
    const lo = mean - 4 * sd, hi = mean + 4 * sd;
    const from = clamp(p.from, lo, hi, mean - 1.96 * sd);
    const to = clamp(p.to, lo, hi, mean + 1.96 * sd);
    const region = ['between', 'lower', 'upper', 'none'].includes(p.region) ? p.region : 'between';
    const shadeCode = region === 'none'
      ? ''
      : region === 'lower'
        ? `sx <- seq(${lo}, ${to}, length.out = 200); polygon(c(${lo}, sx, ${to}), c(0, dnorm(sx, ${mean}, ${sd}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA)\nprob <- pnorm(${to}, ${mean}, ${sd})`
        : region === 'upper'
          ? `sx <- seq(${from}, ${hi}, length.out = 200); polygon(c(${from}, sx, ${hi}), c(0, dnorm(sx, ${mean}, ${sd}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA)\nprob <- pnorm(${from}, ${mean}, ${sd}, lower.tail = FALSE)`
          : `a <- min(${from}, ${to}); b <- max(${from}, ${to}); sx <- seq(a, b, length.out = 200); polygon(c(a, sx, b), c(0, dnorm(sx, ${mean}, ${sd}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA)\nprob <- pnorm(b, ${mean}, ${sd}) - pnorm(a, ${mean}, ${sd})`;
    return [
      basePar,
      `x <- seq(${lo}, ${hi}, length.out = 400)`,
      `y <- dnorm(x, mean = ${mean}, sd = ${sd})`,
      `plot(x, y, type = "l", lwd = 2.2, col = ${rStr(col)}, main = ${rStr(title)}, xlab = ${rStr(p.xlab || 'x')}, ylab = ${rStr(p.ylab || 'Density')}, bty = "l")`,
      showGrid ? 'grid(col = "#e5e7eb", lty = 1)' : '',
      shadeCode,
      `lines(x, y, lwd = 2.2, col = ${rStr(col)})`,
      region !== 'none' ? `legend("topright", legend = sprintf("P = %.4f", prob), bty = "n", text.col = ${rStr(col)})` : '',
      region !== 'none' ? 'cat(sprintf("Shaded probability: %.6f\\n", prob))' : '',
    ].filter(Boolean).join('\n');
  }

  if (s.preset === 't') {
    const df = clamp(p.df, 1, 1e5, 12);
    const from = clamp(p.from, -10, 10, 2.179);
    const to = clamp(p.to, -10, 10, 5);
    const region = ['between', 'lower', 'upper', 'none'].includes(p.region) ? p.region : 'upper';
    const shade = region === 'lower'
      ? `sx <- seq(-5, ${to}, length.out = 200); polygon(c(-5, sx, ${to}), c(0, dt(sx, ${df}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA); prob <- pt(${to}, ${df})`
      : region === 'upper'
        ? `sx <- seq(${from}, 5, length.out = 200); polygon(c(${from}, sx, 5), c(0, dt(sx, ${df}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA); prob <- pt(${from}, ${df}, lower.tail = FALSE)`
        : region === 'between'
          ? `a <- min(${from}, ${to}); b <- max(${from}, ${to}); sx <- seq(a, b, length.out = 200); polygon(c(a, sx, b), c(0, dt(sx, ${df}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA); prob <- pt(b, ${df}) - pt(a, ${df})`
          : '';
    return [
      basePar,
      `x <- seq(-5, 5, length.out = 400)`,
      `y <- dt(x, df = ${df})`,
      `plot(x, y, type = "l", lwd = 2.2, col = ${rStr(col)}, main = ${rStr(title)}, xlab = ${rStr(p.xlab || 't')}, ylab = ${rStr(p.ylab || 'Density')}, bty = "l")`,
      showGrid ? 'grid(col = "#e5e7eb", lty = 1)' : '',
      shade,
      `lines(x, y, lwd = 2.2, col = ${rStr(col)})`,
      shade ? `legend("topright", legend = sprintf("P = %.4f", prob), bty = "n", text.col = ${rStr(col)})` : '',
    ].filter(Boolean).join('\n');
  }

  if (s.preset === 'chisq') {
    const df = clamp(p.df, 1, 500, 5);
    const hi = Math.max(12, Math.ceil(df + 5 * Math.sqrt(2 * df)));
    const from = clamp(p.from, 0, hi, 11.07);
    const region = ['upper', 'lower', 'none'].includes(p.region) ? p.region : 'upper';
    const shade = region === 'upper'
      ? `sx <- seq(${from}, ${hi}, length.out = 200); polygon(c(${from}, sx, ${hi}), c(0, dchisq(sx, ${df}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA); prob <- pchisq(${from}, ${df}, lower.tail = FALSE)`
      : region === 'lower'
        ? `sx <- seq(0, ${from}, length.out = 200); polygon(c(0, sx, ${from}), c(0, dchisq(sx, ${df}), 0), col = adjustcolor(${rStr(col)}, alpha.f = 0.22), border = NA); prob <- pchisq(${from}, ${df})`
        : '';
    const xlabExpr = p.xlab ? rStr(p.xlab) : 'expression(chi^2)';
    return [
      basePar,
      `x <- seq(0.01, ${hi}, length.out = 400)`,
      `y <- dchisq(x, df = ${df})`,
      `plot(x, y, type = "l", lwd = 2.2, col = ${rStr(col)}, main = ${rStr(title)}, xlab = ${xlabExpr}, ylab = ${rStr(p.ylab || 'Density')}, bty = "l")`,
      showGrid ? 'grid(col = "#e5e7eb", lty = 1)' : '',
      shade,
      `lines(x, y, lwd = 2.2, col = ${rStr(col)})`,
      shade ? `legend("topright", legend = sprintf("P = %.4f", prob), bty = "n", text.col = ${rStr(col)})` : '',
    ].filter(Boolean).join('\n');
  }

  if (s.preset === 'binomial') {
    const size = Math.round(clamp(p.size, 1, 200, 15));
    const prob = clamp(p.prob, 0, 1, 0.4);
    return [
      basePar,
      `k <- 0:${size}`,
      `pmf <- dbinom(k, size = ${size}, prob = ${prob})`,
      `barplot(pmf, names.arg = k, col = adjustcolor(${rStr(col)}, alpha.f = 0.78), border = ${rStr(col)}, main = ${rStr(title)}, xlab = ${rStr(p.xlab || 'k (Successes)')}, ylab = ${rStr(p.ylab || 'P(X = k)')})`,
      showGrid ? 'grid(nx = NA, ny = NULL, col = "#e5e7eb", lty = 1)' : '',
      `cat(sprintf("Mean = %.4f, SD = %.4f\\n", ${size} * ${prob}, sqrt(${size} * ${prob} * (1 - ${prob}))))`,
    ].filter(Boolean).join('\n');
  }

  if (s.preset === 'histogram') {
    const vals = parseNumList(p.values, [12, 15, 14, 18, 19, 21, 17, 16, 22, 24]);
    const bins = Math.round(clamp(p.bins, 2, 60, 7));
    const density = p.density !== false;
    const ylabArg = p.ylab ? `, ylab = ${rStr(p.ylab)}` : '';
    return [
      basePar,
      `v <- c(${vals.join(', ')})`,
      `hist(v, breaks = ${bins}, probability = ${density ? 'TRUE' : 'FALSE'}, col = adjustcolor(${rStr(col)}, alpha.f = 0.28), border = ${rStr(col)}, main = ${rStr(title)}, xlab = ${rStr(p.xlab || 'Value')}${ylabArg})`,
      showGrid ? 'grid(nx = NA, ny = NULL, col = "#e5e7eb", lty = 1)' : '',
      density ? `lines(density(v), lwd = 2.2, col = ${rStr(col)})` : '',
      'cat(sprintf("n = %d, mean = %.4f, sd = %.4f, median = %.4f\\n", length(v), mean(v), sd(v), median(v)))',
    ].filter(Boolean).join('\n');
  }

  if (s.preset === 'boxplot') {
    const groups = resolveBoxplotGroups(p);
    const horizontal = Boolean(p.horizontal);
    const notch = Boolean(p.notch);
    const showMean = Boolean(p.showMean);
    const xlab = String(p.xlab || '').trim();
    const ylab = String(p.ylab || 'Value').trim() || 'Value';
    const listEntries = groups.map((g) => `  ${rStr(g.name)} = c(${g.values.join(', ')})`).join(',\n');
    const colVec = `c(${groups.map((g) => rStr(g.color)).join(', ')})`;
    const opts = [
      'col = adjustcolor(box_cols, alpha.f = 0.35)',
      'border = box_cols',
      `main = ${rStr(title)}`,
      horizontal
        ? `xlab = ${rStr(ylab)}${xlab ? `, ylab = ${rStr(xlab)}` : ''}`
        : `${xlab ? `xlab = ${rStr(xlab)}, ` : ''}ylab = ${rStr(ylab)}`,
      horizontal ? 'horizontal = TRUE, las = 1' : '',
      notch ? 'notch = TRUE' : '',
    ].filter(Boolean).join(', ');
    const summaryLine = groups.length === 2 && groups[0].values.length >= 2 && groups[1].values.length >= 2
      ? 'print(t.test(groups[[1]], groups[[2]]))'
      : 'cat(paste(sprintf("%s: n=%d, median=%.2f, mean=%.2f", names(groups), lengths(groups), sapply(groups, median), sapply(groups, mean)), collapse = "\\n"), "\\n")';
    return [
      basePar,
      `groups <- list(\n${listEntries}\n)`,
      `box_cols <- ${colVec}`,
      `boxplot(groups, ${opts})`,
      showGrid ? (horizontal ? 'grid(nx = NULL, ny = NA, col = "#e5e7eb", lty = 1)' : 'grid(nx = NA, ny = NULL, col = "#e5e7eb", lty = 1)') : '',
      showMean ? (horizontal ? 'points(sapply(groups, mean), seq_along(groups), pch = 18, cex = 1.3, col = box_cols)' : 'points(seq_along(groups), sapply(groups, mean), pch = 18, cex = 1.3, col = box_cols)') : '',
      summaryLine,
    ].filter(Boolean).join('\n');
  }

  const xs = parseNumList(p.x, [1, 2, 3, 4, 5, 6, 7, 8]);
  const ys = parseNumList(p.y, [2.1, 3.8, 6.2, 7.9, 10.4, 11.7, 14.2, 15.8]);
  const n = Math.min(xs.length, ys.length);
  const fit = p.fit !== false;
  return [
    basePar,
    `x <- c(${xs.slice(0, n).join(', ')})`,
    `y <- c(${ys.slice(0, n).join(', ')})`,
    `plot(x, y, pch = 19, col = ${rStr(col)}, main = ${rStr(title)}, xlab = ${rStr(p.xlab || 'x')}, ylab = ${rStr(p.ylab || 'y')}, bty = "l")`,
    showGrid ? 'grid(col = "#e5e7eb", lty = 1)' : '',
    fit ? 'm <- lm(y ~ x)\nabline(m, col = "#b83228", lwd = 2)\ns <- summary(m)\nlegend("topleft", legend = sprintf("y = %.3f + %.3fx  (R² = %.3f)", coef(m)[1], coef(m)[2], s$r.squared), bty = "n", text.col = "#b83228")\ncat(sprintf("Intercept = %.4f, Slope = %.4f, R^2 = %.4f\\n", coef(m)[1], coef(m)[2], s$r.squared))' : '',
  ].filter(Boolean).join('\n');
}

const SAFE_TAGS = new Set([
  'svg', 'g', 'defs', 'clippath', 'line', 'rect', 'circle', 'ellipse',
  'path', 'polygon', 'polyline', 'text', 'tspan', 'marker',
]);
const DROP_CONTENT_TAGS = ['script', 'style', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'image'];
const ATTR_CASE = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  clippathunits: 'clipPathUnits',
  markerwidth: 'markerWidth',
  markerheight: 'markerHeight',
  refx: 'refX',
  refy: 'refY',
  markerunits: 'markerUnits',
};
const SAFE_ATTRS = new Set([
  'xmlns', 'viewbox', 'preserveaspectratio', 'width', 'height', 'id', 'class',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'dx', 'dy',
  'd', 'points', 'transform', 'fill', 'fill-opacity', 'fill-rule',
  'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset',
  'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity', 'opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline',
  'clip-path', 'clippathunits', 'style',
]);
const SAFE_STYLE_PROPS = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-dasharray',
  'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-opacity', 'opacity',
  'font-size', 'font-weight', 'font-style', 'font-family', 'text-anchor', 'dominant-baseline',
]);

function sanitizeStyle(raw) {
  return String(raw || '')
    .split(';')
    .map((decl) => {
      const i = decl.indexOf(':');
      if (i === -1) return '';
      const prop = decl.slice(0, i).trim().toLowerCase();
      const val = decl.slice(i + 1).trim();
      if (!SAFE_STYLE_PROPS.has(prop) || !val || /url\(|expression\(|javascript:|vbscript:|data:/i.test(val)) return '';
      return `${prop}:${val}`;
    })
    .filter(Boolean)
    .join(';');
}

export function sanitizeRPlotSvg(rawSvg) {
  const src = String(rawSvg ?? '').trim();
  if (!src) return '';
  const match = src.match(/<svg\b[\s\S]*?<\/svg>|<svg\b[^>]*\/>/i);
  if (!match) return '';
  let body = match[0]
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '');

  for (const tag of DROP_CONTENT_TAGS) {
    body = body.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi'), '');
    body = body.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }

  const glyphs = new Map();
  body = body.replace(/<g\s+id="(glyph-[A-Za-z0-9_-]+)"[^>]*>([\s\S]*?)<\/g>/gi, (_, id, inner) => {
    glyphs.set(id, inner.trim());
    return '';
  });

  if (glyphs.size) {
    body = body.replace(/<use\b([^>]*?)\/?>(?:\s*<\/use>)?/gi, (_, attrStr) => {
      const href = /(?:xlink:)?href\s*=\s*["']#(glyph-[A-Za-z0-9_-]+)["']/i.exec(attrStr)?.[1];
      if (!href || !glyphs.has(href)) return '';
      const x = Number(/\bx\s*=\s*["']([^"']+)["']/i.exec(attrStr)?.[1] || 0);
      const y = Number(/\by\s*=\s*["']([^"']+)["']/i.exec(attrStr)?.[1] || 0);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return '';
      return `<g transform="translate(${x} ${y})">${glyphs.get(href)}</g>`;
    });
  }

  const out = [];
  const stack = [];
  let cursor = 0;
  const tagRe = /<(\/?)([A-Za-z][A-Za-z0-9:_-]*)([^>]*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(body)) !== null) {
    if (m.index > cursor) {
      const txt = body.slice(cursor, m.index).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      if (txt) out.push(escapeHtml(txt));
    }
    cursor = m.index + m[0].length;
    const isClose = m[1] === '/';
    const rawName = m[2].includes(':') ? m[2].split(':').pop() : m[2];
    const tag = rawName.toLowerCase();
    const attrText = m[3] || '';
    const selfClose = m[4] === '/';
    if (!SAFE_TAGS.has(tag)) continue;
    const canonTag = tag === 'clippath' ? 'clipPath' : tag;
    if (isClose) {
      while (stack.length) {
        const top = stack.pop();
        out.push(`</${top}>`);
        if (top === canonTag) break;
      }
      continue;
    }
    const attrs = new Map();
    const attrRe = /([A-Za-z_:][A-Za-z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let am;
    while ((am = attrRe.exec(attrText)) !== null) {
      const lowerKey = am[1].toLowerCase();
      if (lowerKey.startsWith('on') || !SAFE_ATTRS.has(lowerKey)) continue;
      const val = am[2] ?? am[3] ?? am[4] ?? '';
      if (/javascript:|vbscript:|data:|expression\s*\(/i.test(val)) continue;
      if (/url\(/i.test(val)) {
        if (lowerKey !== 'clip-path' || !/^url\(\s*#[A-Za-z_][A-Za-z0-9_.:-]*\s*\)$/.test(val.trim())) continue;
      }
      const cleanVal = lowerKey === 'style' ? sanitizeStyle(val) : val;
      if (lowerKey === 'style' && !cleanVal) continue;
      attrs.set(ATTR_CASE[lowerKey] || lowerKey, cleanVal);
    }
    if (canonTag === 'svg') {
      attrs.set('xmlns', 'http://www.w3.org/2000/svg');
      if (!attrs.has('viewBox')) attrs.set('viewBox', '0 0 480 300');
    }
    const attrStr = [...attrs.entries()].map(([k, v]) => ` ${k}="${escapeHtml(v)}"`).join('');
    out.push(`<${canonTag}${attrStr}${selfClose ? '/>' : '>'}`);
    if (!selfClose) stack.push(canonTag);
  }
  if (cursor < body.length) out.push(escapeHtml(body.slice(cursor)));
  while (stack.length) out.push(`</${stack.pop()}>`);
  const finalSvg = out.join('');
  return finalSvg.startsWith('<svg') ? finalSvg : '';
}

function placeholderCard(s) {
  const w = s.width, h = s.height;
  const title = s.title || PRESET_LABELS[s.preset] || 'R Figure';
  const titleSize = title.length > 48 ? 11 : title.length > 34 ? 12.5 : 14;
  const plot = presetPreview(s, [52, 44, w - 28, h - 58], safeColor(s.params?.color, '#245dc4'));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif">
    <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="8" fill="#ffffff" stroke="#dce0e5" stroke-width="1.5"/>
    <rect x="14" y="12" width="44" height="20" rx="5" fill="#eaf0fc"/>
    <text x="36" y="26" text-anchor="middle" font-size="11" font-weight="700" fill="#245dc4">R</text>
    <text x="68" y="27" font-size="${titleSize}" font-weight="600" fill="#242830">${escapeHtml(title)}</text>
    ${plot}
    <text x="${w / 2}" y="${h - 18}" text-anchor="middle" font-size="11" fill="#626b76">Preview · Run in R inside the editor for the exact plot</text>
  </svg>`;
  return { svg, width: w, height: h };
}

export function render(raw) {
  const s = normalize(raw);
  if (s.cache?.svg) {
    const clean = sanitizeRPlotSvg(s.cache.svg);
    if (clean) return { svg: clean, width: s.width, height: s.height };
  }
  return placeholderCard(s);
}

export const name = (spec) => (spec?.title ? `R: ${spec.title}` : PRESET_LABELS[spec?.preset] || 'R figure');
