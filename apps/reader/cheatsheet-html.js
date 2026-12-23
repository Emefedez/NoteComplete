import { COPY_ICON, DONE_ICON, PAPER_COPY_CSS } from './code-copy.js';
import { renderRichExamHtml } from './exam-html.js';

export const CHEATSHEET_FOCUS_MODES = [
  { id: 'balanced', label: 'Balanced (formulas, rules, code & tables)', hint: 'Compact mix of key rules, formulas, tables and short code patterns' },
  { id: 'traps', label: 'Exam traps & formulas', hint: 'Prioritizes edge cases, common mistakes, formulas and quick checklists' },
  { id: 'code', label: 'Code & patterns first', hint: 'Prioritizes copy-ready code snippets, APIs, registers and workflows' },
  { id: 'tables', label: 'Definitions & comparison tables', hint: 'Prioritizes ultra-compact tables, classifications and definitions' },
];

export const SECTION_COLORS = [
  '#1f4e79', '#6a1b9a', '#00695c', '#9a3412', '#1b5e20',
  '#37474f', '#880e4f', '#0d47a1', '#4e342e', '#283593',
];

const SECTION_PATTERNS = ['dots', 'diag', 'bars', 'grid', 'double', 'ring'];

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineFormat(text) {
  const s = String(text ?? '');
  if (s.includes('$')) {
    return renderRichExamHtml(s).replace(/__([^_\n]+)__/g, '<u>$1</u>');
  }
  let out = esc(s);
  out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  out = out.replace(/__([^_\n]+)__/g, '<u>$1</u>');
  out = out.replace(/\*([^*\n]+)\*/g, '<i>$1</i>');
  return out;
}

export function cheatsheetPrompt({
  title = 'Cheatsheet',
  maxPages = 2,
  columns = 2,
  focus = 'balanced',
  priorities = '',
  language = 'auto',
  sourceBundle = '',
} = {}) {
  const pages = Math.max(0, Math.min(12, Math.round(Number(maxPages) || 0)));
  const cols = Number(columns) === 1 ? 1 : 2;
  const wordsPerPage = cols === 2 ? 700 : 520;
  const wordBudget = pages > 0 ? pages * wordsPerPage : 1800;
  const focusInfo = CHEATSHEET_FOCUS_MODES.find((m) => m.id === focus) || CHEATSHEET_FOCUS_MODES[0];

  return [
    'You are building a hyper-compact, exam-ready A4 cheatsheet ("chuleta") from the provided study sources.',
    'Return ONLY valid JSON (no markdown fences, no commentary outside JSON) matching this exact schema:',
    '{',
    '  "title": "Short cheatsheet title",',
    '  "subtitle": "Optional compact legend / rule #1 / golden summary line",',
    '  "sections": [',
    '    {',
    '      "id": "sec-1",',
    '      "title": "1 · SECTION NAME",',
    '      "source": "Optional compact source ref e.g. P1 pp.5-9 · Ch.3",',
    '      "priority": "high" | "normal" | "low",',
    '      "blocks": [',
    '        { "type": "list", "ordered": false, "title": "Optional subheading", "items": ["**Key:** compact bullet with `code` and __critical underlined__"] },',
    '        { "type": "table", "title": "Optional subheading", "headers": ["Col A", "Col B"], "rows": [["val", "`code`"]], "span": false },',
    '        { "type": "code", "title": "Optional subheading", "lang": "c", "code": "// Prefix critical lines with @@k , green with @@g , purple with @@t \\n@@k int x = 0;", "span": false },',
    '        { "type": "key", "title": "Golden rules", "text": "Concise high-value rule or formula" },',
    '        { "type": "bad", "title": "Common trap", "text": "Pitfall to avoid on the exam" },',
    '        { "type": "text", "title": "Optional subheading", "text": "Short dense paragraph" }',
    '      ]',
    '    }',
    '  ]',
    '}',
    '',
    'CRITICAL REQUIREMENTS:',
    title ? `- Title: "${title}".` : '',
    pages > 0
      ? `- STRICT PAGE BUDGET: Must fit cleanly within AT MOST ${pages} A4 page${pages === 1 ? '' : 's'} (${cols === 2 ? 'dual-column' : 'single-column'} layout, ~${wordBudget} words total). Cut filler aggressively; prefer compact tables, formulas, one-line bullets, and minimal complete code templates.`
      : '- Keep it ultra-compact, dense, and zero-fluff for A4 printing.',
    `- Focus mode: ${focusInfo.label} — ${focusInfo.hint}.`,
    priorities?.trim()
      ? `- USER PRIORITY TOPICS (give these "priority": "high" and allocate the most space/detail to them based on the source files): ${priorities.trim()}`
      : '- Mark the highest-yield / most exam-critical sections with "priority": "high", core material "normal", and optional reference "low".',
    language && language !== 'auto'
      ? `- Write every word strictly in ${language}.`
      : '- Keep the exact primary language of the source material.',
    '- Cite exact source file names / page numbers in each section\'s "source" field whenever available in the bundle.',
    '- Use inline formatting sparingly and effectively: `code`, **bold**, __underline__ for critical traps.',
    '- For code blocks, prefix the 1-3 most critical lines with `@@k ` (highlighted key line), `@@g ` (hardware/IO), or `@@t ` (secondary/callback) when helpful.',
    '- Set `"span": true` only on very wide tables or code blocks that need full page width.',
    '',
    'SOURCES:',
    sourceBundle || '(No source text attached — generate a concise starter cheatsheet from the title and priorities.)',
  ].filter(Boolean).join('\n');
}

