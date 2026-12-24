import { escapeHtml } from '../kit/svg.js';

function fastEscape(value) {
  const s = String(value ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 38 || c === 60 || c === 62 || c === 34) return escapeHtml(s);
  }
  return s;
}

export const PRESETS = {
  spi: {
    label: 'SPI Transfer',
    summary: 'Clock, active-low chip select, MOSI command/data and MISO response',
    spec: {
      type: 'timing-diagram',
      title: 'SPI Transfer',
      timescale: '10 ns / cycle',
      signals: [
        { name: 'CLK', wave: 'p.......' },
        { name: 'CS#', wave: '10.....1' },
        { name: 'MOSI', wave: 'x.====.x', data: ['CMD', 'A1', 'D0', 'D1'] },
        { name: 'MISO', wave: 'z..===.z', data: ['ST', 'R0', 'R1'] },
      ],
      markers: [
        { cycle: 1, label: 'Start' },
        { cycle: 7, label: 'End' },
      ],
    },
  },
  dff: {
    label: 'D Flip-Flop',
    summary: 'Rising-edge sampled data input D and registered output Q',
    spec: {
      type: 'timing-diagram',
      title: 'D Flip-Flop (Rising Edge)',
      timescale: '5 ns / cycle',
      signals: [
        { name: 'CLK', wave: 'P.......' },
        { name: 'RST#', wave: '01......' },
        { name: 'D', wave: '0.1.01.0' },
        { name: 'Q', wave: '0..1.01.' },
      ],
      markers: [
        { cycle: 1, label: 'Release' },
        { cycle: 3, label: 'Latch 1' },
      ],
    },
  },
  pwm: {
    label: 'Timer PWM & Interrupt',
    summary: 'Counter bus, PWM duty cycle output and IRQ pulse',
    spec: {
      type: 'timing-diagram',
      title: 'Timer PWM & Interrupt',
      timescale: '1 µs / tick',
      signals: [
        { name: 'CLK', wave: 'p.......' },
        { name: 'CNT', wave: '========', data: ['0', '1', '2', '3', '0', '1', '2', '3'] },
        { name: 'PWM', wave: '1.0.1.0.' },
        { name: 'IRQ', wave: '0..10..1' },
      ],
      markers: [
        { cycle: 4, label: 'Reload' },
      ],
    },
  },
};

export function normalize(raw = {}) {
  const isBlank = !raw || (raw.signals === undefined && raw.markers === undefined && raw.title === undefined);
  const src = isBlank ? { ...PRESETS.spi.spec, ...raw } : raw;

  const signals = Array.isArray(src.signals)
    ? src.signals.map((sig, i) => ({
        name: String(sig?.name ?? `SIG${i}`),
        wave: String(sig?.wave ?? ''),
        data: Array.isArray(sig?.data)
          ? sig.data.map((d) => String(d ?? ''))
          : typeof sig?.data === 'string' && sig.data.trim()
            ? sig.data.split(',').map((s) => s.trim())
            : [],
      }))
    : [];

  const markers = Array.isArray(src.markers)
    ? src.markers
        .filter((m) => m != null && m.cycle !== '' && Number.isFinite(Number(m.cycle)))
        .map((m) => ({
          cycle: Math.max(0, Number(m.cycle)),
          label: String(m.label ?? ''),
        }))
    : [];

  const cw = Number(src.cycleWidth);
  const cycleWidth = Number.isFinite(cw) ? Math.max(28, Math.min(84, Math.round(cw))) : 46;

  return {
    type: 'timing-diagram',
    title: String(src.title ?? ''),
    timescale: String(src.timescale ?? ''),
    signals,
    markers,
    cycleWidth,
    showGrid: src.showGrid !== false,
  };
}

function isWhitespaceCode(code) {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12 || code === 11;
}

/**
 * Parse a WaveDrom-style wave string into cycle tokens and merged spans.
 * Alphabet: 0, 1, p, P, n, N, x, z, =, .
 */
