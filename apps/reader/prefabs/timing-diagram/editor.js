import { editorShell, field, textInput, numberInput, checkInput, make, button } from '../kit/index.js';
import { normalize, render, parseWave, PRESETS } from './render.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
  return el;
};

const BRUSHES = [
  { id: '1', label: 'High (1)', key: '1' },
  { id: '0', label: 'Low (0)', key: '2' },
  { id: 'p', label: 'Clock ↑', key: '3' },
  { id: 'P', label: 'Clock ↑ edge', key: '4' },
  { id: 'n', label: 'Clock ↓', key: '5' },
  { id: 'N', label: 'Clock ↓ edge', key: '6' },
  { id: '=', label: 'Bus data', key: '7' },
  { id: 'x', label: 'Unknown (X)', key: '8' },
  { id: 'z', label: 'High-Z (Z)', key: '9' },
  { id: '.', label: 'Extend (.)', key: '0' },
  { id: '@shift', label: 'Shift row', key: '' },
  { id: '@marker', label: 'Marker', key: '' },
];

const LENGTHS = [1, 2, 4];

function ensureStyles() {
  if (typeof document === 'undefined' || document.querySelector('style[data-td-editor]')) return;
  const s = document.createElement('style');
  s.dataset.tdEditor = '';
  s.textContent = `
    .td-brush { width: 100%; justify-content: flex-start; gap: 7px; padding: 4px 7px; font-size: 12px; text-align: left; }
    .td-brush[aria-pressed="true"] { background: var(--k-soft); border-color: var(--k-accent); color: var(--k-accent); font-weight: 600; }
    .td-brush svg { width: 26px; height: 14px; flex: none; }
    .td-brush kbd { margin-left: auto; font: 10.5px/1 ui-monospace, SFMono-Regular, Menlo, monospace; padding: 2px 4px; border-radius: 4px; background: var(--k-chrome); color: var(--k-muted); border: 1px solid var(--k-line); }
    .td-lengths { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; }
    .td-length { justify-content: center; font-size: 12px; padding: 3px 4px; }
    .td-length[aria-pressed="true"] { background: var(--k-soft); border-color: var(--k-accent); color: var(--k-accent); font-weight: 700; }
    .td-canvas-host { width: 100%; height: 100%; overflow: auto; display: grid; place-items: center; padding: 12px; box-sizing: border-box; background: var(--k-surface); }
    .td-stage { display: block; max-width: none; background: #fff; border-radius: 6px; box-shadow: 0 1px 4px #0001; border: 1px solid var(--k-line); user-select: none; -webkit-user-select: none; touch-action: none; }
    .td-bar-sep { width: 1px; height: 18px; background: var(--k-line); margin: 0 2px; flex: none; }
    .td-cyc-badge { font-size: 12px; font-variant-numeric: tabular-nums; padding: 0 4px; color: var(--k-muted); min-width: 44px; text-align: center; }
    .td-hint { font-size: 11px; color: var(--k-muted); line-height: 1.4; margin: 4px 2px 0; }
    .td-sig-card { display: grid; gap: 5px; padding: 7px; border: 1px solid var(--k-line); border-radius: 6px; background: var(--k-surface); }
    .td-sig-card.selected { border-color: var(--k-accent); box-shadow: 0 0 0 1px var(--k-accent); }
  `;
  document.head.append(s);
}

