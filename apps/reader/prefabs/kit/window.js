import { clampRect, shownRect, resizeRect, largeRect, overBar, trayPut, trayDrop } from '../../floating.js';
import { icon } from '../../icons.js';
import { loadKitStyles, make } from './shell.js';

const STORE = 'pk-window:';
export const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 600px), (max-height: 500px) and (orientation: landscape)').matches;
const GRAB = 56;
const uiZoom = () => (typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(document.documentElement).zoom) || 1 : 1);
const modalTop = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--modal-top')) || 0;
const barBottom = () => {
  const bar = document.getElementById('commandBar');
  return bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom / uiZoom())) : 0;
};

export function windowArea() {
  const z = uiZoom();
  return { left: 0, top: 0, width: Math.max(0, Math.round(innerWidth / z)), height: Math.max(0, Math.round(innerHeight / z)) };
}
export function keepInside(rect, area, min = { width: 0, height: 0 }) {
  const r = clampRect({ left: rect.left - area.left, top: rect.top - area.top, width: rect.width, height: rect.height }, area, min);
  return { left: Math.round(r.left + area.left), top: Math.round(r.top + area.top), width: Math.round(r.width), height: Math.round(r.height) };
}
const remembered = (key) => {
  try { const r = JSON.parse(localStorage.getItem(STORE + key) || 'null'); return r && ['left', 'top', 'width'].every((k) => Number.isFinite(r[k])) ? r : null; } catch { return null; }
};
const remember = (key, rect) => { try { localStorage.setItem(STORE + key, JSON.stringify(rect)); } catch {   } };

