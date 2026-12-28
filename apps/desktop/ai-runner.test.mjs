import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { aiRunner, invocation } from './ai-runner.js';

test('each provider gets minimal permissions and its own output format', () => {
  const claude = invocation('claude', { prompt: 'Q', images: ['/t/01.png'], dir: '/t', model: '', mcp: '/app/noteful' });
  assert.deepEqual(claude.args.slice(0, 8), ['-p', '--output-format', 'json', '--add-dir', '/t', '--strict-mcp-config', '--allowedTools', 'Read']);
  assert.ok(claude.args.includes('mcp__notecomplete'));
  assert.match(claude.stdin, /\/t\/01\.png/);
  assert.equal(claude.parse('{"result":"ok"}'), 'ok');
  const agy = invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: 'x' });
  assert.equal(agy.parse('{"response":"hi","status":"SUCCESS"}'), 'hi');
  assert.ok(!agy.args.includes('--dangerously-skip-permissions'));
  const codex = invocation('codex', { prompt: 'Q', images: ['/t/01.png'], dir: '/t', model: '' });
  assert.ok(codex.args.includes('read-only') && codex.args.includes('-i'));
  const withPdf = invocation('codex', { prompt: 'Q', images: ['/t/01.png', '/t/02-source.pdf'], dir: '/t', model: '' });
  assert.equal(withPdf.args.filter(a => a === '-i').length, 1);
  assert.match(withPdf.stdin, /Attached files[\s\S]*02-source\.pdf/);
  assert.match(invocation('claude', { prompt: 'Q', images: ['/t/01-source.pdf'], dir: '/t', model: '' }).stdin, /01-source\.pdf/);
  assert.throws(() => invocation('shell', { prompt: 'Q', images: [], dir: '/t' }));
});

test('Codex can inspect pages and insert prefabs without an interactive approval prompt', () => {
  const call = invocation('codex', { prompt: 'Insert a table', images: [], dir: '/t', mcp: '/app/noteful' });
  const config = call.args.flatMap((arg, index) => arg === '-c' ? [call.args[index + 1]] : []);
  for (const tool of ['list_notes', 'note_outline', 'page_text', 'page_image', 'page_layout', 'search_note', 'read_notes', 'add_prefab']) {
    assert.ok(config.includes(`mcp_servers.notecomplete.tools.${tool}.approval_mode="approve"`));
  }
  assert.equal(call.args[call.args.indexOf('--sandbox') + 1], 'read-only');
  assert.ok(!config.some(entry => entry.includes('default_tools_approval_mode')));
  assert.ok(!config.some(entry => entry.includes('drive_')));
  const withoutMcp = invocation('codex', { prompt: 'Q', images: [], dir: '/t' });
  assert.ok(!withoutMcp.args.includes('-c'));
});

test('runs a provider in a temporary folder, passes images and cleans up', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-fake-'));
  const fake = path.join(bin, 'claude');
  await writeFile(fake, '#!/bin/sh\nprompt=$(cat)\nprintf \'{"result":"%s"}\' "$(printf %s "$prompt" | grep -c png) images in $(pwd | grep -c notecomplete-ai)"\n');
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: fake, antigravity: null, codex: null }) });
  assert.deepEqual((await runner.providers()).map(p => [p.id, p.available]), [['claude', true], ['antigravity', false], ['codex', false], ['opencode', false], ['muse', false], ['t3code', false]]);
  const png = new Uint8Array([137, 80, 78, 71]);
  const { text } = await runner.run('w1', { provider: 'claude', prompt: 'Cards please', images: [{ bytes: png, type: 'image/png', label: 'p1' }, { bytes: png, type: 'image/png', label: 'p2' }] });
  assert.equal(text, '2 images in 1');
  await assert.rejects(runner.run('w1', { provider: 'antigravity', prompt: 'x' }), /not found/);
  await assert.rejects(runner.run('w1', { provider: 'claude', prompt: '' }), /Empty/);
  await assert.rejects(runner.run('w1', { provider: 'claude', prompt: 'x', images: [{ bytes: png, type: 'text/html' }] }), /Invalid page image/);
  await assert.rejects(runner.run('w1', { provider: 'claude', prompt: 'x', model: 'a; rm -rf' }), /Invalid model/);
});

