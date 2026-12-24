import { icon } from './icons.js';

const MAX_CLASSIFY_LEN = 8000;
const MAX_EVAL_LEN = 256;
const MAX_EVAL_DEPTH = 32;

const PROSE_RESULT = Object.freeze({
  kind: 'prose',
  confidence: 0,
  actions: Object.freeze([]),
  normalized: '',
  meta: Object.freeze({}),
});

const KIND_LABELS = Object.freeze({
  code: 'Code',
  equation: 'Math',
  table: 'Table',
  exercise: 'Exercise',
  definition: 'Def',
  reference: 'Ref',
});

const UNICODE_TO_LATEX = Object.assign(Object.create(null), {
  'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta',
  'ε': '\\epsilon', 'ζ': '\\zeta', 'η': '\\eta', 'θ': '\\theta',
  'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu',
  'ν': '\\nu', 'ξ': '\\xi', 'π': '\\pi', 'ρ': '\\rho',
  'σ': '\\sigma', 'τ': '\\tau', 'υ': '\\upsilon', 'φ': '\\phi',
  'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega',
  'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda',
  'Ξ': '\\Xi', 'Π': '\\Pi', 'Σ': '\\Sigma', 'Φ': '\\Phi',
  'Ψ': '\\Psi', 'Ω': '\\Omega',
  '≤': '\\le', '≥': '\\ge', '≠': '\\neq', '≈': '\\approx',
  '≡': '\\equiv', '±': '\\pm', '∓': '\\mp', '×': '\\times',
  '÷': '\\div', '·': '\\cdot', '∞': '\\infty', '∫': '\\int',
  '∑': '\\sum', '∏': '\\prod', '∂': '\\partial', '∇': '\\nabla',
  '→': '\\to', '⇒': '\\Rightarrow', '⇔': '\\Leftrightarrow',
  '∀': '\\forall', '∃': '\\exists', '∈': '\\in', '∉': '\\notin',
  '⊂': '\\subset', '⊆': '\\subseteq', '∪': '\\cup', '∩': '\\cap',
  '−': '-', '–': '-',
  '½': '\\frac{1}{2}', '⅓': '\\frac{1}{3}', '⅔': '\\frac{2}{3}',
  '¼': '\\frac{1}{4}', '¾': '\\frac{3}{4}',
});

const SUPERSCRIPT_MAP = Object.assign(Object.create(null), {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')', 'ⁿ': 'n', 'ⁱ': 'i',
});

const SUBSCRIPT_MAP = Object.assign(Object.create(null), {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')', 'ₙ': 'n', 'ᵢ': 'i',
});

const UNICODE_MATH_OBJ = Object.assign(Object.create(null), {
  '∫': 1, '∑': 1, '∏': 1, '√': 1, '∞': 1, '≈': 1, '≠': 1, '≤': 1, '≥': 1,
  '±': 1, '∓': 1, '∂': 1, '∇': 1, '∀': 1, '∃': 1, '∈': 1, '∉': 1, '⊂': 1,
  '⊆': 1, '∪': 1, '∩': 1, '→': 1, '⇒': 1, '⇔': 1, '×': 1, '÷': 1, '·': 1,
});

const MATH_CONSTANTS = Object.assign(Object.create(null), {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
});

const MATH_FUNCTIONS = Object.assign(Object.create(null), {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  ln: (x) => Math.log(x),
  log: (x) => Math.log10(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  min: (...a) => Math.min(...a),
  max: (...a) => Math.max(...a),
});

const MATH_IDENT_SET = new Set([
  ...Object.keys(MATH_CONSTANTS),
  ...Object.keys(MATH_FUNCTIONS),
  'sec', 'csc', 'cot', 'lim', 'dx', 'dy', 'dt', 'du', 'mod',
]);

// --- Precompiled regexes (zero catastrophic backtracking) ---
const RE_URL = /https?:\/\/[^\s<>()[\]"']+/i;
const RE_DOI = /\b(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,9}\/[^\s,;)\]]+)/i;
const RE_ARXIV = /\barXiv:\s*(\d{4}\.\d{4,5}(?:v\d+)?)\b/i;
const RE_ISBN = /\bISBN(?:-1[03])?:?\s*((?:97[89][-\s]?)?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?[\dXx])\b/i;
const RE_BIB_ENTRY = /^\[\d{1,4}\]\s+\S+/;
const RE_SHORT_CITE = /^\[\d{1,4}(?:\s*[-–,]\s*\d{1,4})*\]$/;
const RE_AUTHOR_YEAR = /\([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ'-]+(?:\s+(?:et\s+al\.|(?:&|and|y)\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ'-]+))?,?\s*(?:19|20)\d{2}[a-z]?(?:,\s*pp?\.\s*\d+(?:[-–]\d+)?)?\)/;

