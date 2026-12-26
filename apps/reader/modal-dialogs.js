
import { ensureFloatingDialog } from './floating.js';

export { ensureFloatingDialog };

const TABS = ['tabStrip', 'tabCount', 'tabMenu'];
const FULL = '.chart-dialog, .uml-dialog';
const BAR = 'commandBar';

export function isTouchKeyboardHost(nav = globalThis.navigator) {
  return Boolean(
    /iP(hone|ad|od)/.test(nav?.userAgent || '') ||
    (nav?.platform === 'MacIntel' && (nav?.maxTouchPoints || 0) > 1)
  );
}

export function installModalDialogs({ doc = globalThis.document, floating = true, floatingOptions = null } = {}) {
  const win = doc?.defaultView;
  const proto = win?.HTMLDialogElement?.prototype;
  if (!proto || proto.showModal.ncModal) return null;
  const nativeShow = proto.showModal, nativeClose = proto.close;
  const stack = [];
  let made = [];
  let watcher = null;

  function syncVisualViewport() {
    const root = doc.documentElement?.style;
    if (!root || !win) return;
    const vv = win.visualViewport;
    if (!vv) {
      root.removeProperty('--vv-top');
      root.removeProperty('--vv-h');
      root.removeProperty('--kb-inset');
      doc.body?.classList.remove('kb-open');
      return;
    }
    const top = Math.max(0, Math.round(vv.offsetTop || 0));
    const h = Math.max(160, Math.round(vv.height || win.innerHeight || 0));
    const kb = Math.max(0, Math.round((win.innerHeight || h) - h - top));
    const open = kb > 80;
    root.setProperty('--vv-top', open ? `${top}px` : '0px');
    root.setProperty('--vv-h', `${h}px`);
    root.setProperty('--kb-inset', open ? `${kb}px` : '0px');
    doc.body?.classList.toggle('kb-open', open);
    if (open) {
      const active = doc.activeElement;
      if (active && active.closest?.('dialog[open]')) {
        try { active.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } catch {}
      }
    }
  }

  function measureTop() {
    const full = stack[stack.length - 1]?.matches?.(FULL);
    const bar = (full || doc.body.classList.contains('has-tabs')) && doc.getElementById(BAR);
    const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
    const root = doc.documentElement.style, was = root.getPropertyValue('--modal-top') || '0px';
    if (was !== `${top}px`) root.setProperty('--modal-top', `${top}px`);
    syncVisualViewport();
  }
  function release() {
    for (const el of made) el.inert = false;
    made = [];
  }
  function apply() {
    release();
    const top = stack[stack.length - 1];
    const full = !!top?.matches?.(FULL);
    doc.body.classList.toggle('nc-full-editor', full);
    if (!top) return;
    measureTop();
    const keep = [top, ...[...TABS, ...(full ? [BAR] : [])].map((id) => doc.getElementById(id)).filter(Boolean)];
    const path = new Set();
    for (const el of keep) for (let n = el; n && n !== doc.documentElement; n = n.parentElement) path.add(n);
    for (const n of path) {
      if (keep.includes(n)) continue;
      for (const child of n.children) {
        if (path.has(child) || child.inert || /^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(child.tagName)) continue;
        if (n === doc.body && child.compareDocumentPosition(top) & win.Node.DOCUMENT_POSITION_PRECEDING && !(child instanceof win.HTMLDialogElement)) continue;
        child.inert = true;
        made.push(child);
      }
    }
  }
  function forget(dialog) {
    const at = stack.indexOf(dialog);
    if (at < 0) return;
    stack.splice(at, 1);
    dialog.classList.remove('nc-modal');
    dialog.style.removeProperty('z-index');
    if (!stack.length) { watcher?.disconnect(); watcher = null; }
    apply();
  }
  function prune() {
    for (const d of [...stack]) if (!d.open || !d.isConnected) forget(d);
  }

  proto.showModal = function showModal() {
    if (this.dataset?.modal === 'native') {
      syncVisualViewport();
      return nativeShow.call(this);
    }
    if (floating && this.dataset?.window === undefined) {
      const extra = typeof floatingOptions === 'function' ? floatingOptions(this) : floatingOptions;
      ensureFloatingDialog(this, { doc, ...(extra || {}) });
    }
    if (this.dataset?.window !== undefined) {
      if (doc.body && this.parentElement && this.parentElement !== doc.body && typeof doc.body.append === 'function') {
        doc.body.append(this);
      }
      syncVisualViewport();
      if (!this.open) this.show();
      return;
    }
    if (this.open) return;
    if (doc.body.lastElementChild !== this) doc.body.append(this);
    stack.push(this);
    this.classList.add('nc-modal');
    this.style.zIndex = String(1000 + stack.length);
    measureTop();
    this.show();
    apply();
    if (isTouchKeyboardHost(win.navigator)) {
      const focused = doc.activeElement;
      if (focused && this.contains(focused) && focused.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea')) {
        focused.blur();
      }
    }
    this.addEventListener('close', () => forget(this), { once: true });
    if (!watcher) {
      watcher = new win.MutationObserver(prune);
      watcher.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    }
  };
  proto.showModal.ncModal = true;
  proto.close = function close(...args) {
    nativeClose.apply(this, args);
    forget(this);
  };

  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    const top = stack[stack.length - 1];
    if (top) {
      setTimeout(() => {
        if (e.defaultPrevented || stack[stack.length - 1] !== top || !top.open) return;
        const cancel = new win.Event('cancel', { cancelable: true });
        if (top.dispatchEvent(cancel)) top.close();
      }, 0);
      return;
    }
    const openFloat = e.target?.closest?.('dialog[data-window][open]:not(.in-tray)')
      || (typeof doc.querySelectorAll === 'function'
        ? [...doc.querySelectorAll('dialog[data-window][open]:not(.in-tray)')]
          .sort((a, b) => (parseFloat(win.getComputedStyle?.(a)?.zIndex) || 0) - (parseFloat(win.getComputedStyle?.(b)?.zIndex) || 0))
          .at(-1)
        : null);
    if (!openFloat) return;
    setTimeout(() => {
      if (e.defaultPrevented || !openFloat.open) return;
      const cancel = new win.Event('cancel', { cancelable: true });
      if (openFloat.dispatchEvent(cancel)) openFloat.close();
    }, 0);
  }, true);
  doc.addEventListener('focusin', (e) => {
    const target = e.target;
    if (!target?.closest?.('dialog[open]')) return;
    syncVisualViewport();
    if (doc.body?.classList.contains('kb-open')) {
      setTimeout(() => { try { target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } catch {} }, 60);
    }
  });
  win.addEventListener('resize', () => {
    syncVisualViewport();
    if (stack.length) measureTop();
  });
  win.visualViewport?.addEventListener('resize', () => {
    syncVisualViewport();
    if (stack.length) measureTop();
  });
  win.visualViewport?.addEventListener('scroll', syncVisualViewport);
  syncVisualViewport();
  return { open: () => [...stack], syncVisualViewport };
}
