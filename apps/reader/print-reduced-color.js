// Ink-saver ("Reduced color") printing & Markdown section trimming helpers.
// Keeps raster photos/screenshots in full color while stripping heavy solid fills from
// prose, tables, highlights, and ALL NoteComplete SVG prefabs:
// - Flowchart / UML / Mermaid / Algorithm / Graph boxes -> white card + dark outline + colored corner dot
// - Bar / Histogram / States / Timeline / Plot / R-math filled zones -> distinct SVG hatch/dot patterns
// - Sticky notes -> white card + dark outline + small colored corner fold
// - Textual analysis -> highlight rectangles converted to colored underlines
// - Truth tables -> white header + crisp black output values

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

const SECTION_STYLE_COMMENT_RE = /<!--\s*(?:nc-)?style\s*:\s*([a-zA-Z0-9][a-zA-Z0-9 _.-]{0,63}?)\s*-->/i;
const DOC_STYLE_COMMENT_RE = /<!--\s*(?:nc-)?doc-style\s*:\s*([a-zA-Z0-9][a-zA-Z0-9 _.-]{0,63}?)\s*-->/i;
const DOC_STYLE_ONLY_LINE_RE = /^\s*<!--\s*(?:nc-)?doc-style\s*:\s*[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,63}?\s*-->\s*$/i;

function toggleFence(line, fence) {
  const m = line.match(/^\s*(`{3,}|~{3,})/);
  if (!m) return fence;
  const marker = m[1][0];
  if (!fence) return marker;
  return fence === marker ? '' : fence;
}

// Parse optional document-level style directive (<!-- doc-style: ... -->) in the preamble before the first heading.
export function parseDocumentStyleHint(text) {
  const src = String(text ?? '');
  if (!src.trim()) return null;
  const lines = src.split(/\r?\n/);
  let fence = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    fence = toggleFence(line, fence);
    if (fence) continue;
    if (/^(#{1,4})\s+(.+?)\s*$/.test(line)) break;
    const dm = line.match(DOC_STYLE_COMMENT_RE);
    if (dm) return dm[1].trim();
  }
  return null;
}

// Split Markdown text into selectable sections (preamble + each heading section) with 1-based line numbers.
// Also parses optional section-level style hints (<!-- style: ... --> or <!-- nc-style: ... -->) outside fenced code blocks.
export function splitMarkdownSections(text) {
  const src = String(text ?? '');
  if (!src.trim()) return [];
  const lines = src.split(/\r?\n/);
  const sections = [];
  let current = null;
  let fence = '';

  const pushCurrent = (endLine) => {
    if (!current) return;
    current.endLine = endLine;
    current.text = lines.slice(current.startLine - 1, endLine).join('\n');
    if (current.text.trim()) sections.push(current);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextFence = toggleFence(line, fence);
    const inFence = Boolean(fence || nextFence);
    fence = nextFence;
    const hm = !inFence && line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (hm) {
      pushCurrent(i);
      const headingStyle = hm[2].match(SECTION_STYLE_COMMENT_RE);
      const rawTitle = headingStyle ? hm[2].replace(SECTION_STYLE_COMMENT_RE, '') : hm[2];
      current = {
        index: sections.length,
        level: hm[1].length,
        title: rawTitle.replace(/[*`~]/g, '').replace(/==\{[^}]*\}|==/g, '').trim(),
        startLine: i + 1,
        endLine: i + 1,
      };
      if (headingStyle) current.styleHint = headingStyle[1].trim();
    } else if (!current && line.trim()) {
      if (!inFence && DOC_STYLE_ONLY_LINE_RE.test(line)) continue;
      current = {
        index: sections.length,
        level: 0,
        title: 'Introduction / Preamble',
        startLine: i + 1,
        endLine: i + 1,
      };
      if (!inFence) {
        const sm = line.match(SECTION_STYLE_COMMENT_RE);
        if (sm) current.styleHint = sm[1].trim();
      }
    } else if (current && !inFence && !current.styleHint) {
      const sm = line.match(SECTION_STYLE_COMMENT_RE);
      if (sm) current.styleHint = sm[1].trim();
    }
  }
  pushCurrent(lines.length);
  return sections.map((s, idx) => ({ ...s, index: idx }));
}

// MCP stores a single data URI per image at the end of the document. Resolve
// just the definitions needed by a separately rendered section or filtered copy.
export function markdownAssetResolver(source) {
  const definitions = new Map();
  for (const match of String(source).matchAll(/^\[(nc-[a-f0-9]{64})\]: data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*$/gm)) {
    if (!definitions.has(match[1])) definitions.set(match[1], match[0]);
  }
  return text => {
    if (!definitions.size || !text.includes('][nc-')) return text;
    const missing = new Set();
    for (const [, id] of text.matchAll(/\]\[(nc-[a-f0-9]{64})\]/g)) {
      if (definitions.has(id)) missing.add(id);
    }
    for (const [, id] of text.matchAll(/^\[(nc-[a-f0-9]{64})\]: /gm)) missing.delete(id);
    return missing.size ? text + '\n\n' + [...missing].map(id => definitions.get(id)).join('\n') : text;
  };
}

