// The flowing Writer document produced by the Markdown exporter.
import { xmlEscape } from './odt-export.js';
import { zipFiles } from './zip.js';

export const MARKDOWN_ODT_MIME = 'application/vnd.oasis.opendocument.text';
const FORMULA_MIME = 'application/vnd.oasis.opendocument.formula';
const encode = new TextEncoder();
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const namespaces = [
  ['office', 'office'], ['style', 'style'], ['text', 'text'], ['table', 'table'],
  ['draw', 'drawing'], ['fo', 'xsl-fo-compatible'], ['svg', 'svg-compatible'],
].map(([prefix, name]) => `xmlns:${prefix}="urn:oasis:names:tc:opendocument:xmlns:${name}:1.0"`).join(' ')
  + ' xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.3"';

const xmlFile = (name, value) => ({ name, bytes: encode.encode(XML + value), mime: 'text/xml' });
const documentXml = (kind, body) => `<office:document-${kind} ${namespaces}>${body}</office:document-${kind}>`;
const style = (name, family, properties, attributes = '') =>
  `<style:style style:name="${name}" style:family="${family}"${attributes}>${properties}</style:style>`;
const props = (kind, attributes) => `<style:${kind}-properties ${attributes}/>`;
const para = (name, layout, font = '') => style(name, 'paragraph',
  props('paragraph', layout) + (font ? props('text', font) : ''), ' style:parent-style-name="Body"');
const mono = 'fo:font-family="Liberation Mono"';

function listStyle(name, numbered) {
  const levels = Array.from({ length: 10 }, (_, index) => {
    const level = index + 1;
    const kind = numbered ? 'number' : 'bullet';
    const marker = numbered ? 'style:num-format="1" style:num-suffix="."' : `text:bullet-char="${['•', '◦', '▪'][index % 3]}"`;
    return `<text:list-level-style-${kind} text:level="${level}" ${marker}>
      <style:list-level-properties text:space-before="${(index * 0.6).toFixed(1)}cm" text:min-label-width="0.6cm"/>
    </text:list-level-style-${kind}>`;
  });
  return `<text:list-style style:name="${name}">${levels.join('')}</text:list-style>`;
}

const paragraphStyles = [
  style('Body', 'paragraph', props('paragraph', 'fo:margin-top="0cm" fo:margin-bottom="0.18cm"')),
  ...[22, 18, 15, 13, 12, 11].map((size, index) => style(`Heading${index + 1}`, 'paragraph',
    props('paragraph', 'fo:margin-top="0.45cm" fo:margin-bottom="0.13cm" fo:keep-with-next="always"')
    + props('text', `fo:font-weight="bold" fo:font-size="${size}pt"`),
    ` style:parent-style-name="Body" style:default-outline-level="${index + 1}"`)),
  para('Quote', 'fo:margin-left="0.5cm" fo:border-left="0.03cm solid #929aa5" fo:padding-left="0.2cm"'),
  para('CodeBlock', 'fo:background-color="#f2f4f6" fo:padding="0.16cm"', `${mono} fo:font-size="10pt"`),
  para('Rule', 'fo:border-bottom="0.02cm solid #929aa5" fo:margin-top="0.05cm" fo:margin-bottom="0.2cm" fo:line-height="3pt"'),
  para('FormulaBlock', 'fo:text-align="center" fo:margin-top="0.2cm" fo:margin-bottom="0.25cm"'),
  para('TableBody', 'fo:margin-top="0cm" fo:margin-bottom="0cm"'),
  para('TableHeader', 'fo:margin-top="0cm" fo:margin-bottom="0cm"', 'fo:font-weight="bold"'),
];

const inlineStyles = Object.entries({
  Bold: 'fo:font-weight="bold"',
  Italic: 'fo:font-style="italic"',
  Underline: 'style:text-underline-style="solid" style:text-underline-type="single"',
  Strike: 'style:text-line-through-style="solid" style:text-line-through-type="single"',
  Code: mono,
  Subscript: 'style:text-position="sub 75%"',
  Superscript: 'style:text-position="super 75%"',
  Highlight: 'fo:background-color="#fff19a"',
}).map(([name, attributes]) => style(name, 'text', props('text', attributes)));

const graphicStyles = [
  style('Picture', 'graphic', props('graphic',
    'style:vertical-pos="middle" style:vertical-rel="text" draw:stroke="none" draw:fill="none"')),
  style('Formula', 'graphic', props('graphic',
    'style:vertical-pos="middle" style:vertical-rel="text" draw:ole-draw-aspect="1" draw:stroke="none" draw:fill="none"')),
];
const cell = 'fo:border="0.015cm solid #c8cdd3" fo:padding="0.12cm"';
const tableStyles = [
  style('Table', 'table', props('table', 'table:align="margins" fo:margin-top="0.2cm" fo:margin-bottom="0.25cm"')),
  style('Cell', 'table-cell', props('table-cell', cell)),
  style('HeaderCell', 'table-cell', props('table-cell', `${cell} fo:background-color="#edf0f3"`)),
];

const stylesXml = documentXml('styles', `
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="115%" fo:orphans="2" fo:widows="2"/>
      <style:text-properties fo:font-family="Liberation Sans" fo:font-size="11pt"/>
    </style:default-style>
    ${[...paragraphStyles, ...inlineStyles, ...graphicStyles, listStyle('Bullet', false), listStyle('Number', true)].join('')}
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="MarkdownPage">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin="2cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles><style:master-page style:name="Standard" style:page-layout-name="MarkdownPage"/></office:master-styles>
`);

// Pictures have ZIP-relative paths. Formulas use an embedded object directory per
// MathML document, so Writer can open each equation in its formula editor.
export function buildMarkdownOdt({ title = 'NoteComplete Document', bodyXml = '', pictures = [], formulas = [], automaticStyles = '' } = {}) {
  const content = documentXml('content', `
    <office:automatic-styles>${tableStyles.join('')}${automaticStyles}</office:automatic-styles>
    <office:body><office:text>${bodyXml || '<text:p text:style-name="Body"/>'}</office:text></office:body>
  `);
  const entries = [
    { name: '/', mime: MARKDOWN_ODT_MIME },
    xmlFile('content.xml', content),
    xmlFile('styles.xml', stylesXml),
    xmlFile('meta.xml', documentXml('meta', `<office:meta><dc:title>${xmlEscape(title)}</dc:title></office:meta>`)),
    ...pictures,
  ];
  for (const { name, mathMl } of formulas) {
    entries.push({ name: `${name}/`, mime: FORMULA_MIME }, xmlFile(`${name}/content.xml`, mathMl));
  }
  const manifest = `<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
    ${entries.map(({ name, mime }) => `<manifest:file-entry manifest:full-path="${xmlEscape(name)}" manifest:media-type="${xmlEscape(mime)}"${name.endsWith('/') ? ' manifest:version="1.3"' : ''}/>`).join('')}
  </manifest:manifest>`;
  return zipFiles([
    { name: 'mimetype', bytes: encode.encode(MARKDOWN_ODT_MIME) },
    ...entries.filter(entry => entry.bytes),
    xmlFile('META-INF/manifest.xml', manifest),
  ]);
}
