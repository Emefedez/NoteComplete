import { execFile, spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { terminateProcess } from './terminate-process.js';

const MUSE_ENV = { MUSE_NO_AUTO_UPDATE: '1' };

export const PROVIDERS = {
  claude: { label: 'Claude Code', names: ['claude'] },
  antigravity: { label: 'Antigravity', names: ['agy', 'antigravity'] },
  codex: { label: 'Codex', names: ['codex'] },
  opencode: { label: 'OpenCode', names: ['opencode'] },
  muse: { label: 'Muse Code', names: ['muse'] },
  t3code: { label: 'T3 Code', names: ['t3code', 't3-code'] },
};

export const DOC_GEN_TAGS = new Set([
  'exam',
  'exam-plan',
  'solve-split',
  'solve-chunk',
  'expand-exam',
  'expand-note',
  'batch-notes',
  'handwriting',
]);

// Node cannot execFile npm's .cmd shims. Use the native binaries they wrap.
export async function findWindowsTools(env = process.env, home = homedir(), arch = process.arch) {
  const dirs = (env.PATH || '').split(';').map(d => d.replace(/^"|"$/g, '')).filter(d => path.isAbsolute(d));
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  dirs.push(path.join(home, '.local', 'bin'), path.join(local, 'agy', 'bin'));
  if (env.APPDATA) dirs.push(path.join(env.APPDATA, 'npm'));
  const target = arch === 'arm64' ? 'aarch64' : 'x86_64';
  const npm = {
    claude: '@anthropic-ai/claude-code/bin/claude.exe',
    codex: `@openai/codex/node_modules/@openai/codex-win32-${arch}/vendor/${target}-pc-windows-msvc/bin/codex.exe`,
    opencode: 'opencode-ai/bin/opencode.exe',
  };
  const muse = path.join(local, 'Programs', 'muse');
  const version = (await readFile(path.join(muse, '.muse-version'), 'utf8').catch(() => '')).trim();
  const tools = { ...PROVIDERS, voxtype: { names: ['voxtype'] }, ffmpeg: { names: ['ffmpeg'] } };
  return Object.fromEntries(await Promise.all(Object.entries(tools).map(async ([id, { names }]) => {
    const candidates = new Set();
    for (const dir of dirs) {
      for (const name of names) {
        if (name !== 'antigravity') candidates.add(path.join(dir, name + '.exe'));
      }
      if (npm[id]) candidates.add(path.join(dir, 'node_modules', npm[id]));
    }
    if (id === 'muse' && /^[\w.+-]+$/.test(version)) candidates.add(path.join(muse, `muse-bin-${version}.exe`));
    for (const file of candidates) {
      if (await access(file, constants.X_OK).then(() => true, () => false)) return [id, file];
    }
    return [id, null];
  })));
}

export function findTools(shell = process.env.SHELL || '/bin/bash') {
  if (process.platform === 'win32') return findWindowsTools();
  const names = [...Object.values(PROVIDERS).flatMap(p => p.names), 'voxtype', 'ffmpeg'];
  const script = names.map(n => `printf '%s=%s\\n' ${n} "$(command -v ${n} 2>/dev/null)"`).join('; ');
  return new Promise(resolve => {
    execFile(shell, ['-lic', script], { timeout: 15000, env: { ...process.env, TERM: 'dumb' } }, (_error, stdout = '') => {
      const found = Object.fromEntries(stdout.split('\n').map(l => l.match(/^([\w-]+)=(\/\S+)$/)).filter(Boolean).map(m => [m[1], m[2]]));
      resolve({ ...Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, p.names.map(n => found[n]).find(Boolean) || null])), voxtype: found.voxtype || null, ffmpeg: found.ffmpeg || null });
    });
  });
}

export function toolActivity(name, input = {}) {
  const file = input?.file_path || input?.filePath || input?.path;
  const base = typeof file === 'string' ? file.split(/[\\/]/).pop() : '';
  if (/read/i.test(String(name || '')) && base) return `Reading ${base}…`;
  return `Using ${String(name || 'a tool').replace(/^mcp__\w+__/, '')}…`;
}

