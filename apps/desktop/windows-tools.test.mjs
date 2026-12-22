import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { findWindowsTools } from './ai-runner.js';
import { agentSetup } from './agent-setup.js';

test('Windows setup finds native tools without running npm shims or desktop launchers', async t => {
  const home = await mkdtemp(path.join(tmpdir(), 'nc tools '));
  t.after(() => rm(home, { recursive: true, force: true }));
  const put = async (file, data = '') => {
    const target = path.join(home, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data, { mode: 0o755 });
    return target;
  };
  await put('npm/codex.cmd');
  await put('npm/antigravity.exe');
  const codex = await put('npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe');
  const muse = await put('Programs/muse/muse-bin-1.5.exe');
  await put('Programs/muse/.muse-version', '1.5\n');
  const found = await findWindowsTools({ APPDATA: home, LOCALAPPDATA: home }, home, 'x64');
  assert.equal(found.codex, codex);
  assert.equal(found.muse, muse);
  assert.equal(found.antigravity, null);
  const server = 'C:\\User Files\\noteful.exe';
  const setup = agentSetup({ tools: async () => ({ codex }), server: () => server, home });
  for (const value of ["'" + server + "'", JSON.stringify(server)]) {
    await put('.codex/config.toml', '[mcp_servers.notecomplete]\ncommand = ' + value);
    assert.ok((await setup.status()).find(tool => tool.id === 'codex').connected);
  }
});
