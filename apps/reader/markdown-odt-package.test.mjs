import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMarkdownOdt, MARKDOWN_ODT_MIME } from './markdown-odt-package.js';
import { zipEntry, zipList } from './office.js';

test('Markdown ODT stores flowing text, picture and native MathML formula parts', async () => {
  const picture = { name: 'Pictures/figure.png', mime: 'image/png', bytes: Uint8Array.of(1, 2, 3) };
  const formula = { name: 'Formula-1', mathMl: '<math xmlns="http://www.w3.org/1998/Math/MathML"><msup><mi>x</mi><mn>2</mn></msup></math>' };
  const bodyXml = '<text:p text:style-name="Body">Editable text</text:p>';
  const bytes = buildMarkdownOdt({ title: 'Math & Notes', bodyXml, pictures: [picture], formulas: [formula] });
  const decode = new TextDecoder();
  const read = async (name) => decode.decode(await zipEntry(bytes, name));

  assert.equal(zipList(bytes)[0], 'mimetype');
  assert.equal(new DataView(bytes.buffer).getUint16(8, true), 0);
  assert.equal(await read('mimetype'), MARKDOWN_ODT_MIME);
  assert.ok((await read('content.xml')).includes(bodyXml));
  assert.match(await read('styles.xml'), /style:name="Body" style:family="paragraph"/);
  assert.match(await read('meta.xml'), /<dc:title>Math &amp; Notes<\/dc:title>/);
  assert.deepEqual(await zipEntry(bytes, picture.name), picture.bytes);
  assert.ok((await read('Formula-1/content.xml')).endsWith(formula.mathMl));
  assert.match(await read('META-INF/manifest.xml'),
    /manifest:full-path="Formula-1\/" manifest:media-type="application\/vnd\.oasis\.opendocument\.formula"/);
});
