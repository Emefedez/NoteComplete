import { icon } from './icons.js';

const GRAB = 56;
const EDGES = { left: 'l', right: 'r', top: 't', bottom: 'b', 'bottom-left': 'bl', 'bottom-right': 'br', 'top-left': 'tl', 'top-right': 'tr' };

export function clampRect({ left, top, width, height }, area, min = { width: 0, height: 0 }, grab = 0) {
  width = Math.max(Math.min(min.width, area.width), Math.min(width, area.width));
  height = Math.max(Math.min(min.height, area.height), Math.min(height, area.height));
  if (grab > 0) {
    const g = Math.min(grab, width, height);
    left = Math.max(g - width, Math.min(area.width - g, left));
    top = Math.max(g - height, Math.min(area.height - g, top));
    return { left, top, width, height };
  }
  left = Math.max(0, Math.min(area.width - width, left));
  top = Math.max(0, Math.min(area.height - height, top));
  return { left, top, width, height };
}

export function shownRect({ left, top, width, height }, area) {
  const l = Math.max(0, left), t = Math.max(0, top);
  const r = Math.min(area.width, left + width), b = Math.min(area.height, top + height);
  return { left: l, top: t, width: Math.max(0, r - l), height: Math.max(0, b - t) };
}

export function largeRect(area, { ratio = 0.94, maxWidth = Infinity, maxHeight = Infinity, min = { width: 0, height: 0 } } = {}) {
  const aw = Math.max(0, Number(area?.width) || 0);
  const ah = Math.max(0, Number(area?.height) || 0);
  const mw = Math.max(0, Number(min?.width) || 0);
  const mh = Math.max(0, Number(min?.height) || 0);
  const width = Math.max(Math.min(mw, aw), Math.min(maxWidth, Math.round(aw * ratio)));
  const height = Math.max(Math.min(mh, ah), Math.min(maxHeight, Math.round(ah * ratio)));
  const left = Math.round((aw - width) / 2);
  const top = Math.round((ah - height) / 2);
  return clampRect({ left, top, width, height }, { width: aw, height: ah }, { width: mw, height: mh });
}

export function resizeRect(start, dx, dy, edges, min, area) {
  let { left, top, width, height } = start;
  if (edges.includes('r')) width = Math.min(area.width - left, Math.max(min.width, start.width + dx));
  if (edges.includes('b')) height = Math.min(area.height - top, Math.max(min.height, start.height + dy));
  if (edges.includes('l')) {
    const right = start.left + start.width;
    left = Math.max(0, Math.min(right - min.width, start.left + dx));
    width = right - left;
  }
  if (edges.includes('t')) {
    const bottom = start.top + start.height;
    top = Math.max(0, Math.min(bottom - min.height, start.top + dy));
    height = bottom - top;
  }
  return { left, top, width, height };
}