test('Muse gets a private prompt file and streams only the answer text', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-fake-muse-'));
  const fake = path.join(dir, 'muse');
  await writeFile(fake, `#!/bin/sh
if [ "$1" = mcp ]; then
  echo '{"servers":[]}'
  exit
fi
while [ "$#" -gt 0 ]; do
  case "$1" in
    --prompt-file) grep -q 'Cards please' "$2" || exit 1;;
    --image) test -f "$2" || exit 2;;
    -c) case "$2" in mcpServers.notecomplete_embedded=*) ;; *) exit 3;; esac;;
  esac
  shift
done
echo '{"payload_type":"run.output.delta","payload":{"text":"Hello"}}'
echo '{"payload_type":"run.terminal.completed","payload":{"text":"Hello"}}'
`, { mode: 0o755 });
  const call = invocation('muse', { prompt: 'Q', images: [], dir, mcp: '/app/noteful', museServerReady: true });
  assert.ok(!call.args.includes('-c'), 'uses the existing NoteComplete server');
  assert.throws(() => call.parse('{"payload_type":"run.terminal.failed","payload":{"reason":"Usage limit reached"}}'), /Usage limit/);
  const workspace = path.join(dir, 'work');
  const runner = aiRunner({ tools: async () => ({ muse: fake }), mcpBinary: '/app/noteful', museWorkspace: workspace });
  assert.equal((await runner.providers()).find(p => p.id === 'muse').available, true);
  const deltas = [];
  const result = await runner.run('w1', {
    provider: 'muse', prompt: 'Cards please', notePath: '/files/test.md',
    images: [{ bytes: new Uint8Array([137, 80, 78, 71]), type: 'image/png' }],
  }, delta => deltas.push(delta));
  assert.deepEqual(result, { text: 'Hello' });
  assert.deepEqual(deltas, ['Hello']);
  assert.deepEqual(await readdir(workspace), []);
});

test('requests run side by side and Stop cancels only its own tag', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-fake-'));
  const fake = path.join(bin, 'claude');
  await writeFile(fake, '#!/bin/sh\ncat >/dev/null\nsleep 0.4\nprintf \'{"result":"done"}\'\n');
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: fake, antigravity: null, codex: null }) });
  const started = Date.now();
  const batches = [1, 2, 3].map(() => runner.run('w1', { provider: 'claude', prompt: 'x', tag: 'study' }));
  const chat = runner.run('w1', { provider: 'claude', prompt: 'x', tag: 'chat' });
  await assert.rejects(runner.run('w1', { provider: 'claude', prompt: 'x' }), /Too many/);
  await new Promise(r => setTimeout(r, 100));
  runner.cancel('w1', 'study');
  for (const r of await Promise.allSettled(batches)) assert.match(r.reason?.message, /stopped/);
  assert.equal((await chat).text, 'done');
  assert.ok(Date.now() - started < 1500, 'requests ran in parallel');
  await assert.rejects(runner.run('w1', { provider: 'claude', prompt: 'x', tag: 'a b' }), /Invalid request tag/);
});

test('closing a window stops all its requests at once and leaves nothing behind', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-fake-'));
  const fake = path.join(bin, 'claude');
  await writeFile(fake, '#!/bin/sh\ncat >/dev/null\nexec sleep 60\n');
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: fake, antigravity: null, codex: null }) });
  const started = Date.now();
  const runs = [runner.run('gone', { provider: 'claude', prompt: 'x', tag: 'study' }), runner.run('gone', { provider: 'claude', prompt: 'x', tag: 'chat' })];
  const other = runner.run('kept', { provider: 'claude', prompt: 'x' });
  other.catch(() => {});
  await new Promise(r => setTimeout(r, 200));
  assert.equal(runner.owners(), 2);
  runner.cancel('gone');
  for (const r of await Promise.allSettled(runs)) assert.match(r.reason?.message, /stopped/);
  assert.ok(Date.now() - started < 5000, 'the processes were killed, not waited for');
  assert.equal(runner.owners(), 1, 'the closed window is forgotten; the other keeps running');
  runner.cancel('kept');
  await assert.rejects(other, /stopped/);
  assert.equal(runner.owners(), 0);
});

test('processes that ignore SIGTERM are killed with SIGKILL on cancel', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-unresponsive-'));
  const fake = path.join(bin, 'claude');
  await writeFile(fake, '#!/bin/sh\ntrap "" TERM\ncat >/dev/null\nexec sleep 60\n');
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: fake, antigravity: null, codex: null }) });
  const run = runner.run('w1', { provider: 'claude', prompt: 'x' });
  await new Promise(r => setTimeout(r, 100));
  const started = Date.now();
  runner.cancel('w1');
  await assert.rejects(run, /stopped/);
  assert.ok(Date.now() - started < 6000, 'escalated to SIGKILL within grace period');
  assert.equal(runner.owners(), 0);
});

