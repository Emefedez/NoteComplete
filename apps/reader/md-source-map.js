// Mapping between a Markdown document's source positions and its rendered preview.
// The core renders Markdown to HTML (crates/noteful-core/src/markdown.rs); this module
// reads the two as one stream of visible characters: source syntax (headings, list
// markers, emphasis, links, highlights, math…) is dropped, the DOM's inline boxes are
// flattened, and the streams are aligned greedily. That gives every visible character a
// partner on the other side, used by the Markdown split editor for selection mirroring,
// line numbers and the caret shown in the preview.
//
// Pure stream/align functions first (Node tests use xmldom), then the DOM-facing map.

const ATOMIC = '\uFFFC'; // one placeholder for a picture, formula, page chip or prefab
const SPACE = ' ';
const isSpace = (ch) => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';

// Collapse whitespace runs to one character (HTML does the same) and drop what is left
// at the end. Tokens keep the source offset / DOM node they came from.
function normalize(stream) {
  const out = [];
  let pending = null;
  for (const token of stream) {
    if (isSpace(token.ch)) {
      if (!pending) pending = { ch: SPACE, at: token.at, node: token.node, offset: token.offset };
      continue;
    }
    if (pending) { out.push(pending); pending = null; }
    out.push(token);
  }
  return out;
}

