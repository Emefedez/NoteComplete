import { stepPlayer } from '../prefabs/kit/step-player.js';
import { glyphSvg, gridSvg } from './stroke-svg.js';
import { strokesFor } from './strokes.js';

let players = 0;
const STROKE_MS = (d) => 260 + Math.min(700, (d?.len || 600) * 0.75);
export const isHan = (c) => /\p{Script=Han}/u.test(c);

function loopIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const arc = document.createElementNS(svg.namespaceURI, 'path');
  arc.setAttribute('d', 'M20 12a8 8 0 1 1-2.35-5.65');
  arc.setAttribute('stroke-dasharray', '2.5 2.7');
  const head = document.createElementNS(svg.namespaceURI, 'path');
  head.setAttribute('d', 'M20 4.5v4.5h-4.5');
  svg.append(arc, head);
  return svg;
}

export function strokePlayer(host, { text = '', data = null, size = 180, grid = 'mi', outline = true, still = false, start = 0, autoplay = false, colour = '#1f2328', active = '#d1242f', gridColour = '#e3a9a9', onStep = null, caption = null } = {}) {
  const id = `hzp${++players}`;
  const opts = { size, grid, outline, still, colour, active, gridColour };
  const el = document.createElement('div');
  el.className = 'hz-player';
  const stage = document.createElement('div');
  stage.className = 'hz-stage';
  el.append(stage);
  host.append(el);
  let chars = [], glyphs = {}, plan = [], masks = [];
  const cellLoops = new Map();
  let inRepeatCycle = false;
  const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  const info = (at) => {
    if (!plan.length) return null;
    const k = Math.max(0, Math.min(plan.length - 1, at - 1));
    return { ...plan[k], total: plan.filter((p) => p.c === plan[k].c).length };
  };
  const captionOf = (at) => {
    const missing = chars.filter((c) => isHan(c) && !glyphs[c]);
    const note = missing.length ? ` · No stroke order for ${[...new Set(missing)].join(' ')}` : '';
    if (caption) return caption(at, info(at)) + note;
    if (!plan.length) return missing.length ? `No stroke order for ${[...new Set(missing)].join(' ')}` : '';
    if (at === 0) return `${plan.length} strokes${note}`;
    const i = info(at);
    return `${i.char} · stroke ${i.s + 1} of ${i.total}${chars.length > 1 ? ` · ${at} of ${plan.length}` : ''}${note}`;
  };
  function nextStep(at, { repeating = false, recheck = false } = {}) {
    if (!plan.length) return null;
    if (!repeating && !recheck) {
      if (at < plan.length) return at;
      const firstLoop = plan.findIndex((p) => cellLoops.get(p.c)?.loop);
      if (firstLoop < 0) return null;
      return { start: firstLoop, wait: 520 };
    }
    if (recheck) {
      const firstLoop = plan.findIndex((p) => cellLoops.get(p.c)?.loop);
      if (firstLoop < 0) { inRepeatCycle = false; return null; }
      inRepeatCycle = true;
      return firstLoop;
    }
    for (let idx = at; idx < plan.length; idx++) {
      if (cellLoops.get(plan[idx].c)?.loop) return idx;
    }
    const firstLoop = plan.findIndex((p) => cellLoops.get(p.c)?.loop);
    if (firstLoop < 0) { inRepeatCycle = false; return null; }
    return { start: firstLoop, wait: 520 };
  }
  const player = stepPlayer(el, {
    steps: 0,
    key: 'hanzi',
    duration: (i) => STROKE_MS(plan[i]),
    gap: 160,
    caption: captionOf,
    draw,
    nextStep,
    onChange: (at) => onStep?.(at, plan.length),
    onStop: () => { inRepeatCycle = false; },
  });

  const loopAllBtn = document.createElement('button');
  loopAllBtn.type = 'button';
  loopAllBtn.className = 'pk-button pk-icon hz-loop-all';
  loopAllBtn.append(loopIcon());
  loopAllBtn.setAttribute('aria-pressed', 'false');
  loopAllBtn.title = 'Repeat animation for all characters';
  loopAllBtn.setAttribute('aria-label', 'Repeat animation for all characters');
  player.controls.append(loopAllBtn);

  const loopableIndices = () => chars.map((c, k) => (glyphs[c] ? k : -1)).filter((k) => k >= 0);
  function syncLoopAll() {
    const ks = loopableIndices();
    const allOn = ks.length > 0 && ks.every((k) => cellLoops.get(k)?.loop);
    const someOn = ks.some((k) => cellLoops.get(k)?.loop);
    loopAllBtn.disabled = ks.length === 0;
    loopAllBtn.setAttribute('aria-pressed', String(allOn));
    loopAllBtn.classList.toggle('is-partial', someOn && !allOn);
    const label = allOn ? 'Disable repeat for all characters' : 'Repeat animation for all characters';
    loopAllBtn.title = label;
    loopAllBtn.setAttribute('aria-label', label);
  }
  function setCellLoop(k, next) {
    const st = cellLoops.get(k);
    if (!st) return;
    st.loop = Boolean(next);
    st.btn?.setAttribute('aria-pressed', String(st.loop));
    syncLoopAll();
  }
  function toggleCellLoop(k) {
    const st = cellLoops.get(k);
    if (!st) return;
    setCellLoop(k, !st.loop);
  }
  loopAllBtn.onclick = () => {
    const ks = loopableIndices();
    if (!ks.length) return;
    const allOn = ks.every((k) => cellLoops.get(k)?.loop);
    for (const k of ks) setCellLoop(k, !allOn);
  };

  function build(keepLoopSet = null) {
    inRepeatCycle = false;
    cellLoops.clear();
    const gap = Math.round(opts.size * 0.08);
    stage.style.gap = `${gap}px`;
    stage.replaceChildren();
    plan = [];
    chars.forEach((c, k) => {
      const d = glyphs[c];
      const cell = document.createElement('div');
      cell.className = 'hz-cell';
      const gridMarkup = gridSvg(0, 0, opts.size, opts.grid, opts.gridColour);
      const inner = d
        ? `${gridMarkup}<g data-g="${k}">${glyphSvg(d, { x: 0, y: 0, size: opts.size, animated: true, done: 0, outline: opts.outline, colour: opts.colour, outlineColour: '#dde1e6', id: `${id}-${k}` })}</g>`
        : `${gridMarkup}<text x="${opts.size / 2}" y="${opts.size * 0.8}" font-size="${opts.size * 0.78}" text-anchor="middle" fill="#9aa1ab">${c.replace(/[&<>]/g, '')}</text>`;
      if (d) d.strokes.forEach((_, s) => plan.push({ c: k, char: c, s }));
      cell.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.size} ${opts.size}" width="${opts.size}" height="${opts.size}" style="display:block;max-width:100%;height:auto" role="img" aria-label="Stroke order of ${c}">${inner}</svg>`;
      if (d) {
        const on = Boolean(keepLoopSet?.has(k));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hz-cell-loop';
        btn.append(loopIcon());
        btn.setAttribute('aria-pressed', String(on));
        btn.title = `Repeat animation for ${c}`;
        btn.setAttribute('aria-label', `Repeat animation for ${c}`);
        btn.onclick = (e) => { e.stopPropagation(); toggleCellLoop(k); };
        cell.append(btn);
        cellLoops.set(k, { loop: on, btn });
      }
      stage.append(cell);
    });
    if (opts.still && plan.length) {
      const copy = document.createElement('div');
      copy.className = 'hz-still';
      copy.setAttribute('role', 'img');
      copy.setAttribute('aria-label', `${chars.join('')}, finished`);
      copy.style.gap = `${gap}px`;
      copy.innerHTML = chars.map((c) => {
        const d = glyphs[c];
        return `<div class="hz-cell"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${opts.size} ${opts.size}" width="${opts.size}" height="${opts.size}" style="display:block;max-width:100%;height:auto">${gridSvg(0, 0, opts.size, opts.grid, opts.gridColour)}${d ? glyphSvg(d, { x: 0, y: 0, size: opts.size, colour: opts.colour }) : ''}</svg></div>`;
      }).join('');
      stage.append(copy);
    }
    masks = plan.map((p) => stage.querySelector(`[data-g="${p.c}"] [data-i="${p.s}"]`));
    plan.forEach((p, i) => { p.len = Number(masks[i]?.dataset.len) || 600; });
    syncLoopAll();
  }
  function draw(i, t) {
    masks.forEach((m, k) => {
      if (!m) return;
      const len = plan[k].len;
      const keepDone = inRepeatCycle && !cellLoops.get(plan[k].c)?.loop;
      const f = keepDone ? 1 : (k < i ? 1 : k === i ? t : 0);
      m.setAttribute('stroke-dashoffset', String(Math.round(len * (1 - f))));
      m.setAttribute('stroke', !keepDone && k === i && t > 0 && t < 1 ? opts.active : opts.colour);
    });
  }
  async function setText(next, given = null) {
    chars = [...String(next || '')].filter((c) => c.trim());
    const want = chars.filter(isHan);
    glyphs = { ...(given || {}) };
    const missing = want.filter((c) => !glyphs[c]);
    if (missing.length) Object.assign(glyphs, await strokesFor(missing.join('')).catch(() => ({})));
    build();
    player.setSteps(plan.length, start === 'all' ? plan.length : start);
    if (autoplay) player.play();
    return glyphs;
  }
  const ready = setText(text, data);
  return {
    el, player, ready,
    get data() { return glyphs; }, get index() { return player.index; }, get steps() { return player.steps; }, get plan() { return plan; },
    play: () => player.play(), pause: () => player.pause(), go: (i) => player.go(i), forward: () => player.forward(), replay: () => player.replay(),
    setText: (t, d) => { autoplay = false; return setText(t, d); },
    set(next) {
      const at = player.index;
      const activeLoops = new Set([...cellLoops.entries()].filter(([, st]) => st.loop).map(([k]) => k));
      Object.assign(opts, next);
      build(activeLoops);
      player.setSteps(plan.length, at);
    },
    focus: () => player.el.focus({ preventScroll: true }),
    destroy() { inRepeatCycle = false; player.destroy(); el.remove(); },
  };
}
