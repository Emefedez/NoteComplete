// Markdown lines the editors show as chips: `<!-- page N -->` markers and prefab pictures
// (![alt](data:image/svg+xml…)), with the prefab's menu (Edit…, Copy Markdown, Delete) in the
// editor and the preview. Shared by the Notes panel (notes.js, loaded on first use) and the
// document view's Markdown editor (text-view.js), so neither pulls in the other. Any prefab
// (UML, charts, algorithms, stroke order…) goes in from the editor's toolbar (prefabCommand) or
// its right-click menu, and markdownForOffice turns them into PNG pictures for Euro-Office.
import { paintEditorHighlights, applyHighlight, stripHighlights } from './md-highlight.js';
// Euro-Office's Markdown converter writes raw $…$ TeX as plain text (it never makes an
// Office equation), so LaTeX is rasterised to a PNG here, the same way prefab SVGs are.
const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|(?<!\\)\$(?!\s)([^$\n]+?)(?<![\s\\])\$(?![$\d])/g;
import { paths as iconPaths } from './icons.js';

export const MARKER = /^\s*<!--\s*page\s+(\d+)\s*-->\s*$/;
// A prefab picture on a line of its own: ![alt](data:image/svg+xml…). The URI runs to the line's
// last ")" (older notes have unescaped parentheses inside it), and the alt may hold "]" (older
// glosses such as "[Taiwan pr.]").
const PREFAB_ALT = '((?:[^\\]\\n]|\\](?!\\())*)';
export const PREFAB_LINE = new RegExp(`^\\s*!\\[${PREFAB_ALT}\\]\\((data:image\\/svg\\+xml\\S*)\\)\\s*$`);
// An imported picture on a line of its own (PNG, JPEG, SVG data URI, or a file beside the
// document). Prefabs keep their own detection above so their Edit menu still wins.
export const PICTURE_LINE = new RegExp(`^\\s*!\\[${PREFAB_ALT}\\]\\((.+)\\)\\s*$`);
const pictureSource = (src) => /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i.test(src) || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(src);
export const pictureLine = (line) => {
  const m = String(line || '').match(PICTURE_LINE);
  return m && pictureSource(m[2]) ? m : null;
};
// The same pictures anywhere in a text: the URI ends at a ")" followed by a space or the end.
const prefabPattern = () => new RegExp(`!\\[${PREFAB_ALT}\\]\\((data:image\\/svg\\+xml\\S*?)\\)(?=\\s|$)`, 'g');

// A TinyMDE toolbar button with a 24×24 icon path, running `run(editor)`.
export const toolbarCommand = (name, title, path, run) => ({
  name,
  title,
  innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" style="fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round"/></svg>`,
  action: (editor) => { Promise.resolve(run(editor)).catch((e) => console.warn(`${name}:`, e)); },
});
// "Insert prefab" in the Markdown toolbar (the graph icon, as Insert prefab everywhere else): `insert(editor)` opens the picker and pastes.
export const prefabCommand = (insert) => toolbarCommand('prefab', 'Insert prefab: UML diagram, chart, algorithm, stroke order… (also on right-click)', iconPaths.graph, insert);

// A Markdown table to start from (the picker's Table card: Markdown has its own tables).
export const MARKDOWN_TABLE = '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |';

// The Markdown for what the picker chose ({ spec } or { kind: "table" }, figures.js
// chooseFigureSpec): a block on lines of its own, or '' when nothing could be drawn.
export async function prefabMarkdown(chosen) {
  if (!chosen) return '';
  if (chosen.kind === 'table') return `\n\n${MARKDOWN_TABLE}\n`;
  if (!chosen.spec) return '';
  const { markdownPrefabBlockForSpec } = await import('./chinese/zh-menu.js');
  const line = await markdownPrefabBlockForSpec(chosen.spec);
  return line ? `\n\n${line}\n` : '';
}