const RE_FENCE = /^```([a-zA-Z0-9_+-]*)\n([\s\S]*?)\n?```$/;
const RE_CODE_DECL = /\b(?:function\s+[a-zA-Z_$][\w$]*\s*\(|(?:const|let|var)\s+[a-zA-Z_$][\w$]*\s*=|class\s+[A-Z][\w$]*\s*(?:extends\s+\w+\s*)?[:{(]|def\s+[a-zA-Z_]\w*\s*\(|(?:pub\s+)?(?:async\s+)?fn\s+[a-zA-Z_]\w*\s*[<(]|async\s+function\b|import\s+(?:\{[^}]+\}|\*\s+as\s+\w+|\w+)\s+from\b|from\s+[\w.]+\s+import\b|#include\s*[<"]|package\s+[\w.]+|struct\s+[A-Z]\w*\s*\{|impl(?:\s*<[^>]+>)?\s+[A-Z]\w*|interface\s+[A-Z]\w*\s*\{|SELECT\s+.+\s+FROM\b)/;
const RE_CODE_OPS = /=>|===|!==|::|->|&&|\|\|/;
const RE_CODE_CALL = /\b(?:console\.log|printf|println!|fmt\.Println|System\.out\.print|document\.querySelector|return\s+[^;\n]+;)/;
const RE_LATEX_CMD = /\\(?:frac|int|sum|prod|sqrt|lim|sin|cos|tan|log|ln|exp|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|infty|partial|nabla|cdot|times|pm|leq|geq|le|ge|neq|approx|equiv|to|rightarrow|left|right|begin\{(?:equation|align|matrix|pmatrix|bmatrix|cases)\})/;
const RE_LATEX_DELIM = /^\$\$[\s\S]+\$\$$|^\$[^$\n]+\$$|^\\\[[\s\S]+\\\]$|^\\\([\s\S]+\\\)$/;
const RE_UNICODE_MATH = /[∫∑∏√∞≈≠≤≥±∓∂∇∀∃∈∉⊂⊆∪∩→⇒⇔×÷·]/;
const RE_GREEK = /[α-ωΑ-Ω]/;
const RE_SUPER_OR_SUB = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋ₙᵢ]/;
const RE_PIPE_SEP = /^\|?[\s:]*-{2,}[\s:]*(?:\|[\s:]*-{2,}[\s:]*)+\|?$/;

const RE_EXERCISE_HEAD = /^(?:Exercise|Ex\.|Problem|Problema|Ejercicio|Question|Pregunta|Actividad|Problem\s+Set|Q)\s*#?(\d+(?:\.\d+)*[a-z]?)(?:[\s.:)–-]|$)/i;
const RE_EXERCISE_NUM_VERB = /^(\d+(?:\.\d+)?)[.)]\s+(?:Find|Compute|Prove|Show|Calculate|Determine|Solve|Evaluate|Derive|Verify|Sketch|Explain|Compare|Describe|State|Classify|Encuentra|Calcula|Demuestra|Resuelve|Determina|Eval[uú]a|Halla|Comprueba|Explica|Describe|Indica)\b/i;
const RE_EXERCISE_VERB = /^(?:Find|Compute|Prove|Show\s+that|Calculate|Determine|Solve|Evaluate|Derive|Verify|Encuentra|Calcula|Demuestra|Resuelve|Determina|Eval[uú]a|Halla)\b/i;

const RE_DEF_HEAD = /^(Definition|Def\.|Theorem|Thm\.|Lemma|Corollary|Proposition|Axiom|Postulate|Remark|Definici[oó]n|Teorema|Lema|Corolario|Proposici[oó]n|Axioma)(?:\s+\d+(?:\.\d+)*)?(?:\s*\(([^)]+)\))?\s*[:.—–-]\s*([\s\S]+)$/i;
const RE_DEF_PHRASE_PRE = /is (?:defined|called)|refers to|denotes|se (?:define|denomina|llama)/i;
const RE_DEF_PHRASE = /^([^.\n]{2,80}?)\s+\b(is defined as|is called|refers to|denotes|se define como|se denomina|se llama)\b\s+([\s\S]+)$/i;
const RE_DEF_COLON = /^([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9\s-]{1,42}):\s+(\S+(?:\s+\S+){2,})$/;
const NON_DEF_PREFIXES = new Set([
  'note', 'nota', 'warning', 'aviso', 'tip', 'consejo', 'example', 'ejemplo',
  'figure', 'fig', 'figura', 'table', 'tabla', 'chapter', 'capítulo', 'section',
  'sección', 'http', 'https', 'mailto', 'doi', 'isbn', 'arxiv', 'answer', 'respuesta',
  'solution', 'solución', 'hint', 'pista', 'exercise', 'ejercicio', 'problem', 'problema',
  'question', 'pregunta',
]);

const RE_ARXIV_ISBN = /arxiv:|isbn/i;
const RE_CODE_NOPUNCT_PRE = /imp[lo]|package |SELECT |class |async /;
const RE_CODE_DECL_NOPUNCT = /\b(?:class\s+[A-Z][\w$]*\s*:|fn\s+[a-zA-Z_]\w*\s*<|async\s+function\b|import\s+\w+\s+from\b|from\s+[\w.]+\s+import\b|#include\s*[<"]|package\s+[\w.]+|impl(?:\s*<[^>]+>)?\s+[A-Z]\w*|SELECT\s+[^\n]+\s+FROM\b)/;

function hasCodeDecl(norm, hasCodePunct) {
  if (hasCodePunct) return RE_CODE_DECL.test(norm);
  if (norm.indexOf('#') !== -1 || norm.indexOf('<') !== -1 || RE_CODE_NOPUNCT_PRE.test(norm)) {
    return RE_CODE_DECL_NOPUNCT.test(norm);
  }
  return false;
}
const RE_MULTI_SPACE = /[ \t]{2,}/g;
const RE_EQ_FN = /^(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*.+$/i;
const RE_EQ_DATE1 = /^\d{4}-\d{1,2}-\d{1,2}$/;
const RE_EQ_DATE2 = /^\d{1,2}\/\d{1,2}\/\d{2,4}$/;
const RE_EQ_PHONE = /^\+?\d[\d\s-]{6,}$/;
const RE_SINGLE_VAR = /\b[a-zA-Z]\b/;
const RE_ALG_OP = /[\^*/+]/;
const RE_CRLF = /\r\n?/g;
const RE_DQUOTE = /"/g;
const RE_CODE_BRACE_SEMI = /[{}];/;
const RE_CODE_BLOCK = /\{[\s\S]*;\s*\}/;
const RE_CODE_CHARS_SEMI = /[(){}=]/;
const RE_CODE_CHARS_INDENT = /[()[\]{};=]/;
const RE_EX_MATH_OR_DIGIT = /[=<>≤≥∫∑√^]|\d/;
const RE_WS_SPLIT = /\s+/;
const RE_DEF_ARTICLE = /^(?:A|An|The|El|La|Un|Una)\s+/i;

function normalizeInput(text) {
  if (text == null) return '';
  const s = typeof text === 'string' ? text : String(text);
  const norm = s.indexOf('\r') === -1 ? s : s.replace(RE_CRLF, '\n');
  return norm.trim();
}

// --- Table parsing & RFC-4180 CSV ---

function isPipeSepRange(s, start, end) {
  let i = start;
  while (i < end && s.charCodeAt(i) <= 32) i++;
  let e = end;
  while (e > i && s.charCodeAt(e - 1) <= 32) e--;
  if (i < e && s.charCodeAt(i) === 124) i++; // |
  if (e > i && s.charCodeAt(e - 1) === 124) e--;
  let segs = 0;
  let dashes = 0;
  while (i < e) {
    const c = s.charCodeAt(i);
    if (c === 45) { // -
      dashes++;
    } else if (c === 124) { // |
      if (dashes < 2) return false;
      segs++;
      dashes = 0;
    } else if (c !== 58 && c > 32) { // not ':' and not whitespace
      return false;
    }
    i++;
  }
  if (dashes < 2) return false;
  return segs >= 1;
}

function splitPipeRange(s, start, end) {
  let i = start;
  while (i < end && s.charCodeAt(i) <= 32) i++;
  let e = end;
  while (e > i && s.charCodeAt(e - 1) <= 32) e--;
  if (i < e && s.charCodeAt(i) === 124) i++;
  if (e > i && s.charCodeAt(e - 1) === 124) e--;
  const cells = [];
  let cur = i;
  while (true) {
    let pipe = s.indexOf('|', cur);
    if (pipe === -1 || pipe >= e) pipe = e;
    let cs = cur;
    let ce = pipe;
    while (cs < ce && s.charCodeAt(cs) <= 32) cs++;
    while (ce > cs && s.charCodeAt(ce - 1) <= 32) ce--;
    cells.push(cs < ce ? s.slice(cs, ce) : '');
    if (pipe === e) break;
    cur = pipe + 1;
  }
  return cells;
}

function splitTabRange(s, start, end) {
  const cells = [];
  let cur = start;
  while (true) {
    let tab = s.indexOf('\t', cur);
    if (tab === -1 || tab >= end) tab = end;
    let cs = cur;
    let ce = tab;
    while (cs < ce && s.charCodeAt(cs) <= 32) cs++;
    while (ce > cs && s.charCodeAt(ce - 1) <= 32) ce--;
    cells.push(cs < ce ? s.slice(cs, ce) : '');
    if (tab === end) break;
    cur = tab + 1;
  }
  return cells;
}

function splitMultiSpaceRange(s, start, end) {
  let i = start;
  while (i < end && s.charCodeAt(i) <= 32) i++;
  let e = end;
  while (e > i && s.charCodeAt(e - 1) <= 32) e--;
  const cells = [];
  let cur = i;
  while (cur < e) {
    const gap = s.indexOf('  ', cur);
    if (gap === -1 || gap >= e) {
      let cs = cur;
      let ce = e;
      while (cs < ce && s.charCodeAt(cs) <= 32) cs++;
      while (ce > cs && s.charCodeAt(ce - 1) <= 32) ce--;
      cells.push(cs < ce ? s.slice(cs, ce) : '');
      break;
    }
    let cs = cur;
    let ce = gap;
    while (cs < ce && s.charCodeAt(cs) <= 32) cs++;
    while (ce > cs && s.charCodeAt(ce - 1) <= 32) ce--;
    cells.push(cs < ce ? s.slice(cs, ce) : '');
    cur = gap + 2;
    while (cur < e && s.charCodeAt(cur) === 32) cur++;
  }
  return cells;
}

function hasGapInFirstLines(norm, maxLines) {
  const len = norm.length;
  let pos = 0;
  let lines = 0;
  while (pos < len && lines < maxLines) {
    let nl = norm.indexOf('\n', pos);
    if (nl === -1) nl = len;
    let prevSpace = false;
    for (let i = pos; i < nl; i++) {
      if (norm.charCodeAt(i) === 32) {
        if (prevSpace) return true;
        prevSpace = true;
      } else {
        prevSpace = false;
      }
    }
    lines++;
    pos = nl + 1;
  }
  return false;
}

function parseTableNorm(norm) {
  if (!norm || (norm.charCodeAt(0) === 96 && norm.startsWith('```'))) return null;
  const firstNl = norm.indexOf('\n');
  if (firstNl === -1) return null;

  const hasPipe = norm.indexOf('|') !== -1;
  const hasTab = norm.indexOf('\t') !== -1;
  if (!hasPipe && !hasTab) {
    if (!hasGapInFirstLines(norm, 5)) return null;
    if (RE_CODE_BRACE_SEMI.test(norm)) return null;
    const hasCodePunct = norm.indexOf('(') !== -1 || norm.indexOf('=') !== -1 || norm.indexOf('{') !== -1 || norm.indexOf(';') !== -1;
    if (hasCodeDecl(norm, hasCodePunct)) return null;
  }

  const starts = [];
  const ends = [];
  let pipeLines = 0;
  let tabLines = 0;
  const len = norm.length;
  let pos = 0;
  while (pos <= len) {
    let nl = norm.indexOf('\n', pos);
    if (nl === -1) nl = len;
    let e = nl;
    while (e > pos && norm.charCodeAt(e - 1) <= 32) e--;
    let s = pos;
    while (s < e && norm.charCodeAt(s) <= 32) s++;
    if (s < e) {
      starts.push(pos);
      ends.push(e);
      if (hasPipe) {
        const p = norm.indexOf('|', s);
        if (p !== -1 && p < e) pipeLines++;
      }
      if (hasTab) {
        const t = norm.indexOf('\t', s);
        if (t !== -1 && t < e) tabLines++;
      }
    }
    pos = nl + 1;
  }

  const lineCount = starts.length;
  if (lineCount < 2) return null;

  // 1. Pipe-delimited markdown / ASCII table
  if (pipeLines >= 2 && pipeLines >= lineCount * 0.8) {
    const dataRows = [];
    let maxCols = 0;
    for (let r = 0; r < lineCount; r++) {
      const s = starts[r], e = ends[r];
      if (isPipeSepRange(norm, s, e)) continue;
      const cells = splitPipeRange(norm, s, e);
      if (cells.length >= 2) {
        dataRows.push(cells);
        if (cells.length > maxCols) maxCols = cells.length;
      }
    }
    if (dataRows.length >= 2 && maxCols >= 2) {
      for (let r = 0; r < dataRows.length; r++) {
        const row = dataRows[r];
        while (row.length < maxCols) row.push('');
      }
      return { rows: dataRows.length, cols: maxCols, header: true, cells: dataRows };
    }
  }

  // 2. Tab-separated (TSV)
  if (tabLines >= 2 && tabLines >= lineCount * 0.7) {
    const parsed = new Array(lineCount);
    let multi = 0;
    let maxCols = 0;
    for (let r = 0; r < lineCount; r++) {
      const row = splitTabRange(norm, starts[r], ends[r]);
      parsed[r] = row;
      if (row.length >= 2) multi++;
      if (row.length > maxCols) maxCols = row.length;
    }
    if (multi >= 2 && maxCols >= 2) {
      for (let r = 0; r < lineCount; r++) {
        const row = parsed[r];
        while (row.length < maxCols) row.push('');
      }
      return { rows: lineCount, cols: maxCols, header: true, cells: parsed };
    }
  }

  // 3. Multi-column space-aligned tabular text (2+ spaces between columns)
  if (hasPipe || hasTab) {
    if (norm.indexOf('  ') === -1) return null;
    if (RE_CODE_BRACE_SEMI.test(norm)) return null;
    const hasCodePunct = norm.indexOf('(') !== -1 || norm.indexOf('=') !== -1 || norm.indexOf('{') !== -1 || norm.indexOf(';') !== -1;
    if (hasCodeDecl(norm, hasCodePunct)) return null;
  }
  const spaceRows = new Array(lineCount);
  let multiCount = 0;
  let minC = Infinity;
  let maxC = 0;
  for (let r = 0; r < lineCount; r++) {
    const row = splitMultiSpaceRange(norm, starts[r], ends[r]);
    spaceRows[r] = row;
    const rl = row.length;
    if (rl >= 2) {
      multiCount++;
      if (rl < minC) minC = rl;
      if (rl > maxC) maxC = rl;
    }
  }
  if (multiCount >= 2 && multiCount >= lineCount * 0.8 && maxC - minC <= 1 && maxC >= 2) {
    for (let r = 0; r < lineCount; r++) {
      const row = spaceRows[r];
      while (row.length < maxC) row.push('');
    }
    return { rows: lineCount, cols: maxC, header: true, cells: spaceRows };
  }

  return null;
}

export function parseTable(text) {
  return parseTableNorm(normalizeInput(text));
}

const HAS_NODE_BUFFER = typeof Buffer !== 'undefined' && typeof Buffer.allocUnsafe === 'function';
let CSV_U8 = HAS_NODE_BUFFER ? Buffer.allocUnsafe(32768) : new Uint8Array(32768);
const CSV_TD_LATIN1 = typeof TextDecoder !== 'undefined' ? new TextDecoder('latin1') : null;

function ensureCsvU8(cap) {
  if (CSV_U8.length >= cap) return;
  let n = CSV_U8.length;
  while (n < cap) n *= 2;
  const next = HAS_NODE_BUFFER ? Buffer.allocUnsafe(n) : new Uint8Array(n);
  next.set(CSV_U8);
  CSV_U8 = next;
}

function decodeCsvU8(len) {
  if (HAS_NODE_BUFFER) return CSV_U8.latin1Slice(0, len);
  if (CSV_TD_LATIN1) return CSV_TD_LATIN1.decode(CSV_U8.subarray(0, len));
  let s = '';
  for (let i = 0; i < len; i += 4096) {
    s += String.fromCharCode.apply(null, CSV_U8.subarray(i, Math.min(len, i + 4096)));
  }
  return s;
}

function emitCsvCellU8(norm, cs, ce, o) {
  while (cs < ce && norm.charCodeAt(cs) <= 32) cs++;
  while (ce > cs && norm.charCodeAt(ce - 1) <= 32) ce--;
  const cellLen = ce - cs;
  if (cellLen === 0) return o;
  ensureCsvU8(o + cellLen * 2 + 4);
  const buf = CSV_U8;
  const startO = o;
  let special = 0;
  for (let k = cs; k < ce; k++) {
    const c = norm.charCodeAt(k);
    if (c > 255) return -1;
    if (c === 44 || c === 34 || c === 10 || c === 13) { special = 1; break; }
    buf[o++] = c;
  }
  if (!special) return o;
  o = startO;
  buf[o++] = 34;
  for (let k = cs; k < ce; k++) {
    const c = norm.charCodeAt(k);
    if (c > 255) return -1;
    if (c === 34) buf[o++] = 34;
    buf[o++] = c;
  }
  buf[o++] = 34;
  return o;
}

function escapeCsvCell(s) {
  let needsQuote = false;
  let hasQuote = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 34) { needsQuote = true; hasQuote = true; break; }
    if (c === 44 || c === 10 || c === 13) needsQuote = true;
  }
  if (!needsQuote) return s;
  return hasQuote ? '"' + s.replace(RE_DQUOTE, '""') + '"' : '"' + s + '"';
}

function extractCsvFallback(norm) {
  const parsed = parseTableNorm(norm);
  if (!parsed) return '';
  const { cells, rows, cols } = parsed;
  const outRows = new Array(rows);
  for (let r = 0; r < rows; r++) {
    const row = cells[r];
    let line = escapeCsvCell(row[0]);
    for (let c = 1; c < cols; c++) line += ',' + escapeCsvCell(row[c]);
    outRows[r] = line;
  }
  return outRows.join('\n');
}

function extractCsvPipeU8(norm, len) {
  const buf = CSV_U8;
  let o = 0;
  let rowCount = 0;
  let totalLines = 0;
  let pipeLines = 0;
  let expectedCols = 0;
  let i = 0;
  while (i < len) {
    let s = i;
    let lineEnd = norm.indexOf('\n', i);
    if (lineEnd === -1) lineEnd = len;
    i = lineEnd + 1;
    let e = lineEnd;
    while (s < e && norm.charCodeAt(s) <= 32) s++;
    while (e > s && norm.charCodeAt(e - 1) <= 32) e--;
    if (s >= e) continue;
    totalLines++;
    if (isPipeSepRange(norm, s, e)) { pipeLines++; continue; }
    let lineHasPipe = false;
    if (norm.charCodeAt(s) === 124) { s++; lineHasPipe = true; }
    if (e > s && norm.charCodeAt(e - 1) === 124) { e--; lineHasPipe = true; }
    const rowOutStart = o;
    if (rowCount > 0) buf[o++] = 10;
    let colCount = 0;
    let k = s;
    while (true) {
      while (k < e && norm.charCodeAt(k) <= 32) k++;
      if (colCount > 0) buf[o++] = 44;
      const cellStart = k;
      const cellOutStart = o;
      let special = 0;
      let lastNonWsO = o;
      while (k < e) {
        const c = norm.charCodeAt(k);
        if (c === 124) { lineHasPipe = true; break; }
        if (c > 255) return null;
        if (c === 44 || c === 34) { special = 1; break; }
        buf[o++] = c;
        if (c > 32) lastNonWsO = o;
        k++;
      }
      if (special) {
        while (k < e && norm.charCodeAt(k) !== 124) k++;
        if (k < e) lineHasPipe = true;
        let ce = k;
        while (ce > cellStart && norm.charCodeAt(ce - 1) <= 32) ce--;
        o = cellOutStart;
        buf[o++] = 34;
        for (let j = cellStart; j < ce; j++) {
          const c = norm.charCodeAt(j);
          if (c > 255) return null;
          if (c === 34) buf[o++] = 34;
          buf[o++] = c;
        }
        buf[o++] = 34;
      } else {
        o = lastNonWsO;
      }
      colCount++;
      if (k >= e) break;
      k++;
    }
    if (lineHasPipe) pipeLines++;
    if (colCount < 2) { o = rowOutStart; continue; }
    if (rowCount === 0) expectedCols = colCount;
    else if (colCount !== expectedCols) return null;
    rowCount++;
  }
  if (rowCount >= 2 && expectedCols >= 2 && pipeLines >= totalLines * 0.8) {
    return decodeCsvU8(o);
  }
  return null;
}

function extractCsvTsvU8(norm, len) {
  const buf = CSV_U8;
  let o = 0;
  let totalLines = 0;
  let tabLines = 0;
  let expectedCols = 0;
  let i = 0;
  while (i < len) {
    // skip empty lines
    if (norm.charCodeAt(i) === 10) { i++; continue; }
    if (totalLines > 0) buf[o++] = 10;
    const rowOutStart = o;
    let colCount = 0;
    let lineHasTab = false;
    let hasContent = false;
    while (i < len) {
      let c = norm.charCodeAt(i);
      if (c === 10) { i++; break; }
      while (i < len && (c = norm.charCodeAt(i)) <= 32 && c !== 9 && c !== 10) i++;
      if (colCount > 0) buf[o++] = 44;
      const cellStart = i;
      const cellOutStart = o;
      let special = 0;
      let lastNonWsO = o;
      while (i < len) {
        c = norm.charCodeAt(i);
        if (c === 9 || c === 10) break;
        if (c > 255) return null;
        if (c === 44 || c === 34) { special = 1; break; }
        buf[o++] = c;
        if (c > 32) { lastNonWsO = o; hasContent = true; }
        i++;
      }
      if (special) {
        hasContent = true;
        while (i < len) {
          c = norm.charCodeAt(i);
          if (c === 9 || c === 10) break;
          i++;
        }
        let ce = i;
        while (ce > cellStart && norm.charCodeAt(ce - 1) <= 32) ce--;
        o = cellOutStart;
        buf[o++] = 34;
        for (let j = cellStart; j < ce; j++) {
          const ch = norm.charCodeAt(j);
          if (ch > 255) return null;
          if (ch === 34) buf[o++] = 34;
          buf[o++] = ch;
        }
        buf[o++] = 34;
      } else {
        o = lastNonWsO;
      }
      colCount++;
      if (i < len) {
        c = norm.charCodeAt(i);
        i++;
        if (c === 9) { lineHasTab = true; continue; }
        if (c === 10) break;
      }
    }
    if (!hasContent) { o = rowOutStart > 0 ? rowOutStart - 1 : 0; continue; }
    totalLines++;
    if (lineHasTab) tabLines++;
    if (totalLines === 1) expectedCols = colCount;
    else if (colCount !== expectedCols) return null;
  }
  if (totalLines >= 2 && expectedCols >= 2 && tabLines >= totalLines * 0.7) {
    return decodeCsvU8(o);
  }
  return null;
}

function extractCsvSpaceU8(norm, len) {
  const buf = CSV_U8;
  let o = 0;
  let totalLines = 0;
  let expectedCols = 0;
  let i = 0;
  while (i < len) {
    while (i < len && norm.charCodeAt(i) <= 32) i++;
    if (i >= len) break;
    if (totalLines > 0) buf[o++] = 10;
    totalLines++;
    let colCount = 0;
    while (i < len) {
      let c = norm.charCodeAt(i);
      if (c === 10) { i++; break; }
      if (colCount > 0) buf[o++] = 44;
      const cellStart = i;
      const cellOutStart = o;
      let special = 0;
      let lastNonWsO = o;
      while (i < len) {
        c = norm.charCodeAt(i);
        if (c === 10) break;
        if (c === 32 && i + 1 < len && norm.charCodeAt(i + 1) === 32) break;
        if (c > 255) return null;
        if (c === 44 || c === 34) { special = 1; break; }
        buf[o++] = c;
        if (c > 32) lastNonWsO = o;
        i++;
      }
      if (special) {
        while (i < len) {
          c = norm.charCodeAt(i);
          if (c === 10 || (c === 32 && i + 1 < len && norm.charCodeAt(i + 1) === 32)) break;
          i++;
        }
        let ce = i;
        while (ce > cellStart && norm.charCodeAt(ce - 1) <= 32) ce--;
        o = cellOutStart;
        buf[o++] = 34;
        for (let j = cellStart; j < ce; j++) {
          const ch = norm.charCodeAt(j);
          if (ch > 255) return null;
          if (ch === 34) buf[o++] = 34;
          buf[o++] = ch;
        }
        buf[o++] = 34;
      } else {
        o = lastNonWsO;
      }
      colCount++;
      while (i < len && norm.charCodeAt(i) === 32) i++;
      if (i < len && norm.charCodeAt(i) === 10) { i++; break; }
    }
    if (totalLines === 1) expectedCols = colCount;
    else if (colCount !== expectedCols) return null;
  }
  if (totalLines >= 2 && expectedCols >= 2) return decodeCsvU8(o);
  return null;
}

export function extractCsv(text) {
  const norm = normalizeInput(text);
  const len = norm.length;
  if (!len || (norm.charCodeAt(0) === 96 && norm.startsWith('```'))) return '';
  const firstNl = norm.indexOf('\n');
  if (firstNl === -1) return '';

  let hasPipe0 = false;
  let hasTab0 = false;
  let hasGap0 = false;
  for (let i = 0; i < firstNl; i++) {
    const c = norm.charCodeAt(i);
    if (c === 124) hasPipe0 = true;
    else if (c === 9) hasTab0 = true;
    else if (c === 32 && i + 1 < firstNl && norm.charCodeAt(i + 1) === 32) hasGap0 = true;
  }

  ensureCsvU8(len * 2 + 16);

  if (hasPipe0) {
    const res = extractCsvPipeU8(norm, len);
    if (res !== null) return res;
  }
  if (hasTab0) {
    const res = extractCsvTsvU8(norm, len);
    if (res !== null) return res;
  }
  if (hasGap0 && norm.indexOf('|') === -1 && norm.indexOf('\t') === -1) {
    if (RE_CODE_BRACE_SEMI.test(norm)) return '';
    const hasCodePunct = norm.indexOf('(') !== -1 || norm.indexOf('=') !== -1 || norm.indexOf('{') !== -1 || norm.indexOf(';') !== -1;
    if (hasCodeDecl(norm, hasCodePunct)) return '';
    const res = extractCsvSpaceU8(norm, len);
    if (res !== null) return res;
  }

  return extractCsvFallback(norm);
}

// --- LaTeX extraction ---

function replaceScriptRuns(input, map, marker) {
  let out = '';
  let chunkStart = 0;
  let i = 0;
  const n = input.length;
  while (i < n) {
    const ch = input[i];
    if (map[ch] !== undefined) {
      if (i > chunkStart) out += input.slice(chunkStart, i);
      let run = map[ch];
      i++;
      while (i < n && map[input[i]] !== undefined) {
        run += map[input[i++]];
      }
      out += run.length === 1 ? marker + run : marker + '{' + run + '}';
      chunkStart = i;
    } else {
      i++;
    }
  }
  if (chunkStart === 0) return input;
  return chunkStart < n ? out + input.slice(chunkStart) : out;
}

function isAsciiLetter(code) {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiAlnum(code) {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function extractLatexNorm(s) {
  if (!s) return '';

  // Strip outer math delimiters if the whole selection is wrapped
  const len = s.length;
  const c0 = s.charCodeAt(0);
  if (c0 === 36) { // $
    if (len > 4 && s.charCodeAt(1) === 36 && s.charCodeAt(len - 1) === 36 && s.charCodeAt(len - 2) === 36) {
      s = s.slice(2, -2).trim();
    } else if (len > 2 && s.charCodeAt(len - 1) === 36 && s.indexOf('$', 1) === len - 1) {
      s = s.slice(1, -1).trim();
    }
  } else if (c0 === 92 && len > 4 && s.charCodeAt(len - 2) === 92) { // \
    const c1 = s.charCodeAt(1);
    const cl = s.charCodeAt(len - 1);
    if ((c1 === 91 && cl === 93) || (c1 === 40 && cl === 41)) {
      s = s.slice(2, -2).trim();
    }
  }

  // Fast ASCII check: skip all Unicode transforms when pure ASCII
  const slen = s.length;
  let hasNonAscii = false;
  for (let i = 0; i < slen; i++) {
    if (s.charCodeAt(i) >= 128) { hasNonAscii = true; break; }
  }
  if (!hasNonAscii) {
    if (s.indexOf('  ') !== -1 || s.indexOf('\t') !== -1) {
      return s.replace(RE_MULTI_SPACE, ' ').trim();
    }
    return s;
  }

  // Single-pass Unicode -> LaTeX emitter
  let out = '';
  let chunkStart = 0;
  let i = 0;
  while (i < slen) {
    const code = s.charCodeAt(i);
    if (code < 128) { i++; continue; }
    const ch = s[i];
    const sup = SUPERSCRIPT_MAP[ch];
    if (sup !== undefined) {
      if (i > chunkStart) out += s.slice(chunkStart, i);
      let run = sup;
      i++;
      while (i < slen && SUPERSCRIPT_MAP[s[i]] !== undefined) run += SUPERSCRIPT_MAP[s[i++]];
      out += run.length === 1 ? '^' + run : '^{' + run + '}';
      chunkStart = i;
      continue;
    }
    const sub = SUBSCRIPT_MAP[ch];
    if (sub !== undefined) {
      if (i > chunkStart) out += s.slice(chunkStart, i);
      let run = sub;
      i++;
      while (i < slen && SUBSCRIPT_MAP[s[i]] !== undefined) run += SUBSCRIPT_MAP[s[i++]];
      out += run.length === 1 ? '_' + run : '_{' + run + '}';
      chunkStart = i;
      continue;
    }
    if (code === 8730) { // √
      if (i > chunkStart) out += s.slice(chunkStart, i);
      if (i + 1 < slen && s.charCodeAt(i + 1) === 40) { // √(...)
        const close = s.indexOf(')', i + 2);
        const nested = close !== -1 ? s.indexOf('(', i + 2) : -1;
        if (close !== -1 && (nested === -1 || nested > close) && close > i + 2) {
          out += '\\sqrt{' + extractLatexNorm(s.slice(i + 2, close)) + '}';
          i = close + 1;
          chunkStart = i;
          continue;
        }
      }
      if (i + 1 < slen && isAsciiAlnum(s.charCodeAt(i + 1))) {
        let tokEnd = i + 1;
        while (tokEnd < slen && isAsciiAlnum(s.charCodeAt(tokEnd))) tokEnd++;
        let j = tokEnd;
        let supPart = '';
        if (j < slen && SUPERSCRIPT_MAP[s[j]] !== undefined) {
          let run = SUPERSCRIPT_MAP[s[j++]];
          while (j < slen && SUPERSCRIPT_MAP[s[j]] !== undefined) run += SUPERSCRIPT_MAP[s[j++]];
          supPart = run.length === 1 ? '^' + run : '^{' + run + '}';
        } else if (j < slen && s.charCodeAt(j) === 94) { // ^
          let k = j + 1;
          while (k < slen && (isAsciiAlnum(s.charCodeAt(k)) || s.charCodeAt(k) === 123 || s.charCodeAt(k) === 125)) k++;
          if (k > j + 1) { supPart = s.slice(j, k); j = k; }
        }
        out += '\\sqrt{' + s.slice(i + 1, tokEnd) + supPart + '}';
        i = j;
        chunkStart = i;
        continue;
      }
      out += '\\sqrt';
      i++;
      chunkStart = i;
      continue;
    }
    const rep = UNICODE_TO_LATEX[ch];
    if (rep !== undefined) {
      if (i > chunkStart) out += s.slice(chunkStart, i);
      const needSpaceAfter = rep.charCodeAt(0) === 92 && i + 1 < slen && isAsciiLetter(s.charCodeAt(i + 1));
      out += needSpaceAfter ? rep + ' ' : rep;
      i++;
      chunkStart = i;
      continue;
    }
    i++;
  }
  if (chunkStart === 0) {
    return (s.indexOf('  ') !== -1 || s.indexOf('\t') !== -1) ? s.replace(RE_MULTI_SPACE, ' ').trim() : s;
  }
  if (chunkStart < slen) out += s.slice(chunkStart);
  return (out.indexOf('  ') !== -1 || out.indexOf('\t') !== -1) ? out.replace(RE_MULTI_SPACE, ' ').trim() : out.trim();
}

export function extractLatex(text) {
  return extractLatexNorm(normalizeInput(text));
}

// --- Safe local math evaluator (no eval / no Function) ---

const RE_EVAL_LEFT = /\\left\s*([(\[|])/g;
const RE_EVAL_RIGHT = /\\right\s*([)\]|])/g;
const RE_EVAL_FRAC = /\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g;
const RE_EVAL_SQRT_TEX = /\\sqrt\s*\{([^{}]+)\}/g;
const RE_EVAL_MUL_TEX = /\\(?:cdot|times)\b/g;
const RE_EVAL_DIV_TEX = /\\div\b/g;
const RE_EVAL_PI_TEX = /\\pi\b/g;
const RE_EVAL_FN_TEX = /\\(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|ln|log|exp)\b/g;
const RE_EVAL_SQRT_PAREN = /√\(([^()]+)\)/g;
const RE_EVAL_SQRT_NUM = /√(\d+(?:\.\d+)?)/g;
const RE_EVAL_MUL_UNI = /[×·]/g;
const RE_EVAL_MINUS_UNI = /[−–]/g;
const EVAL_FAIL = Object.freeze({ ok: false });

function preprocessMathForEval(raw) {
  let s = normalizeInput(raw);
  const len0 = s.length;
  if (!len0 || len0 > MAX_EVAL_LEN) return null;

  // Strip outer math delimiters
  const c0 = s.charCodeAt(0);
  if (c0 === 36) {
    if (len0 > 4 && s.charCodeAt(1) === 36 && s.charCodeAt(len0 - 1) === 36 && s.charCodeAt(len0 - 2) === 36) {
      s = s.slice(2, -2).trim();
    } else if (len0 > 2 && s.charCodeAt(len0 - 1) === 36) {
      s = s.slice(1, -1).trim();
    }
  } else if (c0 === 92 && len0 > 4 && s.charCodeAt(len0 - 2) === 92) {
    const c1 = s.charCodeAt(1), cl = s.charCodeAt(len0 - 1);
    if ((c1 === 91 && cl === 93) || (c1 === 40 && cl === 41)) s = s.slice(2, -2).trim();
  }

  // Allow trailing '=' (e.g., "2 + 3 =") but reject equations with two sides ("x = 5", "2 + 2 = 4")
  if (s.length > 0 && s.charCodeAt(s.length - 1) === 61) s = s.slice(0, -1).trim();
  const slen = s.length;
  if (!slen) return null;

  // Fast single-pass scan for '=', non-ASCII, '\', or braces/brackets
  let hasNonAscii = false;
  let hasBackslash = false;
  let hasBrackets = false;
  for (let i = 0; i < slen; i++) {
    const c = s.charCodeAt(i);
    if (c === 61) return null; // '=' inside expression
    if (c >= 128) hasNonAscii = true;
    else if (c === 92) hasBackslash = true;
    else if (c === 123 || c === 125 || c === 91 || c === 93) hasBrackets = true;
  }
  if (!hasNonAscii && !hasBackslash && !hasBrackets) return s;

  // Single-pass Unicode normalization (superscripts, √, operators, fractions, brackets)
  if (hasNonAscii) {
    let out = '';
    let chunkStart = 0;
    let i = 0;
    const n = s.length;
    while (i < n) {
      const code = s.charCodeAt(i);
      if (code < 128) { i++; continue; }
      const ch = s[i];
      const sup = SUPERSCRIPT_MAP[ch];
      if (sup !== undefined) {
        if (i > chunkStart) out += s.slice(chunkStart, i);
        let run = sup;
        i++;
        while (i < n && SUPERSCRIPT_MAP[s[i]] !== undefined) run += SUPERSCRIPT_MAP[s[i++]];
        out += '^(' + run + ')';
        chunkStart = i;
        continue;
      }
      let rep = null;
      if (code === 8730) { // √
        if (i + 1 < n && s.charCodeAt(i + 1) === 40) {
          const close = s.indexOf(')', i + 2);
          const nested = close !== -1 ? s.indexOf('(', i + 2) : -1;
          if (close !== -1 && (nested === -1 || nested > close) && close > i + 2) {
            if (i > chunkStart) out += s.slice(chunkStart, i);
            out += 'sqrt(' + s.slice(i + 2, close) + ')';
            i = close + 1;
            chunkStart = i;
            continue;
          }
        } else if (i + 1 < n && s.charCodeAt(i + 1) >= 48 && s.charCodeAt(i + 1) <= 57) {
          let j = i + 1;
          let dot = false;
          while (j < n && ((s.charCodeAt(j) >= 48 && s.charCodeAt(j) <= 57) || (!dot && s.charCodeAt(j) === 46))) {
            if (s.charCodeAt(j) === 46) dot = true;
            j++;
          }
          if (i > chunkStart) out += s.slice(chunkStart, i);
          out += 'sqrt(' + s.slice(i + 1, j) + ')';
          i = j;
          chunkStart = i;
          continue;
        }
      } else if (code === 215 || code === 183) rep = '*'; // × ·
      else if (code === 247) rep = '/'; // ÷
      else if (code === 8722 || code === 8211) rep = '-'; // − –
      else if (code === 960) rep = 'pi'; // π
      else if (code === 964) rep = 'tau'; // τ
      else if (code === 189) rep = '(1/2)'; // ½
      else if (code === 8531) rep = '(1/3)'; // ⅓
      else if (code === 8532) rep = '(2/3)'; // ⅔
      else if (code === 188) rep = '(1/4)'; // ¼
      else if (code === 190) rep = '(3/4)'; // ¾
      if (rep !== null) {
        if (i > chunkStart) out += s.slice(chunkStart, i);
        out += rep;
        i++;
        chunkStart = i;
        continue;
      }
      i++;
    }
    if (chunkStart > 0) s = chunkStart < n ? out + s.slice(chunkStart) : out;
  }

  // Expand simple LaTeX forms iteratively (bounded)
  if (hasBackslash) {
    for (let pass = 0; pass < 6 && s.indexOf('\\') !== -1; pass++) {
      let next = s;
      if (next.indexOf('\\left') !== -1) next = next.replace(RE_EVAL_LEFT, '$1');
      if (next.indexOf('\\right') !== -1) next = next.replace(RE_EVAL_RIGHT, '$1');
      if (next.indexOf('\\frac') !== -1) next = next.replace(RE_EVAL_FRAC, '(($1)/($2))');
      if (next.indexOf('\\sqrt') !== -1) next = next.replace(RE_EVAL_SQRT_TEX, 'sqrt($1)');
      if (next.indexOf('\\c') !== -1 || next.indexOf('\\t') !== -1) next = next.replace(RE_EVAL_MUL_TEX, '*');
      if (next.indexOf('\\div') !== -1) next = next.replace(RE_EVAL_DIV_TEX, '/');
      if (next.indexOf('\\pi') !== -1) next = next.replace(RE_EVAL_PI_TEX, 'pi');
      if (next.indexOf('\\') !== -1) next = next.replace(RE_EVAL_FN_TEX, '$1');
      if (next === s) break;
      s = next;
    }
    if (s.indexOf('\\') !== -1) return null;
  }

  if (hasBrackets || hasBackslash) {
    s = s.replace(/\{/g, '(').replace(/\}/g, ')').replace(/\[/g, '(').replace(/\]/g, ')');
  }

  return s.trim();
}

function factorial(n) {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// Module-level zero-allocation streaming recursive-descent parser state
let evalSrc = '';
let evalPos = 0;
let evalLen = 0;

function evalSkipWs() {
  while (evalPos < evalLen) {
    const c = evalSrc.charCodeAt(evalPos);
    if (c === 32 || c === 9 || c === 10) evalPos++;
    else break;
  }
}

function evalParseExpr(depth) {
  if (depth > MAX_EVAL_DEPTH) return NaN;
  let left = evalParseTerm(depth + 1);
  while (!Number.isNaN(left)) {
    evalSkipWs();
    if (evalPos >= evalLen) break;
    const c = evalSrc.charCodeAt(evalPos);
    if (c === 43 || c === 45) { // + or -
      evalPos++;
      const right = evalParseTerm(depth + 1);
      left = c === 43 ? left + right : left - right;
    } else {
      break;
    }
  }
  return left;
}

function evalParseTerm(depth) {
  if (depth > MAX_EVAL_DEPTH) return NaN;
  let left = evalParseUnary(depth + 1);
  while (!Number.isNaN(left)) {
    evalSkipWs();
    if (evalPos >= evalLen) break;
    const c = evalSrc.charCodeAt(evalPos);
    if (c === 42 || c === 47) { // * or /
      evalPos++;
      const right = evalParseUnary(depth + 1);
      if (c === 47 && right === 0) return NaN;
      left = c === 42 ? left * right : left / right;
    } else if (c === 40 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      const prevPos = evalPos;
      const right = evalParseUnary(depth + 1);
      if (evalPos === prevPos || Number.isNaN(right)) return NaN;
      left *= right;
    } else {
      break;
    }
  }
  return left;
}

function evalParseUnary(depth) {
  if (depth > MAX_EVAL_DEPTH) return NaN;
  evalSkipWs();
  if (evalPos < evalLen) {
    const c = evalSrc.charCodeAt(evalPos);
    if (c === 43 || c === 45) {
      evalPos++;
      const val = evalParseUnary(depth + 1);
      return c === 45 ? -val : val;
    }
  }
  return evalParsePower(depth + 1);
}

function evalParsePower(depth) {
  if (depth > MAX_EVAL_DEPTH) return NaN;
  let base = evalParsePostfix(depth + 1);
  if (!Number.isNaN(base)) {
    evalSkipWs();
    if (evalPos < evalLen && evalSrc.charCodeAt(evalPos) === 94) { // ^
      evalPos++;
      const exp = evalParseUnary(depth + 1);
      base = Math.pow(base, exp);
    }
  }
  return base;
}

function evalParsePostfix(depth) {
  if (depth > MAX_EVAL_DEPTH) return NaN;
  let val = evalParsePrimary(depth + 1);
  while (!Number.isNaN(val)) {
    evalSkipWs();
    if (evalPos < evalLen && evalSrc.charCodeAt(evalPos) === 33) { // !
      evalPos++;
      val = factorial(val);
    } else {
      break;
    }
  }
  return val;
}

function evalParsePrimary(depth) {
  if (depth > MAX_EVAL_DEPTH) return NaN;
  evalSkipWs();
  if (evalPos >= evalLen) return NaN;
  const c = evalSrc.charCodeAt(evalPos);

  // Number literal
  if ((c >= 48 && c <= 57) || (c === 46 && evalPos + 1 < evalLen && evalSrc.charCodeAt(evalPos + 1) >= 48 && evalSrc.charCodeAt(evalPos + 1) <= 57)) {
    const start = evalPos;
    let val = 0;
    let dot = false;
    let fracScale = 1;
    let hasExp = false;
    while (evalPos < evalLen) {
      const d = evalSrc.charCodeAt(evalPos);
      if (d >= 48 && d <= 57) {
        if (!dot) {
          val = val * 10 + (d - 48);
        } else {
          fracScale *= 10;
          val += (d - 48) / fracScale;
        }
        evalPos++;
      } else if (!dot && d === 46) {
        dot = true;
        evalPos++;
      } else {
        break;
      }
    }
    if (evalPos < evalLen) {
      const e = evalSrc.charCodeAt(evalPos);
      if (e === 101 || e === 69) { // e / E
        const expStart = evalPos++;
        if (evalPos < evalLen) {
          const sgn = evalSrc.charCodeAt(evalPos);
          if (sgn === 43 || sgn === 45) evalPos++;
        }
        const digitStart = evalPos;
        while (evalPos < evalLen && evalSrc.charCodeAt(evalPos) >= 48 && evalSrc.charCodeAt(evalPos) <= 57) evalPos++;
        if (evalPos === digitStart) evalPos = expStart;
        else hasExp = true;
      }
    }
    if (hasExp || (dot && evalPos - start > 15)) {
      val = Number(evalSrc.slice(start, evalPos));
    }
    return Number.isFinite(val) ? val : NaN;
  }

  // Identifier (constant or function)
  if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
    const start = evalPos++;
    while (evalPos < evalLen) {
      const d = evalSrc.charCodeAt(evalPos);
      if ((d >= 97 && d <= 122) || (d >= 65 && d <= 90) || (d >= 48 && d <= 57)) evalPos++;
      else break;
    }
    const ident = evalSrc.slice(start, evalPos).toLowerCase();
    const constant = MATH_CONSTANTS[ident];
    if (constant !== undefined) return constant;
    const fn = MATH_FUNCTIONS[ident];
    if (fn !== undefined) {
      evalSkipWs();
      if (evalPos < evalLen && evalSrc.charCodeAt(evalPos) === 40) { // (
        evalPos++;
        evalSkipWs();
        if (evalPos < evalLen && evalSrc.charCodeAt(evalPos) === 41) return NaN; // empty args
        const a0 = evalParseExpr(depth + 1);
        if (Number.isNaN(a0)) return NaN;
        evalSkipWs();
        if (evalPos < evalLen && evalSrc.charCodeAt(evalPos) === 41) { // single arg fast path
          evalPos++;
          return fn(a0);
        }
        if (ident !== 'min' && ident !== 'max') return NaN;
        const args = [a0];
        while (evalPos < evalLen && evalSrc.charCodeAt(evalPos) === 44) { // ,
          evalPos++;
          const arg = evalParseExpr(depth + 1);
          if (Number.isNaN(arg)) return NaN;
          args.push(arg);
          evalSkipWs();
        }
        if (evalPos >= evalLen || evalSrc.charCodeAt(evalPos) !== 41) return NaN;
        evalPos++;
        return fn(...args);
      }
      if (ident !== 'min' && ident !== 'max') {
        return fn(evalParseUnary(depth + 1));
      }
    }
    return NaN;
  }

  // Parenthesized subexpression
  if (c === 40) {
    evalPos++;
    const val = evalParseExpr(depth + 1);
    evalSkipWs();
    if (evalPos >= evalLen || evalSrc.charCodeAt(evalPos) !== 41) return NaN;
    evalPos++;
    return val;
  }

  return NaN;
}

export function tryEvaluateMath(text) {
  const src = preprocessMathForEval(text);
  if (!src) return EVAL_FAIL;
  evalSrc = src;
  evalPos = 0;
  evalLen = src.length;
  const rawVal = evalParseExpr(0);
  evalSkipWs();
  if (evalPos !== evalLen || !Number.isFinite(rawVal)) return EVAL_FAIL;
  const cleaned = Math.abs(rawVal) < 1e-12
    ? 0
    : (Number.isInteger(rawVal) ? rawVal : Number(rawVal.toPrecision(12)));
  return { ok: true, value: cleaned };
}

// --- Classifiers ---

function detectReference(norm) {
  let urlMatch = null, doiMatch = null, arxivMatch = null, isbnMatch = null;
  const hasSlash = norm.indexOf('/') !== -1;
  const hasColon = norm.indexOf(':') !== -1;
  if (hasSlash) {
    if (hasColon && norm.indexOf('://') !== -1) urlMatch = RE_URL.exec(norm);
    if (norm.indexOf('10.') !== -1) doiMatch = RE_DOI.exec(norm);
  }
  if (RE_ARXIV_ISBN.test(norm)) {
    if (hasColon) arxivMatch = RE_ARXIV.exec(norm);
    isbnMatch = RE_ISBN.exec(norm);
  }

  let url = urlMatch ? urlMatch[0].replace(/[.,;:!?)]+$/, '') : '';
  const doi = doiMatch ? doiMatch[1].replace(/[.,;:!?)]+$/, '') : '';
  const arxiv = arxivMatch ? arxivMatch[1] : '';
  const isbn = isbnMatch ? isbnMatch[1].trim() : '';

  if (!url && doi) url = `https://doi.org/${doi}`;
  else if (!url && arxiv) url = `https://arxiv.org/abs/${arxiv}`;

  const startsBracket = norm.charCodeAt(0) === 91;
  const isBib = startsBracket && RE_BIB_ENTRY.test(norm);
  const isShortCite = startsBracket && RE_SHORT_CITE.test(norm);
  const authorYearMatch = norm.length <= 320 && norm.indexOf('(') !== -1 ? RE_AUTHOR_YEAR.exec(norm) : null;

  // Avoid false positive on long prose paragraphs that only mention an author-year in passing
  const strongAuthorYear = Boolean(
    authorYearMatch && (
      authorYearMatch[0].length >= norm.length * 0.55 ||
      norm.startsWith(authorYearMatch[0]) ||
      norm.endsWith(authorYearMatch[0])
    )
  );

  if (doi || arxiv || isbn || isBib || isShortCite || (url && norm.length <= 360) || strongAuthorYear) {
    const confidence = (doi || arxiv || isbn || isBib || isShortCite || urlMatch?.[0] === norm) ? 0.95 : 0.84;
    const actions = [
      { id: 'copy-citation', label: 'Copy citation', icon: 'copy', title: 'Copy citation to clipboard' },
    ];
    if (url) {
      actions.push({ id: 'open-link', label: 'Open link', icon: 'externalLink', title: `Open ${url}` });
    }
    return {
      kind: 'reference',
      confidence,
      actions,
      normalized: norm,
      meta: { url, doi, arxiv, isbn },
    };
  }
  return null;
}

const RE_LANG_C = /#include\s*[<"]|printf\(/;
const RE_LANG_PY = /\b(?:def\s+\w+\(|from\s+\w+\s+import|import\s+\w+\n)/;
const RE_LANG_RUST = /\b(?:pub\s+)?fn\s+\w+|println!|impl\s+\w+|let\s+mut\b/;
const RE_LANG_SQL = /\bSELECT\s+[^\n]+\s+FROM\b/i;
const RE_LANG_JS = /\b(?:function\s+\w+|const\s+\w+\s*=|let\s+\w+\s*=|console\.log|=>)/;

function detectCodeLanguage(norm, fenceLang = '') {
  if (fenceLang) return fenceLang.toLowerCase();
  const s = norm.length > 600 ? norm.slice(0, 600) : norm;
  if (RE_LANG_C.test(s)) return 'c';
  if (RE_LANG_PY.test(s)) return 'python';
  if (RE_LANG_RUST.test(s)) return 'rust';
  if (RE_LANG_SQL.test(s)) return 'sql';
  if (RE_LANG_JS.test(s)) return 'js';
  return '';
}

function detectCode(norm) {
  if (norm.charCodeAt(0) === 96) {
    const fence = RE_FENCE.exec(norm);
    if (fence) {
      const codeBody = fence[2].trim();
      const language = detectCodeLanguage(codeBody, fence[1]);
      return {
        kind: 'code',
        confidence: 0.98,
        actions: [
          { id: 'copy-code', label: 'Copy code', icon: 'copy', title: 'Copy code snippet' },
          { id: 'explain-code', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this code' },
          { id: 'edit-copy', label: 'Edit copy', icon: 'note', title: 'Insert editable copy into Notes' },
        ],
        normalized: codeBody,
        meta: { language, fenced: true },
      };
    }
  }

  // Do not confuse LaTeX equations with code
  const hasCodePunct = norm.indexOf('(') !== -1 || norm.indexOf('=') !== -1 || norm.indexOf('{') !== -1 || norm.indexOf(';') !== -1;
  const hasDecl = hasCodeDecl(norm, hasCodePunct);
  if (norm.indexOf('\\') !== -1 && RE_LATEX_CMD.test(norm) && !hasDecl) return null;

  if (hasDecl) {
    const language = detectCodeLanguage(norm);
    return {
      kind: 'code',
      confidence: 0.92,
      actions: [
        { id: 'copy-code', label: 'Copy code', icon: 'copy', title: 'Copy code snippet' },
        { id: 'explain-code', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this code' },
        { id: 'edit-copy', label: 'Edit copy', icon: 'note', title: 'Insert editable copy into Notes' },
      ],
      normalized: norm,
      meta: { language, fenced: false },
    };
  }

  let score = 0;
  const hasOpChar = hasCodePunct || norm.indexOf('>') !== -1 || norm.indexOf('&') !== -1 || norm.indexOf('|') !== -1 || norm.indexOf('::') !== -1;
  if (hasOpChar && RE_CODE_OPS.test(norm)) score += 2;
  if (hasCodePunct && RE_CODE_CALL.test(norm)) score += 2.5;
  if (!hasCodePunct && score === 0) return null;

  const len = norm.length;
  let lineCount = 0;
  let semiLines = 0;
  let indentedLines = 0;
  let firstLineEndsBrace = false;
  let lastLineStartsCloseBrace = false;
  let pos = 0;
  while (pos <= len) {
    let nl = norm.indexOf('\n', pos);
    if (nl === -1) nl = len;
    let e = nl;
    while (e > pos && norm.charCodeAt(e - 1) <= 32) e--;
    if (e > pos && norm.charCodeAt(e - 1) === 59) semiLines++; // ;
    if (lineCount === 0 && e > pos && norm.charCodeAt(e - 1) === 123) firstLineEndsBrace = true; // {
    let s = pos;
    if (pos < nl) {
      const c0 = norm.charCodeAt(pos);
      if (c0 === 9 && pos + 1 < nl && norm.charCodeAt(pos + 1) > 32) indentedLines++;
      else if (c0 === 32 && pos + 2 < nl && norm.charCodeAt(pos + 1) === 32 && norm.charCodeAt(pos + 2) > 32) indentedLines++;
    }
    if (nl === len) {
      while (s < e && norm.charCodeAt(s) <= 32) s++;
      if (s < e && norm.charCodeAt(s) === 125) lastLineStartsCloseBrace = true; // }
    }
    lineCount++;
    pos = nl + 1;
  }

  if (semiLines >= 2) score += 2.5;
  else if (semiLines === 1 && RE_CODE_CHARS_SEMI.test(norm)) score += 1.5;

  if ((norm.indexOf('{') !== -1 && RE_CODE_BLOCK.test(norm)) || (lineCount >= 2 && firstLineEndsBrace && lastLineStartsCloseBrace)) {
    score += 2;
  }
  if (lineCount >= 2 && indentedLines >= 2 && RE_CODE_CHARS_INDENT.test(norm)) {
    score += 2;
  }

  if (score >= 3) {
    const language = detectCodeLanguage(norm);
    return {
      kind: 'code',
      confidence: Math.min(0.95, 0.72 + score * 0.04),
      actions: [
        { id: 'copy-code', label: 'Copy code', icon: 'copy', title: 'Copy code snippet' },
        { id: 'explain-code', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this code' },
        { id: 'edit-copy', label: 'Edit copy', icon: 'note', title: 'Insert editable copy into Notes' },
      ],
      normalized: norm,
      meta: { language, fenced: false },
    };
  }
  return null;
}

function detectExercise(norm) {
  const c0 = norm.charCodeAt(0);
  const low0 = c0 | 32;
  if (low0 === 101 || low0 === 112 || low0 === 113 || low0 === 97) { // e, p, q, a
    const head = RE_EXERCISE_HEAD.exec(norm);
    if (head) {
      return {
        kind: 'exercise',
        confidence: 0.94,
        actions: [
          { id: 'hint-exercise', label: 'Hint', icon: 'help', title: 'Ask AI for a hint without spoiling the answer' },
          { id: 'solve-exercise', label: 'Solve', icon: 'spark', title: 'Ask AI to solve step by step' },
          { id: 'similar-exercise', label: 'Similar', icon: 'shuffle', title: 'Ask AI for a similar practice exercise' },
        ],
        normalized: norm,
        meta: { number: head[1] },
      };
    }
  }

  if (c0 >= 48 && c0 <= 57) {
    const numVerb = RE_EXERCISE_NUM_VERB.exec(norm);
    if (numVerb) {
      return {
        kind: 'exercise',
        confidence: 0.9,
        actions: [
          { id: 'hint-exercise', label: 'Hint', icon: 'help', title: 'Ask AI for a hint without spoiling the answer' },
          { id: 'solve-exercise', label: 'Solve', icon: 'spark', title: 'Ask AI to solve step by step' },
          { id: 'similar-exercise', label: 'Similar', icon: 'shuffle', title: 'Ask AI for a similar practice exercise' },
        ],
        normalized: norm,
        meta: { number: numVerb[1] },
      };
    }
  }

  if (norm.length <= 600 && (low0 === 102 || low0 === 99 || low0 === 112 || low0 === 115 || low0 === 100 || low0 === 101 || low0 === 118 || low0 === 104 || low0 === 114) && RE_EXERCISE_VERB.test(norm)) {
    const wordCount = norm.split(RE_WS_SPLIT).length;
    const hasQuestionOrMath = norm.indexOf('?') !== -1 || RE_EX_MATH_OR_DIGIT.test(norm);
    if (wordCount >= 4 && hasQuestionOrMath) {
      return {
        kind: 'exercise',
        confidence: 0.84,
        actions: [
          { id: 'hint-exercise', label: 'Hint', icon: 'help', title: 'Ask AI for a hint without spoiling the answer' },
          { id: 'solve-exercise', label: 'Solve', icon: 'spark', title: 'Ask AI to solve step by step' },
          { id: 'similar-exercise', label: 'Similar', icon: 'shuffle', title: 'Ask AI for a similar practice exercise' },
        ],
        normalized: norm,
        meta: { number: '' },
      };
    }
  }
  return null;
}

function detectDefinition(norm) {
  const low0 = norm.charCodeAt(0) | 32;
  if (low0 === 100 || low0 === 116 || low0 === 108 || low0 === 99 || low0 === 112 || low0 === 97 || low0 === 114) {
    const head = RE_DEF_HEAD.exec(norm);
    if (head) {
      const label = head[1].trim();
      const paren = head[2]?.trim() || '';
      const body = head[3].trim();
      const term = paren || label;
      return {
        kind: 'definition',
        confidence: 0.95,
        actions: [
          { id: 'flashcard-definition', label: 'Flashcard', icon: 'cards', title: 'Create a flashcard from this definition' },
          { id: 'explain-definition', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this concept' },
        ],
        normalized: norm,
        meta: { term, body, label },
      };
    }
  }

  if (norm.length <= 600 && norm.indexOf('\n\n') === -1) {
    const phrase = RE_DEF_PHRASE_PRE.test(norm) ? RE_DEF_PHRASE.exec(norm) : null;
    if (phrase) {
      const term = phrase[1].trim().replace(RE_DEF_ARTICLE, '');
      const body = norm;
      if (term.length >= 2 && term.split(RE_WS_SPLIT).length <= 8) {
        return {
          kind: 'definition',
          confidence: 0.85,
          actions: [
            { id: 'flashcard-definition', label: 'Flashcard', icon: 'cards', title: 'Create a flashcard from this definition' },
            { id: 'explain-definition', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this concept' },
          ],
          normalized: norm,
          meta: { term, body, label: '' },
        };
      }
    }

    if (norm.indexOf('\n') === -1 && norm.indexOf(':') !== -1) {
      const colon = RE_DEF_COLON.exec(norm);
      if (colon) {
        const term = colon[1].trim();
        const body = colon[2].trim();
        const firstWord = term.split(RE_WS_SPLIT)[0].toLowerCase();
        if (!NON_DEF_PREFIXES.has(firstWord) && term.split(RE_WS_SPLIT).length <= 5 && (norm.indexOf('://') === -1 || !RE_URL.test(norm))) {
          return {
            kind: 'definition',
            confidence: 0.78,
            actions: [
              { id: 'flashcard-definition', label: 'Flashcard', icon: 'cards', title: 'Create a flashcard from this definition' },
              { id: 'explain-definition', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this concept' },
            ],
            normalized: norm,
            meta: { term, body, label: '' },
          };
        }
      }
    }
  }
  return null;
}

const NOT_PLOTTABLE = Object.freeze({ plottable: false, plotExpr: '' });
const RE_PLOT_FN = /^(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*(.+)$/i;
const RE_PLOT_FORBID_TEX = /\\(?:int|sum|prod|lim|begin)/;
const RE_PLOT_FORBID_UNI = /[∫∑∏≤≥≠≈]/;
const RE_PLOT_FN_TEX = /\\(sin|cos|tan|ln|log|exp|pi)\b/g;
const RE_PLOT_SQRT_ALNUM = /√([a-zA-Z0-9]+)/g;

function detectPlottable(norm) {
  if (norm.length > 160 || norm.indexOf('\n') !== -1) return NOT_PLOTTABLE;
  let s = norm;
  const c0 = s.charCodeAt(0);
  if (c0 === 36) {
    if (s.length > 4 && s.charCodeAt(1) === 36 && s.charCodeAt(s.length - 1) === 36 && s.charCodeAt(s.length - 2) === 36) s = s.slice(2, -2).trim();
    else if (s.length > 2 && s.charCodeAt(s.length - 1) === 36) s = s.slice(1, -1).trim();
  }
  const fnMatch = RE_PLOT_FN.exec(s);
  let rhs = fnMatch ? fnMatch[1].trim() : s;
  if (!fnMatch && rhs.indexOf('=') !== -1) return NOT_PLOTTABLE;

  let hasNonAscii = false;
  let hasBackslash = false;
  for (let i = 0; i < rhs.length; i++) {
    const c = rhs.charCodeAt(i);
    if (c >= 128) hasNonAscii = true;
    else if (c === 92) hasBackslash = true;
  }
  if (hasBackslash && RE_PLOT_FORBID_TEX.test(rhs)) return NOT_PLOTTABLE;
  if (hasNonAscii && RE_PLOT_FORBID_UNI.test(rhs)) return NOT_PLOTTABLE;

  if (hasNonAscii) {
    rhs = replaceScriptRuns(rhs, SUPERSCRIPT_MAP, '^')
      .replace(RE_EVAL_MUL_UNI, '*')
      .replace(RE_EVAL_MINUS_UNI, '-')
      .replace(/π/g, 'pi');
    if (rhs.indexOf('√') !== -1) {
      rhs = rhs.replace(RE_EVAL_SQRT_PAREN, 'sqrt($1)').replace(RE_PLOT_SQRT_ALNUM, 'sqrt($1)');
    }
  }
  if (hasBackslash) {
    rhs = rhs
      .replace(RE_EVAL_FRAC, '(($1)/($2))')
      .replace(RE_EVAL_SQRT_TEX, 'sqrt($1)')
      .replace(RE_EVAL_MUL_TEX, '*')
      .replace(RE_PLOT_FN_TEX, '$1');
    if (rhs.indexOf('\\') !== -1) return NOT_PLOTTABLE;
  }

  // Zero-allocation identifier scan: must contain `x` and no other unknown variables
  let hasX = false;
  let i = 0;
  const rlen = rhs.length;
  while (i < rlen) {
    const c = rhs.charCodeAt(i);
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      const start = i++;
      while (i < rlen) {
        const d = rhs.charCodeAt(i);
        if ((d >= 65 && d <= 90) || (d >= 97 && d <= 122)) i++;
        else break;
      }
      const wlen = i - start;
      if (wlen === 1) {
        const low = c | 32;
        if (low === 120) hasX = true; // x
        else if (low !== 101) return NOT_PLOTTABLE; // e
      } else {
        if (!MATH_IDENT_SET.has(rhs.slice(start, i).toLowerCase())) return NOT_PLOTTABLE;
      }
    } else {
      i++;
    }
  }
  if (!hasX) return NOT_PLOTTABLE;
  return { plottable: true, plotExpr: rhs.trim() };
}

function isWordLetter(code) {
  if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return true;
  if (code < 192) return false;
  return code === 193 || code === 201 || code === 205 || code === 211 || code === 218 || code === 209 ||
    code === 225 || code === 233 || code === 237 || code === 243 || code === 250 || code === 241;
}

function detectEquation(norm) {
  const len = norm.length;
  if (len > 500) return null;

  const c0 = norm.charCodeAt(0);
  const hasDelim = (c0 === 36 || c0 === 92) && RE_LATEX_DELIM.test(norm);

  let hasBackslash = false;
  let hasUnicodeMath = false;
  let hasGreek = false;
  let hasSuper = false;
  let hasEqCmp = false;
  let hasArithOp = false;
  let hasPureArithOp = false;
  let hasDigitOrAlpha = false;
  let hasGreekOrSuperOp = false;
  let proseWords = 0;
  let wordStart = -1;

  for (let i = 0; i <= len; i++) {
    const code = i < len ? norm.charCodeAt(i) : 0;
    if (i < len && isWordLetter(code)) {
      if (wordStart === -1) wordStart = i;
      hasDigitOrAlpha = true;
      continue;
    }
    if (wordStart !== -1) {
      const wlen = i - wordStart;
      if (wlen >= 4) {
        if (wlen >= 6) {
          proseWords++;
        } else {
          const w = norm.slice(wordStart, i).toLowerCase();
          if (!MATH_IDENT_SET.has(w)) proseWords++;
        }
        if (proseWords === 5 && !hasDelim && !hasBackslash && norm.indexOf('\\', i) === -1) {
          return null;
        }
      }
      wordStart = -1;
    }
    if (i === len) break;

    if (code >= 48 && code <= 57) {
      hasDigitOrAlpha = true;
      hasGreekOrSuperOp = true;
    } else if (code === 92) { // \
      hasBackslash = true;
    } else if (code === 61 || code === 60 || code === 62) { // = < >
      hasEqCmp = true;
      if (code === 61) hasGreekOrSuperOp = true;
    } else if (code === 43 || code === 45 || code === 42 || code === 47 || code === 94) { // + - * / ^
      hasArithOp = true;
      hasPureArithOp = true;
      hasGreekOrSuperOp = true;
    } else if (code === 40 || code === 41) { // ( )
      hasArithOp = true;
      hasGreekOrSuperOp = true;
    } else if (code === 33) { // !
      hasPureArithOp = true;
    } else if (code >= 128) {
      const ch = norm[i];
      if (UNICODE_MATH_OBJ[ch] === 1) {
        hasUnicodeMath = true;
        if (code === 215 || code === 247 || code === 183 || code === 8730) hasPureArithOp = true; // × ÷ · √
      } else if ((code >= 913 && code <= 937) || (code >= 945 && code <= 969)) {
        hasGreek = true;
      } else if (SUPERSCRIPT_MAP[ch] !== undefined || SUBSCRIPT_MAP[ch] !== undefined) {
        hasSuper = true;
      }
    }
  }

  const hasLatexCmd = hasBackslash && RE_LATEX_CMD.test(norm);

  let isMath = false;
  let confidence = 0;
  let preEval = null;

  if (hasDelim || hasLatexCmd) {
    isMath = true;
    confidence = 0.95;
  } else if (hasUnicodeMath && proseWords <= 4) {
    isMath = true;
    confidence = 0.9;
  } else if ((hasGreek || hasSuper) && hasGreekOrSuperOp && proseWords <= 3) {
    isMath = true;
    confidence = 0.88;
  } else if (proseWords <= 2 && RE_EQ_FN.test(norm)) {
    isMath = true;
    confidence = 0.9;
  } else if (proseWords <= 2 && hasEqCmp && hasArithOp && hasDigitOrAlpha) {
    isMath = true;
    confidence = 0.85;
  } else if (proseWords === 0 && hasPureArithOp) {
    // Pure arithmetic / trig expression (not a bare number or date like 2024-12-24)
    const isDate = RE_EQ_DATE1.test(norm) || RE_EQ_DATE2.test(norm);
    const isPhone = RE_EQ_PHONE.test(norm);
    if (!isDate && !isPhone) {
      preEval = tryEvaluateMath(norm);
      if (preEval.ok) {
        isMath = true;
        confidence = 0.88;
      } else if (RE_SINGLE_VAR.test(norm) && RE_ALG_OP.test(norm)) {
        isMath = true;
        confidence = 0.82;
      }
    }
  }

  if (!isMath) return null;

  const latex = extractLatexNorm(norm);
  const evalResult = preEval !== null ? preEval : tryEvaluateMath(norm);
  const { plottable, plotExpr } = detectPlottable(norm);

  const actions = [
    { id: 'copy-latex', label: 'Copy LaTeX', icon: 'copy', title: 'Copy equation as LaTeX' },
    {
      id: 'evaluate-math',
      label: evalResult.ok ? `= ${evalResult.value}` : 'Evaluate',
      icon: 'math',
      title: evalResult.ok ? `Local result: ${evalResult.value} (click to copy)` : 'Ask AI to evaluate this expression',
    },
    { id: 'explain-math', label: 'Explain', icon: 'spark', title: 'Ask AI to explain this equation' },
  ];
  if (plottable) {
    actions.push({ id: 'plot-math', label: 'Plot', icon: 'graph', title: `Plot ${plotExpr} in function graph` });
  }

  return {
    kind: 'equation',
    confidence,
    actions,
    normalized: norm,
    meta: { latex, eval: evalResult, plottable, plotExpr },
  };
}

export function classifySelection(text) {
  const norm = normalizeInput(text);
  if (!norm || norm.length > MAX_CLASSIFY_LEN) return { ...PROSE_RESULT, normalized: norm };

  const ref = detectReference(norm);
  if (ref) return ref;

  const hasNl = norm.indexOf('\n') !== -1;
  const hasDelimTable = hasNl && (norm.indexOf('|') !== -1 || norm.indexOf('\t') !== -1);
  if (hasDelimTable) {
    const table = parseTableNorm(norm);
    if (table) {
      return {
        kind: 'table',
        confidence: 0.92,
        actions: [
          { id: 'copy-csv', label: 'Copy CSV', icon: 'copy', title: 'Copy table as RFC-4180 CSV' },
          { id: 'open-table', label: 'Open as Table', icon: 'table', title: 'Insert into note as an editable table' },
        ],
        normalized: norm,
        meta: table,
      };
    }
  }

  const code = detectCode(norm);
  if (code) return code;

  if (hasNl && !hasDelimTable) {
    const table = parseTableNorm(norm);
    if (table) {
      return {
        kind: 'table',
        confidence: 0.92,
        actions: [
          { id: 'copy-csv', label: 'Copy CSV', icon: 'copy', title: 'Copy table as RFC-4180 CSV' },
          { id: 'open-table', label: 'Open as Table', icon: 'table', title: 'Insert into note as an editable table' },
        ],
        normalized: norm,
        meta: table,
      };
    }
  }

  const exercise = detectExercise(norm);
  if (exercise) return exercise;

  const definition = detectDefinition(norm);
  if (definition) return definition;

  const equation = detectEquation(norm);
  if (equation) return equation;

  return { ...PROSE_RESULT, normalized: norm };
}

// --- Action Execution & Compact Toolbar Row ---

async function copyToClipboard(value, host, message) {
  if (host.copyText) {
    await host.copyText(value);
  } else if (globalThis.navigator?.clipboard?.writeText) {
    await globalThis.navigator.clipboard.writeText(value);
  } else {
    throw new Error('Clipboard is unavailable in this environment.');
  }
  host.status?.(message);
}

export async function runPdfAction(actionId, classification, host = {}) {
  const { normalized, meta } = classification;
  switch (actionId) {
    case 'copy-code':
      return copyToClipboard(normalized, host, 'Code copied.');
    case 'explain-code':
      return host.draftSelection?.(`Explain what this code does, step by step:\n\n\`\`\`${meta.language || ''}\n${normalized}\n\`\`\``);
    case 'edit-copy':
      if (host.insertCodeNote) return host.insertCodeNote(normalized, meta.language || '');
      return copyToClipboard(normalized, host, 'Code copied.');

    case 'copy-latex':
      return copyToClipboard(meta.latex || normalized, host, 'LaTeX copied.');
    case 'evaluate-math':
      if (meta.eval?.ok) {
        return copyToClipboard(String(meta.eval.value), host, `Result: ${meta.eval.value} (copied).`);
      }
      return host.draftSelection?.(`Evaluate and simplify this mathematical expression step by step:\n\n${normalized}`);
    case 'explain-math':
      return host.draftSelection?.(`Explain this equation, its variables, and its intuition:\n\n${normalized}`);
    case 'plot-math':
      if (host.plotFunction) return host.plotFunction(meta.plotExpr || normalized);
      return host.draftSelection?.(`Analyze and describe the graph of:\n\n${normalized}`);

    case 'copy-csv':
      return copyToClipboard(extractCsv(normalized), host, `CSV copied (${meta.rows}×${meta.cols}).`);
    case 'open-table':
      if (host.openAsTable) return host.openAsTable(meta);
      return copyToClipboard(extractCsv(normalized), host, `CSV copied (${meta.rows}×${meta.cols}).`);

    case 'hint-exercise':
      return host.draftSelection?.(`Give me a concise hint to get started on this exercise without revealing the final answer:\n\n${normalized}`);
    case 'solve-exercise':
      return host.draftSelection?.(`Solve this exercise step by step and show the final answer clearly:\n\n${normalized}`);
    case 'similar-exercise':
      return host.draftSelection?.(`Create one similar practice exercise at the same difficulty level (with the answer hidden at the end) based on:\n\n${normalized}`);

    case 'flashcard-definition':
      if (host.createFlashcard) return host.createFlashcard({ front: meta.term || 'Define', back: meta.body || normalized });
      return host.draftSelection?.(`Create a concise flashcard (Front / Back) from this definition:\n\n${normalized}`);
    case 'explain-definition':
      return host.draftSelection?.(`Explain this concept clearly with a concrete example:\n\n${normalized}`);

    case 'copy-citation':
      return copyToClipboard(normalized, host, 'Citation copied.');
    case 'open-link':
      if (meta.url) {
        if (host.openExternal) return host.openExternal(meta.url);
        globalThis.window?.open?.(meta.url, '_blank', 'noopener,noreferrer');
      }
      return;
    default:
      return;
  }
}

export function buildPdfActionRow(text, host = {}, { hideBar, doc = globalThis.document, maxInline } = {}) {
  const result = classifySelection(text);
  if (!result.actions.length || !doc?.createElement) return null;

  const vw = globalThis.innerWidth || 1024;
  const limit = maxInline ?? (vw < 460 ? 2 : 4);
  const inlineActions = result.actions.slice(0, limit);
  const overflowActions = result.actions.slice(limit);

  const row = doc.createElement('div');
  row.className = 'sel-bar-row pdf-action-row';
  row.dataset.pdfKind = result.kind;
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', `${KIND_LABELS[result.kind] || result.kind} actions`);

  const tag = doc.createElement('span');
  tag.className = 'sel-bar-tag pdf-action-tag';
  tag.textContent = KIND_LABELS[result.kind] || result.kind;
  row.append(tag);

  const makeButton = (act, cls = 'sel-bar-btn pdf-action-btn') => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.dataset.pdfAction = act.id;
    b.title = act.title;
    b.setAttribute('aria-label', act.title);
    const svg = act.icon ? icon(act.icon, doc) : null;
    if (svg) b.append(svg);
    const label = doc.createElement('span');
    label.textContent = act.label;
    b.append(label);
    b.addEventListener('pointerdown', (e) => e.preventDefault());
    b.onclick = async (e) => {
      e.stopPropagation();
      hideBar?.();
      try {
        await runPdfAction(act.id, result, host);
      } catch (err) {
        host.status?.(err?.message || String(err), true);
      }
    };
    return b;
  };

  for (const act of inlineActions) row.append(makeButton(act));

  if (overflowActions.length) {
    const wrap = doc.createElement('div');
    wrap.className = 'pdf-action-more-wrap';

    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sel-bar-icon pdf-action-more';
    toggle.title = 'More actions';
    toggle.setAttribute('aria-label', 'More actions');
    toggle.setAttribute('aria-haspopup', 'menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = '⋯';
    toggle.addEventListener('pointerdown', (e) => e.preventDefault());

    const menu = doc.createElement('div');
    menu.className = 'pdf-action-overflow';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    for (const act of overflowActions) {
      const item = makeButton(act, 'sel-bar-btn pdf-action-item');
      item.setAttribute('role', 'menuitem');
      menu.append(item);
    }

    toggle.onclick = (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) menu.firstElementChild?.focus?.();
    };
    wrap.onfocusout = (e) => {
      if (!wrap.contains(e.relatedTarget)) {
        menu.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      }
    };

    wrap.append(toggle, menu);
    row.append(wrap);
  }

  return row;
}
