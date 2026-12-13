import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceDiagramUri } from './markdown-prefab.js';
import { imageBytes } from './image-viewer.js';

test('large VPP edits preserve the label and target the selected copy', () => {
  const uri = 'data:image/svg+xml;utf8,' + 'a'.repeat(500_000);
  const first = `![A](${uri})\n`;
  const text = first + `![B](${uri})`;
  assert.equal(replaceDiagramUri(text, uri, 1, 'new'), first + '![B](new)');
  assert.throws(() => replaceDiagramUri(text, uri, 2, 'new'), /changed/);
});

test('local viewer accepts both VPP SVG encoding and base64', () => {
  const svg = '<svg>ó + 字</svg>';
  assert.equal(new TextDecoder().decode(imageBytes('data:image/svg+xml;utf8,' + encodeURIComponent(svg))), svg);
  assert.deepEqual(imageBytes('data:image/png;base64,AP8='), Uint8Array.of(0, 255));
});
