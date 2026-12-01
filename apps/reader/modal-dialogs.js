
const TABS = ['tabStrip', 'tabCount', 'tabMenu'];
const FULL = '.chart-dialog, .uml-dialog';
const BAR = 'commandBar';

export function installModalDialogs({ doc = globalThis.document } = {}) {
  const win = doc?.defaultView;
  const proto = win?.HTMLDialogElement?.prototype;
  if (!proto || proto.showModal.ncModal) return null;
  const nativeShow = proto.showModal, nativeClose = proto.close;
  const stack = [];
  let made = [];
  let watcher = null;

  function measureTop() {
    const full = stack[stack.length - 1]?.matches?.(FULL);
    const bar = (full || doc.body.classList.contains('has-tabs')) && doc.getElementById(BAR);
    const top = bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
    const root = doc.documentElement.style, was = root.getPropertyValue('--modal-top') || '0px';
    if (was !== `${top}px`) root.setProperty('--modal-top', `${top}px`);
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
    if (this.dataset.modal === 'native') return nativeShow.call(this);
    if (this.dataset.window !== undefined) { if (!this.open) this.show(); return; }
    if (this.open) return;
    if (doc.body.lastElementChild !== this) doc.body.append(this);
    stack.push(this);
    this.classList.add('nc-modal');
    this.style.zIndex = String(1000 + stack.length);
    measureTop();
    this.show();
    apply();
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
    const top = stack[stack.length - 1];
    if (e.key !== 'Escape' || !top || e.isComposing) return;
    setTimeout(() => {
      if (e.defaultPrevented || stack[stack.length - 1] !== top || !top.open) return;
      const cancel = new win.Event('cancel', { cancelable: true });
      if (top.dispatchEvent(cancel)) top.close();
    }, 0);
  }, true);
  win.addEventListener('resize', () => stack.length && measureTop());
  return { open: () => [...stack] };
}