// The characters a reader sees when `markdown` is rendered, with `at` = the character's
// index in the Markdown text. No line breaks: HTML separates blocks without text nodes.
export function sourceStream(markdown) {
  const lines = String(markdown ?? '').split('\n');
  const out = [];
  const add = (ch, at) => out.push({ ch, at });
  let fence = null;
  let lineStart = 0;
  for (let ln = 0; ln < lines.length; ln++) {
    const line = lines[ln];
    const base = lineStart;
    lineStart += line.length + 1;
    // The core puts HTML blocks on separate lines; the text nodes between them render as
    // one space, the same as a line break in the source.
    if (ln) add(SPACE, base);
    const opening = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (opening?.[1][0] === fence.char && opening[1].length >= fence.len && !line.slice(opening[0].length).trim()) fence = null;
      else {
        for (let i = 0; i < line.length; i++) add(line[i], base + i);
        if (line.length) add(SPACE, base + line.length);
      }
      continue;
    }
    if (opening) { fence = { char: opening[1][0], len: opening[1].length }; continue; }
    if (/^ {0,3}<!--/.test(line)) {
      // Page markers and prefab lines render as one chip or picture.
      if (/page\s+\d+|data:image/i.test(line)) add(ATOMIC, base);
      continue;
    }
    if (/^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) continue;
    if (/^\s*\|?[\s:|-]*-[\s:|-]*$/.test(line)) continue; // a table's separator row
    const marker = /^ {0,3}#{1,6}[ \t]+/.exec(line) || /^ {0,3}(?:[*+-]|\d{1,9}[.)])[ \t]+/.exec(line) || /^ {0,3}>[ \t]?/.exec(line);
    const table = line.trimStart().startsWith('|');
    let i = marker ? marker[0].length : /^[ \t]*/.exec(line)[0].length;
    while (i < line.length) {
      const rest = line.slice(i), at = base + i;
      let m;
      // A backslash escapes the next character into the text.
      if (rest[0] === '\\' && rest.length > 1) { add(rest[1], at + 1); i += 2; continue; }
      // Math and prefab/picture lines render as one box, not as their characters.
      if (rest.startsWith('$$') && rest.indexOf('$$', 2) > 2) {
        add(ATOMIC, at); i += rest.indexOf('$$', 2) + 2; continue;
      }
      if (rest[0] === '$' && (m = /^\$([^$\n]+?)\$(?!\d)/.exec(rest))) { add(ATOMIC, at); i += m[0].length; continue; }
      if (rest.startsWith('<!--') && (m = /^<!--[\s\S]*?-->/.exec(rest))) { i += m[0].length; continue; }
      // ==highlight== and =={tag}highlight==: the tag is markup, the words are text.
      if (rest.startsWith('==') && (m = /^==(?:\{([*._]?[A-Za-z0-9#-]{0,24})\})?([^=\n]*?[^\s=])==/.exec(rest))) {
        const inner = 2 + (m[1] ? m[1].length + 2 : 0);
        // =={_}$x^2$== marks a whole formula (md-highlight.js keeps math intact); it is
        // still one rendered box, not the characters of the LaTeX.
        if (/^(?:\$[^$\n]+\$|\$\$[^$\n]*\$\$|\\\[[^\n]*\\\]|\\\([^\n]*\\\))$/.test(m[2])) add(ATOMIC, at + inner);
        else for (let k = 0; k < m[2].length; k++) add(m[2][k], at + inner + k);
        i += m[0].length; continue;
      }
      if ((m = /^(`+)([\s\S]*?)\1/.exec(rest))) {
        for (let k = 0; k < m[2].length; k++) add(m[2][k], at + m[1].length + k);
        i += m[0].length; continue;
      }
      if ((m = /^(!?)\[([^\]]*)\]\((?:<[^>]*>|[^)\s]*)(?:\s+"[^"]*")?\)/.exec(rest))) {
        if (m[1]) add(ATOMIC, at);
        else for (let k = 0; k < m[2].length; k++) add(m[2][k], at + 1 + k);
        i += m[0].length; continue;
      }
      if ((m = /^<(https?:\/\/[^>\s]+)>/.exec(rest))) {
        for (let k = 0; k < m[1].length; k++) add(m[1][k], at + 1 + k);
        i += m[0].length; continue;
      }
      if ((m = /^<\/?[A-Za-z][^>]*>/.exec(rest))) { i += m[0].length; continue; }
      // Emphasis markers are not seen, but a lone * used for multiplication and the
      // underscore in snake_case are.
      if ((m = /^(\*{1,3}|_{1,3}|~{1,2})/.exec(rest))) {
        const before = i ? line[i - 1] : '', after = rest[m[1].length] || '';
        const opener = !/\w/.test(before) && /\S/.test(after) && rest.indexOf(m[1], m[1].length) >= 0;
        const closer = /\S/.test(before) && (!after || /[\s.,;:!?)\]]/.test(after)) && line.slice(0, i).includes(m[1]);
        if (opener || closer) { i += m[1].length; continue; }
      }
      if (table && rest[0] === '|') { i++; continue; }
      // Trailing spaces on a line are not in the HTML text either.
      if (isSpace(rest[0]) && /^[ \t]*$/.test(rest.slice(1))) { i++; continue; }
      add(rest[0], at);
      i++;
    }
  }
  return normalize(out);
}

// The DOM's visible characters, with `node` / `offset` = where to put a Range point.
export function domStream(root) {
  if (!root) return [];
  const out = [];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'MATH', 'RT', 'RP', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);
  const visit = (node) => {
    if (node.nodeType === 3) {
      const data = node.data || '';
      for (let i = 0; i < data.length; i++) out.push({ ch: data[i], node, offset: i });
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = String(node.tagName || '').toUpperCase();
    if (SKIP.has(tag)) return;
    const classes = String(node.getAttribute?.('class') || '').split(/\s+/);
    if (classes.includes('katex-mathml')) return; // KaTeX keeps the same formula twice
    if (tag === 'IMG' || classes.includes('katex') || classes.includes('md-page') || node.hasAttribute?.('data-prefab')) {
      out.push({ ch: ATOMIC, node, offset: 0 });
      return;
    }
    for (const child of Array.from(node.childNodes || [])) visit(child);
  };
  for (const child of Array.from(root.childNodes || [])) visit(child);
  return normalize(out);
}

// Greedy character alignment: most characters are equal; when they are not, skip a few
// characters on the side whose next match is nearer. Bounded lookahead keeps this linear
// even for a large document.
export function alignStreams(source, dom, lookahead = 64) {
  const s2d = new Array(source.length).fill(-1);
  const d2s = new Array(dom.length).fill(-1);
  const next = (stream, from, ch) => {
    const end = Math.min(stream.length, from + lookahead);
    for (let k = from; k < end; k++) if (stream[k].ch === ch) return k;
    return -1;
  };
  let i = 0, j = 0;
  while (i < source.length && j < dom.length) {
    if (source[i].ch === dom[j].ch) {
      s2d[i] = j; d2s[j] = i; i++; j++; continue;
    }
    const inDom = next(dom, j, source[i].ch);
    const inSource = next(source, i, dom[j].ch);
    const skipSource = inDom < 0 ? Infinity : inDom - j; // cost of advancing j to the source char
    const skipDom = inSource < 0 ? Infinity : inSource - i; // cost of advancing i to the DOM char
    // Advance the side whose character matches sooner. Skipping the wrong side here used to
    // desynchronise both streams for the rest of the note (a table or a formula was enough),
    // so every later preview click mapped to nothing.
    if (skipDom <= skipSource) i++; else j++;
  }
  return { s2d, d2s };
}

export const indexFromRowCol = (text, pos) => {
  if (!pos) return 0;
  const value = String(text ?? '');
  let start = 0, end = value.indexOf('\n');
  for (let row = 0; row < pos.row; row++) {
    if (end === -1) return value.length;
    start = end + 1;
    end = value.indexOf('\n', start);
  }
  return Math.min(end === -1 ? value.length : end, start + pos.col);
};
export const rowColFromIndex = (text, index) => {
  const before = String(text ?? '').slice(0, Math.max(0, Math.min(index, String(text ?? '').length))).split('\n');
  return { row: before.length - 1, col: before.at(-1).length };
};
export const lineAt = (text, index) => rowColFromIndex(text, index).row + 1;

// A map for one rendered preview. Rebuild it whenever the preview is re-rendered.
export function buildSourceMap(root, markdown) {
  const text = String(markdown ?? '');
  const source = sourceStream(text), dom = domStream(root);
  const { s2d, d2s } = alignStreams(source, dom);
  const ats = source.map((t) => t.at);
  const byNode = new Map();
  dom.forEach((t, j) => { if (t.node) { if (!byNode.has(t.node)) byNode.set(t.node, []); byNode.get(t.node).push(j); } });
  let lineStarts;

  const sourceToken = (index) => {
    let lo = 0, hi = ats.length - 1, found = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ats[mid] <= index) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    for (let k = found; k < source.length; k++) if (s2d[k] >= 0) return k;
    for (let k = found - 1; k >= 0; k--) if (s2d[k] >= 0) return k;
    return -1;
  };
  const domToken = (node, offset) => {
    const tokens = byNode.get(node);
    if (!tokens?.length) return -1;
    let low = 0, high = tokens.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (dom[tokens[mid]].offset <= offset) low = mid + 1;
      else high = mid;
    }
    return tokens[Math.max(0, low - 1)];
  };
  return {
    // Source index → Range point in the preview. `after` puts the point past the character
    // (for the end of a selection).
    fromSource(index, after = false) {
      const t = sourceToken(index);
      if (t < 0) return null;
      const j = s2d[t], token = dom[j];
      if (!token?.node) return null;
      const extra = after && source[t].ch !== ATOMIC ? 1 : 0;
      return { node: token.node, offset: Math.min(token.node.length ?? 0, token.offset + extra) };
    },
    // Range point in the preview → source index.
    toSource(node, offset = 0) {
      const j = domToken(node, offset);
      if (j < 0 || d2s[j] < 0) return null;
      return source[d2s[j]].at;
    },
    // First source index with visible text inside an element (for line numbers).
    sourceForNode(node) {
      if (!node) return null;
      if (node.nodeType === 3) return this.toSource(node, 0);
      const walker = node.ownerDocument?.createTreeWalker?.(node, globalThis.NodeFilter?.SHOW_TEXT ?? 4);
      if (walker) {
        while (walker.nextNode()) {
          const at = this.toSource(walker.currentNode, 0);
          if (at != null) return at;
        }
        return null;
      }
      const visit = (el) => {
        for (const child of Array.from(el.childNodes || [])) {
          if (child.nodeType === 3) {
            const at = this.toSource(child, 0);
            if (at != null) return at;
          } else {
            const at = visit(child);
            if (at != null) return at;
          }
        }
        return null;
      };
      return visit(node);
    },
    lineAt(index) {
      if (!lineStarts) {
        lineStarts = [0];
        for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lineStarts.push(i + 1);
      }
      let low = 0, high = lineStarts.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (lineStarts[mid] <= index) low = mid + 1;
        else high = mid;
      }
      return Math.max(1, low);
    },
    get size() { return dom.length; },
  };
}