function cleanBlock(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = ['list', 'table', 'code', 'key', 'bad', 'text'].includes(raw.type) ? raw.type : 'text';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const span = Boolean(raw.span);
  const priority = ['high', 'normal', 'low'].includes(raw.priority) ? raw.priority : 'normal';
  if (type === 'list') {
    const items = (Array.isArray(raw.items) ? raw.items : []).map((x) => String(x || '').trim()).filter(Boolean);
    if (!items.length) return null;
    return { type, ordered: Boolean(raw.ordered), title, items, span, priority };
  }
  if (type === 'table') {
    const headers = (Array.isArray(raw.headers) ? raw.headers : []).map((h) => String(h ?? '').trim());
    const rows = (Array.isArray(raw.rows) ? raw.rows : [])
      .filter((r) => Array.isArray(r) && r.length)
      .map((r) => r.map((c) => String(c ?? '').trim()));
    if (!headers.length && !rows.length) return null;
    return { type, title, headers, rows, span, priority };
  }
  if (type === 'code') {
    const code = String(raw.code ?? '').replace(/\r\n/g, '\n').trimEnd();
    if (!code) return null;
    return { type, title, lang: String(raw.lang || '').trim().toLowerCase(), code, span, priority };
  }
  const text = String(raw.text ?? raw.content ?? '').trim();
  if (!text) return null;
  return { type, title, text, span, priority };
}

