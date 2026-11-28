import test from 'node:test';
import assert from 'node:assert/strict';
import { readCloudSaveSetting, writeCloudSaveSetting } from './cloud-save.js';

test('the cloud-save setting remembers a destination, never credentials', () => {
  const values = new Map();
  const store = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
  assert.deepEqual(readCloudSaveSetting(store), {});
  writeCloudSaveSetting({ provider: 'drive', folder: 'abc', remember: true }, store);
  assert.deepEqual(readCloudSaveSetting(store), { provider: 'drive', folder: 'abc', remember: true });
  assert.ok(![...values.values()].some((v) => /token|password|secret/i.test(v)));
});
