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
    const styleProps = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin',
      'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline'];
    const markerProps = ['marker-end', 'marker-start', 'marker-mid'];
    const normalizeMarkerUrl = (val) => {
      const m = String(val || '').match(/url\(\s*["']?[^"'#)]*#([A-Za-z_][A-Za-z0-9_-]*)["']?\s*\)/i);
      return m ? `url(#${m[1]})` : '';
    };
    for (const el of root.querySelectorAll('*')) {
      const cs = getComputedStyle(el), parts = [];
      for (const p of styleProps) {
        const v = cs.getPropertyValue(p);
        if (!v) continue;
        if (p === 'font-family' && !v.replace(/["']/g, '').trim()) continue;
        if (v === 'none' && p !== 'fill') continue;
        parts.push(`${p}:${v}`);
      }
      if (parts.length) el.setAttribute('style', parts.join(';'));
      for (const mp of markerProps) {
        const attrVal = el.getAttribute(mp) || cs.getPropertyValue(mp);
        const norm = normalizeMarkerUrl(attrVal);
        if (norm) el.setAttribute(mp, norm);
      }
      if (el.tagName.toLowerCase() === 'rect') {
        for (const rProp of ['rx', 'ry']) {
          if (!el.getAttribute(rProp)) {
            const rv = parseFloat(cs.getPropertyValue(rProp));
            if (Number.isFinite(rv) && rv > 0) el.setAttribute(rProp, String(rv));
          }
        }
      }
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
