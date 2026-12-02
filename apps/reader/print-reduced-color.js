// Ink-saver ("Reduced color") printing & Markdown section trimming helpers.
// Keeps raster photos/screenshots in full color while stripping heavy solid fills from
// prose, tables, highlights, and SVG prefabs (turning box fills into corner color dots
// and shaded areas/bars into distinct hatching patterns).

export const REDUCED_COLOR_PRINT_CSS = `
  body, .exam-flow, .md-doc { color: #111111 !important; background: #ffffff !important; }
  h1, h2, h3, h4, h5, h6 { color: #111111 !important; border-color: #333333 !important; }
  p, li, td, th, figcaption { color: #111111 !important; }
  pre, code, :not(pre) > code {
    background: #ffffff !important;
    color: #111111 !important;
    border-color: #888888 !important;
  }
  pre { border: 0.75pt solid #888888 !important; border-left: 2.5pt solid #222222 !important; }
  :not(pre) > code { border: 0.5pt solid #cccccc !important; }
  table, th, td { border-color: #666666 !important; }
  th { background: #ffffff !important; border-bottom: 1.5pt solid #111111 !important; }
  tbody tr:nth-child(even) td { background: #ffffff !important; }
  blockquote {
    background: #ffffff !important;
    color: #222222 !important;
    border-left: 2.5pt solid #333333 !important;
  }
  /* Turn filled highlight bars into colored underlines to save ~95% ink while keeping color meaning. */
  mark.md-hl {
    background: none !important;
    text-decoration: underline 2px var(--hl-strong, #333333) !important;
    text-underline-offset: 2px;
  }
`;

