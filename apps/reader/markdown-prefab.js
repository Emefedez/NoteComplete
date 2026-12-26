import { atTableBlock, syncAtTables } from './at-tables.js';
import { paintEditorHighlights, applyHighlight, stripHighlights } from './md-highlight.js';
import {
  stripAnimationFromDataUri,
  extractPrefabMetaFromDataUri,
  isPrefabAnimated,
  unwrapPrefabPayload,
  wrapPrefabPayload,
  embedPrefabMetaInSvg,
} from './prefab-meta.js';
import {
  extractSpecParams,
  applyParamValuesToSpec,
  createParamRunner,
  mountPrefabParamControls,
} from './prefab-params.js';
const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|(?<!\\)\$(?!\s)([^$\n]+?)(?<![\s\\])\$(?![$\d])/g;
import { paths as iconPaths } from './icons.js';

const NO_DARK_INVERT_KINDS = new Set(['stickynote', 'photo', 'image']);

export function ensureMarkdownPrefabStyles(doc = globalThis.document) {
  if (!doc?.head) return;
  if (doc.querySelector('style[data-nc-md-prefab-css]')) return;
  const style = doc.createElement('style');
  style.dataset.ncMdPrefabCss = '1';
  style.textContent = `
.md-diagram-wrap.nc-prefab-figure {
  position: relative;
  margin: 10px 0 16px;
  padding-top: 2px;
}
.md-diagram-wrap.nc-prefab-figure > .md-diagram-bar {
  position: absolute;
  top: 6px;
  right: 8px;
  z-index: 2;
  margin: 0;
  pointer-events: none;
}
.md-diagram-wrap.nc-prefab-figure > .md-diagram-bar > .md-diagram-edit-btn.nc-prefab-edit-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--line, #d0d7de) 85%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--surface, #ffffff) 88%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: var(--ink, #1f2328);
  font: 600 11.5px/1.2 system-ui, -apple-system, sans-serif;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  opacity: 0.72;
  transition: opacity 140ms ease, background 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms ease;
}
.md-diagram-wrap.nc-prefab-figure > .md-diagram-bar > .md-diagram-edit-btn.nc-prefab-edit-pill svg {
  width: 13px;
  height: 13px;
  flex: none;
}
.md-diagram-wrap.nc-prefab-figure:hover > .md-diagram-bar > .md-diagram-edit-btn.nc-prefab-edit-pill,
.md-diagram-wrap.nc-prefab-figure:focus-within > .md-diagram-bar > .md-diagram-edit-btn.nc-prefab-edit-pill,
.md-diagram-wrap.nc-prefab-figure > .md-diagram-bar > .md-diagram-edit-btn.nc-prefab-edit-pill:focus-visible {
  opacity: 1;
}
@media (hover: hover) and (pointer: fine) {
  .md-diagram-wrap.nc-prefab-figure > .md-diagram-bar > .md-diagram-edit-btn.nc-prefab-edit-pill:hover {
    background: var(--accent-soft, rgba(10, 132, 255, 0.14));
    color: var(--accent, #0a84ff);
    border-color: var(--accent, #0a84ff);
    transform: translateY(-0.5px);
  }
}
:root[data-theme="dark"] .nc-prefab-figure.nc-prefab-dark-adaptive > img[src^="data:image/svg+xml"],
:root[data-theme="dark"] img.nc-prefab-dark-adaptive[src^="data:image/svg+xml"] {
  filter: invert(0.92) hue-rotate(180deg);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .nc-prefab-figure.nc-prefab-dark-adaptive > img[src^="data:image/svg+xml"],
  :root:not([data-theme="light"]) img.nc-prefab-dark-adaptive[src^="data:image/svg+xml"] {
    filter: invert(0.92) hue-rotate(180deg);
  }
}
:root[data-theme="dark"] .nc-prefab-figure.nc-prefab-no-invert > img {
  filter: none;
}
@media print {
  .md-diagram-wrap.nc-prefab-figure > .md-diagram-bar {
    display: none !important;
  }
  .nc-prefab-figure > img,
  img.nc-prefab-dark-adaptive {
    filter: none !important;
  }
}
`;
  doc.head.append(style);
}

/**
 * Re-render a UML/flowchart prefab data URI from its embedded spec using the
 * canonical UML renderer so Markdown previews always display the exact same
 * differentiated box shapes (diamonds, rounded boxes, stadiums, circles) as
 * the editor on the very first load.
 */
