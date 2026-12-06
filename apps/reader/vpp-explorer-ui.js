import { openContextMenu } from './context-menu.js';
import { icon } from './icons.js';

const label = entry => entry.name || entry.type || 'Unnamed item';
const element = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
};

function editValue(title, action, field, control, submit) {
  const dialog = element('dialog');
  dialog.className = 'me-dialog';
  dialog.setAttribute('aria-label', title);
  const form = element('form');
  form.className = 'me-dialog-form';
  const caption = element('label', field);
  caption.append(control);
  control.className = 'me-dialog-input';
  const buttons = element('div');
  buttons.className = 'me-dialog-actions';
  const cancel = element('button', 'Cancel');
  cancel.type = 'button';
  cancel.className = 'me-btn';
  cancel.onclick = () => dialog.close();
  const confirm = element('button', action);
  confirm.type = 'submit';
  confirm.className = 'me-btn primary';
  buttons.append(cancel, confirm);
  form.append(element('h3', title), caption, buttons);
  form.onsubmit = event => {
    event.preventDefault();
    const value = control.value;
    dialog.close();
    submit(value);
  };
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
  control.focus();
  control.select?.();
}

export function mountVppExplorer(host, entries, { change, openDiagram, onClose = null }) {
  if (!document.querySelector('link[data-vpp-explorer]')) {
    const css = element('link');
    css.rel = 'stylesheet';
    css.href = new URL('./vpp-explorer.css', import.meta.url).href;
    css.dataset.vppExplorer = '';
    document.head.append(css);
  }
  const panel = element('section');
  panel.className = 'vpp-explorer';
  if (onClose) {
    const head = element('div');
    head.className = 'vpp-head';
    const heading = element('h2');
    heading.textContent = 'Model Explorer';
    const closeBtn = element('button');
    closeBtn.type = 'button';
    closeBtn.className = 'vpp-close';
    closeBtn.textContent = '×';
    closeBtn.title = 'Collapse Model Explorer';
    closeBtn.setAttribute('aria-label', 'Collapse Model Explorer');
    closeBtn.onclick = () => onClose();
    head.append(heading, closeBtn);
    panel.append(head);
  }
  const filter = element('input');
  filter.type = 'search';
  filter.placeholder = 'Filter model and diagrams…';
  filter.className = 'me-filter';
  filter.setAttribute('aria-label', 'Filter project model');
  const tree = element('div');
  tree.className = 'vpp-tree';
  tree.setAttribute('role', 'tree');
  tree.setAttribute('aria-label', 'Project model');
  panel.append(filter, tree);
  host.replaceChildren(panel);

  const expanded = new Set();
  let selected = null, dragging = null, indicator = null;
  let byId, children;
  function index() {
    byId = new Map(entries.map(entry => [entry.id, entry]));
    children = new Map();
    for (const entry of entries) {
      const parent = byId.has(entry.parentId) ? entry.parentId : null;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(entry);
    }
  }
  function ancestors(id) {
    const result = new Set();
    while (byId.has(id) && !result.has(id)) {
      result.add(id);
      id = byId.get(id).parentId;
    }
    return result;
  }
  function commit(next) {
    change(next);
    entries = next;
    index();
    render();
  }
  function updateEntry(id, fields) {
    commit(entries.map(entry => entry.id === id ? { ...entry, ...fields } : entry));
  }
  function canMove(source, target, position) {
    if (!source || source === target || !byId.has(source)) return false;
    const owner = position === 'inside' ? target : byId.get(target)?.parentId;
    return !ancestors(owner).has(source) && (!owner || byId.get(owner)?.kind !== 'member');
  }
  function move(source, target, position) {
    if (!canMove(source, target, position)) return;
    const parentId = position === 'inside' ? target : byId.get(target)?.parentId;
    const rest = entries.filter(entry => entry.id !== source);
    const at = position === 'inside' ? rest.length : rest.findIndex(entry => entry.id === target) + Number(position === 'after');
    rest.splice(at, 0, { ...byId.get(source), parentId: parentId || null });
    for (const id of ancestors(parentId)) expanded.add(id);
    selected = source;
    commit(rest);
  }
  function choose(entry, associate) {
    const control = element('select');
    if (!associate) control.append(new Option('Project root', ''));
    const options = entries.filter(other => associate ? other.id !== entry.id && !entry.associations?.includes(other.id)
      : canMove(entry.id, other.id, 'inside'));
    for (const other of options) {
      const path = [...ancestors(other.id)].reverse().map(id => label(byId.get(id))).join(' / ');
      control.append(new Option(path, other.id));
    }
    if (!associate) control.value = entry.parentId || '';
    editValue(associate ? 'Associate with an item' : 'Move item', associate ? 'Associate' : 'Move',
      associate ? 'Associated item' : 'Destination', control, id => {
        if (associate && byId.has(id)) associatePair(entry.id, id, true);
        else if (!associate) move(entry.id, id || null, 'inside');
      });
  }
  function associatePair(a, b, add) {
    commit(entries.map(entry => {
      if (entry.id !== a && entry.id !== b) return entry;
      const other = entry.id === a ? b : a;
      const associations = new Set(entry.associations);
      if (add) associations.add(other);
      else associations.delete(other);
      return { ...entry, associations: [...associations] };
    }));
  }
  function linkedDiagrams(entry) {
    const ids = new Set([...(entry.views || []), ...(entry.associations || [])]);
    if (entry.kind === 'diagram') ids.add(entry.id);
    if (entry.targetId) ids.add(entry.targetId);
    return [...ids].map(id => byId.get(id)).filter(item => item?.kind === 'diagram');
  }
  function menu(entry, x, y) {
    const links = linkedDiagrams(entry);
    const associated = (entry.associations || []).map(id => byId.get(id)).filter(Boolean);
    const siblings = children.get(entry.parentId || null) || [];
    const index = siblings.findIndex(item => item.id === entry.id);
    const actions = [
      entry.kind === 'diagram' && { label: 'Open diagram', icon: 'uml', run: () => openDiagram(entry.id) },
      links.some(item => item.id !== entry.id) && { label: 'Show in diagram…', icon: 'uml',
        submenu: links.filter(item => item.id !== entry.id).map(item => ({ label: label(item), run: () => openDiagram(item.id) })) },
      { label: 'Rename…', icon: 'edit', run: () => {
        const input = element('input');
        input.value = entry.name || '';
        input.required = true;
        editValue('Rename item', 'Rename', 'New name', input, value => {
          if (value.trim() && value.trim() !== entry.name) updateEntry(entry.id, { name: value.trim() });
        });
      } },
      index > 0 && { label: 'Move up', run: () => move(entry.id, siblings[index - 1].id, 'before') },
      index >= 0 && index < siblings.length - 1 && { label: 'Move down', run: () => move(entry.id, siblings[index + 1].id, 'after') },
      { label: 'Move…', icon: 'folder', run: () => choose(entry, false) },
      { label: 'Associate…', icon: 'link', disabled: !entries.some(other => other.id !== entry.id && !entry.associations?.includes(other.id)), run: () => choose(entry, true) },
      associated.length && { label: 'Remove association…', icon: 'link',
        submenu: associated.map(item => ({ label: label(item), run: () => associatePair(entry.id, item.id, false) })) },
    ];
    openContextMenu(x, y, actions, { title: label(entry), host: host.closest('dialog') });
  }
  function clearDrop() {
    if (indicator) delete indicator.dataset.drop;
    indicator = null;
  }
  function position(row, y) {
    const rect = row.getBoundingClientRect();
    const fraction = (y - rect.top) / rect.height;
    return fraction < 0.25 ? 'before' : fraction > 0.75 ? 'after' : 'inside';
  }

  function render() {
    const focused = tree.contains(document.activeElement);
    const scroll = tree.scrollTop;
    tree.replaceChildren();
    const query = filter.value.trim().toLowerCase();
    const visible = new Set();
    if (query) {
      for (const entry of entries) if ((label(entry) + ' ' + entry.type).toLowerCase().includes(query)) {
        for (const id of ancestors(entry.id)) visible.add(id);
      }
    }
    const seen = new Set();
    const rows = new Map();
    const stack = (children.get(null) || []).map(entry => [entry, 0]).reverse();
    while (stack.length) {
      const [entry, depth] = stack.pop();
      if (seen.has(entry.id) || (query && !visible.has(entry.id))) continue;
      seen.add(entry.id);
      const descendants = children.get(entry.id) || [];
      const open = !!query || expanded.has(entry.id);
      const row = element('div');
      row.className = 'vpp-row';
      row.setAttribute('role', 'treeitem');
      row.setAttribute('aria-level', String(depth + 1));
      row.setAttribute('aria-label', label(entry));
      row.setAttribute('aria-selected', String(entry.id === selected));
      row.style.setProperty('--vpp-depth', depth);
      row.tabIndex = -1;
      row.draggable = true;
      row.dataset.id = entry.id;
      row.title = entry.type || '';
      const caret = element('span', descendants.length ? open ? '▾' : '▸' : '');
      caret.className = 'me-caret';
      caret.setAttribute('aria-hidden', 'true');
      function toggle() {
        if (expanded.has(entry.id)) expanded.delete(entry.id);
        else expanded.add(entry.id);
        selected = entry.id;
        render();
      }
      if (descendants.length) {
        row.setAttribute('aria-expanded', String(open));
        caret.onclick = event => { event.stopPropagation(); toggle(); };
      }
      const name = element('span', label(entry));
      name.className = 'me-el-name';
      row.append(caret, icon(entry.kind === 'diagram' ? 'uml' : descendants.length ? 'folder' : 'note'), name);
      row.onfocus = () => {
        const old = rows.get(selected);
        old?.setAttribute('aria-selected', 'false');
        if (old) old.tabIndex = -1;
        selected = entry.id;
        row.tabIndex = 0;
        row.setAttribute('aria-selected', 'true');
      };
      row.onclick = () => {
        row.focus();
        if (entry.kind === 'diagram') openDiagram(entry.id);
        else if (descendants.length) toggle();
        else {
          const links = linkedDiagrams(entry);
          if (links.length === 1) openDiagram(links[0].id);
          else if (links.length) { const rect = row.getBoundingClientRect(); menu(entry, rect.left, rect.bottom); }
        }
      };
      row.oncontextmenu = event => {
        event.preventDefault();
        event.stopPropagation();
        row.focus();
        menu(entry, event.clientX, event.clientY);
      };
      row.onkeydown = event => {
        const links = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
        if (links) {
          const r = row.getBoundingClientRect();
          menu(entry, r.left, r.bottom);
        } else if (event.key === 'Enter' || event.key === ' ') row.click();
        else if (event.key === 'ArrowDown') row.nextElementSibling?.focus();
        else if (event.key === 'ArrowUp') row.previousElementSibling?.focus();
        else if (event.key === 'ArrowRight' && descendants.length) { if (!open) toggle(); else row.nextElementSibling?.focus(); }
        else if (event.key === 'ArrowLeft') { if (descendants.length && open && !query) toggle(); else rows.get(entry.parentId)?.focus(); }
        else return;
        event.preventDefault();
        event.stopPropagation();
      };
      row.ondragstart = event => {
        dragging = entry.id;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/x-notecomplete-vpp-entry', dragging);
      };
      row.ondragend = () => { dragging = null; clearDrop(); };
      row.ondragover = event => {
        clearDrop();
        const side = position(row, event.clientY);
        if (!canMove(dragging, entry.id, side)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'move';
        indicator = row;
        row.dataset.drop = side;
      };
      row.ondragleave = event => { if (!row.contains(event.relatedTarget) && indicator === row) clearDrop(); };
      row.ondrop = event => {
        if (!dragging) return;
        event.preventDefault();
        event.stopPropagation();
        clearDrop();
        move(dragging, entry.id, position(row, event.clientY));
        dragging = null;
      };
      tree.append(row);
      rows.set(entry.id, row);
      if (open) for (let i = descendants.length - 1; i >= 0; i--) stack.push([descendants[i], depth + 1]);
    }
    const active = rows.get(selected) || tree.firstElementChild;
    if (active) {
      active.tabIndex = 0;
      if (focused) active.focus({ preventScroll: true });
    } else tree.append(element('p', query ? 'No matching items.' : 'No model items.'));
    tree.scrollTop = scroll;
  }
  index();
  filter.oninput = render;
  render();
  return {
    update(next) { entries = next; index(); render(); },
    destroy() { panel.remove(); },
  };
}
