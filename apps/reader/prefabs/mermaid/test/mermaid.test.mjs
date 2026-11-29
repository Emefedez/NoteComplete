import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, render, hash, name } from '../render.js';

const cache = (source) => ({ svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><text x="2" y="20">A</text></svg>', width: 900, height: 450, sourceHash: hash(source) });

test('a cached Mermaid spec renders offline as a sanitized SVG', () => {
  const source = 'flowchart TD\n  A --> B';
  const out = render(normalize({ type: 'mermaid', source, cache: cache(source) }));
  assert.equal(out.width, 900);
  assert.equal(out.height, 450);
  assert.match(out.svg, /^<svg /);
  assert.ok(!/<script|on\w+=|<foreignObject/i.test(out.svg));
  assert.equal(name({ title: 'Flow' }), 'Mermaid: Flow');
});

test('a spec without a current cache needs the browser renderer first', () => {
  const source = 'flowchart LR\n  A --> B';
  assert.equal(render(normalize({ source })), null);
  assert.equal(render(normalize({ source, cache: { ...cache(source), sourceHash: 'stale' } })), null);
});