export function parseWave(waveStr, data = []) {
  const raw = String(waveStr ?? '');
  const dataArr = Array.isArray(data) ? data : [];
  const cells = [];
  const spans = [];
  let dataIdx = 0;
  let cycle = 0;
  let prevKind = '';
  let prevLabel = '';
  let prevArrow = false;
  let lastSpan = null;

  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (isWhitespaceCode(code)) continue;

    if (code === 46) {
      // '.'
      if (!prevKind) {
        const cell = { cycle, kind: 'z', extend: false, label: '', arrow: false };
        cells.push(cell);
        lastSpan = { start: cycle, length: 1, kind: 'z', label: '', arrow: false };
        spans.push(lastSpan);
        prevKind = 'z';
        prevLabel = '';
        prevArrow = false;
      } else if (prevKind === 'p' || prevKind === 'n') {
        const cell = { cycle, kind: prevKind, extend: false, label: '', arrow: prevArrow };
        cells.push(cell);
        lastSpan = { start: cycle, length: 1, kind: prevKind, label: '', arrow: prevArrow };
        spans.push(lastSpan);
      } else {
        const cell = { cycle, kind: prevKind, extend: true, label: prevLabel, arrow: false };
        cells.push(cell);
        lastSpan.length += 1;
      }
      cycle++;
      continue;
    }

    let kind;
    let label = '';
    let arrow = false;
    switch (code) {
      case 48: kind = '0'; break; // '0'
      case 49: kind = '1'; break; // '1'
      case 112: kind = 'p'; break; // 'p'
      case 80: kind = 'p'; arrow = true; break; // 'P'
      case 110: kind = 'n'; break; // 'n'
      case 78: kind = 'n'; arrow = true; break; // 'N'
      case 120: case 88: kind = 'x'; break; // 'x', 'X'
      case 122: case 90: kind = 'z'; break; // 'z', 'Z'
      case 61: kind = '='; label = String(dataArr[dataIdx++] ?? ''); break; // '='
      default: kind = 'x'; break;
    }
    const cell = { cycle, kind, extend: false, label, arrow };
    cells.push(cell);
    lastSpan = { start: cycle, length: 1, kind, label, arrow };
    spans.push(lastSpan);
    prevKind = kind;
    prevLabel = label;
    prevArrow = arrow;
    cycle++;
  }

  return { cells, spans, cycles: cycle, dataConsumed: dataIdx };
}

// Lightweight span-only parser for render() (skips allocating per-cycle cells and coalesces clock runs)
function parseWaveSpans(waveStr, data) {
  const raw = String(waveStr ?? '');
  const dataArr = Array.isArray(data) ? data : [];
  const spans = [];
  let dataIdx = 0;
  let cycle = 0;
  let prevKind = '';
  let prevArrow = false;
  let lastSpan = null;

  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (isWhitespaceCode(code)) continue;

    if (code === 46) {
      if (!prevKind) {
        lastSpan = { start: cycle, length: 1, kind: 'z', label: '', arrow: false };
        spans.push(lastSpan);
        prevKind = 'z';
        prevArrow = false;
      } else {
        // Both clock repeats and level/bus extensions coalesce into lastSpan.length
        lastSpan.length += 1;
      }
      cycle++;
      continue;
    }

    let kind;
    let label = '';
    let arrow = false;
    switch (code) {
      case 48: kind = '0'; break;
      case 49: kind = '1'; break;
      case 112: kind = 'p'; break;
      case 80: kind = 'p'; arrow = true; break;
      case 110: kind = 'n'; break;
      case 78: kind = 'n'; arrow = true; break;
      case 120: case 88: kind = 'x'; break;
      case 122: case 90: kind = 'z'; break;
      case 61: kind = '='; label = String(dataArr[dataIdx++] ?? ''); break;
      default: kind = 'x'; break;
    }
    if ((kind === 'p' || kind === 'n') && lastSpan && lastSpan.kind === kind && lastSpan.arrow === arrow) {
      lastSpan.length += 1;
    } else {
      lastSpan = { start: cycle, length: 1, kind, label, arrow };
      spans.push(lastSpan);
    }
    prevKind = kind;
    prevArrow = arrow;
    cycle++;
  }

  return { spans, cycles: cycle };
}

