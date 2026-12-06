import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, openReader, startReader } from './e2e_common.mjs';
import { readVppProject } from '../apps/desktop/vpp-project.js';
import { createVppFixture } from '../tests/fixtures/vpp-project.mjs';

const folder = await mkdtemp(path.join(tmpdir(), 'nc-vpp-explorer-'));
const nativeFile = path.join(folder, 'Diseño.vpp');
createVppFixture(nativeFile);
const project = readVppProject(nativeFile);
const original = await readFile(nativeFile);
const server = await startReader({ port: 0 });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Browser builds delegate the SQLite read to Electron's preload bridge.
  await page.exposeFunction('decodeVpp', bytes => {
    assert.equal(bytes.length, original.length);
    return project;
  });
  await page.addInitScript(() => {
    window.notecompleteDiagrams = { readVpp: bytes => window.decodeVpp(Array.from(bytes)) };
  });
  await openReader(page, server.origin);
  await page.setInputFiles('#file', nativeFile);
  const tree = page.locator('#vppExplorerPanel [role=tree]');
  const row = id => tree.locator(`[role=treeitem][data-id="${id}"]`);
  async function expand(id) {
    if (await row(id).getAttribute('aria-expanded') === 'false') await row(id).press('ArrowRight');
  }
  async function action(id, name) {
    await row(id).click({ button: 'right' });
    await page.getByRole('menuitem', { name, exact: true }).click();
  }
  await tree.waitFor();
  await expand('pkg');
  await row('user').dragTo(row('second'));
  await expand('second');
  assert.match(await row('user').innerText(), /Usuario/);
  await row('user').dragTo(row('pkg'));
  await expand('pkg');
  await action('user', 'Rename…');
  await page.getByLabel('New name').fill('Cliente');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await action('user', 'Associate…');
  await page.getByLabel('Associated item').selectOption('pkg');
  await page.getByRole('button', { name: 'Associate', exact: true }).click();
  await action('user', 'Move…');
  await page.getByRole('dialog').getByRole('combobox').selectOption('second');
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await expand('second');
  assert.match(await row('user').innerText(), /Cliente/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#textSave')]);
  const saved = await readFile(await download.path(), 'utf8');
  const entries = JSON.parse(saved.match(/^```vpp-model-explorer\n([\s\S]+?)\n```$/m)[1]);
  const changed = entries.find(entry => entry.id === 'user');
  assert.equal(changed.name, 'Cliente');
  assert.equal(changed.parentId, 'second');
  assert.ok(changed.associations.includes('pkg'));
  assert.ok(changed.views.includes('classes'));
  assert.deepEqual(await readFile(nativeFile), original);
  await page.setInputFiles('#file', { name: 'copia.md', mimeType: 'text/markdown', buffer: Buffer.from(saved) });
  await tree.waitFor();
  await expand('second');
  assert.match(await row('user').innerText(), /Cliente/);
  assert.deepEqual(errors, []);
  console.log('VPP explorer imported, edited, saved as Markdown and reopened.');
} finally {
  await browser?.close();
  await server.stop();
  await rm(folder, { recursive: true, force: true });
}
