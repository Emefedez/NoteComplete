import { normalizeTex } from './math-tex.js';
import { decorateCodeBlocks } from './code-highlight.js';
import { htmlTablesToPipes, applyTableMerges } from './html-table.js';
import { highlightElement, stripHighlights } from './md-highlight.js';

let katex = null;
const aiFiles = new Map();

export function rememberAiFile(name, info) {
  if (name && info) aiFiles.set(String(name).toLowerCase(), info);
}
export function getAiFile(name) {
  return aiFiles.get(String(name || '').toLowerCase()) || null;
}

function parseLocalPageHash(hash = '') {
  const m = String(hash || '').match(/^#(?:page[=-]?|p|L)(\d+)\b/i);
  return m && Number(m[1]) > 0 ? Number(m[1]) : 0;
}

function encodeLocalAiHref(filePath, page = 0) {
  const encoded = encodeURIComponent(filePath).replace(/[()]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `#ai-local:${encoded}${page > 0 ? `#page=${page}` : ''}`;
}

export function encodeWikilinkHref(target, anchor = '') {
  const cleanTarget = String(target ?? '').trim();
  const cleanAnchor = String(anchor ?? '').trim();
  const full = cleanAnchor ? `${cleanTarget}#${cleanAnchor}` : cleanTarget;
  const encoded = encodeURIComponent(full).replace(/[()]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `#wikilink:${encoded}`;
}

export function parseWikilinkHref(href = '') {
  const raw = String(href || '').trim();
  if (!/^#wikilink:/i.test(raw)) return null;
  const encoded = raw.slice('#wikilink:'.length);
  let full = encoded;
  try { full = decodeURIComponent(encoded); } catch { /* keep raw */ }
  if (!full) return null;
  const hashAt = full.indexOf('#');
  const target = hashAt >= 0 ? full.slice(0, hashAt).trim() : full.trim();
  const anchor = hashAt >= 0 ? full.slice(hashAt + 1).trim() : '';
  if (!target) return null;
  return { href: raw, wikilink: full, target, ...(anchor ? { anchor } : {}) };
}

export function resolveAiLink(label = '', url = '') {
  const raw = String(url || '').trim(), text = String(label || '').trim();
  if (/^(https?:|mailto:)/i.test(raw)) return { href: raw, external: true };
  if (/^notecomplete:/i.test(raw)) return { href: raw, notecomplete: true };
  const wiki = parseWikilinkHref(raw);
  if (wiki) return wiki;
  if (/^data:image\//i.test(raw)) return { href: '#ai-image', image: raw };
  if (/^#ai-local:/i.test(raw)) {
    const rest = raw.slice('#ai-local:'.length);
    const hashAt = rest.indexOf('#');
    const encodedPath = hashAt >= 0 ? rest.slice(0, hashAt) : rest;
    const page = hashAt >= 0 ? parseLocalPageHash(rest.slice(hashAt)) : 0;
    try {
      const filePath = decodeURIComponent(encodedPath);
      if (filePath) return { href: raw, localFile: filePath, ...(page ? { page } : {}) };
    } catch {   }
  }
  if (/^file:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      let filePath = decodeURIComponent(u.pathname);
      if (/^\/[A-Za-z]:\//.test(filePath)) filePath = filePath.slice(1);
      const page = parseLocalPageHash(u.hash);
      if (filePath) return { href: raw, localFile: filePath, ...(page ? { page } : {}) };
    } catch {   }
  }
  if ((raw.startsWith('/') && !raw.startsWith('//')) || /^[A-Za-z]:[/\\]/.test(raw)) {
    const hashAt = raw.indexOf('#');
    const pathPart = hashAt >= 0 ? raw.slice(0, hashAt) : raw;
    const page = hashAt >= 0 ? parseLocalPageHash(raw.slice(hashAt)) : 0;
    let filePath = pathPart;
    try { filePath = decodeURIComponent(pathPart); } catch {   }
    if (filePath) return { href: raw, localFile: filePath, ...(page ? { page } : {}) };
  }
  const combined = `${raw} ${text}`;
  const fileMatch = combined.match(/(?:^|[/\\:#]|\b)(?:\d+-)?(notes-region|region-\d+|selection|source)(?:\.(?:jpe?g|png|webp|pdf))?(?:$|[\s)#?])/i);
  if (fileMatch) return { href: `#ai-file:${fileMatch[1].toLowerCase()}`, aiFile: fileMatch[1].toLowerCase() };
  const pageFromUrl = raw.match(/(?:^|[/\\:#?=&]|\b)(?:\d+-)?(?:page|p[aá]gina|p[aá]g|p)[-_=\s:/]*(\d+)\b/i)
    || raw.match(/#L(\d+)$/i);
  if (pageFromUrl && Number(pageFromUrl[1]) > 0) return { href: `#page-${Number(pageFromUrl[1])}`, page: Number(pageFromUrl[1]) };
  const pageFromText = text.match(/(?:^|[/\\]|\b)(?:\d+-)?(?:page|p[aá]gina|p[aá]g\.?|p\.)[-_\s]*(\d+)\b/i)
    || (/^(?:#|file:|page:|$)/i.test(raw) && text.match(/^(?:p\s*)?(\d+)$/i));
  if (pageFromText && Number(pageFromText[1]) > 0) return { href: `#page-${Number(pageFromText[1])}`, page: Number(pageFromText[1]) };
  return null;
}

export function normalizeMarkdown(markdown, { links = true, wikilinks = true } = {}) {
  const rewriteLink = (whole, bang, label, url) => {
    const resolved = links && resolveAiLink(label, url);
    if (!resolved) return whole;
    if (resolved.wikilink) return whole;
    if (bang === '!') {
      const key = resolved.aiFile || (resolved.page ? `page-${resolved.page}` : '');
      const found = key && getAiFile(key);
      return found?.url ? `![${label}](${found.url})` : whole;
    }
    if (resolved.localFile) return `[${label}](${encodeLocalAiHref(resolved.localFile, resolved.page)})`;
    return !resolved.external && !resolved.image ? `[${label}](${resolved.href})` : whole;
  };
  const BARE_PATH = /(^|[\s:,;])(\/(?:(?:(?!\.(?:noteful|nfedit|notepart|notecomp|notecomplete|pdf|docx?|odt|pptx?|odp|xlsx?|ods|html?|md|txt|png|jpe?g|webp|svg)\b)[\w.~@+% -])+\/)*(?:(?!\.(?:noteful|nfedit|notepart|notecomp|notecomplete|pdf|docx?|odt|pptx?|odp|xlsx?|ods|html?|md|txt|png|jpe?g|webp|svg)\b)[\w.~@+%-])[\w.~@+% -]*?\.(?:noteful|nfedit|notepart|notecomp|notecomplete|pdf|docx?|odt|pptx?|odp|xlsx?|ods|html?|md|txt|png|jpe?g|webp|svg)(?![\w/]))/gi;
  const WIKILINK_RE = /(?<![!\\])\[\[([^\]|#\n]+?)(?:#([^\]|\n]+))?(?:\|([^\]\n]+))?\]\]/g;
  const escapeMdLabel = s => String(s).replace(/([\\[\]])/g, '\\$1');
  const linkBarePaths = segment => links ? segment.replace(BARE_PATH, (whole, lead, p) => `${lead}[${p.split('/').pop()}](<${p}>)`) : segment;
  const linkWikilinks = segment => wikilinks ? segment.replace(WIKILINK_RE, (whole, target, anchor, alias) => {
    const cleanTarget = target.trim();
    if (!cleanTarget) return whole;
    const cleanAnchor = anchor?.trim() || '';
    const label = alias?.trim() || (cleanAnchor ? `${cleanTarget}#${cleanAnchor}` : cleanTarget);
    return `[${escapeMdLabel(label)}](${encodeWikilinkHref(cleanTarget, cleanAnchor)})`;
  }) : segment;
  const TABLE_SEP_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
  const escapeTableMathPipes = segment => {
    const lines = segment.split('\n');
    const inTable = new Uint8Array(lines.length);
    for (let i = 1; i < lines.length; i++) {
      if (!TABLE_SEP_RE.test(lines[i])) continue;
      if (lines[i - 1].includes('|')) inTable[i - 1] = 1;
      for (let j = i + 1; j < lines.length && lines[j].trim() && lines[j].includes('|'); j++) inTable[j] = 1;
    }
    for (let i = 0; i < lines.length; i++) {
      if (!inTable[i] && !/^\s*\|/.test(lines[i])) continue;
      if (!lines[i].includes('$') || !lines[i].includes('|')) continue;
      lines[i] = lines[i].replace(/(?<!\\)\$(?!\$)((?:\\.|[^\\$\n])+?)\$(?![$\d])/g, (whole, body) => {
        if (!body.includes('|')) return whole;
        const safe = body
          .replace(/\\\|(?=[A-Za-z])|\\\|/g, m => (m.length > 2 ? m : '\\Vert '))
          .replace(/(?<!\\)\|([A-Za-z])?/g, (_m, next) => (next ? `\\vert ${next}` : '\\vert'));
        return `$${safe}$`;
      });
    }
    return lines.join('\n');
  };
  const rewriteSegment = segment0 => escapeTableMathPipes(linkWikilinks(linkBarePaths(segment0)
    .replace(/(!?)\[([^\]]*)\]\(<([^>\n]+)>\)/g, (whole, bang, label, url) => rewriteLink(whole, bang, label, url))
    .replace(/(!?)\[([^\]]*)\]\(((?:file:\/\/|\/|[A-Za-z]:[/\\])(?:[^()\n]|\([^()\n]*\))+?)(?:\s+"[^"]*")?\)/g, (whole, bang, label, url) => rewriteLink(whole, bang, label, url))
    .replace(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (whole, bang, label, url) => rewriteLink(whole, bang, label, url))
    .replace(/(?<!\\)(\\{1,2})\[([\s\S]+?)\1\]|(?<!\\)(\\{1,2})\(([^\n]+?)\3\)|(?<!\\)\$\$([\s\S]+?)\$\$|(?<!\\)\$(?!\$)\s*((?:\\.|[^\\$\n])+?)\s*\$(?![$\d])/g, (whole, _bracket, displayBracket, _paren, inlineParen, displayDollar, inlineDollar) => {
      if (displayBracket != null) return `$$\n${displayBracket.trim().replace(/\n\s*\n/g, '\n')}\n$$`;
      if (inlineParen != null) return `$${inlineParen.trim()}$`;
      if (displayDollar != null) return `$$${displayDollar.replace(/\n\s*\n/g, '\n')}$$`;
      if (inlineDollar != null && !/^\d+\s+[A-Za-z]{2,}/.test(inlineDollar.trim())) return `$${inlineDollar.trim()}$`;
      return whole;
    })));
  return String(markdown ?? '')
    .split(/(`{3,}[\s\S]*?`{3,}|~{3,}[\s\S]*?~{3,}|``[^`\n]+``|`[^`\n]+`)/g)
    .map((part, i) => (i % 2 === 1 ? part : rewriteSegment(part)))
    .join('');
}

export function loadKatex() {
  return katex ||= import('./vendor/katex/katex.mjs').then(async module => {
    if (typeof document !== 'undefined' && document.head) {
      let css = document.querySelector('link[data-katex-css]');
      if (!css) {
        css = document.createElement('link');
        css.rel = 'stylesheet';
        css.dataset.katexCss = '1';
        css.href = new URL('./vendor/katex/katex.min.css', import.meta.url).href;
        const ready = new Promise(resolve => {
          css.addEventListener('load', resolve, { once: true });
          css.addEventListener('error', resolve, { once: true });
        });
        document.head.append(css);
        if (!css.sheet) await ready;
      }
    }
    return module.default;
  }).catch(error => { katex = null; throw error; });
}

const CODE_SPLIT_RE = /(`{3,}[\s\S]*?`{3,}|~{3,}[\s\S]*?~{3,}|``[^`\n]+``|`[^`\n]+`)/g;
const HTML_IMG_ATTR_RE = /\b(src|alt)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
const HTML_A_IMG_RE = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>\s*<img\b([^>]*?)\/?\s*>\s*<\/a>/gi;
const HTML_IMG_RE = /<img\b([^>]*?)\/?\s*>/gi;
const HTML_P_IMG_RE = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;

function decodeBasicEntities(s) {
  return String(s || '').replace(/&(?:amp|quot|#39|lt|gt);/gi, (m) => ({
    '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>',
  }[m.toLowerCase()] || m));
}

function imgAttrsToMd(attrStr) {
  let src = '', alt = '';
  HTML_IMG_ATTR_RE.lastIndex = 0;
  let m;
  while ((m = HTML_IMG_ATTR_RE.exec(attrStr))) {
    const k = m[1].toLowerCase();
    const v = decodeBasicEntities(m[2] ?? m[3] ?? m[4] ?? '');
    if (k === 'src' && !src) src = v.trim();
    else if (k === 'alt' && !alt) alt = v.trim();
  }
  if (!src) return null;
  const safeAlt = alt.replace(/([\\[\]])/g, '\\$1');
  const safeSrc = /[\s()]/.test(src) ? `<${src}>` : src;
  return `![${safeAlt}](${safeSrc})`;
}

export function htmlImagesToMarkdown(text) {
  const s = String(text ?? '');
  if (!/<(?:img|p|code)\b/i.test(s)) return s;
  return s
    .split(CODE_SPLIT_RE)
    .map((part, i) => {
      if (i % 2 === 1 || !/<(?:img|p|code)\b/i.test(part)) return part;
      let out = part;
      if (/<img\b/i.test(out)) {
        out = out.replace(HTML_A_IMG_RE, (whole, h1, h2, attrs) => {
          const mdImg = imgAttrsToMd(attrs);
          const href = decodeBasicEntities(h1 ?? h2 ?? '').trim();
          if (!mdImg || !href) return whole;
          const safeHref = /[\s()]/.test(href) ? `<${href}>` : href;
          return `[${mdImg}](${safeHref})`;
        });
        out = out.replace(HTML_IMG_RE, (whole, attrs) => imgAttrsToMd(attrs) || whole);
      }
      if (/<p\b/i.test(out)) {
        out = out.replace(HTML_P_IMG_RE, (whole, inner) => {
          let body = inner;
          const hadCode = /<code\b/i.test(body);
          if (hadCode) {
            body = body.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_m, code) => {
              const decoded = decodeBasicEntities(code).replace(/\r?\n/g, ' ').trim();
              if (!decoded) return '';
              return decoded.includes('`') ? `\`\` ${decoded} \`\`` : `\`${decoded}\``;
            });
          }
          if (body.includes('![') || hadCode) return `\n\n${body.replace(/\s+/g, ' ').trim()}\n\n`;
          return whole;
        });
      }
      return out;
    })
    .join('');
}

const ALERT_ICON_PATHS = {
  note: 'M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
  tip: 'M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z',
  important: 'M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  warning: 'M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  caution: 'M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
};

const ALERT_TYPES = {
  NOTE: { kind: 'note', label: 'Note' },
  INFO: { kind: 'note', label: 'Info' },
  SUMMARY: { kind: 'note', label: 'Summary' },
  ABSTRACT: { kind: 'note', label: 'Abstract' },
  TIP: { kind: 'tip', label: 'Tip' },
  HINT: { kind: 'tip', label: 'Hint' },
  SUCCESS: { kind: 'tip', label: 'Success' },
  CHECK: { kind: 'tip', label: 'Check' },
  IMPORTANT: { kind: 'important', label: 'Important' },
  EXAMPLE: { kind: 'important', label: 'Example' },
  QUOTE: { kind: 'important', label: 'Quote' },
  WARNING: { kind: 'warning', label: 'Warning' },
  WARN: { kind: 'warning', label: 'Warning' },
  ATTENTION: { kind: 'warning', label: 'Attention' },
  CAUTION: { kind: 'caution', label: 'Caution' },
  DANGER: { kind: 'caution', label: 'Danger' },
  ERROR: { kind: 'caution', label: 'Error' },
  BUG: { kind: 'caution', label: 'Bug' },
  FAILURE: { kind: 'caution', label: 'Failure' },
};

const ALERT_MARKER_RE = /^[ \t]*\[!([A-Za-z]+)\]([ \t]*[^\r\n]*)(\r?\n)?([\s\S]*)$/;
const SVG_NS = 'http://www.w3.org/2000/svg';

function firstElementChildOf(node) {
  for (const child of node.childNodes || []) {
    if (child.nodeType === 1) return child;
  }
  return null;
}

function hasElementAfter(parent, target) {
  let seen = false;
  for (const child of parent.childNodes || []) {
    if (seen && child.nodeType === 1) return true;
    if (child === target) seen = true;
  }
  return false;
}

function nextNodeAfter(parent, target) {
  const nodes = parent.childNodes || [];
  const idx = Array.prototype.indexOf.call(nodes, target);
  return idx >= 0 && idx + 1 < nodes.length ? nodes[idx + 1] : null;
}

function removeNode(parent, child) {
  if (typeof child.remove === 'function') child.remove();
  else if (typeof parent.removeChild === 'function') parent.removeChild(child);
}

function isNodeEmpty(el) {
  for (const child of el.childNodes || []) {
    if (child.nodeType === 1) return false;
    if (child.nodeType === 3 && (child.nodeValue ?? child.textContent ?? '').trim() !== '') return false;
  }
  return true;
}

function createAlertTitle(doc, kind, titleText) {
  const titleEl = doc.createElement('p');
  titleEl.className = 'markdown-alert-title';
  const createSvg = (tag) => (typeof doc.createElementNS === 'function' ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag));
  const svg = createSvg('svg');
  svg.setAttribute('class', 'markdown-alert-icon');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  const path = createSvg('path');
  path.setAttribute('d', ALERT_ICON_PATHS[kind] || ALERT_ICON_PATHS.note);
  svg.append(path);
  const label = doc.createElement('span');
  label.textContent = titleText;
  titleEl.append(svg, label);
  return titleEl;
}

export function decorateGithubAlerts(root) {
  if (!root?.querySelectorAll) return;
  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc) return;
  for (const bq of root.querySelectorAll('blockquote')) {
    if (bq.classList?.contains('markdown-alert')) continue;
    const firstP = firstElementChildOf(bq);
    if (!firstP || firstP.tagName !== 'P') continue;
    let firstText = null;
    for (const child of firstP.childNodes || []) {
      if (child.nodeType === 3) {
        if ((child.nodeValue ?? child.textContent ?? '') !== '') { firstText = child; break; }
      } else {
        break;
      }
    }
    if (!firstText) continue;
    const raw = firstText.nodeValue ?? firstText.textContent ?? '';
    const match = raw.match(ALERT_MARKER_RE);
    if (!match) continue;
    const spec = ALERT_TYPES[match[1].toUpperCase()];
    if (!spec) continue;

    const sameLineRaw = match[2] || '';
    const sameLine = sameLineRaw.trim();
    const hasNewline = Boolean(match[3]);
    const restOfText = match[4] || '';
    const nextSib = nextNodeAfter(firstP, firstText);
    const nextIsBr = Boolean(nextSib && nextSib.nodeType === 1 && nextSib.tagName === 'BR');
    const hasMoreBlocks = hasElementAfter(bq, firstP);

    let title = spec.label;
    let nextValue = '';
    let dropBr = false;

    if (sameLine) {
      if (hasNewline) {
        title = sameLine;
        nextValue = restOfText;
      } else if (nextIsBr) {
        title = sameLine;
        nextValue = '';
        dropBr = true;
      } else if (!nextSib && hasMoreBlocks) {
        title = sameLine;
        nextValue = '';
      } else {
        // Inline body on the same line (e.g. `> [!WARNING] Watch out`)
        nextValue = sameLineRaw.replace(/^[ \t]+/, '');
      }
    } else if (hasNewline) {
      nextValue = restOfText;
    } else if (nextIsBr) {
      nextValue = '';
      dropBr = true;
    } else {
      nextValue = '';
    }

    if (nextValue) {
      if ('nodeValue' in firstText) firstText.nodeValue = nextValue;
      else firstText.textContent = nextValue;
    } else {
      removeNode(firstP, firstText);
    }

    if (dropBr && nextSib) {
      const afterBr = nextNodeAfter(firstP, nextSib);
      removeNode(firstP, nextSib);
      if (afterBr && afterBr.nodeType === 3) {
        const afterRaw = afterBr.nodeValue ?? afterBr.textContent ?? '';
        const cleaned = afterRaw.replace(/^\r?\n/, '');
        if (cleaned) {
          if ('nodeValue' in afterBr) afterBr.nodeValue = cleaned;
          else afterBr.textContent = cleaned;
        } else {
          removeNode(firstP, afterBr);
        }
      }
    }

    if (isNodeEmpty(firstP)) removeNode(bq, firstP);

    bq.classList.add('markdown-alert', `markdown-alert-${spec.kind}`);
    bq.setAttribute('data-alert', spec.kind);
    if (bq.dataset && bq.dataset.alert !== spec.kind) bq.dataset.alert = spec.kind;

    const titleEl = createAlertTitle(doc, spec.kind, title);
    if (typeof bq.prepend === 'function') bq.prepend(titleEl);
    else if (typeof bq.insertBefore === 'function') bq.insertBefore(titleEl, bq.firstChild || null);
  }
}

export async function renderMarkdown(element, text, toHtml, { document: own = false, imageUrl = null, katexOutput = 'html', decorateCodeAndRuby = true, decorateRuby = decorateCodeAndRuby, current = () => true } = {}) {
  const marker = `NCTABLE${Math.random().toString(36).slice(2, 10)}`;
  const tables = own ? htmlTablesToPipes(text, marker) : { text, tables: [] };
  const prepared = own ? htmlImagesToMarkdown(tables.text) : tables.text;
  const html = await toHtml(normalizeMarkdown(prepared, { links: !own }));
  if (!current()) return;
  const inert = element.ownerDocument.implementation.createHTMLDocument('').createElement('div');
  inert.innerHTML = html;
  applyTableMerges(inert, marker, tables.tables);
  await Promise.all([...inert.querySelectorAll('img')].map(async (img) => {
    const src = img.getAttribute('src') || '';
    if (/^(https:|data:image\/)/i.test(src)) return;
    let path = src;
    try { path = decodeURIComponent(src); } catch {   }
    const url = own && src && imageUrl ? await Promise.resolve(imageUrl(path)).catch(() => null) : null;
    if (url) { img.setAttribute('src', url); img.dataset.file = path; return; }
    const note = element.ownerDocument.createElement('span');
    note.className = 'md-image-missing';
    note.textContent = img.getAttribute('alt') ? `🖼 ${img.getAttribute('alt')}` : '🖼 image';
    if (own && src) note.title = `${path}: this picture is not available here`;
    img.replaceWith(note);
  }));
  if (!current()) return;
  highlightElement(inert);
  element.replaceChildren(...inert.childNodes);
  decorateGithubAlerts(element);
  for (const a of element.querySelectorAll('a')) {
    const rawHref = a.getAttribute('href') || '';
    const wiki = parseWikilinkHref(rawHref);
    if (wiki) {
      a.classList.add('nc-wikilink');
      a.setAttribute('href', wiki.href);
      a.dataset.wikilink = wiki.wikilink;
      if (wiki.anchor) a.dataset.wikilinkAnchor = wiki.anchor;
      a.title ||= wiki.anchor ? `${wiki.target} # ${wiki.anchor}` : wiki.target;
      continue;
    }
    const resolved = own
      ? (/^(https?:|mailto:)/i.test(rawHref) ? { external: true } : /^notecomplete:/i.test(rawHref) ? { href: rawHref, notecomplete: true } : null)
      : resolveAiLink(a.textContent, rawHref);
    if (resolved?.external) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    } else if (resolved?.notecomplete) {
      a.setAttribute('href', resolved.href);
      a.title ||= 'Open in NoteComplete';
    } else if (resolved?.localFile) {
      a.setAttribute('href', resolved.href);
      a.dataset.localFile = resolved.localFile;
      if (resolved.page) a.dataset.page = String(resolved.page);
      a.title ||= resolved.page ? `Open ${resolved.localFile} (page ${resolved.page})` : `Open ${resolved.localFile}`;
    } else if (resolved?.page) {
      a.setAttribute('href', resolved.href);
      a.dataset.page = String(resolved.page);
      a.title ||= `Go to page ${resolved.page}`;
    } else if (resolved?.aiFile) {
      a.setAttribute('href', resolved.href);
      a.dataset.aiFile = resolved.aiFile;
      a.title ||= 'Show attached image';
    } else if (resolved?.image) {
      a.setAttribute('href', '#ai-image');
      a.dataset.aiImage = resolved.image;
      a.title ||= 'Show image';
    } else if (!own && !(a.getAttribute('href') || '').startsWith('#')) {
      a.setAttribute('href', '#');
    }
  }
  if (decorateCodeAndRuby) decorateCodeBlocks(element);
  if (decorateRuby && /[\u3400-\u9fff]/.test(element.textContent)) import('./chinese/ruby.js').then(m => m.rubyElement(element)).catch(() => {});
  const maths = element.querySelectorAll('.math');
  if (!maths.length) return;
  const tex = await loadKatex().catch(() => null);
  if (!tex || !current()) return;
  for (const span of maths) {
    const source = span.textContent;
    span.dataset.tex = source;
    const displayMode = span.classList.contains('math-display');
    tex.render(normalizeTex(source, displayMode), span, { displayMode, throwOnError: false, output: katexOutput });
  }
}

const SYMBOLS = {
  rightarrow: '→', to: '→', leftarrow: '←', gets: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', implies: '⇒', iff: '⇔', mapsto: '↦',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝',
  infty: '∞', sum: 'Σ', prod: 'Π', int: '∫', sqrt: '√', partial: '∂', nabla: '∇', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅',
  forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨', oplus: '⊕', otimes: '⊗', ldots: '…', cdots: '⋯', dots: '…', degree: '°', circ: '∘',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Omega: 'Ω',
};
export function texToText(tex) {
  return normalizeTex(tex)
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
    .replace(/\\([A-Za-z]+)/g, (whole, name) => SYMBOLS[name] ?? whole.slice(1))
    .replace(/\^\{([^}]*)\}/g, '^$1').replace(/_\{([^}]*)\}/g, '_$1')
    .replace(/\\[,;:! ]/g, ' ').replace(/[{}]/g, '')
    .trim();
}

export function plainText(markdown) {
  return stripHighlights(normalizeMarkdown(markdown))
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => texToText(tex))
    .replace(/\$([^$\n]+?)\$/g, (_, tex) => texToText(tex))
    .split('\n')
    .filter(line => !/^\s*```/.test(line))
    .map(line => line
      .replace(/^(\s*)[*+-]\s+/, '$1• ')
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s{0,3}>\s?/, '')
      .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, '$1$2')
      .replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
