import { escapeHtml } from '../kit/svg.js';
import { paramsToValues, substituteParams } from '../../prefab-params.js';

export const COLOR_PALETTES = {
  classic: {
    label: 'Classic',
    colors: ['#245dc4', '#1d7a4a', '#d97706', '#b83228', '#7c3aed', '#0891b2', '#be185d', '#4b5563'],
  },
  colorblind: {
    label: 'Colorblind-safe',
    colors: ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#f0e442', '#333333'],
  },
  pastel: {
    label: 'Pastel',
    colors: ['#5b8def', '#52b788', '#f4a261', '#e76f51', '#a78bfa', '#38bdf8', '#f472b6', '#94a3b8'],
  },
  monochrome: {
    label: 'Monochrome',
    colors: ['#1e293b', '#475569', '#64748b', '#94a3b8', '#334155', '#0f172a', '#78716c', '#52525b'],
  },
};

export const DEFAULT_GROUP_COLORS = COLOR_PALETTES.classic.colors;

export function safeColor(c, fallback = '#245dc4') {
  const s = String(c ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

const DEFAULT_BOXPLOT_DATA = [
  { name: 'Group A', values: [14, 16, 15, 19, 18, 17, 21] },
  { name: 'Group B', values: [19, 22, 24, 21, 25, 23, 27] },
  { name: 'Group C', values: [16, 18, 20, 17, 22, 19, 24] },
];

const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const nums = (raw, fallback) => {
  const list = String(raw ?? '').split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite);
  return list.length ? list : fallback;
};
const f = (n) => (Math.round(n * 10) / 10).toString();

export function resolveBoxplotGroups(p = {}) {
  const paletteKey = COLOR_PALETTES[p.palette] ? p.palette : 'classic';
  const palette = COLOR_PALETTES[paletteKey].colors;
  const extraColors = Array.isArray(p.colors) ? p.colors : [];
  const legacyColor = safeColor(p.color, '');

  const pickColor = (rawColor, index) => {
    const direct = safeColor(rawColor, '');
    if (direct) return direct;
    const fromArray = safeColor(extraColors[index], '');
    if (fromArray) return fromArray;
    if (index === 0 && legacyColor) return legacyColor;
    return palette[index % palette.length];
  };

  if (Array.isArray(p.groups) && p.groups.length > 0) {
    return p.groups.slice(0, 20).map((g, i) => {
      const item = g && typeof g === 'object' ? g : {};
      const fallbackNums = DEFAULT_BOXPLOT_DATA[i % DEFAULT_BOXPLOT_DATA.length].values;
      const rawValues = Array.isArray(item.values) ? item.values.join(', ') : String(item.values ?? '');
      const parsed = nums(rawValues, fallbackNums);
      const name = String(item.name ?? item.label ?? `Group ${i + 1}`).trim() || `Group ${i + 1}`;
      return {
        name,
        rawValues,
        values: parsed,
        color: pickColor(item.color, i),
      };
    });
  }

  const rawA = p.groupA ?? '14, 16, 15, 19, 18, 17, 21';
  const rawB = p.groupB ?? '19, 22, 24, 21, 25, 23, 27';
  return [
    {
      name: String(p.labelA || 'Group A'),
      rawValues: String(rawA),
      values: nums(rawA, DEFAULT_BOXPLOT_DATA[0].values),
      color: pickColor('', 0),
    },
    {
      name: String(p.labelB || 'Group B'),
      rawValues: String(rawB),
      values: nums(rawB, DEFAULT_BOXPLOT_DATA[1].values),
      color: pickColor('', 1),
    },
  ];
}

function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
export const dnorm = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
export const dt = (x, df) => Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2) - 0.5 * Math.log(df * Math.PI) - ((df + 1) / 2) * Math.log(1 + (x * x) / df));
export const dchisq = (x, df) => (x <= 0 ? 0 : Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.log(2) - lgamma(df / 2)));
export const dbinom = (k, n, p) => {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
};
export function quantile(sorted, q) {
  const h = (sorted.length - 1) * q, lo = Math.floor(h);
  return sorted[lo] + (h - lo) * ((sorted[Math.min(lo + 1, sorted.length - 1)]) - sorted[lo]);
}