// Picks a prefab (`choose`, figures.js chooseFigureSpec) and pastes it into a TinyMDE `editor`
// where its caret was (the picker takes the focus). Resolves true when one went in.
// `place`: { row, col } to paste at instead (a right-click's place).
export async function insertPrefabInto(editor, choose, after = () => {}, place = null) {
  if (!editor || !choose) return false;
  const at = place || editor.getSelection(false), anchor = place || editor.getSelection(true) || at;
  let block = await prefabMarkdown(await choose());
  if (!block) return false;
  // After the line the caret (or the end of the selection) is on: a paragraph is not split.
  const end = at && anchor && (anchor.row > at.row || (anchor.row === at.row && anchor.col > at.col)) ? anchor : at;
  if (!end) { editor.paste(block); after(); return true; }
  const lines = String(editor.getContent?.() ?? '').split('\n'), line = lines[end.row] ?? '';
  // On an empty line: a blank line before it only when the line above has text.
  if (!line.trim()) block = block.replace(/^\n+/, end.row > 0 && lines[end.row - 1].trim() ? '\n' : '');
  // A blank line already follows: no second one.
  if (end.row + 1 < lines.length && !lines[end.row + 1].trim()) block = block.replace(/\n+$/, '');
  const spot = { row: end.row, col: line.length };
  editor.paste(block, spot, spot);
  after();
  return true;
}