export function movableWindow({ key = 'module', title = '', width = 560, height = null, minWidth = 300, minHeight = 180, className = '', onClose = null, onApply = null, phone = 'full' } = {}) {
  loadKitStyles();
  const min = { width: minWidth, height: minHeight };
  const titleEl = make('strong', { className: 'pk-window-title', textContent: title });
  const away = make('button', { type: 'button', className: 'pk-window-btn', title: 'Put away (bring it back from the tray at the bottom left)' }, icon('minimize'));
  away.setAttribute('aria-label', `Put ${title || 'window'} away`);
  const sizeBtn = make('button', { type: 'button', className: 'pk-window-btn', title: 'Make it large' }, icon('maximize'));
  sizeBtn.setAttribute('aria-label', 'Make it large');
  const close = make('button', { type: 'button', className: 'pk-window-close', title: 'Close without changes (Esc)' }, icon('close'));
  close.setAttribute('aria-label', 'Close');
  const head = make('div', { className: 'pk-window-head' }, titleEl, away, sizeBtn, close);
  const body = make('div', { className: 'pk-window-body' });
  const foot = make('div', { className: 'pk-window-foot' });
  const grips = ['l', 'r', 't', 'b', 'lt', 'rt', 'lb', 'rb'].map((edges) => { const g = make('div', { className: `pk-window-grip pk-grip-${edges}` }); g.dataset.edges = edges; return g; });
  const el = make('section', { className: `pk-window ${className}`.trim() }, head, body, foot, ...grips);
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'false');
  el.setAttribute('aria-label', title);
  const full = () => phone === 'full' && isPhone();
  el.classList.toggle('pk-phone', full());
  Object.assign(el.style, { position: 'fixed', zIndex: '35', boxSizing: 'border-box' });

  const firstRect = () => {
    const z = uiZoom();
    const area = windowArea();
    const pages = document.getElementById('viewport')?.getBoundingClientRect();
    const top = pages && pages.height / z > 200 ? Math.max(area.top, pages.top / z + 12) : area.top + 40;
    return { left: area.left + area.width - Math.min(width, area.width) - 16, top, width, height };
  };
  const saved = remembered(key);
  let rect = saved || firstRect();
  let fixedHeight = saved ? saved.height ?? null : height;
  let large = false, beforeLarge = null;
  const syncSizeIcon = () => {
    sizeBtn.replaceChildren(icon(large ? 'restore' : 'maximize'));
    const label = large ? 'Restore size' : 'Make it large';
    sizeBtn.title = label;
    sizeBtn.setAttribute('aria-label', label);
  };
  const setLarge = (next) => {
    large = Boolean(next);
    if (large) {
      beforeLarge = { rect: { ...rect }, fixedHeight };
      const area = windowArea();
      const big = largeRect(area, { min });
      fixedHeight = big.height;
      apply({ left: big.left + area.left, top: big.top + area.top, width: big.width, height: big.height });
    } else if (beforeLarge) {
      fixedHeight = beforeLarge.fixedHeight;
      apply(beforeLarge.rect, true);
      beforeLarge = null;
    }
    syncSizeIcon();
  };
  sizeBtn.onclick = () => setLarge(!large);
  away.onclick = () => {
    el.classList.add('in-tray');
    trayPut(el, titleEl.textContent || 'Editor', () => { el.classList.remove('in-tray'); apply(rect); });
  };
  let pushed = false;
  const apply = (r, store = false) => {
    const area = windowArea();
    if (phone === 'floating') {
      // The command bar sits above floating windows. Keep the title and close button reachable.
      area.top = Math.min(barBottom(), area.height);
      area.height -= area.top;
    }
    el.classList.toggle('pk-phone', full());
    if (full()) {
      const top = Math.max(modalTop(), barBottom());
      Object.assign(el.style, { left: '0px', top: `${top}px`, width: '100%', height: `${Math.max(200, area.height - top)}px`, maxHeight: '', zIndex: '42' });
      return;
    }
    const natural = pushed && rect.naturalHeight ? rect.naturalHeight : el.offsetHeight;
    const h = fixedHeight ?? Math.min(natural || r.height || minHeight, area.height);
    const c = clampRect({ left: r.left - area.left, top: r.top - area.top, width: r.width, height: h }, area, min, phone === 'floating' ? 0 : GRAB);
    const v = shownRect(c, area);
    pushed = v.left !== c.left || v.top !== c.top || v.width !== c.width || v.height !== c.height;
    rect = { left: Math.round(c.left + area.left), top: Math.round(c.top + area.top), width: Math.round(c.width), height: fixedHeight == null ? null : Math.round(c.height), ...(fixedHeight == null && pushed ? { naturalHeight: Math.round(c.height) } : {}) };
    el.classList.toggle('pushed', pushed);
    const over = overBar(v.top + area.top);
    el.classList.toggle('over-bar', over);
    Object.assign(el.style, {
      left: `${Math.round(v.left + area.left)}px`, top: `${Math.round(v.top + area.top)}px`, width: `${Math.round(v.width)}px`,
      height: fixedHeight == null && !pushed ? '' : `${Math.round(v.height)}px`, maxHeight: `${area.height}px`,
      zIndex: over ? '41' : '35',
    });
    el.classList.toggle('sized', fixedHeight != null);
    if (store) { const { naturalHeight, ...keep } = rect; remember(key, keep); }
  };
  document.body.append(el);
  apply(rect);
  let settling = false;
  const grown = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (settling || !el.isConnected || el.classList.contains('sizing')) return;
    settling = true;
    apply(rect);
    requestAnimationFrame(() => { settling = false; });
  }) : null;
  grown?.observe(el);
  requestAnimationFrame(() => el.isConnected && apply(rect));

  const drag = (e, mode, anyButton = false) => {
    if (el.classList.contains('pk-phone')) return;
    if (!anyButton && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const target = e.currentTarget, id = e.pointerId;
    try { target.setPointerCapture(id); } catch {   }
    const z0 = uiZoom();
    const box = el.getBoundingClientRect();
    const start = mode === 'move'
      ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height ?? rect.naturalHeight ?? box.height / z0 }
      : { left: box.left / z0, top: box.top / z0, width: box.width / z0, height: box.height / z0 };
    const x0 = e.clientX, y0 = e.clientY;
    el.classList.add(mode === 'move' ? 'moving' : 'sizing');
    const move = (m) => {
      if (m.pointerId !== id) return;
      const z = uiZoom();
      const dx = (m.clientX - x0) / z, dy = (m.clientY - y0) / z;
      if (mode === 'move') apply({ ...start, left: start.left + dx, top: start.top + dy });
      else {
        const vertical = /[tb]/.test(mode);
        if (vertical) fixedHeight = start.height;
        const area = windowArea();
        const r = resizeRect({ ...start, left: start.left - area.left, top: start.top - area.top }, dx, dy, mode, min, area);
        if (vertical) fixedHeight = r.height;
        apply({ ...r, left: r.left + area.left, top: r.top + area.top });
      }
    };
    const up = (u) => {
      if (u.pointerId !== id) return;
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      el.classList.remove('moving', 'sizing');
      apply(rect, true);
      if (anyButton) {
        const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };
        el.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => el.removeEventListener('click', swallow, { capture: true }), 0);
      }
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };
  head.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) drag(e, 'move'); });
  for (const g of grips) g.addEventListener('pointerdown', (e) => drag(e, g.dataset.edges));
  el.addEventListener('pointerdown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.target.closest('input, select, textarea, [contenteditable="true"]')) return;
    e.stopPropagation();
    if (e.button === 0) return drag(e, 'move', true);
    if (e.button === 2) {
      const box = el.getBoundingClientRect();
      const edges = (e.clientX < box.left + box.width / 2 ? 'l' : 'r') + (e.clientY < box.top + box.height / 2 ? 't' : 'b');
      return drag(e, edges, true);
    }
  }, true);
  el.addEventListener('contextmenu', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.target.closest('input, select, textarea, [contenteditable="true"]')) e.preventDefault();
  }, true);
  head.addEventListener('dblclick', (e) => {
    if (e.target.closest('button') || el.classList.contains('pk-phone')) return;
    setLarge(!large);
  });
  close.onclick = () => onClose?.();
  const keys = (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose?.(); }
    else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && onApply) { e.preventDefault(); onApply(); }
    e.stopPropagation();
  };
  el.addEventListener('keydown', keys);
  const resized = () => apply(rect);
  addEventListener('resize', resized);
  return {
    el, head, body, foot,
    setTitle(text) { titleEl.textContent = text; el.setAttribute('aria-label', text); },
    rect: () => ({ ...rect }),
    destroy() { trayDrop(el); grown?.disconnect(); removeEventListener('resize', resized); el.remove(); },
  };
}