test('a provider that writes a complete answer before hanging or dying on exit is preserved', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-exitcrash-'));
  const fake = path.join(bin, 'claude');
  await writeFile(fake, '#!/bin/sh\nprintf \'{"result":"recovered answer"}\\n\'\nexit 1\n');
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: fake, antigravity: null, codex: null }) });
  const res = await runner.run('w1', { provider: 'claude', prompt: 'x'.repeat(256 * 1024) });
  assert.equal(res.text, 'recovered answer');
});

test('Antigravity model listing is parsed into ids and labels', async () => {
  const { parseAgyModels } = await import('./ai-runner.js');
  assert.deepEqual(parseAgyModels('Fetching available models...\ngemini-4-argon-high\tGemini 4 Argon (High)\nclaude-opus-5-5-low\tClaude Opus 5.5 (Low)\n'),
    [{ id: 'gemini-4-argon-high', label: 'Gemini 4 Argon (High)' }, { id: 'claude-opus-5-5-low', label: 'Claude Opus 5.5 (Low)' }]);
  const runner = aiRunner({ tools: async () => ({ claude: '/bin/true', antigravity: null, codex: null }) });
  assert.equal((await runner.models('claude'))[0].id, 'opus');
  assert.deepEqual(await runner.models('antigravity'), []);
});

test('streamed answers arrive in pieces and end with the full answer', async () => {
  const { streamLine } = await import('./ai-runner.js');
  assert.deepEqual(streamLine('claude', '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"uno "}}}'), { delta: 'uno ' });
  assert.deepEqual(streamLine('claude', '{"type":"result","result":"uno dos"}'), { final: 'uno dos' });
  assert.deepEqual(streamLine('antigravity', '{"event":"step_update","step_update":{"step_type":"agent_response","text_delta":"uno\\n"}}'), { delta: 'uno\n' });
  assert.deepEqual(streamLine('antigravity', '{"event":"result","result":{"response":"uno dos"}}'), { final: 'uno dos' });
  assert.deepEqual(streamLine('claude', 'not json'), {});
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-fake-'));
  const fake = path.join(bin, 'claude');
  const piece = t => `{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"${t}"}}}`;
  await writeFile(fake, `#!/bin/sh\ncat >/dev/null\necho '${piece('Hola ')}'\nsleep 0.2\necho '${piece('mundo')}'\nsleep 0.2\necho '{"type":"result","result":"Hola mundo"}'\n`);
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: fake, antigravity: null, codex: null }) });
  const seen = [];
  const { text } = await runner.run('w1', { provider: 'claude', prompt: 'x' }, d => seen.push([d, Date.now()]));
  assert.equal(text, 'Hola mundo');
  assert.deepEqual(seen.map(s => s[0]), ['Hola ', 'mundo']);
  assert.ok(seen[1][1] - seen[0][1] >= 150, 'pieces arrive as they are written');
});

test('Antigravity gets the note server as a plugin in its own workspace', () => {
  const agy = invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: '', mcp: '/app/noteful' });
  const [manifest, config] = agy.files;
  assert.equal(manifest[0], '.agents/plugins/notecomplete/plugin.json');
  assert.deepEqual(JSON.parse(config[1]).mcpServers.notecomplete, { command: '/app/noteful', args: ['mcp'] });
  assert.deepEqual(invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: '' }).files, []);
});

test('models are kept, asked again when fresh, and opening several pickers asks once', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-agy-'));
  const fake = path.join(bin, 'agy'), count = path.join(bin, 'count');
  await writeFile(count, '0');
  await writeFile(fake, `#!/bin/sh\nn=$(($(cat ${count}) + 1)); echo $n > ${count}; sleep 0.2\nprintf 'gemini-%s\\tGemini %s\\n' $n $n\n`);
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: null, antigravity: fake, codex: null }) });
  assert.deepEqual(await runner.models('antigravity'), [{ id: 'gemini-1', label: 'Gemini 1' }]);
  assert.deepEqual(await runner.models('antigravity'), [{ id: 'gemini-1', label: 'Gemini 1' }], 'kept without fresh');
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => runner.models('antigravity', { fresh: true })));
  assert.deepEqual([a[0].id, b[0].id, c[0].id], ['gemini-2', 'gemini-2', 'gemini-2'], 'one request for pickers opening together');
  assert.equal((await runner.models('antigravity', { fresh: true }))[0].id, 'gemini-3');
});

