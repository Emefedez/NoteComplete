import { renderMarkdown } from './rich-text.js';
import { svgUriSize, svgUriToPng } from './markdown-prefab.js';
import { buildMarkdownOdt } from './markdown-odt-package.js';
import { xmlEscape } from './odt-export.js';
import { highlightStyle } from './md-highlight.js';

const imageExtensions = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif',
  'image/webp': 'webp', 'image/avif': 'avif', 'image/svg+xml': 'svg',
};
const escape = (text) => xmlEscape(String(text ?? '').replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, ''));
const paragraph = (content, style = 'Body') => `<text:p text:style-name="${style}">${content}</text:p>`;
const textStyles = { B: 'Bold', STRONG: 'Bold', I: 'Italic', EM: 'Italic', DEL: 'Strike', S: 'Strike', U: 'Underline', CODE: 'Code', SUB: 'Subscript', SUP: 'Superscript', MARK: 'Highlight' };
const formatted = (content, style) => `<text:span text:style-name="${style}">${content}</text:span>`;
const point = (n) => `${n.toFixed(2)}pt`;
const preserveSpaces = (text) => escape(text).replace(/\t/g, '<text:tab/>').replace(/ {2,}/g, (s) => `<text:s text:c="${s.length}"/>`);
const blockTags = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'UL', 'OL', 'TABLE', 'PRE', 'BLOCKQUOTE', 'HR', 'FIGURE', 'FIGCAPTION']);
const skipTags = new Set(['SCRIPT', 'STYLE', 'BUTTON', 'INPUT', 'RT', 'RP', 'SVG']);
const isBlock = (node) => blockTags.has(node.tagName) || /^H[1-6]$/.test(node.tagName || '') || node.classList?.contains('math-display');

function frame(style, width, height, content) {
  return `<draw:frame draw:style-name="${style}" text:anchor-type="as-char" svg:width="${point(width)}" svg:height="${point(height)}">${content}</draw:frame>`;
}
const embed = (tag, path) => `<draw:${tag} xlink:href="${escape(path)}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>`;

function writerMathMl(math, serializer) {
  math.removeAttribute('style');
  for (const token of math.querySelectorAll('mo, mi, mn, mtext')) {
    if (token.children.length) token.replaceWith(...token.childNodes);
  }
  return serializer.serializeToString(math);
}

async function pictureFrom(img, name) {
  const src = img.getAttribute('src') || '';
  if (!/^(?:blob:|data:image\/|https:|notecomplete:|file:)/i.test(src)) return null;
  let blob, dimensions, description;
  if (/^data:image\/svg\+xml[;,]/i.test(src)) {
    dimensions = svgUriSize(src);
    const png = await svgUriToPng(src, { scale: 1.5 });
    if (!png) return null;
    blob = await (await fetch(png)).blob();
    const { extractPrefabSpecFromDataUri } = await import('./chinese/zh-menu.js');
    const spec = extractPrefabSpecFromDataUri(src, img.getAttribute('alt') || '');
    if (spec) description = `notecomplete-prefab:${JSON.stringify(spec)}`;
  } else {
    const response = await fetch(src);
    if (!response.ok) return null;
    blob = await response.blob();
    if (blob.type.split(';')[0] === 'image/svg+xml') {
      const svgText = await blob.text();
      const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
      dimensions = svgUriSize(dataUri);
      const png = await svgUriToPng(dataUri, { scale: 1.5 });
      if (png) blob = await (await fetch(png)).blob();
    }
  }
  const mime = blob.type.split(';')[0];
  const extension = imageExtensions[mime];
  if (!extension) return null;
  if (!dimensions) {
    const url = URL.createObjectURL(blob);
    try {
      const probe = new Image();
      probe.src = url;
      await probe.decode();
      dimensions = [probe.naturalWidth, probe.naturalHeight];
    } finally { URL.revokeObjectURL(url); }
  }
  const [width, height] = dimensions;
  if (!width || !height) return null;
  const scale = Math.min(0.75, 450 / width, 460 / height);
  return { name: `Pictures/${name}.${extension}`, mime, bytes: new Uint8Array(await blob.arrayBuffer()), width: width * scale, height: height * scale, description };
}

