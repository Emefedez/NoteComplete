import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { RUNTIME_KINDS, SESSION_STATES } from '../core/protocol.js';
import { listProviderDefinitions, providerById } from '../core/providers.js';
import { resolveSandboxedPath } from '../core/security.js';
import { SessionStore } from '../core/sessions.js';

const execFileAsync = promisify(execFile);

async function probeBin(names) {
  for (const name of names) {
    try {
      const cmd = process.platform === 'win32' ? 'where' : 'which';
      const { stdout } = await execFileAsync(cmd, [name], { timeout: 3000 });
      const found = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (found) return found;
    } catch {   }
  }
  return null;
}

async function probeVersion(bin, args = ['--version']) {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, { timeout: 3000 });
    return (stdout || stderr || '').split(/\r?\n/)[0].trim();
  } catch {
    return null;
  }
}

export class NativeRuntime {
  constructor({ workspace = os.homedir(), aiRunner = null } = {}) {
    this.kind = RUNTIME_KINDS.NATIVE;
    this.workspace = path.resolve(workspace);
    this.aiRunner = aiRunner;
    this.sessions = new SessionStore();
    this.activeProcs = new Map();
  }

  async getEnvironment() {
    const [gitBin, pyBin, nodeBin] = await Promise.all([
      probeBin(['git']),
      probeBin(['python3', 'python']),
      probeBin(['node']),
    ]);
    const [gitVer, pyVer] = await Promise.all([
      gitBin ? probeVersion(gitBin) : null,
      pyBin ? probeVersion(pyBin) : null,
    ]);
    return {
      kind: this.kind,
      label: process.platform === 'darwin' ? 'macOS' : 'Linux',
      os: `${process.platform}-${process.arch}`,
      hostname: os.hostname(),
      ready: true,
      workspace: this.workspace,
      git: { installed: Boolean(gitBin), version: gitVer },
      python: { installed: Boolean(pyBin), version: pyVer },
      node: { installed: Boolean(nodeBin), version: process.version },
      capabilities: { terminal: true, files: true, git: Boolean(gitBin), bluetooth: true },
    };
  }

  async listProviders() {
    const defs = listProviderDefinitions();
    const runnerProviders = this.aiRunner?.providers ? await this.aiRunner.providers().catch(() => []) : [];
    const runnerSet = new Set(runnerProviders.map((p) => p.id));
    return Promise.all(defs.map(async (def) => {
      const bin = await probeBin(def.aliases || [def.cli]);
      const installed = Boolean(bin) || runnerSet.has(def.id);
      const hasEnvKey = (def.login?.envKeys || []).some((k) => Boolean(process.env[k]));
      return {
        ...def,
        binary: bin,
        installed,
        authenticated: installed && (hasEnvKey || runnerSet.has(def.id)),
        status: installed ? 'ready' : 'not_installed',
      };
    }));
  }

  async listModels(providerId, { fresh = false } = {}) {
    if (this.aiRunner?.models) {
      return this.aiRunner.models(providerId, { fresh }).catch(() => []);
    }
    return [];
  }