export function filterMarkdownSections(text, excludedIndices = []) {
  const excluded = new Set(excludedIndices);
  if (!excluded.size) return String(text ?? '');
  const sections = splitMarkdownSections(text);
  if (!sections.length) return String(text ?? '');
  const kept = sections.filter((s) => !excluded.has(s.index)).map((s) => s.text).join('\n\n');
  return markdownAssetResolver(text)(kept);
}

function parseRgb(color) {
  if (!color) return null;
  const c = String(color).trim().toLowerCase();
  if (c === 'none' || c === 'transparent' || c.startsWith('url(')) return null;
  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = c.match(/^rgba?\(\s*([\d.]+)%?\s*,\s*([\d.]+)%?\s*,\s*([\d.]+)%?/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return null;
}

// Returns true for colored fills worth replacing with a white card / hatch pattern.
// Near-greys (low channel spread) and very dark slates are left alone: dark arrowheads,
// outlines and text stay crisp, while light pastel boxes (#eef4ff) still save ink.
export function isChromaticColor(color) {
  const rgb = parseRgb(color);
  if (!rgb) return false;
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  return spread >= 10 && max >= 60;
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

function detectPrefabKind(svgText) {
  const m = svgText.match(/data-nc-prefab-spec="([^"]+)"/i);
  if (m) {
    try {
      const spec = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
      return String(spec.type || spec.module || '').toLowerCase();
    } catch { /* ignore */ }
  }
  return '';
}

function extractFill(attrs) {
  const attrM = attrs.match(/\bfill="([^"]+)"/i);
  if (attrM) return { value: attrM[1], inStyle: false };
  const styleM = attrs.match(/\bstyle="([^"]*)"/i);
  if (styleM) {
    const fm = styleM[1].match(/(?:^|;)\s*fill\s*:\s*([^;]+)/i);
    if (fm) return { value: fm[1].trim(), inStyle: true };
  }
  return null;
}

