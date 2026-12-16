
export const HIGHLIGHT_COLOURS = {
  yellow: { label: 'Yellow', fill: '#fff169', strong: '#c99700' },
  pink: { label: 'Pink', fill: '#fab0c8', strong: '#e0407a' },
  mint: { label: 'Mint', fill: '#99edc7', strong: '#1e9a66' },
  lavender: { label: 'Lavender', fill: '#cdb8fb', strong: '#7a55e0' },
  peach: { label: 'Peach', fill: '#ffc799', strong: '#e07418' },
  blue: { label: 'Blue', fill: '#9ed6ff', strong: '#2c7fd6' },
  red: { label: 'Red', fill: '#ffb0a8', strong: '#d92d20' },
};
const ALIASES = {
  azul: 'blue', rojo: 'red', roja: 'red', verde: 'mint', amarillo: 'yellow', amarilla: 'yellow',
  rosa: 'pink', rosado: 'pink', rosada: 'pink', naranja: 'peach', morado: 'lavender',
  morada: 'lavender', violeta: 'lavender', violet: 'lavender', púrpura: 'lavender',
  purpura: 'lavender', lavanda: 'lavender', menta: 'mint', melocoton: 'peach',
  gris: 'grey', gray: 'grey', negro: 'black', negra: 'black', blanco: 'white', blanca: 'white',
  marrón: 'brown', marron: 'brown', café: 'brown', cafe: 'brown', turquesa: 'turquoise',
  cian: 'cyan', celeste: 'blue',
  dorado: 'gold', dorada: 'gold', oro: 'gold', plata: 'silver', plateado: 'silver',
  granate: 'maroon', burdeos: 'burgundy', fucsia: 'fuchsia', lima: 'lime', oliva: 'olive',
  índigo: 'indigo', añil: 'indigo', lila: 'lilac', ámbar: 'yellow', ambar: 'yellow',
  melocotón: 'peach', crema: 'cream', marfil: 'ivory', salmón: 'salmon',
  amber: 'yellow', coral: 'pink', green: 'mint', teal: 'mint', purple: 'lavender', orange: 'peach', sky: 'blue',
};

