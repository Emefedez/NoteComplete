import { RUNTIME_KINDS, SESSION_STATES } from './protocol.js';
import { listProviderDefinitions } from './providers.js';
import { SessionStore } from './sessions.js';

export class MockAgentRuntime {
  constructor({ workspace = '/mock/workspace', providers = null } = {}) {
    this.kind = RUNTIME_KINDS.MOCK;
    this.workspace = workspace;
    this.sessions = new SessionStore();
    this.files = new Map([['README.md', '# Mock Workspace\n']]);
    this.installed = new Set(providers || ['claude', 'codex']);
  }

  async getEnvironment() {
    return {
      kind: this.kind,
      label: 'Mock',
      os: 'mock-linux',
      ready: true,
      workspace: this.workspace,
      git: { installed: true, version: '2.45.0-mock' },
      python: { installed: true, version: '3.12.0-mock' },
      node: { installed: true, version: process.version },
      capabilities: { terminal: true, files: true, git: true, bluetooth: true },
    };
  }

  async listProviders() {
    return listProviderDefinitions().map((p) => ({
      ...p,
      installed: this.installed.has(p.id),
      authenticated: this.installed.has(p.id),
      status: this.installed.has(p.id) ? 'ready' : 'not_installed',
    }));
  }

  async listModels(providerId) {
    if (!this.installed.has(providerId)) return [];
    return [{ id: `${providerId}-default`, label: `${providerId} (default)` }];
  }

  async installProvider(providerId) {
    this.installed.add(providerId);
    return { ok: true, provider: providerId, status: 'ready' };
  }

  async startSession({ provider, prompt = '', project = 'mock', cwd = this.workspace, model = '' }, onEvent = () => {}) {
    const rec = this.sessions.create({ provider, prompt, project, cwd, model });
    this.sessions.update(rec.id, { state: SESSION_STATES.RUNNING, pid: 99999 });
    const reply = `[mock:${provider}] Processed: ${String(prompt).slice(0, 120)}`;
    this.sessions.appendLog(rec.id, 'delta', reply);
    onEvent({ type: 'delta', sessionId: rec.id, text: reply });
    this.sessions.finish(rec.id, { state: SESSION_STATES.COMPLETED, exitCode: 0 });
    onEvent({ type: 'done', sessionId: rec.id, text: reply });
    return this.sessions.summary(rec);
  }

  async stopSession(id) {
    const rec = this.sessions.get(id);
    if (!rec) return false;
    this.sessions.finish(id, { state: SESSION_STATES.STOPPED, exitCode: 130 });
    return true;
  }

  async listFiles() {
    return [...this.files.keys()].map((name) => ({ name, path: name, type: 'file', size: this.files.get(name).length }));
  }

  async readFile(relPath) {
    if (!this.files.has(relPath)) throw Error(`File not found: ${relPath}`);
    return this.files.get(relPath);
  }

  async writeFile(relPath, content) {
    this.files.set(relPath, String(content ?? ''));
    return { ok: true, path: relPath, bytes: this.files.get(relPath).length };
  }

  async gitStatus() {
    return { available: true, branch: 'main', dirty: false, entries: [] };
  }
}
