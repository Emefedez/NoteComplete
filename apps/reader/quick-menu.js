
export function ring(count, radius, start = -Math.PI / 2) {
  return Array.from({ length: count }, (_, i) => {
    const angle = start + (i * 2 * Math.PI) / count;
    return { x: Math.round(Math.cos(angle) * radius), y: Math.round(Math.sin(angle) * radius) };
  });
}

export function fitCentre(x, y, reach, { width, height }, margin = 8) {
  const clamp = (v, size) => (size < 2 * (reach + margin) ? size / 2 : Math.min(size - reach - margin, Math.max(reach + margin, v)));
  return { x: clamp(x, width), y: clamp(y, height) };
}

export function slotAt(dx, dy, count, start = -Math.PI / 2) {
  const turn = (Math.atan2(dy, dx) - start + 4 * Math.PI) % (2 * Math.PI);
  return Math.round(turn / ((2 * Math.PI) / count)) % count;
}

export function flickPick(dx, dy, count, { deadZone = 28, outerLimit = 180, start = -Math.PI / 2 } = {}) {
  if (!Number.isInteger(count) || count <= 0) return null;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < deadZone || dist > outerLimit) return null;
  return slotAt(dx, dy, count, start);
}

export function moved(list, from, to) {
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

const INNER = 50, OUTER = 94, SIZE = 36, GAP = 6, HOLD_MS = 260, SLOP = 8;
export const outerRadius = (count) => Math.max(OUTER, Math.ceil((count * (SIZE + GAP)) / (2 * Math.PI)));

const CENTRE = { top: -Math.PI / 2, right: 0, bottom: Math.PI / 2, left: Math.PI };
export const COMPACT = { size: 32, gap: 3 };
export function layoutSections(sections, base = OUTER, size = SIZE, gap = GAP) {
  const roomy = placeSections(sections, base, size, gap);
  if (roomy.radius <= base) return { ...roomy, size };
  const tight = placeSections(sections, base, COMPACT.size, COMPACT.gap);
  return tight.radius < roomy.radius ? { ...tight, size: COMPACT.size } : { ...roomy, size };
}
function placeSections(sections, base, size, gap) {
  const n = (k) => sections[k]?.length || 0;
  const keys = Object.keys(CENTRE).filter((k) => n(k));
  const total = keys.reduce((sum, k) => sum + n(k), 0);
  const step = Math.min((size + gap) / base, (2 * Math.PI) / Math.max(1, total));
  const radius = Math.max(base, Math.ceil((size + gap) / step));
  const half = (k) => ((n(k) - 1) / 2) * step;
  const centre = Object.fromEntries(keys.map((k) => [k, CENTRE[k]]));
  if ('left' in centre) centre.left = Math.PI;
  if ('top' in centre) centre.top = (3 * Math.PI) / 2;
  const order = ['right', 'bottom', 'left', 'top'].filter((k) => k in centre);
  for (let round = 0; round < 60 && order.length > 1; round++) {
    let moved = false;
    for (let i = 0; i < order.length; i++) {
      const a = order[i], b = order[(i + 1) % order.length];
      const gapAB = (i + 1 === order.length ? centre[b] + 2 * Math.PI : centre[b]) - centre[a];
      const short = half(a) + half(b) + step - gapAB;
      if (short <= 1e-9) continue;
      moved = true;
      if (a === 'top') centre[b] += short;
      else if (b === 'top') centre[a] -= short;
      else { centre[a] -= short / 2; centre[b] += short / 2; }
    }
    if (!moved) break;
  }
  const at = (angle) => ({ x: Math.round(Math.cos(angle) * radius), y: Math.round(Math.sin(angle) * radius) });
  const out = {};
  for (const key of Object.keys(CENTRE)) {
    const count = n(key);
    const dir = key === 'bottom' || key === 'left' ? -1 : 1;
    out[key] = Array.from({ length: count }, (_, i) => at((centre[key] ?? CENTRE[key]) + dir * (i - (count - 1) / 2) * step));
  }
  return { radius, positions: out };
}
const SECTIONS = ['top', 'right', 'bottom', 'left'];
const count = (sections) => SECTIONS.reduce((n, k) => n + (sections[k]?.length || 0), 0);

export function quickMenu({ inner, outer, items = null, onReorder = () => {}, onOpen = () => {}, onClose = () => {}, onCentreHold = null, flick = false, flickOptions = {} }) {
  let root = null, hovered = null, centre = null, lift = null, panel = null;
  let flickSlot = null, flickSuppressed = false, flickCleanup = null;
  const list = (source) => (typeof source === 'function' ? source() : source);
  const currentZoom = () => {
    const zRaw = parseFloat(document.documentElement?.style?.zoom);
    return Number.isFinite(zRaw) && zRaw > 0 ? zRaw : 1;
  };
  const updateFlickHighlight = (slot) => {
    flickSlot = slot;
    if (!root) return;
    const buttons = root.querySelectorAll?.('.qm-inner');
    if (!buttons) return;
    buttons.forEach((b, i) => b.classList?.toggle?.('qm-flick-active', i === slot));
  };
  function draw() {
    const { x, y } = centre;
    root.replaceChildren();
    const tools = list(inner), settings = list(outer) || {};
    const full = count(settings) > 0;
    const layout = layoutSections(settings);
    const outerSize = layout.size || SIZE;
    const radius = (full ? layout.radius + outerSize / 2 : INNER + SIZE / 2) + 6;
    const disc = document.createElement('div');
    disc.className = `qm-disc${full ? ' qm-full' : ''}`;
    Object.assign(disc.style, { left: `${x}px`, top: `${y}px`, width: `${radius * 2}px`, height: `${radius * 2}px`, margin: `${-radius}px 0 0 ${-radius}px` });
    disc.style.setProperty('--inner-ring', `${radius - (INNER + (full ? layout.radius : INNER)) / 2}px`);
    root.append(disc);
    const button = (entry, at, name, index, group, positions) => {
      const size = name === 'outer' ? outerSize : SIZE;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `qm-item qm-${name}${entry.swatch ? ' qm-swatch' : ''}${entry.more ? ' qm-more' : ''}`;
      b.title = entry.label;
      b.setAttribute('aria-label', entry.label);
      b.setAttribute('role', 'menuitem');
      if (entry.swatch) b.style.setProperty('--swatch', entry.swatch);
      else if (entry.icon) b.append(entry.icon.cloneNode(true));
      if (entry.colourKey) {
        b.title += ` · Alt+${entry.colourKey}`;
        b.setAttribute('aria-keyshortcuts', `Alt+${entry.colourKey}`);
        const number = Object.assign(document.createElement('span'), { className: 'qm-swatch-number', textContent: entry.colourKey });
        number.setAttribute('aria-hidden', 'true');
        b.append(number);
      }
      if (entry.active?.()) b.setAttribute('aria-pressed', 'true');
      if (name === 'inner') b.dataset.key = String(index + 1);
      b.style.left = `${x + at.x - size / 2}px`;
      b.style.top = `${y + at.y - size / 2}px`;
      if (size !== SIZE) { b.style.width = b.style.height = b.style.minWidth = b.style.minHeight = `${size}px`; b.classList.add('qm-compact'); }
      b.onpointerenter = () => { hovered = entry; };
      b.onpointerleave = () => { if (hovered === entry) hovered = null; };
      b.onclick = (e) => { e.stopPropagation(); if (b.dataset.lifted) return; pick(entry); };
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); if (!entry.fixed) itemMenu(entry, group, b); });
      b.addEventListener('pointerdown', (e) => holdToMove(e, b, entry, index, group, positions));
      root.append(b);
    };
    const ringAt = ring(tools.length, INNER);
    tools.forEach((entry, i) => button(entry, ringAt[i], 'inner', i, { key: 'inner', items: tools }, ringAt));
    for (const key of SECTIONS) (settings[key] || []).forEach((entry, i) => button(entry, layout.positions[key][i], 'outer', i, { key, items: settings[key] }, layout.positions[key]));
    const close_ = document.createElement('button');
    close_.type = 'button';
    close_.className = 'qm-item qm-centre';
    close_.title = 'Close (Esc)';
    close_.setAttribute('aria-label', 'Close the quick menu');
    close_.textContent = '×';
    close_.style.left = `${x - SIZE / 2}px`;
    close_.style.top = `${y - SIZE / 2}px`;
    close_.onclick = (e) => {
      e.stopPropagation();
      if (close_.dataset.held) { delete close_.dataset.held; return; }
      close();
    };
    if (onCentreHold) {
      close_.title = 'Close (Esc) · hold to show or hide the tool bar';
      let forget = 0;
      close_.addEventListener('pointerdown', (down) => {
        if (down.button !== 0) return;
        down.stopPropagation();
        clearTimeout(forget);
        delete close_.dataset.held;
        const start = [down.clientX, down.clientY];
        const timer = setTimeout(() => {
          close_.dataset.held = '1';
          navigator.vibrate?.(8);
          onCentreHold();
        }, HOLD_MS);
        const move = (e) => { if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > SLOP) end(); };
        const end = () => {
          clearTimeout(timer);
          removeEventListener('pointermove', move, true);
          removeEventListener('pointerup', end, true);
          removeEventListener('pointercancel', end, true);
          forget = setTimeout(() => { delete close_.dataset.held; }, 400);
        };
        addEventListener('pointermove', move, true);
        addEventListener('pointerup', end, true);
        addEventListener('pointercancel', end, true);
      });
      close_.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    root.append(close_);
  }
  function holdToMove(down, button, entry, index, group, positions) {
    if (down.button !== 0 || entry.fixed) return;
    const start = [down.clientX, down.clientY];
    let dragged = false;
    const timer = setTimeout(() => {
      lift = { button };
      button.dataset.lifted = '1';
      button.classList.add('qm-lifted');
      navigator.vibrate?.(8);
    }, HOLD_MS);
    const move = (e) => {
      const far = Math.hypot(e.clientX - start[0], e.clientY - start[1]) > SLOP;
      if (!lift) { if (far) clearTimeout(timer); return; }
      dragged ||= far;
      e.preventDefault();
      button.style.left = `${e.clientX - SIZE / 2}px`;
      button.style.top = `${e.clientY - SIZE / 2}px`;
    };
    const up = (e) => {
      clearTimeout(timer);
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', up, true);
      if (!lift) return;
      lift = null;
      setTimeout(() => { delete button.dataset.lifted; }, 0);
      if (!dragged) {
        if (root) draw();
        if (e.type === 'pointerup') itemMenu(entry, group);
        return;
      }
      const dx = e.clientX - centre.x, dy = e.clientY - centre.y;
      const to = group.key === 'inner' ? slotAt(dx, dy, group.items.length) : nearest(positions, dx, dy);
      const movable = group.items.filter((item) => !item.fixed);
      if (to !== index && movable.every((item) => item.key != null)) onReorder(group.key, moved(movable, index, Math.min(to, movable.length - 1)).map((item) => item.key));
      if (root) draw();
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', up, true);
  }
  function itemMenu(entry, group, anchor = null) {
    if (!root) return;
    panel?.remove();
    const button = anchor || [...root.querySelectorAll('.qm-item')].find((b) => b.getAttribute('aria-label') === entry.label);
    panel = document.createElement('div');
    panel.className = 'qm-item-menu';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', `${entry.label}: settings`);
    const action = (label, run, disabled = false) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label, disabled });
      b.onclick = (e) => { e.stopPropagation(); closePanel(); run(); };
      return b;
    };
    const head = Object.assign(document.createElement('strong'), { textContent: entry.label.replace(/ \(hold.*\)$/, '') });
    panel.append(head);
    if (entry.edit) panel.append(action('Change…', () => entry.edit()));
    if (entry.reset) panel.append(action('Use most-used colour', () => entry.reset()));
    if (items && entry.key != null) {
      const visible = group.items.length;
      panel.append(action('Hide from this menu', () => { items.hide(group.key, entry.key); if (root) draw(); }, visible <= 1));
      const hidden = items.hidden(group.key) || [];
      if (hidden.length) {
        panel.append(Object.assign(document.createElement('span'), { className: 'qm-hidden-title', textContent: 'Hidden here (tap to show)' }));
        const row = document.createElement('div');
        row.className = 'qm-hidden-row';
        for (const h of hidden) {
          const b = Object.assign(document.createElement('button'), { type: 'button', className: 'qm-hidden-item', title: `Show ${h.label}` });
          b.setAttribute('aria-label', `Show ${h.label}`);
          if (h.swatch) b.style.setProperty('--swatch', h.swatch), b.classList.add('qm-swatch');
          else if (h.icon) b.append(h.icon.cloneNode(true));
          b.onclick = (e) => { e.stopPropagation(); items.show(group.key, h.key); closePanel(); if (root) draw(); };
          row.append(b);
        }
        panel.append(row);
      }
    }
    if (panel.children.length < 2) { panel = null; return; }
    const zRaw = parseFloat(document.documentElement.style.zoom);
    const z = Number.isFinite(zRaw) && zRaw > 0 ? zRaw : 1;
    const vw = innerWidth / z, vh = innerHeight / z;
    const r = button?.getBoundingClientRect();
    root.append(panel);
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const left = r ? Math.min(vw - w - 8, Math.max(8, (r.left + r.width / 2) / z - w / 2)) : centre.x - w / 2;
    const top = r ? (r.bottom / z + h + 8 < vh ? r.bottom / z + 6 : Math.max(8, r.top / z - h - 6)) : centre.y - h / 2;
    Object.assign(panel.style, { left: `${left}px`, top: `${top}px` });
    panel.addEventListener('pointerdown', (e) => e.stopPropagation());
    panel.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  }
  function closePanel() { panel?.remove(); panel = null; }
  function open(x, y) {
    close();
    const z = currentZoom();
    centre = fitCentre(x / z, y / z, 140 + SIZE / 2, { width: innerWidth / z, height: innerHeight / z });
    hovered = null;
    flickSlot = null;
    flickSuppressed = false;
    root = document.createElement('div');
    root.className = 'quick-menu qm-opening';
    setTimeout(() => root?.classList.remove('qm-opening'), 90);
    root.setAttribute('role', 'menu');
    root.setAttribute('aria-label', 'Quick menu');
    root.addEventListener('pointerdown', (e) => {
      if (panel && !panel.contains(e.target)) { closePanel(); if (e.target === root || e.target.classList.contains('qm-disc')) { e.preventDefault(); e.stopPropagation(); } return; }
      if (e.target === root || e.target.classList.contains('qm-disc')) { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (flick) flickSuppressed = true;
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    root.addEventListener('touchmove', (e) => { if (lift) e.preventDefault(); }, { passive: false });
    if (flick && typeof addEventListener === 'function') {
      const onFlickMove = (e) => {
        if (!root || lift || panel || flickSuppressed) return;
        const zoom = currentZoom();
        const tools = list(inner);
        updateFlickHighlight(flickPick(e.clientX / zoom - centre.x, e.clientY / zoom - centre.y, tools.length, flickOptions));
      };
      const onFlickUp = (e) => {
        if (flickSuppressed) { flickSuppressed = false; return; }
        if (!root || lift || panel) return;
        const zoom = currentZoom();
        const tools = list(inner);
        const slot = flickPick(e.clientX / zoom - centre.x, e.clientY / zoom - centre.y, tools.length, flickOptions);
        updateFlickHighlight(null);
        if (slot !== null && tools[slot]) {
          e.preventDefault?.();
          pick(tools[slot], true);
        }
      };
      const onFlickCancel = () => { flickSuppressed = false; updateFlickHighlight(null); };
      addEventListener('pointermove', onFlickMove, true);
      addEventListener('pointerup', onFlickUp, true);
      addEventListener('pointercancel', onFlickCancel, true);
      flickCleanup = () => {
        removeEventListener('pointermove', onFlickMove, true);
        removeEventListener('pointerup', onFlickUp, true);
        removeEventListener('pointercancel', onFlickCancel, true);
      };
    }
    draw();
    document.body.append(root);
    onOpen();
    root.querySelector('.qm-inner')?.focus({ preventScroll: true });
  }
  function close() {
    if (!root) return;
    flickCleanup?.();
    flickCleanup = null;
    flickSlot = null;
    flickSuppressed = false;
    root.remove();
    root = null;
    panel = null;
    hovered = null;
    lift = null;
    onClose();
  }
  function pick(entry, closing = false) {
    entry?.run();
    if (!root) return;
    if (closing || !entry?.stay?.()) close();
    else { hovered = null; draw(); }
  }
  return {
    open,
    close,
    redraw() { if (root) draw(); },
    get isOpen() { return !!root; },
    release(x, y) {
      if (!root) return false;
      if (hovered) { pick(hovered, true); return true; }
      if (flick) {
        const tools = list(inner);
        const slot = (x != null && y != null)
          ? flickPick(x / currentZoom() - centre.x, y / currentZoom() - centre.y, tools.length, flickOptions)
          : flickSlot;
        if (slot !== null && tools[slot]) { pick(tools[slot], true); return true; }
      }
      return false;
    },
    key(e) {
      if (!root) return false;
      if (e.key === 'Escape') { if (panel) closePanel(); else close(); return true; }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const number = /^Digit([1-9])$/.exec(e.code)?.[1];
        const colour = number && list(outer)?.top?.find(entry => entry.colourKey === number);
        if (colour) { pick(colour); return true; }
        return false;
      }
      const tools = list(inner);
      if (/^[1-9]$/.test(e.key) && tools[Number(e.key) - 1]) { pick(tools[Number(e.key) - 1]); return true; }
      return false;
    },
  };
}

export function nearest(positions, dx, dy) {
  let best = 0;
  positions.forEach((p, i) => { if (Math.hypot(p.x - dx, p.y - dy) < Math.hypot(positions[best].x - dx, positions[best].y - dy)) best = i; });
  return best;
}
