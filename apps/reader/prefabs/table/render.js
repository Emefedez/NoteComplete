// Table prefab: the same tableItems() the page editor draws, rendered as a self-contained SVG
// so it can be inserted into Markdown as a picture and edited again from its pill.
import { tableItems, tableNaturalSize, tableSpec } from '../../table.js';
import { escapeHtml } from '../kit/svg.js';

const css = (rgba) => `rgba(${rgba.slice(0, 3).map((c) => Math.round(c * 255)).join(',')},${rgba[3] ?? 1})`;

export function render(raw) {
  const spec = tableSpec(raw);
  const [w, h] = tableNaturalSize(spec);
  const pad = 8;
  const { lines, images } = tableItems([pad, pad, w - pad * 2, h - pad * 2], spec, { id: 'table-prefab' });
  const parts = [];
  for (const l of lines) {
    const fill = l.shape?.fill;
    if (!fill && l.rgba[3] === 0) continue;
    const points = l.points.map((p) => `${p[0]},${p[1]}`).join(' ');
    parts.push(fill
      ? `<polygon points="${points}" fill="${css(fill)}" stroke="none"/>`
      : `<polyline points="${points}" fill="none" stroke="${css(l.rgba)}" stroke-width="${l.width}" stroke-linecap="${l.square ? 'butt' : 'round'}" stroke-linejoin="${l.square ? 'miter' : 'round'}"${l.rgba[3] < 1 ? ` opacity="${l.rgba[3]}"` : ''}${l.tool === 1 ? ' style="mix-blend-mode:multiply"' : ''}/>`);
  }
  for (const i of images) {
    const [x, y, width] = i.bounds, size = i.text.font_size, step = Math.max(15, size);
    const align = i.text.align || 0;
    const anchor = ['start', 'middle', 'end'][align];
    const tx = align === 1 ? x + width / 2 : align === 2 ? x + width - 5 : x + 5;
    const spans = String(i.text.text || '').split('\n').map((line, k) => `<tspan x="${tx}" y="${y + 8 + step * (k + 1)}">${escapeHtml(line)}</tspan>`).join('');
    parts.push(`<text font-size="${size}" font-family="Helvetica, Arial, sans-serif" text-anchor="${anchor}"${i.text.bold ? ' font-weight="700"' : ''}${i.text.italic ? ' font-style="italic"' : ''} fill="${css(i.text.rgba)}">${spans}</text>`);
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${parts.join('')}</svg>`, width: w, height: h };
}

export const name = () => 'Table';
