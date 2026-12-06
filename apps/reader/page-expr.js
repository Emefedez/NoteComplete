const MINUS_RE = /[−–—－]/g;
const PLUS_RE = /＋/g;

export function parsePageExpr(raw, maxPage = Infinity) {
  const str = String(raw ?? '');
  const norm = str.replace(MINUS_RE, '-').replace(PLUS_RE, '+');
  const lead = /^\s*(\d+)/.exec(norm);
  if (!lead) return null;
  const leftStart = lead[0].length - lead[1].length;
  const leftEnd = lead[0].length;
  const leftNum = Number(lead[1]);
  if (!Number.isSafeInteger(leftNum)) return null;

  let rest = norm.slice(leftEnd);
  let total = leftNum;
  let hasOp = false;
  let suffix = '';
  const termRe = /^\s*([+-])\s*(\d+)/;
  while (rest.trim().length > 0) {
    const m = termRe.exec(rest);
    if (!m) return null;
    hasOp = true;
    const sign = m[1];
    const val = Number(m[2]);
    if (!Number.isSafeInteger(val)) return null;
    total += sign === '+' ? val : -val;
    suffix += `${sign}${val}`;
    rest = rest.slice(m[0].length);
  }

  const offset = total - leftNum;
  const cap = Number.isFinite(maxPage) && maxPage >= 1 ? Math.floor(maxPage) : Infinity;
  const page = Math.max(1, Math.min(cap, total));
  return {
    page,
    rawTotal: total,
    left: leftNum,
    offset,
    hasOp,
    leftStart,
    leftEnd,
    suffix,
  };
}

export function formatPageExpr(page, offset = 0) {
  const p = Math.max(1, Math.floor(Number(page) || 1));
  const off = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  if (!off) return String(p);
  const left = p - off;
  if (left < 1) return String(p);
  return `${left}${off > 0 ? `+${off}` : `${off}`}`;
}

export function selectionRangeForPageExpr(raw) {
  const str = String(raw ?? '');
  const parsed = parsePageExpr(str);
  if (parsed && parsed.hasOp) return [parsed.leftStart, parsed.leftEnd];
  return [0, str.length];
}
