
const ATOMIC = '\uFFFC';
const SPACE = ' ';
const isSpace = (ch) => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
const MARKDOWN_INLINE = '\\$<=`![*_~';
const SOURCE_NODES = (globalThis.NodeFilter?.SHOW_ELEMENT ?? 1) | (globalThis.NodeFilter?.SHOW_TEXT ?? 4);

function normalize(stream) {
  let write = 0;
  let pending = null;
  for (const token of stream) {
    if (isSpace(token.ch)) {
      if (!pending) pending = { ch: SPACE, at: token.at, node: token.node, offset: token.offset };
      continue;
    }
    if (pending) { stream[write++] = pending; pending = null; }
    stream[write++] = token;
  }
  stream.length = write;
  return stream;
}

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
      if (/page\s+\d+|data:image/i.test(line)) add(ATOMIC, base);
      continue;
    }
    if (/^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) continue;
    if (/^\s*\|?[\s:|-]*-[\s:|-]*$/.test(line)) continue;
    const marker = /^ {0,3}#{1,6}[ \t]+/.exec(line) || /^ {0,3}(?:[*+-]|\d{1,9}[.)])[ \t]+/.exec(line) || /^ {0,3}>[ \t]?/.exec(line);
    const table = line.trimStart().startsWith('|');
    let i = marker ? marker[0].length : /^[ \t]*/.exec(line)[0].length;
    while (i < line.length) {
      const ch = line[i];
      if (ch === '|' && table) { i++; continue; }
      if (!isSpace(ch) && !MARKDOWN_INLINE.includes(ch)) { add(ch, base + i++); continue; }
      const rest = line.slice(i), at = base + i;
      let m;
      if (rest[0] === '\\' && rest.length > 1) { add(rest[1], at + 1); i += 2; continue; }
      if (rest.startsWith('$$') && rest.indexOf('$$', 2) > 2) {
        add(ATOMIC, at); i += rest.indexOf('$$', 2) + 2; continue;
      }
      if (rest[0] === '$' && (m = /^\$([^$\n]+?)\$(?!\d)/.exec(rest))) { add(ATOMIC, at); i += m[0].length; continue; }
      if (rest.startsWith('<!--') && (m = /^<!--[\s\S]*?-->/.exec(rest))) { i += m[0].length; continue; }
      if (rest.startsWith('==') && (m = /^==(?:\{([*._]?[A-Za-z0-9#-]{0,24})\})?([^=\n]*?[^\s=])==/.exec(rest))) {
        const inner = 2 + (m[1] ? m[1].length + 2 : 0);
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
      if ((m = /^(\*{1,3}|_{1,3}|~{1,2})/.exec(rest))) {
        const before = i ? line[i - 1] : '', after = rest[m[1].length] || '';
        const opener = !/\w/.test(before) && /\S/.test(after) && rest.indexOf(m[1], m[1].length) >= 0;
        const closer = /\S/.test(before) && (!after || /[\s.,;:!?)\]]/.test(after)) && line.slice(0, i).includes(m[1]);
        if (opener || closer) { i += m[1].length; continue; }
      }
      if (isSpace(rest[0]) && /^[ \t]*$/.test(rest.slice(1))) { i++; continue; }
      add(rest[0], at);
      i++;
    }
  }
  return normalize(out);
}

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
    if (classes.includes('katex-mathml')) return;
    if (tag === 'IMG' || classes.includes('katex') || classes.includes('md-page') || classes.includes('md-image-missing') || node.hasAttribute?.('data-prefab')) {
      out.push({ ch: ATOMIC, node, offset: 0 });
      return;
    }
    for (const child of Array.from(node.childNodes || [])) visit(child);
    if (tag === 'TD' || tag === 'TH') out.push({ ch: SPACE, node, offset: 0 });
  };
  for (const child of Array.from(root.childNodes || [])) visit(child);
  return normalize(out);
}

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
    const skipSource = inDom < 0 ? Infinity : inDom - j;
    const skipDom = inSource < 0 ? Infinity : inSource - i;
    if (skipDom <= skipSource) i++; else j++;
  }
  return { s2d, d2s };
}

export function buildSourceMap(root, markdown) {
  const text = String(markdown ?? '');
  const source = sourceStream(text), dom = domStream(root);
  const { s2d, d2s } = alignStreams(source, dom);
  const byNode = new Map();
  for (let first = 0; first < dom.length;) {
    const node = dom[first].node;
    let end = first + 1;
    while (end < dom.length && dom[end].node === node) end++;
    byNode.set(node, { first, end });
    first = end;
  }
  let lineStarts;
  const rows = () => {
    if (!lineStarts) {
      lineStarts = [0];
      for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lineStarts.push(i + 1);
    }
    return lineStarts;
  };
  const rowForIndex = (index) => {
    const starts = rows();
    let low = 0, high = starts.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (starts[mid] <= index) low = mid + 1;
      else high = mid;
    }
    return Math.max(0, low - 1);
  };

  const sourceToken = (index) => {
    let lo = 0, hi = source.length - 1, found = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (source[mid].at <= index) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    for (let k = found; k < source.length; k++) if (s2d[k] >= 0) return k;
    for (let k = found - 1; k >= 0; k--) if (s2d[k] >= 0) return k;
    return -1;
  };
  const domToken = (node, offset) => {
    const range = byNode.get(node);
    if (!range) return -1;
    let { first: low, end: high } = range;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (dom[mid].offset <= offset) low = mid + 1;
      else high = mid;
    }
    return Math.max(range.first, low - 1);
  };
  return {
    fromSource(index, after = false) {
      const t = sourceToken(index);
      if (t < 0) return null;
      const j = s2d[t], token = dom[j];
      if (!token?.node) return null;
      const extra = after && source[t].ch !== ATOMIC ? 1 : 0;
      return { node: token.node, offset: Math.min(token.node.length ?? 0, token.offset + extra) };
    },
    toSource(node, offset = 0) {
      const j = domToken(node, offset);
      if (j < 0 || d2s[j] < 0) return null;
      return source[d2s[j]].at;
    },
    sourceForNode(node) {
      if (!node) return null;
      const start = this.toSource(node, 0);
      if (start != null || node.nodeType === 3) return start;
      const walker = node.ownerDocument?.createTreeWalker?.(node, SOURCE_NODES);
      if (walker) {
        while (walker.nextNode()) {
          const at = this.toSource(walker.currentNode, 0);
          if (at != null) return at;
        }
        return null;
      }
      const visit = (el) => {
        for (const child of Array.from(el.childNodes || [])) {
          const at = this.toSource(child, 0) ?? visit(child);
          if (at != null) return at;
        }
        return null;
      };
      return visit(node);
    },
    lineAt(index) { return rowForIndex(index) + 1; },
    rowColFromIndex(index) {
      const at = Math.max(0, Math.min(index, text.length));
      const row = rowForIndex(at);
      return { row, col: at - rows()[row] };
    },
    indexFromRowCol(pos) {
      if (!pos) return 0;
      const starts = rows();
      const row = Math.max(0, pos.row);
      const start = starts[row];
      if (start === undefined) return text.length;
      const end = row + 1 < starts.length ? starts[row + 1] - 1 : text.length;
      return Math.min(end, start + pos.col);
    },
    get size() { return dom.length; },
  };
}
