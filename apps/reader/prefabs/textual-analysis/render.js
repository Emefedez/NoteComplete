import { escapeHtml } from '../kit/svg.js';
import { highlightStyle } from '../../md-highlight.js';
import { KINDS, normalize, occurrences, textBlocks } from './model.js';

export { normalize };

const W = 760, PAD = 18, FONT = 14, INK = '#1f2733', MUTED = '#5b6573', RULE = '#d5dae1', HEAD = '#eef1f5';
const FAMILY = 'system-ui, -apple-system, Segoe UI, sans-serif';

const charWidth = (c) => {
  if (c === ' ') return 0.28;
  if (/[\u3000-\u9fff]/.test(c)) return 1;
  const b = c.normalize('NFD')[0] || c;
  if (/[ilj.,:;'|!()[\]{}]/.test(b)) return 0.24;
  if (/[ftrI\-/]/.test(b)) return 0.33;
  if (/[cszvxyk]/.test(b)) return 0.50;
  if (/[MW@%]/.test(b)) return 0.84;
  if (/[mw]/.test(b)) return 0.80;
  if (/[A-Z]/.test(b)) return 0.67;
  if (/[0-9]/.test(b)) return 0.56;
  return 0.55;
};
let measureContext;
export function textWidth(text, size = FONT, bold = false, italic = false) {
  const value = String(text);
  measureContext ??= globalThis.document?.createElement('canvas').getContext('2d');
  if (measureContext) {
    measureContext.font = `${italic ? 'italic ' : ''}${bold ? 700 : 400} ${size}px ${FAMILY}`;
    return measureContext.measureText(value).width;
  }
  return [...value].reduce((w, c) => w + charWidth(c), 0) * size * (bold ? 1.08 : 1);
}

function layout(runs, width, size, boldAll = false, indent = 0) {
  const tokens = [];
  runs.forEach((run, index) => {
    for (const text of run.text.match(/\s+|\S+/gu) || []) {
      const space = /^\s/u.test(text);
      const last = tokens.at(-1);
      const fragment = { text: space ? ' ' : text, run: index };
      if (space && last?.space) continue;
      if (!space && last && !last.space) last.fragments.push(fragment);
      else tokens.push({ space, fragments: [fragment] });
    }
  });

  const lines = [];
  let line = [], space = [];
  const append = (spans, fragments) => {
    const next = spans.slice();
    for (const { text, run } of fragments) {
      const previous = next.at(-1);
      const sameRun = previous?.run === run;
      const x = sameRun ? previous.x : previous?.end ?? indent;
      const value = sameRun ? previous.text + text : text;
      const end = x + textWidth(value, size, boldAll || runs[run].bold, runs[run].italic);
      if (sameRun) next.pop();
      next.push({ text: value, run, x, end });
    }
    return next;
  };
  for (const token of tokens) {
    if (token.space) { space = token.fragments; continue; }
    let next = append(line, [...(line.length ? space : []), ...token.fragments]);
    if (line.length && next.at(-1).end > width) {
      lines.push(line);
      line = [];
      next = append(line, token.fragments);
    }
    if (next.at(-1).end <= width) line = next;
    else {
      for (const fragment of token.fragments) {
        for (const text of fragment.text) {
          const piece = { ...fragment, text };
          const withPiece = append(line, [piece]);
          if (line.length && withPiece.at(-1).end > width) {
            lines.push(line);
            line = append([], [piece]);
          } else line = withPiece;
        }
      }
    }
    space = [];
  }
  if (line.length) lines.push(line);
  return lines;
}
const wrapPlain = (text, width, size) => layout([{ text: String(text ?? '') }], width, size).map((l) => l.map((p) => p.text).join(''));

function look(model, run) {
  if (run.cand >= 0 && model.candidates[run.cand]) return { fill: model.candidates[run.cand].colour };
  if (run.tag === undefined) return {};
  const s = highlightStyle(run.tag);
  return s.text ? { ink: s.strong } : s.underline ? { underline: s.strong } : { fill: s.colour };
}

function drawText(model, top) {
  const parts = [];
  let y = top;
  for (const block of textBlocks(model)) {
    const size = block.heading ? FONT + 3 : FONT, indent = block.level * 18 + (block.bullet ? 18 : 0);
    const looks = block.runs.map((r) => look(model, r));
    const lines = layout(block.runs, W - 2 * PAD - 6, size, block.heading, indent);
    if (block.bullet) parts.push(`<text x="${PAD + block.level * 18 + 3}" y="${y + size}" font-size="${size}" fill="${INK}">${escapeHtml(block.bullet)}</text>`);
    for (const spans of lines) {
      for (const s of spans) {
        const l = looks[s.run], x0 = PAD + s.x - 2, w = s.end - s.x + 4;
        if (l.fill) parts.push(`<rect x="${x0.toFixed(2)}" y="${(y + 1.5).toFixed(1)}" width="${w.toFixed(2)}" height="${size + 4.5}" rx="4" fill="${l.fill}" fill-opacity="0.88"/>`);
        if (l.underline) parts.push(`<rect x="${x0.toFixed(2)}" y="${(y + size + 3).toFixed(1)}" width="${w.toFixed(2)}" height="2" rx="1" fill="${l.underline}"/>`);
      }
      const lineWeight = block.heading ? ' font-weight="700"' : '';
      // Keep exported text and highlights on the same coordinates if the viewer substitutes a font.
      const inner = spans.map((s) => {
        const run = block.runs[s.run], l = looks[s.run];
        const attrs = [
          ` x="${(PAD + s.x).toFixed(2)}"`,
          s.end > s.x ? ` textLength="${(s.end - s.x).toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : '',
          !block.heading && run.bold ? ' font-weight="700"' : '',
          run.italic ? ' font-style="italic"' : '',
          l.ink ? ` fill="${l.ink}"` : '',
        ].join('');
        return `<tspan${attrs}>${escapeHtml(s.text)}</tspan>`;
      }).join('');
      parts.push(`<text x="${(PAD + spans[0].x).toFixed(2)}" y="${y + size}" font-size="${size}"${lineWeight} fill="${INK}" xml:space="preserve">${inner}</text>`);
      y += Math.round(size * 1.6);
    }
    y += block.bullet ? 2 : 8;
  }
  return { svg: parts.join(''), height: y - top };
}

export function kindIcon(kind, x, y) {
  const line = 'stroke="#4b5563" stroke-width="1.2"', s = `fill="none" ${line}`;
  switch (kind) {
    case 'class': return `<rect x="${x}" y="${y}" width="14" height="13" fill="#fdf3c6" ${line}/><line x1="${x}" y1="${y + 5}" x2="${x + 14}" y2="${y + 5}" ${s}/><line x1="${x}" y1="${y + 9}" x2="${x + 14}" y2="${y + 9}" ${s}/>`;
    case 'actor': return `<circle cx="${x + 7}" cy="${y + 2.5}" r="2.5" ${s}/><path d="M${x + 7} ${y + 5}v4M${x + 2} ${y + 7}h10M${x + 7} ${y + 9}l-4 4M${x + 7} ${y + 9}l4 4" ${s}/>`;
    case 'usecase': return `<ellipse cx="${x + 7}" cy="${y + 6.5}" rx="7" ry="5" fill="#e8f1fd" ${line}/>`;
    case 'attribute': return `<rect x="${x + 1}" y="${y + 3}" width="12" height="8" rx="1.5" fill="#eef9f0" ${line}/><line x1="${x + 4}" y1="${y + 7}" x2="${x + 10}" y2="${y + 7}" ${s}/>`;
    case 'operation': return `<path d="M${x + 2} ${y + 7}h8M${x + 7} ${y + 4}l3 3-3 3" ${s}/><circle cx="${x + 2}" cy="${y + 7}" r="1.5" ${s}/>`;
    default: return `<circle cx="${x + 7}" cy="${y + 6.5}" r="3.5" ${s}/>`;
  }
}

const COLUMNS = [['No.', 34], ['Candidate Class', 130], ['Extracted Text', 150], ['Type', 92], ['Description', 0], ['Occurrence', 74], ['Highlight', 62]];
COLUMNS[4][1] = W - 2 * PAD - COLUMNS.reduce((n, [, w]) => n + w, 0);

function drawTable(model, top) {
  const counts = occurrences(model);
  const size = 12.5, lineH = 17;
  const parts = [];
  let y = top, x = PAD;
  parts.push(`<rect x="${PAD}" y="${y}" width="${W - 2 * PAD}" height="26" fill="${HEAD}"/>`);
  for (const [label, w] of COLUMNS) { parts.push(`<text x="${x + 6}" y="${y + 17}" font-size="12" font-weight="700" fill="${MUTED}">${escapeHtml(label)}</text>`); x += w; }
  y += 26;
  if (!model.candidates.length) {
    parts.push(`<text x="${PAD + 6}" y="${y + 19}" font-size="${size}" fill="${MUTED}" font-style="italic">No candidates yet: select words in the text and classify them.</text>`);
    y += 28;
  }
  model.candidates.forEach((c, i) => {
    const kind = KINDS.find((k) => k.id === c.kind) || KINDS[0];
    const cells = [
      [String(i + 1)],
      wrapPlain(c.name, COLUMNS[1][1] - 12, size),
      wrapPlain([c.text, ...(c.aliases || [])].join(', '), COLUMNS[2][1] - 12, size),
      wrapPlain(kind.label, COLUMNS[3][1] - 32, size),
      wrapPlain(c.description, COLUMNS[4][1] - 12, size),
    ];
    const h = Math.max(...cells.map((l) => l.length), 1) * lineH + 10;
    parts.push(`<line x1="${PAD}" y1="${y}" x2="${W - PAD}" y2="${y}" stroke="${RULE}"/>`);
    let cx = PAD;
    cells.forEach((lines, col) => {
      const dx = col === 3 ? 26 : 6;
      if (col === 3) parts.push(kindIcon(c.kind, cx + 6, y + 7));
      parts.push(lines.map((t, j) => `<text x="${cx + dx}" y="${y + 18 + j * lineH}" font-size="${size}" fill="${col === 0 ? MUTED : INK}">${escapeHtml(t)}</text>`).join(''));
      cx += COLUMNS[col][1];
    });
    parts.push(`<text x="${cx + COLUMNS[5][1] - 14}" y="${y + 18}" font-size="${size}" fill="${INK}" text-anchor="end">${counts[i]}</text>`);
    cx += COLUMNS[5][1];
    parts.push(`<rect x="${cx + Math.round((COLUMNS[6][1] - 28) / 2)}" y="${y + 7}" width="28" height="14" rx="7" fill="${c.colour}" stroke="#00000024"/>`);
    y += h;
  });
  let rx = PAD;
  for (const [, w] of COLUMNS.slice(0, -1)) { rx += w; parts.push(`<line x1="${rx}" y1="${top}" x2="${rx}" y2="${y}" stroke="${RULE}"/>`); }
  parts.push(`<rect x="${PAD}" y="${top}" width="${W - 2 * PAD}" height="${y - top}" fill="none" stroke="${RULE}"/>`);
  return { svg: parts.join(''), height: y - top };
}

export function render(spec) {
  const model = normalize(spec);
  const parts = [];
  let y = PAD;
  if (model.title.trim()) {
    parts.push(`<text x="${PAD}" y="${y + 18}" font-size="18" font-weight="700" fill="${INK}">${escapeHtml(model.title)}</text>`);
    y += 32;
  }
  if (model.show !== 'table') {
    const t = drawText(model, y);
    parts.push(t.svg);
    y += t.height + 6;
  }
  if (model.show !== 'text') {
    const t = drawTable(model, y);
    parts.push(t.svg);
    y += t.height;
  }
  const height = Math.round(y + PAD + 6);
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" font-family="${FAMILY}"><rect width="${W}" height="${height}" fill="#fff"/>${parts.join('')}</svg>`,
    width: W,
    height,
  };
}

export const name = () => 'Textual analysis';
