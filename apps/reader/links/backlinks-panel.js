/**
 * Dependency-free renderer for Backlinks, Unlinked Mentions, and the SVG Local Knowledge Graph.
 * Escapes all HTML and SVG content safely.
 */

import { findBacklinks, findUnlinkedMentions, normalizeLinkKey } from './link-parser.js';
import { buildLocalGraph } from './graph-layout.js';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function encodeNoteHref(id) {
  return `#note:${encodeURIComponent(String(id ?? ''))}`;
}

function renderHitBadge(hit) {
  const kind = escapeHtml(hit?.kind || 'wiki');
  const loc =
    hit?.page != null
      ? `p. ${escapeHtml(hit.page)}`
      : hit?.line != null
        ? `L${escapeHtml(hit.line)}`
        : '';
  const anchor = hit?.anchor ? ` #${escapeHtml(hit.anchor)}` : '';
  const parts = [`<span class="nc-backlink-kind">${kind}</span>`];
  if (loc) parts.push(`<span class="nc-backlink-loc">${loc}</span>`);
  if (anchor) parts.push(`<span class="nc-backlink-anchor">${anchor}</span>`);
  return `<span class="nc-backlink-hit">${parts.join(' ')}</span>`;
}

/**
 * Render backlinks and unlinked mentions as safe, dependency-free HTML.
 *
 * backlinks: [{ sourceId, sourceTitle, hits: [{ kind, rawTarget, anchor?, alias?, line?, page?, itemId? }] }]
 * mentions:  [{ sourceId, sourceTitle, mentions: [{ line, snippet }] }]
 */
export function renderBacklinksHtml(backlinks = [], mentions = []) {
  const safeBacklinks = Array.isArray(backlinks) ? backlinks : [];
  const safeMentions = Array.isArray(mentions) ? mentions : [];

  const totalHits = safeBacklinks.reduce((n, b) => n + (Array.isArray(b?.hits) ? b.hits.length : 0), 0);
  const totalMentions = safeMentions.reduce((n, m) => n + (Array.isArray(m?.mentions) ? m.mentions.length : 0), 0);

  const backlinkItems = safeBacklinks.length
    ? `<ul class="nc-backlinks-list">${safeBacklinks
        .map((entry) => {
          const sourceId = String(entry?.sourceId ?? '');
          const title = escapeHtml(entry?.sourceTitle || sourceId || 'Untitled');
          const hits = Array.isArray(entry?.hits) ? entry.hits : [];
          const hitHtml = hits.map(renderHitBadge).join('');
          return `<li class="nc-backlinks-entry" data-note-id="${escapeHtml(sourceId)}"><a class="nc-backlink-link" href="${escapeHtml(encodeNoteHref(sourceId))}" data-note-id="${escapeHtml(sourceId)}">${title}</a><div class="nc-backlink-hits">${hitHtml}</div></li>`;
        })
        .join('')}</ul>`
    : '<p class="nc-backlinks-empty">No backlinks yet.</p>';

  const mentionItems = safeMentions.length
    ? `<ul class="nc-mentions-list">${safeMentions
        .map((entry) => {
          const sourceId = String(entry?.sourceId ?? '');
          const title = escapeHtml(entry?.sourceTitle || sourceId || 'Untitled');
          const items = Array.isArray(entry?.mentions) ? entry.mentions : [];
          const snippets = items
            .map((m) => {
              const lineAttr = m?.line != null ? ` data-line="${escapeHtml(m.line)}"` : '';
              const lineLabel = m?.line != null ? `<span class="nc-mention-line">L${escapeHtml(m.line)}</span> ` : '';
              return `<div class="nc-mention-snippet"${lineAttr}>${lineLabel}<span class="nc-mention-text">${escapeHtml(m?.snippet || '')}</span><button type="button" class="nc-mention-link-btn" data-action="link-mention" data-note-id="${escapeHtml(sourceId)}"${lineAttr}>Link</button></div>`;
            })
            .join('');
          return `<li class="nc-mentions-entry" data-note-id="${escapeHtml(sourceId)}"><a class="nc-backlink-link" href="${escapeHtml(encodeNoteHref(sourceId))}" data-note-id="${escapeHtml(sourceId)}">${title}</a><div class="nc-mention-snippets">${snippets}</div></li>`;
        })
        .join('')}</ul>`
    : '<p class="nc-backlinks-empty">No unlinked mentions.</p>';

  return [
    '<div class="nc-backlinks-panel">',
    `<section class="nc-backlinks-section" data-section="backlinks"><h3 class="nc-backlinks-heading">Backlinks <span class="nc-backlinks-count">${totalHits}</span></h3>${backlinkItems}</section>`,
    `<section class="nc-backlinks-section" data-section="mentions"><h3 class="nc-backlinks-heading">Unlinked mentions <span class="nc-backlinks-count">${totalMentions}</span></h3>${mentionItems}</section>`,
    '</div>',
  ].join('');
}

function finiteNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : fallback;
}

/**
 * Render a local knowledge graph (from `buildLocalGraph`) as a safe, self-contained SVG string.
 */
export function renderLocalGraphSvg(graph, { width = 600, height = 400, centerId = null } = {}) {
  const w = Math.max(1, Math.round(finiteNum(width, 600)));
  const h = Math.max(1, Math.round(finiteNum(height, 400)));
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];

  const nodeById = new Map();
  for (const n of nodes) {
    if (n && n.id != null) nodeById.set(String(n.id), n);
  }

  if (!nodeById.size) {
    return `<svg class="nc-local-graph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Local knowledge graph"><text class="nc-graph-empty" x="${finiteNum(w / 2)}" y="${finiteNum(h / 2)}" text-anchor="middle">No connected notes</text></svg>`;
  }

  const edgesSvg = edges
    .filter((e) => e && nodeById.has(String(e.source)) && nodeById.has(String(e.target)))
    .map((e) => {
      const s = nodeById.get(String(e.source));
      const t = nodeById.get(String(e.target));
      return `<line class="nc-graph-edge" x1="${finiteNum(s.x)}" y1="${finiteNum(s.y)}" x2="${finiteNum(t.x)}" y2="${finiteNum(t.y)}" data-source="${escapeHtml(s.id)}" data-target="${escapeHtml(t.id)}" />`;
    })
    .join('');

  const nodesSvg = [...nodeById.values()]
    .map((n) => {
      const id = String(n.id);
      const isCenter = (centerId != null && id === String(centerId)) || (centerId == null && n.hop === 0);
      const r = isCenter ? 9 : 6;
      const x = finiteNum(n.x, w / 2);
      const y = finiteNum(n.y, h / 2);
      const label = escapeHtml(n.title || id);
      const classes = ['nc-graph-node'];
      if (isCenter) classes.push('is-center');
      if (n.unresolved) classes.push('is-unresolved');
      const hopAttr = n.hop != null ? ` data-hop="${escapeHtml(n.hop)}"` : '';
      return `<g class="${classes.join(' ')}" data-node-id="${escapeHtml(id)}"${hopAttr}><title>${label}</title><circle cx="${x}" cy="${y}" r="${r}" /><text x="${x}" y="${finiteNum(y + r + 13)}" text-anchor="middle">${label}</text></g>`;
    })
    .join('');

  return `<svg class="nc-local-graph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Local knowledge graph"><g class="nc-graph-edges">${edgesSvg}</g><g class="nc-graph-nodes">${nodesSvg}</g></svg>`;
}

/**
 * Convenience helper: compute backlinks, unlinked mentions, local graph, and rendered HTML/SVG
 * from an indexed notes array.
 */
export function buildBacklinksPanel(notes, targetId, targetTitle, { width = 600, height = 400, depth = 2, maxNodes = 300 } = {}) {
  const safeNotes = Array.isArray(notes) ? notes : [];
  const backlinks = findBacklinks(safeNotes, targetId, targetTitle);
  const mentions = findUnlinkedMentions(safeNotes, targetId, targetTitle);

  const keyToId = new Map();
  const graphNodes = [];
  for (const n of safeNotes) {
    graphNodes.push({ id: n.id, title: n.title || n.id, kind: n.kind });
    keyToId.set(normalizeLinkKey(n.title || n.id), n.id);
    keyToId.set(normalizeLinkKey(n.id), n.id);
  }

  const graphEdges = [];
  const edgeSeen = new Set();
  for (const n of safeNotes) {
    const targets = [
      ...(n.links || []).map((l) => l.targetKey || normalizeLinkKey(l.rawTarget)),
      ...(n.inkLinks || []).map((ink) => normalizeLinkKey(String(ink.target || '').split('#')[0])),
    ];
    for (const key of targets) {
      const target = keyToId.get(key);
      if (!target || target === n.id) continue;
      const edgeKey = `${n.id}->${target}`;
      if (edgeSeen.has(edgeKey)) continue;
      edgeSeen.add(edgeKey);
      graphEdges.push({ source: n.id, target });
    }
  }

  const graph = buildLocalGraph(graphNodes, graphEdges, targetId, { depth, maxNodes, width, height });
  return {
    backlinks,
    mentions,
    graph,
    backlinksHtml: renderBacklinksHtml(backlinks, mentions),
    graphSvg: renderLocalGraphSvg(graph, { width, height, centerId: targetId }),
  };
}
