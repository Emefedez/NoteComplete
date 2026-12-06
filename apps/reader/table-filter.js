import { MAX_ROWS, MAX_COLUMNS } from './table.js';
import { openContextMenu } from './context-menu.js';
import { cleanMerges, mergedTableHtml } from './html-table.js';


export function numberOf(text) {
  let s = String(text ?? '').trim().replace(/[\s  ]/g, '').replace(/^[€$£¥]|[€$£¥%]$/g, '').replace(/^−/, '-');
  if (!/^[-+]?(\d|[.,]\d)[\d.,]*(e[-+]?\d+)?$/i.test(s)) return null;
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (comma >= 0) s = s.indexOf(',') === comma ? s.replace(',', '.') : s.replace(/,/g, '');
  else if (dot >= 0 && s.indexOf('.') !== dot) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const collator = () => new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareCells(a, b, order = collator()) {
  const x = numberOf(a), y = numberOf(b);
  if (x !== null && y !== null) return x - y;
  if (x !== null) return -1;
  if (y !== null) return 1;
  return order.compare(String(a), String(b));
}

export const folded = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();


export function placeCells(rows, { fill = false } = {}) {
  const grid = rows.map(() => []), merges = [], taken = rows.map(() => new Set()), groups = [];
  let reach = -1;
  rows.forEach((row, r) => {
    if (r > reach) groups.push([r, r]); else groups.at(-1)[1] = r;
    let c = 0;
    for (const { text = '', rs = 1, cs = 1 } of row) {
      while (taken[r].has(c)) c++;
      const h = Math.max(1, Math.min(rs | 0 || 1, rows.length - r)), w = Math.max(1, cs | 0 || 1);
      for (let i = r; i < r + h; i++) for (let j = c; j < c + w; j++) { taken[i].add(j); grid[i][j] = fill || (i === r && j === c) ? text : ''; }
      if (h * w > 1) merges.push([r, c, h, w]);
      reach = Math.max(reach, r + h - 1);
      c += w;
    }
  });
  const width = grid.reduce((n, g) => Math.max(n, g.length), 0);
  return { grid: grid.map((g) => Array.from({ length: width }, (_, j) => g[j] ?? '')), merges, groups, width };
}

export function visibleGroups(grid, groups, { query = '', values = new Map() } = {}) {
  const words = folded(query).split(/\s+/).filter(Boolean);
  return groups.map(([first, last]) => {
    const rows = grid.slice(first, last + 1);
    for (const [col, allowed] of values) if (!rows.some((r) => allowed.has(String(r[col] ?? '').trim()))) return false;
    if (!words.length) return true;
    const text = folded(rows.map((r) => r.join(' ')).join(' '));
    return words.every((w) => text.includes(w));
  });
}

export function sortedGroups(grid, groups, column, dir, order = collator()) {
  const index = groups.map((_, i) => i);
  if (!dir) return index;
  const key = (i) => String(grid[groups[i][0]]?.[column] ?? '').trim();
  return index.sort((a, b) => {
    const x = key(a), y = key(b);
    if (!x || !y) return (!x - !y) || a - b;
    return dir * compareCells(x, y, order) || a - b;
  });
}

export function distinctValues(grid, column, order = collator()) {
  const counts = new Map();
  for (const row of grid) { const v = String(row[column] ?? '').trim(); counts.set(v, (counts.get(v) || 0) + 1); }
  return [...counts].map(([value, count]) => ({ value, count }))
    .sort((a, b) => (!a.value - !b.value) || compareCells(a.value, b.value, order));
}

export function pageTable(rows, head = 1, { maxRows = MAX_ROWS, maxColumns = MAX_COLUMNS } = {}) {
  const { grid, merges, width } = placeCells(rows);
  const kept = { rows: Math.min(grid.length, maxRows), columns: Math.min(width, maxColumns) };
  const cells = grid.slice(0, kept.rows).map((r) => r.slice(0, kept.columns));
  const inside = merges.filter(([r, c]) => r < kept.rows && c < kept.columns)
    .map(([r, c, rs, cs]) => [r, c, Math.min(rs, kept.rows - r), Math.min(cs, kept.columns - c)]).filter(([, , rs, cs]) => rs * cs > 1);
  return { value: { cells, merges: inside, header: head > 0 }, total: { rows: grid.length, columns: width }, kept };
}


export const gridTsv = (grid) => grid.map((r) => r.map((c) => String(c).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
export const gridCsv = (grid) => grid.map((r) => r.map((c) => (/[",\r\n]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(',')).join('\r\n') + '\r\n';
export function gridMarkdown(grid, merges = [], head = 1) {
  if (!grid.length || !grid[0].length) return '';
  const md = grid.map((r) => r.map((c) => String(c).replace(/[\\`*_[\]<~]/g, '\\$&')));
  const kept = cleanMerges(merges, grid.length, grid[0].length);
  if (kept.length) return mergedTableHtml(md, kept);
  const line = (r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`;
  const top = Math.max(1, Math.min(head, 1));
  return [...md.slice(0, top).map(line), `|${' --- |'.repeat(md[0].length)}`, ...md.slice(top).map(line)].join('\n');
}


export function cellSource(cell) {
  const copy = cell.cloneNode(true);
  for (const k of copy.querySelectorAll('.katex')) {
    const tex = k.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    k.replaceWith(tex ? `$${tex.trim()}$` : k.textContent);
  }
  for (const img of copy.querySelectorAll('img')) img.replaceWith(img.getAttribute('alt') || '');
  for (const extra of copy.querySelectorAll('.tf-values, .tf-sort')) extra.remove();
  return copy.textContent.replace(/\s+/g, ' ').trim();
}
const rowCells = (tr) => [...tr.cells].map((td) => ({ text: cellSource(td), rs: td.rowSpan || 1, cs: td.colSpan || 1 }));

export function attachTableFilters(root, { minRows = 4, pageMenu = null, notify = () => {} } = {}) {
  for (const table of root.querySelectorAll('table')) {
    if (table.closest('.tf-wrap, pre, code')) continue;
    const body = table.tBodies[0];
    const bodyRows = body ? body.rows.length : 0;
    table.addEventListener('pointerdown', (event) => {
      if (event.button !== 2) return;
      const sel = table.ownerDocument.getSelection();
      table.tfSelected = sel && !sel.isCollapsed && table.contains(sel.anchorNode) ? sel.toString() : '';
    }, true);
    table.addEventListener('contextmenu', (event) => {
      if (event.target.closest('.tf-values')) return;
      event.preventDefault();
      event.stopPropagation();
      tableMenu(table, event, { pageMenu, notify });
    });
    if (bodyRows >= minRows) tableBar(table, { pageMenu });
  }
}

function toPage(table) {
  const head = table.tHead ? table.tHead.rows.length : 0;
  const rows = [...table.rows].filter((tr) => !tr.hidden);
  const filtered = rows.length < table.rows.length;
  return { ...pageTable(rows.map(rowCells), head), head, filtered, filter: table.tfBar?.focus || null };
}

function shownGrid(table) {
  const trs = [...table.rows].filter((tr) => !tr.hidden);
  const placed = placeCells(trs.map(rowCells));
  return { ...placed, trs, head: table.tHead ? [...table.tHead.rows].filter((tr) => !tr.hidden).length : 0 };
}
function columnOf(table, cell) {
  const taken = [];
  const rows = [...table.rows];
  for (let r = 0; r < rows.length; r++) {
    let c = 0;
    for (const td of rows[r].cells) {
      while (taken[r]?.has(c)) c++;
      if (td === cell) return c;
      for (let i = r; i < r + (td.rowSpan || 1); i++) for (let j = c; j < c + (td.colSpan || 1); j++) (taken[i] ||= new Set()).add(j);
      c += td.colSpan || 1;
    }
  }
  return -1;
}
function shownHtml(table) {
  const copy = table.cloneNode(true);
  for (const tr of [...copy.rows]) if (tr.hidden) tr.remove();
  for (const el of copy.querySelectorAll('*')) {
    for (const a of [...el.attributes]) if (!/^(rowspan|colspan|href|src|alt)$/i.test(a.name)) el.removeAttribute(a.name);
  }
  for (const extra of copy.querySelectorAll('.tf-values, .tf-sort, button, span:empty')) extra.remove();
  copy.removeAttribute('class');
  copy.setAttribute('border', '1');
  return copy.outerHTML;
}
async function copyText(text, html = '') {
  if (html && globalThis.ClipboardItem && navigator.clipboard?.write) {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
  } else await navigator.clipboard.writeText(text);
}

async function tableMenu(table, event, { pageMenu, notify }) {
  const doc = table.ownerDocument;
  const cell = event.target.closest('td, th');
  const row = cell?.parentElement;
  const column = cell ? columnOf(table, cell) : -1;
  const selection = doc.getSelection();
  const selected = (selection && !selection.isCollapsed && table.contains(selection.anchorNode) ? selection.toString() : '') || table.tfSelected || '';
  table.tfSelected = '';
  const copy = (what, text, html) => () => copyText(text(), html?.()).then(() => notify(`Copied ${what}.`), () => notify('Could not copy: the clipboard is not available here.', true));
  const grid = () => shownGrid(table);
  const bar = table.tfBar;
  const body = table.tBodies[0];
  const inBody = row && body?.contains(row);
  const value = cell ? cellSource(cell) : '';
  const control = () => table.tfBar || tableBar(table, { pageMenu });
  const spanned = bar ? bar.spanned : [...(body?.rows || [])].some((tr) => [...tr.cells].some((td) => td.rowSpan > 1));
  const sortable = column >= 0 && (cell.colSpan || 1) === 1 && body?.rows.length > 1;
  const sortNow = bar?.state.column === column ? bar.state.dir : 0;
  const sortEntries = [
    { label: 'Ascending', icon: 'up', checked: sortNow === 1, run: () => control().sort(column, 1) },
    { label: 'Descending', icon: 'down', checked: sortNow === -1, run: () => control().sort(column, -1) },
    { label: 'As written', icon: 'undo', checked: !sortNow, run: () => control().sort(column, 0) },
  ];
  const put = pageMenu ? await pageMenu(toPage(table)).catch(() => null) : null;
  const copySubmenu = [
    { label: 'Copy table', icon: 'copy', run: copy('the table: it pastes into spreadsheets and documents', () => gridTsv(grid().grid), () => shownHtml(table)) },
    { label: 'Copy as Markdown', icon: 'copy', run: copy('the table as Markdown', () => { const g = grid(); return gridMarkdown(g.grid, g.merges, g.head); }) },
    { label: 'Copy as CSV', icon: 'copy', run: copy('the table as CSV', () => gridCsv(grid().grid)) },
    row && { label: 'Copy row', icon: 'copy', run: copy('the row', () => { const g = grid(), i = g.trs.indexOf(row); return gridTsv([g.grid[i] || []]); }) },
  ].filter(Boolean);
  const entries = [
    selected && { label: 'Copy selection', icon: 'copy', run: copy('the selection', () => selected) },
    cell && { label: 'Copy cell', icon: 'copy', run: copy('the cell', () => value) },
    { label: 'Copy table…', icon: 'copy', run: copy('the table: it pastes into spreadsheets and documents', () => gridTsv(grid().grid), () => shownHtml(table)), submenu: copySubmenu },
    '-',
    cell && (spanned
      ? { label: 'Sorting is off: rows share merged cells', icon: 'sort', disabled: true }
      : { label: 'Sort by this column', icon: 'sort', disabled: !sortable, submenu: sortEntries }),
    inBody && column >= 0 && { label: value ? `Only rows with “${value.length > 24 ? `${value.slice(0, 23)}…` : value}” here` : 'Only rows empty here', icon: 'searchText', run: () => control().only(column, value) },
    bar?.active && { label: 'Clear filters and sorting', icon: 'close', run: () => bar.clear() },
    !bar && body?.rows.length && { label: 'Show filter bar', icon: 'search', run: () => control().focus() },
    '-',
    put && { label: 'Put on page', icon: 'table', submenu: put.entries, subtitle: put.title },
    { label: 'Select table', icon: 'select', run: () => { const range = doc.createRange(); range.selectNode(table); selection.removeAllRanges(); selection.addRange(range); } },
  ];
  openContextMenu(event.clientX, event.clientY, entries, { title: 'Table' });
}

function tableBar(table, { pageMenu }) {
  const doc = table.ownerDocument, body = table.tBodies[0];
  const original = [...body.rows];
  const spanned = original.some((tr) => [...tr.cells].some((td) => td.rowSpan > 1));
  const state = { query: '', values: new Map(), column: -1, dir: 0 };
  let model = null;
  const ensure = () => {
    if (model) return model;
    const placed = placeCells(original.map(rowCells), { fill: true });
    return (model = { ...placed, order: collator() });
  };

  const bar = doc.createElement('div');
  bar.className = 'tf-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Table filter');
  const search = doc.createElement('input');
  search.type = 'search';
  search.className = 'tf-search';
  search.placeholder = 'Filter rows';
  search.setAttribute('aria-label', 'Filter the rows of this table');
  const count = doc.createElement('span');
  count.className = 'tf-count';
  count.setAttribute('aria-live', 'polite');
  const clear = doc.createElement('button');
  clear.type = 'button';
  clear.className = 'tf-clear';
  clear.dataset.label = 'Clear';
  clear.setAttribute('aria-label', 'Clear');
  clear.title = 'Show every row in the order written';
  bar.append(search, count, clear);
  if (pageMenu) {
    const put = doc.createElement('button');
    put.type = 'button';
    put.className = 'tf-put';
    put.dataset.label = 'Put on page';
    put.setAttribute('aria-label', 'Put on page');
    put.title = 'Put the rows shown on a page of a note, as a table you can edit';
    put.onclick = async () => {
      const r = put.getBoundingClientRect(), menu = await pageMenu(toPage(table));
      openContextMenu(r.left, r.bottom + 4, menu.entries, { title: menu.title });
    };
    bar.append(put);
  }
  const hidden = doc.createElement('span');
  hidden.className = 'tf-hidden-note muted';
  const hide = doc.createElement('button');
  hide.type = 'button';
  hide.className = 'tf-hide';
  hide.dataset.label = '▾';
  hide.setAttribute('aria-label', 'Hide table');
  hide.setAttribute('aria-pressed', 'false');
  hide.title = 'Hide this table in the preview (press the up arrow in its bar to show it again)';
  hide.onclick = () => {
    const collapsed = wrap.classList.toggle('tf-collapsed');
    hide.dataset.label = collapsed ? '▴' : '▾';
    hide.setAttribute('aria-label', collapsed ? 'Show table' : 'Hide table');
    hide.setAttribute('aria-pressed', String(collapsed));
    hidden.textContent = collapsed ? `${original.length} rows hidden` : '';
  };
  bar.append(hide);
  const wrap = doc.createElement('div');
  wrap.className = 'tf-wrap';
  table.before(wrap);
  wrap.append(bar, table, hidden);

  const headers = [];
  if (table.tHead) {
    const taken = [];
    [...table.tHead.rows].forEach((tr, r) => {
      let c = 0;
      for (const th of tr.cells) {
        while (taken[r]?.has(c)) c++;
        for (let i = r; i < r + (th.rowSpan || 1); i++) for (let j = c; j < c + (th.colSpan || 1); j++) (taken[i] ||= new Set()).add(j);
        if ((th.colSpan || 1) === 1) headers.push({ th, column: c });
        c += th.colSpan || 1;
      }
    });
  }
  for (const { th, column } of headers) {
    const name = th.textContent.trim() || `column ${column + 1}`;
    th.classList.add('tf-head');
    const mark = doc.createElement('span');
    mark.className = 'tf-sort';
    mark.setAttribute('aria-hidden', 'true');
    const values = doc.createElement('button');
    values.type = 'button';
    values.className = 'tf-values';
    values.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4 1.5v-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
    values.title = `Show only some values of ${name}`;
    values.setAttribute('aria-label', `Filter by the values of ${name}`);
    values.onclick = (event) => { event.stopPropagation(); valueMenu(values, column, name); };
    th.append(mark, values);
    if (spanned) { th.title = 'Sorting is off: rows of this table share merged cells. Filtering keeps them together.'; continue; }
    th.classList.add('tf-sortable');
    th.tabIndex = 0;
    th.title = `Sort by ${name} (again: the other way, then as written)`;
    const sort = () => {
      state.dir = state.column === column ? (state.dir === 1 ? -1 : state.dir === -1 ? 0 : 1) : 1;
      state.column = state.dir ? column : -1;
      apply();
    };
    th.addEventListener('click', sort);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort(); } });
  }

  function apply() {
    const m = ensure();
    const shown = visibleGroups(m.grid, m.groups, state);
    const order = sortedGroups(m.grid, m.groups, state.column, state.dir, m.order);
    let rows = 0;
    const sequence = [];
    for (const g of order) {
      const [first, last] = m.groups[g];
      for (let r = first; r <= last; r++) { original[r].hidden = !shown[g]; sequence.push(original[r]); }
      if (shown[g]) rows += last - first + 1;
    }
    body.append(...sequence);
    const active = Boolean(state.query.trim() || state.values.size || state.dir);
    count.dataset.label = rows < original.length ? `${rows} of ${original.length} rows` : `${original.length} rows`;
    clear.hidden = !active;
    for (const { th, column } of headers) {
      th.setAttribute('aria-sort', state.column === column ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
      const mark = th.querySelector('.tf-sort');
      mark.dataset.label = state.column === column ? (state.dir === 1 ? '↑' : '↓') : spanned ? '' : '↕';
      mark.classList.toggle('active', state.column === column);
      th.querySelector('.tf-values').classList.toggle('active', state.values.has(column));
    }
    wrap.classList.toggle('tf-active', active);
  }
  let typing = 0;
  search.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { state.query = search.value; apply(); }, 120); });
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; state.query = ''; apply(); } });
  clear.onclick = () => {
    search.value = '';
    Object.assign(state, { query: '', values: new Map(), column: -1, dir: 0 });
    apply();
  };
  count.dataset.label = `${original.length} rows`;
  clear.hidden = true;
  const controller = {
    spanned, state,
    get active() { return Boolean(state.query.trim() || state.values.size || state.dir); },
    focus: () => { search.focus(); search.select(); },
    sort(column, dir) { if (spanned) return; state.column = dir ? column : -1; state.dir = dir; apply(); },
    only(column, value) { state.values.set(column, new Set([value])); apply(); },
    clear: () => clear.onclick(),
  };
  table.tfBar = controller;

  function valueMenu(anchor, column, name) {
    closeValueMenu(doc);
    const m = ensure(), list = distinctValues(m.grid, column, m.order);
    const allowed = state.values.get(column);
    const menu = doc.createElement('div');
    menu.className = 'tf-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', `Values of ${name}`);
    const title = doc.createElement('strong');
    title.textContent = name;
    const find = doc.createElement('input');
    find.type = 'search';
    find.placeholder = 'Find a value';
    find.setAttribute('aria-label', 'Find a value');
    find.hidden = list.length <= 10;
    const all = doc.createElement('label');
    all.className = 'tf-all';
    const allBox = doc.createElement('input');
    allBox.type = 'checkbox';
    all.append(allBox, doc.createTextNode(' All'));
    const items = doc.createElement('div');
    items.className = 'tf-items';
    const LIMIT = 500, boxes = [];
    for (const { value, count: n } of list.slice(0, LIMIT)) {
      const label = doc.createElement('label');
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.checked = !allowed || allowed.has(value);
      box.value = value;
      const text = doc.createElement('span');
      text.textContent = value || '(empty)';
      if (!value) text.className = 'muted';
      const num = doc.createElement('span');
      num.className = 'tf-n';
      num.textContent = String(n);
      label.append(box, text, num);
      label.dataset.key = folded(value);
      items.append(label);
      boxes.push(box);
    }
    if (list.length > LIMIT) {
      const more = doc.createElement('p');
      more.className = 'muted';
      more.textContent = `The first ${LIMIT} of ${list.length} values; type in Filter rows for the others.`;
      items.append(more);
    }
    const sync = () => {
      const on = boxes.filter((b) => b.checked).length;
      allBox.checked = on === boxes.length;
      allBox.indeterminate = on > 0 && on < boxes.length;
      if (on === boxes.length && list.length <= LIMIT) state.values.delete(column);
      else state.values.set(column, new Set(boxes.filter((b) => b.checked).map((b) => b.value)));
      apply();
    };
    items.addEventListener('change', sync);
    allBox.addEventListener('change', () => { for (const b of boxes) if (!b.closest('label').hidden) b.checked = allBox.checked; sync(); });
    find.addEventListener('input', () => { const q = folded(find.value.trim()); for (const b of boxes) b.closest('label').hidden = Boolean(q) && !b.closest('label').dataset.key.includes(q); });
    menu.append(title, find, all, items);
    doc.body.append(menu);
    allBox.checked = boxes.every((b) => b.checked);
    allBox.indeterminate = !allBox.checked && boxes.some((b) => b.checked);
    const r = anchor.getBoundingClientRect(), view = doc.defaultView;
    menu.style.left = `${Math.max(8, Math.min(r.left, view.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${r.bottom + 4 + menu.offsetHeight > view.innerHeight ? Math.max(8, r.top - menu.offsetHeight - 4) : r.bottom + 4}px`;
    (find.hidden ? allBox : find).focus();
    const away = (e) => { if (!menu.contains(e.target) && e.target !== anchor) closeValueMenu(doc); };
    const keys = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeValueMenu(doc); anchor.focus(); } };
    doc.addEventListener('pointerdown', away, true);
    doc.addEventListener('keydown', keys, true);
    table.closest('.text-doc')?.addEventListener('scroll', () => closeValueMenu(doc), { once: true });
    menu.__off = () => { doc.removeEventListener('pointerdown', away, true); doc.removeEventListener('keydown', keys, true); };
  }
  return controller;
}

function closeValueMenu(doc) {
  for (const menu of doc.querySelectorAll('.tf-menu')) { menu.__off?.(); menu.remove(); }
}
