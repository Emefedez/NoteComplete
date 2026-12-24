import { editorShell, field, textInput, numberInput, selectInput, make, button } from '../kit/index.js';
import {
  normalize,
  render,
  GATE_TYPES,
  GATE_SHAPES,
  GATE_W,
  GATE_H,
  INPUT_W,
  INPUT_H,
  OUTPUT_W,
  OUTPUT_H,
  pinYOffsets,
  PRESETS,
} from './render.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRID = 8;
const snap = (v) => Math.round(v / GRID) * GRID;

const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
  return el;
};

function ensureStyles() {
  if (typeof document === 'undefined' || document.querySelector('style[data-dc-editor]')) return;
  const s = document.createElement('style');
  s.dataset.dcEditor = '';
  s.textContent = `
    .dc-tool { width: 100%; justify-content: flex-start; gap: 7px; padding: 4px 7px; font-size: 12px; text-align: left; }
    .dc-tool[aria-pressed="true"] { background: var(--k-soft); border-color: var(--k-accent); color: var(--k-accent); font-weight: 600; }
    .dc-tool svg { width: 22px; height: 15px; flex: none; }
    .dc-tool kbd { margin-left: auto; font: 10.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace; padding: 2px 4px; border-radius: 4px; background: var(--k-chrome); color: var(--k-muted); border: 1px solid var(--k-line); }
    .dc-canvas-wrap { position: relative; width: 100%; height: 100%; overflow: hidden; user-select: none; -webkit-user-select: none; background-color: #ffffff; background-image: radial-gradient(#d5dce6 1px, transparent 1px); background-size: 16px 16px; border-radius: 6px; border: 1px solid var(--k-line); }
    .dc-canvas-wrap svg.dc-stage { width: 100%; height: 100%; display: block; touch-action: none; }
    .dc-port { cursor: crosshair; transition: r .1s ease, fill .1s ease; }
    .dc-port:hover { r: 6.5; fill: #2563eb; }
    .dc-wire-hit { cursor: pointer; stroke: transparent; stroke-width: 12; fill: none; }
    .dc-wire-hit:hover { stroke: rgba(37, 99, 235, 0.22); }
    .dc-node-hit { cursor: grab; }
    .dc-node-hit:active { cursor: grabbing; }
    .dc-bar-sep { width: 1px; height: 18px; background: var(--k-line); margin: 0 2px; flex: none; }
    .dc-pill { display: inline-flex; align-items: center; padding: 1px 8px; border-radius: 99px; font-size: 11.5px; font-weight: 700; }
    .dc-hint { font-size: 11px; color: var(--k-muted); line-height: 1.4; margin: 4px 2px 0; }
  `;
  document.head.append(s);
}

