import test from 'node:test';
import assert from 'node:assert/strict';
import { WSLRuntime } from '../../agent-runtime/runtimes/wsl-runtime.js';

test('WSL discovers localized distributions and chooses the default WSL2 distro', async () => {
  const output = '\uFEFF  NOMBRE          ESTADO           VERSIÓN\r\n  Debian          Detenido         1\r\n* Ubuntu Dev      En ejecución     2\r\n';
  const runtime = new WSLRuntime({ execFn: async (_, args) => ({
    stdout: args[0] === '--list' ? Buffer.from(output, 'utf16le') : '',
  }) });
  const env = await runtime.getEnvironment();
  assert.equal(env.wslInstalled, true);
  assert.equal(env.distro.name, 'Ubuntu Dev');
  assert.equal(env.distro.isDefault, true);
  assert.equal(env.distro.state, 'En ejecución');
  assert.equal(env.distros[0].wsl2, false);
});

test('a failed WSL query does not recommend reinstalling WSL', async () => {
  const runtime = new WSLRuntime({ execFn: async () => { throw new Error('Access is denied'); } });
  assert.match((await runtime.getEnvironment()).installGuide, /--list --verbose/);
});