const ROW_H = 38;
const WAVE_H = 22;
const WAVE_PAD_Y = (ROW_H - WAVE_H) / 2;
const SLOPE = 4;
const HATCH_STEP = 7;
const HATCH_MID_REPEAT = `l${WAVE_H},${WAVE_H}m${HATCH_STEP - WAVE_H},${-WAVE_H}`;

function appendHatchSegments(x, y, w, h) {
  let d = '';
  const xEnd = x + w;
  const yEnd = y + h;
  let dx = -h;
  // Left corner: dx < 0 (at most 3-4 lines)
  for (; dx < 0 && dx < w; dx += HATCH_STEP) {
    const x2 = dx + h > w ? xEnd : x + dx + h;
    const y2 = w - dx < h ? y + w - dx : yEnd;
    if (x2 > x) d += `M${x},${y - dx}L${x2},${y2}`;
  }
  // Middle full-height diagonals: dx >= 0 and dx + h <= w -> O(1) String.repeat!
  const maxMidDx = w - h;
  if (dx <= maxMidDx) {
    const count = Math.floor((maxMidDx - dx) / HATCH_STEP) + 1;
    const seg = h === WAVE_H ? HATCH_MID_REPEAT : `l${h},${h}m${HATCH_STEP - h},${-h}`;
    d += `M${x + dx},${y}` + seg.repeat(count);
    dx += count * HATCH_STEP;
  }
  // Right corner: dx + h > w and dx < w (at most 3-4 lines)
  for (; dx < w; dx += HATCH_STEP) {
    const x1 = x + dx;
    if (xEnd > x1) d += `M${x1},${y}L${xEnd},${y + w - dx}`;
  }
  return d;
}

