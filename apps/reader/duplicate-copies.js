import { openContextMenu } from './context-menu.js';

const KEY = 'notecomplete-hide-duplicates';
export function hideDuplicates(storage = globalThis.localStorage) {
  try { return storage?.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setHideDuplicates(on, { storage = globalThis.localStorage, target = globalThis } = {}) {
  try { storage?.setItem(KEY, on ? 'on' : 'off'); } catch {   }
  try { target.dispatchEvent?.(new CustomEvent('notecomplete:duplicates', { detail: { on } })); } catch {   }
}

export const copyKey = (name, folder) => `${folder ? 'd' : 'f'}:${String(name || '').normalize('NFC').trim().toLocaleLowerCase()}`;

export function copyGroups() {
  const groups = new Map();
  return {
    clear: () => groups.clear(),
    add(key, item) {
      const known = groups.get(key);
      if (known) { known.copies.push(item); known.changed?.(); return null; }
      const group = { copies: [item], changed: null };
      groups.set(key, group);
      return group;
    },
  };
}

const day = (t) => (t ? new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'date unknown');
const megabytes = (n) => (Number(n) ? `${(Number(n) / 1048576).toFixed(1)} MB` : '');
export function copyRows(copies, { where = () => '' } = {}) {
  return [...copies]
    .sort((a, b) => String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || '')))
    .map((item, i) => ({ item, label: [day(item.modifiedTime), megabytes(item.size), where(item), i === 0 ? 'newest' : ''].filter(Boolean).join(' · ') }));
}

export function copyCount(group, meta) {
  const badge = document.createElement('span');
  badge.className = 'note-badge copies-badge';
  const update = () => {
    const n = group.copies.length;
    badge.hidden = n < 2;
    badge.textContent = `×${n}`;
    badge.title = `${n} items with this name: choose one when opening`;
  };
  group.changed = update;
  update();
  meta.append(badge);
}

export function chooseCopy(group, anchor, pick, { name = '', where } = {}) {
  if (group.copies.length < 2) return pick(group.copies[0]);
  const box = anchor.getBoundingClientRect();
  openContextMenu(box.left + 12, box.bottom - 6, copyRows(group.copies, { where }).map(({ item, label }) => ({
    label, icon: item.mimeType?.endsWith('folder') || item.isFolder ? 'folder' : 'open', run: () => pick(item),
  })), { title: `${group.copies.length} copies of ${name}` });
}