export function streamLine(provider, line) {
  let value;
  try { value = JSON.parse(line); } catch { return {}; }
  if (provider === 'claude') {
    if (value.type === 'result') return { final: value.result };
    if (value.type === 'system' && value.subtype === 'init') return { activity: `Claude Code started${value.model ? ` (${value.model})` : ''}…` };
    if (value.type === 'assistant') {
      const use = (value.message?.content || []).find(c => c?.type === 'tool_use');
      if (use) return { activity: toolActivity(use.name, use.input) };
      return {};
    }
    const e = value.type === 'stream_event' ? value.event : null;
    if (e?.type === 'content_block_start' && e.content_block?.type === 'thinking') return { activity: 'Thinking…' };
    if (e?.type === 'content_block_delta' && e.delta?.type === 'thinking_delta') return { activity: 'Thinking…' };
    return e?.type === 'content_block_delta' && e.delta?.type === 'text_delta' ? { delta: e.delta.text } : {};
  }
  if (provider === 'antigravity') {
    if (value.event === 'result') return { final: value.result?.response };
    const step = value.event === 'step_update' ? value.step_update : null;
    if (step?.step_type === 'agent_response' && typeof step.text_delta === 'string') return { delta: step.text_delta };
    return step?.step_type ? { activity: `Working (${String(step.step_type).replace(/_/g, ' ')})…` } : {};
  }
  if (provider === 'opencode') {
    if (value.type === 'text' && typeof value.part?.text === 'string') return { delta: value.part.text + '\n\n', part: value.part.text };
    if (value.type === 'tool_use') return { tool: true, activity: toolActivity(value.part?.tool, value.part?.state?.input) };
    if (value.type === 'error') return { error: String(value.error?.data?.message || value.error?.message || value.error?.name || 'unknown error') };
  }
  if (provider === 'muse') {
    const event = value.payload;
    if (value.payload_type === 'run.output.delta' && typeof event?.text === 'string') return { delta: event.text };
    if (value.payload_type === 'run.terminal.completed' && typeof event?.text === 'string') return { final: event.text };
    if (value.payload_type === 'run.terminal.failed') return { error: event?.reason || 'unknown error' };
  }
  return {};
}
export const STREAMS = new Set(['claude', 'antigravity', 'opencode', 'muse', 't3code']);

export function openCodeAnswer(out) {
  let parts = [], last = '';
  for (const line of out.split('\n')) {
    const { part, tool, error } = streamLine('opencode', line);
    if (error) throw Error(`OpenCode failed: ${error}`);
    if (tool) parts = [];
    else if (typeof part === 'string' && part.trim()) { parts.push(part.trim()); last = part.trim(); }
  }
  return parts.length ? parts.join('\n\n') : last;
}

export function openCodeConfig(mcp, outDir = '') {
  const edit = outDir ? { '*': 'deny', [`${outDir}/*`]: 'allow' } : 'deny';
  const config = { permission: { edit, bash: 'deny', webfetch: 'deny' } };
  if (mcp) config.mcp = { notecomplete: { type: 'local', command: [mcp, 'mcp'], enabled: true } };
  return JSON.stringify(config);
}

export async function antigravityHasServer(home = homedir()) {
  try {
    const config = JSON.parse(await readFile(path.join(home, '.gemini', 'config', 'mcp_config.json'), 'utf8'));
    const server = config?.mcpServers?.notecomplete;
    return !!server && server.disabled !== true && typeof (server.command || server.serverUrl || server.url) === 'string';
  } catch { return false; }
}
async function museHasServer(binary, cwd) {
  const entry = await new Promise(resolve => {
    execFile(binary, ['mcp', 'list', '--user', '--json'], { cwd, timeout: 5000, env: { ...process.env, ...MUSE_ENV } }, (error, stdout) => {
      if (error) return resolve(null);
      try { resolve(JSON.parse(stdout).servers.find(server => server.name === 'notecomplete')); }
      catch { resolve(null); }
    });
  });
  if (!entry?.enabled || entry.type !== 'stdio' || entry.args?.length !== 1 || entry.args[0] !== 'mcp' || typeof entry.command !== 'string' || !path.isAbsolute(entry.command)) return false;
  return access(entry.command, constants.X_OK).then(() => true, () => false);
}

