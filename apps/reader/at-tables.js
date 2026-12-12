import { extractPrefabSpecFromDataUri } from './chinese/zh-menu.js';
import { normalize } from './prefabs/textual-analysis/model.js';

const kinds = { class: 'Clase', attribute: 'Atributo', operation: 'Operación', actor: 'Actor', usecase: 'Caso de uso', other: 'Otro' };
const headers = {
  terms: ['Término del AT', 'Clasificación', 'Justificación', 'Duda pendiente'],
  classes: ['Clase del AT', 'Atributos y opcionalidad', 'Superclase, si procede', 'Origen'],
};
const empty = (s) => !s || s === '…' || s === '...';
const cell = (s) => String(s).replace(/\s+/g, ' ').trim()
  .replace(/[&<>|\\*_`[\]]/g, (c) => `&#${c.charCodeAt(0)};`);
const key = (s) => s.normalize('NFC').toLowerCase();
const row = (cells) => '| ' + cells.map((v) => v || '…').join(' | ') + ' |';
const columns = (line) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((v) => v.trim());

export function atTableBlock(type) {
  return [row(headers[type]), '|---|---|---|---|', row(['', '', '', ''])].join('\n');
}

function terms(model) {
  return model.candidates.map((c) => ({
    id: c.id,
    cells: [cell(c.text), kinds[c.kind] + (c.owner ? ' · ' + cell(c.owner) : ''), cell(c.description), ''],
  }));
}

function classes(models) {
  const result = new Map();
  for (const model of models) {
    const source = cell(model.title.match(/^ED-\d+\b/i)?.[0] || model.title);
    for (const c of model.candidates) {
      if (c.kind !== 'class' && !(c.kind === 'attribute' && c.owner)) continue;
      const name = c.kind === 'class' ? c.name : c.owner;
      const id = key(name);
      if (!result.has(id)) result.set(id, { name, attributes: new Set(), sources: new Set() });
      const entry = result.get(id);
      if (c.kind === 'class') entry.origin ??= model.id + '/' + c.id;
      if (source) entry.sources.add(source);
      if (c.kind === 'attribute') entry.attributes.add(cell(c.name));
    }
  }
  return [...result].map(([id, c]) => ({
    id: c.origin || id, cells: [cell(c.name), [...c.attributes].join(', '), '', [...c.sources].join(', ')],
  }));
}

// Compare with the last AT, not a row number. Preserve hand-written cells even
// when candidates are reordered or deleted. Unannotated deleted rows disappear.
function reconcile(lines, previous, current) {
  const pending = new Map(current.map((item) => [item.id, item]));
  const output = [];
  for (const line of lines) {
    const values = columns(line);
    if (values.length !== 4) return lines;
    if (values.every(empty)) continue;
    const before = previous.find((item) => key(item.cells[0]) === key(values[0]));
    const after = current.find((item) =>
      pending.has(item.id) && key(item.cells[0]) === key(values[0])) || pending.get(before?.id);
    const manual = (v, i) => !empty(v) && v !== before?.cells[i];
    if (!after) {
      if (!before || values.some(manual)) output.push(line);
      continue;
    }
    pending.delete(after.id);
    output.push(row(values.map((v, i) => manual(v, i) ? v : after.cells[i])));
  }
  for (const item of pending.values()) output.push(row(item.cells));
  return output.length ? output : [row(['', '', '', ''])];
}

function collect(lines) {
  const models = [], tables = [];
  let fence = '', lastAnalysis = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (fence) {
      if (line.startsWith(fence) && !line.replaceAll(fence[0], '').trim()) fence = '';
      continue;
    }
    fence = line.match(/^`{3,}|^~{3,}/)?.[0] || '';
    if (line.startsWith('![')) {
      const uri = line.match(/^!\[.*?\]\((data:image\/svg\+xml\S+)\)$/)?.[1];
      const spec = uri && extractPrefabSpecFromDataUri(uri);
      if (spec?.type === 'textual-analysis') {
        models.push(normalize(spec));
        lastAnalysis = i;
      }
    }
    if (!line.startsWith('|') || !line.endsWith('|') || !models.length) continue;
    const fields = columns(line);
    const first = fields[0];
    const type = Object.keys(headers).find((name) => headers[name][0] === first);
    if (!type) continue;
    // A deleted analysis must not silently bind its table to an earlier one.
    let source = i - 1;
    while (source >= 0 && !lines[source].trim()) source--;
    const adjacent = source >= 0 && (source === lastAnalysis ||
      (tables.at(-1)?.adjacent && source === tables.at(-1).end - 1));
    if (fields.length !== 4 ||
        !/^\s*\|(?:\s*:?-+:?\s*\|){4}\s*$/.test(lines[i + 1])) continue;
    const start = i + 2;
    let end = start;
    while (end < lines.length && /^\s*\|.*\|\s*$/.test(lines[end])) end++;
    const data = type === 'terms' ? terms(models.at(-1)) : classes(models);
    tables.push({ type, start, end, data, adjacent });
  }
  return tables;
}

export function syncAtTables(next, previous = '') {
  if (!next.includes(' del AT')) return next;
  const newline = next.includes('\r\n') ? '\r\n' : '\n';
  const lines = next.split(/\r?\n/);
  const tables = collect(lines);
  const old = previous.includes(' del AT') ? collect(previous.split(/\r?\n/)) : [];
  for (let i = tables.length - 1; i >= 0; i--) {
    if (tables[i].type === 'terms' && !tables[i].adjacent) continue;
    const { type, start, end, data } = tables[i];
    const prior = old.length === tables.length && old[i]?.type === type ? old[i].data : [];
    lines.splice(start, end - start, ...reconcile(lines.slice(start, end), prior, data));
  }
  return lines.join(newline);
}
