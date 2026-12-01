import { quickMenu } from './quick-menu.js';

function ensureStyles() {
  if ([...document.styleSheets].some((s) => /\/(style|quick-menu)\.css$/.test(s.href || '')) || document.querySelector('link[data-quick-css]')) return;
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./quick-menu.css', import.meta.url).href });
  link.dataset.quickCss = '';
  document.head.append(link);
}

export function editorQuickMenu(root, { entries, onReorder }) {
  ensureStyles();
  let x = innerWidth / 2, y = innerHeight / 2, openedAt = 0;
  const quick = quickMenu({ inner: entries, outer: () => ({}), onReorder: (section, keys) => section === 'inner' && onReorder(keys) });
  const typing = (t) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t?.isContentEditable;
  const follow = (e) => { x = e.clientX; y = e.clientY; };
  const ours = (t) => quick.isOpen || (root.isConnected && t instanceof Node && (root.contains(t) || t.contains(root)));
  const down = (e) => {
    if (!ours(e.target)) return;
    if (quick.isOpen && quick.key(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'S' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !typing(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      if (quick.isOpen) return quick.close();
      const r = root.getBoundingClientRect();
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      quick.open(inside ? x : r.left + r.width / 2, inside ? y : r.top + r.height / 2);
      openedAt = Date.now();
    }
  };
  const up = (e) => { if (e.key.toLowerCase() === 's' && quick.isOpen && Date.now() - openedAt > 150) quick.release(); };
  root.addEventListener('pointermove', follow, true);
  document.addEventListener('keydown', down, true);
  addEventListener('keyup', up, true);
  return {
    quick,
    destroy() {
      quick.close();
      root.removeEventListener('pointermove', follow, true);
      document.removeEventListener('keydown', down, true);
      removeEventListener('keyup', up, true);
    },
  };
}
