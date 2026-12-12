import test from 'node:test';
import assert from 'node:assert/strict';
import { renderedPrefabMarkdown } from './chinese/zh-menu.js';
import { atTableBlock, syncAtTables } from './at-tables.js';

const at = (candidates, title = 'ED-01 · Revistas') =>
  renderedPrefabMarkdown({ type: 'textual-analysis', title, candidates }, '<svg />', title);
const revista = { id: 'r', name: 'Revista', text: 'revista', kind: 'class' };
const edicion = { id: 'e', name: 'Edición', text: 'edición', kind: 'class' };
const terms = atTableBlock('terms'), summary = atTableBlock('classes');
const join = (...blocks) => blocks.join('\n\n');

test('existing PP2 candidates populate both tables and later ATs contribute once', () => {
  const initial = syncAtTables(join(at([edicion, revista]), terms, at([], 'ED-02'), terms, summary));
  assert.match(initial, /\| edición \| Clase /);
  assert.match(initial, /\| Revista \| … \| … \| ED-01 \|/);
  const title = { name: 'titulo', text: 'título', kind: 'attribute', owner: 'Revista' };
  const changed = syncAtTables(initial.replace(at([], 'ED-02'), at([revista, title], 'ED-02')), initial);
  assert.match(changed, /\| Revista \| titulo \| … \| ED-01, ED-02 \|/);
  assert.equal(changed.match(/\| Revista \|/g).length, 1);
  assert.equal(syncAtTables(changed, changed), changed);
});

test('manual notes survive renames, reclassification, reordering and deletion', () => {
  const old = at([edicion, revista]);
  const md = syncAtTables(join(old, terms, summary))
    .replace('revista | Clase | … | …', 'revista | Clase | nota | ¿plural?')
    .replace('Revista | … | …', 'Revista | … | Publicación');
  const renamed = at([{ ...revista, name: 'RevistaDigital' }, { ...edicion, kind: 'other' }]);
  const updated = syncAtTables(md.replace(old, renamed), md);
  assert.match(updated, /RevistaDigital \| … \| Publicación/);
  assert.match(updated, /edición \| Otro/);
  const removed = syncAtTables(updated.replace(renamed, at([])), updated);
  assert.match(removed, /revista \| Clase \| nota \| ¿plural\?/);
  assert.doesNotMatch(removed, /edición \| Otro/);
});

test('protect fenced examples, unrelated and orphaned tables, and cell boundaries', () => {
  const example = join(at([revista]), terms);
  const fenced = '~~~md\n' + example + '\n~~~';
  assert.equal(syncAtTables(fenced), fenced);
  const orphan = join(at([revista]), 'Heading', terms);
  assert.equal(syncAtTables(orphan), orphan);
  const ordinary = example.replace('Término del AT', 'Término');
  assert.equal(syncAtTables(ordinary), ordinary);
  const md = syncAtTables(join(at([{ ...revista, description: 'a|b\n<tag>' }]), terms));
  assert.match(md, /a&#124;b &#60;tag&#62;/);
});

test('applying an AT from a Markdown preview writes the image and linked rows together', async () => {
  const { attachMarkdownPrefabContextMenu, PREFAB_LINE } = await import('./markdown-prefab.js');
  const { loadModule, listModules } = await import('./prefab-registry.js');
  await loadModule(listModules().find((m) => m.manifest.id === 'textual-analysis'));
  const line = at([revista]);
  const [, alt, src] = line.match(PREFAB_LINE);
  const img = { closest: () => img, getAttribute: (k) => ({ alt, src })[k] };
  const handlers = {};
  const container = {
    addEventListener: (type, cb) => { handlers[type] = cb; },
    querySelectorAll: () => [img],
  };
  const text = syncAtTables(join(line, terms, summary));
  const result = await new Promise((resolve) => {
    attachMarkdownPrefabContextMenu({
      previewContainer: container, getText: () => text, setText: resolve,
      editPrefab: (model) => ({ ...model, candidates: [revista, edicion] }),
    });
    handlers.dblclick({ target: img, preventDefault() {}, stopPropagation() {} });
  });
  assert.match(result, /\| edición \| Clase/);
  assert.match(result, /\| Edición \| … \| … \| ED-01/);
});

test('linked tables use visible Markdown headings without HTML control markers', () => {
  const md = syncAtTables(join(at([revista]), terms, summary));
  assert.doesNotMatch(md, /<!--|nc-at:/);
  assert.match(md, /^\| Término del AT \|/m);
  assert.match(md, /^\| Clase del AT \|/m);
  assert.equal(syncAtTables(md.replace('Término del AT', 'Mi término').replace(at([revista]), at([])), md)
    .includes('revista | Clase'), true);
});
