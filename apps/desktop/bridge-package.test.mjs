import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('desktop packaging includes the bridge directly from a clean checkout', async () => {
  const { build } = JSON.parse(await readFile(new URL('./package.json', import.meta.url)));
  const runtime = build.files.find((entry) => entry.to === 'agent-runtime');
  assert.equal(runtime?.from, '../../agent-runtime');
  assert.ok(runtime.filter.includes('**/*.js'));
  for (const [file, name] of [
    ['runtimes/index.js', 'createAgentRuntime'],
    ['api/bridge-server.js', 'startAgentBridgeServer'],
    ['api/device-sync.js', 'createDeviceSync'],
  ]) {
    const module = await import(new URL(runtime.from + '/' + file, import.meta.url));
    assert.equal(typeof module[name], 'function');
  }
});
