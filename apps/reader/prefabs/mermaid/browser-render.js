// Browser-only Mermaid renderer. The vendored UMD bundle (mermaid.min.js) is loaded on first
// use; the SVG is normalised to inline styles before the kit's strict sanitizer sees it.
import { sanitizeSvg } from '../kit/svg.js';

let loading = null;
async function load() {
  if (globalThis.mermaid) return globalThis.mermaid;
  loading ||= import(new URL('./mermaid.min.js', import.meta.url).href).then(() => globalThis.mermaid);
  return loading;
}

export async function renderSource(source, { width = 900 } = {}) {
  const mmd = await load();
  if (!mmd) throw Error('Mermaid could not be loaded.');
  mmd.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default', flowchart: { htmlLabels: false, curve: 'basis' } });
  await mmd.parse(source);
  const id = `ncmmd${Date.now().toString(36)}${(Math.random() * 1e6 | 0).toString(36)}`;
  const { svg: raw } = await mmd.render(id, source);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;width:900px';
  host.innerHTML = raw;
  document.body.append(host);
  try {
    const root = host.querySelector('svg');
    if (!root) throw Error('Mermaid returned no SVG.');
    const props = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin',
      'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline',
      'marker-end', 'marker-start', 'marker-mid'];
    for (const el of root.querySelectorAll('*')) {
      const cs = getComputedStyle(el), parts = [];
      for (const p of props) {
        const v = cs.getPropertyValue(p);
        if (v && v !== 'none' && !(p === 'font-family' && !v.replace(/["']/g, '').trim())) parts.push(`${p}:${v}`);
      }
      if (parts.length) el.setAttribute('style', parts.join(';'));
    }
    const vb = (root.getAttribute('viewBox') || '0 0 900 600').trim().split(/[\s,]+/).map(Number);
    const W = Math.max(320, Math.min(2000, Math.round(width)));
    const H = Math.max(120, Math.round(W * (vb[3] || 600) / (vb[2] || 900)));
    root.setAttribute('width', String(W));
    root.setAttribute('height', String(H));
    const svg = sanitizeSvg(root.outerHTML.replace(/<style[\s\S]*?<\/style>/g, ''));
    if (!svg) throw Error('The rendered diagram could not be kept.');
    return { svg, width: W, height: H };
  } finally {
    host.remove();
    document.getElementById(`d${id}`)?.remove();
  }
}