// One formula as a white-background PNG data URI. MathML is drawn by the browser inside an
// SVG foreignObject; KaTeX's own CSS/fonts are not needed for this. Bad TeX keeps its source.
export async function latexToPng(tex, display = false, { scale = 3, fontSize = 20 } = {}) {
  const { loadKatex } = await import('./rich-text.js');
  const katex = await loadKatex();
  const mathml = katex.renderToString(tex, { displayMode: display, throwOnError: true, output: 'mathml' });
  const style = `background:#fff;color:#000;font:${fontSize}px/1.25 serif;padding:4px;white-space:nowrap`;
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;left:-100000px;top:0;${style}`;
  probe.innerHTML = mathml;
  document.body.append(probe);
  const rect = probe.getBoundingClientRect();
  const w = Math.max(24, Math.ceil(rect.width) + 10), h = Math.max(20, Math.ceil(rect.height) + 10);
  probe.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
    + `<foreignObject x="0" y="0" width="${w}" height="${h}">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" style="${style}">${mathml}</div>`
    + `</foreignObject></svg>`;
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(Error('LaTeX rasterization failed'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

// $…$ follows Pandoc's rule: the opening $ has no space after it, the closing one no space
// before it and no digit after it. So `$1\;bit$` and `$1$` are formulas but "$5 and $6" is
// money. (Refusing every formula that starts with a digit used to shift the pairing of all the
// $ after it, and the text between two formulas was drawn as one.)

// ==highlights== (Euro-Office's converter does not know them: they stayed as literal "=="),
// taken off outside code and pictures.
export function stripHighlightsForOffice(md) {
  const parts = String(md || '').split(/(```[\s\S]*?```|`[^`\n]+`|!\[[^\]\n]*\]\([^)\n]*\))/g);
  for (let i = 0; i < parts.length; i += 2) parts[i] = stripHighlights(parts[i]);
  return parts.join('');
}

// Markdown maths → PNG pictures. Code, prices ($5), escaped dollars and broken TeX stay as
// they were; every distinct formula is drawn only once.
export async function markdownMathForOffice(md, rasterize = latexToPng) {
  const parts = String(md || '').split(/(```[\s\S]*?```|`[^`\n]+`|!\[[^\]\n]*\]\([^)\n]*\))/g);
  const cache = new Map();
  async function rewrite(segment) {
    const found = [...segment.matchAll(MATH_PATTERN)];
    if (!found.length) return segment;
    const info = found.map((m) => {
      const tex = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
      const display = m[1] != null || m[2] != null;
      return { m, tex, display, key: `${display ? 'd' : 'i'}:${tex}` };
    }).filter((x) => x.tex);
    for (const x of info) if (!cache.has(x.key)) cache.set(x.key, await Promise.resolve(rasterize(x.tex, x.display)).catch(() => null));
    let out = '', last = 0;
    for (const x of info) {
      const png = cache.get(x.key);
      if (!png) continue;
      out += `${segment.slice(last, x.m.index)}![${x.tex.replace(/[[\]\n\r]/g, ' ')}](${png})`;
      last = x.m.index + x.m[0].length;
    }
    return out + segment.slice(last);
  }
  for (let i = 0; i < parts.length; i += 2) parts[i] = await rewrite(parts[i]);
  return parts.join('');
}

// Markdown for Euro-Office: each prefab picture (an SVG data URI, which its converter does not
// draw) becomes a PNG data URI of the same figure, so the converted document shows it. The
// prefab's spec is carried in the Markdown alt text as `notecomplete-prefab:<json>` so
// Euro-Office keeps it in the image's description and right-click → Edit prefab… can reopen it.
// `rasterize(svgDataUri)` resolves to a PNG data URI or null (that picture then stays as it was).
// The same figure is drawn once.
export async function markdownForOffice(md, rasterize, { embedSpec = false, math = true, latexRasterizer = null } = {}) {
  let text = stripHighlightsForOffice(md);
  if (math) text = await markdownMathForOffice(text, latexRasterizer || undefined);
  const found = [...text.matchAll(prefabPattern())];
  if (!found.length) return text;
  const { extractPrefabSpecFromDataUri } = embedSpec ? await import('./chinese/zh-menu.js') : {};
  const pngs = new Map();
  for (const m of found) if (!pngs.has(m[2])) pngs.set(m[2], await rasterize(m[2]).catch(() => null));
  let out = '', last = 0;
  for (const m of found) {
    const png = pngs.get(m[2]);
    if (!png) continue;
    const spec = embedSpec ? extractPrefabSpecFromDataUri(m[2], m[1]) : null;
    const alt = spec ? `notecomplete-prefab:${JSON.stringify(spec).replace(/[\[\]\n\r]/g, (c) => (c === '[' ? '\\u005b' : c === ']' ? '\\u005d' : ' '))}` : m[1];
    out += `${text.slice(last, m.index)}![${alt}](${png})`;
    last = m.index + m[0].length;
  }
  return out + text.slice(last);
}

// The size an SVG data URI says it is (width/height, else its viewBox), or null.
export function svgUriSize(uri) {
  const raw = String(uri || ''), comma = raw.indexOf(',');
  let svg = raw.slice(comma + 1);
  try { svg = /;base64/i.test(raw.slice(0, comma)) ? atob(svg) : decodeURIComponent(svg); } catch { /* As written. */ }
  const head = svg.match(/<svg\b[^>]*>/)?.[0] || '';
  const num = (name) => Number(head.match(new RegExp(`\\s${name}="([\\d.]+)(?:px)?"`))?.[1]) || 0;
  const [w, h] = [num('width'), num('height')];
  if (w && h) return [w, h];
  const box = head.match(/viewBox="[\d.\s-]*?([\d.]+)[\s,]+([\d.]+)"/);
  return box ? [Number(box[1]), Number(box[2])] : null;
}

// An SVG data URI drawn as a PNG data URI, `scale` times its size (sharp when printed), white
// behind it (Word documents are white; a transparent figure would vanish in a dark theme).
export async function svgUriToPng(uri, { scale = 2, maxSide = 4096 } = {}) {
  const { imageReady } = await import('./image-ready.js');
  const img = new Image();
  await imageReady(img, uri);
  let { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) [w, h] = svgUriSize(uri) || [400, 300];
  const k = Math.min(scale, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export function decorateTinyMdeLines(root) {
  if (!root) return;
  // ==highlights== in their colours (md-highlight.js).
  paintEditorHighlights(root);
  for (const line of root.children || []) {
    const raw = line.textContent || '';
    const page = raw.match(MARKER)?.[1];
    if (page) line.dataset.page = page;
    else delete line.dataset.page;
    const prefab = raw.match(PREFAB_LINE);
    if (prefab) {
      line.dataset.prefab = (prefab[1] || 'Prefab').trim() || 'Prefab';
      // The handle is an EMPTY button: TinyMDE copies line textContent back into the Markdown
      // on every input, so a "⋯" text node here would end up in the saved note.
      if (!line.querySelector?.(':scope > .md-prefab-more') && line.ownerDocument?.createElement) {
        const more = line.ownerDocument.createElement('button');
        more.type = 'button';
        more.className = 'md-prefab-more';
        more.contentEditable = 'false';
        more.tabIndex = -1;
        more.setAttribute('aria-label', 'Prefab menu');
        more.setAttribute('aria-haspopup', 'menu');
        line.append(more);
      }
    } else {
      delete line.dataset.prefab;
      const picture = pictureLine(raw);
      if (picture) line.dataset.picture = (picture[1] || 'Picture').trim() || 'Picture';
      else delete line.dataset.picture;
      if (!picture) line.querySelector?.(':scope > .md-prefab-more')?.remove();
      else if (!line.querySelector?.(':scope > .md-prefab-more') && line.ownerDocument?.createElement) {
        const more = line.ownerDocument.createElement('button');
        more.type = 'button';
        more.className = 'md-prefab-more';
        more.contentEditable = 'false';
        more.tabIndex = -1;
        more.setAttribute('aria-label', 'Picture menu');
        more.setAttribute('aria-haspopup', 'menu');
        line.append(more);
      }
    }
  }
}

export function attachMarkdownPrefabContextMenu({
  editorContainer,
  previewContainer,
  getText,
  setText,
  editPrefab = null,
  // The TinyMDE editor while it is open, and the picker (figures.js chooseFigureSpec): with
  // both, a right-click in the text offers Insert prefab… there.
  getEditor = null,
  choosePrefab = null,
  afterInsert = () => {},
  extraEntries = () => [],
}) {
  const findPrefabMatches = (md) => {
    const out = [];
    const re = prefabPattern();
    let m;
    while ((m = re.exec(md))) {
      out.push({ full: m[0], alt: m[1], uri: m[2], index: m.index });
    }
    return out;
  };
  const openEditorFor = async ({ alt, uri, replaceLine }) => {
    if (!editPrefab) return false;
    const { extractPrefabSpecFromDataUri, markdownPrefabBlockForSpec } = await import('./chinese/zh-menu.js');
    const spec = extractPrefabSpecFromDataUri(uri, alt);
    if (!spec) return false;
    const updated = await editPrefab(spec);
    if (!updated) return true;
    const nextBlock = await markdownPrefabBlockForSpec(updated);
    if (nextBlock) replaceLine(nextBlock);
    return true;
  };
  const openMenuFor = async (event, { alt, uri, replaceLine, removeLine, path = '', picture = false }) => {
    event.preventDefault();
    event.stopPropagation();
    const { openContextMenu } = await import('./context-menu.js');
    const { extractPrefabSpecFromDataUri } = await import('./chinese/zh-menu.js');
    const spec = extractPrefabSpecFromDataUri(uri, alt);
    const label = (alt || 'Prefab').trim() || 'Prefab';
    const fullLine = `![${alt}](${uri})`;
    openContextMenu(event.clientX, event.clientY, [
      spec && editPrefab && {
        label: `Edit ${label.length > 32 ? `${label.slice(0, 32)}…` : label}…`,
        icon: 'draw',
        run: () => openEditorFor({ alt, uri, replaceLine }),
      },
      {
        label: 'Zoom / explore image',
        icon: 'image',
        run: () => import('./image-viewer.js').then((m) => m.openImagePreview(uri, alt, { path, name: alt })),
      },
      {
        label: 'Copy Markdown',
        icon: 'copy',
        key: 'Ctrl C',
        run: () => navigator.clipboard?.writeText(fullLine),
      },
      '-',
      {
        label: picture ? 'Delete picture' : 'Delete prefab',
        icon: 'trash',
        danger: true,
        run: () => removeLine(),
      },
    ].filter(Boolean), { title: label.length > 42 ? `${label.slice(0, 42)}…` : label });
  };
  if (editorContainer && getEditor && choosePrefab) {
    // Right-click in the text (not on a prefab, a selection or Chinese, which have their own
    // menus): Insert prefab… at that place, and Paste (the browser's menu is not shown).
    editorContainer.addEventListener('contextmenu', (event) => {
      if (event.defaultPrevented || event.shiftKey || event.target.closest?.(':is([data-prefab], [data-picture])')) return;
      const root = editorContainer.querySelector('.TinyMDE');
      if (!root?.contains(event.target)) return;
      const sel = getSelection();
      if (sel && !sel.isCollapsed && root.contains(sel.anchorNode)) return;
      const hit = document.caretRangeFromPoint?.(event.clientX, event.clientY);
      const node = hit?.startContainer;
      if (node?.nodeType === 3) {
        const around = node.data.slice(Math.max(0, hit.startOffset - 1), hit.startOffset + 1);
        if (/\p{Script=Han}/u.test(around)) return;
      }
      const editor = getEditor();
      if (!editor) return;
      event.preventDefault();
      if (hit && root.contains(node)) { sel?.removeAllRanges(); sel?.addRange(hit); }
      const place = editor.getSelection(false);
      const { clientX: x, clientY: y } = event;
      // Underline / highlight the word under the pointer (or the current selection) from the
      // same pop-up menu, so formatting is available without reaching for the format bar.
      const mark = (tag) => {
        const focus = editor.getSelection(false), anchor = editor.getSelection(true);
        if (!focus) return;
        let { row } = focus, start, end;
        if (anchor && (anchor.row !== row || anchor.col !== focus.col)) {
          start = Math.min(anchor.col, focus.col); end = Math.max(anchor.col, focus.col);
        } else {
          const line = editor.lines?.[row] || '';
          const word = /[\p{L}\p{N}_]/u;
          start = focus.col; end = focus.col;
          while (start > 0 && word.test(line[start - 1])) start--;
          while (end < line.length && word.test(line[end])) end++;
          if (start === end) return;
          editor.setSelection({ row, col: end }, { row, col: start });
        }
        applyHighlight(editor, tag);
      };
      import('./context-menu.js').then(({ openContextMenu }) => openContextMenu(x, y, [
        { label: 'Insert prefab…', icon: 'graph', run: () => insertPrefabInto(editor, choosePrefab, afterInsert, place) },
        { label: 'Underline', icon: 'highlight', run: () => mark('_') },
        { label: 'Normal highlight', icon: 'highlight', run: () => mark('') },
        ...extraEntries(),
        '-',
        navigator.clipboard?.readText && { label: 'Paste', key: 'Ctrl V', run: async () => { const t = await navigator.clipboard.readText().catch(() => ''); if (t) { if (place) editor.paste(t, place, place); else editor.paste(t); } } },
      ].filter(Boolean), { title: 'Markdown' }));
    });
  }
  if (editorContainer) {
    // A prefab line is one pill: the caret never edits its data. Typing or Enter on it goes to a
    // new line after it, Backspace or Delete removes the whole picture (Ctrl Z brings it back),
    // and a double-click opens its menu (Edit…, Copy Markdown, Delete).
    const pillAt = () => {
      const sel = getSelection();
      const node = sel?.anchorNode;
      const line = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.(':is([data-prefab], [data-picture])');
      return line && editorContainer.contains(line) ? line : null;
    };
    const lineIndex = (line) => [...(editorContainer.querySelector('.TinyMDE')?.children || [])].indexOf(line);
    const targetAt = (idx) => {
      const lines = String(getText() || '').split('\n'), line = lines[idx] || '';
      const m = line.match(PREFAB_LINE) || pictureLine(line);
      if (!m) return null;
      return {
        alt: m[1], uri: m[2], picture: !PREFAB_LINE.test(line),
        replaceLine: (nextLine) => { if (idx < lines.length) { lines[idx] = nextLine; setText(lines.join('\n')); } },
        removeLine: () => { if (idx < lines.length) { lines.splice(idx, 1); setText(lines.join('\n')); } },
      };
    };
    const removeAt = (idx) => {
      const cur = String(getText() || '').split('\n');
      if (idx < 0 || idx >= cur.length || !PREFAB_LINE.test(cur[idx])) return;
      cur.splice(idx, 1);
      setText(cur.join('\n'));
    };
    const caretToEnd = (line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      range.collapse(false);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    };
    let marked = null;
    const markPill = () => {
      const line = pillAt();
      if (line === marked) return;
      marked?.classList.remove('prefab-caret');
      marked = line;
      line?.classList.add('prefab-caret');
    };
    document.addEventListener('selectionchange', markPill);
    editorContainer.addEventListener('beforeinput', (event) => {
      const line = pillAt();
      if (!line) return;
      const type = event.inputType || '';
      const sel = getSelection();
      const atEnd = sel.isCollapsed && (() => { const r = document.createRange(); r.selectNodeContents(line); r.setStart(sel.anchorNode, sel.anchorOffset); return r.toString() === ''; })();
      if (type === 'insertParagraph' && atEnd) return;
      event.preventDefault();
      if (type.startsWith('delete')) { removeAt(lineIndex(line)); return; }
      if (type.startsWith('history')) return;
      // Text, a paste or Enter in the middle: on a new line after the picture, the caret after it.
      const data = type === 'insertParagraph' ? '' : (event.data ?? event.dataTransfer?.getData('text/plain') ?? '');
      const idx = lineIndex(line), cur = String(getText() || '').split('\n');
      if (idx < 0 || idx >= cur.length) return;
      cur.splice(idx + 1, 0, data);
      setText(cur.join('\n'));
      const next = editorContainer.querySelector('.TinyMDE')?.children[idx + 1];
      if (next) caretToEnd(next);
    }, true);
    // The pill's ⋯ opens the same menu as right-click, without moving the caret or injecting
    // any text into the Markdown line.
    editorContainer.addEventListener('pointerdown', (event) => {
      if (event.target.closest?.('.md-prefab-more')) event.preventDefault();
    }, true);
    editorContainer.addEventListener('click', (event) => {
      const btn = event.target.closest?.('.md-prefab-more');
      if (!btn) return;
      const chip = btn.closest(':is([data-prefab], [data-picture])');
      const root = editorContainer.querySelector('.TinyMDE');
      const idx = chip && root ? [...root.children].indexOf(chip) : -1;
      const target = idx < 0 ? null : targetAt(idx);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      const r = btn.getBoundingClientRect();
      openMenuFor({ clientX: r.right, clientY: r.bottom, preventDefault() {}, stopPropagation() {} }, target);
    });
    editorContainer.addEventListener('dblclick', (event) => {
      const chip = event.target.closest?.(':is([data-prefab], [data-picture])');
      if (!chip || event.target.closest?.('.md-prefab-more')) return;
      const root = editorContainer.querySelector('.TinyMDE');
      const idx = root ? [...root.children].indexOf(chip) : -1;
      const target = idx < 0 ? null : targetAt(idx);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      if (target.picture) import('./image-viewer.js').then((m) => m.openImagePreview(target.uri, target.alt, { name: target.alt }));
      else if (editPrefab) openEditorFor(target);
    });
    editorContainer.addEventListener('contextmenu', (event) => {
      const chip = event.target.closest?.(':is([data-prefab], [data-picture])');
      if (!chip) return;
      const root = editorContainer.querySelector('.TinyMDE');
      if (!root) return;
      const idx = [...root.children].indexOf(chip);
      if (idx < 0) return;
      const target = targetAt(idx);
      if (!target) return;
      openMenuFor(event, target);
    });
  }
  if (previewContainer) {
    const previewTarget = (event) => {
      const img = event.target.closest?.('img[src^="data:image/svg+xml"]');
      if (!img) return null;
      const src = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || 'Prefab';
      const allImgs = [...previewContainer.querySelectorAll('img[src^="data:image/svg+xml"]')];
      const occurrence = allImgs.indexOf(img);
      const replaceOccurrence = (replacement) => {
        const md = String(getText() || '');
        const matches = findPrefabMatches(md);
        const hit = matches.find((x, i) => (occurrence >= 0 && i === occurrence) || x.uri === src) || matches[0];
        if (!hit) return;
        const before = md.slice(0, hit.index);
        const after = md.slice(hit.index + hit.full.length);
        const nextMd = replacement === null
          ? `${before.replace(/\n?$/, '')}${after.replace(/^\n?/, '\n')}`
          : `${before}${replacement}${after}`;
        setText(nextMd);
      };
      return { alt, uri: src, replaceLine: (nextLine) => replaceOccurrence(nextLine), removeLine: () => replaceOccurrence(null) };
    };
    // Clicking a picture opens the zoom/pan viewer; dblclick still edits prefabs.
    previewContainer.addEventListener('click', (event) => {
      const img = event.target.closest?.('img');
      if (!img || img.closest?.('a')) return;
      const src = img.getAttribute('src') || '';
      if (!src) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      import('./image-viewer.js').then((m) => m.openImagePreview(src, img.alt || '', { path: img.dataset.file || '', name: img.alt || 'image' }));
    });
    previewContainer.addEventListener('dblclick', (event) => {
      if (!editPrefab) return;
      const target = previewTarget(event);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      openEditorFor(target);
    });
    previewContainer.addEventListener('contextmenu', (event) => {
      const target = previewTarget(event);
      if (!target) return;
      openMenuFor(event, target);
    });
  }
}