export function antigravityAnswer(out, stream = true) {
  if (!stream) return JSON.parse(out).response;
  let final = '', deltas = '', stepIndex = null;
  for (const line of out.split('\n')) {
    let value;
    try { value = JSON.parse(line); } catch { continue; }
    if (value.event === 'result' && typeof value.result?.response === 'string') final = value.result.response;
    const step = value.event === 'step_update' ? value.step_update : null;
    if (step?.step_type === 'agent_response' && typeof step.text_delta === 'string') {
      if (step.step_index !== stepIndex) { stepIndex = step.step_index; deltas = ''; }
      deltas += step.text_delta;
    }
  }
  return final.trim() ? final : deltas;
}

export function antigravityFailure(out, stream = true) {
  const inspect = (res) => {
    if (!res) return '';
    if (typeof res.error === 'string' && res.error.trim()) return res.error.trim();
    if (Array.isArray(res.denied_actions) && res.denied_actions.length) {
      const actions = [...new Set(res.denied_actions.map(a => a?.action || a?.display_name).filter(Boolean))];
      return `a tool required permission (${actions.join(', ') || 'tool'}) that headless mode auto-denied`;
    }
    return '';
  };
  if (!stream) {
    try { return inspect(JSON.parse(out)); } catch { return ''; }
  }
  for (const line of out.split('\n').reverse()) {
    try {
      const value = JSON.parse(line);
      if (value.event === 'result') return inspect(value.result);
    } catch { /* ignore */ }
  }
  return '';
}

export const MCP_USE = 'Call the notecomplete MCP tools directly by name (note_outline, page_text, page_image, search_note, read_notes, write_notes, add_prefab, create_markdown…); do not list or read MCP resources, and if one call fails, try the tool itself before saying the tools are unavailable.';