function gateIconSvg(type) {
  const sh = GATE_SHAPES[type] || GATE_SHAPES.DEFAULT;
  const s = svgEl('svg', { viewBox: '-2 -2 60 40', width: 22, height: 15, 'aria-hidden': 'true' });
  if (sh.extra) s.append(svgEl('path', { d: sh.extra, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
  s.append(svgEl('path', { d: sh.body, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }));
  if (sh.bubble) s.append(svgEl('circle', { cx: sh.bubble.cx, cy: sh.bubble.cy, r: sh.bubble.r + 0.5, fill: 'var(--k-surface, #fff)', stroke: 'currentColor', 'stroke-width': 2.4 }));
  return s;
}

function ioIconSvg(kind) {
  const s = svgEl('svg', { viewBox: '0 0 28 18', width: 22, height: 15, 'aria-hidden': 'true' });
  if (kind === 'input') {
    s.append(svgEl('rect', { x: 1.5, y: 2, width: 20, height: 14, rx: 3.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8 }));
    s.append(svgEl('rect', { x: 13, y: 4.5, width: 6, height: 9, rx: 1.5, fill: 'currentColor' }));
    s.append(svgEl('line', { x1: 21.5, y1: 9, x2: 27, y2: 9, stroke: 'currentColor', 'stroke-width': 1.8 }));
  } else if (kind === 'output') {
    s.append(svgEl('line', { x1: 1, y1: 9, x2: 6.5, y2: 9, stroke: 'currentColor', 'stroke-width': 1.8 }));
    s.append(svgEl('rect', { x: 6.5, y: 2, width: 20, height: 14, rx: 7, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8 }));
    s.append(svgEl('circle', { cx: 13, cy: 9, r: 3.2, fill: 'currentColor' }));
  } else if (kind === 'wire') {
    s.append(svgEl('path', { d: 'M3 14 H13 V4 H25', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    s.append(svgEl('circle', { cx: 3, cy: 14, r: 2.2, fill: 'currentColor' }));
    s.append(svgEl('circle', { cx: 25, cy: 4, r: 2.2, fill: 'currentColor' }));
  } else {
    s.append(svgEl('path', { d: 'M6 2 L6 15 L10 11.5 L13 16 L15.2 14.8 L12.3 10.3 L17.5 10.3 Z', fill: 'currentColor' }));
  }
  return s;
}

export function open(root, { spec, editing, host }) {
  ensureStyles();
  let model = normalize(spec);
  let tool = 'select'; // 'select' | 'wire' | 'input' | 'output' | gate type
  let selected = null; // { kind: 'input'|'gate'|'output', id } | { kind: 'wire', srcId, dstKind, dstId, pinIndex }
  let wireDraft = null; // { srcId, x1, y1, x2, y2 }
  let drag = null; // { kind, id, startX, startY, origX, origY, moved } | { kind: 'pan', ... }
  let hoverPt = null; // { x, y } for placement ghost
  let view = null; // { x, y, w, h }
  let lastOut = null;
  const past = [];
  const future = [];

  const shell = editorShell(root, {
    id: 'digital-circuit',
    title: 'Digital circuit',
    applyLabel: host.applyLabel,
    onApply: () => host.done(model),
    onCancel: () => host.cancel(),
    undo: () => step(past, future),
    redo: () => step(future, past),
    palette: true,
    panel: true,
    help: [
      {
        title: 'Canvas & Wiring',
        icon: 'share',
        rows: [
          { icon: 'select', does: 'Click any gate, input, output or wire to select; drag nodes to reposition' },
          { icon: 'draw', does: 'Drag from a blue output port dot (right side) onto any gate or output to wire' },
          { icon: 'draw', does: 'Click an input switch’s 0/1 badge to toggle it live and watch signals propagate' },
          { icon: 'pan', does: 'Drag empty canvas (or middle-drag) to pan · Ctrl + scroll to zoom · Double-click to fit' },
        ],
      },
      {
        title: 'Keyboard',
        icon: 'keyboard',
        rows: [
          { keys: 'V / W', does: 'Select tool · Wire tool' },
          { keys: 'I / O', does: 'Place Input switch · Place Output probe' },
          { keys: '1 … 7', does: 'Place AND, OR, NOT, NAND, NOR, XOR, XNOR (hold Shift to place multiple)' },
          { keys: 'Delete / Backspace', does: 'Remove selected node or wire' },
          { keys: 'Ctrl Z / Ctrl Shift Z', does: 'Undo · redo' },
          { keys: 'Ctrl Enter / Esc', does: `${editing ? 'Apply' : 'Insert'} · Cancel (or back to Select)` },
        ],
      },
    ],
  });

  // Extra UML-style toolbar controls
  const delBtn = button('backspace', 'Delete selection (Del)', { iconOnly: true });
  const autoLayoutBtn = button('fit', 'Auto-layout circuit', { iconOnly: true });
  const clearBtn = button('trash', 'Clear circuit', { iconOnly: true });
  const zoomOutBtn = button('minus', 'Zoom out (−)', { iconOnly: true });
  const zoomInBtn = button('plus', 'Zoom in (+)', { iconOnly: true });
  const fitBtn = button('fit', 'Fit to view', { title: 'Fit diagram in view' });
  fitBtn.querySelector('span').textContent = 'Fit';

  const presetSel = make(
    'select',
    { title: 'Load a circuit preset', style: 'max-width:148px;font-size:12px' },
    make('option', { value: '', textContent: 'Presets…' }),
    ...Object.entries(PRESETS).map(([k, p]) => make('option', { value: k, textContent: p.label })),
    make('option', { value: '__blank', textContent: 'Blank circuit' }),
  );

  const titleEl = shell.bar.querySelector('.pk-title');
  const sep1 = make('span', { className: 'dc-bar-sep' });
  const sep2 = make('span', { className: 'dc-bar-sep' });
  titleEl.after(sep1, delBtn, autoLayoutBtn, clearBtn, sep2, zoomOutBtn, zoomInBtn, fitBtn, presetSel);

  // Canvas stage
  shell.canvas.style.padding = '8px';
  shell.canvas.style.display = 'block';
  const wrap = make('div', { className: 'dc-canvas-wrap' });
  const stage = svgEl('svg', { class: 'dc-stage', xmlns: SVG_NS });
  wrap.append(stage);
  shell.canvas.replaceChildren(wrap);

  function pushUndo() {
    past.push(JSON.stringify(model));
    if (past.length > 200) past.shift();
    future.length = 0;
  }

  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(model));
    model = normalize(JSON.parse(from.pop()));
    selected = null;
    wireDraft = null;
    draw(true);
  }

  function mutate(fn, { rebuildPanel = true, recordUndo = true } = {}) {
    if (recordUndo) pushUndo();
    const copy = structuredClone(model);
    fn(copy);
    model = normalize(copy);
    draw(rebuildPanel);
  }

  function setTool(next) {
    tool = next;
    wireDraft = null;
    hoverPt = null;
    syncPalette();
    updateCursor();
    drawStage();
    if (tool === 'wire') shell.say('Wire tool: click an output port (or node), then click a gate or output to connect.');
    else if (tool === 'select') shell.say('Select tool: drag nodes to move, drag output ports to wire, click switches to toggle.');
    else shell.say(`Click on the canvas to place ${tool.toUpperCase()} (hold Shift for multiple, Esc to cancel).`);
  }

  function updateCursor() {
    if (tool === 'wire') stage.style.cursor = 'crosshair';
    else if (tool !== 'select') stage.style.cursor = 'copy';
    else stage.style.cursor = drag?.kind === 'pan' ? 'grabbing' : 'default';
  }

  function nextId(prefix) {
    const used = new Set([
      ...model.inputs.map((i) => i.id),
      ...model.gates.map((g) => g.id),
      ...model.outputs.map((o) => o.id),
    ]);
    let n = 1;
    while (used.has(`${prefix}${n}`)) n++;
    return `${prefix}${n}`;
  }

  function renameId(oldId, newIdRaw) {
    const newId = String(newIdRaw || '').trim();
    if (!newId || newId === oldId) return;
    mutate((m) => {
      for (const inp of m.inputs) if (inp.id === oldId) inp.id = newId;
      for (const g of m.gates) {
        if (g.id === oldId) g.id = newId;
        g.inputs = g.inputs.map((x) => (x === oldId ? newId : x));
      }
      for (const out of m.outputs) {
        if (out.id === oldId) out.id = newId;
        if (out.from === oldId) out.from = newId;
      }
      if (selected?.id === oldId) selected = { ...selected, id: newId };
    }, { rebuildPanel: false });
  }

  function connectWire(srcId, dstKind, dstId) {
    if (!srcId || !dstId || srcId === dstId) return;
    mutate((m) => {
      if (dstKind === 'gate') {
        const g = m.gates.find((x) => x.id === dstId);
        if (!g) return;
        if (g.type === 'NOT') g.inputs = [srcId];
        else g.inputs.push(srcId);
      } else if (dstKind === 'output') {
        const o = m.outputs.find((x) => x.id === dstId);
        if (o) o.from = srcId;
      }
    });
    shell.say(`Wired ${srcId} → ${dstId}`);
  }

  function deleteSelected() {
    if (!selected) return;
    const sel = selected;
    selected = null;
    mutate((m) => {
      if (sel.kind === 'input') {
        m.inputs = m.inputs.filter((x) => x.id !== sel.id);
        for (const g of m.gates) g.inputs = g.inputs.filter((x) => x !== sel.id);
        for (const o of m.outputs) if (o.from === sel.id) o.from = '';
      } else if (sel.kind === 'gate') {
        m.gates = m.gates.filter((x) => x.id !== sel.id);
        for (const g of m.gates) g.inputs = g.inputs.filter((x) => x !== sel.id);
        for (const o of m.outputs) if (o.from === sel.id) o.from = '';
      } else if (sel.kind === 'output') {
        m.outputs = m.outputs.filter((x) => x.id !== sel.id);
      } else if (sel.kind === 'wire') {
        if (sel.dstKind === 'gate') {
          const g = m.gates.find((x) => x.id === sel.dstId);
          if (g) g.inputs.splice(sel.pinIndex, 1);
        } else if (sel.dstKind === 'output') {
          const o = m.outputs.find((x) => x.id === sel.dstId);
          if (o) o.from = '';
        }
      }
    });
  }

  function toggleInput(id) {
    mutate((m) => {
      const inp = m.inputs.find((x) => x.id === id);
      if (inp) inp.value = inp.value ? 0 : 1;
    });
  }

  function fitView() {
    if (!lastOut) return;
    const pad = 28;
    view = {
      x: -pad,
      y: -pad,
      w: Math.max(360, lastOut.width + pad * 2),
      h: Math.max(200, lastOut.height + pad * 2),
    };
    applyViewBox();
  }

  function applyViewBox() {
    if (!view) return;
    stage.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  }

  function zoomBy(factor, cx = null, cy = null) {
    if (!view) fitView();
    const minW = 140;
    const maxW = 2400;
    const nw = Math.max(minW, Math.min(maxW, view.w * factor));
    const ratio = nw / view.w;
    const nh = view.h * ratio;
    const px = cx ?? view.x + view.w / 2;
    const py = cy ?? view.y + view.h / 2;
    view = {
      x: px - (px - view.x) * ratio,
      y: py - (py - view.y) * ratio,
      w: nw,
      h: nh,
    };
    applyViewBox();
  }

  function clientToSvg(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height || !view) return { x: 0, y: 0 };
    const scale = Math.min(rect.width / view.w, rect.height / view.h);
    const drawnW = view.w * scale;
    const drawnH = view.h * scale;
    const offX = (rect.width - drawnW) / 2;
    const offY = (rect.height - drawnH) / 2;
    return {
      x: view.x + (clientX - rect.left - offX) / scale,
      y: view.y + (clientY - rect.top - offY) / scale,
    };
  }

  // Build left UML-style tool palette
  const toolButtons = [];
  function addToolButton(id, label, iconEl, keyHint) {
    const b = make(
      'button',
      { type: 'button', className: 'pk-button dc-tool', title: `${label}${keyHint ? ` (${keyHint})` : ''}` },
      iconEl,
      make('span', { textContent: label }),
      keyHint && make('kbd', { textContent: keyHint }),
    );
    b.dataset.tool = id;
    b.onclick = () => setTool(id);
    toolButtons.push(b);
    return b;
  }

  function buildPalette() {
    shell.palette.replaceChildren(
      make('h4', { textContent: 'Tools' }),
      addToolButton('select', 'Select / Drag', ioIconSvg('select'), 'V'),
      addToolButton('wire', 'Wire', ioIconSvg('wire'), 'W'),
      make('h4', { textContent: 'I/O' }),
      addToolButton('input', 'Input switch', ioIconSvg('input'), 'I'),
      addToolButton('output', 'Output probe', ioIconSvg('output'), 'O'),
      make('h4', { textContent: 'Logic Gates' }),
      ...GATE_TYPES.map((t, i) => addToolButton(t, t, gateIconSvg(t), String(i + 1))),
      make('p', { className: 'dc-hint', textContent: 'Drag any blue output dot to a gate or output to wire.' }),
    );
    syncPalette();
  }

  function syncPalette() {
    for (const b of toolButtons) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
  }

  // Toolbar actions
  delBtn.onclick = () => deleteSelected();
  autoLayoutBtn.onclick = () => {
    mutate((m) => {
      for (const i of m.inputs) { delete i.x; delete i.y; }
      for (const g of m.gates) { delete g.x; delete g.y; }
      for (const o of m.outputs) { delete o.x; delete o.y; }
    });
    fitView();
    shell.say('Auto-layout applied.');
  };
  clearBtn.onclick = () => {
    selected = null;
    wireDraft = null;
    mutate((m) => {
      m.inputs = [];
      m.gates = [];
      m.outputs = [];
    });
    shell.say('Circuit cleared. Press Ctrl+Z to undo.');
  };
  zoomOutBtn.onclick = () => zoomBy(1.25);
  zoomInBtn.onclick = () => zoomBy(0.8);
  fitBtn.onclick = () => fitView();
  presetSel.onchange = () => {
    const val = presetSel.value;
    presetSel.value = '';
    if (!val) return;
    selected = null;
    wireDraft = null;
    if (val === '__blank') {
      mutate((m) => {
        m.title = 'New Circuit';
        m.inputs = [{ id: 'A', label: 'A', value: 1 }, { id: 'B', label: 'B', value: 0 }];
        m.gates = [];
        m.outputs = [{ id: 'Y', label: 'Y', from: '' }];
      });
    } else if (PRESETS[val]) {
      pushUndo();
      model = normalize(structuredClone(PRESETS[val].spec));
      draw(true);
    }
    fitView();
  };

  function getNodeRect(kind, id) {
    const L = lastOut?.layout;
    if (!L) return null;
    const nIn = model.inputs.length;
    if (kind === 'input') {
      const i = model.inputs.findIndex((x) => x.id === id);
      if (i < 0) return null;
      return { x: L.nodeX[i], y: L.nodeY[i], w: INPUT_W, h: INPUT_H, outX: L.nodeOutX[i], outY: L.nodeOutY[i] };
    }
    if (kind === 'gate') {
      const gi = model.gates.findIndex((x) => x.id === id);
      if (gi < 0) return null;
      const ni = nIn + gi;
      return { x: L.nodeX[ni], y: L.nodeY[ni], w: GATE_W, h: GATE_H, outX: L.nodeOutX[ni], outY: L.nodeOutY[ni], inX: L.gateInX[gi] };
    }
    if (kind === 'output') {
      const oi = model.outputs.findIndex((x) => x.id === id);
      if (oi < 0) return null;
      return { x: L.outX[oi], y: L.outY[oi], w: OUTPUT_W, h: OUTPUT_H, inX: L.outX[oi], inY: L.outY[oi] + OUTPUT_H / 2 };
    }
    return null;
  }

  function findDropTarget(pt, excludeSrcId) {
    const L = lastOut?.layout;
    if (!L) return null;
    const nIn = model.inputs.length;
    const pad = 16;
    for (let gi = 0; gi < model.gates.length; gi++) {
      const g = model.gates[gi];
      if (g.id === excludeSrcId) continue;
      const x = L.nodeX[nIn + gi];
      const y = L.nodeY[nIn + gi];
      if (pt.x >= x - pad && pt.x <= x + GATE_W + 6 && pt.y >= y - 8 && pt.y <= y + GATE_H + 8) {
        return { dstKind: 'gate', dstId: g.id, x: L.gateInX[gi], y: y + GATE_H / 2 };
      }
    }
    for (let oi = 0; oi < model.outputs.length; oi++) {
      const o = model.outputs[oi];
      const x = L.outX[oi];
      const y = L.outY[oi];
      if (pt.x >= x - pad && pt.x <= x + OUTPUT_W + 6 && pt.y >= y - 8 && pt.y <= y + OUTPUT_H + 8) {
        return { dstKind: 'output', dstId: o.id, x, y: y + OUTPUT_H / 2 };
      }
    }
    return null;
  }

  function drawStage() {
    if (!lastOut) return;
    const L = lastOut.layout;
    // Strip outer <svg> wrapper to embed crisp rendered circuit inside our pan/zoom stage
    const inner = lastOut.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const overlay = [];

    // Interactive wire hit targets & selection highlight
    if (L?.wireMeta) {
      for (const w of L.wireMeta) {
        const isSel =
          selected?.kind === 'wire' &&
          selected.srcId === w.srcId &&
          selected.dstKind === w.dstKind &&
          selected.dstId === w.dstId &&
          selected.pinIndex === w.pinIndex;
        if (isSel) {
          overlay.push(`<path d="${w.d}" fill="none" stroke="#2563eb" stroke-width="5" stroke-opacity="0.32" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`);
        }
        overlay.push(
          `<path class="dc-wire-hit" d="${w.d}" data-wire-src="${w.srcId}" data-wire-dk="${w.dstKind}" data-wire-dst="${w.dstId}" data-wire-pin="${w.pinIndex}"/>`,
        );
      }
    }

    const nIn = model.inputs.length;

    // Input interactive hit boxes + output port dots
    for (let i = 0; i < nIn; i++) {
      const inp = model.inputs[i];
      const x = L.nodeX[i];
      const y = L.nodeY[i];
      const isSel = selected?.kind === 'input' && selected.id === inp.id;
      if (isSel) {
        overlay.push(`<rect x="${x - 4}" y="${y - 4}" width="${INPUT_W + 8}" height="${INPUT_H + 8}" rx="9" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 2" pointer-events="none"/>`);
      }
      overlay.push(`<rect class="dc-node-hit" x="${x}" y="${y}" width="${INPUT_W - 24}" height="${INPUT_H}" rx="6" fill="transparent" data-node-kind="input" data-node-id="${inp.id}"/>`);
      overlay.push(`<rect style="cursor:pointer" x="${x + INPUT_W - 24}" y="${y}" width="24" height="${INPUT_H}" rx="4" fill="transparent" data-toggle-input="${inp.id}"/>`);
      overlay.push(`<circle class="dc-port" cx="${L.nodeOutX[i]}" cy="${L.nodeOutY[i]}" r="4.5" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" data-port-out="${inp.id}"/>`);
    }

    // Gate interactive hit boxes + input/output port dots
    for (let gi = 0; gi < model.gates.length; gi++) {
      const g = model.gates[gi];
      const ni = nIn + gi;
      const x = L.nodeX[ni];
      const y = L.nodeY[ni];
      const isSel = selected?.kind === 'gate' && selected.id === g.id;
      if (isSel) {
        overlay.push(`<rect x="${x - 5}" y="${y - 5}" width="${GATE_W + 10}" height="${GATE_H + 10}" rx="8" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 2" pointer-events="none"/>`);
      }
      overlay.push(`<rect class="dc-node-hit" x="${x}" y="${y}" width="${GATE_W}" height="${GATE_H}" rx="4" fill="transparent" data-node-kind="gate" data-node-id="${g.id}"/>`);
      // Input pin dots
      const pinOffsets = pinYOffsets(Math.max(g.type === 'NOT' ? 1 : 2, g.inputs.length));
      for (let p = 0; p < pinOffsets.length; p++) {
        overlay.push(`<circle class="dc-port" cx="${L.gateInX[gi]}" cy="${y + pinOffsets[p]}" r="3.6" fill="#ffffff" stroke="#64748b" stroke-width="1.4" data-port-in-kind="gate" data-port-in-id="${g.id}"/>`);
      }
      // Output port dot
      overlay.push(`<circle class="dc-port" cx="${L.nodeOutX[ni]}" cy="${L.nodeOutY[ni]}" r="4.5" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" data-port-out="${g.id}"/>`);
    }

    // Output interactive hit boxes + input port dot
    for (let oi = 0; oi < model.outputs.length; oi++) {
      const o = model.outputs[oi];
      const x = L.outX[oi];
      const y = L.outY[oi];
      const isSel = selected?.kind === 'output' && selected.id === o.id;
      if (isSel) {
        overlay.push(`<rect x="${x - 4}" y="${y - 4}" width="${OUTPUT_W + 8}" height="${OUTPUT_H + 8}" rx="18" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 2" pointer-events="none"/>`);
      }
      overlay.push(`<rect class="dc-node-hit" x="${x}" y="${y}" width="${OUTPUT_W}" height="${OUTPUT_H}" rx="15" fill="transparent" data-node-kind="output" data-node-id="${o.id}"/>`);
      overlay.push(`<circle class="dc-port" cx="${x}" cy="${y + OUTPUT_H / 2}" r="4.5" fill="#ffffff" stroke="#64748b" stroke-width="1.6" data-port-in-kind="output" data-port-in-id="${o.id}"/>`);
    }

    // Placement ghost preview
    if (hoverPt && tool !== 'select' && tool !== 'wire') {
      const gx = snap(hoverPt.x);
      const gy = snap(hoverPt.y);
      if (tool === 'input') {
        overlay.push(`<rect x="${gx}" y="${gy}" width="${INPUT_W}" height="${INPUT_H}" rx="6" fill="rgba(37,99,235,0.1)" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>`);
      } else if (tool === 'output') {
        overlay.push(`<rect x="${gx}" y="${gy}" width="${OUTPUT_W}" height="${OUTPUT_H}" rx="15" fill="rgba(37,99,235,0.1)" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>`);
      } else {
        const sh = GATE_SHAPES[tool] || GATE_SHAPES.DEFAULT;
        overlay.push(`<g transform="translate(${gx} ${gy})" opacity="0.65" pointer-events="none"><path d="${sh.body}" fill="#eff6ff" stroke="#2563eb" stroke-width="1.8" stroke-dasharray="4 2"/></g>`);
      }
    }

    // Active wire preview rubber-band
    if (wireDraft) {
      const { x1, y1, x2, y2 } = wireDraft;
      const midX = (x1 + x2) / 2;
      const d = x2 >= x1 + 12 ? `M${x1},${y1}H${midX}V${y2}H${x2}` : `M${x1},${y1}L${x2},${y2}`;
      overlay.push(`<path d="${d}" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-dasharray="5 3" stroke-linecap="round" pointer-events="none"/>`);
      overlay.push(`<circle cx="${x2}" cy="${y2}" r="4" fill="#2563eb" pointer-events="none"/>`);
    }

    stage.innerHTML = inner + `<g class="dc-overlay">${overlay.join('')}</g>`;
    applyViewBox();
  }

  function draw(rebuildPanel = false) {
    lastOut = render(model);
    if (!view) fitView();
    drawStage();
    shell.history(past.length > 0, future.length > 0);
    delBtn.disabled = !selected;
    const sim = lastOut.sim;
    if (sim.hasCycle) {
      shell.say(sim.error, true);
    } else if (!wireDraft) {
      const outSummary = model.outputs.map((o) => `${o.label}=${sim.outputs[o.id] ?? 'X'}`).join(' · ');
      if (outSummary) shell.say(`Live: ${outSummary} · Drag ports to wire, click switches to toggle`);
    }
    if (rebuildPanel) renderPanel();
  }

  // Canvas pointer interaction
  stage.addEventListener('pointerdown', (e) => {
    if (e.button === 1) {
      e.preventDefault();
      drag = { kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, origView: { ...view } };
      stage.setPointerCapture?.(e.pointerId);
      updateCursor();
      return;
    }
    if (e.button !== 0) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    const target = e.target;

    // 1. Placement tool active
    if (tool !== 'select' && tool !== 'wire') {
      const px = Math.max(12, snap(pt.x));
      const py = Math.max(12, snap(pt.y));
      let newSel = null;
      mutate((m) => {
        if (tool === 'input') {
          const id = nextId('I');
          m.inputs.push({ id, label: id, value: 0, x: px, y: py });
          newSel = { kind: 'input', id };
        } else if (tool === 'output') {
          const id = nextId('Y');
          m.outputs.push({ id, label: id, from: '', x: px, y: py });
          newSel = { kind: 'output', id };
        } else {
          const id = nextId('G');
          m.gates.push({ id, type: tool, inputs: [], x: px, y: py });
          newSel = { kind: 'gate', id };
        }
      });
      selected = newSel;
      if (!e.shiftKey) setTool('select');
      draw(true);
      return;
    }

    // 2. Output port handle -> start dragging a wire immediately!
    const outPortId = target.getAttribute?.('data-port-out');
    if (outPortId) {
      e.preventDefault();
      const rect = getNodeRect(model.inputs.some((x) => x.id === outPortId) ? 'input' : 'gate', outPortId);
      if (rect) {
        wireDraft = { srcId: outPortId, x1: rect.outX, y1: rect.outY, x2: pt.x, y2: pt.y, dragging: true };
        stage.setPointerCapture?.(e.pointerId);
        drawStage();
      }
      return;
    }

    // 3. Wire tool active: click source, then click destination
    if (tool === 'wire') {
      const nodeKind = target.getAttribute?.('data-node-kind') || (target.getAttribute?.('data-toggle-input') ? 'input' : null);
      const nodeId = target.getAttribute?.('data-node-id') || target.getAttribute?.('data-toggle-input');
      const portInKind = target.getAttribute?.('data-port-in-kind');
      const portInId = target.getAttribute?.('data-port-in-id');

      if (!wireDraft) {
        if ((nodeKind === 'input' || nodeKind === 'gate') && nodeId) {
          const rect = getNodeRect(nodeKind, nodeId);
          if (rect) {
            wireDraft = { srcId: nodeId, x1: rect.outX, y1: rect.outY, x2: pt.x, y2: pt.y, dragging: false };
            drawStage();
          }
        }
      } else {
        const dk = portInKind || (nodeKind === 'gate' || nodeKind === 'output' ? nodeKind : null);
        const di = portInId || (dk ? nodeId : null);
        if (dk && di && di !== wireDraft.srcId) {
          connectWire(wireDraft.srcId, dk, di);
        }
        wireDraft = null;
        drawStage();
      }
      return;
    }

    // 4. Click input switch value badge -> toggle 0/1 live
    const toggleId = target.getAttribute?.('data-toggle-input');
    if (toggleId) {
      selected = { kind: 'input', id: toggleId };
      toggleInput(toggleId);
      return;
    }

    // 5. Click wire -> select wire
    const wireSrc = target.getAttribute?.('data-wire-src');
    if (wireSrc) {
      selected = {
        kind: 'wire',
        srcId: wireSrc,
        dstKind: target.getAttribute('data-wire-dk'),
        dstId: target.getAttribute('data-wire-dst'),
        pinIndex: Number(target.getAttribute('data-wire-pin')),
      };
      draw(true);
      return;
    }

    // 6. Click node -> select & start drag
    const nodeKind = target.getAttribute?.('data-node-kind');
    const nodeId = target.getAttribute?.('data-node-id');
    if (nodeKind && nodeId) {
      e.preventDefault();
      selected = { kind: nodeKind, id: nodeId };
      const rect = getNodeRect(nodeKind, nodeId);
      if (rect) {
        drag = { kind: nodeKind, id: nodeId, startX: pt.x, startY: pt.y, origX: rect.x, origY: rect.y, moved: false };
        stage.setPointerCapture?.(e.pointerId);
      }
      draw(true);
      return;
    }

    // 7. Empty canvas -> deselect & pan
    if (selected) {
      selected = null;
      draw(true);
    }
    drag = { kind: 'pan', startClientX: e.clientX, startClientY: e.clientY, origView: { ...view } };
    stage.setPointerCapture?.(e.pointerId);
    updateCursor();
  });

  stage.addEventListener('pointermove', (e) => {
    const pt = clientToSvg(e.clientX, e.clientY);

    if (tool !== 'select' && tool !== 'wire') {
      hoverPt = pt;
      drawStage();
      return;
    }

    if (wireDraft) {
      const snapTarget = findDropTarget(pt, wireDraft.srcId);
      wireDraft.x2 = snapTarget ? snapTarget.x : pt.x;
      wireDraft.y2 = snapTarget ? snapTarget.y : pt.y;
      drawStage();
      return;
    }

    if (!drag) return;

    if (drag.kind === 'pan') {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = Math.min(rect.width / drag.origView.w, rect.height / drag.origView.h);
      view = {
        ...drag.origView,
        x: drag.origView.x - (e.clientX - drag.startClientX) / scale,
        y: drag.origView.y - (e.clientY - drag.startClientY) / scale,
      };
      applyViewBox();
      return;
    }

    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    if (!drag.moved) {
      pushUndo();
      drag.moved = true;
    }
    const nx = Math.max(8, snap(drag.origX + dx));
    const ny = Math.max(8, snap(drag.origY + dy));
    if (drag.kind === 'input') {
      const inp = model.inputs.find((x) => x.id === drag.id);
      if (inp) { inp.x = nx; inp.y = ny; }
    } else if (drag.kind === 'gate') {
      const g = model.gates.find((x) => x.id === drag.id);
      if (g) { g.x = nx; g.y = ny; }
    } else if (drag.kind === 'output') {
      const o = model.outputs.find((x) => x.id === drag.id);
      if (o) { o.x = nx; o.y = ny; }
    }
    draw(false);
  });

  function finishPointer(e) {
    if (wireDraft?.dragging) {
      const pt = clientToSvg(e.clientX, e.clientY);
      const drop = findDropTarget(pt, wireDraft.srcId);
      const srcId = wireDraft.srcId;
      wireDraft = null;
      if (drop) connectWire(srcId, drop.dstKind, drop.dstId);
      else drawStage();
    }
    if (drag) {
      const wasMoved = drag.moved;
      drag = null;
      updateCursor();
      if (wasMoved) renderPanel();
    }
  }

  stage.addEventListener('pointerup', finishPointer);
  stage.addEventListener('pointercancel', finishPointer);
  stage.addEventListener('pointerleave', () => {
    if (hoverPt) {
      hoverPt = null;
      drawStage();
    }
  });

  stage.addEventListener('dblclick', (e) => {
    const nodeKind = e.target.getAttribute?.('data-node-kind');
    const nodeId = e.target.getAttribute?.('data-node-id');
    if (nodeKind === 'input' && nodeId) {
      toggleInput(nodeId);
      return;
    }
    if (!nodeKind) fitView();
  });

  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);
    zoomBy(e.deltaY > 0 ? 1.14 : 0.88, pt.x, pt.y);
  }, { passive: false });

  // Keyboard shortcuts
  const onKeyDown = (e) => {
    if (!root.isConnected || e.defaultPrevented) return;
    const t = e.target;
    const typing = t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t?.isContentEditable;
    if (typing) return;
    if (e.key === 'Escape' && (wireDraft || tool !== 'select' || selected)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (wireDraft) { wireDraft = null; drawStage(); }
      else if (tool !== 'select') setTool('select');
      else { selected = null; draw(true); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selected) { e.preventDefault(); deleteSelected(); }
    } else if (k === 'v') { e.preventDefault(); setTool('select'); }
    else if (k === 'w') { e.preventDefault(); setTool('wire'); }
    else if (k === 'i') { e.preventDefault(); setTool('input'); }
    else if (k === 'o') { e.preventDefault(); setTool('output'); }
    else if (/^[1-7]$/.test(e.key)) { e.preventDefault(); setTool(GATE_TYPES[Number(e.key) - 1]); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(0.8); }
    else if (e.key === '-') { e.preventDefault(); zoomBy(1.25); }
    else if (k === '0') { e.preventDefault(); fitView(); }
  };
  root.addEventListener('keydown', onKeyDown, true);

  // Right contextual properties panel
  function valueBadge(val) {
    const bg = val === 1 ? '#dcfce7' : val === 0 ? 'var(--k-chrome)' : '#fef3c7';
    const fg = val === 1 ? '#14532d' : val === 0 ? 'var(--k-ink)' : '#92400e';
    return make('span', { className: 'dc-pill', textContent: String(val ?? 'X'), style: `background:${bg};color:${fg}` });
  }

  function renderPanel() {
    const sim = lastOut?.sim;
    const sourceOptions = [
      ['', '— unconnected —'],
      ...model.inputs.map((i) => [i.id, `${i.id} (input)`]),
      ...model.gates.map((g) => [g.id, `${g.id} (${g.type})`]),
    ];

    if (selected?.kind === 'input') {
      const inp = model.inputs.find((x) => x.id === selected.id);
      if (inp) {
        const high = inp.value === 1;
        const togBtn = make('button', {
          type: 'button',
          className: 'pk-button',
          textContent: high ? '1 (HIGH)' : '0 (LOW)',
          style: `justify-content:center;font-weight:700;border-color:${high ? '#15803d' : 'var(--k-line)'};background:${high ? '#dcfce7' : 'var(--k-surface)'};color:${high ? '#14532d' : 'inherit'}`,
          onclick: () => toggleInput(inp.id),
        });
        const rm = button('trash', 'Delete input');
        rm.onclick = () => deleteSelected();
        shell.panel.replaceChildren(
          make('h4', { textContent: 'Input Switch' }),
          field('ID', textInput(inp.id, (val) => renameId(inp.id, val))),
          field('Label', textInput(inp.label, (val) => mutate((m) => { const x = m.inputs.find((n) => n.id === inp.id); if (x) x.label = val; }, { rebuildPanel: false }))),
          field('Signal Value', togBtn),
          make('div', { className: 'pk-row' },
            field('X', numberInput(Math.round(getNodeRect('input', inp.id)?.x ?? 0), (v) => mutate((m) => { const x = m.inputs.find((n) => n.id === inp.id); if (x) x.x = v; }, { rebuildPanel: false }))),
            field('Y', numberInput(Math.round(getNodeRect('input', inp.id)?.y ?? 0), (v) => mutate((m) => { const x = m.inputs.find((n) => n.id === inp.id); if (x) x.y = v; }, { rebuildPanel: false }))),
          ),
          rm,
        );
        return;
      }
    }

    if (selected?.kind === 'gate') {
      const g = model.gates.find((x) => x.id === selected.id);
      if (g) {
        const val = sim?.values?.[g.id] ?? 'X';
        const wireList = make('div', { className: 'pk-list' });
        g.inputs.forEach((srcId, idx) => {
          const selEl = selectInput(
            sourceOptions.filter(([id]) => id !== g.id),
            srcId,
            (val) => mutate((m) => {
              const gt = m.gates.find((x) => x.id === g.id);
              if (!gt) return;
              if (!val) gt.inputs.splice(idx, 1);
              else gt.inputs[idx] = val;
            }),
          );
          const rmPin = button('backspace', 'Disconnect', { iconOnly: true });
          rmPin.onclick = () => mutate((m) => {
            const gt = m.gates.find((x) => x.id === g.id);
            if (gt) gt.inputs.splice(idx, 1);
          });
          wireList.append(make('div', { className: 'pk-row' }, selEl, rmPin));
        });
        const addWireSel = selectInput(
          [['', '+ Connect input wire…'], ...sourceOptions.slice(1).filter(([id]) => id !== g.id)],
          '',
          (val) => {
            if (val) connectWire(val, 'gate', g.id);
          },
        );
        const rm = button('trash', 'Delete gate');
        rm.onclick = () => deleteSelected();
        shell.panel.replaceChildren(
          make('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
            make('h4', { textContent: `Gate ${g.id}`, style: 'margin:0' }),
            valueBadge(val),
          ),
          field('ID', textInput(g.id, (v) => renameId(g.id, v))),
          field('Gate Type', selectInput(GATE_TYPES.map((t) => [t, t]), g.type, (v) => mutate((m) => {
            const gt = m.gates.find((x) => x.id === g.id);
            if (gt) {
              gt.type = v;
              if (v === 'NOT' && gt.inputs.length > 1) gt.inputs = gt.inputs.slice(0, 1);
            }
          }))),
          make('h4', { textContent: 'Input Wires' }),
          wireList,
          addWireSel,
          make('div', { className: 'pk-row' },
            field('X', numberInput(Math.round(getNodeRect('gate', g.id)?.x ?? 0), (v) => mutate((m) => { const x = m.gates.find((n) => n.id === g.id); if (x) x.x = v; }, { rebuildPanel: false }))),
            field('Y', numberInput(Math.round(getNodeRect('gate', g.id)?.y ?? 0), (v) => mutate((m) => { const x = m.gates.find((n) => n.id === g.id); if (x) x.y = v; }, { rebuildPanel: false }))),
          ),
          rm,
        );
        return;
      }
    }

    if (selected?.kind === 'output') {
      const o = model.outputs.find((x) => x.id === selected.id);
      if (o) {
        const val = sim?.outputs?.[o.id] ?? 'X';
        const rm = button('trash', 'Delete output');
        rm.onclick = () => deleteSelected();
        shell.panel.replaceChildren(
          make('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
            make('h4', { textContent: 'Output Probe', style: 'margin:0' }),
            valueBadge(val),
          ),
          field('ID', textInput(o.id, (v) => renameId(o.id, v))),
          field('Label', textInput(o.label, (v) => mutate((m) => { const x = m.outputs.find((n) => n.id === o.id); if (x) x.label = v; }, { rebuildPanel: false }))),
          field('Driven by', selectInput(sourceOptions, o.from, (v) => mutate((m) => { const x = m.outputs.find((n) => n.id === o.id); if (x) x.from = v; }))),
          make('div', { className: 'pk-row' },
            field('X', numberInput(Math.round(getNodeRect('output', o.id)?.x ?? 0), (v) => mutate((m) => { const x = m.outputs.find((n) => n.id === o.id); if (x) x.x = v; }, { rebuildPanel: false }))),
            field('Y', numberInput(Math.round(getNodeRect('output', o.id)?.y ?? 0), (v) => mutate((m) => { const x = m.outputs.find((n) => n.id === o.id); if (x) x.y = v; }, { rebuildPanel: false }))),
          ),
          rm,
        );
        return;
      }
    }

    if (selected?.kind === 'wire') {
      const val = sim?.values?.[selected.srcId] ?? 'X';
      const rm = button('trash', 'Disconnect wire');
      rm.onclick = () => deleteSelected();
      shell.panel.replaceChildren(
        make('div', { style: 'display:flex;align-items:center;justify-content:space-between' },
          make('h4', { textContent: 'Wire Connection', style: 'margin:0' }),
          valueBadge(val),
        ),
        make('div', { style: 'padding:6px 8px;border:1px solid var(--k-line);border-radius:6px;background:var(--k-surface);font-weight:600;font-size:12.5px' }, `${selected.srcId} → ${selected.dstId}`),
        rm,
      );
      return;
    }

    // Default: Circuit overview
    const swList = make('div', { style: 'display:grid;gap:4px' });
    for (const inp of model.inputs) {
      const high = inp.value === 1;
      const tog = make('button', {
        type: 'button',
        className: 'pk-button',
        textContent: high ? '1 (HIGH)' : '0 (LOW)',
        style: `min-width:74px;justify-content:center;font-weight:600;border-color:${high ? '#15803d' : 'var(--k-line)'};background:${high ? '#dcfce7' : 'var(--k-surface)'};color:${high ? '#14532d' : 'inherit'}`,
        onclick: () => toggleInput(inp.id),
      });
      swList.append(
        make('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 6px;border:1px solid var(--k-line);border-radius:6px;background:var(--k-surface)' },
          make('span', { textContent: `${inp.label} (${inp.id})`, style: 'font-weight:600;font-size:12px;cursor:pointer', onclick: () => { selected = { kind: 'input', id: inp.id }; draw(true); } }),
          tog,
        ),
      );
    }

    const outList = make('div', { style: 'display:grid;gap:4px' });
    for (const out of model.outputs) {
      const v = sim?.outputs?.[out.id] ?? 'X';
      outList.append(
        make('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;border:1px solid var(--k-line);border-radius:6px;background:var(--k-surface);cursor:pointer', onclick: () => { selected = { kind: 'output', id: out.id }; draw(true); } },
          make('span', { textContent: `${out.label} ← ${out.from || '—'}`, style: 'font-size:12px' }),
          valueBadge(v),
        ),
      );
    }

    const items = [
      make('h4', { textContent: 'Circuit' }),
      field('Title', textInput(model.title, (title) => mutate((m) => { m.title = title; }, { rebuildPanel: false }), { placeholder: 'Circuit title' })),
      make('h4', { textContent: 'Live Input Switches' }),
      model.inputs.length ? swList : make('p', { className: 'dc-hint', textContent: 'Pick Input switch (I) on the left and click canvas to add.' }),
      make('h4', { textContent: 'Live Output Probes' }),
      model.outputs.length ? outList : make('p', { className: 'dc-hint', textContent: 'Pick Output probe (O) on the left and click canvas to add.' }),
    ];

    if (sim?.diagnostics?.length) {
      items.push(
        make('h4', { textContent: 'Diagnostics' }),
        ...sim.diagnostics.map((msg) => make('div', { className: 'pk-fielderr', textContent: msg })),
      );
    }
    shell.panel.replaceChildren(...items);
  }

  buildPalette();
  draw(true);
  return {
    destroy() {
      root.removeEventListener('keydown', onKeyDown, true);
      shell.destroy();
    },
  };
}
