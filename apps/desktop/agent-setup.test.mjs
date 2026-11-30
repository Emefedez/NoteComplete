import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { agentSetup, addCommand, connectOpenCode, hasSkillsInstalled, installSkillsFor, listBundledSkills, manualSteps, readMcpSettings, stableBinary, writeMcpSettings } from './agent-setup.js';

test('the bundled server is copied once to a stable folder and refreshed when it changes', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-agents-'));
  const bundled = path.join(dir, 'noteful');
  await writeFile(bundled, 'v1');
  const target = await stableBinary({ bundled, folder: path.join(dir, 'mcp') });
  assert.equal(target, path.join(dir, 'mcp', 'noteful'));
  assert.equal(await readFile(target, 'utf8'), 'v1');
  assert.ok((await stat(target)).mode & 0o100, 'executable');
  await writeFile(bundled, 'version 2');
  await stableBinary({ bundled, folder: path.join(dir, 'mcp') });
  assert.equal(await readFile(target, 'utf8'), 'version 2');
});

test('commands for each tool, and the manual steps', () => {
  assert.deepEqual(addCommand('claude', '/s/noteful'), ['mcp', 'add', '-s', 'user', 'notecomplete', '--', '/s/noteful', 'mcp']);
  assert.deepEqual(addCommand('codex', '/s/noteful'), ['mcp', 'add', 'notecomplete', '--', '/s/noteful', 'mcp']);
  assert.deepEqual(addCommand('muse', '/s/noteful'), ['mcp', 'add', 'notecomplete', '--user', '--', '/s/noteful', 'mcp']);
  assert.equal(addCommand('opencode', '/s'), null);
  assert.equal(manualSteps('claude', '/My Apps/noteful'), "claude mcp add -s user notecomplete -- '/My Apps/noteful' mcp");
  assert.match(manualSteps('antigravity', '/s/noteful'), /^agy mcp add notecomplete/);
  assert.match(manualSteps('opencode', '/s/noteful'), /"command": \[\s*"\/s\/noteful",\s*"mcp"/);
});

test('Muse reads user registrations and installs skills through its CLI', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-muse-agents-'));
  const muse = path.join(dir, 'muse');
  const skillsDir = path.resolve(import.meta.dirname, '../../skills');
  const bundled = await listBundledSkills(skillsDir);
  await writeFile(muse, `#!/bin/sh
case "$1 $2" in
  'mcp list') if [ -f "${dir}/server" ]; then
    printf '{"servers":[{"name":"notecomplete","enabled":true,"type":"stdio","command":"%s","args":["mcp"]}]}\n' "$(cat "${dir}/server")"
  else echo '{"servers":[]}'; fi;;
  'mcp add') [ "$4" = --user ] && [ "$7" = mcp ] && printf '%s' "$6" > "${dir}/server";;
  'mcp remove') [ "$4" = --user ] && rm "${dir}/server";;
  'skills install') [ "$4" = --scope ] && [ "$5" = user ] && basename "$3" >> "${dir}/installed";;
  'skills list') if [ -f "${dir}/installed" ]; then
    echo '${JSON.stringify({ skills: bundled.map(id => ({ id })) })}'
  else echo '{"skills":[]}'; fi;;
esac
`, { mode: 0o755 });
  let server = '/Old App/noteful';
  const agents = agentSetup({ tools: async () => ({ muse }), server: () => server, skillsDir, home: dir });
  const state = async () => (await agents.status()).find(tool => tool.id === 'muse');
  assert.equal((await state()).connected, false);
  assert.deepEqual((await agents.connect('muse')).skills, bundled);
  assert.equal((await state()).skillsInstalled, true);
  assert.equal((await state()).connected, true);
  server = '/New App/noteful';
  assert.equal((await state()).elsewhere, true);
  await agents.connect('muse');
  assert.equal((await state()).connected, true);
});

test('OpenCode keeps its other settings and gets a backup', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'nc-home-'));
  const dir = path.join(home, '.config', 'opencode');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'opencode.json'), JSON.stringify({ model: 'anthropic/x', mcp: { other: { type: 'local', command: ['o'] } } }));
  await connectOpenCode('/s/noteful', home);
  const config = JSON.parse(await readFile(path.join(dir, 'opencode.json'), 'utf8'));
  assert.equal(config.model, 'anthropic/x');
  assert.deepEqual(config.mcp.other, { type: 'local', command: ['o'] });
  assert.deepEqual(config.mcp.notecomplete, { type: 'local', command: ['/s/noteful', 'mcp'], enabled: true });
  assert.ok(await stat(path.join(dir, 'opencode.json.bak')));
  await writeFile(path.join(dir, 'opencode.json'), '{ // a comment\n}');
  await assert.rejects(connectOpenCode('/s/noteful', home), /by hand/);
  const fresh = await mkdtemp(path.join(tmpdir(), 'nc-home-'));
  await connectOpenCode('/s/noteful', fresh);
  assert.ok(JSON.parse(await readFile(path.join(fresh, '.config', 'opencode', 'opencode.json'), 'utf8')).mcp.notecomplete);
});

