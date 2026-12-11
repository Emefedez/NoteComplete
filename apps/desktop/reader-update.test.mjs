import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readerUpdater } from './reader-update.js';

const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

test('a reader update downloads only changed assets and becomes active on restart', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'nc-reader-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const bundled = path.join(temp, 'bundled');
  await mkdir(bundled);
  const local = { version: '2.1.69', native: { desktop: 'host' }, files: { 'index.html': hash('old'), 'main.js': hash('code') } };
  await writeFile(path.join(bundled, 'precache.json'), JSON.stringify(local));
  await writeFile(path.join(bundled, 'index.html'), 'old');
  await writeFile(path.join(bundled, 'main.js'), 'code');

  const remote = { ...local, version: '2.1.70', files: { ...local.files, 'index.html': hash('new') } };
  const requests = [];
  let body = 'corrupt';
  const options = {
    bundled, version: local.version, storage: path.join(temp, 'updates'),
    fetcher: async url => {
      requests.push(path.basename(url.pathname));
      return new Response(url.pathname.endsWith('reader-update.json') ? JSON.stringify(remote) : body);
    },
  };
  const before = await readerUpdater(options);
  await assert.rejects(before.check(), /checksum mismatch/);
  assert.equal((await readerUpdater(options)).root, bundled);

  body = 'new';
  requests.length = 0;
  assert.deepEqual(await Promise.all([before.check(), before.check()]), ['2.1.70', '2.1.70']);
  assert.deepEqual(requests, ['reader-update.json', 'app.html']);
  assert.equal(before.root, bundled);
  const after = await readerUpdater(options);
  assert.equal(after.version, '2.1.70');
  assert.equal(await readFile(path.join(after.root, 'index.html'), 'utf8'), 'new');
  assert.equal(await readFile(path.join(after.root, 'main.js'), 'utf8'), 'code');
  assert.equal(await after.check(), null);

  remote.native = { desktop: 'different' };
  remote.version = '2.1.71';
  requests.length = 0;
  assert.equal(await after.check(), null);
  assert.deepEqual(requests, ['reader-update.json']);
});
