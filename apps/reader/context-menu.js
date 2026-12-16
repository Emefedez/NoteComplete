import { icon } from './icons.js';

let open = null;

export function closeContextMenu() {
  if (!open) return;
  const { el, state, cleanup, onClose } = open;
  open = null;
  if (state) {
    state.__closed = true;
    for (const id of state.__timers || []) clearTimeout(id);
  }
  cleanup();
  for (const sub of el.__subs || []) sub.remove();
  el.remove();
  onClose?.();
}

function panel(list, title, root, depth) {
  const el = document.createElement('div');
  el.className = depth ? 'context-menu context-submenu' : 'context-menu';
  el.setAttribute('role', 'menu');
  if (title) {
    const head = document.createElement('div');
    head.className = 'context-menu-title';
    head.textContent = title;
    el.append(head);
  }
  let timer = 0;
  const button = (entry, half = false, opensLeft = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    if (entry.danger) b.classList.add('danger');
    b.disabled = !!entry.disabled;
    const lead = entry.swatch ? Object.assign(document.createElement('i'), { className: 'context-swatch' })
      : entry.iconEl ? entry.iconEl.cloneNode(true) : icon(entry.icon || 'note');
    if (entry.iconEl) lead.classList.add('context-glyph');
    if (entry.swatch) lead.style.background = entry.swatch;
    if (entry.checked) { b.classList.add('checked'); b.setAttribute('aria-checked', 'true'); }
    b.append(lead, Object.assign(document.createElement('span'), { textContent: (half && entry.short) || entry.label }));
    if (half && entry.short) b.title = entry.label;
    if (entry.key) b.append(Object.assign(document.createElement('kbd'), { textContent: entry.key }));
    const sub = entry.submenu;
    if (sub) {
      b.classList.add('has-submenu');
      b.setAttribute('aria-haspopup', 'menu');
      const chev = icon('arrowRight');
      chev.classList.add('context-chevron');
      b.append(chev);
      b.classList.toggle('opens-left', opensLeft);
    }
    const showSub = () => {
      const items = (typeof sub === 'function' ? sub() : sub || []).filter(Boolean);
      openSub(root, b.closest('.context-menu') || el, b, items, entry.subtitle || '', depth + 1);
    };
    b.onclick = (event) => {
      event.stopPropagation();
      if (sub && !entry.run) { showSub(); return; }
      closeContextMenu();
      entry.run?.();
    };
    b.addEventListener('pointerenter', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (root.__closed || !b.isConnected) return;
        if (sub) showSub();
        else closeSubs(root, depth + 1);
      }, sub ? 180 : 250);
      (root.__timers ||= new Set()).add(timer);
    });
    b.addEventListener('pointerleave', () => { clearTimeout(timer); root.__timers?.delete(timer); });
    b.addEventListener('keydown', (e) => {
      if (sub && e.key === (b.classList.contains('opens-left') ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); showSub(); root.__subs?.at(-1)?.querySelector('button:not(:disabled)')?.focus(); }
      else if (depth && e.key === (el.__owner?.classList.contains('opens-left') ? 'ArrowRight' : 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); const owner = el.__owner; closeSubs(root, depth); owner?.focus(); }
    });
    return b;
  };
  list.forEach((entry, i) => {
    if (entry === '-') {
      if (i && list[i - 1] !== '-' && i < list.length - 1) el.append(document.createElement('hr'));
      return;
    }
    const halves = entry.pair?.filter(Boolean);
    if (halves?.length === 2) {
      const row = document.createElement('div');
      row.className = 'context-pair';
      row.append(button(halves[0], true, true), button(halves[1], true));
      el.append(row);
    } else el.append(button(halves?.[0] || entry));
  });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); });
  return el;
}

