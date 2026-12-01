
const chars = (s) => [...(s || "")];
const sameColour = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
const KEYS = ["bold", "italic", "font", "rgba"];

export function overrides(style, base) {
  const out = {};
  if (!!style.bold !== !!base.bold) out.bold = !!style.bold;
  if (!!style.italic !== !!base.italic) out.italic = !!style.italic;
  if (style.font && style.font !== base.font) out.font = style.font;
  if (style.rgba && !sameColour(style.rgba, base.rgba)) out.rgba = style.rgba;
  return out;
}
const sameOverrides = (a, b) => KEYS.every((k) => (k === "rgba" ? (a.rgba == null && b.rgba == null) || sameColour(a.rgba, b.rgba) : a[k] === b[k]));

export function spansOf(parts) {
  const spans = [];
  for (const { text, style } of parts) {
    const len = chars(text).length;
    if (!len) continue;
    const last = spans.at(-1);
    if (last && sameOverrides(last, style)) last.len += len;
    else spans.push({ len, ...style });
  }
  return spans.some((s) => Object.keys(s).length > 1) ? spans : [];
}

export function remapSpans(before, next, spans) {
  if (!spans?.length) return [];
  const a = chars(before), b = chars(next);
  const owner = [];
  spans.forEach((s, i) => { for (let k = 0; k < s.len; k++) owner.push(i); });
  if (owner.length !== a.length) return [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const typed = b.length - start - end;
  const near = start > 0 ? owner[start - 1] : owner[a.length - end] ?? owner[0];
  const style = [...owner.slice(0, start), ...Array(typed).fill(near), ...owner.slice(a.length - end)];
  const out = [];
  for (const i of style) {
    const last = out.at(-1);
    if (last && last.i === i) last.len++;
    else out.push({ i, len: 1 });
  }
  return spansOf(out.map(({ i, len }) => {
    const { len: _len, ...rest } = spans[i];
    return { text: "x".repeat(len), style: rest };
  }));
}

export function withoutKeys(spans, keys) {
  const drop = KEYS.filter((k) => keys.includes(k));
  if (!drop.length || !spans?.length) return spans || [];
  return spansOf(spans.map(({ len, ...rest }) => {
    for (const k of drop) delete rest[k];
    return { text: "x".repeat(len), style: rest };
  }));
}

export function fromRuns(runs, styleOf) {
  const parts = (runs || []).map((r) => ({ text: (r.text || "").replaceAll("​", ""), style: styleOf(r) })).filter((p) => p.text);
  if (parts.length < 2) return { base: parts[0]?.style || styleOf(runs?.[0]), spans: [] };
  const weight = new Map();
  for (const p of parts) {
    const key = JSON.stringify([!!p.style.bold, !!p.style.italic, p.style.font, p.style.rgba]);
    weight.set(key, (weight.get(key) || 0) + chars(p.text).length);
  }
  const top = [...weight.entries()].sort((x, y) => y[1] - x[1])[0][0];
  const base = parts.find((p) => JSON.stringify([!!p.style.bold, !!p.style.italic, p.style.font, p.style.rgba]) === top).style;
  return { base, spans: spansOf(parts.map((p) => ({ text: p.text, style: overrides(p.style, base) }))) };
}

export const spansFor = (text, spans) => (spans?.length && spans.reduce((n, s) => n + s.len, 0) === chars(text).length ? spans : []);
