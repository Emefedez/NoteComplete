/**
 * Pure, fast Typst source indexing, bidirectional editor <-> SVG preview sync,
 * and diagnostic formatting helpers.
 */

export function isTypstName(name) {
  return /\.typ$/i.test(String(name || ''));
}

export const TYPST_COVER_MARKER = 'data-cover="typst1"';

export function isTypstCoverUrl(url) {
  const s = String(url || '');
  if (!s) return false;
  return s.includes(encodeURIComponent(TYPST_COVER_MARKER)) || s.includes(TYPST_COVER_MARKER);
}

export function typstCoverDataUrl(svgText) {
  const raw = String(svgText || '').trim();
  if (!raw) return null;
  const openMatch = /<svg\b[^>]*>/i.exec(raw);
  if (!openMatch) return null;
  const openTag = openMatch[0];
  const taggedSvg = openTag.includes(TYPST_COVER_MARKER)
    ? raw
    : raw.slice(0, openMatch.index)
      + openTag.replace(/^<svg\b/i, (m) => `${m} ${TYPST_COVER_MARKER}`)
      + raw.slice(openMatch.index + openTag.length);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(taggedSvg)}`;
}

const NON_ASCII_RE = /[^\x00-\x7f]/;
const NEEDS_NFD_RE = /[\u00c0-\u024f\u0300-\u036f\u1e00-\u1eff]/;
const DIACRITIC_RE = /\p{M}/gu;
const WS_RE = /\s+/g;
const MULTI_WS_RE = /\s\s|[\t\r\n]/;
const UNICODE_TOKEN_SPLIT_RE = /[^\p{L}\p{N}]+/u;
const LINK_LABEL_RE = /#link\([^)]*\)\[([^\]]*)\]/g;
const LINK_URL_RE = /#link\(\s*"([^"]*)"\s*\)/g;
const STYLED_CALL_RE = /#(?:emph|strong|underline|smallcaps|highlight|strike|overline|sub|super|text|box|block|align|pad|heading|grid\.cell)\s*(?:\([^)]*\))?\s*\[([^\]]*)\]/g;
const SIMPLE_CALL_RE = /#[A-Za-z_][\w.-]*\([^)]*\)/g;
const ESCAPE_PUNCT_RE = /\\([*_#@$\\[\]()])/g;
const BOLD_RE = /\*([^*\n]+)\*/g;
const ASCII_ITALIC_RE = /(^|[^A-Za-z0-9])_([^_\n]+)_(?=$|[^A-Za-z0-9])/g;
const UNICODE_ITALIC_RE = /(^|[^\p{L}\p{N}])_([^_\n]+)_(?=$|[^\p{L}\p{N}])/gu;
const CODE_RE = /`([^`\n]+)`/g;
const LIST_MARKER_RE = /^\s*[-+/]\s+/;
const CONTENT_BLOCK_RE = /^\s*\[(.*)\]\s*,?\s*$/;
const ASCII_WORD2_RE = /[A-Za-z0-9]{2}/;
const UNICODE_WORD2_RE = /[\p{L}\p{N}]{2}/u;
const HAN_RE = /[\p{Script=Han}]/u;
const LET_UNESCAPE_RE = /\\(["\\ntr])/g;
const LINE_SPLIT_RE = /\r?\n/;
const SCOPE_SVG_RE = /\b(id="|href="#|url\(#)/g;

/**
 * Normalize text for accent-insensitive, case-insensitive matching.
 * Handles Spanish/European diacritics (á, é, í, ó, ú, ñ, ü, etc.).
 */
export function normalizeTypstText(text) {
  let s = String(text || '');
  if (!s) return '';
  if (NEEDS_NFD_RE.test(s)) {
    s = s.normalize('NFD').replace(DIACRITIC_RE, '');
  }
  s = s.toLowerCase().trim();
  return MULTI_WS_RE.test(s) ? s.replace(WS_RE, ' ') : s;
}

function tokenizeNormalized(norm) {
  if (!norm) return [];
  if (!NON_ASCII_RE.test(norm)) {
    const long = [];
    let short = null;
    const len = norm.length;
    let start = -1;
    for (let i = 0; i <= len; i++) {
      const c = i < len ? norm.charCodeAt(i) : 0;
      const isAlnum = (c >= 97 && c <= 122) || (c >= 48 && c <= 57);
      if (isAlnum) {
        if (start === -1) start = i;
      } else if (start !== -1) {
        const tokLen = i - start;
        if (tokLen >= 2) {
          long.push(norm.slice(start, i));
        } else if (long.length === 0) {
          if (!short) short = [];
          short.push(norm.slice(start, i));
        }
        start = -1;
      }
    }
    return long.length ? long : (short || []);
  }
  const raw = norm.split(UNICODE_TOKEN_SPLIT_RE);
  const long = [];
  let hasAny = false;
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i];
    if (!t) continue;
    hasAny = true;
    if (t.length >= 2) long.push(t);
  }
  if (long.length) return long;
  if (!hasAny) return [];
  const short = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i]) short.push(raw[i]);
  }
  return short;
}

