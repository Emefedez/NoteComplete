import { escapeHtml } from '../kit/svg.js';
import { evaluateLiveMathSheet } from '../../math/live-math.js';
import { extractSpecParams, paramsToValues, substituteParams } from '../../prefab-params.js';

const ROW_H = 26;
const PAD_X = 14;
const PAD_Y = 12;

export function normalize(raw = {}) {
  const lines = Array.isArray(raw.lines)
    ? raw.lines.map((l) => String(l ?? ''))
    : typeof raw.lines === 'string'
      ? raw.lines.split(/\r?\n/)
      : ['S = 1600', 't = 40', 'v = S / t ='];
  const params = extractSpecParams(raw);
  return {
    type: 'live-math',
    title: String(raw.title ?? ''),
    angleUnit: raw.angleUnit === 'deg' ? 'deg' : 'rad',
    lines: lines.slice(0, 40),
    ...(params.length ? { params } : {}),
  };
}

export function render(raw = {}) {
  const spec = normalize(raw);
  const effectiveLines = spec.params?.length
    ? substituteParams(spec.lines.join('\n'), paramsToValues(spec.params), 'live-math').split('\n')
    : spec.lines;
  const { results } = evaluateLiveMathSheet(
    effectiveLines.map((text, i) => ({ id: `r${i}`, text })),
    { angleUnit: spec.angleUnit }
  );

  const hasTitle = Boolean(spec.title.trim());
  const titleH = hasTitle ? 28 : 0;
  const maxExprChars = Math.max(12, ...results.map((r) => r.raw.length));
  const maxOutChars = Math.max(6, ...results.map((r) => (r.display ? r.display.length : 0)));
  const width = Math.max(220, Math.min(680, Math.ceil((maxExprChars + maxOutChars + 4) * 8.4 + PAD_X * 2)));
  const height = PAD_Y * 2 + titleH + Math.max(1, results.length) * ROW_H;

  const parts = [
    `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>`,
  ];

  if (hasTitle) {
    parts.push(
      `<rect x="1" y="1" width="${width - 2}" height="${titleH}" rx="8" fill="#f8fafc"/>`,
      `<line x1="1" y1="${titleH + 1}" x2="${width - 1}" y2="${titleH + 1}" stroke="#e2e8f0" stroke-width="1"/>`,
      `<text x="${PAD_X}" y="${titleH - 8}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="12.5" font-weight="600" fill="#334155">${escapeHtml(spec.title)}</text>`
    );
  }

  results.forEach((r, idx) => {
    const y = PAD_Y + titleH + idx * ROW_H;
    if (idx > 0) {
      parts.push(`<line x1="${PAD_X}" y1="${y}" x2="${width - PAD_X}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>`);
    }
    const textY = y + 18;
    parts.push(
      `<text x="${PAD_X}" y="${textY}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="13.5" fill="#0f172a">${escapeHtml(r.raw)}</text>`
    );
    if (r.display != null) {
      const color = r.state === 'ok' ? '#1d4ed8' : r.state === 'missing' ? '#b45309' : '#dc2626';
      parts.push(
        `<text x="${width - PAD_X}" y="${textY}" text-anchor="end" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="13.5" font-weight="600" fill="${color}">${escapeHtml(r.display)}</text>`
      );
    }
  });

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`,
    width,
    height,
  };
}

export const name = () => 'Live Math sheet';
