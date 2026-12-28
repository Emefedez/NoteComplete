import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { desktopUpdater } from './desktop-update.js';
import { readerUpdater } from './reader-update.js';

const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

test('desktopUpdater downloads only changed desktop JS files and verifies checksums', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'nc-desktop-upd-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const bundled = path.join(temp, 'bundled');
  await mkdir(bundled);
  const local = {
    version: '2.2.33',
    native: { desktopShell: 'shell-v1' },
    files: { 'main.js': hash('main-old'), 'ai-runner.js': hash('ai-old') },
  };
  await writeFile(path.join(bundled, 'desktop-manifest.json'), JSON.stringify(local));
  await writeFile(path.join(bundled, 'main.js'), 'main-old');
  await writeFile(path.join(bundled, 'ai-runner.js'), 'ai-old');

  const remote = {
    ...local,
    version: '2.2.34',
    files: { ...local.files, 'ai-runner.js': hash('ai-new') },
  };
  const requests = [];
  let aiBody = 'corrupt';
  const options = {
    bundled,
    version: local.version,
    storage: path.join(temp, 'desktop-updates'),
    fetcher: async url => {
      requests.push(url.pathname.replace(/^\/NoteComplete\//, ''));
      return new Response(url.pathname.endsWith('desktop-update.json') ? JSON.stringify(remote) : aiBody);
    },
  };

  const before = await desktopUpdater(options);
  await assert.rejects(before.check(), /checksum mismatch/);
  assert.equal((await desktopUpdater(options)).root, bundled);

  aiBody = 'ai-new';
  requests.length = 0;
  assert.equal(await before.check(), '2.2.34');
  assert.deepEqual(requests, ['desktop-update.json', 'desktop-files/ai-runner.js']);

  const after = await desktopUpdater(options);
  assert.equal(after.version, '2.2.34');
  assert.equal(await readFile(path.join(after.root, 'ai-runner.js'), 'utf8'), 'ai-new');
  assert.equal(await readFile(path.join(after.root, 'main.js'), 'utf8'), 'main-old');
  assert.equal(await after.check(), null);

  // Shell change requires a full reinstaller instead of partial JS upgrade.
  remote.native = { desktopShell: 'shell-v2' };
  remote.version = '2.2.35';
  requests.length = 0;
  assert.equal(await after.check(), null);
  assert.deepEqual(requests, ['desktop-update.json']);
});

test('readerUpdater accepts desktopShell match when allowDesktopShell is enabled', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'nc-reader-shell-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const bundled = path.join(temp, 'bundled');
  await mkdir(bundled);
  const local = {
    version: '2.2.33',
    native: { desktop: 'old-desktop-js', desktopShell: 'shell-v1' },
    files: { 'index.html': hash('v1') },
  };
  await writeFile(path.join(bundled, 'precache.json'), JSON.stringify(local));
  await writeFile(path.join(bundled, 'index.html'), 'v1');

  const remote = {
    version: '2.2.34',
    native: { desktop: 'new-desktop-js', desktopShell: 'shell-v1' },
    files: { 'index.html': hash('v2') },
  };
  const fetcher = async url => new Response(url.pathname.endsWith('reader-update.json') ? JSON.stringify(remote) : 'v2');

  const strict = await readerUpdater({ bundled, version: '2.2.33', storage: path.join(temp, 's1'), fetcher });
  assert.equal(await strict.check(), null);

  const shellAware = await readerUpdater({ bundled, version: '2.2.33', storage: path.join(temp, 's2'), fetcher, allowDesktopShell: true });
  assert.equal(await shellAware.check(), '2.2.34');
});