export function cleanCheatsheetData(raw, fallbackTitle = 'Cheatsheet') {
  const src = raw && typeof raw === 'object' ? raw : {};
  const title = String(src.title || fallbackTitle || 'Cheatsheet').trim();
  const subtitle = String(src.subtitle || '').trim();
  const rawSections = Array.isArray(src.sections) ? src.sections : [];
  const sections = [];
  rawSections.forEach((sec, idx) => {
    if (!sec || typeof sec !== 'object') return;
    const blocks = (Array.isArray(sec.blocks) ? sec.blocks : []).map(cleanBlock).filter(Boolean);
    if (!blocks.length && !sec.title) return;
    const priority = ['high', 'normal', 'low'].includes(sec.priority) ? sec.priority : 'normal';
    sections.push({
      id: String(sec.id || `sec-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '-'),
      title: String(sec.title || `${idx + 1} · Section`).trim(),
      source: String(sec.source || '').trim(),
      priority,
      blocks,
    });
  });
  return { title, subtitle, sections };
}

export function starterCheatsheetData(title = 'Study Cheatsheet') {
  return {
    title,
    subtitle: 'Compact A4 reference · Toggle 1/2 columns, print-friendly patterns, or Edit blocks anytime',
    sections: [
      {
        id: 'sec-1',
        title: '1 · CORE RULES & FORMULAS',
        source: 'Starter',
        priority: 'high',
        blocks: [
          { type: 'key', title: 'Golden Rule', text: 'Keep only high-yield formulas, edge cases, and decision criteria here.' },
          { type: 'list', ordered: false, title: 'Key checklist', items: ['**Priority 1:** Most frequently tested concepts (`O(n log n)`).', '__Watch out:__ Common exam traps and off-by-one errors.'] },
        ],
      },
      {
        id: 'sec-2',
        title: '2 · COMPARISON TABLE',
        source: 'Reference',
        priority: 'normal',
        blocks: [
          { type: 'table', title: '', headers: ['Method', 'Complexity', 'When to use'], rows: [['Option A', '`O(1)`', 'Fast lookup'], ['Option B', '`O(log n)`', 'Ordered range queries']] },
          { type: 'bad', title: 'Common mistake', text: 'Forgetting boundary conditions or mutating shared state inside callbacks.' },
        ],
      },
      {
        id: 'sec-3',
        title: '3 · CODE PATTERN',
        source: 'Snippet',
        priority: 'normal',
        blocks: [
          { type: 'code', title: 'Minimal template', lang: 'c', code: '/* Prefix key lines with @@k */\n@@k int solve(int n) {\n  return n > 1 ? n : 1;\n}' },
        ],
      },
    ],
  };
}

function renderBlockHtml(block) {
  const spanCls = block.span ? ' cs-span' : '';
  const prioAttr = ` data-prio="${esc(block.priority || 'normal')}"`;
  const heading = block.title ? `<h3 class="cs-ed">${inlineFormat(block.title)}</h3>` : '';
  let inner = '';
  if (block.type === 'list') {
    const tag = block.ordered ? 'ol' : 'ul';
    inner = `${heading}<${tag}>${block.items.map((it) => `<li class="cs-ed">${inlineFormat(it)}</li>`).join('')}</${tag}>`;
  } else if (block.type === 'table') {
    const thead = block.headers.length
      ? `<thead><tr>${block.headers.map((h) => `<th class="cs-ed">${inlineFormat(h)}</th>`).join('')}</tr></thead>`
      : '';
    const tbody = `<tbody>${block.rows.map((r) => `<tr>${r.map((c) => `<td class="cs-ed">${inlineFormat(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    inner = `${heading}<table>${thead}${tbody}</table>`;
  } else if (block.type === 'code') {
    inner = `${heading}<pre class="cs-code cs-ed" data-lang="${esc(block.lang || '')}">${esc(block.code)}</pre>`;
  } else if (block.type === 'key' || block.type === 'bad') {
    const label = block.title ? `<b>${esc(block.title)}:</b> ` : '';
    inner = `<div class="${block.type} cs-ed">${label}${inlineFormat(block.text)}</div>`;
  } else {
    inner = `${heading}<p class="cs-ed">${inlineFormat(block.text)}</p>`;
  }
  return `<div class="cs-block${spanCls}" data-type="${esc(block.type)}"${prioAttr}>${inner}</div>`;
}

export function buildCheatsheetHtml(rawData, {
  maxPages = 2,
  columns = 2,
  printFriendly = false,
  autoPrintFriendly = true,
  fontScale = 100,
  storageId = '',
} = {}) {
  const data = cleanCheatsheetData(rawData);
  const cols = Number(columns) === 1 ? 1 : 2;
  const maxP = Math.max(0, Math.min(12, Math.round(Number(maxPages) || 0)));
  const scale = Math.max(70, Math.min(125, Math.round(Number(fontScale) || 100)));
  const sheetId = storageId || `nc-cs-${Date.now().toString(36)}`;
  const bodyClasses = [
    cols === 2 ? 'dual-col' : 'single-col',
    printFriendly ? 'print-friendly' : '',
    autoPrintFriendly ? 'print-auto-pf' : '',
  ].filter(Boolean).join(' ');

  const tocHtml = data.sections.length > 2
    ? `<nav class="toc" aria-label="Contents"><span class="toc-label">Index:</span> ${data.sections.map((s, i) => `<a href="#${esc(s.id)}">${esc(s.title)}</a>`).join(' · ')}</nav>`
    : '';

  const sectionsHtml = data.sections.map((sec, idx) => {
    const color = SECTION_COLORS[idx % SECTION_COLORS.length];
    const pattern = SECTION_PATTERNS[idx % SECTION_PATTERNS.length];
    const prioBadge = sec.priority === 'high'
      ? '<span class="prio prio-high" title="High priority">★</span>'
      : sec.priority === 'low'
        ? '<span class="prio prio-low" title="Reference">○</span>'
        : '';
    const srcBadge = sec.source ? `<span class="src">${esc(sec.source)}</span>` : '';
    const blocks = sec.blocks.map(renderBlockHtml).join('\n');
    return `<section class="cs-sec" id="${esc(sec.id)}" data-prio="${esc(sec.priority)}" data-pattern="${pattern}" style="--c:${color}">
  <h2 class="cs-ed"><span class="cs-dot" aria-hidden="true"></span>${prioBadge}<span class="cs-sec-title">${esc(sec.title)}</span>${srcBadge}</h2>
  <div class="cs-sec-blocks">
${blocks}
  </div>
</section>`;
  }).join('\n');

  const css = `
  @page { size: A4; margin: 6mm; }
  * { box-sizing: border-box; }
  :root { color-scheme: only light; --c: #1f4e79; --scale: ${scale / 100}; }
  html, body { margin: 0; padding: 0; background: #e8ecf0; color: #111; }
  body {
    font-family: "Liberation Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
    font-size: calc(9.2pt * var(--scale));
    line-height: 1.28;
  }
  .cs-toolbar {
    position: sticky; top: 0; z-index: 50;
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
    padding: 8px 12px; background: #1e242b; color: #f1f5f9;
    border-bottom: 1px solid #334155; font-size: 12.5px;
    box-shadow: 0 2px 10px rgba(0,0,0,.18);
  }
  .cs-toolbar .cs-sep { width: 1px; height: 20px; background: #475569; margin: 0 2px; }
  .cs-toolbar .cs-sp { flex: 1; }
  .cs-toolbar button, .cs-toolbar label {
    display: inline-flex; align-items: center; gap: 5px;
    font: 600 12px/1.2 inherit;
  }
  .cs-toolbar button {
    padding: 5px 9px; border-radius: 5px; border: 1px solid #475569;
    background: #2b333d; color: #f8fafc; cursor: pointer;
  }
  .cs-toolbar button:hover { background: #3b4654; }
  .cs-toolbar button[aria-pressed="true"], .cs-toolbar button.active {
    background: #2563eb; border-color: #60a5fa; color: #fff;
  }
  .cs-toolbar button.primary { background: #0f766e; border-color: #2dd4bf; color: #fff; }
  .cs-toolbar button.primary:hover { background: #115e59; }
  .cs-toolbar input[type="range"] { width: 78px; accent-color: #60a5fa; }
  .cs-budget {
    padding: 3px 8px; border-radius: 999px; font-weight: 700; font-size: 11.5px;
    background: #064e3b; color: #a7f3d0; border: 1px solid #10b981;
  }
  .cs-budget.over { background: #7f1d1d; color: #fecaca; border-color: #ef4444; }
  .cs-sheet {
    width: 210mm; max-width: calc(100% - 16px); margin: 12px auto 36px;
    padding: 6mm; background: #fff; box-shadow: 0 2px 14px rgba(0,0,0,.14);
    border-radius: 3px;
  }
  .cs-header { border-bottom: 0.9pt solid #111; padding-bottom: 1.2mm; margin-bottom: 1.8mm; }
  h1 { font-size: calc(12.2pt * var(--scale)); margin: 0 0 0.8mm; line-height: 1.15; }
  .legend { margin: 0; font-size: calc(7.4pt * var(--scale)); color: #334155; }
  .toc {
    margin: 1.2mm 0 2mm; padding: 1mm 2mm; border: 0.5pt solid #94a3b8;
    background: #f8fafc; font-size: calc(7.6pt * var(--scale)); line-height: 1.35;
  }
  .toc-label { font-weight: 700; color: #334155; }
  .toc a { color: #0f4c81; text-decoration: none; }
  .toc a:hover { text-decoration: underline; }
  body.dual-col .cs-content {
    column-count: 2; column-gap: 4.5mm; column-rule: 0.4pt solid #cbd5e1;
  }
  body.single-col .cs-content { column-count: 1; }
  .cs-span { column-span: all; }
  .cs-sec { margin: 0 0 1.8mm; }
  h2 {
    font-size: calc(9.8pt * var(--scale)); margin: 1.5mm 0 0.7mm; padding: 0.55mm 1.2mm;
    background: var(--c); color: #fff; break-after: avoid; letter-spacing: .12pt;
    display: flex; flex-wrap: wrap; align-items: center; gap: 1.2mm; border-radius: 0.6mm;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .cs-dot { display: none; width: 2.3mm; height: 2.3mm; border-radius: 50%; background: var(--c); flex: none; }
  .cs-sec-title { flex: 1; min-width: 0; }
  .prio { font-size: 0.85em; line-height: 1; }
  .prio-high { color: #fde047; }
  .prio-low { opacity: 0.75; }
  h3 { font-size: calc(8.8pt * var(--scale)); margin: 0.9mm 0 0.35mm; color: var(--c); text-decoration: underline; text-decoration-color: var(--c); break-after: avoid; }
  p { margin: 0.35mm 0; }
  ul, ol { margin: 0.3mm 0; padding-left: 3.4mm; }
  li { margin: 0 0 0.2mm; }
  ul li::marker { color: var(--c); }
  ol li::marker { color: var(--c); font-weight: 700; }
  b { color: color-mix(in srgb, var(--c) 72%, #000); }
  u { text-decoration-thickness: 0.65pt; text-underline-offset: 0.6pt; }
  pre, code { font-family: "IBM Plex Mono", "JetBrains Mono", "Liberation Mono", ui-monospace, monospace; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  pre {
    position: relative; font-size: calc(7.6pt * var(--scale)); line-height: 1.22;
    margin: 0.55mm 0 0.8mm; padding: 0.8mm 1.1mm;
    background: color-mix(in srgb, var(--c) 7%, #fff); border-left: 1.3pt solid var(--c);
    white-space: pre-wrap; overflow-wrap: anywhere; break-inside: avoid;
  }
  code { font-size: calc(7.9pt * var(--scale)); background: color-mix(in srgb, var(--c) 10%, #fff); padding: 0 0.35mm; border-radius: 0.4mm; }
  code.cp { cursor: pointer; }
  code.cp:hover { outline: 1px solid #64748b; background: #fef08a; }
  code.cp.ok { background: #bbf7d0; }
  table { border-collapse: collapse; width: 100%; margin: 0.4mm 0 0.6mm; break-inside: avoid; table-layout: fixed; }
  th, td { border: 0.4pt solid color-mix(in srgb, var(--c) 50%, #999); padding: 0.35mm 0.75mm; text-align: left; vertical-align: top; font-size: calc(7.8pt * var(--scale)); line-height: 1.18; overflow-wrap: anywhere; }
  th { background: color-mix(in srgb, var(--c) 18%, #fff); font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  tr:nth-child(even) td { background: color-mix(in srgb, var(--c) 4%, #fff); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .key, .bad {
    padding: 0.5mm 0.9mm; margin: 0.45mm 0; break-inside: avoid; font-size: calc(7.8pt * var(--scale));
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .key { background: #fff3b0; border-left: 1.4pt solid #ca8a04; }
  .bad { background: #fee2e2; border-left: 1.4pt solid #b91c1c; }
  .key b, .bad b { color: #111; }
  .src {
    font-size: calc(6.2pt * var(--scale)); font-weight: 700; padding: 0 0.5mm;
    border-radius: 0.5mm; border: 0.4pt solid #9db3e0; color: #0b3d91; background: #eef3fc;
    white-space: nowrap;
  }
  .kw { color: #00308f; font-weight: 700; }
  .fn { color: #6a1b9a; }
  .cn { color: #00695c; font-weight: 700; }
  .st { color: #1b5e20; }
  .nu { color: #b34700; }
  .pp { color: #8a1c1c; font-weight: 700; }
  .cm { color: #555; font-style: italic; }
  .hg, .ht, .hk { display: block; margin: 0 -1.1mm; padding: 0 1.1mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .hk { background: color-mix(in srgb, var(--c) 20%, #fff); }
  .hg { background: #dbeafe; box-shadow: inset 1.4pt 0 #1d4ed8; }
  .ht { background: #f3e8ff; box-shadow: inset 1.4pt 0 #7e22ce; }
  ${PAPER_COPY_CSS}
  /* The two-column gutter is 4.5mm wide. Never encroach on the other column. */
  pre > .cs-copy-btn { width: 4mm; height: min(100%, 22px); }
  pre > .cs-copy-btn svg { width: 12px; height: 12px; }
  .cs-block.cs-hidden-print { opacity: 0.35; outline: 1px dashed #94a3b8; }
  .cs-sec.cs-hidden-print { opacity: 0.35; }

  /* Print-friendly (ink-saver): minimal color, distinct monochrome-safe patterns & single color dot */
  body.print-friendly .cs-sec h2,
  body.print-auto-pf.is-printing .cs-sec h2 {
    background-color: #fff !important;
    color: #111 !important;
    border: 0.8pt solid #222;
    border-left: 2.6pt solid var(--c);
  }
  body.print-friendly .cs-sec[data-pattern="diag"] h2 {
    background-image: repeating-linear-gradient(-45deg, transparent 0 3px, rgba(0,0,0,.055) 3px 5px) !important;
  }
  body.print-friendly .cs-sec[data-pattern="dots"] h2 {
    background-image: radial-gradient(rgba(0,0,0,.11) 0.7px, transparent 0.7px) !important;
    background-size: 5px 5px !important;
  }
  body.print-friendly .cs-sec[data-pattern="bars"] h2 {
    background-image: repeating-linear-gradient(90deg, transparent 0 5px, rgba(0,0,0,.05) 5px 7px) !important;
  }
  body.print-friendly .cs-sec[data-pattern="grid"] h2 {
    background-image: linear-gradient(rgba(0,0,0,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,.05) 1px, transparent 1px) !important;
    background-size: 6px 6px !important;
  }
  body.print-friendly .cs-sec[data-pattern="double"] h2 {
    border-top: 1.5pt double #222; border-bottom: 1.5pt double #222; background-image: none !important;
  }
  body.print-friendly .cs-sec[data-pattern="ring"] h2 {
    background-image: none !important;
  }
  body.print-friendly .cs-dot { display: inline-block; }
  body.print-friendly .prio-high { color: #111; }
  body.print-friendly h3 { color: #111; text-decoration-color: #555; }
  body.print-friendly b { color: #111; }
  body.print-friendly pre {
    background: #fff !important; border: 0.5pt solid #94a3b8; border-left: 2pt dashed var(--c);
  }
  body.print-friendly code { background: #f8fafc !important; border: 0.3pt solid #cbd5e1; }
  body.print-friendly th {
    background: repeating-linear-gradient(-45deg, #fff 0 3px, #f1f5f9 3px 5px) !important;
    color: #111; border-color: #666;
  }
  body.print-friendly td { border-color: #888; background: #fff !important; }
  body.print-friendly .key {
    background: #fff !important; border: 0.7pt solid #333; border-left: 2.5pt solid #111;
    background-image: radial-gradient(rgba(0,0,0,.06) 0.7px, transparent 0.7px) !important; background-size: 6px 6px !important;
  }
  body.print-friendly .bad {
    background: #fff !important; border: 0.7pt dashed #333; border-left: 2.5pt double #991b1b;
  }
  body.print-friendly .hk { background: transparent !important; border-left: 2pt solid #111; font-weight: 700; }
  body.print-friendly .hg { background: transparent !important; box-shadow: inset 2pt 0 #1d4ed8; }
  body.print-friendly .ht { background: transparent !important; box-shadow: inset 2pt 0 #7e22ce; }
  body.print-friendly .src { color: #111; background: #fff; border-color: #666; }

  /* Edit mode controls */
  .cs-ctrl, .cs-add-bar { display: none; }
  body.editing .cs-sec { position: relative; outline: 1px dashed #94a3b8; padding: 2px; border-radius: 3px; }
  body.editing .cs-block { position: relative; outline: 1px dotted #cbd5e1; padding: 2px; margin-bottom: 3px; border-radius: 2px; }
  body.editing .cs-block:hover, body.editing .cs-sec:hover { outline-color: #2563eb; }
  body.editing .cs-ctrl {
    display: inline-flex; gap: 2px; position: absolute; top: 1px; right: 2px; z-index: 5;
    background: rgba(255,255,255,.95); padding: 1px 2px; border-radius: 4px; border: 1px solid #cbd5e1;
  }
  body.editing .cs-ctrl button {
    padding: 1px 5px; font: 600 10px/1.2 inherit; border: 1px solid #cbd5e1; border-radius: 3px;
    background: #f8fafc; color: #1e293b; cursor: pointer;
  }
  body.editing .cs-ctrl button:hover { background: #e2e8f0; }
  body.editing .cs-ctrl button.del:hover { background: #fee2e2; color: #b91c1c; border-color: #ef4444; }
  body.editing .cs-add-bar {
    display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0 2px; padding: 3px;
    background: #f1f5f9; border-radius: 4px;
  }
  body.editing .cs-add-bar button {
    padding: 2px 7px; font: 600 10.5px/1.2 inherit; border: 1px dashed #64748b;
    border-radius: 3px; background: #fff; color: #1e293b; cursor: pointer;
  }
  body.editing .cs-add-bar button:hover { background: #dbeafe; border-color: #2563eb; }
  body.editing [contenteditable="true"]:focus { outline: 1.5px solid #2563eb; background: #fefce8; border-radius: 2px; }

  @media print {
    html, body { background: #fff !important; }
    .cs-toolbar, .cs-copy-btn, .cs-ctrl, .cs-add-bar { display: none !important; }
    .cs-sheet { width: auto; max-width: none; margin: 0; padding: 0; box-shadow: none; border-radius: 0; }
    .cs-hidden-print { display: none !important; }
  }
  @media screen and (max-width: 820px) {
    body.dual-col .cs-content { column-count: 1; }
  }
`;

  const script = `
(function () {
  var SHEET_ID = ${JSON.stringify(sheetId)};
  var MAX_PAGES = ${maxP};
  var COLORS = ${JSON.stringify(SECTION_COLORS)};
  var PATTERNS = ${JSON.stringify(SECTION_PATTERNS)};
  var KW = new Set(("if else for while do return switch case default break continue static void int char bool float double " +
    "uint8_t uint16_t uint32_t int32_t const volatile typedef enum struct sizeof true false unsigned long class public private " +
    "protected def import from async await let var function try catch throw new select where join group order by").split(" "));
  var RE = /(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*|#\\s[^\\n]*)|("(?:\\\\.|[^"\\\\\\n])*")|(#\\w+)|\\b(\\d+(?:\\.\\d+)?[uf]?)\\b|\\b([A-Za-z_]\\w*)\\b(\\s*\\()?/g;

  function escHtml(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function span(c, t) { return '<span class="' + c + '">' + escHtml(t) + '</span>'; }

  function highlightPre(pre) {
    if (document.body.classList.contains("editing")) return;
    var raw = pre.dataset.raw != null ? pre.dataset.raw : pre.textContent;
    pre.dataset.raw = raw;
    var out = "", last = 0, m, cls = [], hasHl = false;
    var src = raw.split("\\n").map(function (l) {
      var k = /^@@([gtk]) /.exec(l);
      cls.push(k ? "h" + k[1] : "");
      if (k) hasHl = true;
      return k ? l.slice(4) : l;
    }).join("\\n");
    RE.lastIndex = 0;
    while ((m = RE.exec(src))) {
      out += escHtml(src.slice(last, m.index));
      if (m[1]) out += span("cm", m[1]);
      else if (m[2]) out += span("st", m[2]);
      else if (m[3]) out += span("pp", m[3]);
      else if (m[4]) out += span("nu", m[4]);
      else {
        var id = m[5], paren = m[6] || "";
        if (KW.has(id)) out += span("kw", id) + escHtml(paren);
        else if (paren) out += span("fn", id) + escHtml(paren);
        else if (/^[A-Z][A-Z0-9_]{2,}$/.test(id)) out += span("cn", id);
        else out += escHtml(id);
      }
      last = RE.lastIndex;
    }
    out += escHtml(src.slice(last));
    if (hasHl) {
      out = out.split("\\n").map(function (l, i) {
        return cls[i] ? '<span class="' + cls[i] + '">' + l + '</span>' : l + "\\n";
      }).join("").replace(/\\n$/, "");
    }
    pre.innerHTML = out;
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "cs-copy-btn code-copy";
    btn.title = "Copy code"; btn.setAttribute("aria-label", btn.title);
    btn.innerHTML = '${COPY_ICON}';
    btn.onclick = function (e) {
      e.stopPropagation();
      copyText(src, btn);
    };
    pre.appendChild(btn);
  }

  function copyText(text, el) {
    function ok() {
      clearTimeout(el.copyTimer);
      el.classList.add("ok");
      if (el.tagName === "BUTTON") {
        el.classList.add("copied"); el.innerHTML = '${DONE_ICON}'; el.title = "Copied";
      }
      el.copyTimer = setTimeout(function () {
        el.classList.remove("ok", "copied");
        if (el.tagName === "BUTTON") { el.innerHTML = '${COPY_ICON}'; el.title = "Copy code"; }
      }, 1000);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, function () {});
    else {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { if (document.execCommand("copy")) ok(); } catch (e) {}
      document.body.removeChild(ta);
    }
  }

  function decorateCode() {
    document.querySelectorAll("pre.cs-code").forEach(highlightPre);
    document.querySelectorAll("td code, li code, p code, .key code, .bad code").forEach(function (c) {
      if (c.closest("pre") || c.dataset.cpWired) return;
      c.dataset.cpWired = "1"; c.classList.add("cp"); c.title = "Click to copy";
      c.addEventListener("click", function () { if (!document.body.classList.contains("editing")) copyText(c.textContent, c); });
    });
  }

  function estimatePages() {
    var sheet = document.querySelector(".cs-sheet");
    if (!sheet) return 1;
    var mmPx = sheet.getBoundingClientRect().width / 210 || 3.78;
    var printablePx = 285 * mmPx;
    return Math.max(0.1, sheet.scrollHeight / printablePx);
  }

  function updateBudget() {
    var badge = document.getElementById("csBudget");
    if (!badge) return;
    var est = estimatePages();
    var rounded = Math.ceil(est * 10) / 10;
    if (MAX_PAGES > 0) {
      var over = est > MAX_PAGES + 0.04;
      badge.textContent = "~" + rounded.toFixed(1) + " / " + MAX_PAGES + " A4 " + (over ? "⚠" : "✓");
      badge.classList.toggle("over", over);
    } else {
      badge.textContent = "~" + rounded.toFixed(1) + " A4 pages";
      badge.classList.remove("over");
    }
  }

  function setScale(pct) {
    var v = Math.max(70, Math.min(125, Math.round(pct)));
    document.documentElement.style.setProperty("--scale", (v / 100).toFixed(2));
    var range = document.getElementById("csScale");
    var label = document.getElementById("csScaleVal");
    if (range) range.value = String(v);
    if (label) label.textContent = v + "%";
    updateBudget();
  }

  function fitToMaxPages() {
    if (!(MAX_PAGES > 0)) return;
    var lo = 70, hi = 115, best = 70;
    for (var s = hi; s >= lo; s -= 2) {
      setScale(s);
      if (estimatePages() <= MAX_PAGES + 0.02) { best = s; break; }
    }
    setScale(best);
    persist();
  }

  function makeCtrl(buttons) {
    var wrap = document.createElement("span");
    wrap.className = "cs-ctrl";
    buttons.forEach(function (b) {
      var el = document.createElement("button");
      el.type = "button"; el.textContent = b[0]; el.title = b[1];
      if (b[3]) el.className = b[3];
      el.onclick = function (e) { e.stopPropagation(); b[2](); persist(); updateBudget(); };
      wrap.appendChild(el);
    });
    return wrap;
  }

  function wireEditControls() {
    document.querySelectorAll(".cs-ctrl, .cs-add-bar").forEach(function (el) { el.remove(); });
    if (!document.body.classList.contains("editing")) return;
    document.querySelectorAll(".cs-sec").forEach(function (sec) {
      var h2 = sec.querySelector(":scope > h2");
      if (h2) {
        sec.appendChild(makeCtrl([
          ["↑", "Move section up", function () { if (sec.previousElementSibling) sec.parentNode.insertBefore(sec, sec.previousElementSibling); }],
          ["↓", "Move section down", function () { if (sec.nextElementSibling) sec.parentNode.insertBefore(sec.nextElementSibling, sec); }],
          ["👁", "Hide/show in print", function () { sec.classList.toggle("cs-hidden-print"); }],
          ["×", "Delete section", function () { sec.remove(); }, "del"],
        ]));
      }
      sec.querySelectorAll(":scope > .cs-sec-blocks > .cs-block").forEach(function (blk) {
        blk.appendChild(makeCtrl([
          ["↑", "Move block up", function () { if (blk.previousElementSibling) blk.parentNode.insertBefore(blk, blk.previousElementSibling); }],
          ["↓", "Move block down", function () { if (blk.nextElementSibling) blk.parentNode.insertBefore(blk.nextElementSibling, blk); }],
          ["⬌", "Toggle full-width span in 2-col", function () { blk.classList.toggle("cs-span"); }],
          ["👁", "Hide/show in print", function () { blk.classList.toggle("cs-hidden-print"); }],
          ["×", "Delete block", function () { blk.remove(); }, "del"],
        ]));
      });
      var addBar = document.createElement("div");
      addBar.className = "cs-add-bar";
      [
        ["+ Bullet", function () { addBlock(sec, '<div class="cs-block" data-type="list"><ul><li class="cs-ed">New point</li></ul></div>'); }],
        ["+ Rule", function () { addBlock(sec, '<div class="cs-block" data-type="key"><div class="key cs-ed"><b>Key:</b> Important rule</div></div>'); }],
        ["+ Trap", function () { addBlock(sec, '<div class="cs-block" data-type="bad"><div class="bad cs-ed"><b>Trap:</b> Common mistake</div></div>'); }],
        ["+ Code", function () { addBlock(sec, '<div class="cs-block" data-type="code"><pre class="cs-code cs-ed">// code</pre></div>'); }],
        ["+ Table", function () { addBlock(sec, '<div class="cs-block" data-type="table"><table><thead><tr><th class="cs-ed">Col 1</th><th class="cs-ed">Col 2</th></tr></thead><tbody><tr><td class="cs-ed">Value</td><td class="cs-ed">Notes</td></tr></tbody></table></div>'); }],
      ].forEach(function (spec) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = spec[0];
        b.onclick = function () { spec[1](); };
        addBar.appendChild(b);
      });
      sec.appendChild(addBar);
    });
  }

  function addBlock(sec, html) {
    var box = sec.querySelector(":scope > .cs-sec-blocks");
    if (!box) return;
    var tmp = document.createElement("div");
    tmp.innerHTML = html;
    var blk = tmp.firstElementChild;
    box.appendChild(blk);
    setEditable(true);
    wireEditControls();
    persist();
    updateBudget();
  }

  function addSection() {
    var content = document.querySelector(".cs-content");
    if (!content) return;
    var idx = content.querySelectorAll(".cs-sec").length;
    var color = COLORS[idx % COLORS.length];
    var pattern = PATTERNS[idx % PATTERNS.length];
    var sec = document.createElement("section");
    sec.className = "cs-sec"; sec.id = "sec-" + (idx + 1);
    sec.dataset.prio = "normal"; sec.dataset.pattern = pattern;
    sec.style.setProperty("--c", color);
    sec.innerHTML = '<h2 class="cs-ed"><span class="cs-dot" aria-hidden="true"></span><span class="cs-sec-title">' + (idx + 1) + ' · NEW SECTION</span></h2><div class="cs-sec-blocks"><div class="cs-block" data-type="list"><ul><li class="cs-ed">Key point</li></ul></div></div>';
    content.appendChild(sec);
    setEditable(true);
    wireEditControls();
    persist();
    updateBudget();
  }

  function setEditable(on) {
    document.body.classList.toggle("editing", on);
    document.querySelectorAll("pre.cs-code").forEach(function (pre) {
      if (on) {
        var raw = pre.dataset.raw != null ? pre.dataset.raw : pre.textContent;
        pre.textContent = raw;
      } else {
        pre.dataset.raw = pre.textContent;
      }
    });
    document.querySelectorAll(".cs-ed, h1, .legend").forEach(function (el) {
      el.contentEditable = on ? "true" : "false";
    });
    if (on) wireEditControls();
    else {
      document.querySelectorAll(".cs-ctrl, .cs-add-bar").forEach(function (el) { el.remove(); });
      decorateCode();
      persist();
    }
    updateBudget();
  }

  function persist() {
    try {
      var clone = document.querySelector(".cs-sheet").cloneNode(true);
      clone.querySelectorAll(".cs-ctrl, .cs-add-bar, .cs-copy-btn").forEach(function (el) { el.remove(); });
      clone.querySelectorAll("[contenteditable]").forEach(function (el) { el.removeAttribute("contenteditable"); });
      localStorage.setItem(SHEET_ID, JSON.stringify({
        html: clone.innerHTML,
        dual: document.body.classList.contains("dual-col"),
        pf: document.body.classList.contains("print-friendly"),
        scale: document.getElementById("csScale")?.value || "100",
      }));
    } catch (e) {}
  }

  function restore() {
    try {
      var raw = localStorage.getItem(SHEET_ID);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved.html) document.querySelector(".cs-sheet").innerHTML = saved.html;
      if (typeof saved.dual === "boolean") {
        document.body.classList.toggle("dual-col", saved.dual);
        document.body.classList.toggle("single-col", !saved.dual);
      }
      if (typeof saved.pf === "boolean") document.body.classList.toggle("print-friendly", saved.pf);
      if (saved.scale) setScale(Number(saved.scale));
    } catch (e) {}
  }

  function syncButtons() {
    var colBtn = document.getElementById("csColToggle");
    var dual = document.body.classList.contains("dual-col");
    if (colBtn) { colBtn.setAttribute("aria-pressed", String(dual)); colBtn.textContent = dual ? "2 Columns" : "1 Column"; }
    var pfBtn = document.getElementById("csPfToggle");
    var pf = document.body.classList.contains("print-friendly");
    if (pfBtn) { pfBtn.setAttribute("aria-pressed", String(pf)); pfBtn.textContent = pf ? "Print-Friendly: ON" : "Print-Friendly"; }
    var edBtn = document.getElementById("csEditToggle");
    var ed = document.body.classList.contains("editing");
    if (edBtn) { edBtn.setAttribute("aria-pressed", String(ed)); edBtn.textContent = ed ? "Done editing" : "Edit blocks"; }
    var addSec = document.getElementById("csAddSection");
    if (addSec) addSec.hidden = !ed;
  }

  function downloadSnapshot() {
    if (document.body.classList.contains("editing")) setEditable(false);
    var docClone = document.documentElement.cloneNode(true);
    docClone.querySelectorAll(".cs-ctrl, .cs-add-bar, .cs-copy-btn").forEach(function (el) { el.remove(); });
    docClone.querySelectorAll("[contenteditable]").forEach(function (el) { el.removeAttribute("contenteditable"); });
    var blob = new Blob(["<!doctype html>\\n" + docClone.outerHTML], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = (document.title || "cheatsheet").replace(/[<>:"/\\\\|?*]+/g, "_") + ".html";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  restore();
  decorateCode();
  syncButtons();
  updateBudget();

  document.getElementById("csColToggle").onclick = function () {
    var dual = !document.body.classList.contains("dual-col");
    document.body.classList.toggle("dual-col", dual);
    document.body.classList.toggle("single-col", !dual);
    syncButtons(); persist(); updateBudget();
  };
  document.getElementById("csPfToggle").onclick = function () {
    document.body.classList.toggle("print-friendly");
    syncButtons(); persist(); updateBudget();
  };
  document.getElementById("csEditToggle").onclick = function () {
    setEditable(!document.body.classList.contains("editing"));
    syncButtons();
  };
  document.getElementById("csAddSection").onclick = addSection;
  document.getElementById("csScale").oninput = function (e) { setScale(Number(e.target.value)); persist(); };
  var fitBtn = document.getElementById("csFitBtn");
  if (fitBtn) fitBtn.onclick = fitToMaxPages;
  document.getElementById("csSaveHtml").onclick = downloadSnapshot;
  document.getElementById("csPrintBtn").onclick = function () {
    if (document.body.classList.contains("editing")) setEditable(false);
    window.print();
  };
  window.addEventListener("beforeprint", function () {
    if (document.body.classList.contains("print-auto-pf")) document.body.classList.add("print-friendly");
  });
  window.addEventListener("afterprint", function () {
    var pfBtn = document.getElementById("csPfToggle");
    if (pfBtn && pfBtn.getAttribute("aria-pressed") !== "true") document.body.classList.remove("print-friendly");
  });
  window.addEventListener("resize", updateBudget);
})();
`;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(data.title)}</title>
<style>${css}</style>
</head>
<body class="${bodyClasses}">
<div class="cs-toolbar" role="toolbar" aria-label="Cheatsheet controls">
  <button id="csColToggle" type="button" aria-pressed="${cols === 2}" title="Toggle 1-column / 2-column layout without regenerating">${cols === 2 ? '2 Columns' : '1 Column'}</button>
  <button id="csPfToggle" type="button" aria-pressed="${Boolean(printFriendly)}" title="Toggle low-ink print-friendly patterns &amp; color-coded code">Print-Friendly</button>
  <button id="csEditToggle" type="button" aria-pressed="false" title="Edit, reorder, span, add or hide blocks">Edit blocks</button>
  <button id="csAddSection" type="button" hidden>+ Section</button>
  <span class="cs-sep"></span>
  <label title="Adjust text &amp; spacing density">Density <input id="csScale" type="range" min="70" max="125" step="2" value="${scale}"><span id="csScaleVal">${scale}%</span></label>
  <span id="csBudget" class="cs-budget"></span>
  ${maxP > 0 ? `<button id="csFitBtn" type="button" title="Auto-scale density to fit within ${maxP} A4 page${maxP === 1 ? '' : 's'}">Fit ${maxP}p</button>` : ''}
  <span class="cs-sp"></span>
  <button id="csSaveHtml" type="button" title="Download standalone HTML with your edits">Save .html</button>
  <button id="csPrintBtn" type="button" class="primary" title="Print or Save as A4 PDF">Print A4</button>
</div>
<main class="cs-sheet">
  <header class="cs-header">
    <h1>${esc(data.title)}</h1>
    ${data.subtitle ? `<p class="legend">${inlineFormat(data.subtitle)}</p>` : ''}
  </header>
  ${tocHtml}
  <div class="cs-content">
${sectionsHtml}
  </div>
</main>
<script>${script}</script>
</body>
</html>`;
}