  async startSession({ provider, prompt = '', project = '', cwd = '', model = '', images = [], tag = 'bridge' }, onEvent = () => {}) {
    const def = providerById(provider);
    if (!def) throw Error(`Unknown provider: ${provider}`);
    const workDir = cwd ? resolveSandboxedPath(this.workspace, cwd) : this.workspace;
    const rec = this.sessions.create({ provider, project, cwd: workDir, prompt, model });
    this.sessions.update(rec.id, { state: SESSION_STATES.RUNNING });

    if (this.aiRunner?.run) {
      const owner = `bridge:${rec.id}`;
      const runTag = `${tag}:${rec.id}`;
      this.activeProcs.set(rec.id, { cancel: () => this.aiRunner.cancel?.(owner, runTag) });
      try {
        const text = await this.aiRunner.run(
          owner,
          { provider, model, prompt, images, tag: runTag },
          (delta) => {
            this.sessions.appendLog(rec.id, 'delta', delta);
            onEvent({ type: 'delta', sessionId: rec.id, text: delta });
          },
          (activity) => {
            this.sessions.appendLog(rec.id, 'activity', activity);
            onEvent({ type: 'activity', sessionId: rec.id, text: activity });
          },
        );
        if (this.sessions.get(rec.id)?.state === SESSION_STATES.RUNNING) {
          this.sessions.finish(rec.id, { state: SESSION_STATES.COMPLETED, exitCode: 0 });
        }
        onEvent({ type: 'done', sessionId: rec.id, text });
        return { ...this.sessions.summary(this.sessions.get(rec.id)), text };
      } catch (err) {
        if (this.sessions.get(rec.id)?.state !== SESSION_STATES.STOPPED) {
          this.sessions.finish(rec.id, { state: SESSION_STATES.FAILED, exitCode: 1, error: err?.message || String(err) });
        }
        onEvent({ type: 'error', sessionId: rec.id, error: err?.message || String(err) });
        throw err;
      } finally {
        this.activeProcs.delete(rec.id);
      }
    }

    const bin = await probeBin(def.aliases || [def.cli]);
    if (!bin) {
      this.sessions.finish(rec.id, { state: SESSION_STATES.FAILED, exitCode: 127, error: `${def.name} CLI not installed.` });
      throw Error(`${def.name} CLI not installed.`);
    }
    return new Promise((resolve, reject) => {
      const child = spawn(bin, ['-p', prompt], { cwd: workDir, stdio: ['ignore', 'pipe', 'pipe'] });
      this.sessions.update(rec.id, { pid: child.pid });
      this.activeProcs.set(rec.id, { cancel: () => child.kill('SIGTERM') });
      let out = '';
      child.stdout.on('data', (chunk) => {
        const s = chunk.toString('utf8');
        out += s;
        this.sessions.appendLog(rec.id, 'delta', s);
        onEvent({ type: 'delta', sessionId: rec.id, text: s });
      });
      child.stderr.on('data', (chunk) => {
        const s = chunk.toString('utf8');
        this.sessions.appendLog(rec.id, 'stderr', s);
        onEvent({ type: 'activity', sessionId: rec.id, text: s });
      });
      child.on('error', (err) => {
        this.activeProcs.delete(rec.id);
        this.sessions.finish(rec.id, { state: SESSION_STATES.FAILED, exitCode: 1, error: err.message });
        reject(err);
      });
      child.on('close', (code) => {
        this.activeProcs.delete(rec.id);
        const stopped = this.sessions.get(rec.id)?.state === SESSION_STATES.STOPPED;
        if (!stopped) {
          this.sessions.finish(rec.id, { state: code === 0 ? SESSION_STATES.COMPLETED : SESSION_STATES.FAILED, exitCode: code ?? 1 });
        }
        onEvent({ type: 'done', sessionId: rec.id, text: out, exitCode: code ?? 0 });
        resolve({ ...this.sessions.summary(this.sessions.get(rec.id)), text: out });
      });
    });
  }

  async stopSession(id) {
    const active = this.activeProcs.get(id);
    if (active) {
      try { active.cancel(); } catch {   }
      this.activeProcs.delete(id);
    }
    const rec = this.sessions.get(id);
    if (!rec) return false;
    this.sessions.finish(id, { state: SESSION_STATES.STOPPED, exitCode: 130 });
    return true;
  }

  async listFiles(relPath = '.') {
    const dir = resolveSandboxedPath(this.workspace, relPath);
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => !e.name.startsWith('.git'))
      .slice(0, 500)
      .map((e) => ({
        name: e.name,
        path: path.relative(this.workspace, path.join(dir, e.name)),
        type: e.isDirectory() ? 'dir' : 'file',
      }));
  }

  async readFile(relPath) {
    const full = resolveSandboxedPath(this.workspace, relPath);
    const stat = await fs.stat(full);
    if (stat.size > 5 * 1024 * 1024) throw Error('File exceeds 5 MB agent read limit.');
    return fs.readFile(full, 'utf8');
  }

  async writeFile(relPath, content) {
    const full = resolveSandboxedPath(this.workspace, relPath);
    await fs.mkdir(path.dirname(full), { recursive: true });
    const tmp = `${full}.nc-tmp-${Date.now()}`;
    await fs.writeFile(tmp, String(content ?? ''), 'utf8');
    await fs.rename(tmp, full);
    return { ok: true, path: path.relative(this.workspace, full), bytes: Buffer.byteLength(String(content ?? ''), 'utf8') };
  }

  async gitStatus(relPath = '.') {
    const dir = resolveSandboxedPath(this.workspace, relPath);
    try {
      const [{ stdout: branchOut }, { stdout: statusOut }] = await Promise.all([
        execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: dir, timeout: 4000 }),
        execFileAsync('git', ['status', '--porcelain=v1'], { cwd: dir, timeout: 4000 }),
      ]);
      const entries = statusOut.split(/\r?\n/).filter(Boolean).map((line) => ({
        status: line.slice(0, 2).trim(),
        path: line.slice(3).trim(),
      }));
      return { available: true, branch: branchOut.trim(), dirty: entries.length > 0, entries };
    } catch {
      return { available: false, branch: '', dirty: false, entries: [] };
    }
  }
}