export async function reconcileMarkdownDiagramUri(uri, alt = '') {
  if (typeof uri !== 'string' || !/^data:image\/svg\+xml/i.test(uri)) return uri;
  const { extractPrefabSpecFromDataUri, renderedPrefabDataUri } = await import('./chinese/zh-menu.js');
  const rawSpec = extractPrefabSpecFromDataUri(uri, alt) || extractPrefabMetaFromDataUri(uri);
  if (!rawSpec) return uri;
  const unwrapped = unwrapPrefabPayload(rawSpec);
  const spec = unwrapped?.spec || rawSpec;
  if (!(spec.type === 'uml' || spec.diagram)) return uri;
  const { renderUml } = await import('./uml.js');
  const rendered = renderUml(spec);
  if (!rendered?.svg) return uri;
  let svg = rendered.svg;
  try {
    const withMeta = embedPrefabMetaInSvg(svg, wrapPrefabPayload(rawSpec));
    if (withMeta) svg = withMeta;
  } catch { /* keep static svg */ }
  return renderedPrefabDataUri(spec, svg);
}

async function mountAnimatedPrefabPlayer(doc, img, wrap, spec, renderedPrefabDataUri) {
  const { ensureModuleLoaded } = await import('./prefab-registry.js');
  await ensureModuleLoaded(spec).catch(() => {});
  let totalSteps = 0;
  let startStep = 0;
  if (spec.type === 'algorithm') {
    const { traceFor } = await import('./prefabs/algorithms/render.js').catch(() => ({}));
    const steps = traceFor?.(spec)?.trace?.steps;
    totalSteps = Array.isArray(steps) ? steps.length : 0;
    startStep = 0;
  } else if (spec.type === 'hanzi') {
    const data = spec.data || {};
    for (const ch of [...String(spec.text || '')]) totalSteps += (data[ch]?.strokes?.length || 0);
    startStep = 1;
  }
  if (totalSteps <= 1) return;

  const frames = new Map();
  let cur = startStep;
  let playing = true;
  let inView = true;
  let timer = 0;
  const delayMs = spec.type === 'hanzi' ? 550 : 850;
  const maxStep = spec.type === 'hanzi' ? totalSteps : totalSteps - 1;

  const badge = doc.createElement('button');
  badge.type = 'button';
  badge.className = 'nc-prefab-anim-pill';
  badge.style.cssText = 'position:absolute;left:8px;bottom:8px;z-index:4;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;border:1px solid var(--line,#dce0e5);background:var(--menu,#fff);color:var(--ink,#242830);font-size:11px;cursor:pointer;opacity:0.88;box-shadow:0 2px 6px #0002;';
  const syncBadge = () => {
    badge.textContent = playing ? `⏸ ${cur}/${maxStep}` : `▶ ${cur}/${maxStep}`;
    badge.title = playing ? 'Pause looping animation' : 'Resume looping animation';
  };
  badge.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    playing = !playing;
    syncBadge();
    if (playing) schedule();
    else { clearTimeout(timer); timer = 0; }
  };
  if (wrap) wrap.append(badge);

  const showStep = async (stepIndex) => {
    if (!img.isConnected) return false;
    let uri = frames.get(stepIndex);
    if (!uri) {
      uri = await renderedPrefabDataUri({ ...spec, step: stepIndex }).catch(() => null);
      if (uri) frames.set(stepIndex, uri);
    }
    if (uri && img.isConnected) img.setAttribute('src', uri);
    syncBadge();
    return img.isConnected;
  };

  const schedule = () => {
    clearTimeout(timer);
    if (!playing || !inView || !img.isConnected || doc.hidden) return;
    timer = setTimeout(async () => {
      cur = cur >= maxStep ? startStep : cur + 1;
      const alive = await showStep(cur);
      if (alive && playing && inView) schedule();
    }, delayMs);
  };

  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((entries) => {
      inView = entries.some((en) => en.isIntersecting);
      if (!img.isConnected) { io.disconnect(); clearTimeout(timer); return; }
      if (inView && playing) schedule();
      else { clearTimeout(timer); timer = 0; }
    }, { threshold: 0.1 });
    io.observe(img);
  }
  syncBadge();
  schedule();
}

