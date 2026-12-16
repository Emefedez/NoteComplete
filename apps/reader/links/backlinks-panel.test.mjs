import test from 'node:test';
import assert from 'node:assert/strict';
import { extractLinksAndTags, findBacklinks, findUnlinkedMentions } from './link-parser.js';
import { buildLocalGraph } from './graph-layout.js';
import { escapeHtml, renderBacklinksHtml, renderLocalGraphSvg, buildBacklinksPanel } from './backlinks-panel.js';

test('escapeHtml neutralizes all HTML and attribute metacharacters', () => {
  assert.equal(escapeHtml(`<script>"a" & 'b'</script>`), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
  assert.equal(escapeHtml(null), '');
});

test('renderBacklinksHtml renders empty states cleanly when no backlinks or mentions exist', () => {
  const html = renderBacklinksHtml([], []);
  assert.match(html, /data-section="backlinks"/);
  assert.match(html, /No backlinks yet\./);
  assert.match(html, /data-section="mentions"/);
  assert.match(html, /No unlinked mentions\./);
});

test('renderBacklinksHtml renders backlinks (wiki + ink) and unlinked mentions with safe escaping', () => {
  const notes = [
    { id: 'target', title: 'DRAM', body: '# DRAM' },
    {
      id: 'n1',
      title: 'Memory <1> & "Cache"',
      body: 'See [[DRAM#Refresh|refresh cycle]] on line 1.',
      links: extractLinksAndTags('See [[DRAM#Refresh|refresh cycle]] on line 1.').links,
      inkLinks: [{ target: 'DRAM', page: 4, itemId: 'ink-9' }],
    },
    {
      id: 'n2',
      title: 'Lecture <script>alert(1)</script>',
      body: 'Today we studied DRAM <img src=x onerror=alert(1)> in detail.',
      links: [],
    },
  ];

  const backlinks = findBacklinks(notes, 'target', 'DRAM');
  const mentions = findUnlinkedMentions(notes, 'target', 'DRAM');
  const html = renderBacklinksHtml(backlinks, mentions);

  // Backlinks count = 2 (1 wiki + 1 ink)
  assert.match(html, /Backlinks <span class="nc-backlinks-count">2<\/span>/);
  assert.match(html, /Memory &lt;1&gt; &amp; &quot;Cache&quot;/);
  assert.match(html, /<span class="nc-backlink-kind">wiki<\/span>/);
  assert.match(html, /<span class="nc-backlink-kind">ink<\/span>/);
  assert.match(html, /p\. 4/);
  assert.match(html, /#Refresh/);

  // Mentions count = 1, XSS neutralized
  assert.match(html, /Unlinked mentions <span class="nc-backlinks-count">1<\/span>/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /data-action="link-mention"/);
});

test('renderLocalGraphSvg renders deterministic SVG nodes, edges, center styling, and escapes titles', () => {
  const nodes = [
    { id: 'a', title: 'Center <Note>' },
    { id: 'b', title: 'Neighbor & "Friend"' },
    { id: 'c', title: 'Unresolved', unresolved: true },
  ];
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'a', target: 'c' },
    { source: 'a', target: 'missing-node' }, // ignored safely
  ];

  const graph = buildLocalGraph(nodes, edges, 'a', { depth: 2, width: 500, height: 320 });
  const svg = renderLocalGraphSvg(graph, { width: 500, height: 320, centerId: 'a' });

  assert.match(svg, /^<svg\b[^>]*viewBox="0 0 500 320"[^>]*width="500"[^>]*height="320"/);
  assert.match(svg, /class="nc-graph-node is-center" data-node-id="a"/);
  assert.match(svg, /class="nc-graph-node is-unresolved" data-node-id="c"/);
  assert.match(svg, /Center &lt;Note&gt;/);
  assert.match(svg, /Neighbor &amp; &quot;Friend&quot;/);
  assert.doesNotMatch(svg, /missing-node/);
  assert.equal((svg.match(/<line class="nc-graph-edge"/g) || []).length, 2);
  assert.equal((svg.match(/<circle /g) || []).length, 3);
});

test('renderLocalGraphSvg handles empty graph gracefully', () => {
  const svg = renderLocalGraphSvg({ nodes: [], edges: [] }, { width: 400, height: 240 });
  assert.match(svg, /No connected notes/);
  assert.match(svg, /viewBox="0 0 400 240"/);
});

test('buildBacklinksPanel wires link-parser and graph-layout end-to-end', () => {
  const notes = [
    { id: 'cpu', title: 'CPU', body: 'Talks to [[Memory]].', links: extractLinksAndTags('Talks to [[Memory]].').links },
    { id: 'mem', title: 'Memory', body: 'Connected to [[CPU]] and [[Cache]].', links: extractLinksAndTags('Connected to [[CPU]] and [[Cache]].').links },
    { id: 'cache', title: 'Cache', body: 'Fast storage for CPU instructions.', links: [] },
  ];

  const panel = buildBacklinksPanel(notes, 'cpu', 'CPU', { width: 480, height: 300 });
  assert.equal(panel.backlinks.length, 1);
  assert.equal(panel.backlinks[0].sourceId, 'mem');
  assert.equal(panel.mentions.length, 1);
  assert.equal(panel.mentions[0].sourceId, 'cache');
  assert.equal(panel.graph.nodes.length, 3);
  assert.match(panel.backlinksHtml, /Memory/);
  assert.match(panel.backlinksHtml, /Cache/);
  assert.match(panel.graphSvg, /data-node-id="cpu"/);
});
