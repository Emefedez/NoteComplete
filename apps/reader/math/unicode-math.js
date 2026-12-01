
const SUPERSCRIPT = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')', 'ⁿ': 'n', 'ⁱ': 'i', 'ˣ': 'x' };
const SUBSCRIPT = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')', 'ₐ': 'a', 'ₑ': 'e', 'ₓ': 'x', 'ᵢ': 'i', 'ⱼ': 'j', 'ₙ': 'n' };
const VULGAR = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅙': '1/6', '⅛': '1/8' };
const SYMBOLS = [
  [/[−–‐‑]/g, '-'],
  [/[×·⋅∙∗]/g, '*'],
  [/[÷∕⁄]/g, '/'],
  [/∛/g, '\\sqrt[3] '],
  [/∜/g, '\\sqrt[4] '],
  [/√/g, '\\sqrt '],
  [/π/g, '\\pi '],
];

const runOf = (map) => new RegExp(`[${Object.keys(map).join('')}]+`, 'g');
const SUPER_RUN = runOf(SUPERSCRIPT);
const SUB_RUN = runOf(SUBSCRIPT);
const VULGAR_ANY = runOf(VULGAR);
const SCRIPT_ANY = new RegExp(`[${Object.keys(SUPERSCRIPT).join('')}${Object.keys(SUBSCRIPT).join('')}]`);

function decodeMap(str, map) {
  return [...str].map((ch) => map[ch] ?? ch).join('');
}

function hasTopLevelAddSub(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && i > 0 && (ch === '+' || ch === '-')) return true;
  }
  return false;
}

function closingGroup(text, at, altOpen, altClose) {
  const [open, close] = text[at] === '{' ? ['{', '}'] : ['(', ')'];
  let depth = 1;
  for (let i = at + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === open || ch === altOpen) depth++;
    else if ((ch === close || ch === altClose) && --depth === 0) return i;
  }
  return -1;
}

export function normalizeScriptNotation(input, { parentheses = false } = {}) {
  const source = String(input ?? '');
  if (!SCRIPT_ANY.test(source)) return source;
  const group = (op, inner) => parentheses ? `${op}(${inner})` : `${op}{${inner}}`;
  let out = '';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '⁽' || ch === '₍') {
      const superGroup = ch === '⁽';
      const end = closingGroup(source, i, ch, superGroup ? '⁾' : '₎');
      if (end !== -1) {
        const inner = decodeMap(source.slice(i + 1, end), superGroup ? SUPERSCRIPT : SUBSCRIPT);
        out += group(superGroup ? '^' : '_', inner);
        i = end;
        continue;
      }
    }
    out += ch;
  }

  let signed = '';
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch !== '⁻' && ch !== '⁺') { signed += ch; continue; }
    const sign = SUPERSCRIPT[ch];
    const caret = out[i + 1] === '^';
    const start = i + (caret ? 2 : 1);
    if (out[start] === '(' || (caret && !parentheses && out[start] === '{')) {
      const end = closingGroup(out, start);
      if (end !== -1) {
        const inner = decodeMap(out.slice(start + 1, end), SUPERSCRIPT);
        signed += group('^', hasTopLevelAddSub(inner) ? `${sign}(${inner})` : `${sign}${inner}`);
        i = end;
        continue;
      }
    }
    if (caret) { signed += `^${sign}`; i++; }
    else signed += ch;
  }
  return signed
    .replace(SUPER_RUN, run => `^{${decodeMap(run, SUPERSCRIPT)}}`)
    .replace(SUB_RUN, run => `_{${decodeMap(run, SUBSCRIPT)}}`);
}

export function normalizeUnicodeMath(input) {
  let s = normalizeScriptNotation(input);
  s = s.replace(VULGAR_ANY, (run) => [...run].map((c) => `(${VULGAR[c]})`).join(''));
  for (const [re, to] of SYMBOLS) s = s.replace(re, to);
  return s;
}