export async function enhanceMarkdownPrefabPreview(previewContainer, { onSpecCommit = null } = {}) {
  if (!previewContainer?.querySelectorAll) return;
  const doc = previewContainer.ownerDocument || globalThis.document;
  ensureMarkdownPrefabStyles(doc);
  const reducedMotion = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const { extractPrefabSpecFromDataUri, renderedPrefabDataUri, markdownPrefabBlockForSpec } = await import('./chinese/zh-menu.js');
  const imgs = [...previewContainer.querySelectorAll('img[src^="data:image/svg+xml"]')];
  for (const img of imgs) {
    const src = img.getAttribute('src') || '';
    const alt = img.getAttribute('alt') || '';
    const rawSpec = extractPrefabSpecFromDataUri(src, alt) || extractPrefabMetaFromDataUri(src);
    if (!rawSpec) continue;
    const unwrapped = unwrapPrefabPayload(rawSpec);
    const spec = unwrapped?.spec || rawSpec;
    const kind = String(spec.type || spec.kind || (spec.diagram ? 'uml' : 'prefab'));
    const animated = isPrefabAnimated(rawSpec, { reducedMotion });
    const wrap = img.closest?.('.md-diagram-wrap');
    const host = wrap || img;
    host.classList?.add('nc-prefab-figure');
    if (NO_DARK_INVERT_KINDS.has(kind)) host.classList?.add('nc-prefab-no-invert');
    else host.classList?.add('nc-prefab-dark-adaptive');
    if (host.dataset) {
      host.dataset.ncPrefabKind = kind;
      host.dataset.ncPrefabAnimated = String(animated);
    }
    const btn = wrap?.querySelector?.('.md-diagram-edit-btn');
    if (btn && !btn.classList.contains('nc-prefab-edit-pill')) {
      btn.classList.add('nc-prefab-edit-pill');
      const label = (btn.textContent || '').trim() || 'Open in editor';
      btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPaths.draw}" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"/></svg><span>${label.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</span>`;
    }
    if ((spec.type === 'uml' || spec.diagram) && img.dataset?.ncReconciled !== src) {
      const fresh = await reconcileMarkdownDiagramUri(src, alt).catch(() => src);
      if (fresh && fresh !== src) img.setAttribute('src', fresh);
      if (img.dataset) img.dataset.ncReconciled = img.getAttribute('src') || fresh || src;
    }

    if (animated && (spec.type === 'algorithm' || spec.type === 'hanzi') && img.dataset?.ncAnimMounted !== '1') {
      if (img.dataset) img.dataset.ncAnimMounted = '1';
      mountAnimatedPrefabPlayer(doc, img, wrap, spec, renderedPrefabDataUri).catch(() => {});
    }

    const interactiveParams = extractSpecParams(spec);
    if (interactiveParams.length > 0 && img.dataset?.ncParamsMounted !== '1') {
      if (img.dataset) img.dataset.ncParamsMounted = '1';
      let currentSpec = spec;
      const paramHost = doc.createElement('div');
      paramHost.className = 'nc-md-prefab-params-host';
      if (wrap) wrap.append(paramHost);
      else img.insertAdjacentElement?.('afterend', paramHost);

      const renderUpdated = async (nextValues, { signal } = {}) => {
        const nextSpec = applyParamValuesToSpec(currentSpec, nextValues);
        const { ensureModuleLoaded } = await import('./prefab-registry.js');
        const { prefabSvg } = await import('./prefabs.js');
        await ensureModuleLoaded(nextSpec).catch(() => {});
        if (signal?.aborted) return null;
        let out = null;
        if (nextSpec.type === 'r_figure' && globalThis.window?.notecompleteRBridge) {
          try {
            const { buildPresetRCode } = await import('./prefabs/r-math/render.js');
            const rCode = buildPresetRCode(nextSpec);
            const res = await globalThis.window.notecompleteRBridge.evalFigure({
              rCode,
              width: nextSpec.width || 480,
              height: nextSpec.height || 300,
              bg: '#ffffff',
            });
            if (signal?.aborted) return null;
            if (res?.ok && res.svg) {
              const withCache = { ...nextSpec, cache: { svg: res.svg, stdout: res.stdout || '', generatedAt: new Date().toISOString(), rVersion: res.rVersion || '' } };
              out = prefabSvg(withCache);
              currentSpec = withCache;
            }
          } catch { /* fall back to JS preview */ }
        }
        if (!out) {
          const previewSpec = nextSpec.type === 'r_figure' ? { ...nextSpec, cache: null } : nextSpec;
          out = prefabSvg(previewSpec);
          currentSpec = nextSpec;
        }
        if (!out?.svg || signal?.aborted) return null;
        const nextUri = renderedPrefabDataUri(currentSpec, out.svg);
        if (nextUri) img.setAttribute('src', nextUri);
        return { spec: currentSpec, uri: nextUri };
      };

      const runner = createParamRunner({
        delayMs: spec.type === 'r_figure' ? 140 : 40,
        render: renderUpdated,
      });

      mountPrefabParamControls(paramHost, spec, {
        onChange: (values) => { runner.schedule(values); },
        onReset: (values) => { runner.schedule(values); },
        onKeep: typeof onSpecCommit === 'function'
          ? async (values) => {
              const res = await renderUpdated(values);
              if (!res?.spec) return;
              const block = await markdownPrefabBlockForSpec(res.spec).catch(() => '');
              if (block) onSpecCommit(img, block, res.spec);
            }
          : null,
      });
    }
  }
}

export const MARKER = /^\s*<!--\s*page\s+(\d+)\s*-->\s*$/;
const PREFAB_ALT = '((?:[^\\]\\n]|\\](?!\\())*)';
export const PREFAB_LINE = new RegExp(`^\\s*!\\[${PREFAB_ALT}\\]\\((data:image\\/svg\\+xml\\S*)\\)\\s*$`);
export const PICTURE_LINE = new RegExp(`^\\s*!\\[${PREFAB_ALT}\\]\\((.+)\\)\\s*$`);
const pictureSource = (src) => /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i.test(src) || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(src);
export const pictureLine = (line) => {
  const m = String(line || '').match(PICTURE_LINE);
  return m && pictureSource(m[2]) ? m : null;
};
// A VPP diagram can be several megabytes. Keep its URI out of the
// regular expression and replace only the selected copy.
export function replaceDiagramUri(text, uri, occurrence, next) {
  const marker = `](${uri})`;
  let at = -1;
  for (let i = 0; i <= occurrence; i++) {
    at = text.indexOf(marker, at + 1);
    if (at < 0) throw Error('The diagram has changed. Reopen it and try again.');
  }
  return text.slice(0, at + 2) + next + text.slice(at + 2 + uri.length);
}

const prefabPattern = () => new RegExp(`!\\[${PREFAB_ALT}\\]\\((data:image\\/svg\\+xml\\S*?)\\)(?=\\s|$)`, 'g');

export const toolbarCommand = (name, title, path, run) => ({
  name,
  title,
  innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" style="fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round"/></svg>`,
  action: (editor) => { Promise.resolve(run(editor)).catch((e) => console.warn(`${name}:`, e)); },
});
export const prefabCommand = (insert) => toolbarCommand('prefab', 'Insert prefab: UML diagram, chart, algorithm, stroke order… (also on right-click)', iconPaths.graph, insert);