/**
 * Strip line comment `// ...` outside of double-quoted strings and URLs (`://`).
 */
function stripLineComment(line) {
  if (line.indexOf('//') === -1) return line;
  let inString = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && inString) {
      i++;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString && ch === '/' && line[i + 1] === '/') {
      if (i > 0 && line[i - 1] === ':') continue; // keep http://, https://
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * Strip common Typst inline markup so plain readable text remains for matching.
 */
export function stripTypstMarkup(raw) {
  let s = stripLineComment(String(raw || ''));

  if (s.indexOf('#') !== -1) {
    // Unwrap #link("...")[label] -> label, and #link("...") -> url
    if (s.indexOf('#link(') !== -1) {
      s = s.replace(LINK_LABEL_RE, '$1');
      s = s.replace(LINK_URL_RE, '$1');
    }

    // Unwrap common styled content calls like #emph[x], #strong[x], #text(...)[x], etc.
    if (s.indexOf('[') !== -1) {
      for (let pass = 0; pass < 3; pass++) {
        const next = s.replace(STYLED_CALL_RE, '$1');
        if (next === s) break;
        s = next;
      }
    }

    // Remove remaining simple #ident(...) function calls without content brackets (e.g. #h(1fr), #v(4pt))
    if (s.indexOf('(') !== -1) {
      s = s.replace(SIMPLE_CALL_RE, ' ');
    }
  }

  // Unescape Typst escaped punctuation (\*, \_, \#, \@, \$, \\)
  if (s.indexOf('\\') !== -1) {
    s = s.replace(ESCAPE_PUNCT_RE, '$1');
  }

  // Strip *bold*, _italic_, `code`
  if (s.indexOf('*') !== -1) {
    s = s.replace(BOLD_RE, '$1');
  }
  if (s.indexOf('_') !== -1) {
    s = s.replace(NON_ASCII_RE.test(s) ? UNICODE_ITALIC_RE : ASCII_ITALIC_RE, '$1$2');
  }
  if (s.indexOf('`') !== -1) {
    s = s.replace(CODE_RE, '$1');
  }

  // Strip leading list markers (- , + , / ) and content-block wrappers
  s = s.trim();
  const c0 = s.charCodeAt(0);
  if (c0 === 45 || c0 === 43 || c0 === 47) {
    s = s.replace(LIST_MARKER_RE, '');
  }
  if (s.charCodeAt(0) === 91) {
    s = s.replace(CONTENT_BLOCK_RE, '$1').trim();
  }

  return MULTI_WS_RE.test(s) ? s.replace(WS_RE, ' ') : s;
}

const PREAMBLE_RE = /^\s*#?(?:set|show|import|include|pagebreak|colbreak|counter|state|context)\b/;
const PURE_SYNTAX_RE = /^[\s{}()[\],;:#*_=+\\/-]*$/;
const HEADING_RE = /^\s*(=+)\s+(.+)$/;
const LET_STRING_RE = /^\s*#?let\s+([A-Za-z_][\w-]*)\s*=\s*"((?:[^"\\]|\\.)*)"/;
const LET_CONTENT_RE = /^\s*#?let\s+([A-Za-z_][\w-]*)\s*=\s*\[([^\]]+)\]/;
const LET_OTHER_RE = /^\s*#?let\s+[A-Za-z_][\w-]*\s*(?:\([^)]*\))?\s*=/;

/**
 * Build a lightweight O(N) line index of a Typst document:
 * - headings (`= Title`, `== Sub`)
 * - `#let name = "..."` string values (and `#let name = [...]`)
 * - meaningful text lines (stripped of Typst markup)
 */
export function indexTypstSource(source) {
  const text = String(source || '');
  const lines = text.length ? text.split(LINE_SPLIT_RE) : [''];
  const entries = [];
  const byLine = new Map();
  const tokenToEntries = new Map();

  let inBlockComment = false;
  let firstContentLine = 0;
  let lastContentLine = 0;

  for (let i = 0; i < lines.length; i++) {
    let raw = lines[i];
    const lineNo = i + 1;

    // Handle /* ... */ block comments
    if (inBlockComment) {
      const end = raw.indexOf('*/');
      if (end < 0) continue;
      raw = raw.slice(end + 2);
      inBlockComment = false;
    }
    while (true) {
      const start = raw.indexOf('/*');
      if (start < 0) break;
      const end = raw.indexOf('*/', start + 2);
      if (end < 0) {
        raw = raw.slice(0, start);
        inBlockComment = true;
        break;
      }
      raw = raw.slice(0, start) + ' ' + raw.slice(end + 2);
    }

    const trimmed = raw.trim();
    if (!trimmed || (trimmed.charCodeAt(0) === 47 && trimmed.charCodeAt(1) === 47)) continue;

    let entry = null;
    const c0 = trimmed.charCodeAt(0);

    if (c0 === 61) { // '='
      const headingMatch = HEADING_RE.exec(raw);
      if (headingMatch) {
        const clean = stripTypstMarkup(headingMatch[2]);
        if (clean) {
          entry = {
            line: lineNo,
            kind: 'heading',
            level: headingMatch[1].length,
            raw,
            text: clean,
          };
        }
      }
    }

    const maybeLet = !entry && (c0 === 35 || c0 === 108); // '#' or 'l'
    if (maybeLet) {
      const letStr = LET_STRING_RE.exec(raw);
      if (letStr) {
        const unescaped = letStr[2].replace(LET_UNESCAPE_RE, (_, c) => (
          c === 'n' ? ' ' : c === 't' ? ' ' : c === 'r' ? '' : c
        )).replace(WS_RE, ' ').trim();
        if (unescaped) {
          entry = {
            line: lineNo,
            kind: 'let',
            varName: letStr[1],
            raw,
            text: unescaped,
          };
        }
      }
    }

    if (maybeLet && !entry) {
      const letContent = LET_CONTENT_RE.exec(raw);
      if (letContent) {
        const clean = stripTypstMarkup(letContent[2]);
        if (clean) {
          entry = {
            line: lineNo,
            kind: 'let',
            varName: letContent[1],
            raw,
            text: clean,
          };
        }
      }
    }

    if (!entry) {
      if ((c0 === 35 || c0 === 115 || c0 === 105 || c0 === 112 || c0 === 99) && PREAMBLE_RE.test(trimmed)) continue;
      if (maybeLet && LET_OTHER_RE.test(trimmed)) continue;
      const clean = stripTypstMarkup(raw);
      if (!clean || PURE_SYNTAX_RE.test(clean)) continue;
      if (!ASCII_WORD2_RE.test(clean) && !UNICODE_WORD2_RE.test(clean) && !HAN_RE.test(clean)) continue;
      entry = {
        line: lineNo,
        kind: 'text',
        raw,
        text: clean,
      };
    }

    if (entry) {
      entry.norm = normalizeTypstText(entry.text);
      entry.tokens = tokenizeNormalized(entry.norm);
      if (!entry.norm) continue;
      entries.push(entry);
      byLine.set(lineNo, entry);
      if (!firstContentLine) firstContentLine = lineNo;
      lastContentLine = lineNo;

      const tokens = entry.tokens;
      for (let ti = 0; ti < tokens.length; ti++) {
        const tok = tokens[ti];
        let bucket = tokenToEntries.get(tok);
        if (!bucket) {
          tokenToEntries.set(tok, [entry]);
        } else if (bucket[bucket.length - 1] !== entry) {
          bucket.push(entry);
        }
      }
    }
  }

  return {
    totalLines: lines.length,
    firstContentLine: firstContentLine || 1,
    lastContentLine: lastContentLine || lines.length,
    entries,
    byLine,
    tokenToEntries,
  };
}

function clamp01(v) {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

function lineFraction(index, lineNumber) {
  const total = Math.max(1, index?.totalLines || 1);
  const start = index?.firstContentLine || 1;
  const end = Math.max(start, index?.lastContentLine || total);
  const clamped = Math.max(1, Math.min(total, lineNumber));
  if (end <= start) return total <= 1 ? 0 : (clamped - 1) / (total - 1);
  if (clamped <= start) return 0;
  if (clamped >= end) return 1;
  return (clamped - start) / (end - start);
}

function findNearestEntry(index, lineNumber) {
  if (!index?.entries?.length) return null;
  const direct = index.byLine?.get(lineNumber);
  if (direct) return direct;
  let best = null;
  let bestDist = Infinity;
  for (const entry of index.entries) {
    const d = Math.abs(entry.line - lineNumber);
    if (d < bestDist) {
      bestDist = d;
      best = entry;
    } else if (entry.line > lineNumber && d > bestDist) {
      break;
    }
  }
  return bestDist <= 6 ? best : null;
}

const normalizedPagesCache = new WeakMap();

function normalizePageSnippets(pageTexts) {
  if (!Array.isArray(pageTexts)) return [];
  const cached = normalizedPagesCache.get(pageTexts);
  if (cached && cached.len === pageTexts.length && cached.first === pageTexts[0]) {
    return cached.pages;
  }
  const pages = pageTexts.map((page) => {
    if (typeof page === 'string') {
      const parts = page.split(LINE_SPLIT_RE).map((s) => s.trim()).filter(Boolean);
      return parts.map((text, idx) => {
        const norm = normalizeTypstText(text);
        return {
          text,
          norm,
          tokens: tokenizeNormalized(norm),
          snippetIndex: idx,
          ratioY: parts.length > 1 ? idx / (parts.length - 1) : 0.5,
        };
      });
    }
    if (Array.isArray(page)) {
      return page.map((item, idx) => {
        const text = typeof item === 'string' ? item : String(item?.text || '');
        const norm = normalizeTypstText(text);
        const ratioY = typeof item === 'object' && Number.isFinite(item?.ratioY)
          ? clamp01(item.ratioY)
          : (page.length > 1 ? idx / (page.length - 1) : 0.5);
        return {
          text,
          norm,
          tokens: tokenizeNormalized(norm),
          snippetIndex: typeof item === 'object' && Number.isInteger(item?.elementIndex) ? item.elementIndex : idx,
          ratioY,
        };
      }).filter((s) => s.norm);
    }
    if (page && typeof page === 'object') {
      if (Array.isArray(page.snippets)) return normalizePageSnippets([page.snippets])[0];
      if (typeof page.text === 'string') return normalizePageSnippets([page.text])[0];
    }
    return [];
  });
  normalizedPagesCache.set(pageTexts, { len: pageTexts.length, first: pageTexts[0], pages });
  return pages;
}

/**
 * Given a 1-based editor line and rendered SVG page texts/snippets,
 * find the best matching page & snippet to scroll and highlight in preview.
 * Priority: exact phrase > heading/token overlap > proportional line fallback.
 */
export function findPreviewMatchForLine(index, lineNumber, pageTexts = []) {
  const totalLines = Math.max(1, index?.totalLines || 1);
  const clampedLine = Math.max(1, Math.min(totalLines, Math.round(Number(lineNumber) || 1)));
  const totalPages = Math.max(1, Array.isArray(pageTexts) ? pageTexts.length : 1);
  const frac = lineFraction(index, clampedLine);
  const fallbackPage = Math.min(totalPages - 1, Math.floor(frac * totalPages));
  const fallbackRatioY = Math.max(0.04, Math.min(0.96, frac * totalPages - fallbackPage));

  const entry = findNearestEntry(index, clampedLine);
  const pages = normalizePageSnippets(pageTexts);
  const hasAnySnippets = pages.some((p) => p.length > 0);

  if (entry && entry.norm && hasAnySnippets) {
    const entryTokenSet = new Set(entry.tokens);
    let best = null;

    for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
      const snippets = pages[pageIndex];
      for (const snip of snippets) {
        let score = 0;
        let strategy = '';

        // 1. Exact phrase match
        if (snip.norm === entry.norm) {
          score = 150;
          strategy = 'exact';
        } else if (entry.norm.length >= 3 && snip.norm.includes(entry.norm)) {
          const ratio = entry.norm.length / Math.max(1, snip.norm.length);
          score = 110 + 30 * ratio;
          strategy = 'exact';
        } else if (snip.norm.length >= 4 && entry.norm.includes(snip.norm)) {
          const ratio = snip.norm.length / Math.max(1, entry.norm.length);
          score = 95 + 25 * ratio;
          strategy = 'exact';
        } else if (entryTokenSet.size > 0 && snip.tokens.length > 0) {
          // 2. Heading / token overlap
          let overlap = 0;
          const seen = new Set();
          for (const tok of snip.tokens) {
            if (!seen.has(tok) && entryTokenSet.has(tok)) {
              seen.add(tok);
              overlap++;
            }
          }
          const minNeeded = entryTokenSet.size >= 3 ? 2 : 1;
          if (overlap >= minNeeded) {
            const recall = overlap / entryTokenSet.size;
            const precision = overlap / Math.max(1, new Set(snip.tokens).size);
            score = 55 * recall + 25 * precision;
            strategy = 'tokens';
          }
        }

        if (score > 0) {
          if (entry.kind === 'heading') score += 12;
          else if (entry.kind === 'let') score += 8;

          const snipFrac = (pageIndex + snip.ratioY) / totalPages;
          score += 10 * (1 - Math.abs(snipFrac - frac));

          if (!best || score > best.score) {
            best = {
              pageIndex,
              snippetIndex: snip.snippetIndex,
              text: snip.text,
              ratioY: snip.ratioY,
              score,
              strategy,
              line: entry.line,
            };
          }
        }
      }
    }

    if (best && best.score >= 30) {
      return best;
    }
  }

  // 3. Proportional line fallback
  return {
    pageIndex: fallbackPage,
    snippetIndex: -1,
    text: entry?.text || '',
    ratioY: fallbackRatioY,
    score: 0,
    strategy: 'fallback',
    line: clampedLine,
  };
}

/**
 * Given text clicked in the SVG preview + pageIndex + totalPages + ratioY,
 * return the best 1-based source line number in the editor.
 */
export function findSourceLineForPreviewClick(index, clickedText, pageIndex = 0, totalPages = 1, ratioY = 0.5) {
  const totalLines = Math.max(1, index?.totalLines || 1);
  const safePages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.max(0, Math.min(safePages - 1, Math.floor(Number(pageIndex) || 0)));
  const safeRatio = clamp01(ratioY);
  const expectedFrac = (safePage + safeRatio) / safePages;

  const start = index?.firstContentLine || 1;
  const end = Math.max(start, index?.lastContentLine || totalLines);
  const fallbackLine = Math.max(
    1,
    Math.min(totalLines, Math.round(start + expectedFrac * Math.max(0, end - start))),
  );

  const qNorm = normalizeTypstText(clickedText);
  if (!qNorm || !index?.entries?.length) return fallbackLine;

  const qTokens = tokenizeNormalized(qNorm);
  const qTokenSet = new Set(qTokens);

  // Gather candidate entries via inverted index when large, else scan all entries
  let candidates;
  if (index.entries.length > 200 && index.tokenToEntries?.size && qTokens.length) {
    const set = new Set();
    for (const tok of qTokenSet) {
      const bucket = index.tokenToEntries.get(tok);
      if (bucket) {
        for (const e of bucket) set.add(e);
      }
    }
    candidates = set.size ? [...set] : index.entries;
  } else {
    candidates = index.entries;
  }

  let bestLine = fallbackLine;
  let bestScore = 0;

  for (const entry of candidates) {
    let score = 0;

    if (entry.norm === qNorm) {
      score = 150;
    } else if (qNorm.length >= 3 && entry.norm.includes(qNorm)) {
      const ratio = qNorm.length / Math.max(1, entry.norm.length);
      score = 105 + 30 * ratio;
    } else if (entry.norm.length >= 3 && qNorm.includes(entry.norm)) {
      const ratio = entry.norm.length / Math.max(1, qNorm.length);
      score = 95 + 25 * ratio;
    } else if (qTokenSet.size > 0 && entry.tokens.length > 0) {
      let overlap = 0;
      const seen = new Set();
      for (const tok of entry.tokens) {
        if (!seen.has(tok) && qTokenSet.has(tok)) {
          seen.add(tok);
          overlap++;
        }
      }
      if (overlap > 0) {
        const recall = overlap / qTokenSet.size;
        const precision = overlap / Math.max(1, new Set(entry.tokens).size);
        score = 60 * recall + 25 * precision;
      }
    }

    if (score > 0) {
      if (entry.kind === 'heading') score += 12;
      else if (entry.kind === 'let') score += 10;

      const eFrac = lineFraction(index, entry.line);
      score += 10 * (1 - Math.abs(eFrac - expectedFrac));

      if (score > bestScore) {
        bestScore = score;
        bestLine = entry.line;
      }
    }
  }

  return bestScore >= 25 ? bestLine : fallbackLine;
}

/**
 * Format Typst compiler errors & warnings into compact UI items:
 * `{ severity: 'error' | 'warning', label, line, col, hint }`.
 */
export function formatDiagnostics(errors = [], warnings = []) {
  const out = [];
  const push = (list, defaultSeverity) => {
    if (!Array.isArray(list)) return;
    for (const d of list) {
      if (!d) continue;
      const severity = d.severity === 'error' || d.severity === 'warning' ? d.severity : defaultSeverity;
      const rawMsg = typeof d === 'string' ? d : String(d.message || d.label || '');
      const label = rawMsg.replace(/\s+/g, ' ').trim() || (severity === 'error' ? 'Compilation error' : 'Compiler warning');
      const line = Number.isInteger(d.line) && d.line > 0 ? d.line : null;
      const col = Number.isInteger(d.col) && d.col > 0 ? d.col : null;
      const hint = typeof d.hint === 'string' ? d.hint.replace(/\s+/g, ' ').trim() : '';
      out.push({ severity, label, line, col, hint });
    }
  };
  push(errors, 'error');
  push(warnings, 'warning');
  return out;
}

/**
 * Prefix SVG element IDs and internal references per page to prevent
 * cross-page ID collisions when multiple Typst SVGs are inlined in the DOM.
 */
export function scopeSvgIds(svgText, pageIndex) {
  const prefix = `tp${pageIndex}_`;
  return String(svgText || '').replace(SCOPE_SVG_RE, `$1${prefix}`);
}