function brushSwatch(id) {
  const s = svgEl('svg', { viewBox: '0 0 28 14', width: 26, height: 14, 'aria-hidden': 'true' });
  if (id === '1') {
    s.append(svgEl('path', { d: 'M2 3 H26', fill: 'none', stroke: '#1d4ed8', 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
  } else if (id === '0') {
    s.append(svgEl('path', { d: 'M2 11 H26', fill: 'none', stroke: '#1d4ed8', 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
  } else if (id === 'p' || id === 'P') {
    s.append(svgEl('path', { d: 'M3 11 V3 H14 V11 H25', fill: 'none', stroke: '#0f766e', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    if (id === 'P') s.append(svgEl('path', { d: 'M3 5 L0.5 9 H5.5 Z', fill: '#0f766e' }));
  } else if (id === 'n' || id === 'N') {
    s.append(svgEl('path', { d: 'M3 3 V11 H14 V3 H25', fill: 'none', stroke: '#0f766e', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    if (id === 'N') s.append(svgEl('path', { d: 'M3 9 L0.5 5 H5.5 Z', fill: '#0f766e' }));
  } else if (id === '=') {
    s.append(svgEl('polygon', { points: '2,7 5,2 23,2 26,7 23,12 5,12', fill: '#eff6ff', stroke: '#2563eb', 'stroke-width': 1.6 }));
  } else if (id === 'x') {
    s.append(svgEl('rect', { x: 2, y: 2, width: 24, height: 10, fill: '#f1f5f9', stroke: '#94a3b8', 'stroke-width': 1.4 }));
    s.append(svgEl('path', { d: 'M5 12 L13 2 M13 12 L21 2', stroke: '#94a3b8', 'stroke-width': 1.2 }));
  } else if (id === 'z') {
    s.append(svgEl('path', { d: 'M2 7 H26', fill: 'none', stroke: '#64748b', 'stroke-width': 1.8, 'stroke-dasharray': '4 2.5' }));
  } else if (id === '.') {
    s.append(svgEl('path', { d: 'M3 7 H23 M19 3.5 L23.5 7 L19 10.5', fill: 'none', stroke: '#475569', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  } else if (id === '@shift') {
    s.append(svgEl('path', { d: 'M3 7 H25 M3 7 L7 3.5 M3 7 L7 10.5 M25 7 L21 3.5 M25 7 L21 10.5', fill: 'none', stroke: '#0f172a', 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
  } else if (id === '@marker') {
    s.append(svgEl('line', { x1: 14, y1: 1, x2: 14, y2: 13, stroke: '#dc2626', 'stroke-width': 1.8, 'stroke-dasharray': '3 2' }));
    s.append(svgEl('circle', { cx: 14, cy: 7, r: 2.8, fill: '#dc2626' }));
  }
  return s;
}

function expandSignal(sig, totalCycles) {
  const raw = String(sig.wave || '').replace(/\s+/g, '');
  const data = Array.isArray(sig.data) ? sig.data : [];
  const cells = [];
  let dataIdx = 0;
  for (let i = 0; i < totalCycles; i++) {
    const ch = i < raw.length ? raw[i] : '.';
    if (ch === '=') {
      cells.push({ ch: '=', label: String(data[dataIdx++] ?? '') });
    } else {
      cells.push({ ch, label: '' });
    }
  }
  return cells;
}

function compactSignal(cells) {
  let wave = '';
  const data = [];
  for (const c of cells) {
    wave += c.ch || '.';
    if (c.ch === '=') data.push(c.label ?? '');
  }
  return { wave, data };
}

export function open(root, { spec, editing, host }) {
  ensureStyles();
  let model = normalize(spec);
  let brush = '1';
  let busLabel = 'D0';
  let lengthIdx = 0;
  let selectedSig = 0;
  let lastOut = null;
  let hoverCell = null; // { row, cycle }
  let painting = null; // { mode: 'paint'|'erase'|'shift', row, startCycle, lastCycle, shiftAll, origSignals }
  const past = [];
  const future = [];

  const shell = editorShell(root, {
    id: 'timing-diagram',
    title: 'Timing diagram',
    applyLabel: host.applyLabel,
    onApply: () => host.done(model),
    onCancel: () => host.cancel(),
    undo: () => step(past, future),
    redo: () => step(future, past),
    palette: true,
    panel: true,
    help: [
      {
        title: 'Painting Waveforms',
        icon: 'activity',
        rows: [
          { icon: 'draw', does: 'Pick a waveform brush on the left, then click or drag across any signal row to paint' },
          { icon: 'erase', does: 'Right-click or right-drag paints Low (0)' },
          { icon: 'select', does: 'Double-click any Bus (=) segment to edit its data label inline' },
          { icon: 'select', does: 'Click the cycle numbers at the top (or use Marker brush) to add/remove red cycle markers' },
          { icon: 'pan', does: 'Scroll over the grid: stamp length (1, 2, 4 cycles) · Ctrl + scroll: zoom cycle width' },
        ],
      },
      {
        title: 'Keys',
        icon: 'keyboard',
        rows: [
          { keys: '1 … 9 / 0', does: 'Pick waveform brush (1 High, 2 Low, 3-6 Clocks, 7 Bus, 8 X, 9 Z, 0 Extend)' },
          { keys: 'Ctrl Z / Ctrl Shift Z', does: 'Undo · redo' },
          { keys: 'Ctrl Enter / Esc', does: `${editing ? 'Apply' : 'Insert'} · Cancel` },
        ],
      },
    ],
  });

  // Top toolbar extras: cycle count +/- , clear, presets
  const cycMinusBtn = button('minus', 'Remove last cycle', { iconOnly: true });
  const cycBadge = make('span', { className: 'td-cyc-badge', textContent: '8 cyc' });
  const cycPlusBtn = button('plus', 'Add a cycle', { iconOnly: true });
  const clearBtn = button('trash', 'Clear all waves to 0', { iconOnly: true });
  const presetSel = make(
    'select',
    { title: 'Load a timing preset', style: 'max-width:155px;font-size:12px' },
    make('option', { value: '', textContent: 'Presets…' }),
    ...Object.entries(PRESETS).map(([k, p]) => make('option', { value: k, textContent: p.label })),
    make('option', { value: '__blank', textContent: 'Blank 8-cycle' }),
  );
  const titleEl = shell.bar.querySelector('.pk-title');
  titleEl.after(
    make('span', { className: 'td-bar-sep' }),
    cycMinusBtn,
    cycBadge,
    cycPlusBtn,
    make('span', { className: 'td-bar-sep' }),
    clearBtn,
    presetSel,
  );

  // Canvas host
  shell.canvas.style.padding = '0';
  shell.canvas.style.display = 'block';
  const canvasHost = make('div', { className: 'td-canvas-host' });
  const stage = svgEl('svg', { className: 'td-stage', xmlns: SVG_NS });
  canvasHost.append(stage);
  shell.canvas.replaceChildren(canvasHost);

  function pushUndo() {
    past.push(JSON.stringify(model));
    if (past.length > 200) past.shift();
    future.length = 0;
  }

  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(model));
    model = normalize(JSON.parse(from.pop()));
    selectedSig = Math.max(0, Math.min(selectedSig, model.signals.length - 1));
    draw(true);
  }

  function mutate(fn, { rebuildPanel = true, recordUndo = true } = {}) {
    if (recordUndo) pushUndo();
    const copy = structuredClone(model);
    fn(copy);
    model = normalize(copy);
    if (model.signals.length === 0) selectedSig = -1;
    else selectedSig = Math.max(0, Math.min(selectedSig, model.signals.length - 1));
    draw(rebuildPanel);
  }

  function currentCycles() {
    return lastOut?.layout?.cycles || 8;
  }

  function resizeCycles(delta) {
    const cur = currentCycles();
    const nextLen = Math.max(4, Math.min(48, cur + delta));
    if (nextLen === cur) return;
    mutate((m) => {
      for (const sig of m.signals) {
        const cells = expandSignal(sig, cur);
        if (nextLen > cur) {
          while (cells.length < nextLen) cells.push({ ch: '.', label: '' });
        } else {
          cells.length = nextLen;
        }
        const compacted = compactSignal(cells);
        sig.wave = compacted.wave;
        sig.data = compacted.data;
      }
      m.markers = m.markers.filter((mk) => mk.cycle <= nextLen);
    });
  }

  cycMinusBtn.onclick = () => resizeCycles(-1);
  cycPlusBtn.onclick = () => resizeCycles(1);
  clearBtn.onclick = () => {
    const cur = currentCycles();
    mutate((m) => {
      for (const sig of m.signals) {
        sig.wave = '0' + '.'.repeat(Math.max(0, cur - 1));
        sig.data = [];
      }
    });
    shell.say('All signals cleared to 0. Press Ctrl+Z to undo.');
  };
  presetSel.onchange = () => {
    const val = presetSel.value;
    presetSel.value = '';
    if (!val) return;
    if (val === '__blank') {
      mutate((m) => {
        m.title = 'Timing Diagram';
        m.timescale = '10 ns / cycle';
        m.signals = [
          { name: 'CLK', wave: 'p.......', data: [] },
          { name: 'SIG1', wave: '0.......', data: [] },
          { name: 'BUS', wave: 'x.......', data: [] },
        ];
        m.markers = [];
      });
    } else if (PRESETS[val]) {
      pushUndo();
      model = normalize(structuredClone(PRESETS[val].spec));
      selectedSig = 0;
      draw(true);
    }
  };

  // Left Brush Palette (like CPU timeline / process states editor)
  const brushButtons = [];
  const lengthButtons = [];
  const busLabelInput = make('input', {
    type: 'text',
    value: busLabel,
    placeholder: 'Bus label (e.g. D0, CMD)',
    spellcheck: false,
    style: 'font-size:12px;margin-top:2px',
  });
  busLabelInput.setAttribute('aria-label', 'Bus data label for = brush');
  busLabelInput.oninput = () => { busLabel = busLabelInput.value; };
  busLabelInput.onfocus = () => chooseBrush('=');

  function chooseBrush(id) {
    brush = id;
    for (const b of brushButtons) b.setAttribute('aria-pressed', String(b.dataset.brush === brush));
    drawStage();
  }

  function setLengthIdx(idx) {
    lengthIdx = ((idx % LENGTHS.length) + LENGTHS.length) % LENGTHS.length;
    for (const [i, b] of lengthButtons.entries()) b.setAttribute('aria-pressed', String(i === lengthIdx));
    drawStage();
  }

  function buildPalette() {
    brushButtons.length = 0;
    lengthButtons.length = 0;

    for (const b of BRUSHES) {
      const btn = make(
        'button',
        { type: 'button', className: 'pk-button td-brush', title: `${b.label}${b.key ? ` (${b.key})` : ''}` },
        brushSwatch(b.id),
        make('span', { textContent: b.label }),
        b.key && make('kbd', { textContent: b.key }),
      );
      btn.dataset.brush = b.id;
      btn.setAttribute('aria-pressed', String(b.id === brush));
      btn.onclick = () => chooseBrush(b.id);
      brushButtons.push(btn);
    }

    const lenBox = make('div', { className: 'td-lengths', role: 'group' });
    lenBox.setAttribute('aria-label', 'Stamp length in cycles');
    LENGTHS.forEach((n, i) => {
      const btn = make('button', {
        type: 'button',
        className: 'pk-button td-length',
        textContent: String(n),
        title: `Paint ${n} cycle${n === 1 ? '' : 's'} per click (scroll on grid to switch)`,
      });
      btn.setAttribute('aria-pressed', String(i === lengthIdx));
      btn.onclick = () => setLengthIdx(i);
      lengthButtons.push(btn);
      lenBox.append(btn);
    });

    shell.palette.replaceChildren(
      make('h4', { textContent: 'Paint' }),
      ...brushButtons,
      make('h4', { textContent: 'Bus Label (=)' }),
      busLabelInput,
      make('h4', { textContent: 'Length (cycles)' }),
      lenBox,
      make('p', { className: 'td-hint', textContent: 'Scroll on grid: length · Right-drag: paint 0 · Double-click bus: rename.' }),
    );
  }

  function paintCell(rowIdx, cycleIdx, brushCh, spanLen, { recordUndo = false } = {}) {
    const sig = model.signals[rowIdx];
    if (!sig) return;
    const total = Math.max(currentCycles(), cycleIdx + spanLen);
    const cells = expandSignal(sig, total);

    const end = Math.min(total, cycleIdx + spanLen);
    for (let c = cycleIdx; c < end; c++) {
      if (brushCh === '=') {
        if (c === cycleIdx) cells[c] = { ch: '=', label: busLabel || '' };
        else cells[c] = { ch: '.', label: '' };
      } else if (brushCh === '.') {
        cells[c] = { ch: '.', label: '' };
      } else {
        if (c === cycleIdx) cells[c] = { ch: brushCh, label: '' };
        else cells[c] = { ch: '.', label: '' };
      }
    }

    const compacted = compactSignal(cells);
    if (compacted.wave === sig.wave && JSON.stringify(compacted.data) === JSON.stringify(sig.data)) return;
    mutate((m) => {
      m.signals[rowIdx].wave = compacted.wave;
      m.signals[rowIdx].data = compacted.data;
    }, { rebuildPanel: false, recordUndo });
  }

  function shiftRows(origSignals, targetRow, delta, allRows) {
    if (!origSignals) return;
    const total = currentCycles();
    mutate((m) => {
      m.signals.forEach((sig, idx) => {
        if (!allRows && idx !== targetRow) return;
        const srcCells = expandSignal(origSignals[idx], total);
        const out = new Array(total);
        for (let c = 0; c < total; c++) {
          const from = c - delta;
          if (from >= 0 && from < total) out[c] = srcCells[from];
          else out[c] = { ch: '0', label: '' };
        }
        const compacted = compactSignal(out);
        sig.wave = compacted.wave;
        sig.data = compacted.data;
      });
    }, { rebuildPanel: false, recordUndo: false });
  }

  function toggleMarkerAt(cycle) {
    const existingIdx = model.markers.findIndex((m) => Math.abs(m.cycle - cycle) < 0.25);
    if (existingIdx >= 0) {
      mutate((m) => { m.markers.splice(existingIdx, 1); });
      shell.say(`Removed marker at cycle ${cycle}`);
    } else {
      mutate((m) => {
        m.markers.push({ cycle, label: `T${cycle}` });
        m.markers.sort((a, b) => a.cycle - b.cycle);
      });
      shell.say(`Added marker T${cycle} at cycle ${cycle}`);
    }
  }

  function editBusAt(rowIdx, cycleIdx) {
    const sig = model.signals[rowIdx];
    if (!sig) return;
    const total = currentCycles();
    const parsed = parseWave(sig.wave, sig.data);
    const span = parsed.spans.find((sp) => sp.kind === '=' && cycleIdx >= sp.start && cycleIdx < sp.start + sp.length);
    if (!span) return;
    const nextLabel = globalThis.prompt?.(`Bus label for ${sig.name} at cycle ${span.start}:`, span.label);
    if (nextLabel == null) return;
    const cells = expandSignal(sig, total);
    if (cells[span.start]?.ch === '=') {
      cells[span.start].label = nextLabel.trim();
      const compacted = compactSignal(cells);
      mutate((m) => {
        m.signals[rowIdx].wave = compacted.wave;
        m.signals[rowIdx].data = compacted.data;
      });
    }
  }

  function hitTest(clientX, clientY) {
    const L = lastOut?.layout;
    if (!L) return null;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const sx = ((clientX - rect.left) / rect.width) * lastOut.width;
    const sy = ((clientY - rect.top) / rect.height) * lastOut.height;

    // Cycle header strip -> marker click
    if (sy >= L.y0 - 22 && sy < L.y0 && sx >= L.x0 - 8 && sx <= L.x0 + L.cycles * L.cw + 8) {
      const cycle = Math.max(0, Math.min(L.cycles, Math.round((sx - L.x0) / L.cw)));
      return { zone: 'header', cycle };
    }

    const row = Math.floor((sy - L.y0) / L.rowH);
    if (row < 0 || row >= model.signals.length) return null;

    // Left signal label zone
    if (sx < L.x0) {
      return { zone: 'label', row };
    }

    // Waveform grid cells
    const cycle = Math.floor((sx - L.x0) / L.cw);
    if (cycle >= 0 && cycle < L.cycles) {
      const boundary = Math.max(0, Math.min(L.cycles, Math.round((sx - L.x0) / L.cw)));
      return { zone: 'cell', row, cycle, boundary };
    }
    return null;
  }

  function drawStage() {
    if (!lastOut) return;
    const L = lastOut.layout;
    const inner = lastOut.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    const overlay = [];

    // Highlight selected signal row subtly
    if (selectedSig >= 0 && selectedSig < model.signals.length) {
      const sy = L.y0 + selectedSig * L.rowH;
      overlay.push(`<rect x="4" y="${sy + 1}" width="${L.x0 - 8}" height="${L.rowH - 2}" rx="5" fill="rgba(37,99,235,0.09)" stroke="#2563eb" stroke-width="1" pointer-events="none"/>`);
    }

    // Hover stamp preview (like CPU timeline editor!)
    if (hoverCell && hoverCell.zone === 'cell') {
      if (brush === '@marker') {
        const mx = L.x0 + hoverCell.boundary * L.cw;
        overlay.push(`<line x1="${mx}" y1="${L.y0 - 4}" x2="${mx}" y2="${L.y0 + model.signals.length * L.rowH + 4}" stroke="#dc2626" stroke-width="2" stroke-opacity="0.55" stroke-dasharray="4 2" pointer-events="none"/>`);
      } else {
        const span = brush === '@shift' ? 1 : Math.min(LENGTHS[lengthIdx], L.cycles - hoverCell.cycle);
        const hx = L.x0 + hoverCell.cycle * L.cw;
        const hy = L.y0 + hoverCell.row * L.rowH + 2;
        overlay.push(`<rect x="${hx}" y="${hy}" width="${span * L.cw}" height="${L.rowH - 4}" rx="4" fill="rgba(37,99,235,0.13)" stroke="#2563eb" stroke-width="1.3" stroke-dasharray="3 2" pointer-events="none"/>`);
      }
    } else if (hoverCell && hoverCell.zone === 'header') {
      const mx = L.x0 + hoverCell.cycle * L.cw;
      overlay.push(`<line x1="${mx}" y1="${L.y0 - 6}" x2="${mx}" y2="${L.y0 + model.signals.length * L.rowH + 4}" stroke="#dc2626" stroke-width="1.8" stroke-opacity="0.45" stroke-dasharray="3 2" pointer-events="none"/>`);
    }

    stage.setAttribute('viewBox', `0 0 ${lastOut.width} ${lastOut.height}`);
    stage.setAttribute('width', String(lastOut.width));
    stage.setAttribute('height', String(lastOut.height));
    stage.style.cursor = brush === '@shift' ? 'ew-resize' : brush === '@marker' ? 'crosshair' : 'cell';
    stage.innerHTML = inner + `<g class="td-overlay">${overlay.join('')}</g>`;
  }

  function draw(rebuildPanel = false) {
    lastOut = render(model);
    drawStage();
    cycBadge.textContent = `${lastOut.layout.cycles} cyc`;
    shell.history(past.length > 0, future.length > 0);
    shell.say(`${model.signals.length} signal${model.signals.length === 1 ? '' : 's'} · ${lastOut.layout.cycles} cycles · Click/drag on the grid to paint`);
    if (rebuildPanel) renderPanel();
  }

  // Pointer painting interactions on the waveform grid
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  stage.addEventListener('pointerdown', (e) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;

    if (hit.zone === 'header') {
      if (e.button === 0) toggleMarkerAt(hit.cycle);
      return;
    }

    if (hit.zone === 'label') {
      selectedSig = hit.row;
      draw(true);
      return;
    }

    if (hit.zone === 'cell') {
      e.preventDefault();
      selectedSig = hit.row;

      if (e.button === 0 && brush === '@marker') {
        toggleMarkerAt(hit.boundary);
        return;
      }

      if (e.button === 0 && brush === '@shift') {
        pushUndo();
        painting = {
          mode: 'shift',
          row: hit.row,
          startCycle: hit.cycle,
          lastDelta: 0,
          shiftAll: e.shiftKey,
          origSignals: structuredClone(model.signals),
        };
        stage.setPointerCapture?.(e.pointerId);
        return;
      }

      const isErase = e.button === 2;
      const paintCh = isErase ? '0' : brush;
      pushUndo();
      paintCell(hit.row, hit.cycle, paintCh, LENGTHS[lengthIdx], { recordUndo: false });
      painting = {
        mode: isErase ? 'erase' : 'paint',
        ch: paintCh,
        row: hit.row,
        lastCycle: hit.cycle,
      };
      stage.setPointerCapture?.(e.pointerId);
      renderPanel();
    }
  });

  stage.addEventListener('pointermove', (e) => {
    const hit = hitTest(e.clientX, e.clientY);
    hoverCell = hit;

    if (!painting) {
      drawStage();
      return;
    }

    if (!hit || hit.zone !== 'cell') return;

    if (painting.mode === 'shift') {
      const delta = hit.cycle - painting.startCycle;
      if (delta !== painting.lastDelta) {
        painting.lastDelta = delta;
        shiftRows(painting.origSignals, painting.row, delta, painting.shiftAll);
      }
      return;
    }

    if (hit.cycle !== painting.lastCycle || hit.row !== painting.row) {
      painting.row = hit.row;
      painting.lastCycle = hit.cycle;
      // While dragging across cycles, paint 1-cycle increments smoothly (extending bus or level)
      const ch = painting.ch === '=' ? '.' : painting.ch;
      paintCell(hit.row, hit.cycle, ch, 1, { recordUndo: false });
    }
  });

  function finishPaint() {
    if (!painting) return;
    painting = null;
    renderPanel();
  }

  stage.addEventListener('pointerup', finishPaint);
  stage.addEventListener('pointercancel', finishPaint);
  stage.addEventListener('pointerleave', () => {
    if (hoverCell) {
      hoverCell = null;
      drawStage();
    }
  });

  stage.addEventListener('dblclick', (e) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (hit?.zone === 'cell') editBusAt(hit.row, hit.cycle);
  });

  stage.addEventListener('wheel', (e) => {
    if (!e.deltaY) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const nextW = Math.max(28, Math.min(84, model.cycleWidth + (e.deltaY > 0 ? -4 : 4)));
      if (nextW !== model.cycleWidth) mutate((m) => { m.cycleWidth = nextW; }, { rebuildPanel: true, recordUndo: false });
      return;
    }
    const hit = hitTest(e.clientX, e.clientY);
    if (hit?.zone === 'cell') {
      e.preventDefault();
      setLengthIdx(lengthIdx + (e.deltaY > 0 ? 1 : -1));
    }
  }, { passive: false });

  // Keyboard shortcuts (1..9, 0 pick brushes just like CPU timeline editor!)
  const onKeyDown = (e) => {
    if (!root.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const typing = t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t?.isContentEditable;
    if (typing) return;
    const found = BRUSHES.find((b) => b.key === e.key);
    if (found) {
      e.preventDefault();
      chooseBrush(found.id);
    }
  };
  root.addEventListener('keydown', onKeyDown, true);

  // Right properties panel
  function renderPanel() {
    const items = [];

    // Signals section
    items.push(make('h4', { textContent: 'Signals' }));
    const sigList = make('div', { style: 'display:grid;gap:6px' });
    model.signals.forEach((sig, idx) => {
      const nameEl = textInput(sig.name, (val) => {
        mutate((m) => { m.signals[idx].name = val; }, { rebuildPanel: false });
      }, { placeholder: 'Name' });
      nameEl.style.maxWidth = '78px';
      nameEl.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';

      const waveEl = textInput(sig.wave, (val) => {
        mutate((m) => { m.signals[idx].wave = val; }, { rebuildPanel: false });
      }, { placeholder: 'p.......' });
      waveEl.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';

      const upBtn = button('collapse', 'Move up', { iconOnly: true });
      upBtn.disabled = idx === 0;
      upBtn.onclick = () => mutate((m) => {
        [m.signals[idx - 1], m.signals[idx]] = [m.signals[idx], m.signals[idx - 1]];
        selectedSig = idx - 1;
      });
      const delBtn = button('backspace', 'Remove signal', { iconOnly: true });
      delBtn.onclick = () => mutate((m) => { m.signals.splice(idx, 1); });

      const card = make(
        'div',
        { className: `td-sig-card${idx === selectedSig ? ' selected' : ''}` },
        make('div', { className: 'pk-row' }, nameEl, waveEl, upBtn, delBtn),
      );
      card.onclick = () => {
        if (selectedSig !== idx) {
          selectedSig = idx;
          draw(true);
        }
      };

      if (idx === selectedSig || (sig.data && sig.data.length > 0) || sig.wave.includes('=')) {
        const dataEl = textInput((sig.data || []).join(', '), (val) => {
          mutate((m) => {
            m.signals[idx].data = val.trim() ? val.split(',').map((s) => s.trim()) : [];
          }, { rebuildPanel: false });
        }, { placeholder: 'Bus data (comma-separated, for =)' });
        card.append(dataEl);
      }

      sigList.append(card);
    });

    const addSig = button('plus', 'Add signal');
    addSig.onclick = () => {
      const n = model.signals.length + 1;
      const len = currentCycles();
      mutate((m) => {
        m.signals.push({ name: `SIG${n}`, wave: '0' + '.'.repeat(Math.max(0, len - 1)), data: [] });
        selectedSig = m.signals.length - 1;
      });
    };
    items.push(sigList, addSig);

    // Diagram style & settings
    items.push(
      make('h4', { textContent: 'Diagram' }),
      field('Title', textInput(model.title, (title) => mutate((m) => { m.title = title; }, { rebuildPanel: false }), { placeholder: 'Diagram title' })),
      make('div', { className: 'pk-row' },
        field('Timescale', textInput(model.timescale, (timescale) => mutate((m) => { m.timescale = timescale; }, { rebuildPanel: false }), { placeholder: '10 ns / cycle' })),
        field('Cycle px', numberInput(model.cycleWidth, (cycleWidth) => mutate((m) => { m.cycleWidth = cycleWidth; }, { rebuildPanel: false }), { min: 28, max: 84, step: 2 })),
      ),
      checkInput('Show vertical cycle gridlines', model.showGrid, (showGrid) => mutate((m) => { m.showGrid = showGrid; }, { rebuildPanel: false })),
    );

    // Markers
    items.push(make('h4', { textContent: 'Cycle Markers' }));
    const markerBox = make('div', { className: 'pk-list' });
    model.markers.forEach((m, idx) => {
      const cycEl = numberInput(m.cycle, (val) => {
        mutate((mod) => { mod.markers[idx].cycle = val; }, { rebuildPanel: false });
      }, { min: 0, step: 0.5 });
      cycEl.style.maxWidth = '58px';

      const lblEl = textInput(m.label, (val) => {
        mutate((mod) => { mod.markers[idx].label = val; }, { rebuildPanel: false });
      }, { placeholder: 'Label' });

      const delBtn = button('backspace', 'Remove marker', { iconOnly: true });
      delBtn.onclick = () => mutate((mod) => { mod.markers.splice(idx, 1); });

      markerBox.append(make('div', { className: 'pk-row' }, cycEl, lblEl, delBtn));
    });
    const addMarker = button('plus', 'Add marker');
    addMarker.onclick = () => mutate((mod) => {
      mod.markers.push({ cycle: Math.min(currentCycles(), mod.markers.length + 1), label: `T${mod.markers.length + 1}` });
    });
    markerBox.append(addMarker);
    items.push(markerBox);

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
