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
  const rewriteSegment = segment0 => linkWikilinks(linkBarePaths(segment0)
    .replace(/(!?)\[([^\]]*)\]\(<([^>\n]+)>\)/g, (whole, bang, label, url) => rewriteLink(whole, bang, label, url))
    .replace(/(!?)\[([^\]]*)\]\(((?:file:\/\/|\/|[A-Za-z]:[/\\])(?:[^()\n]|\([^()\n]*\))+?)(?:\s+"[^"]*")?\)/g, (whole, bang, label, url) => rewriteLink(whole, bang, label, url))
    .replace(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (whole, bang, label, url) => rewriteLink(whole, bang, label, url))
    .replace(/(?<!\\)(\\{1,2})\[([\s\S]+?)\1\]|(?<!\\)(\\{1,2})\(([^\n]+?)\3\)|(?<!\\)\$\$([\s\S]+?)\$\$|(?<!\\)\$(?!\$)\s*((?:\\.|[^\\$\n])+?)\s*\$(?![$\d])/g, (whole, _bracket, displayBracket, _paren, inlineParen, displayDollar, inlineDollar) => {
      if (displayBracket != null) return `$$\n${displayBracket.trim().replace(/\n\s*\n/g, '\n')}\n$$`;
      if (inlineParen != null) return `$${inlineParen.trim()}$`;
      if (displayDollar != null) return `$$${displayDollar.replace(/\n\s*\n/g, '\n')}$$`;
      if (inlineDollar != null && !/^\d+\s+[A-Za-z]{2,}/.test(inlineDollar.trim())) return `$${inlineDollar.trim()}$`;
      return whole;
    }));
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
  if (!/<img\b/i.test(s)) return s;
  return s
    .split(CODE_SPLIT_RE)
    .map((part, i) => {
      if (i % 2 === 1 || !/<img\b/i.test(part)) return part;
      let out = part.replace(HTML_A_IMG_RE, (whole, h1, h2, attrs) => {
        const mdImg = imgAttrsToMd(attrs);
        const href = decodeBasicEntities(h1 ?? h2 ?? '').trim();
        if (!mdImg || !href) return whole;
        const safeHref = /[\s()]/.test(href) ? `<${href}>` : href;
        return `[${mdImg}](${safeHref})`;
      });
      out = out.replace(HTML_IMG_RE, (whole, attrs) => imgAttrsToMd(attrs) || whole);
      out = out.replace(HTML_P_IMG_RE, (whole, inner) => (inner.includes('![') ? `\n\n${inner.trim()}\n\n` : whole));
      return out;
    })
    .join('');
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
