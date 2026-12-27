import { icon } from './icons.js';
import { floatingWindow, trayDrop } from './floating.js';

const KEY = 'notecomplete-page-menu';
const SCHEMA_VERSION = 2;
const LEGACY_PAGE_TAIL = ['-', 'insert-page', 'delete-page', '-', 'resize-page', 'page-bg'];
const PAGE_ACTION_IDS = new Set(['insert-page', 'delete-page', 'resize-page', 'page-size', 'writing-room', 'page-bg']);

export const PAGE_MENU_DEFAULT = [
  'prefab', 'shape', 'image', 'text', '-',
  'export', 'undo', '-',
  'insert-page', 'delete-page', '-',
  'resize-page', 'page-bg',
];

export function pageMenuOrder() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.v === SCHEMA_VERSION && Array.isArray(raw.order) && raw.order.every((id) => typeof id === 'string')) {
      return raw.order;
    }
    if (Array.isArray(raw) && raw.every((id) => typeof id === 'string')) {
      // Migrate v1 custom menus: preserve the user's custom entries and append the now-customizable page actions once.
      const hasAnyPageAction = raw.some((id) => PAGE_ACTION_IDS.has(id));
      return hasAnyPageAction ? raw : [...raw, ...LEGACY_PAGE_TAIL];
    }
  } catch {   }
  return [...PAGE_MENU_DEFAULT];
}

function save(order) {
  try {
    if (JSON.stringify(order) === JSON.stringify(PAGE_MENU_DEFAULT)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ v: SCHEMA_VERSION, order }));
  } catch {   }
}

const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};

export function customizePageMenu({ actions, prefabs }) {
  return new Promise((resolve) => {
    let order = pageMenuOrder();
    let dragIndex = -1;
    const describe = (id) => {
      if (id === '-') return { label: 'Divider', icon: 'minus' };
      if (id.startsWith('prefab:')) {
        const p = prefabs.find((q) => q.id === id.slice(7));
        return p ? { label: `Insert ${p.label}`, icon: p.icon || 'graph' } : null;
      }
      return actions.find((a) => a.id === id) || null;
    };
    const dialog = make('dialog', { className: 'ocr-dialog menu-config' });
    dialog.setAttribute('aria-label', 'Customize the page menu');
    const list = make('ul', { className: 'menu-config-list' });
    const add = make('select');
    add.setAttribute('aria-label', 'Entry to add');
    const addButton = make('button', { type: 'button', textContent: 'Add' });
    const close = make('button', { type: 'button', className: 'dlg-close', title: 'Close' }, icon('close'));
    close.setAttribute('aria-label', 'Close');
    const head = make('div', { className: 'float-head exam-dlg-head' }, make('h2', {}, icon('menu'), ' Page menu'), close);
    const reset = make('button', { type: 'button', textContent: 'Reset' });
    const cancel = make('button', { type: 'button', textContent: 'Cancel' });
    const done = make('button', { type: 'button', className: 'primary', textContent: 'Save' });
    const small = (name, title, onclick, disabled = false) => {
      const b = make('button', { type: 'button', title, onclick, disabled }, icon(name));
      b.setAttribute('aria-label', title);
      return b;
    };
    function render() {
      order = order.filter((id) => describe(id));
      list.replaceChildren(...order.map((id, i) => {
        const d = describe(id);
        const row = make('li', { className: id === '-' ? 'divider' : '', draggable: true },
          icon(d.icon || 'note'),
          make('span', { textContent: d.label }),
          small('arrowUp', 'Move up', () => { [order[i - 1], order[i]] = [order[i], order[i - 1]]; render(); list.children[i - 1]?.querySelector('button')?.focus(); }, i === 0),
          small('arrowDown', 'Move down', () => { [order[i + 1], order[i]] = [order[i], order[i + 1]]; render(); list.children[i + 1]?.querySelectorAll('button')[1]?.focus(); }, i === order.length - 1),
          small('close', 'Remove', () => { order.splice(i, 1); render(); }));
        row.dataset.id = id;
        row.addEventListener('dragstart', (e) => {
          dragIndex = i;
          row.classList.add('dragging');
          if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }
        });
        row.addEventListener('dragover', (e) => {
          if (dragIndex < 0 || dragIndex === i) return;
          e.preventDefault();
          row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          row.classList.remove('drag-over');
          if (dragIndex < 0 || dragIndex === i) return;
          const [moved] = order.splice(dragIndex, 1);
          order.splice(i, 0, moved);
          dragIndex = -1;
          render();
        });
        row.addEventListener('dragend', () => {
          dragIndex = -1;
          row.classList.remove('dragging');
          list.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
        });
        return row;
      }));
      const toolActions = actions.filter((a) => a.group !== 'page' && !order.includes(a.id)).map((a) => [a.id, a.label]);
      const pageActions = actions.filter((a) => a.group === 'page' && !order.includes(a.id)).map((a) => [a.id, a.label]);
      const groups = [
        ['Insert & tools', toolActions],
        ['Page actions', pageActions],
        ['Prefabs', prefabs.filter((p) => !order.includes(`prefab:${p.id}`)).map((p) => [`prefab:${p.id}`, `Insert ${p.label}`])],
        ['Other', [['-', 'Divider']]],
      ];
      add.replaceChildren(...groups.filter(([, items]) => items.length).map(([label, items]) =>
        make('optgroup', { label }, ...items.map(([value, text]) => make('option', { value, textContent: text })))));
      addButton.disabled = !add.options.length;
    }
    addButton.onclick = () => { if (add.value) { order.push(add.value); render(); list.lastElementChild?.scrollIntoView({ block: 'nearest' }); } };
    reset.onclick = () => { order = [...PAGE_MENU_DEFAULT]; render(); };
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      trayDrop(dialog);
      dialog.close();
      dialog.remove();
      if (value) save(value);
      resolve(value);
    };
    close.onclick = cancel.onclick = () => finish(null);
    done.onclick = () => finish(order);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.append(
      head,
      make('p', { className: 'muted', textContent: 'Drag or use arrows to reorder what a right-click (or long press) on the page offers. Add page actions or prefabs you use often.' }),
      list,
      make('div', { className: 'menu-config-add' }, add, addButton),
      make('div', { className: 'ocr-actions' }, reset, make('span', { style: 'flex:1' }), cancel, done));
    render();
    document.body.append(dialog);
    floatingWindow(dialog, { key: 'notecomplete-page-menu-window', head, close, label: 'Page menu', compact: { cls: 'minimized' }, minWidth: 360, minHeight: 260, scroll: true });
    dialog.showModal();
  });
}
