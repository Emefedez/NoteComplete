/**
 * Unified Markdown & Ink link/tag extractor + Backlinks / Unlinked Mentions queries
 * (inspired by InkStead). Skips fenced code blocks and inline code spans.
 */

const FENCE_RE = /^(`{3,}|~{3,})/;

export function normalizeLinkKey(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.(md|nfedit|noteful)$/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Strip fenced code blocks and inline code spans while keeping line indices intact.
 */
function stripCodePreservingLines(markdown) {
  const lines = String(markdown ?? '').split(/\r?\n/);
  let fence = null;
  return lines.map((line) => {
    const trimmed = line.trimStart();
    if (fence) {
      if (trimmed.startsWith(fence[0].repeat(fence.length))) fence = null;
      return '';
    }
    const fm = FENCE_RE.exec(trimmed);
    if (fm) {
      fence = fm[1];
      return '';
    }
    // Replace inline code spans with spaces of equal length so positions remain meaningful
    return line.replace(/`+[^`]*`+/g, (m) => ' '.repeat(m.length));
  });
}

/**
 * Parse wikilinks ([[target#anchor|alias]], ![[embed]]), relative Markdown links, and #tags.
 */
export function extractLinksAndTags(markdown) {
  const cleanLines = stripCodePreservingLines(markdown);
  const links = [];
  const tags = new Set();

  const wikiRe = /(!?)\[\[([^\]|#]+?)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
  const mdRe = /(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const tagRe = /(^|[\s(])#([A-Za-z0-9_\u00C0-\u024F\u4e00-\u9fff][\w\-\/\u00C0-\u024F\u4e00-\u9fff]*)/g;

  for (let i = 0; i < cleanLines.length; i++) {
    const line = cleanLines[i];
    if (!line) continue;

    for (const m of line.matchAll(wikiRe)) {
      const target = m[2].trim();
      if (!target) continue;
      links.push({
        kind: m[1] === '!' ? 'embed' : 'wiki',
        rawTarget: target,
        targetKey: normalizeLinkKey(target),
        anchor: m[3]?.trim() || null,
        alias: m[4]?.trim() || null,
        line: i + 1,
      });
    }

    for (const m of line.matchAll(mdRe)) {
      const href = m[2].trim();
      if (/^(https?:|mailto:|tel:|data:|#)/i.test(href)) continue;
      const [pathPart, anchorPart] = href.split('#');
      let decoded = pathPart;
      try { decoded = decodeURIComponent(pathPart); } catch { /* keep raw */ }
      if (!decoded) continue;
      links.push({
        kind: 'md',
        rawTarget: decoded,
        targetKey: normalizeLinkKey(decoded),
        anchor: anchorPart || null,
        alias: m[1].trim() || null,
        line: i + 1,
      });
    }

    for (const m of line.matchAll(tagRe)) {
      tags.add(m[2].toLowerCase());
    }
  }

  return { links, tags: [...tags] };
}

/**
 * Extract backlinks pointing to `targetNote` across a collection of indexed notes:
 * notes: [{ id, title, links: [...], inkLinks?: [{ target, page, itemId }] }]
 */
export function findBacklinks(notes, targetId, targetTitle) {
  const key = normalizeLinkKey(targetTitle || targetId);
  const out = [];
  for (const note of notes) {
    if (note.id === targetId) continue;
    const hits = [];
    for (const link of note.links || []) {
      if (link.targetKey === key) hits.push(link);
    }
    for (const ink of note.inkLinks || []) {
      const [rawTarget, anchor] = String(ink.target || '').split('#');
      if (normalizeLinkKey(rawTarget) === key) {
        hits.push({
          kind: 'ink',
          rawTarget,
          targetKey: key,
          anchor: anchor || null,
          page: ink.page ?? null,
          itemId: ink.itemId ?? null,
        });
      }
    }
    if (hits.length) {
      out.push({ sourceId: note.id, sourceTitle: note.title, hits });
    }
  }
  return out;
}

/**
 * Find plain-text unlinked mentions of `targetTitle` in other notes (case/accent folded).
 */
export function findUnlinkedMentions(notes, targetId, targetTitle) {
  const needle = normalizeLinkKey(targetTitle);
  if (!needle || needle.length < 2) return [];
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRe = new RegExp(`(?<![\\w\\u00C0-\\u024F])${escaped}(?![\\w\\u00C0-\\u024F])`, 'gi');
  const results = [];

  for (const note of notes) {
    if (note.id === targetId || !note.body) continue;
    const cleanLines = stripCodePreservingLines(note.body);
    const mentions = [];
    for (let i = 0; i < cleanLines.length; i++) {
      // Remove existing wikilinks & markdown links before scanning for unlinked mentions
      const stripped = cleanLines[i]
        .replace(/!?\[\[[^\]]+\]\]/g, ' ')
        .replace(/\[[^\]]+\]\([^)]+\)/g, ' ');
      const folded = stripped.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (wordRe.test(folded)) {
        mentions.push({ line: i + 1, snippet: cleanLines[i].trim().slice(0, 140) });
      }
      wordRe.lastIndex = 0;
    }
    if (mentions.length) {
      results.push({ sourceId: note.id, sourceTitle: note.title, mentions });
    }
  }
  return results;
}