function drawSignalRow(spans, yTop, x0, cw) {
  const yHi = yTop + WAVE_PAD_Y;
  const yLo = yHi + WAVE_H;
  const yMid = (yHi + yLo) / 2;
  const half = cw / 2;

  let dLogic = '';
  let dClk = '';
  let dClkArrow = '';
  let dZDash = '';
  let dZSlope = '';
  let dHatch = '';
  let boxesAndBus = '';

  let prevEndY = null;
  let logicPenX = -1;
  let logicPenY = -1;
  let clkPenX = -1;
  let clkPenY = -1;

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    const x1 = x0 + sp.start * cw;
    const w = sp.length * cw;
    const x2 = x1 + w;
    const kind = sp.kind;

    if (kind === '0' || kind === '1') {
      const y = kind === '1' ? yHi : yLo;
      if (prevEndY !== null && prevEndY !== y) {
        if (logicPenX === x1 && logicPenY === prevEndY) {
          dLogic += `L${x1 + SLOPE},${y}H${x2}`;
        } else {
          dLogic += `M${x1},${prevEndY}L${x1 + SLOPE},${y}H${x2}`;
        }
      } else if (logicPenX === x1 && logicPenY === y) {
        dLogic += `H${x2}`;
      } else {
        dLogic += `M${x1},${y}H${x2}`;
      }
      logicPenX = x2;
      logicPenY = y;
      prevEndY = y;
    } else if (kind === 'p' || kind === 'n') {
      const rising = kind === 'p';
      const firstY = rising ? yHi : yLo;
      const secondY = rising ? yLo : yHi;
      const dy = rising ? -WAVE_H : WAVE_H;
      const pulse = `v${dy}h${half}v${-dy}h${half}`;
      if (prevEndY !== null && prevEndY !== firstY) {
        if (clkPenX === x1 && clkPenY === prevEndY) {
          dClk += `V${firstY}h${half}v${-dy}h${half}`;
        } else {
          dClk += `M${x1},${prevEndY}V${firstY}h${half}v${-dy}h${half}`;
        }
      } else if (prevEndY === null) {
        dClk += `M${x1},${secondY}` + pulse;
      } else if (clkPenX === x1 && clkPenY === firstY) {
        dClk += `h${half}v${-dy}h${half}`;
      } else {
        dClk += `M${x1},${firstY}h${half}v${-dy}h${half}`;
      }
      if (sp.length > 1) {
        dClk += pulse.repeat(sp.length - 1);
      }
      clkPenX = x2;
      clkPenY = secondY;
      if (sp.arrow) {
        if (rising) {
          dClkArrow += `M${x1},${yMid - 4}l-3.5,6.5h7z`;
          if (sp.length > 1) dClkArrow += `m${cw},0l-3.5,6.5h7z`.repeat(sp.length - 1);
        } else {
          dClkArrow += `M${x1},${yMid + 4}l-3.5,-6.5h7z`;
          if (sp.length > 1) dClkArrow += `m${cw},0l-3.5,-6.5h7z`.repeat(sp.length - 1);
        }
      }
      prevEndY = secondY;
    } else if (kind === 'z') {
      if (prevEndY !== null && prevEndY !== yMid) {
        dZSlope += `M${x1},${prevEndY}L${x1 + SLOPE},${yMid}`;
        dZDash += `M${x1 + SLOPE},${yMid}H${x2}`;
      } else {
        dZDash += `M${x1},${yMid}H${x2}`;
      }
      prevEndY = yMid;
    } else if (kind === 'x') {
      boxesAndBus += `<rect x="${x1}" y="${yHi}" width="${w}" height="${WAVE_H}" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.4"/>`;
      dHatch += appendHatchSegments(x1, yHi, w, WAVE_H);
      prevEndY = null;
    } else if (kind === '=') {
      const s = Math.min(SLOPE + 1, w / 3);
      boxesAndBus += `<polygon points="${x1},${yMid} ${x1 + s},${yHi} ${x2 - s},${yHi} ${x2},${yMid} ${x2 - s},${yLo} ${x1 + s},${yLo}" fill="#eff6ff" stroke="#2563eb" stroke-width="1.6" stroke-linejoin="round"/>`;
      if (sp.label) {
        const maxChars = Math.max(2, Math.floor((w - 10) / 6.8));
        const shown = sp.label.length > maxChars ? `${sp.label.slice(0, maxChars - 1)}…` : sp.label;
        boxesAndBus += `<text x="${(x1 + x2) / 2}" y="${yMid + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#1e3a8a">${fastEscape(shown)}</text>`;
      }
      prevEndY = null;
    }
  }

  let out = boxesAndBus;
  if (dHatch) out += `<path d="${dHatch}" fill="none" stroke="#cbd5e1" stroke-width="1"/>`;
  if (dLogic) out += `<path d="${dLogic}" fill="none" stroke="#1d4ed8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (dClk) out += `<path d="${dClk}" fill="none" stroke="#0f766e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (dClkArrow) out += `<path d="${dClkArrow}" fill="#0f766e"/>`;
  if (dZSlope) out += `<path d="${dZSlope}" fill="none" stroke="#64748b" stroke-width="1.5"/>`;
  if (dZDash) out += `<path d="${dZDash}" fill="none" stroke="#64748b" stroke-width="1.6" stroke-dasharray="4 2.5"/>`;
  return out;
}