function tableXml(node, flow, nextTableIndex, colStyleFor) {
  const rows = [...node.rows];
  const occupied = [];
  let columns = 0;
  const bodies = rows.map((row, y) => {
    const active = occupied.slice();
    let x = 0, cells = '';
    const isHeaderRow = row.parentElement?.tagName === 'THEAD'
      || (y === 0 && row.cells.length > 0 && [...row.cells].every((c) => c.tagName === 'TH'));
    for (const cell of row.cells) {
      while (active[x] > y) {
        cells += '<table:covered-table-cell/>';
        x++;
      }
      const cols = Math.max(1, cell.colSpan), lines = Math.max(1, Math.min(cell.rowSpan || rows.length - y, rows.length - y));
      const header = cell.tagName === 'TH';
      const span = (cols > 1 ? ` table:number-columns-spanned="${cols}"` : '') + (lines > 1 ? ` table:number-rows-spanned="${lines}"` : '');
      cells += `<table:table-cell table:style-name="${header ? 'HeaderCell' : 'Cell'}"${span} office:value-type="string">${flow(cell.childNodes, header ? 'TableHeader' : 'TableBody') || paragraph('', header ? 'TableHeader' : 'TableBody')}</table:table-cell>`;
      for (let i = 0; i < cols; i++) occupied[x + i] = y + lines;
      cells += '<table:covered-table-cell/>'.repeat(cols - 1);
      x += cols;
    }
    while (active[x] > y) {
      cells += '<table:covered-table-cell/>';
      x++;
    }
    columns = Math.max(columns, x);
    return { cells, x, isHeaderRow };
  });
  if (!columns) return '';
  const colStyle = colStyleFor(columns);
  const toRowXml = ({ cells, x }) =>
    `<table:table-row table:style-name="TableRow">${cells}${'<table:table-cell table:style-name="Cell"><text:p text:style-name="TableBody"/></table:table-cell>'.repeat(columns - x)}</table:table-row>`;
  const headerRows = [];
  let bodyStart = 0;
  while (bodyStart < bodies.length && bodies[bodyStart].isHeaderRow) {
    headerRows.push(toRowXml(bodies[bodyStart]));
    bodyStart++;
  }
  const bodyRows = bodies.slice(bodyStart).map(toRowXml);
  const theadXml = headerRows.length ? `<table:table-header-rows>${headerRows.join('')}</table:table-header-rows>` : '';
  const colDefs = `<table:table-column table:style-name="${colStyle}" table:number-columns-repeated="${columns}"/>`;
  return `<table:table table:name="Table${nextTableIndex()}" table:style-name="Table">${colDefs}${theadXml}${bodyRows.join('')}</table:table>`;
}