function curve(box, density, lo, hi, shade, col) {
  const [x0, y0, x1, y1] = box, n = 80;
  const xs = Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
  const ys = xs.map(density).map((y) => (Number.isFinite(y) ? y : 0));
  const top = Math.max(...ys) || 1;
  const X = (x) => x0 + ((x - lo) / (hi - lo)) * (x1 - x0), Y = (y) => y1 - (Math.min(y, top * 1.05) / (top * 1.08)) * (y1 - y0);
  const line = xs.map((x, i) => `${f(X(x))},${f(Y(ys[i]))}`).join(' ');
  let area = '';
  if (shade) {
    const a = Math.max(lo, Math.min(shade[0], shade[1])), b = Math.min(hi, Math.max(shade[0], shade[1]));
    if (b > a) {
      const sx = Array.from({ length: 41 }, (_, i) => a + ((b - a) * i) / 40);
      area = `<polygon points="${f(X(a))},${f(y1)} ${sx.map((x) => `${f(X(x))},${f(Y(density(x)))}`).join(' ')} ${f(X(b))},${f(y1)}" fill="${col}" fill-opacity="0.22"/>`;
    }
  }
  return `${area}<polyline points="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>`;
}
function bars(box, heights, col, { gap = 0.18, fill = 0.78 } = {}) {
  const [x0, y0, x1, y1] = box, top = Math.max(...heights) || 1, w = (x1 - x0) / heights.length;
  return heights.map((h, i) => {
    const bh = (h / (top * 1.08)) * (y1 - y0);
    return `<rect x="${f(x0 + i * w + (w * gap) / 2)}" y="${f(y1 - bh)}" width="${f(w * (1 - gap))}" height="${f(bh)}" fill="${col}" fill-opacity="${fill}" stroke="${col}" stroke-width="0.8"/>`;
  }).join('');
}
function boxplot(box, values, cx, half, col, { horizontal = false, showMean = false } = {}) {
  const [x0, y0, x1, y1] = box;
  return (lo, hi) => {
    const s = [...values].sort((a, b) => a - b);
    const [q1, med, q3] = [0.25, 0.5, 0.75].map((q) => quantile(s, q));
    const iqr = q3 - q1, inside = s.filter((v) => v >= q1 - 1.5 * iqr && v <= q3 + 1.5 * iqr);
    const wl = Math.min(...inside), wh = Math.max(...inside);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    if (horizontal) {
      const X = (v) => x0 + ((v - lo) / (hi - lo || 1)) * (x1 - x0);
      const cy = cx;
      const outliers = s.filter((v) => v < wl || v > wh).map((v) => `<circle cx="${f(X(v))}" cy="${f(cy)}" r="2.2" fill="none" stroke="${col}"/>`).join('');
      const meanMark = showMean
        ? `<polygon points="${f(X(mean))},${f(cy - 3.6)} ${f(X(mean) + 3.6)},${f(cy)} ${f(X(mean))},${f(cy + 3.6)} ${f(X(mean) - 3.6)},${f(cy)}" fill="${col}" stroke="#ffffff" stroke-width="0.9"/>`
        : '';
      return `<line x1="${f(X(wl))}" y1="${f(cy)}" x2="${f(X(q1))}" y2="${f(cy)}" stroke="${col}" stroke-dasharray="3 2"/>`
        + `<line x1="${f(X(q3))}" y1="${f(cy)}" x2="${f(X(wh))}" y2="${f(cy)}" stroke="${col}" stroke-dasharray="3 2"/>`
        + `<line x1="${f(X(wl))}" y1="${f(cy - half / 2)}" x2="${f(X(wl))}" y2="${f(cy + half / 2)}" stroke="${col}"/>`
        + `<line x1="${f(X(wh))}" y1="${f(cy - half / 2)}" x2="${f(X(wh))}" y2="${f(cy + half / 2)}" stroke="${col}"/>`
        + `<rect x="${f(X(q1))}" y="${f(cy - half)}" width="${f(Math.max(1, X(q3) - X(q1)))}" height="${f(2 * half)}" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="1.2"/>`
        + `<line x1="${f(X(med))}" y1="${f(cy - half)}" x2="${f(X(med))}" y2="${f(cy + half)}" stroke="${col}" stroke-width="2.4"/>`
        + meanMark + outliers;
    }
    const Y = (v) => y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0);
    const outliers = s.filter((v) => v < wl || v > wh).map((v) => `<circle cx="${f(cx)}" cy="${f(Y(v))}" r="2.2" fill="none" stroke="${col}"/>`).join('');
    const meanMark = showMean
      ? `<polygon points="${f(cx)},${f(Y(mean) - 3.6)} ${f(cx + 3.6)},${f(Y(mean))} ${f(cx)},${f(Y(mean) + 3.6)} ${f(cx - 3.6)},${f(Y(mean))}" fill="${col}" stroke="#ffffff" stroke-width="0.9"/>`
      : '';
    return `<line x1="${f(cx)}" y1="${f(Y(wl))}" x2="${f(cx)}" y2="${f(Y(q1))}" stroke="${col}" stroke-dasharray="3 2"/><line x1="${f(cx)}" y1="${f(Y(q3))}" x2="${f(cx)}" y2="${f(Y(wh))}" stroke="${col}" stroke-dasharray="3 2"/>`
      + `<line x1="${f(cx - half / 2)}" y1="${f(Y(wl))}" x2="${f(cx + half / 2)}" y2="${f(Y(wl))}" stroke="${col}"/><line x1="${f(cx - half / 2)}" y1="${f(Y(wh))}" x2="${f(cx + half / 2)}" y2="${f(Y(wh))}" stroke="${col}"/>`
      + `<rect x="${f(cx - half)}" y="${f(Y(q3))}" width="${f(2 * half)}" height="${f(Math.max(1, Y(q1) - Y(q3)))}" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="1.2"/>`
      + `<line x1="${f(cx - half)}" y1="${f(Y(med))}" x2="${f(cx + half)}" y2="${f(Y(med))}" stroke="${col}" stroke-width="2.4"/>`
      + meanMark + outliers;
  };
}

