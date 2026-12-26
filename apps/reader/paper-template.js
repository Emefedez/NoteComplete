import { PRESETS, UNITS_PER_POINT, mmToUnits } from './insert-pages.js';

export const CANVAS_START_UNITS = [3087, 2182.8];

export const PAPER_TEMPLATES = [
  { id: 'blank', label: 'Blank' },
  { id: 'grid', label: 'Grid' },
  { id: 'dot', label: 'Dotted' },
  { id: 'ruled', label: 'Ruled' },
  { id: 'staff', label: 'Staff' },
  { id: 'staff-compact', label: 'Staff (Compact)' },
];

export function isStaffTemplate(id) {
  return id === 'staff' || id === 'staff-compact';
}

export const PAPER_COLORS = [
  { id: 'white', label: 'White', hex: '#ffffff', line: '#d4d8e0' },
  { id: 'cream', label: 'Cream', hex: '#fbf7ef', line: '#dcd4c6' },
  { id: 'slate', label: 'Charcoal', hex: '#26282e', line: '#3d414b' },
  { id: 'obsidian', label: 'Black', hex: '#121317', line: '#2a2d35' },
  { id: 'blush', label: 'Blush', hex: '#f9dede', line: '#e2bebf' },
  { id: 'lavender', label: 'Lavender', hex: '#e9dff8', line: '#cbbce6' },
  { id: 'sky', label: 'Sky', hex: '#dcecfb', line: '#bdd4ec' },
  { id: 'mint', label: 'Mint', hex: '#dcf1e4', line: '#bdd9c8' },
  { id: 'butter', label: 'Butter', hex: '#fcf2c7', line: '#e0d39d' },
];

export const NEW_DOC_PRESETS = [
  { id: 'a4', label: 'A4', mm: [210, 297] },
  { id: 'letter', label: 'US Letter', mm: [215.9, 279.4] },
  { id: 'slide43', label: 'Slide 4:3', mm: [190.5, 254] },
  { id: 'slide169', label: 'Slide 16:9', mm: [190.5, 338.67] },
  { id: 'custom', label: 'Custom…', mm: null },
];

function hexToRgb01(hex) {
  const clean = String(hex || '#ffffff').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function findPaperColor(hexOrId) {
  const key = String(hexOrId || '').trim().toLowerCase();
  return PAPER_COLORS.find((c) => c.id === key || c.hex.toLowerCase() === key) || PAPER_COLORS[0];
}

export function computePaperSize({
  preset = 'a4',
  orientation = 'portrait',
  customMm = [210, 297],
  canvas = false,
} = {}) {
  if (canvas) return [...CANVAS_START_UNITS];
  if (preset === 'custom') {
    const [rawW, rawH] = customMm.map(Number);
    if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) {
      return [NaN, NaN];
    }
    const shortSide = Math.min(rawW, rawH);
    const longSide = Math.max(rawW, rawH);
    const [w, h] = orientation === 'landscape' ? [longSide, shortSide] : [shortSide, longSide];
    return [mmToUnits(w), mmToUnits(h)];
  }
  const entry = NEW_DOC_PRESETS.find((p) => p.id === preset)
    || (PRESETS[preset]?.mm ? { mm: PRESETS[preset].mm } : NEW_DOC_PRESETS[0]);
  const [a, b] = entry.mm;
  const shortSide = Math.min(a, b);
  const longSide = Math.max(a, b);
  const [w, h] = orientation === 'landscape' ? [longSide, shortSide] : [shortSide, longSide];
  return [mmToUnits(w), mmToUnits(h)];
}

function fmt(n) {
  return Number(n).toFixed(2).replace(/\.00$/, '');
}

const STAFF_LAYOUTS = {
  staff: { topMargin: 54, bottomMargin: 34, normalLineGap: 24, normalPitch: 162 },
  'staff-compact': { topMargin: 64, bottomMargin: 64, normalLineGap: 8.5, normalPitch: 75.5 },
};

function staffLines(width, height, variant = 'staff') {
  // Match the Staff / Staff (Compact) layout at A4 scale, shrinking only if one staff would not fit.
  const { topMargin, bottomMargin, normalLineGap, normalPitch } = STAFF_LAYOUTS[variant] || STAFF_LAYOUTS.staff;
  const scale = Math.min(1, height / (topMargin + 4 * normalLineGap + bottomMargin));
  const lineGap = normalLineGap * scale;
  const staffHeight = 4 * lineGap;
  const staffPitch = normalPitch * scale;
  const left = Math.min(34, width * 0.06), right = width - left;
  const staffCount = Math.max(1, 1 + Math.floor((height - (topMargin + bottomMargin) * scale - staffHeight) / staffPitch));
  const lines = [];
  for (let staff = 0; staff < staffCount; staff++) {
    const top = topMargin * scale + staff * staffPitch;
    for (let i = 0; i < 5; i++) {
      const y = top + i * lineGap;
      lines.push([left, y, right, y]);
    }
    lines.push([left, top, left, top + staffHeight], [right, top, right, top + staffHeight]);
  }
  return lines;
}