export function invocation(provider, { prompt, images, attachedPaths = [], dir, model, mcp, stream = false, agyHasServer = false, museServerReady = false, outDir = '' }) {
  const allFiles = [...images, ...attachedPaths];
  const listed = allFiles.length ? `\n\nAttached files (read them):\n${allFiles.map(i => `- ${i}`).join('\n')}` : '';
  const extraDirs = [...new Set([dir, ...attachedPaths.map(p => path.dirname(p))])];
  if (provider === 'claude') {
    const format = stream ? ['stream-json', '--verbose', '--include-partial-messages'] : ['json'];
    const args = ['-p', '--output-format', ...format, ...extraDirs.flatMap(d => ['--add-dir', d]), '--strict-mcp-config', '--allowedTools', 'Read'];
    if (mcp) args.push('--mcp-config', JSON.stringify({ mcpServers: { notecomplete: { command: mcp, args: ['mcp'] } } }), '--allowedTools', 'mcp__notecomplete');
    if (model) args.push('--model', model);
    return { args, stdin: prompt + listed, parse: out => (stream ? lastFinal(provider, out) : JSON.parse(out).result) };
  }
  if (provider === 'antigravity') {
    const fullPrompt = prompt + listed;
    const files = mcp && !agyHasServer ? [
      ['.agents/plugins/notecomplete/plugin.json', JSON.stringify({ name: 'notecomplete', description: 'Read and edit NoteComplete notes' })],
      ['.agents/plugins/notecomplete/mcp_config.json', JSON.stringify({ mcpServers: { notecomplete: { command: mcp, args: ['mcp'] } } })],
    ] : [];
    let cliPrompt = fullPrompt;
    if (fullPrompt.length > 24000) {
      files.push(['prompt.md', fullPrompt]);
      cliPrompt = `Read and follow the full instructions and question in ${path.join(dir, 'prompt.md')}.`;
    }
    const args = ['-p', cliPrompt, '--output-format', stream ? 'stream-json' : 'json', ...extraDirs.flatMap(d => ['--add-dir', d]), '--print-timeout', '3600s'];
    if (mcp) args.push('--settings', JSON.stringify({ permissions: { allow: ['mcp(notecomplete/*)'] } }));
    if (model) args.push('--model', model);
    return {
      args,
      stdin: null,
      files,
      parse: out => antigravityAnswer(out, stream),
      failure: out => antigravityFailure(out, stream),
    };
  }
  if (provider === 'codex') {
    const last = path.join(dir, 'answer.txt');
    const args = ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--ephemeral', '--color', 'never', '-o', last];
    if (mcp) {
      args.push('-c', `mcp_servers.notecomplete.command=${JSON.stringify(mcp)}`, '-c', 'mcp_servers.notecomplete.args=["mcp"]');
      for (const tool of ['list_notes', 'note_outline', 'page_text', 'page_image', 'page_layout', 'search_note', 'read_notes', 'add_prefab']) {
        args.push('-c', `mcp_servers.notecomplete.tools.${tool}.approval_mode="approve"`);
      }
    }
    if (model) args.push('-m', model);
    for (const image of images) if (/\.(png|jpe?g)$/i.test(image)) args.push('-i', image);
    args.push('-');
    return { args, stdin: prompt + (attachedPaths.length || images.some(i => !/\.(png|jpe?g)$/i.test(i)) ? listed : ''), parse: async () => readFile(last, 'utf8') };
  }
  if (provider === 'opencode') {
    const args = ['run', '--format', 'json'];
    if (model) args.push('-m', model);
    for (const image of images) if (/\.(png|jpe?g)$/i.test(image)) args.push('-f', image);
    const others = attachedPaths.length > 0 || images.some(i => !/\.(png|jpe?g)$/i.test(i));
    return {
      args,
      stdin: prompt + (others ? listed : '') + (outDir ? `\n\nIf you make a file for the user (a PDF, a document…), save it in ${outDir} and tell them its full path; anything left elsewhere is deleted when this request ends.` : ''),
      env: { OPENCODE_CONFIG_CONTENT: openCodeConfig(mcp, outDir), OPENCODE_DISABLE_AUTOUPDATE: '1' },
      parse: openCodeAnswer,
      failure: out => out.split('\n').map(l => streamLine('opencode', l).error).filter(Boolean).at(-1),
    };
  }
  if (provider === 'muse') {
    const promptFile = path.join(dir, 'prompt.md');
    const args = ['exec', '--json', '--preset', 'empty', '--disable-shell', '--disable-write',
      '--disable-web-tools', '--disable-request-user-input', '--disable-reminders',
      '--no-foreign-personal-context', '--no-session-log', '--approval-mode', 'never',
      '--prompt-file', promptFile];
    if (mcp && !museServerReady) args.push('-c', `mcpServers.notecomplete_embedded=${JSON.stringify({ command: mcp, args: ['mcp'] })}`);
    if (model) args.push('--model', model);
    for (const image of images) if (/\.(png|jpe?g)$/i.test(image)) args.push('--image', image);
    const others = attachedPaths.length > 0 || images.some(i => !/\.(png|jpe?g)$/i.test(i));
    const failure = out => out.split('\n').map(l => streamLine('muse', l).error).filter(Boolean).at(-1);
    return {
      args, stdin: null, files: [['prompt.md', prompt + (others ? listed : '')]],
      env: MUSE_ENV,
      parse: out => {
        const error = failure(out);
        if (error) throw Error(`Muse Code failed: ${error}`);
        return lastFinal('muse', out);
      },
      failure,
    };
  }
  throw Error('Unknown AI provider.');
}

