// Mermaid prefab: pure, offline-safe renderer. The Mermaid code is rendered once in the
// editor (browser-render.js) and the resulting sanitized SVG is cached in the spec, so notes,
// pages, export and MCP never need Mermaid at runtime.
import { sanitizeSvg } from '../kit/svg.js';

export const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < String(s).length; i++) { h ^= String(s).charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
};

export function normalize(raw = {}) {
  const width = Math.round(Math.min(2000, Math.max(320, Number(raw.width) || 900)));
  const c = raw.cache;
  const cache = c && typeof c.svg === 'string'
    ? { svg: c.svg, width: Number(c.width) || width, height: Number(c.height) || Math.round(width * 0.7), sourceHash: String(c.sourceHash || '') }
    : null;
  return {
    type: 'mermaid',
    title: String(raw.title ?? '').slice(0, 120),
    source: String(raw.source ?? '').slice(0, 20000),
    width,
    ...(cache ? { cache } : {}),
  };
}

// spec → { svg, width, height }, or null when the code needs rendering first.
export function render(raw) {
  const s = normalize(raw);
  if (!s.cache || s.cache.sourceHash !== hash(s.source)) return null;
  const svg = sanitizeSvg(s.cache.svg);
  if (!svg) return null;
  return { svg, width: s.cache.width, height: s.cache.height };
}

export async function prepare(raw) {
  const s = normalize(raw);
  if (s.cache?.sourceHash === hash(s.source)) return raw;
  if (typeof document === 'undefined' || !s.source.trim()) return raw;
  const { renderSource } = await import('./browser-render.js');
  const made = await renderSource(s.source, { width: s.width }).catch(() => null);
  return made ? { ...raw, cache: { ...made, sourceHash: hash(s.source) } } : raw;
}

export const name = (spec) => (spec?.title ? `Mermaid: ${spec.title}` : 'Mermaid diagram');