export async function markdownOdt({ title, documentText, notesText = '', toHtml, imageUrl = null, doc = document }) {
  const host = doc.createElement('div'), content = doc.createElement('div'), notes = doc.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;visibility:hidden;pointer-events:none;color-scheme:light;font:14.667px serif';
  const options = { katexOutput: 'mathml', decorateCodeAndRuby: false };
  await renderMarkdown(content, documentText, toHtml, { ...options, document: true, imageUrl });
  if (notesText.trim()) await renderMarkdown(notes, notesText, toHtml, options);

  const formulaByNode = new WeakMap(), formulas = [];
  const serializer = new XMLSerializer();
  const mathNodes = [...content.querySelectorAll('.math'), ...notes.querySelectorAll('.math')].flatMap(node => {
    const math = node.querySelector('math')?.cloneNode(true);
    if (!math) return [];
    math.style.display = 'inline-block';
    math.style.width = 'max-content';
    host.append(math);
    return [[node, math]];
  });
  if (mathNodes.length) {
    doc.body.append(host);
    let sizes;
    try { sizes = mathNodes.map(([, math]) => math.getBoundingClientRect()); }
    finally { host.remove(); }
    for (const [i, [node, math]] of mathNodes.entries()) {
      const { width, height } = sizes[i];
      const name = `Formula-${formulas.length + 1}`;
      formulaByNode.set(node, frame('Formula', Math.min(450, Math.max(11, width * 0.75 + 4)), Math.min(200, Math.max(13, height * 0.75 + 3)), embed('object', `./${name}`)));
      formulas.push({ name, mathMl: writerMathMl(math, serializer) });
    }
  }

  const pictures = [];
  const pictureNodes = new WeakMap();
  const sources = [...content.querySelectorAll('img'), ...notes.querySelectorAll('img')];
  const images = await Promise.all(sources.map((img, i) => pictureFrom(img, `image-${i + 1}`).catch(() => null)));
  for (const [i, image] of images.entries()) {
    if (!image) continue;
    pictures.push(image);
    pictureNodes.set(sources[i], image);
  }

  const markStyles = new Map();
  const tableColStyles = new Map();
  let tableCount = 0;
  const nextTableIndex = () => ++tableCount;
  function colStyleFor(columns) {
    const key = Math.max(1, columns);
    if (!tableColStyles.has(key)) {
      const cm = (17 / key).toFixed(3);
      const rel = Math.max(1, Math.round(65535 / key));
      tableColStyles.set(key, {
        name: `TableCol${key}`,
        xml: `<style:style style:name="TableCol${key}" style:family="table-column"><style:table-column-properties style:column-width="${cm}cm" style:rel-column-width="${rel}*"/></style:style>`,
      });
    }
    return tableColStyles.get(key).name;
  }
  function markStyle(tag) {
    const { colour, strong, underline, text } = highlightStyle(tag);
    const properties = underline
      ? `style:text-underline-style="solid" style:text-underline-type="single" style:text-underline-color="${strong}"`
      : text ? `fo:color="${strong}"` : `fo:background-color="${colour}"`;
    if (!markStyles.has(properties)) markStyles.set(properties, `Mark${markStyles.size + 1}`);
    return markStyles.get(properties);
  }

  function inline(node) {
    if (node.nodeType === 3) return escape(node.data.replace(/[\t\n\r ]+/g, ' '));
    if (skipTags.has(node.tagName)) return '';
    if (node.tagName === 'BR') return '<text:line-break/>';
    if (node.classList?.contains('math')) return formulaByNode.get(node) || escape(node.dataset.tex || node.textContent);
    if (node.tagName === 'IMG') {
      const pic = pictureNodes.get(node), alt = node.getAttribute('alt') || 'Image';
      if (!pic) return escape(alt);
      return frame('Picture', pic.width, pic.height, embed('image', pic.name) + `<svg:desc>${escape(pic.description || alt)}</svg:desc>`);
    }
    const inner = [...node.childNodes].map(inline).join('');
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      return /^(https?:|mailto:|#)/i.test(href) ? `<text:a xlink:type="simple" xlink:href="${escape(href)}">${inner}</text:a>` : inner;
    }
    if (node.tagName === 'MARK') return formatted(inner, markStyle(node.getAttribute('data-hl')));
    return textStyles[node.tagName] ? formatted(inner, textStyles[node.tagName]) : inner;
  }

  function block(node, style) {
    if (node.classList?.contains('math-display')) return paragraph(inline(node), 'FormulaBlock');
    if (/^H[1-6]$/.test(node.tagName)) {
      const level = Number(node.tagName[1]);
      return `<text:h text:style-name="Heading${level}" text:outline-level="${level}">${inline(node)}</text:h>`;
    }
    if (node.tagName === 'UL' || node.tagName === 'OL') {
      const items = [...node.children].filter((item) => item.tagName === 'LI').map((item, index) => {
        const start = node.tagName === 'OL' && index === 0 && node.start !== 1 ? ` text:start-value="${node.start}"` : '';
        return `<text:list-item${start}>${flow(item.childNodes) || paragraph('')}</text:list-item>`;
      }).join('');
      return `<text:list text:style-name="${node.tagName === 'OL' ? 'Number' : 'Bullet'}">${items}</text:list>`;
    }
    if (node.tagName === 'TABLE') return tableXml(node, flow, nextTableIndex, colStyleFor);
    if (node.tagName === 'HR') return paragraph('', 'Rule');
    if (node.tagName === 'PRE') {
      const code = node.querySelector('code') || node;
      return paragraph(preserveSpaces(code.textContent.replace(/\n$/, '')).replace(/\r?\n/g, '<text:line-break/>'), 'CodeBlock');
    }
    return flow(node.childNodes, node.tagName === 'BLOCKQUOTE' ? 'Quote' : style);
  }

  function flow(nodes, style = 'Body') {
    let output = '', run = '';
    const flush = () => {
      if (run.trim()) output += paragraph(run.trim(), style);
      run = '';
    };
    for (const node of nodes) {
      if (isBlock(node)) { flush(); output += block(node, style); }
      else if (node.nodeType === 1 || node.nodeType === 3) run += inline(node);
    }
    flush();
    return output;
  }

  const notesXml = flow(notes.childNodes);
  const bodyXml = flow(content.childNodes) + (notesXml ? '<text:h text:style-name="Heading1" text:outline-level="1">Notes</text:h>' + notesXml : '');
  const automaticStyles = [...tableColStyles.values()].map((entry) => entry.xml).join('')
    + [...markStyles].map(([properties, name]) =>
      `<style:style style:name="${name}" style:family="text"><style:text-properties ${properties}/></style:style>`).join('');
  return buildMarkdownOdt({ title, bodyXml, pictures, formulas, automaticStyles });
}