export function staffPaperPreview(size, color, template = 'staff') {
  const [width, height] = size.map(n => n / UNITS_PER_POINT);
  if (![width, height].every(n => Number.isFinite(n) && n > 0)) return '';
  const variant = template === 'staff-compact' ? 'staff-compact' : 'staff';
  const strokeWidth = variant === 'staff-compact' ? '0.65' : '0.75';
  const path = staffLines(width, height, variant).map(([x1, y1, x2, y2]) => `M${fmt(x1)} ${fmt(y1)}L${fmt(x2)} ${fmt(y2)}`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(width)} ${fmt(height)}"><path d="${path}" fill="none" stroke="${findPaperColor(color).line}" stroke-width="${strokeWidth}" vector-effect="non-scaling-stroke"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Generates a lightweight vector PDF 1.4 with the requested paper color and
 * ruling pattern (blank, grid, dot, ruled) at the exact document page sizes.
 * Returns an empty Uint8Array for plain white blank paper so default blank
 * notes keep their zero-overhead fast path.
 */
export function buildPaperPdf({ sizes = [], template = 'blank', color = '#ffffff' } = {}) {
  const tpl = PAPER_TEMPLATES.some((t) => t.id === template) ? template : 'blank';
  const swatch = findPaperColor(color);
  if (!sizes.length) return new Uint8Array(0);
  if (tpl === 'blank' && swatch.hex.toLowerCase() === '#ffffff') {
    return new Uint8Array(0);
  }

  const [bgR, bgG, bgB] = hexToRgb01(swatch.hex);
  const [lnR, lnG, lnB] = hexToRgb01(swatch.line);

  // Convert first page size from Noteful units to PDF points (72 pt/in).
  const [wPt, hPt] = [sizes[0][0] / UNITS_PER_POINT, sizes[0][1] / UNITS_PER_POINT];

  const ops = [];
  ops.push(`${fmt(bgR)} ${fmt(bgG)} ${fmt(bgB)} rg`);
  ops.push(`0 0 ${fmt(wPt)} ${fmt(hPt)} re f`);

  if (tpl === 'grid') {
    const step = 14.173; // 5 mm
    ops.push(`${fmt(lnR)} ${fmt(lnG)} ${fmt(lnB)} RG 0.45 w`);
    for (let x = step; x < wPt - 0.5; x += step) {
      ops.push(`${fmt(x)} 0 m ${fmt(x)} ${fmt(hPt)} l`);
    }
    for (let y = step; y < hPt - 0.5; y += step) {
      ops.push(`0 ${fmt(y)} m ${fmt(wPt)} ${fmt(y)} l`);
    }
    ops.push('S');
  } else if (tpl === 'dot') {
    const step = 14.173; // 5 mm
    ops.push(`${fmt(lnR)} ${fmt(lnG)} ${fmt(lnB)} RG 1.35 w 1 J [0.01 ${fmt(step)}] 0 d`);
    for (let y = step; y < hPt - 0.5; y += step) {
      ops.push(`${fmt(step)} ${fmt(y)} m ${fmt(wPt - step)} ${fmt(y)} l`);
    }
    ops.push('S [] 0 d');
  } else if (tpl === 'ruled') {
    const step = 22.677; // 8 mm
    const topMargin = 54; // ~19 mm header margin
    const bottomMargin = 24;
    ops.push(`${fmt(lnR)} ${fmt(lnG)} ${fmt(lnB)} RG 0.55 w`);
    for (let y = hPt - topMargin; y >= bottomMargin; y -= step) {
      ops.push(`0 ${fmt(y)} m ${fmt(wPt)} ${fmt(y)} l`);
    }
    ops.push('S');
  } else if (isStaffTemplate(tpl)) {
    const strokeWidth = tpl === 'staff-compact' ? '0.65' : '0.75';
    ops.push(`${fmt(lnR)} ${fmt(lnG)} ${fmt(lnB)} RG ${strokeWidth} w`);
    for (const [x1, y1, x2, y2] of staffLines(wPt, hPt, tpl)) {
      ops.push(`${fmt(x1)} ${fmt(hPt - y1)} m ${fmt(x2)} ${fmt(hPt - y2)} l`);
    }
    ops.push('S');
  }

  const streamStr = `${ops.join('\n')}\n`;
  const encoder = new TextEncoder();
  const streamBytes = encoder.encode(streamStr);

  // Build PDF objects:
  // 1: Catalog, 2: Pages, 3: Shared Content stream, 4..4+N-1: Page objects
  const pageCount = sizes.length;
  const pageIds = Array.from({ length: pageCount }, (_, i) => 4 + i);
  const objects = [];

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} /Resources << >> >>\nendobj\n`,
  );
  objects.push(
    `3 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${streamStr}endstream\nendobj\n`,
  );
  for (let i = 0; i < pageCount; i++) {
    const pw = sizes[i][0] / UNITS_PER_POINT;
    const ph = sizes[i][1] / UNITS_PER_POINT;
    objects.push(
      `${4 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(pw)} ${fmt(ph)}] /Contents 3 0 R >>\nendobj\n`,
    );
  }

  const chunks = [];
  const header = encoder.encode('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
  chunks.push(header);
  let offset = header.length;
  const offsets = [0];

  for (const objStr of objects) {
    offsets.push(offset);
    const bytes = encoder.encode(objStr);
    chunks.push(bytes);
    offset += bytes.length;
  }

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xref));

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}