const stack = [];
const windows = new WeakMap();
export function windowOf(el) { return el ? windows.get(el) || null : null; }
function restack() { stack.forEach((w, i) => { w.style.zIndex = `calc(max(var(--window-z, 26), var(--window-floor, 0)) + ${i})`; }); }
function uiZoom() {
  if (typeof document === 'undefined') return 1;
  const z = parseFloat(document.documentElement?.style?.zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}
export function overBar(top) {
  const bar = typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('header.chrome')?.getBoundingClientRect?.() : null;
  return !!bar && bar.height > 0 && top < bar.bottom / uiZoom();
}
function raise(el) {
  if (stack.at(-1) === el) return;
  stack.splice(stack.indexOf(el), 1);
  stack.push(el);
  restack();
}

let trayEl = null;
const trayed = new Map();
function tray() {
  if (trayEl) return trayEl;
  trayEl = document.createElement('div');
  trayEl.className = 'window-tray';
  trayEl.hidden = true;
  trayEl.innerHTML = '<div class="window-tray-menu" role="menu" hidden></div><button type="button" class="has-caret window-tray-button" aria-haspopup="menu" aria-expanded="false" title="Windows you put away"><span class="window-tray-label"></span><span class="caret"></span></button>';
  document.body.append(trayEl);
  const button = trayEl.querySelector('button'), menu = trayEl.querySelector('.window-tray-menu');
  const show = open => { menu.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
  button.onclick = () => show(menu.hidden);
  document.addEventListener('pointerdown', e => { if (!trayEl.contains(e.target)) show(false); });
  trayEl.show = show;
  return trayEl;
}
function renderTray() {
  const el = tray(), menu = el.querySelector('.window-tray-menu');
  el.hidden = !trayed.size;
  el.querySelector('.window-tray-label').textContent = trayed.size === 1 ? [...trayed.values()][0].label : `${trayed.size} windows`;
  menu.replaceChildren(...[...trayed.entries()].map(([, item]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = item.label;
    b.onclick = () => { el.show(false); item.restore(); };
    return b;
  }));
  if (!trayed.size) el.show(false);
}
export function trayPut(el, label, restore) {
  trayed.set(el, { label, restore: () => { trayed.delete(el); renderTray(); restore(); } });
  renderTray();
}
export function trayDrop(el) { if (trayed.delete(el)) renderTray(); }

export function floatingWindow(el, { key, head, close, label, compact = null, enabled = () => true, minWidth = 280, minHeight = 200, scroll = false, buttonClass = '', screen = null }) {
  const doc = el?.ownerDocument || document;
  key = `${key}:screen`;
  const fixed = () => getComputedStyle(el).position === 'fixed';
  const area = () => {
    const z = uiZoom();
    if (fixed()) return screen?.() || { left: 0, top: 0, width: Math.round(innerWidth / z), height: Math.round(innerHeight / z) };
    const r = (el.offsetParent || document.body).getBoundingClientRect();
    return { left: r.left / z, top: r.top / z, width: r.width / z, height: r.height / z };
  };
  const min = { width: minWidth, height: minHeight };
  const isCompact = () => !!compact && el.classList.contains(compact.cls);
  let large = false, beforeLarge = null;
  function drawn() {
    const z = uiZoom(), r = el.getBoundingClientRect(), a = area();
    return { left: r.left / z - a.left, top: r.top / z - a.top, width: r.width / z, height: r.height / z };
  }
  let pushed = false, want = null;
  function current() { return pushed && want ? { ...want } : drawn(); }
  function apply(rect, save = false) {
    const a = area(), c = clampRect(rect, a, isCompact() ? { width: min.width, height: 0 } : min, GRAB);
    const off = fixed() ? a : { left: 0, top: 0 };
    const v = shownRect(c, a);
    pushed = v.left !== c.left || v.top !== c.top || v.width !== c.width || (!isCompact() && v.height !== c.height);
    want = pushed ? c : null;
    el.classList.toggle('pushed', pushed);
    el.classList.toggle('tucked', c.top < 0 && !isCompact());
    Object.assign(el.style, { left: `${off.left + v.left}px`, top: `${off.top + v.top}px`, width: `${v.width}px`, right: 'auto', bottom: 'auto', margin: '0' });
    el.classList.toggle('over-bar', fixed() && overBar(off.top + v.top));
    if (!isCompact()) el.style.height = `${v.height}px`;
    if (save) {
      if (large) {
        large = false;
        beforeLarge = null;
        el.classList.remove('window-large');
        expandIcon?.();
      }
      const keep = { left: c.left, top: c.top, width: c.width, height: isCompact() ? saved()?.height ?? c.height : c.height };
      try { localStorage.setItem(key, JSON.stringify(keep)); } catch {   }
    }
  }
  function fullRect() {
    const a = area();
    const rect = largeRect(a, { ratio: 1, min });
    if (!fixed()) return rect;
    const bar = typeof doc.getElementById === 'function'
      ? doc.getElementById('commandBar')
      : (typeof doc.querySelector === 'function' ? doc.querySelector('header.chrome.command-bar') : null);
    const r = bar?.getBoundingClientRect?.();
    const z = uiZoom();
    const barBottom = r && r.height > 0 ? Math.max(0, Math.round(r.bottom / z)) : 0;
    const insetTop = barBottom - a.top;
    if (insetTop > 0 && insetTop < a.height) {
      return { left: 0, top: insetTop, width: a.width, height: Math.max(Math.min(min.height, a.height - insetTop), a.height - insetTop) };
    }
    return rect;
  }
  const saved = () => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
  const visible = () => enabled() && !el.hidden && (el.tagName !== 'DIALOG' || el.open) && !el.classList.contains('in-tray');
  function place() {
    if (!visible()) return;
    if (large) {
      if (!el.classList.contains('screen-window')) el.classList.add('screen-window');
      apply(fullRect(), false);
      return;
    }
    const s = saved();
    if (!el.classList.contains('screen-window')) {
      const r = el.getBoundingClientRect(), stretched = getComputedStyle(el).bottom !== 'auto' && getComputedStyle(el).top !== 'auto';
      el.classList.add('screen-window');
      if (!s) {
        const z = uiZoom(), a = area();
        const w = r.width / z, h = r.height / z;
        const center = el.classList.contains('float-dialog');
        const left = center ? Math.max(0, Math.round((a.width - w) / 2)) : r.left / z - a.left;
        const top = center ? Math.max(0, Math.round((a.height - h) / 2)) : r.top / z - a.top;
        apply({ left, top, width: w, height: h });
        if (!stretched && !isCompact()) el.style.height = '';
        return;
      }
    }
    if (s) apply(s);
    else if (!isCompact()) {
      const style = getComputedStyle(el), stretched = style.top !== 'auto' && style.bottom !== 'auto';
      const c = clampRect(current(), area(), min, GRAB);
      Object.assign(el.style, { left: `${c.left}px`, top: `${c.top}px`, width: `${c.width}px`, right: 'auto', bottom: 'auto', margin: '0' });
      if (stretched) el.style.height = `${c.height}px`;
    }
  }

  if (scroll) {
    const body = doc.createElement('div');
    body.className = 'panel-body';
    body.append(...[...el.childNodes].filter(n => n !== head));
    el.append(body);
    el.classList.add('has-body');
  }

  const away = doc.createElement('button');
  away.type = 'button'; away.className = `icon-button window-away ${buttonClass}`.trim();
  away.title = 'Put away (bring it back from the tray at the bottom left)'; away.setAttribute('aria-label', `Put ${label} away`);
  away.append(icon('minimize'));
  away.onclick = () => putAway();
  let size = compact?.button;
  if (compact && !size) {
    size = doc.createElement('button');
    size.type = 'button'; size.className = `icon-button ${buttonClass}`.trim();
    size.onclick = () => el.classList.toggle(compact.cls);
  }
  const sizeIcon = () => {
    if (!size) return;
    const small = isCompact();
    size.replaceChildren(icon(small ? 'maximize' : 'restore'));
    size.title = small ? 'Make it large' : 'Make it small';
    size.setAttribute('aria-label', size.title);
    size.classList.add('icon-button', 'window-size');
  };
  const expandBtn = doc.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = `icon-button window-expand ${buttonClass}`.trim();
  const makeDiagonalIcon = (inward) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = typeof doc.createElementNS === 'function' ? doc.createElementNS(ns, 'svg') : doc.createElement('svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const p = typeof doc.createElementNS === 'function' ? doc.createElementNS(ns, 'path') : doc.createElement('path');
    p.setAttribute('d', inward
      ? 'M9.5 6.5L13.5 2.5M9.5 3.5V6.5H12.5M6.5 9.5L2.5 13.5M6.5 12.5V9.5H3.5'
      : 'M9.5 2.5H13.5V6.5M13.5 2.5L9 7M6.5 13.5H2.5V9.5M2.5 13.5L7 9');
    svg.append(p);
    return svg;
  };
  const expandIcon = () => {
    expandBtn.replaceChildren(makeDiagonalIcon(large));
    const t = large ? 'Restore window size' : 'Fill viewport';
    expandBtn.title = t;
    expandBtn.setAttribute('aria-label', t);
    expandBtn.setAttribute('aria-pressed', String(large));
  };
  expandBtn.onclick = () => setLarge(!large);
  close.before(expandBtn, away);
  if (size) away.after(size);
  sizeIcon();
  expandIcon();

  function putAway() {
    el.classList.add('in-tray');
    trayed.set(el, { label, restore: () => { el.classList.remove('in-tray'); trayed.delete(el); renderTray(); place(); } });
    renderTray();
  }

  stack.push(el);
  restack();
  el.addEventListener('pointerdown', () => raise(el), true);

  head.addEventListener('pointerdown', down => {
    if (!enabled() || down.button !== 0 || !down.buttons || down.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) return;
    const start = current(), x = down.clientX, y = down.clientY;
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      removeEventListener('blur', up);
      apply(current(), true);
      el.classList.remove('dragging');
    };
    const move = e => {
      if (e.pointerId !== down.pointerId) return;
      if (!e.buttons) return up();
      const z = uiZoom();
      apply({ ...start, left: start.left + (e.clientX - x) / z, top: start.top + (e.clientY - y) / z });
    };
    el.classList.add('dragging');
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up);
    down.preventDefault();
  });
  head.classList.add('window-head');
  head.addEventListener('dblclick', e => {
    if (!enabled() || !visible() || e.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) return;
    setLarge(!large);
  });

  el.addEventListener('pointerdown', down => {
    const mod = down.ctrlKey || down.metaKey, moving = mod && down.button === 0, sizing = mod && down.button === 2;
    if (!enabled() || down.altKey || !(moving || sizing) || !down.buttons || !visible()) return;
    if (down.target.closest('input, textarea, select, [contenteditable="true"], .panel-grip')) return;
    const start = moving ? current() : drawn(), a = area(), r = el.getBoundingClientRect();
    let edges = (down.clientX < r.left + r.width / 2 ? 'l' : 'r') + (down.clientY < r.top + r.height / 2 ? 't' : 'b');
    if (isCompact()) edges = edges.replace(/[tb]/, '');
    down.preventDefault();
    down.stopPropagation();
    el.setPointerCapture(down.pointerId);
    const cls = moving ? 'dragging' : 'resizing';
    el.classList.add(cls);
    const up = e => {
      if (e?.pointerId !== undefined && e.pointerId !== down.pointerId) return;
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      el.classList.remove(cls);
      apply(current(), true);
      const swallow = c => { c.stopPropagation(); c.preventDefault(); };
      el.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => el.removeEventListener('click', swallow, { capture: true }), 0);
    };
    const move = e => {
      if (e.pointerId !== down.pointerId) return;
      if (!e.buttons) return up(e);
      const z = uiZoom();
      const dx = (e.clientX - down.clientX) / z, dy = (e.clientY - down.clientY) / z;
      apply(moving ? { ...start, left: start.left + dx, top: start.top + dy } : resizeRect(start, dx, dy, edges, min, a));
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }, true);

  el.addEventListener('contextmenu', e => {
    if ((e.ctrlKey || e.metaKey) && !e.target.closest('input, textarea, select, [contenteditable="true"], .panel-grip')) e.preventDefault();
  }, true);

  for (const [name, edges] of Object.entries(EDGES)) {
    const grip = doc.createElement('div');
    grip.className = `panel-grip grip-${name}`;
    grip.setAttribute('aria-hidden', 'true');
    el.append(grip);
    grip.onpointerdown = down => {
      if (!enabled() || !down.buttons || isCompact() && /[tb]/.test(edges)) return;
      down.preventDefault();
      grip.setPointerCapture(down.pointerId);
      const start = drawn(), a = area();
      const finish = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; apply(current(), true); };
      grip.onpointermove = e => {
        if (e.pointerId !== down.pointerId) return;
        if (!e.buttons) return finish();
        const z = uiZoom();
        apply(resizeRect(start, (e.clientX - down.clientX) / z, (e.clientY - down.clientY) / z, edges, min, a));
      };
      grip.onpointerup = grip.onpointercancel = finish;
    };
  }

  function restoreFromLarge() {
    large = false;
    el.classList.remove('window-large');
    expandIcon();
    const restore = saved() || beforeLarge;
    beforeLarge = null;
    if (restore) apply(restore);
    else {
      Object.assign(el.style, { left: '', top: '', width: '', height: '', right: '', bottom: '', margin: '' });
      el.classList.remove('screen-window');
    }
    return restore;
  }

  function setLarge(on = true) {
    const next = !!on;
    if (next === large) {
      if (next && visible()) {
        if (!el.classList.contains('screen-window')) el.classList.add('screen-window');
        apply(fullRect(), false);
        raise(el);
      }
      return;
    }
    if (next) {
      if (!beforeLarge) beforeLarge = saved() || (el.classList.contains('screen-window') && visible() ? current() : null);
      large = true;
      el.classList.add('window-large');
      expandIcon();
      if (compact && el.classList.contains(compact.cls)) {
        el.classList.remove(compact.cls);
        sizeIcon();
      }
      if (el.classList.contains('in-tray')) el.classList.remove('in-tray');
      if (trayed.delete(el)) renderTray();
      if (visible()) {
        if (!el.classList.contains('screen-window')) el.classList.add('screen-window');
        apply(fullRect(), false);
        raise(el);
      }
      return;
    }
    const restored = restoreFromLarge();
    if (visible() && !restored) place();
  }

  function openLarge() {
    if (el.tagName === 'DIALOG') {
      if (!el.open) el.showModal?.();
    } else if (el.hidden) {
      el.hidden = false;
    }
    setLarge(true);
  }

  function toggleLarge() {
    setLarge(!large);
    return large;
  }

  let wasShown = visible(), wasCompact = isCompact();
  new MutationObserver(() => {
    const closed = el.hidden || (el.tagName === 'DIALOG' && !el.open) || !enabled();
    if (closed && el.classList.contains('in-tray')) el.classList.remove('in-tray');
    if (closed && large) restoreFromLarge();
    if ((closed || !el.classList.contains('in-tray')) && trayed.delete(el)) renderTray();
    const shown = visible(), small = isCompact();
    if (shown && !wasShown) raise(el);
    if (shown && (!wasShown || (wasCompact && !small))) place();
    if (small !== wasCompact) sizeIcon();
    wasShown = shown; wasCompact = small;
  }).observe(el, { attributes: true, attributeFilter: ['hidden', 'open', 'class'] });
  addEventListener('resize', () => {
    if (!visible()) return;
    if (large) apply(fullRect(), false);
    else if (el.style.left) apply(current());
  });
  let fitting = 0;
  function fit() {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(() => {
      if (!visible() || isCompact()) return;
      const scroll = [...el.querySelectorAll('*')].filter(n => n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1);
      const extra = scroll.filter(n => !scroll.some(m => m !== n && n.contains(m))).reduce((s, n) => s + n.scrollHeight - n.clientHeight, 0);
      const r = current(), a = area();
      if (extra) apply({ ...r, height: r.height + extra });
      else if (r.top + r.height > a.height + 1) apply(r);
    });
  }
  place();
  const api = { place, putAway, fit, setLarge, openLarge, toggleLarge, get large() { return large; } };
  windows.set(el, api);
  return api;
}