export const MARKDOWN_TABLE = '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |';

export async function prefabMarkdown(chosen) {
  if (!chosen) return '';
  if (chosen.kind === 'table') return `\n\n${MARKDOWN_TABLE}\n`;
  if (!chosen.spec) return '';
  const { markdownPrefabBlockForSpec } = await import('./chinese/zh-menu.js');
  const line = await markdownPrefabBlockForSpec(chosen.spec);
  return line ? `\n\n${line}\n` : '';
}

export async function insertPrefabInto(editor, choose, after = () => {}, place = null) {
  if (!editor || !choose) return false;
  const at = place || editor.getSelection(false), anchor = place || editor.getSelection(true) || at;
  let block = await prefabMarkdown(await choose());
  if (!block) return false;
  const end = at && anchor && (anchor.row > at.row || (anchor.row === at.row && anchor.col > at.col)) ? anchor : at;
  if (!end) { editor.paste(block); after(); return true; }
  const lines = String(editor.getContent?.() ?? '').split('\n'), line = lines[end.row] ?? '';
  if (!line.trim()) block = block.replace(/^\n+/, end.row > 0 && lines[end.row - 1].trim() ? '\n' : '');
  if (end.row + 1 < lines.length && !lines[end.row + 1].trim()) block = block.replace(/\n+$/, '');
  const spot = { row: end.row, col: line.length };
  editor.paste(block, spot, spot);
  after();
  return true;
}