test('OpenCode gets the prompt on stdin, images as files and the note server in its inline config', async () => {
  const { openCodeAnswer, parseOpenCodeModels } = await import('./ai-runner.js');
  const call = invocation('opencode', { prompt: 'Q', images: ['/t/01.png', '/t/02-source.pdf'], dir: '/t', model: 'anthropic/claude-sonnet-5-5', mcp: '/app/noteful' });
  assert.deepEqual(call.args, ['run', '--format', 'json', '-m', 'anthropic/claude-sonnet-5-5', '-f', '/t/01.png']);
  assert.match(call.stdin, /^Q[\s\S]*Attached files[\s\S]*02-source\.pdf/);
  const config = JSON.parse(call.env.OPENCODE_CONFIG_CONTENT);
  assert.deepEqual(config.mcp.notecomplete, { type: 'local', command: ['/app/noteful', 'mcp'], enabled: true });
  assert.deepEqual(config.permission, { edit: 'deny', bash: 'deny', webfetch: 'deny' });
  assert.equal(JSON.parse(invocation('opencode', { prompt: 'Q', images: [], dir: '/t' }).env.OPENCODE_CONFIG_CONTENT).mcp, undefined);
  const text = t => JSON.stringify({ type: 'text', part: { type: 'text', text: t } });
  const out = [text('Let me read page 2.'), '{"type":"tool_use","part":{"tool":"notecomplete_page_text"}}', text('Mitosis has'), text('four phases.'), '{"type":"step_finish"}'].join('\n');
  assert.equal(openCodeAnswer(out), 'Mitosis has\n\nfour phases.');
  assert.equal(openCodeAnswer(text('Hi')), 'Hi');
  assert.equal(openCodeAnswer(`${text('Fixing the gap')}\n{"type":"tool_use","part":{"tool":"edit","state":{"input":{}}}}`), 'Fixing the gap');
  assert.throws(() => openCodeAnswer('{"type":"error","error":{"name":"ProviderAuthError","data":{"message":"no key"}}}'), /no key/);
  assert.equal(call.failure('{"type":"error","error":{"message":"Model not found"}}\n'), 'Model not found');
  assert.deepEqual(parseOpenCodeModels('anthropic/claude-opus-5-5\nopenrouter/meta/llama-4:free\n\nnot a model\nvertex/claude@2026#high\n').map(m => m.id),
    ['anthropic/claude-opus-5-5', 'openrouter/meta/llama-4:free', 'vertex/claude@2026#high']);
});

test('a fake OpenCode streams its text parts and its error message reaches the reader', async () => {
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-oc-'));
  const fake = path.join(bin, 'opencode');
  await writeFile(fake, `#!/bin/sh
prompt=$(cat | head -n 1)
case "$prompt" in fail*) echo '{"type":"error","error":{"name":"UnknownError","data":{"message":"Model not found: x/y"}}}'; exit 1;; esac
echo '{"type":"text","part":{"text":"Reading."}}'
sleep 0.2
echo '{"type":"tool_use","part":{}}'
printf '{"type":"text","part":{"text":"%s %s"}}\\n' "$prompt" "$(printf %s "$OPENCODE_CONFIG_CONTENT" | grep -c deny)"
`);
  await chmod(fake, 0o755);
  const runner = aiRunner({ tools: async () => ({ claude: null, antigravity: null, codex: null, opencode: fake }) });
  assert.ok((await runner.providers()).find(p => p.id === 'opencode').available);
  const seen = [];
  const { text } = await runner.run('w1', { provider: 'opencode', prompt: 'Hola', model: 'anthropic/claude-haiku-5-5' }, d => seen.push(d));
  assert.equal(text, 'Hola 1');
  assert.deepEqual(seen, ['Reading.\n\n', 'Hola 1\n\n']);
  await assert.rejects(runner.run('w1', { provider: 'opencode', prompt: 'fail' }), /OpenCode failed: Model not found: x\/y/);
});

test('stream lines report thinking and file reads as activity, not answer text', async () => {
  const { streamLine } = await import('./ai-runner.js');
  assert.deepEqual(streamLine('claude', '{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"hmm"}}}'), { activity: 'Thinking…' });
  assert.deepEqual(streamLine('claude', '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":"/tmp/x/img-001.png"}}]}}'), { activity: 'Reading img-001.png…' });
  assert.deepEqual(streamLine('claude', '{"type":"assistant","message":{"content":[{"type":"text","text":"hi"}]}}'), {});
});