function slugKey(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'dialog';
}

function directChildren(el) {
  return [...(el?.children || [])];
}

function findHeadingForDialog(dlg, doc) {
  const labelledBy = dlg.getAttribute?.('aria-labelledby');
  const byId = labelledBy && typeof doc?.getElementById === 'function' ? doc.getElementById(labelledBy) : null;
  const kids = directChildren(dlg);

  const directHeading = kids.find(c => /^(H2|H3)$/.test(c.tagName || ''));
  if (directHeading) return { move: directHeading, hideContainer: null, delegatedClose: null };

  const form = kids.find(c => (c.tagName || '') === 'FORM');
  if (form) {
    const first = directChildren(form)[0];
    if (first && /^(H2|H3)$/.test(first.tagName || '')) {
      return { move: first, hideContainer: null, delegatedClose: null };
    }
  }

  const examHead = kids.find(c => c.classList?.contains('exam-dlg-head'));
  if (examHead) {
    const h = directChildren(examHead).find(c => /^(H2|H3)$/.test(c.tagName || ''));
    const closeBtn = examHead.querySelector?.('.dlg-close, button[aria-label*="Close" i]') || null;
    if (h) return { move: h, hideContainer: examHead, delegatedClose: closeBtn };
  }

  const exportHead = kids.find(c => c.classList?.contains('export-head'));
  if (exportHead) {
    const h = directChildren(exportHead).find(c => /^(H2|H3)$/.test(c.tagName || ''));
    if (h) return { move: h, hideContainer: null, delegatedClose: null };
  }

  const fallbackText = (byId?.textContent || dlg.querySelector?.('h2, h3')?.textContent || dlg.getAttribute?.('aria-label') || dlg.id || 'Dialog').trim() || 'Dialog';
  return { move: null, hideContainer: null, delegatedClose: null, fallbackText };
}