function uiZoom() {
  const z = parseFloat(document.documentElement.style.zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}
function place(el, x, y, flipX = null, leftFirst = false) {
  const z = uiZoom();
  const vw = innerWidth / z, vh = innerHeight / z, m = 8;
  el.style.maxHeight = '';
  el.style.overflowY = '';
  let r = el.getBoundingClientRect();
  const maxH = Math.max(120, vh - m * 2);
  if (r.height / z > maxH) { el.style.maxHeight = `${maxH}px`; el.style.overflowY = 'auto'; r = el.getBoundingClientRect(); }
  const rw = r.width / z, rh = r.height / z;
  const px = x / z, py = y / z, fx = flipX == null ? null : flipX / z;
  const rawLeft = leftFirst && fx != null
    ? (fx - rw >= m ? fx - rw : px)
    : px + rw + m > vw ? (fx ?? px) - rw : px;
  const rawTop = py + rh + m > vh ? vh - rh - m : py;
  const left = Math.max(m, Math.min(vw - rw - m, rawLeft));
  const top = Math.max(m, Math.min(vh - rh - m, rawTop));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

function closeSubs(root, depth) {
  const subs = root.__subs || [];
  while (subs.length >= depth) { const s = subs.pop(); s.__owner?.setAttribute('aria-expanded', 'false'); s.remove(); }
}

function openSub(root, parent, button, items, title, depth) {
  if (root.__closed || !parent?.isConnected || !button?.isConnected) return;
  const r = button.getBoundingClientRect();
  if (!r.width && !r.height) return;
  if (root.__subs?.[depth - 1]?.__owner === button) return;
  closeSubs(root, depth);
  if (!items.some((e) => e !== '-')) return;
  const el = panel(items, title, root, depth);
  el.__owner = button;
  button.setAttribute('aria-expanded', 'true');
  (root.__host || document.body).append(el);
  const pair = button.parentElement?.classList.contains('context-pair') ? button.parentElement : null;
  if (pair) {
    const menu = parent.getBoundingClientRect();
    const left = pair.firstElementChild === button;
    place(el, menu.right - 2, r.top - 5, menu.left + 2, left);
  } else place(el, r.right - 2, r.top - 5, r.left + 2);
  button.classList.toggle('opens-left', el.getBoundingClientRect().right <= r.left + 4);
  (root.__subs ||= []).push(el);
  root.__onSub?.(el);
}

export const openMenu = () => open?.el || null;
export function extendContextMenu(el, entries) {
  const list = entries.filter(Boolean);
  if (!open || open.el !== el || !list.some((e) => e !== '-')) return false;
  const extra = panel(list, '', open.state, 0);
  for (const b of extra.querySelectorAll(':scope > button')) b.classList.add('context-added');
  el.append(document.createElement('hr'), ...extra.childNodes);
  const z = uiZoom(), top = el.getBoundingClientRect().top / z, room = innerHeight / z - top - 8;
  if (el.getBoundingClientRect().height / z > room) { el.style.maxHeight = `${Math.max(120, room)}px`; el.style.overflowY = 'auto'; }
  return true;
}

export function openContextMenu(x, y, entries, { title = '', host = null, onClose = null, onSub = null } = {}) {
  closeContextMenu();
  const list = entries.filter(Boolean);
  if (!list.some((e) => e !== '-')) return null;
  const state = { __host: host || document.body, __subs: [], __timers: new Set(), __closed: false, __onSub: onSub };
  const el = panel(list, title, state, 0);
  el.__subs = state.__subs;
  state.__host.append(el);
  place(el, x, y);
  const inside = (t) => el.contains(t) || el.__subs.some((s) => s.contains(t));
  const away = (e) => { if (!inside(e.target)) closeContextMenu(); };
  const keys = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (state.__subs.length) { const owner = state.__subs.at(-1).__owner; closeSubs(state, state.__subs.length); owner?.focus(); return; }
      closeContextMenu();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const box = [el, ...el.__subs].find((m) => m.contains(document.activeElement)) || el;
    const items = [...box.querySelectorAll(':scope > button:not(:disabled)')];
    const at = items.indexOf(document.activeElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const gone = () => closeContextMenu();
  const wheel = (e) => { if (!inside(e.target)) gone(); };
  const timer = setTimeout(() => {
    document.addEventListener('pointerdown', away, true);
    addEventListener('wheel', wheel, { passive: true });
  }, 0);
  document.addEventListener('keydown', keys, true);
  addEventListener('resize', gone);
  addEventListener('blur', gone);
  open = {
    el,
    state,
    onClose,
    cleanup: () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', keys, true);
      removeEventListener('wheel', wheel);
      removeEventListener('resize', gone);
      removeEventListener('blur', gone);
    },
  };
  el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  return el;
}