export async function latexToPng(tex, display = false, { scale = 3, fontSize = 20 } = {}) {
  const { loadKatex } = await import('./rich-text.js');
  const katex = await loadKatex();
  const mathml = katex.renderToString(tex, { displayMode: display, throwOnError: true, output: 'mathml' });
  const style = `background:#fff;color:#000;font:${fontSize}px/1.25 serif;padding:4px;white-space:nowrap`;
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;left:-100000px;top:0;${style}`;
  probe.innerHTML = mathml;
  document.body.append(probe);
  const rect = probe.getBoundingClientRect();
  const w = Math.max(24, Math.ceil(rect.width) + 10), h = Math.max(20, Math.ceil(rect.height) + 10);
  probe.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
    + `<foreignObject x="0" y="0" width="${w}" height="${h}">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" style="${style}">${mathml}</div>`
    + `</foreignObject></svg>`;
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(Error('LaTeX rasterization failed'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}


export function stripHighlightsForOffice(md) {
  const parts = String(md || '').split(/(```[\s\S]*?```|`[^`\n]+`|!\[[^\]\n]*\]\([^)\n]*\))/g);
  for (let i = 0; i < parts.length; i += 2) parts[i] = stripHighlights(parts[i]);
  return parts.join('');
}

export async function markdownMathForOffice(md, rasterize = latexToPng) {
  const parts = String(md || '').split(/(```[\s\S]*?```|`[^`\n]+`|!\[[^\]\n]*\]\([^)\n]*\))/g);
  const cache = new Map();
  async function rewrite(segment) {
    const found = [...segment.matchAll(MATH_PATTERN)];
    if (!found.length) return segment;
    const info = found.map((m) => {
      const tex = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
      const display = m[1] != null || m[2] != null;
      return { m, tex, display, key: `${display ? 'd' : 'i'}:${tex}` };
    }).filter((x) => x.tex);
    for (const x of info) if (!cache.has(x.key)) cache.set(x.key, await Promise.resolve(rasterize(x.tex, x.display)).catch(() => null));
    let out = '', last = 0;
    for (const x of info) {
      const png = cache.get(x.key);
      if (!png) continue;
      out += `${segment.slice(last, x.m.index)}![${x.tex.replace(/[[\]\n\r]/g, ' ')}](${png})`;
      last = x.m.index + x.m[0].length;
    }
    return out + segment.slice(last);
  }
  for (let i = 0; i < parts.length; i += 2) parts[i] = await rewrite(parts[i]);
  return parts.join('');
}

export async function markdownForOffice(md, rasterize, { embedSpec = false, math = true, latexRasterizer = null } = {}) {
  let text = stripHighlightsForOffice(md);
  if (math) text = await markdownMathForOffice(text, latexRasterizer || undefined);
  const found = [...text.matchAll(prefabPattern())];
  if (!found.length) return text;
  const { extractPrefabSpecFromDataUri } = embedSpec ? await import('./chinese/zh-menu.js') : {};
  const pngs = new Map();
  for (const m of found) if (!pngs.has(m[2])) pngs.set(m[2], await rasterize(stripAnimationFromDataUri(m[2])).catch(() => null));
  let out = '', last = 0;
  for (const m of found) {
    const png = pngs.get(m[2]);
    if (!png) continue;
    const spec = embedSpec ? extractPrefabSpecFromDataUri(m[2], m[1]) : null;
    const alt = spec ? `notecomplete-prefab:${JSON.stringify(spec).replace(/[\[\]\n\r]/g, (c) => (c === '[' ? '\\u005b' : c === ']' ? '\\u005d' : ' '))}` : m[1];
    out += `${text.slice(last, m.index)}![${alt}](${png})`;
    last = m.index + m[0].length;
  }
  return out + text.slice(last);
}

export function svgUriSize(uri) {
  const raw = String(uri || ''), comma = raw.indexOf(',');
  let svg = raw.slice(comma + 1);
  try { svg = /;base64/i.test(raw.slice(0, comma)) ? atob(svg) : decodeURIComponent(svg); } catch {   }
  const head = svg.match(/<svg\b[^>]*>/)?.[0] || '';
  const num = (name) => Number(head.match(new RegExp(`\\s${name}="([\\d.]+)(?:px)?"`))?.[1]) || 0;
  const [w, h] = [num('width'), num('height')];
  if (w && h) return [w, h];
  const box = head.match(/viewBox="[\d.\s-]*?([\d.]+)[\s,]+([\d.]+)"/);
  return box ? [Number(box[1]), Number(box[2])] : null;
}