const EXTRA = {
  gold: '#edb900', silver: '#c0c0c0', maroon: '#800000', burgundy: '#800020',
  fuchsia: '#ff00ff', lime: '#87de20', olive: '#808000', indigo: '#4b0082',
  lilac: '#c8a2c8', cream: '#fffdd0', ivory: '#fffff0', salmon: '#fa8072',
  navy: '#000080', beige: '#f5f5dc',
  grey: '#9299a3', black: '#000000', white: '#ffffff', brown: '#a66b42',
  turquoise: '#24c7ba', cyan: '#00dbea', magenta: '#ed42c4',
};
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const TAG = /^[*._]?[A-Za-zÁÉÍÓÚÑáéíóúñ0-9#-]{0,24}$/;
const TAG_OPEN = /^\{([*._]?[A-Za-zÁÉÍÓÚÑáéíóúñ0-9#-]{0,24})\}/;
const fullHex = (h) => (h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h).toLowerCase();

export function highlightStyle(tag = '') {
  let t = String(tag ?? '').trim();
  const underline = t.startsWith('_') || t.startsWith('*'), text = t.startsWith('.');
  if (underline || text) t = t.slice(1);
  const key = t.toLowerCase();
  if (HEX.test(t)) return { colour: fullHex(t), strong: fullHex(t), underline, text, known: true };
  const name = Object.hasOwn(ALIASES, key) ? ALIASES[key] : key;
  if (Object.hasOwn(EXTRA, name)) return { colour: EXTRA[name], strong: EXTRA[name], underline, text, known: true };
  const named = Object.hasOwn(HIGHLIGHT_COLOURS, name) && HIGHLIGHT_COLOURS[name];
  if (named) return { colour: named.fill, strong: named.strong, underline, text, known: true };
  const fallback = text ? HIGHLIGHT_COLOURS.red : HIGHLIGHT_COLOURS.yellow;
  return { colour: fallback.fill, strong: fallback.strong, underline, text, known: !t };
}

export function findHighlights(s) {
  s = String(s ?? '');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const o = s.indexOf('==', i);
    if (o < 0) break;
    if (s[o - 1] === '=' || s[o - 1] === '\\' || s[o + 2] === '=') {
      i = o + 2;
      while (s[i] === '=') i++;
      continue;
    }
    let j = o + 2, tag = '';
    const m = TAG_OPEN.exec(s.slice(j, j + 28));
    if (m) { tag = m[1]; j += m[0].length; }
    if (j >= s.length || s[j] === '=' || (!tag && /\s/.test(s[j]))) { i = o + 2; continue; }
    let close = -1;
    for (let k = j + 1; k < s.length;) {
      const c = s.indexOf('==', k);
      if (c < 0) break;
      if (!/\s/.test(s[c - 1]) && s[c - 1] !== '=' && s[c + 2] !== '=') { close = c; break; }
      k = c + 1;
      while (s[k] === '=') k++;
    }
    if (close < 0 || /\n[ \t]*\n/.test(s.slice(j, close))) { i = o + 2; continue; }
    out.push({ start: o, end: close + 2, from: j, to: close, tag, text: s.slice(j, close) });
    i = close + 2;
  }
  return out;
}

export function findMarkdownHighlights(markdown) {
  const text = String(markdown ?? '');
  const masked = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]+`/g, (code) => code.replace(/[^\n]/g, '\u0001'));
  return findHighlights(masked).map((h) => ({ ...h, text: text.slice(h.from, h.to) }));
}

export function wrapHighlight(text, tag = '') {
  const s = String(text ?? '');
  const lead = s.match(/^\s*/)[0], trail = s.slice(lead.length).match(/\s*$/)[0];
  const body = s.slice(lead.length, s.length - trail.length);
  if (!body) return s;
  return `${lead}==${tag && TAG.test(tag) ? `{${tag}}` : ''}${body}==${trail}`;
}

export function stripHighlights(markdown) {
  const text = String(markdown ?? '');
  let out = '', at = 0;
  for (const h of findMarkdownHighlights(text)) { out += text.slice(at, h.start) + h.text; at = h.end; }
  return out + text.slice(at);
}


const SKIP_TAGS = new Set(['code', 'pre', 'kbd', 'samp', 'script', 'style', 'textarea', 'svg', 'math']);
const SKIP_CLASSES = ['math', 'katex'];
const OBJECT = '\uFFFC';
const skipped = (el) => SKIP_TAGS.has(String(el.localName || el.tagName || '').toLowerCase())
  || String(el.getAttribute?.('class') || '').split(/\s+/).some((c) => SKIP_CLASSES.includes(c));

function markFor(doc, tag) {
  const look = highlightStyle(tag);
  const mark = doc.createElement('mark');
  mark.setAttribute('class', look.text ? 'md-hl md-tc' : look.underline ? 'md-hl md-ul' : 'md-hl');
  if (tag) mark.setAttribute('data-hl', tag);
  mark.setAttribute('style', `--hl: ${look.colour}; --hl-strong: ${look.strong}`);
  return mark;
}

function wrapLevel(el) {
  const segments = [];
  let flat = '';
  for (let node = el.firstChild; node; node = node.nextSibling) {
    const text = node.nodeType === 3 ? node.data : OBJECT;
    segments.push({ node, start: flat.length, end: flat.length + text.length });
    flat += text;
  }
  if (!flat.includes('==')) return;
  const found = findHighlights(flat);
  const locate = (pos) => {
    const seg = segments.find((s) => s.node.nodeType === 3 && pos >= s.start && pos < s.end);
    return seg && { node: seg.node, offset: pos - seg.start };
  };
  for (const h of found.reverse()) {
    const c = locate(h.to), o = locate(h.start);
    if (!c || !o) continue;
    const tail = c.node.splitText(c.offset);
    tail.data = tail.data.slice(2);
    const head = o.node.splitText(o.offset);
    head.data = head.data.slice(h.from - h.start);
    const mark = markFor(el.ownerDocument, h.tag);
    el.insertBefore(mark, head);
    for (let n = head; n && n !== tail;) { const next = n.nextSibling; mark.appendChild(n); n = next; }
    for (const n of [head, tail]) if (!n.data && n.parentNode) n.parentNode.removeChild(n);
  }
}

function tintElement(target, look) {
  const style = target.getAttribute('style') || '';
  target.setAttribute('style', style + (style ? '; ' : '') +
    `background-color: color-mix(in srgb, ${look.colour} 38%, transparent); box-shadow: inset 0 -3px ${look.strong}`);
}

function cellMarker(text) {
  const match = /^==\{([a-záéíóúñ]+|#[a-f0-9]{3}(?:[a-f0-9]{3})?)\}==/i.exec(text);
  return match && highlightStyle(match[1]).known ? match : null;
}

// Run after wrapping highlights so an explicit colour always wins over bold.
function colourTableCell(cell) {
  const only = Array.from(cell.childNodes).filter(n => n.nodeType !== 3 || n.data.trim());
  function visit(node) {
    if (node.nodeType !== 1 || skipped(node)) return;
    const tag = node.localName;
    const whole = only.length === 1 && only[0] === node;
    if (tag === 'mark' || tag === 'strong' || tag === 'b') {
      const manual = tag === 'mark';
      if (manual && (!whole || node.getAttribute('class') !== 'md-hl')) return;
      if (!manual && (node.childNodes.length !== 1 || node.firstChild.nodeType !== 3)) return;
      const name = manual ? node.getAttribute('data-hl') || '' : node.textContent.trim();
      if (!manual && !/^[a-záéíóúñ]+$/i.test(name)) return;
      const look = highlightStyle(name);
      if (!look.known) return;
      const target = whole ? cell : node;
      tintElement(target, look);
      return;
    }
    for (let child = node.firstChild; child; child = child.nextSibling) visit(child);
  }
  only.forEach(visit);
}

export function highlightElement(root) {
  if (!root || !root.ownerDocument) return root;
  const visit = (el) => {
    if (skipped(el)) return;
    const children = [];
    for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) children.push(n);
    children.forEach(visit);
    const cell = el.localName === 'td' || el.localName === 'th';
    const prefix = cell && el.firstChild?.nodeType === 3 && cellMarker(el.firstChild.data);
    if (prefix) el.firstChild.data = el.firstChild.data.slice(prefix[0].length);
    wrapLevel(el);
    if (prefix) tintElement(el, highlightStyle(prefix[1]));
    else if (cell) colourTableCell(el);
  };
  visit(root);
  return root;
}


export function tinyMdeHighlightGrammar() {
  const mark = (n) => `<span class="TMMark TMMark_TMHighlight">${n}</span>`;
  return {
    highlightTagged: {
      regexp: /^(==\{)([*._]?[A-Za-zÁÉÍÓÚÑáéíóúñ0-9#-]{0,24})(\})(.*?[^\s=])(==)(?!=)/,
      replacement: `${mark('$1$2$3')}<span class="TMHighlight" data-hl="$2">$4</span>${mark('$5')}`,
    },
    highlightPlain: {
      regexp: /^(==)(?=[^\s=])(.*?[^\s=])(==)(?!=)/,
      replacement: `${mark('$1')}<span class="TMHighlight">$2</span>${mark('$3')}`,
    },
  };
}

export function paintEditorHighlights(root) {
  if (typeof root?.querySelectorAll !== 'function') return;
  for (const span of root.querySelectorAll('.TMHighlight')) {
    const tag = span.dataset.hl || '';
    if (span.dataset.painted === tag) continue;
    const look = highlightStyle(tag);
    span.style.setProperty('--hl', look.colour);
    span.style.setProperty('--hl-strong', look.strong);
    span.classList.toggle('TMUnderline', look.underline);
    span.classList.toggle('TMTextColour', look.text);
    span.dataset.painted = tag;
  }
}

export function highlightAt(line, col) {
  return findHighlights(line).find((h) => col >= h.start && col <= h.end) || null;
}

export function mathSpans(line) {
  const spans = [];
  const re = /\$\$[^$\n]*?\$\$|\$([^$\n]+?)\$(?!\d)|\\\[[^\n]*?\\\]|\\\([^\n]*?\\\)/g;
  let m;
  while ((m = re.exec(String(line ?? '')))) spans.push({ start: m.index, end: m.index + m[0].length });
  return spans;
}
export function mathSpanAt(line, from, to) {
  return mathSpans(line).find((span) => from < span.end && to > span.start) || null;
}

export function removeHighlight(editor) {
  const at = editor.getSelection?.(false), anchor = editor.getSelection?.(true);
  if (!at || !Array.isArray(editor.lines)) return false;
  const row = at.row, col = anchor && anchor.row === row ? Math.min(at.col, anchor.col) : at.col;
  const line = editor.lines[row] ?? '';
  const h = highlightAt(line, col);
  if (!h) return false;
  if (!editor.isRestoringHistory) editor.pushHistory?.();
  editor.lines[row] = line.slice(0, h.start) + h.text + line.slice(h.end);
  editor.lineDirty[row] = true;
  editor.updateFormatting();
  editor.setSelection({ row, col: h.start + h.text.length }, { row, col: h.start });
  editor.fireChange();
  return true;
}

export function applyHighlight(editor, tag = '') {
  const at = editor.getSelection?.(false), anchor = editor.getSelection?.(true);
  if (!at) return false;
  const line = editor.lines?.[at.row] ?? '';
  const inside = anchor && anchor.row === at.row ? highlightAt(line, Math.min(at.col, anchor.col)) : null;
  if (inside && (!anchor || Math.max(at.col, anchor.col) <= inside.end)) {
    if (!editor.isRestoringHistory) editor.pushHistory?.();
    editor.lines[at.row] = line.slice(0, inside.start) + wrapHighlight(inside.text, tag) + line.slice(inside.end);
    editor.lineDirty[at.row] = true;
    editor.updateFormatting();
    editor.fireChange();
    return true;
  }
  if (!anchor || anchor.row !== at.row || anchor.col === at.col) return false;
  let [a, b] = at.col < anchor.col ? [at.col, anchor.col] : [anchor.col, at.col];
  let lead = 0, trail = 0;
  const math = mathSpanAt(line, a, b);
  if (math) {
    a = math.start; b = math.end;
  } else {
    const picked = line.slice(a, b);
    lead = picked.match(/^\s*/)[0].length;
    trail = picked.match(/\s*$/)[0].length;
    if (lead === picked.length) return false;
  }
  editor.wrapSelection(`==${tag ? `{${tag}}` : ''}`, '==', { row: at.row, col: b - trail }, { row: at.row, col: a + lead });
  return true;
}

// Use source offsets, since splitting then joining would change spacing and escaped pipes.
function tableCells(line) {
  if (!line?.includes('|')) return [];
  const cells = [];
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\') { i++; continue; }
    if (line[i] !== '|') continue;
    if (start || line.slice(0, i).trim()) cells.push({ start, end: i });
    start = i + 1;
  }
  if (start && line.slice(start).trim()) cells.push({ start, end: line.length });
  return cells;
}

function tableAt(editor) {
  const pos = editor.getSelection?.(false);
  if (!pos || !editor.lines || /^TM(Fenced|Code)/.test(editor.lineTypes?.[pos.row])) return null;
  const lines = editor.lines;
  const cells = tableCells(lines[pos.row]);
  if (!cells.length) return null;
  const column = cells.findIndex(c => pos.col <= c.end);
  let head = pos.row;
  while (head && tableCells(lines[head - 1]).length) head--;
  const divider = lines[head + 1];
  const align = tableCells(divider);
  if (pos.row === head + 1 || !align.length || align.length !== tableCells(lines[head]).length ||
      !align.every(c => /^:?-+:?$/.test(divider.slice(c.start, c.end).trim()))) return null;
  return { head, row: pos.row, column: column < 0 ? cells.length - 1 : column };
}

function tintCell(source, colour) {
  const text = source.trim();
  const marker = cellMarker(text);
  const mark = findMarkdownHighlights(text)[0];
  const whole = mark && mark.start === 0 && mark.end === text.length && !/^[*_.]/.test(mark.tag);
  const body = marker ? text.slice(marker[0].length) : whole ? mark.text : text;
  if (!colour && !marker && !whole) return source;
  // Empty cells and inline highlights cannot be nested inside a second ==…==.
  const value = !colour ? body : !body || body.includes('==') || body.startsWith('=') || body.endsWith('=')
    ? `=={${colour}}==${body}` : wrapHighlight(body, colour);
  const offset = source.length - source.trimStart().length;
  return source.slice(0, offset) + value + source.slice(offset + text.length);
}

function tintTable(editor, scope, colour) {
  const table = tableAt(editor);
  if (!table) return;
  const { head, row, column } = table;
  let changed = false;
  for (let i = scope === 'Column' ? head : row; i < editor.lines.length; i++) {
    if (i === head + 1) continue;
    const cells = tableCells(editor.lines[i]);
    if (!cells.length) break;
    let line = editor.lines[i];
    for (let j = cells.length - 1; j >= 0; j--) {
      if (scope !== 'Row' && j !== column) continue;
      const { start, end } = cells[j];
      line = line.slice(0, start) + tintCell(line.slice(start, end), colour) + line.slice(end);
    }
    if (line !== editor.lines[i]) {
      if (!changed) editor.pushHistory?.();
      changed = true;
      editor.lines[i] = line;
      editor.lineDirty[i] = true;
    }
    if (scope !== 'Column') break;
  }
  if (!changed) return;
  editor.updateFormatting();
  editor.setSelection({ row, col: tableCells(editor.lines[row])[column]?.end ?? editor.lines[row].length });
  editor.fireChange();
}

function tableMenuEntries(editor, run) {
  if (!tableAt(editor)) return [];
  return ['-', ...['Cell', 'Row', 'Column'].map(scope => ({
    label: `${scope} colour`, icon: 'table',
    submenu: [
      ...Object.entries(HIGHLIGHT_COLOURS).map(([name, c]) => ({
        label: c.label, swatch: c.fill, run: run(() => tintTable(editor, scope, name)),
      })),
      '-',
      { label: 'Reset to automatic', icon: 'erase', run: run(() => tintTable(editor, scope, null)) },
    ],
  }))];
}

let pointer = null;
function trackPointer() {
  if (pointer || typeof document === 'undefined') return;
  pointer = { x: 0, y: 0 };
  document.addEventListener('pointerdown', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.target = e.target; }, true);
}
export function highlightMenuEntries(editor, run = (fn) => fn) {
  const colours = (prefix) => Object.entries(HIGHLIGHT_COLOURS).filter(([name]) => !(prefix === '.' && name === 'yellow')).map(([name, c]) => ({
    label: c.label,
    swatch: prefix ? c.strong : c.fill,
    run: run(() => applyHighlight(editor, prefix ? `${prefix}${name}` : name === 'yellow' ? '' : name)),
  }));
  return [
    {
      label: 'Normal highlight', swatch: HIGHLIGHT_COLOURS.yellow.fill,
      run: run(() => applyHighlight(editor, '')), submenu: colours(''),
    },
    {
      pair: [
        {
          label: 'Underline', short: 'Underline', swatch: HIGHLIGHT_COLOURS.yellow.strong,
          run: run(() => applyHighlight(editor, '_')), submenu: colours('_'),
        },
        { label: 'Text colour', short: 'Text colour', icon: 'text', submenu: colours('.') },
      ],
    },
    ...tableMenuEntries(editor, run),
    '-',
    { label: 'Remove highlight', icon: 'erase', run: run(() => removeHighlight(editor)) },
  ];
}

export function highlightCommand(svgPath = 'm9 4 8 8-5 5-8-8 5-5ZM5 10l-3 6 6-2M2 22h20') {
  trackPointer();
  return {
    name: 'highlight',
    title: 'Highlight: ==text==, =={pink}text==, =={_blue}underline==, =={.red}coloured text==. Tables: highlight the entire cell or use **Blue** / **Azul**',
    innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${svgPath}" style="fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round"/></svg>`,
    action: async (editor) => {
      const button = pointer?.target?.closest?.('.TMCommandButton');
      const box = button?.getBoundingClientRect?.();
      const x = box ? box.left : pointer?.x || 80, y = box ? box.bottom + 4 : pointer?.y || 80;
      const outside = globalThis.getSelection?.()?.anchorNode && editor.e && !editor.e.contains(globalThis.getSelection().anchorNode);
      const focus = outside ? null : editor.getSelection(false);
      const anchor = focus ? editor.getSelection(true) : null;
      const run = (fn) => () => { if (focus) editor.setSelection(focus, anchor); fn(); };
      const { openContextMenu } = await import('./context-menu.js');
      openContextMenu(x, y, highlightMenuEntries(editor, run), { title: 'Highlight' });
    },
  };
}
