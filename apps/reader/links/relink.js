import { normalizeLinkKey } from './link-parser.js';

const FENCE_RE = /^(`{3,}|~{3,})/;

/**
 * Rewrite wikilinks and relative Markdown links in `content` when a note is renamed
 * from `oldName` to `newName`. Preserves link style, anchors, aliases, and code blocks.
 */
export function rewriteLinksForRename(content, oldName, newName) {
  const oldKey = normalizeLinkKey(oldName);
  const newBase = String(newName).trim().replace(/\.(md|nfedit|noteful)$/i, '');
  const newExtMatch = /\.(md|nfedit|noteful)$/i.exec(String(newName).trim());
  const oldExtMatch = /\.(md|nfedit|noteful)$/i.exec(String(oldName).trim());
  const lines = String(content ?? '').split(/\r?\n/);
  let fence = null;
  let count = 0;

  const out = lines.map((line) => {
    const trimmed = line.trimStart();
    if (fence) {
      if (trimmed.startsWith(fence[0].repeat(fence.length))) fence = null;
      return line;
    }
    const fm = FENCE_RE.exec(trimmed);
    if (fm) {
      fence = fm[1];
      return line;
    }

    // Split around inline code spans so code is never rewritten
    const parts = line.split(/(`+[^`]*`+)/g);
    for (let i = 0; i < parts.length; i += 2) {
      // Rewrite wikilinks: [[old#anchor|alias]] or ![[old.nfedit#page-2]]
      parts[i] = parts[i].replace(/(!?)\[\[([^\]|#]+?)((?:#[^\]|]+)?(?:\|[^\]]+)?)\]\]/g, (full, bang, target, tail) => {
        if (normalizeLinkKey(target) !== oldKey) return full;
        count++;
        const hadExt = /\.(md|nfedit|noteful)$/i.exec(target.trim());
        const replacement = hadExt
          ? `${newBase}${newExtMatch ? newExtMatch[0] : hadExt[0]}`
          : newBase;
        return `${bang}[[${replacement}${tail}]]`;
      });

      // Rewrite relative Markdown links: [label](old.md#anchor)
      parts[i] = parts[i].replace(/(?<!!)\[([^\]]+)\]\(([^)\s]+)(\s+"[^"]*")?\)/g, (full, label, href, title = '') => {
        if (/^(https?:|mailto:|tel:|data:|#)/i.test(href)) return full;
        const hashIdx = href.indexOf('#');
        const rawPath = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
        const anchor = hashIdx >= 0 ? href.slice(hashIdx) : '';
        let decoded = rawPath;
        try { decoded = decodeURIComponent(rawPath); } catch { /* keep */ }
        if (normalizeLinkKey(decoded) !== oldKey) return full;
        count++;
        const dir = decoded.includes('/') ? decoded.slice(0, decoded.lastIndexOf('/') + 1) : '';
        const ext = /\.(md|nfedit|noteful)$/i.exec(decoded)?.[0] || newExtMatch?.[0] || oldExtMatch?.[0] || '';
        const encoded = `${dir}${newBase}${ext}`.split('/').map(encodeURIComponent).join('/');
        return `[${label}](${encoded}${anchor}${title})`;
      });
    }
    return parts.join('');
  });

  return { content: out.join('\n'), count };
}
