import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createVppFixture } from '../../tests/fixtures/vpp-project.mjs';
import { vppMarkdown } from '../reader/vpp-document.js';
import { extractPrefabSpecFromDataUri } from '../reader/chinese/zh-menu.js';
import { readVppProject } from './vpp-project.js';

async function temporaryPath(t) {
  const folder = await mkdtemp(path.join(tmpdir(), 'nc-vpp-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return path.join(folder, 'diagramas.vpp');
}

test('reads every diagram, including empty diagrams and text-analysis candidates, without changing the source', async t => {
  const file = await temporaryPath(t);
  createVppFixture(file);
  const bytes = await readFile(file);
  const project = await readVppProject(file);
  assert.deepEqual(await readFile(file), bytes);
  assert.equal(project.name, 'Diseño');
  assert.deepEqual(project.diagrams.map(d => d.id), ['classes', 'words', 'empty']);
  const markdown = vppMarkdown(project);
  const figures = [...markdown.matchAll(/\]\((data:image\/svg[^\n]+)\)$/gm)].map(m => extractPrefabSpecFromDataUri(m[1]));
  assert.deepEqual(figures.map(f => f.type), ['uml', 'textual-analysis']);
  assert.equal(figures[0].connectors[0].from, 'node');
  assert.equal(figures[1].text.trim(), 'Los usuarios');
  assert.equal(figures[1].candidates[0].text, 'usuarios');
  assert.match(markdown, /## Vacío/);
  const explorer = JSON.parse(markdown.match(/^```vpp-model-explorer\n([\s\S]+?)\n```$/m)[1]);
  const entries = new Map(explorer.map(entry => [entry.id, entry]));
  assert.equal(entries.size, explorer.length);
  assert.equal(entries.get('pkg').name, 'Gestión');
  assert.equal(entries.get('user').parentId, 'pkg');
  assert.deepEqual(entries.get('user').views, ['classes']);
  assert.equal(entries.get('classes').kind, 'diagram');
  assert.equal(entries.get('empty').kind, 'diagram');
  assert.equal(project.models.find(m => m.id === 'user').parentId, 'pkg');
  const classes = project.diagrams.find(d => d.id === 'classes');
  assert.equal(classes.parentId, 'pkg');
  assert.deepEqual(classes.shapes.filter(s => s.modelId === 'user').map(s => s.id).sort(), ['copy', 'node']);
  const node = classes.shapes.find(s => s.id === 'node');
  assert.deepEqual([node.parentId, node.x, node.y, node.width, node.height], ['box', 54, 76, 80, 40]);
  const edge = classes.shapes.find(s => s.id === 'edge');
  assert.deepEqual([edge.fromId, edge.toId], ['node', 'copy']);
  assert.equal(edge.points.length, 2);
  const words = project.diagrams.find(d => d.id === 'words');
  assert.equal(words.name, 'Análisis');
  assert.match(words.definition, /Los usuarios/);
  assert.equal(words.shapes[0].modelId, 'cand');
  assert.match(project.models.find(m => m.id === 'cand').definition, /createModel=<pkg:user>/);
  assert.deepEqual(project.diagrams.find(d => d.id === 'empty').shapes, []);
});

test('rejects a SQLite file that contains no Visual Paradigm project', async t => {
  const file = await temporaryPath(t);
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE unrelated (id)');
  db.close();
  await assert.rejects(async () => readVppProject(file));
});