export function render(raw) {
  const spec = normalize(raw);
  const cw = spec.cycleWidth;
  const sigs = spec.signals;
  const nSigs = sigs.length;

  let maxCycles = 4;
  let maxNameLen = 3;
  const parsed = new Array(nSigs);
  for (let i = 0; i < nSigs; i++) {
    const sig = sigs[i];
    if (sig.name.length > maxNameLen) maxNameLen = sig.name.length;
    const p = parseWaveSpans(sig.wave, sig.data);
    parsed[i] = p;
    if (p.cycles > maxCycles) maxCycles = p.cycles;
  }
  const markers = spec.markers;
  for (let i = 0; i < markers.length; i++) {
    const mc = Math.ceil(markers[i].cycle);
    if (mc > maxCycles) maxCycles = mc;
  }

  const labelW = Math.max(66, Math.min(140, Math.round(maxNameLen * 7.6 + 24)));
  const padRight = 22;
  const headerH = spec.title || spec.timescale ? 32 : 8;
  const axisH = 22;
  const markerFootH = markers.length ? 22 : 10;
  const bodyH = Math.max(1, nSigs) * ROW_H;

  const x0 = labelW;
  const y0 = headerH + axisH;
  const width = Math.max(260, x0 + maxCycles * cw + padRight);
  const height = y0 + bodyH + markerFootH;

  let body = `<rect x="0" y="0" width="${width}" height="${height}" rx="6" fill="#ffffff"/>`;

  // Header: title + timescale
  if (spec.title) {
    body += `<text x="14" y="22" font-size="14" font-weight="600" fill="#1e293b">${fastEscape(spec.title)}</text>`;
  }
  if (spec.timescale) {
    body += `<text x="${width - 14}" y="21" text-anchor="end" font-size="11" fill="#64748b">${fastEscape(spec.timescale)}</text>`;
  }

  // Subtle horizontal row bands
  const bandW = width - 16;
  for (let idx = 1; idx < nSigs; idx += 2) {
    body += `<rect x="8" y="${y0 + idx * ROW_H}" width="${bandW}" height="${ROW_H}" rx="4" fill="#f8fafc"/>`;
  }

  // Vertical cycle gridlines (batched into 1 <path> via String.repeat) + cycle numbers
  if (spec.showGrid) {
    const gy1 = y0 - 4;
    const gh = bodyH + 4;
    const dGrid = `M${x0},${gy1}v${gh}` + `m${cw},${-gh}v${gh}`.repeat(maxCycles);
    const labelY = y0 - 8;
    const halfCw = cw / 2;
    let labels = '';
    for (let c = 0; c < maxCycles; c++) {
      labels += `<text x="${x0 + c * cw + halfCw}" y="${labelY}" text-anchor="middle" font-size="10.5" fill="#64748b">${c}</text>`;
    }
    body += `<path d="${dGrid}" fill="none" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="3 3"/>` + labels;
  }

  // Signal names & waveforms
  if (nSigs === 0) {
    body += `<text x="${width / 2}" y="${y0 + 24}" text-anchor="middle" font-size="12" fill="#94a3b8">No signals defined</text>`;
  } else {
    const labelX = x0 - 10;
    for (let idx = 0; idx < nSigs; idx++) {
      const ry = y0 + idx * ROW_H;
      body += `<text x="${labelX}" y="${ry + ROW_H / 2 + 4}" text-anchor="end" font-size="12" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#1e293b">${fastEscape(sigs[idx].name)}</text>`;
      body += drawSignalRow(parsed[idx].spans, ry, x0, cw);
    }
  }

  // Named cycle markers (lines batched into 1 <path>)
  if (markers.length) {
    let dMarkers = '';
    let pills = '';
    const my1 = y0 - 4;
    const my2 = y0 + bodyH + 4;
    const py = y0 + bodyH + 4;
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const mx = x0 + m.cycle * cw;
      dMarkers += `M${mx},${my1}V${my2}`;
      if (m.label) {
        const pillW = Math.max(36, Math.round(m.label.length * 6.5 + 14));
        const px = Math.max(8, Math.min(width - pillW - 8, mx - pillW / 2));
        pills +=
          `<rect x="${px}" y="${py}" width="${pillW}" height="16" rx="8" fill="#fee2e2" stroke="#dc2626" stroke-width="0.9"/>` +
          `<text x="${px + pillW / 2}" y="${py + 11.5}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#991b1b">${fastEscape(m.label)}</text>`;
      }
    }
    body += `<path d="${dMarkers}" fill="none" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="4 2.5"/>` + pills;
  }

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`,
    width,
    height,
    layout: { x0, y0, cw, rowH: ROW_H, cycles: maxCycles },
  };
}

export const name = () => 'Timing diagram';
