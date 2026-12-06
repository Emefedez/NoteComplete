import crypto from 'node:crypto';
import { SESSION_STATES } from './protocol.js';
import { redactSecrets } from './security.js';

export class SessionStore {
  constructor({ maxHistory = 200, maxLogLines = 2000 } = {}) {
    this.maxHistory = maxHistory;
    this.maxLogLines = maxLogLines;
    this.sessions = new Map();
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event) {
    for (const fn of this.listeners) {
      try { fn(event); } catch {   }
    }
  }

  create({ provider, project = '', cwd = '', prompt = '', model = '', metadata = {} }) {
    const id = `sess_${crypto.randomBytes(8).toString('hex')}`;
    const now = new Date().toISOString();
    const record = {
      id,
      provider,
      model,
      project,
      cwd,
      prompt: redactSecrets(String(prompt || '').slice(0, 4000)),
      pid: null,
      state: SESSION_STATES.STARTING,
      startedAt: now,
      endedAt: null,
      exitCode: null,
      error: null,
      metadata: { ...metadata },
      logs: [],
      output: '',
    };
    this.sessions.set(id, record);
    this.#trim();
    this.emit({ type: 'session.created', session: this.summary(record) });
    return record;
  }

  get(id) {
    return this.sessions.get(id) || null;
  }

  summary(record) {
    if (!record) return null;
    const { logs, ...rest } = record;
    return { ...rest, logCount: logs.length };
  }

  detail(id) {
    const rec = this.sessions.get(id);
    if (!rec) return null;
    return { ...rec, logs: [...rec.logs] };
  }

  list({ provider = null, state = null, limit = 50 } = {}) {
    let items = [...this.sessions.values()].reverse();
    if (provider) items = items.filter((s) => s.provider === provider);
    if (state) items = items.filter((s) => s.state === state);
    return items.slice(0, Math.max(1, limit)).map((s) => this.summary(s));
  }

  update(id, patch) {
    const rec = this.sessions.get(id);
    if (!rec) return null;
    Object.assign(rec, patch);
    this.emit({ type: 'session.updated', session: this.summary(rec) });
    return rec;
  }

  appendLog(id, stream, text) {
    const rec = this.sessions.get(id);
    if (!rec) return;
    const safe = redactSecrets(String(text || ''));
    if (!safe) return;
    const entry = { at: new Date().toISOString(), stream, text: safe };
    rec.logs.push(entry);
    if (rec.logs.length > this.maxLogLines) rec.logs.splice(0, rec.logs.length - this.maxLogLines);
    if (stream === 'delta' || stream === 'stdout') rec.output += safe;
    this.emit({ type: 'session.log', sessionId: id, entry });
  }

  finish(id, { state = SESSION_STATES.COMPLETED, exitCode = 0, error = null } = {}) {
    const rec = this.sessions.get(id);
    if (!rec) return null;
    rec.state = state;
    rec.exitCode = exitCode;
    rec.error = error ? redactSecrets(String(error)) : null;
    rec.endedAt = new Date().toISOString();
    this.emit({ type: 'session.finished', session: this.summary(rec) });
    return rec;
  }

  remove(id) {
    const existed = this.sessions.delete(id);
    if (existed) this.emit({ type: 'session.deleted', sessionId: id });
    return existed;
  }

  clearFinished() {
    let removed = 0;
    for (const [id, s] of this.sessions) {
      if (s.state !== SESSION_STATES.RUNNING && s.state !== SESSION_STATES.STARTING && s.state !== SESSION_STATES.WAITING) {
        this.sessions.delete(id);
        removed++;
      }
    }
    return removed;
  }

  #trim() {
    if (this.sessions.size <= this.maxHistory) return;
    for (const [id, s] of this.sessions) {
      if (this.sessions.size <= this.maxHistory) break;
      if (s.state !== SESSION_STATES.RUNNING && s.state !== SESSION_STATES.STARTING) {
        this.sessions.delete(id);
      }
    }
  }
}