test('status and connect drive the tools own commands, replacing an old registration', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-fake-'));
  const log = path.join(dir, 'log');
  // A fake claude: `mcp get` reports what was last added; `mcp add` remembers it.
  const claude = path.join(dir, 'claude');
  await writeFile(claude, `#!/bin/sh\necho "$@" >> ${log}\nstate=${dir}/claude-state\ncase "$2" in\n get) [ -f $state ] && echo "notecomplete:\\n  Command: $(cat $state)" && exit 0; exit 1;;\n add) echo "$7" > $state;;\n remove) rm -f $state;;\nesac\n`);
  await chmod(claude, 0o755);
  const home = path.join(dir, 'home');
  let server = '/old/noteful';
  const agents = agentSetup({ tools: async () => ({ claude, codex: null, antigravity: null, opencode: null }), server: () => server, home });
  await agents.connect('claude');
  let s = await agents.status();
  assert.deepEqual(s.find((t) => t.id === 'claude'), { id: 'claude', label: 'Claude Code', installed: true, connected: true, elsewhere: false, manual: "claude mcp add -s user notecomplete -- /old/noteful mcp" });
  assert.equal(s.find((t) => t.id === 'codex').installed, false);
  server = '/new/noteful';
  s = await agents.status();
  assert.equal(s.find((t) => t.id === 'claude').elsewhere, true, 'registered at another path');
  await agents.connect('claude');
  assert.equal((await agents.status()).find((t) => t.id === 'claude').connected, true);
  assert.match(await readFile(log, 'utf8'), /mcp remove -s user notecomplete/);
  await assert.rejects(agents.connect('codex'), /not found/);
  await assert.rejects(agents.connect('shell'), /Unknown/);
  // OpenCode needs no binary to be configured.
  await agents.connect('opencode');
  assert.equal((await agents.status()).find((t) => t.id === 'opencode').connected, true);
});

test('MCP settings default to aiFormat=both and persist atomically', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-mcp-settings-'));
  const file = path.join(dir, 'nested', 'mcp-settings.json');
  assert.deepEqual(await readMcpSettings(file), { aiFormat: 'both', preferMarkdown: false });
  assert.deepEqual(await writeMcpSettings(file, { aiFormat: 'markdown' }), { aiFormat: 'markdown', preferMarkdown: true });
  assert.deepEqual(await readMcpSettings(file), { aiFormat: 'markdown', preferMarkdown: true });
  assert.equal(JSON.parse(await readFile(file, 'utf8')).aiFormat, 'markdown');
  assert.deepEqual(await writeMcpSettings(file, { aiFormat: 'ink' }), { aiFormat: 'ink', preferMarkdown: false });
  assert.deepEqual(await readMcpSettings(file), { aiFormat: 'ink', preferMarkdown: false });
  assert.deepEqual(await writeMcpSettings(file, { preferMarkdown: false }), { aiFormat: 'both', preferMarkdown: false });
  assert.deepEqual(await readMcpSettings(file), { aiFormat: 'both', preferMarkdown: false });
});

test('bundled NoteComplete skills are discovered and installed for each AI harness', async () => {
  const skillsDir = path.resolve(import.meta.dirname, '../../skills');
  const bundled = await listBundledSkills(skillsDir);
  assert.deepEqual(bundled, ['notecomplete-audio-notes', 'notecomplete-handwriting-study', 'notecomplete-markdown-prefabs']);
  const home = await mkdtemp(path.join(tmpdir(), 'nc-skills-home-'));
  await mkdir(path.join(home, '.gemini'), { recursive: true });
  assert.equal(await hasSkillsInstalled('claude', { skillsDir, home }), false);
  const res = await installSkillsFor('antigravity', { skillsDir, home });
  assert.equal(res.installed.length, 3);
  assert.equal(await hasSkillsInstalled('antigravity', { skillsDir, home }), true);
  assert.ok(await stat(path.join(home, '.agents', 'skills', 'notecomplete-audio-notes', 'SKILL.md')));
  assert.ok(await stat(path.join(home, '.gemini', 'skills', 'notecomplete-audio-notes', 'SKILL.md')));
  await installSkillsFor('claude', { skillsDir, home });
  assert.equal(await hasSkillsInstalled('claude', { skillsDir, home }), true);
});