function replaceFill(attrs, newFill, resetOpacity = false) {
  let out = attrs;
  if (/\bfill="[^"]+"/i.test(out)) {
    out = out.replace(/\bfill="[^"]+"/i, `fill="${newFill}"`);
  } else if (/\bstyle="[^"]*fill\s*:/i.test(out)) {
    out = out.replace(/(\bstyle="[^"]*?)(fill\s*:\s*[^;"]+)/i, `$1fill: ${newFill}`);
  }
  if (resetOpacity) {
    out = out.replace(/\bfill-opacity="[^"]+"/gi, 'fill-opacity="1"');
    out = out.replace(/fill-opacity\s*:\s*[^;"]+/gi, 'fill-opacity: 1');
  }
  return out;
}

const PATTERN_KINDS = new Set(['bar', 'histogram', 'states', 'timeline', 'plot', 'r_figure', 'r-math']);
const CARD_KINDS = new Set(['uml', 'flowchart', 'mermaid', 'algorithm', 'algorithms', 'graph']);

// Transforms an SVG string for ink-saving print:
// - Large colored boxes (flowcharts / UML cards): white fill + dark outline + small colored dot in top-right corner
// - Filled regions / chart bars / polygons / paths: distinct hatching/dot patterns per original color
export function reduceSvgColorForPrint(svgText) {
  const src = String(svgText ?? '');
  if (!/<svg\b/i.test(src)) return src;
  const kind = detectPrefabKind(src);
  const colorToPat = new Map();
  const patFor = (color) => {
    const key = color.trim().toLowerCase();
    if (!colorToPat.has(key)) colorToPat.set(key, `url(#nc-rc-pat-${colorToPat.size % 6})`);
    return colorToPat.get(key);
  };

  let out = src;

  // Sticky note: white card + dark border, keeping only the small bottom-right corner fold colored
  if (kind === 'stickynote') {
    out = out.replace(/<path\b([^>]*?)\/>/gi, (match, attrs) => {
      const f = extractFill(attrs);
      if (!f || !isChromaticColor(f.value)) return match;
      let a = replaceFill(attrs, '#ffffff', true);
      a = a.replace(/\bstroke="[^"]+"/i, 'stroke="#333333"');
      return `<path${a}/>`;
    });
    out = out.replace(/<rect\b([^>]*?)\/>/gi, (match, attrs) => {
      const f = extractFill(attrs);
      if (!f || !isChromaticColor(f.value)) return match;
      return `<rect${replaceFill(attrs, '#ffffff', true)}/>`;
    });
    return out;
  }

  // Truth table: white header background + black output values
  if (kind === 'truthtable') {
    out = out.replace(/<rect\b([^>]*?)fill="#eef2f7"([^>]*?)\/>/gi, '<rect$1fill="#ffffff"$2/>');
    out = out.replace(/fill="#1d4ed8"/gi, 'fill="#111111"');
    return out;
  }

  // Textual analysis: convert colored word highlight rects (rx="4" fill-opacity="0.88") into crisp colored underlines
  if (kind === 'textual-analysis') {
    out = out.replace(/<rect\b([^>]*?)\/>/gi, (match, attrs) => {
      const f = extractFill(attrs);
      if (!f || !isChromaticColor(f.value)) return match;
      const yM = attrs.match(/\by="([^"]+)"/i);
      const hM = attrs.match(/\bheight="([^"]+)"/i);
      if (yM && hM && Number(hM[1]) <= 28 && /fill-opacity="0\.88"/i.test(attrs)) {
        const newY = (Number(yM[1]) + Number(hM[1]) - 2.2).toFixed(1);
        const a = attrs
          .replace(/\by="[^"]+"/i, `y="${newY}"`)
          .replace(/\bheight="[^"]+"/i, 'height="2.2"')
          .replace(/\bfill-opacity="[^"]+"/i, 'fill-opacity="1"');
        return `<rect${a}/>`;
      }
      return match;
    });
    return out;
  }

  // General + Chart / Flowchart / UML / R-math / Mermaid SVG handling
  out = out.replace(/<rect\b([^>]*?)(\/?>)/gi, (match, attrs, close) => {
    const f = extractFill(attrs);
    if (!f || !isChromaticColor(f.value)) return match;
    const origFill = f.value;
    const strokeM = attrs.match(/\bstroke="([^"]+)"/i);
    const accent = (strokeM && isChromaticColor(strokeM[1])) ? strokeM[1] : origFill;
    const x = Number((attrs.match(/\bx="([^"]+)"/i) || [])[1]);
    const y = Number((attrs.match(/\by="([^"]+)"/i) || [])[1]);
    const w = Number((attrs.match(/\bwidth="([^"]+)"/i) || [])[1]);
    const h = Number((attrs.match(/\bheight="([^"]+)"/i) || [])[1]);
    const rx = Number((attrs.match(/\brx="([^"]+)"/i) || [])[1] || 0);
    const isSelfClosing = close === '/>';
    const isCardBox = !PATTERN_KINDS.has(kind)
      && isSelfClosing
      && Number.isFinite(w) && Number.isFinite(h) && Number.isFinite(x) && Number.isFinite(y)
      && w >= 60 && h >= 26
      && (CARD_KINDS.has(kind) || rx >= 3);

    if (isCardBox) {
      let a = replaceFill(attrs, '#ffffff', true);
      if (/\bstroke="/i.test(a)) a = a.replace(/\bstroke="[^"]+"/i, 'stroke="#222222"');
      else a += ' stroke="#222222"';
      const r = Math.min(6, Math.max(4, Math.min(w, h) * 0.1));
      const cx = (x + w - r - 4).toFixed(1);
      const cy = (y + r + 4).toFixed(1);
      return `<rect${a}/><circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="${accent}" stroke="#222222" stroke-width="0.8"/>`;
    }
    let a = replaceFill(attrs, patFor(origFill), true);
    if (!/\bstroke="/i.test(a) || /stroke="none"/i.test(a)) {
      a = a.replace(/\bstroke="none"/i, '') + ' stroke="#222222" stroke-width="0.9"';
    }
    return `<rect${a}${close}`;
  });

  // Large colored circular nodes (graph / algorithms) -> white circle + dark border + colored rim dot
  out = out.replace(/<circle\b([^>]*?)\/>/gi, (match, attrs) => {
    const f = extractFill(attrs);
    if (!f || !isChromaticColor(f.value)) return match;
    const cx = Number((attrs.match(/\bcx="([^"]+)"/i) || [])[1]);
    const cy = Number((attrs.match(/\bcy="([^"]+)"/i) || [])[1]);
    const r = Number((attrs.match(/\br="([^"]+)"/i) || [])[1]);
    if (!Number.isFinite(r) || r < 14 || !Number.isFinite(cx) || !Number.isFinite(cy)) return match;
    let a = replaceFill(attrs, '#ffffff', true);
    if (/\bstroke="/i.test(a)) a = a.replace(/\bstroke="[^"]+"/i, 'stroke="#222222"');
    else a += ' stroke="#222222"';
    const dotX = (cx + r * 0.68).toFixed(1);
    const dotY = (cy - r * 0.68).toFixed(1);
    return `<circle${a}/><circle cx="${dotX}" cy="${dotY}" r="4.5" fill="${f.value}" stroke="#222222" stroke-width="0.8"/>`;
  });

  // Shaded polygons & filled paths (charts / R plots / probability regions) -> distinct hatch/dot patterns
  out = out.replace(/<(polygon|path)\b([^>]*?)(\/?>)/gi, (match, tag, attrs, close) => {
    const f = extractFill(attrs);
    if (!f || !isChromaticColor(f.value)) return match;
    let a = replaceFill(attrs, patFor(f.value), true);
    if (!/\bstroke="/i.test(a) || /stroke="none"/i.test(a)) {
      a = a.replace(/\bstroke="none"/i, '') + ' stroke="#222222" stroke-width="0.9"';
    }
    return `<${tag}${a}${close}`;
  });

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