export function presetPreview(s, box, col = '#245dc4') {
  const interactiveValues = s.paramDefs?.length ? paramsToValues(s.paramDefs) : null;
  const p = interactiveValues ? { ...(s.params || {}), ...interactiveValues } : (s.params || {});
  const [x0, y0, x1, y1] = box;
  const axes = `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="#94a3b8" stroke-width="1.2"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="#94a3b8" stroke-width="1.2"/>`;
  const label = (text, x, y, anchor = 'middle') => `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-size="10" fill="#626b76">${escapeHtml(text)}</text>`;
  if (s.preset === 'normal') {
    const mean = clamp(p.mean, -1e6, 1e6, 0), sd = clamp(p.sd, 1e-6, 1e6, 1), lo = mean - 4 * sd, hi = mean + 4 * sd;
    const from = clamp(p.from, lo, hi, mean - 1.96 * sd), to = clamp(p.to, lo, hi, mean + 1.96 * sd);
    const region = ['between', 'lower', 'upper', 'none'].includes(p.region) ? p.region : 'between';
    const shade = region === 'none' ? null : region === 'lower' ? [lo, to] : region === 'upper' ? [from, hi] : [from, to];
    return axes + curve(box, (x) => dnorm(x, mean, sd), lo, hi, shade, col) + label(`N(${mean}, ${sd})`, x1, y0 + 10, 'end');
  }
  if (s.preset === 't') {
    const df = clamp(p.df, 1, 1e5, 12), from = clamp(p.from, -10, 10, 2.179), to = clamp(p.to, -10, 10, 5);
    const region = ['between', 'lower', 'upper', 'none'].includes(p.region) ? p.region : 'upper';
    const shade = region === 'none' ? null : region === 'lower' ? [-5, to] : region === 'upper' ? [from, 5] : [from, to];
    return axes + curve(box, (x) => dt(x, df), -5, 5, shade, col) + label(`t, df = ${df}`, x1, y0 + 10, 'end');
  }
  if (s.preset === 'chisq') {
    const df = clamp(p.df, 1, 500, 5), hi = Math.max(12, Math.ceil(df + 5 * Math.sqrt(2 * df))), from = clamp(p.from, 0, hi, 11.07);
    const region = ['upper', 'lower', 'none'].includes(p.region) ? p.region : 'upper';
    const shade = region === 'none' ? null : region === 'lower' ? [0, from] : [from, hi];
    return axes + curve(box, (x) => dchisq(x, df), df <= 2 ? hi / 200 : 0, hi, shade, col) + label(`χ², df = ${df}`, x1, y0 + 10, 'end');
  }
  if (s.preset === 'binomial') {
    const n = Math.round(clamp(p.size, 1, 200, 15)), prob = clamp(p.prob, 0, 1, 0.4);
    return axes + bars(box, Array.from({ length: n + 1 }, (_, k) => dbinom(k, n, prob)), col) + label(`B(${n}, ${prob})`, x1, y0 + 10, 'end');
  }
  if (s.preset === 'histogram') {
    const vals = nums(p.values, [12, 15, 14, 18, 19, 21, 17, 16, 22, 24]), bins = Math.round(clamp(p.bins, 2, 60, 7));
    const lo = Math.min(...vals), hi = Math.max(...vals), width = (hi - lo || 1) / bins;
    const counts = Array(bins).fill(0);
    for (const v of vals) counts[Math.min(bins - 1, Math.floor((v - lo) / width))]++;
    let svg = axes + bars(box, counts, col, { gap: 0, fill: 0.28 });
    if (p.density !== false && vals.length > 1) {
      const m = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / (vals.length - 1));
      const sorted = [...vals].sort((a, b) => a - b), iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);
      const bw = 0.9 * Math.min(sd, iqr / 1.34 || sd) * vals.length ** -0.2 || 1;
      const kde = (x) => vals.reduce((a, v) => a + dnorm(x, v, bw), 0) / vals.length;
      const top = Math.max(...counts) / (vals.length * width);
      const X = (x) => x0 + ((x - lo) / (hi - lo || 1)) * (x1 - x0), Y = (y) => y1 - (y / (top * 1.08)) * (y1 - y0);
      const pts = Array.from({ length: 61 }, (_, i) => lo + ((hi - lo) * i) / 60).map((x) => `${f(X(x))},${f(Math.max(y0, Y(kde(x))))}`).join(' ');
      svg += `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>`;
    }
    return svg + label(`n = ${vals.length}`, x1, y0 + 10, 'end');
  }
  if (s.preset === 'boxplot') {
    const groups = resolveBoxplotGroups(p);
    const all = groups.flatMap((g) => g.values);
    const span = Math.max(...all) - Math.min(...all) || 1;
    const lo = Math.min(...all) - span * 0.08, hi = Math.max(...all) + span * 0.08;
    const horizontal = Boolean(p.horizontal);
    const showMean = Boolean(p.showMean);
    const showGrid = p.grid !== false;
    const n = groups.length;
    let svg = '';
    if (showGrid) {
      for (let i = 1; i <= 3; i++) {
        if (horizontal) {
          const gx = x0 + ((x1 - x0) * i) / 4;
          svg += `<line x1="${f(gx)}" y1="${y0}" x2="${f(gx)}" y2="${y1}" stroke="#eef0f3" stroke-width="1"/>`;
        } else {
          const gy = y0 + ((y1 - y0) * i) / 4;
          svg += `<line x1="${x0}" y1="${f(gy)}" x2="${x1}" y2="${f(gy)}" stroke="#eef0f3" stroke-width="1"/>`;
        }
      }
    }
    svg += axes;
    if (horizontal) {
      const h = y1 - y0;
      const slot = h / n;
      const half = Math.min(22, Math.max(5, slot * 0.28));
      for (let i = 0; i < n; i++) {
        const g = groups[i];
        const cy = y1 - slot * (i + 0.5);
        svg += boxplot(box, g.values, cy, half, g.color, { horizontal: true, showMean })(lo, hi);
        const shortName = g.name.length > 9 ? `${g.name.slice(0, 8)}…` : g.name;
        svg += `<text x="${f(x0 - 5)}" y="${f(cy + 3.5)}" text-anchor="end" font-size="${n > 5 ? 8.5 : 9.5}" fill="#626b76">${escapeHtml(shortName)}</text>`;
      }
    } else {
      const w = x1 - x0;
      const slot = w / n;
      const half = Math.min(34, Math.max(7, slot * 0.28));
      const maxChars = Math.max(5, Math.floor(slot / 6.2));
      for (let i = 0; i < n; i++) {
        const g = groups[i];
        const cx = x0 + slot * (i + 0.5);
        svg += boxplot(box, g.values, cx, half, g.color, { horizontal: false, showMean })(lo, hi);
        const shortName = g.name.length > maxChars ? `${g.name.slice(0, maxChars - 1)}…` : g.name;
        svg += `<text x="${f(cx)}" y="${f(y1 + 12)}" text-anchor="middle" font-size="${n > 5 ? 8.5 : 10}" fill="#626b76">${escapeHtml(shortName)}</text>`;
      }
    }
    return svg;
  }
  if (s.preset === 'scatter') {
    const xs = nums(p.x, [1, 2, 3, 4, 5, 6, 7, 8]), ys = nums(p.y, [2.1, 3.8, 6.2, 7.9, 10.4, 11.7, 14.2, 15.8]);
    const n = Math.min(xs.length, ys.length);
    const X0 = Math.min(...xs.slice(0, n)), X1 = Math.max(...xs.slice(0, n)), Y0 = Math.min(...ys.slice(0, n)), Y1 = Math.max(...ys.slice(0, n));
    const px = (x) => x0 + 8 + ((x - X0) / (X1 - X0 || 1)) * (x1 - x0 - 16), py = (y) => y1 - 8 - ((y - Y0) / (Y1 - Y0 || 1)) * (y1 - y0 - 16);
    let svg = axes + xs.slice(0, n).map((x, i) => `<circle cx="${f(px(x))}" cy="${f(py(ys[i]))}" r="3.2" fill="${col}"/>`).join('');
    if (p.fit !== false && n > 1) {
      const mx = xs.slice(0, n).reduce((a, b) => a + b, 0) / n, my = ys.slice(0, n).reduce((a, b) => a + b, 0) / n;
      let sxy = 0, sxx = 0;
      for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
      const slope = sxx ? sxy / sxx : 0, cut = my - slope * mx;
      svg += `<line x1="${f(px(X0))}" y1="${f(py(cut + slope * X0))}" x2="${f(px(X1))}" y2="${f(py(cut + slope * X1))}" stroke="#c0392b" stroke-width="2"/>`
        + label(`y = ${Math.round(cut * 100) / 100} + ${Math.round(slope * 100) / 100}x`, x0 + 8, y0 + 10, 'start');
    }
    return svg;
  }
  const maxLines = Math.max(1, Math.floor((y1 - y0 - 16) / 15));
  const maxChars = Math.max(12, Math.floor((x1 - x0 - 20) / 6.8));
  const rawCustomCode = String(s.rCode || 'plot(1:10, main = "Custom R Plot")');
  const effectiveCustomCode = interactiveValues ? substituteParams(rawCustomCode, interactiveValues, 'r') : rawCustomCode;
  const code = effectiveCustomCode.split('\n').filter((l) => l.trim()).slice(0, maxLines);
  const clipId = `rc_${Math.round(x0)}_${Math.round(y0)}_${Math.round(x1 - x0)}`;
  return `<defs><clipPath id="${clipId}"><rect x="${x0 + 4}" y="${y0 + 4}" width="${Math.max(0, x1 - x0 - 8)}" height="${Math.max(0, y1 - y0 - 8)}" rx="4"/></clipPath></defs>`
    + `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="6" fill="#f5f7fa" stroke="#dce0e5"/>`
    + `<g clip-path="url(#${clipId})">`
    + code.map((line, i) => `<text x="${x0 + 10}" y="${f(y0 + 18 + i * 15)}" font-family="monospace" font-size="11" fill="#33415c">${escapeHtml(line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line)}</text>`).join('')
    + '</g>';
}