export async function svgUriToPng(uri, { scale = 2, maxSide = 4096 } = {}) {
  const { imageReady } = await import('./image-ready.js');
  const staticUri = stripAnimationFromDataUri(uri);
  const img = new Image();
  await imageReady(img, staticUri);
  let { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) [w, h] = svgUriSize(staticUri) || [400, 300];
  const k = Math.min(scale, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export function decorateTinyMdeLines(root) {
  if (!root) return;
  paintEditorHighlights(root);
  for (const line of root.children || []) {
    const raw = (line.textContent || '').trimStart();
    const page = raw.startsWith('<!--') ? raw.match(MARKER)?.[1] : undefined;
    if (line.dataset.page !== page) {
      if (page) line.dataset.page = page;
      else delete line.dataset.page;
    }
    const isImage = raw.startsWith('![');
    if (!isImage && !line.dataset.prefab && !line.dataset.picture) continue;
    const prefab = isImage ? raw.match(PREFAB_LINE) : null;
    const picture = isImage && !prefab ? pictureLine(raw) : null;
    if (!prefab && line.dataset.prefab) delete line.dataset.prefab;
    if (!picture && line.dataset.picture) delete line.dataset.picture;
    const more = line.querySelector?.(':scope > .md-prefab-more');
    if (!prefab && !picture) { more?.remove(); continue; }

    const kind = prefab ? 'Prefab' : 'Picture';
    const field = kind.toLowerCase();
    const label = (prefab || picture)[1].trim() || kind;
    if (line.dataset[field] !== label) line.dataset[field] = label;
    if (more) {
      if (more.getAttribute('aria-label') !== `${kind} menu`) more.setAttribute('aria-label', `${kind} menu`);
      continue;
    }
    if (!line.ownerDocument?.createElement) continue;
    const button = line.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'md-prefab-more';
    button.contentEditable = 'false';
    button.tabIndex = -1;
    button.setAttribute('aria-label', `${kind} menu`);
    button.setAttribute('aria-haspopup', 'menu');
    line.append(button);
  }
}

export function attachMarkdownPrefabContextMenu({
  editorContainer,
  previewContainer,
  getText,
  setText: commitText,
  editPrefab = null,
  getEditor = null,
  choosePrefab = null,
  afterInsert = () => {},
  extraEntries = () => [],
}) {
  const setText = (next) => commitText(syncAtTables(next, getText()));
  const findPrefabMatches = (md) => {
    const out = [];
    const re = prefabPattern();
    let m;
    while ((m = re.exec(md))) {
      out.push({ full: m[0], alt: m[1], uri: m[2], index: m.index });
    }
    return out;
  };
  const openEditorFor = async ({ alt, uri, replaceLine }) => {
    if (!editPrefab) return false;
    const { extractPrefabSpecFromDataUri, markdownPrefabBlockForSpec } = await import('./chinese/zh-menu.js');
    const spec = extractPrefabSpecFromDataUri(uri, alt);
    if (!spec) return false;
    const updated = await editPrefab(spec);
    if (!updated) return true;
    const nextBlock = await markdownPrefabBlockForSpec(updated);
    if (nextBlock) replaceLine(nextBlock);
    return true;
  };
  const openMenuFor = async (event, { alt, uri, replaceLine, removeLine, path = '', picture = false }) => {
    event.preventDefault();
    event.stopPropagation();
    const { openContextMenu } = await import('./context-menu.js');
    const { extractPrefabSpecFromDataUri } = await import('./chinese/zh-menu.js');
    const spec = extractPrefabSpecFromDataUri(uri, alt);
    const label = (alt || 'Prefab').trim() || 'Prefab';
    const fullLine = `![${alt}](${uri})`;
    openContextMenu(event.clientX, event.clientY, [
      spec && editPrefab && {
        label: `Edit ${label.length > 32 ? `${label.slice(0, 32)}…` : label}…`,
        icon: 'draw',
        run: () => openEditorFor({ alt, uri, replaceLine }),
      },
      ...(spec?.type === 'textual-analysis' ? ['terms', 'classes'].map((type) => ({
        label: type === 'terms' ? 'Insert linked candidate table' : 'Insert linked class summary',
        icon: 'table',
        run: () => replaceLine(fullLine + '\n\n' + atTableBlock(type) + '\n'),
      })) : []),
      {
        label: 'Zoom / explore image',
        icon: 'image',
        run: () => import('./image-viewer.js').then((m) => m.openImagePreview(uri, alt, { path, name: alt })),
      },
      {
        label: 'Copy Markdown',
        icon: 'copy',
        key: 'Ctrl C',
        run: () => navigator.clipboard?.writeText(fullLine),
      },
      '-',
      {
        label: picture ? 'Delete picture' : 'Delete prefab',
        icon: 'trash',
        danger: true,
        run: () => removeLine(),
      },
    ].filter(Boolean), { title: label.length > 42 ? `${label.slice(0, 42)}…` : label });
  };
  if (editorContainer && getEditor && choosePrefab) {
    editorContainer.addEventListener('contextmenu', (event) => {
      if (event.defaultPrevented || event.shiftKey || event.target.closest?.(':is([data-prefab], [data-picture])')) return;
      const root = editorContainer.querySelector('.TinyMDE');
      if (!root?.contains(event.target)) return;
      const sel = getSelection();
      if (sel && !sel.isCollapsed && root.contains(sel.anchorNode)) return;
      const hit = document.caretRangeFromPoint?.(event.clientX, event.clientY);
      const node = hit?.startContainer;
      if (node?.nodeType === 3) {
        const around = node.data.slice(Math.max(0, hit.startOffset - 1), hit.startOffset + 1);
        if (/\p{Script=Han}/u.test(around)) return;
      }
      const editor = getEditor();
      if (!editor) return;
      event.preventDefault();
      if (hit && root.contains(node)) { sel?.removeAllRanges(); sel?.addRange(hit); }
      const place = editor.getSelection(false);
      const { clientX: x, clientY: y } = event;
      const mark = (tag) => {
        const focus = editor.getSelection(false), anchor = editor.getSelection(true);
        if (!focus) return;
        let { row } = focus, start, end;
        if (anchor && (anchor.row !== row || anchor.col !== focus.col)) {
          start = Math.min(anchor.col, focus.col); end = Math.max(anchor.col, focus.col);
        } else {
          const line = editor.lines?.[row] || '';
          const word = /[\p{L}\p{N}_]/u;
          start = focus.col; end = focus.col;
          while (start > 0 && word.test(line[start - 1])) start--;
          while (end < line.length && word.test(line[end])) end++;
          if (start === end) return;
          editor.setSelection({ row, col: end }, { row, col: start });
        }
        applyHighlight(editor, tag);
      };
      import('./context-menu.js').then(({ openContextMenu }) => openContextMenu(x, y, [
        { label: 'Insert prefab…', icon: 'graph', run: () => insertPrefabInto(editor, choosePrefab, afterInsert, place) },
        { label: 'Underline', icon: 'highlight', run: () => mark('_') },
        { label: 'Normal highlight', icon: 'highlight', run: () => mark('') },
        ...extraEntries(),
        '-',
        navigator.clipboard?.readText && { label: 'Paste', key: 'Ctrl V', run: async () => { const t = await navigator.clipboard.readText().catch(() => ''); if (t) { if (place) editor.paste(t, place, place); else editor.paste(t); } } },
      ].filter(Boolean), { title: 'Markdown' }));
    });
  }
  if (editorContainer) {
    const pillAt = () => {
      const sel = getSelection();
      const node = sel?.anchorNode;
      const line = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.(':is([data-prefab], [data-picture])');
      return line && editorContainer.contains(line) ? line : null;
    };
    const lineIndex = (line) => [...(editorContainer.querySelector('.TinyMDE')?.children || [])].indexOf(line);
    const targetAt = (idx) => {
      const lines = String(getText() || '').split('\n'), line = lines[idx] || '';
      const m = line.match(PREFAB_LINE) || pictureLine(line);
      if (!m) return null;
      return {
        alt: m[1], uri: m[2], picture: !PREFAB_LINE.test(line),
        replaceLine: (nextLine) => { if (idx < lines.length) { lines[idx] = nextLine; setText(lines.join('\n')); } },
        removeLine: () => { if (idx < lines.length) { lines.splice(idx, 1); setText(lines.join('\n')); } },
      };
    };
    const removeAt = (idx) => {
      const cur = String(getText() || '').split('\n');
      if (idx < 0 || idx >= cur.length || !PREFAB_LINE.test(cur[idx])) return;
      cur.splice(idx, 1);
      setText(cur.join('\n'));
    };
    const caretToEnd = (line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      range.collapse(false);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    };
    let marked = null;
    const markPill = () => {
      const line = pillAt();
      if (line === marked) return;
      marked?.classList.remove('prefab-caret');
      marked = line;
      line?.classList.add('prefab-caret');
    };
    document.addEventListener('selectionchange', markPill);
    editorContainer.addEventListener('beforeinput', (event) => {
      const line = pillAt();
      if (!line) return;
      const type = event.inputType || '';
      const sel = getSelection();
      const atEnd = sel.isCollapsed && (() => { const r = document.createRange(); r.selectNodeContents(line); r.setStart(sel.anchorNode, sel.anchorOffset); return r.toString() === ''; })();
      if (type === 'insertParagraph' && atEnd) return;
      event.preventDefault();
      if (type.startsWith('delete')) { removeAt(lineIndex(line)); return; }
      if (type.startsWith('history')) return;
      const data = type === 'insertParagraph' ? '' : (event.data ?? event.dataTransfer?.getData('text/plain') ?? '');
      const idx = lineIndex(line), cur = String(getText() || '').split('\n');
      if (idx < 0 || idx >= cur.length) return;
      cur.splice(idx + 1, 0, data);
      setText(cur.join('\n'));
      const next = editorContainer.querySelector('.TinyMDE')?.children[idx + 1];
      if (next) caretToEnd(next);
    }, true);
    editorContainer.addEventListener('pointerdown', (event) => {
      if (event.target.closest?.('.md-prefab-more')) event.preventDefault();
    }, true);
    editorContainer.addEventListener('click', (event) => {
      const btn = event.target.closest?.('.md-prefab-more');
      if (!btn) return;
      const chip = btn.closest(':is([data-prefab], [data-picture])');
      const root = editorContainer.querySelector('.TinyMDE');
      const idx = chip && root ? [...root.children].indexOf(chip) : -1;
      const target = idx < 0 ? null : targetAt(idx);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      const r = btn.getBoundingClientRect();
      openMenuFor({ clientX: r.right, clientY: r.bottom, preventDefault() {}, stopPropagation() {} }, target);
    });
    editorContainer.addEventListener('dblclick', (event) => {
      const chip = event.target.closest?.(':is([data-prefab], [data-picture])');
      if (!chip || event.target.closest?.('.md-prefab-more')) return;
      const root = editorContainer.querySelector('.TinyMDE');
      const idx = root ? [...root.children].indexOf(chip) : -1;
      const target = idx < 0 ? null : targetAt(idx);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      if (target.picture) import('./image-viewer.js').then((m) => m.openImagePreview(target.uri, target.alt, { name: target.alt }));
      else if (editPrefab) openEditorFor(target);
    });
    editorContainer.addEventListener('contextmenu', (event) => {
      const chip = event.target.closest?.(':is([data-prefab], [data-picture])');
      if (!chip) return;
      const root = editorContainer.querySelector('.TinyMDE');
      if (!root) return;
      const idx = [...root.children].indexOf(chip);
      if (idx < 0) return;
      const target = targetAt(idx);
      if (!target) return;
      openMenuFor(event, target);
    });
  }
  if (previewContainer) {
    let enhanceQueued = false;
    const onSpecCommit = (img, nextBlock) => {
      const allImgs = [...previewContainer.querySelectorAll('img[src^="data:image/svg+xml"]')];
      const occurrence = allImgs.indexOf(img);
      const md = String(getText() || '');
      const matches = findPrefabMatches(md);
      const hit = matches[occurrence];
      if (!hit) return;
      setText(`${md.slice(0, hit.index)}${nextBlock}${md.slice(hit.index + hit.full.length)}`);
    };
    const queueEnhance = () => {
      if (enhanceQueued) return;
      enhanceQueued = true;
      queueMicrotask(() => {
        enhanceQueued = false;
        enhanceMarkdownPrefabPreview(previewContainer, { onSpecCommit }).catch(() => {});
      });
    };
    queueEnhance();
    if (typeof MutationObserver === 'function') {
      const mo = new MutationObserver((records) => {
        if (records.some((r) => r.addedNodes.length > 0)) queueEnhance();
      });
      mo.observe(previewContainer, { childList: true, subtree: true });
    }
    const previewTarget = (event) => {
      const img = event.target.closest?.('img[src^="data:image/svg+xml"]');
      if (!img) return null;
      const src = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || 'Prefab';
      const allImgs = [...previewContainer.querySelectorAll('img[src^="data:image/svg+xml"]')];
      const occurrence = allImgs.indexOf(img);
      const replaceOccurrence = (replacement) => {
        const md = String(getText() || '');
        const matches = findPrefabMatches(md);
        const hit = matches[occurrence] || matches.find((x) => x.uri === src);
        if (!hit) return;
        const before = md.slice(0, hit.index);
        const after = md.slice(hit.index + hit.full.length);
        const nextMd = replacement === null
          ? `${before.replace(/\n?$/, '')}${after.replace(/^\n?/, '\n')}`
          : `${before}${replacement}${after}`;
        setText(nextMd);
      };
      return { alt, uri: src, replaceLine: (nextLine) => replaceOccurrence(nextLine), removeLine: () => replaceOccurrence(null) };
    };
    previewContainer.addEventListener('click', (event) => {
      const img = event.target.closest?.('img');
      if (!img || img.closest?.('a')) return;
      const src = img.getAttribute('src') || '';
      if (!src) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const button = img.closest('.md-diagram-wrap')?.querySelector('.md-diagram-edit-btn');
      import('./image-viewer.js').then((m) => m.openImagePreview(src, img.alt || '', {
        path: img.dataset.file || '', name: img.alt || 'image',
        edit: button ? () => button.click() : null,
      }));
    });
    previewContainer.addEventListener('dblclick', (event) => {
      if (!editPrefab) return;
      const target = previewTarget(event);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      openEditorFor(target);
    });
    previewContainer.addEventListener('contextmenu', (event) => {
      const target = previewTarget(event);
      if (!target) return;
      openMenuFor(event, target);
    });
  }
}