test('Antigravity gets the notecomplete plugin only when its own settings lack the server', async () => {
  const { antigravityHasServer } = await import('./ai-runner.js');
  const withPlugin = invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: '', mcp: '/app/noteful' });
  assert.equal(withPlugin.files.length, 2);
  const without = invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: '', mcp: '/app/noteful', agyHasServer: true });
  assert.deepEqual(without.files, []);
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const os = await import('node:os'), path = await import('node:path');
  const home = await mkdtemp(path.join(os.tmpdir(), 'agy-'));
  assert.equal(await antigravityHasServer(home), false);
  await mkdir(path.join(home, '.gemini', 'config'), { recursive: true });
  const file = path.join(home, '.gemini', 'config', 'mcp_config.json');
  await writeFile(file, JSON.stringify({ mcpServers: { notecomplete: { command: '/x/noteful', args: ['mcp'] } } }));
  assert.equal(await antigravityHasServer(home), true);
  await writeFile(file, JSON.stringify({ mcpServers: { notecomplete: { command: '/x/noteful', disabled: true } } }));
  assert.equal(await antigravityHasServer(home), false);
  await rm(home, { recursive: true, force: true });
});

test('Antigravity allows notecomplete MCP tools in headless mode, offloads long prompts, and reports denied permissions', async () => {
  const { antigravityAnswer, antigravityFailure } = await import('./ai-runner.js');
  const withMcp = invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: '', mcp: '/app/noteful', stream: true });
  const settingsIdx = withMcp.args.indexOf('--settings');
  assert.ok(settingsIdx >= 0, 'passes --settings when MCP is enabled');
  assert.deepEqual(JSON.parse(withMcp.args[settingsIdx + 1]), { permissions: { allow: ['mcp(notecomplete/*)'] } });
  assert.ok(!withMcp.args.includes('--dangerously-skip-permissions'));
  const withoutMcp = invocation('antigravity', { prompt: 'Q', images: [], dir: '/t', model: '' });
  assert.equal(withoutMcp.args.includes('--settings'), false);

  const big = invocation('antigravity', { prompt: 'x'.repeat(25000), images: [], dir: '/t', model: '', mcp: '/app/noteful', agyHasServer: true });
  assert.equal(big.files.length, 1);
  assert.equal(big.files[0][0], 'prompt.md');
  assert.equal(big.files[0][1].length, 25000);
  assert.ok(big.args[big.args.indexOf('-p') + 1].length < 500);

  const deniedStream = [
    '{"event":"step_update","step_update":{"step_index":1,"step_type":"tool","tool_name":"call_mcp_tool"}}',
    '{"event":"result","result":{"status":"SUCCESS","response":"","denied_actions":[{"action":"mcp","display_name":"McpTool"}]}}',
  ].join('\n');
  assert.equal(antigravityAnswer(deniedStream, true), '');
  assert.match(antigravityFailure(deniedStream, true), /permission.*mcp/i);

  const deltaFallback = [
    '{"event":"step_update","step_update":{"step_index":1,"step_type":"agent_response","text_delta":"Hola "}}',
    '{"event":"step_update","step_update":{"step_index":1,"step_type":"agent_response","text_delta":"mundo"}}',
    '{"event":"result","result":{"status":"SUCCESS","response":""}}',
  ].join('\n');
  assert.equal(antigravityAnswer(deltaFallback, true), 'Hola mundo');
});

test('Antigravity retries with the first available model when no default plan model is configured', async (t) => {
  if (process.platform === 'win32') return t.skip('POSIX shell stub');
  const bin = await mkdtemp(path.join(tmpdir(), 'nc-agy-model-'));
  const fake = path.join(bin, 'agy');
  const log = path.join(bin, 'calls.log');
  await writeFile(fake, `#!/bin/sh
if [ "$1" = models ]; then
  printf 'gemini-4-neon-high\\tGemini Neon (High)\\n'
  exit 0
fi
model=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = --model ]; then model="$2"; shift; fi
  shift
done
printf '%s\\n' "\${model:-none}" >> "${log}"
if [ -z "$model" ]; then
  echo 'error: failed to construct executor: plan model not specified; you must specify a valid model' >&2
  exit 1
fi
printf '{"event":"result","result":{"status":"SUCCESS","response":"ok:%s"}}\\n' "$model"
`, { mode: 0o755 });
  const runner = aiRunner({ tools: async () => ({ claude: null, antigravity: fake, codex: null }) });
  const first = await runner.run('w1', { provider: 'antigravity', prompt: 'Q1' }, () => {});
  assert.equal(first.text, 'ok:gemini-4-neon-high');
  const second = await runner.run('w1', { provider: 'antigravity', prompt: 'Q2' }, () => {});
  assert.equal(second.text, 'ok:gemini-4-neon-high');
  const calls = await (await import('node:fs/promises')).readFile(log, 'utf8');
  assert.deepEqual(calls.trim().split('\n'), ['none', 'gemini-4-neon-high', 'gemini-4-neon-high']);
});