export const MAX_PARALLEL = 4;
export function parseAgyModels(out) {
  return out.split('\n').map(l => l.match(/^([\w.:/-]+)\t(.+)$/)).filter(Boolean).map(m => ({ id: m[1], label: m[2].trim() }));
}
export function parseOpenCodeModels(out) {
  return out.split('\n').map(l => l.trim()).filter(l => MODEL.test(l) && l.includes('/')).map(id => ({ id, label: id }));
}
const MODEL = /^[\w.:/@#-]{1,120}$/;
const CLAUDE_MODELS = [{ id: 'opus', label: 'Opus (latest)' }, { id: 'sonnet', label: 'Sonnet (latest)' }, { id: 'haiku', label: 'Haiku (latest)' }];
async function listModels(provider, binary, home = homedir()) {
  if (provider === 'claude') return CLAUDE_MODELS;
  if (provider === 'codex') {
    const config = await readFile(path.join(home, '.codex', 'config.toml'), 'utf8').catch(() => '');
    const model = config.match(/^model\s*=\s*"([\w.:/-]+)"/m)?.[1];
    return model ? [{ id: model, label: `${model} (from Codex settings)` }] : [];
  }
  if (provider === 'antigravity') {
    return new Promise(resolve => execFile(binary, ['models'], { timeout: 30000, env: { ...process.env, NO_COLOR: '1' } }, (_e, stdout = '') => resolve(parseAgyModels(stdout))));
  }
  if (provider === 'opencode') {
    return new Promise(resolve => execFile(binary, ['models'], { timeout: 30000, maxBuffer: 4e6, env: { ...process.env, NO_COLOR: '1', OPENCODE_DISABLE_AUTOUPDATE: '1' } }, (_e, stdout = '') => resolve(parseOpenCodeModels(stdout))));
  }
  if (provider === 'muse') {
    return new Promise(resolve => execFile(binary, ['exec', '--list-models'], { timeout: 30000, env: { ...process.env, NO_COLOR: '1', ...MUSE_ENV } }, (error, stdout = '') => {
      resolve(error ? [] : stdout.split('\n').map(line => line.trim()).filter(id => id.startsWith('muse-') && MODEL.test(id)).map(id => ({ id, label: id })));
    }));
  }
  return [];
}

const lastFinal = (provider, out) => out.split('\n').map(l => streamLine(provider, l).final).filter(f => typeof f === 'string').at(-1);
const tail = text => text.trim().split('\n').slice(-4).join(' ').slice(0, 400);

export function aiRunner({ tools = findTools, mcpBinary = null, t3 = null, museWorkspace = null } = {}) {
  let found;
  let agyFallbackModel = '';
  const running = new Map();
  const children = owner => running.get(owner) || running.set(owner, new Set()).get(owner);
  const models = new Map(), asking = new Set();
  const t3Available = async () => {
    if (found?.t3code) return true;
    if (!t3) return false;
    if (t3.findT3Installation?.()) return true;
    const probe = await t3.probeHttpBackend?.().catch(() => ({ running: false }));
    return !!probe?.running;
  };
  const api = {
    tools: async () => (found ||= await tools()),
    owners: () => running.size,
    async providers() {
      found ||= await tools();
      const hasT3 = await t3Available();
      return Object.entries(PROVIDERS).map(([id, p]) => ({
        id,
        label: p.label,
        available: id === 't3code' ? hasT3 : !!found[id],
      }));
    },
    async models(provider, { fresh = false } = {}) {
      if (!PROVIDERS[provider]) throw Error('Unknown AI provider.');
      found ||= await tools();
      if (provider === 't3code') {
        if (!t3 || !(await t3Available())) return [];
        if (!models.has(provider) || (fresh && !asking.has(provider))) {
          const request = t3.listModels().catch(() => []);
          models.set(provider, request);
          asking.add(provider);
          request.finally(() => asking.delete(provider));
        }
        const list = await models.get(provider);
        if (!list.length) models.delete(provider);
        return list;
      }
      if (!found[provider]) return [];
      if (!models.has(provider) || (fresh && !asking.has(provider))) {
        const request = listModels(provider, found[provider]);
        models.set(provider, request);
        asking.add(provider);
        request.finally(() => asking.delete(provider));
      }
      const list = await models.get(provider);
      if (!list.length) models.delete(provider);
      return list;
    },
    cancel(owner, tag = '') {
      for (const r of running.get(owner) || []) if (!tag || r.tag === tag) {
        r.cancelled = true;
        r.abort?.abort();
        if (r.child) terminateProcess(r.child);
      }
    },
    async run(owner, { provider, prompt, images = [], attachedFiles = [], model = '', notePath = '', tag = '', docGen = false }, onDelta = null, onActivity = null) {
      if (!PROVIDERS[provider]) throw Error('Unknown AI provider.');
      if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 400_000) throw Error('Empty or oversized request.');
      if (images.length > 24) throw Error('Too many page images in one request.');
      const attachedPaths = (Array.isArray(attachedFiles) ? attachedFiles : [])
        .map(f => (typeof f === 'string' ? f : f?.path))
        .filter(p => typeof p === 'string' && path.isAbsolute(p))
        .slice(0, 16);
      if (typeof model !== 'string' || (model && !MODEL.test(model))) throw Error('Invalid model name.');
      if (typeof tag !== 'string' || !/^[\w-]{0,40}$/.test(tag)) throw Error('Invalid request tag.');
      found ||= await tools();
      const isDocGen = docGen === true || DOC_GEN_TAGS.has(tag);

      if (provider === 't3code') {
        if (!t3) throw Error('T3 Code service is not available in this environment.');
        if (children(owner).size >= MAX_PARALLEL) throw Error('Too many AI requests are running.');
        const abort = new AbortController();
        const entry = { child: null, abort, tag, cancelled: false };
        children(owner).add(entry);
        try {
          const fullPrompt = notePath ? `${prompt}\n\nThe note file is ${notePath}.` : prompt;
          const res = await t3.runChat({ prompt: fullPrompt, images, model, onDelta, onActivity, signal: abort.signal });
          if (entry.cancelled) throw Error('The AI request was stopped.');
          if (typeof res?.text !== 'string' || !res.text.trim()) throw Error('T3 Code returned no answer.');
          return { text: res.text };
        } finally {
          children(owner).delete(entry);
          if (!children(owner).size) running.delete(owner);
        }
      }

      const binary = found[provider];
      if (!binary) throw Error(`${PROVIDERS[provider].label} was not found. Install it and sign in, then restart NoteComplete.`);
      if (children(owner).size >= MAX_PARALLEL) throw Error('Too many AI requests are running.');
      const entry = { child: null, abort: null, tag, cancelled: false };
      children(owner).add(entry);
      let dir = '';
      let t3Acquired = false;
      try {
        if (isDocGen && t3) {
          onActivity?.('Preparing T3 Code session…');
          await t3.acquire().catch(() => {});
          t3Acquired = true;
        }
        const workspaceRoot = provider === 'muse' && museWorkspace ? museWorkspace : tmpdir();
        if (provider === 'muse' && museWorkspace) await mkdir(workspaceRoot, { recursive: true });
        dir = await mkdtemp(path.join(workspaceRoot, 'notecomplete-ai-'));
        const files = [];
        const kinds = { 'image/png': 'png', 'image/jpeg': 'jpg', 'application/pdf': 'pdf' };
        for (const [i, image] of images.entries()) {
          if (!(image?.bytes instanceof Uint8Array) || !kinds[image.type] || (image.type === 'application/pdf' && image.bytes.length > 60e6)) throw Error('Invalid page image.');
          const file = path.join(dir, `${String(i + 1).padStart(2, '0')}-${String(image.label || 'page').replace(/[^\w.-]+/g, '_').slice(0, 40)}.${kinds[image.type]}`);
          await writeFile(file, image.bytes);
          files.push(file);
        }
        const mcp = mcpBinary && ((notePath && path.isAbsolute(notePath)) || attachedPaths.length > 0) ? mcpBinary : null;
        const stream = !!onDelta && STREAMS.has(provider);
        const mcpHint = notePath && mcp
          ? `\n\nThe open note file is ${notePath}; the notecomplete MCP tools can read, edit, expand, or create notes and prefabs. ${MCP_USE}`
          : (attachedPaths.length && mcp ? `\n\nThe notecomplete MCP tools can read, edit, expand, or create notes and prefabs for any of the attached files. ${MCP_USE}` : '');
        const agyHasServer = provider === 'antigravity' && mcp ? await antigravityHasServer() : false;
        const museServerReady = provider === 'muse' && mcp ? await museHasServer(binary, dir) : false;
        const outDir = provider === 'opencode' ? path.join(homedir(), 'Documents', 'NoteComplete', 'AI files') : '';
        if (outDir) await mkdir(outDir, { recursive: true }).catch(() => {});
        const before = outDir ? new Set(await readdir(outDir).catch(() => [])) : null;
        const t3Env = t3Acquired && t3?.baseUrl ? { NOTECOMPLETE_T3_URL: t3.baseUrl } : {};
        const invoke = async (useModel) => {
          const call = invocation(provider, { prompt: prompt + mcpHint, images: files, attachedPaths, dir, model: useModel, mcp, stream, agyHasServer, museServerReady, outDir });
          for (const [name, content] of call.files || []) {
            await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
            await writeFile(path.join(dir, name), content);
          }
          let stderr = '';
          const output = await new Promise((resolve, reject) => {
            if (entry.cancelled) return reject(Error('The AI request was stopped.'));
            const child = spawn(binary, call.args, { cwd: dir, env: { ...process.env, NO_COLOR: '1', ...t3Env, ...call.env }, stdio: ['pipe', 'pipe', 'pipe'] });
            entry.child = child;
            child.stdout.setEncoding('utf8');
            child.stderr.setEncoding('utf8');
            let out = '', err = '', pending = '';
            let timedOut = false;
            const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
            let timer = null;
            const bumpIdle = () => {
              clearTimeout(timer);
              timer = setTimeout(() => {
                timedOut = true;
                terminateProcess(child);
              }, IDLE_TIMEOUT_MS);
            };
            bumpIdle();
            child.stdout.on('data', d => {
              bumpIdle();
              out += d;
              if (!stream) return;
              pending += d;
              const lines = pending.split('\n');
              pending = lines.pop();
              for (const line of lines) {
                const { delta, activity } = streamLine(provider, line);
                if (delta) onDelta(delta);
                else if (activity && onActivity) onActivity(activity);
              }
            });
            child.stderr.on('data', d => { bumpIdle(); err += d; });
            child.on('error', reject);
            child.on('close', async (code, signal) => {
              clearTimeout(timer);
              stderr = err;
              if (entry.cancelled) return reject(Error('The AI request was stopped.'));
              if (signal || code) {
                if (out.trim()) {
                  try {
                    const text = await call.parse(out);
                    if (typeof text === 'string' && text.trim()) return resolve(out);
                  } catch {   }
                }
                if (timedOut) reject(Error('Timed out after 10 minutes without AI output. Saved progress can be resumed or restarted.'));
                else if (signal) reject(Error('The AI request was stopped.'));
                else reject(Error(`${PROVIDERS[provider].label} failed: ${call.failure?.(out) || tail(err || out) || `exit ${code}`}`));
                return;
              }
              resolve(out);
            });
            child.stdin.on('error', () => {});
            if (call.stdin != null) child.stdin.end(call.stdin);
            else child.stdin.end();
          });
          const parsed = await call.parse(output);
          const made = outDir ? (await readdir(outDir).catch(() => [])).filter(f => !before.has(f)) : [];
          const text = typeof parsed === 'string' && made.length ? `${parsed.trim()}\n\nSaved: ${made.map(f => `[${f.replace(/[[\]]/g, '')}](${pathToFileURL(path.join(outDir, f)).href.replace(/[()]/g, c => (c === '(' ? '%28' : '%29'))})`).join(', ')}` : parsed;
          if (typeof text !== 'string' || !text.trim()) {
            const detail = call.failure?.(output) || tail(stderr);
            throw Error(detail ? `${PROVIDERS[provider].label} failed: ${detail}` : `${PROVIDERS[provider].label} returned no answer.`);
          }
          return { text };
        };
        const activeModel = provider === 'antigravity' && !model && agyFallbackModel ? agyFallbackModel : model;
        try {
          return await invoke(activeModel);
        } catch (error) {
          if (provider === 'antigravity' && !activeModel && !entry.cancelled && /plan model not specified/i.test(error?.message || '')) {
            const available = await api.models('antigravity');
            const fallback = available[0]?.id || '';
            if (fallback) {
              agyFallbackModel = fallback;
              onActivity?.(`Selecting Antigravity model (${available[0].label || fallback})…`);
              return await invoke(fallback);
            }
          }
          throw error;
        }
      } finally {
        if (t3Acquired) t3?.release?.();
        children(owner).delete(entry);
        if (!children(owner).size) running.delete(owner);
        if (dir) await rm(dir, { recursive: true, force: true });
      }
    },
  };
  return api;
}