function makeCloseButton(doc, dlg, delegatedClose = null) {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'icon-button float-close';
  btn.setAttribute('aria-label', 'Close');
  btn.title = 'Close';
  btn.textContent = '×';
  btn.addEventListener('click', () => {
    if (delegatedClose) {
      delegatedClose.click?.();
      if (dlg.open) dlg.close?.();
      return;
    }
    const win = doc.defaultView || globalThis;
    const cancel = typeof win.Event === 'function' ? new win.Event('cancel', { cancelable: true }) : null;
    if (!cancel || typeof dlg.dispatchEvent !== 'function' || dlg.dispatchEvent(cancel)) {
      dlg.close?.();
    }
  });
  return btn;
}

export function ensureFloatingDialog(dlg, opts = {}) {
  if (!dlg) return null;
  if (dlg.dataset?.modal === 'native' || dlg.getAttribute?.('data-modal') === 'native') return null;

  const existing = windowOf(dlg) || dlg.__ncFloatWindow;
  if (existing) return existing;

  const doc = opts.doc || dlg.ownerDocument || globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') return null;

  const hadHead = directChildren(dlg).find(c => c.classList?.contains('float-head')) || dlg.querySelector?.('.float-head') || null;
  const hadWindowAttr = dlg.dataset?.window !== undefined || dlg.hasAttribute?.('data-window');

  if (dlg.dataset) {
    if (dlg.dataset.window === undefined) dlg.dataset.window = '';
  } else {
    dlg.setAttribute?.('data-window', '');
  }
  dlg.classList?.add('float-dialog', 'floating');
  if (!hadHead && !hadWindowAttr) dlg.classList?.add('auto-float-dialog');

  let head = hadHead;
  let close = null;
  let label = String(opts.label || '').trim();

  if (head) {
    close = head.querySelector?.('.float-close, .dlg-close, [data-float-close], button[aria-label*="Close" i]')
      || directChildren(head).filter(c => (c.tagName || '') === 'BUTTON').at(-1)
      || null;
    if (!close) {
      close = makeCloseButton(doc, dlg);
      head.append(close);
    }
    if (!label) {
      label = (head.querySelector?.('h2, h3')?.textContent || dlg.getAttribute?.('aria-label') || dlg.id || 'Dialog').trim() || 'Dialog';
    }
  } else {
    head = doc.createElement('div');
    head.className = 'float-head auto-float-head';
    const found = findHeadingForDialog(dlg, doc);
    if (found.move) {
      head.append(found.move);
      if (found.hideContainer) found.hideContainer.hidden = true;
      if (!label) label = (found.move.textContent || dlg.getAttribute?.('aria-label') || dlg.id || 'Dialog').trim() || 'Dialog';
    } else {
      const h2 = doc.createElement('h2');
      h2.className = 'auto-float-title';
      h2.textContent = label || found.fallbackText || 'Dialog';
      head.append(h2);
      if (!label) label = h2.textContent;
    }
    close = makeCloseButton(doc, dlg, found.delegatedClose);
    head.append(close);
    if (typeof dlg.prepend === 'function') dlg.prepend(head);
    else if (typeof dlg.insertBefore === 'function') dlg.insertBefore(head, dlg.firstChild || null);
    else dlg.append?.(head);
  }

  const key = opts.key || (dlg.id ? `notecomplete-dlg-${dlg.id}` : `notecomplete-dlg-${slugKey(label)}`);
  const register = opts.register || floatingWindow;
  const api = register(dlg, {
    screen: opts.screen || null,
    key,
    head,
    close,
    label,
    compact: opts.compact === undefined ? { cls: 'minimized' } : opts.compact,
    minWidth: opts.minWidth ?? 300,
    minHeight: opts.minHeight ?? 180,
    scroll: opts.scroll !== false,
  });
  dlg.__ncFloatWindow = api;
  return api;
}