// Split Markdown text into selectable sections (preamble + each heading section) with 1-based line numbers.
export function splitMarkdownSections(text) {
  const src = String(text ?? '');
  if (!src.trim()) return [];
  const lines = src.split(/\r?\n/);
  const sections = [];
  let current = null;
  let inFence = false;

  const pushCurrent = (endLine) => {
    if (!current) return;
    current.endLine = endLine;
    current.text = lines.slice(current.startLine - 1, endLine).join('\n');
    if (current.text.trim()) sections.push(current);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) inFence = !inFence;
    const hm = !inFence && line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (hm) {
      pushCurrent(i);
      current = {
        index: sections.length,
        level: hm[1].length,
        title: hm[2].replace(/[*`~]/g, '').replace(/==\{[^}]*\}|==/g, '').trim(),
        startLine: i + 1,
        endLine: i + 1,
      };
    } else if (!current && line.trim()) {
      current = {
        index: sections.length,
        level: 0,
        title: 'Introduction / Preamble',
        startLine: i + 1,
        endLine: i + 1,
      };
    }
  }
  pushCurrent(lines.length);
  return sections.map((s, idx) => ({ ...s, index: idx }));
}

export function filterMarkdownSections(text, excludedIndices = []) {
  const excluded = new Set(excludedIndices);
  if (!excluded.size) return String(text ?? '');
  const sections = splitMarkdownSections(text);
  if (!sections.length) return String(text ?? '');
  return sections.filter((s) => !excluded.has(s.index)).map((s) => s.text).join('\n\n');
}

const NEUTRAL_FILLS = new Set(['', 'none', 'transparent', '#fff', '#ffffff', 'white', '#000', '#000000', 'black', '#f8fafc', '#f4f5f7', '#ffffff00']);

function isColoredFill(fill) {
  if (!fill) return false;
  const f = fill.trim().toLowerCase();
  if (f.startsWith('url(')) return false;
  return !NEUTRAL_FILLS.has(f);
}

const PATTERN_DEFS = `
  <pattern id="nc-rc-pat-0" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="8" stroke="#334155" stroke-width="1.4"/>
  </pattern>
  <pattern id="nc-rc-pat-1" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
    <line x1="0" y1="0" x2="0" y2="8" stroke="#475569" stroke-width="1.4"/>
  </pattern>
  <pattern id="nc-rc-pat-2" width="7" height="7" patternUnits="userSpaceOnUse">
    <circle cx="3.5" cy="3.5" r="1.3" fill="#334155"/>
  </pattern>
  <pattern id="nc-rc-pat-3" width="8" height="8" patternUnits="userSpaceOnUse">
    <line x1="0" y1="4" x2="8" y2="4" stroke="#475569" stroke-width="1.3"/>
  </pattern>
  <pattern id="nc-rc-pat-4" width="9" height="9" patternUnits="userSpaceOnUse">
    <path d="M0 0 L9 9 M9 0 L0 9" stroke="#64748b" stroke-width="1"/>
  </pattern>
  <pattern id="nc-rc-pat-5" width="8" height="8" patternUnits="userSpaceOnUse">
    <line x1="4" y1="0" x2="4" y2="8" stroke="#475569" stroke-width="1.3"/>
  </pattern>
`;

// Transforms an SVG string for ink-saving print:
// - Large colored boxes (flowcharts / UML cards): white fill + dark outline + small colored dot in top-right corner
// - Filled regions / chart bars / polygons / paths: distinct hatching/dot patterns per original color
export function reduceSvgColorForPrint(svgText) {
  const src = String(svgText ?? '');
  if (!/<svg\b/i.test(src)) return src;
  const colorToPat = new Map();
  const patFor = (color) => {
    const key = color.trim().toLowerCase();
    if (!colorToPat.has(key)) colorToPat.set(key, `url(#nc-rc-pat-${colorToPat.size % 6})`);
    return colorToPat.get(key);
  };

  let out = src;

  // 1. Convert <rect> elements with colored fills
  out = out.replace(/<rect\b([^>]*?)\/?>/gi, (match, attrs) => {
    const fillM = attrs.match(/\bfill="([^"]+)"/i);
    if (!fillM || !isColoredFill(fillM[1])) return match;
    const origFill = fillM[1];
    const strokeM = attrs.match(/\bstroke="([^"]+)"/i);
    const accent = (strokeM && isColoredFill(strokeM[1])) ? strokeM[1] : origFill;
    const xM = attrs.match(/\bx="([^"]+)"/i);
    const yM = attrs.match(/\by="([^"]+)"/i);
    const wM = attrs.match(/\bwidth="([^"]+)"/i);
    const hM = attrs.match(/\bheight="([^"]+)"/i);
    const x = xM ? Number(xM[1]) : NaN;
    const y = yM ? Number(yM[1]) : NaN;
    const w = wM ? Number(wM[1]) : NaN;
    const h = hM ? Number(hM[1]) : NaN;
    const isSelfClosing = match.endsWith('/>');
    const isCardBox = Number.isFinite(w) && Number.isFinite(h) && w >= 65 && h >= 28 && Number.isFinite(x) && Number.isFinite(y);

    if (isCardBox && isSelfClosing) {
      // Flowchart / UML card: white fill + dark border + small colored corner circle!
      let newAttrs = attrs.replace(/\bfill="[^"]+"/i, 'fill="#ffffff"');
      if (/\bstroke="/i.test(newAttrs)) newAttrs = newAttrs.replace(/\bstroke="[^"]+"/i, 'stroke="#222222"');
      else newAttrs += ' stroke="#222222"';
      const r = Math.min(6, Math.max(4, Math.min(w, h) * 0.1));
      const cx = (x + w - r - 4).toFixed(1);
      const cy = (y + r + 4).toFixed(1);
      return `<rect${newAttrs}/><circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="${accent}" stroke="#222222" stroke-width="0.8"/>`;
    }
    // Chart bar or small filled zone: replace solid fill with a distinct hatch/dot pattern
    let newAttrs = attrs.replace(/\bfill="[^"]+"/i, `fill="${patFor(origFill)}"`);
    if (!/\bstroke="/i.test(newAttrs) || /stroke="none"/i.test(newAttrs)) {
      newAttrs = newAttrs.replace(/\bstroke="none"/i, '') + ' stroke="#222222" stroke-width="0.9"';
    }
    return isSelfClosing ? `<rect${newAttrs}/>` : `<rect${newAttrs}>`;
  });

  // 2. Convert <polygon> and <path> shaded regions to distinct patterns
  out = out.replace(/<(polygon|path)\b([^>]*?)(\/?>)/gi, (match, tag, attrs, close) => {
    const fillM = attrs.match(/\bfill="([^"]+)"/i);
    if (!fillM || !isColoredFill(fillM[1])) return match;
    let newAttrs = attrs.replace(/\bfill="[^"]+"/i, `fill="${patFor(fillM[1])}"`);
    if (!/\bstroke="/i.test(newAttrs) || /stroke="none"/i.test(newAttrs)) {
      newAttrs = newAttrs.replace(/\bstroke="none"/i, '') + ' stroke="#222222" stroke-width="0.9"';
    }
    return `<${tag}${newAttrs}${close}`;
  });

  // 3. Inject pattern <defs> right after opening <svg ...>
  if (out.includes('nc-rc-pat-')) {
    out = out.replace(/(<svg\b[^>]*>)/i, `$1<defs>${PATTERN_DEFS}</defs>`);
  }
  return out;
}

// Rewrites SVG data URIs inside an HTML DOM container (leaving raster PNG/JPEG photos untouched!).
export function applyReducedColorToDom(root) {
  if (!root?.querySelectorAll) return;
  for (const img of root.querySelectorAll('img[src^="data:image/svg+xml"]')) {
    const src = img.getAttribute('src') || '';
    try {
      let svgText = '';
      if (/^data:image\/svg\+xml;base64,/i.test(src)) {
        const b64 = src.slice(src.indexOf(',') + 1);
        svgText = decodeURIComponent(escape(atob(b64)));
      } else {
        svgText = decodeURIComponent(src.slice(src.indexOf(',') + 1));
      }
      const reduced = reduceSvgColorForPrint(svgText);
      if (reduced !== svgText) {
        img.setAttribute('src', `data:image/svg+xml;charset=utf-8,${encodeURIComponent(reduced)}`);
      }
    } catch { /* Keep original image if decoding fails */ }
  }
}
