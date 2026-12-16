import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalGraph } from './graph-layout.js';

test('buildLocalGraph filters by k-hop depth and produces deterministic coordinates', () => {
  const nodes = [
    { id: 'a', title: 'A' },
    { id: 'b', title: 'B' },
    { id: 'c', title: 'C' },
    { id: 'd', title: 'D' },
  ];
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'b', target: 'c' },
    { source: 'c', target: 'd' },
  ];

  const g1 = buildLocalGraph(nodes, edges, 'a', { depth: 1 });
  const g2 = buildLocalGraph(nodes, edges, 'a', { depth: 1 });
  assert.deepEqual(g1.nodes.map((n) => n.id), ['a', 'b']);
  assert.deepEqual(g1, g2);

  const gDepth2 = buildLocalGraph(nodes, edges, 'a', { depth: 2 });
  assert.deepEqual(gDepth2.nodes.map((n) => n.id), ['a', 'b', 'c']);
});
