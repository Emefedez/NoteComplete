import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { RUNTIME_KINDS, SESSION_STATES } from '../core/protocol.js';
import { listProviderDefinitions, providerById } from '../core/providers.js';
import { SessionStore } from '../core/sessions.js';

const execFileAsync = promisify(execFile);

export function parseWslListVerbose(rawText) {
  const clean = String(rawText || '').replace(/\u0000/g, '').replace(/\r/g, '');
  const lines = clean.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
  const distros = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimStart();
    // State and header text are localized. Only data rows end in a version number.
    const m = /^(\*)?\s*(.+?)\s{2,}(\S.*?)\s+(\d+)$/.exec(line);
    if (!m) continue;
    distros.push({
      name: m[2].trim(),
      isDefault: Boolean(m[1]),
      state: m[3],
      version: Number(m[4]),
      wsl2: Number(m[4]) >= 2,
    });
  }
  return distros;
}

export function windowsPathToWsl(winPath) {
  const s = String(winPath || '').trim();
  if (!s) return '~';
  if (s.startsWith('/')) return s;
  const unc = /^\\\\wsl(?:\.localhost|\$)\\[^\\]+\\(.*)$/i.exec(s);
  if (unc) return '/' + unc[1].replace(/\\/g, '/');
  const drive = /^([A-Za-z]):[\\/](.*)$/.exec(s);
  if (drive) return `/mnt/${drive[1].toLowerCase()}/${drive[2].replace(/\\/g, '/')}`;
  return s.replace(/\\/g, '/');
}

export class WSLRuntime {
  constructor({ distro = '', workspace = '/home', daemonPort = 41240, execFn = execFileAsync } = {}) {
    this.kind = RUNTIME_KINDS.WSL;
    this.distro = distro;
    this.workspace = workspace;
    this.daemonPort = daemonPort;
    this.execFn = execFn;
    this.sessions = new SessionStore();
    this.activeProcs = new Map();
  }

  setDistro(name) {
    this.distro = String(name || '').trim();
  }

  #wslArgs(extra) {
    const args = [];
    if (this.distro) args.push('-d', this.distro);
    args.push(...extra);
    return args;
  }

  async listDistros({ throwOnError = false } = {}) {
    try {
      const { stdout } = await this.execFn('wsl.exe', ['--list', '--verbose'], { timeout: 5000, encoding: 'buffer' });
      const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(String(stdout || ''), 'utf8');
      const text = buf.includes(0) ? buf.toString('utf16le') : buf.toString('utf8');
      return parseWslListVerbose(text);
    } catch (error) {
      if (throwOnError) throw error;
      return [];
    }
  }

  async #runInWsl(argv, { timeout = 8000 } = {}) {
    const { stdout } = await this.execFn('wsl.exe', this.#wslArgs(['--exec', ...argv]), { timeout });
    return String(stdout || '').trim();
  }

  async getEnvironment() {
    let probeError;
    const distros = await this.listDistros({ throwOnError: true }).catch((error) => {
      if (error.code !== 'ENOENT') {
        probeError = 'Could not list WSL distributions. Run wsl.exe --list --verbose in PowerShell to check access, then retry.';
      }
      return [];
    });
    const wsl2Distros = distros.filter((d) => d.wsl2);
    const chosen = (this.distro && distros.find((d) => d.name === this.distro))
      || wsl2Distros.find((d) => d.isDefault)
      || wsl2Distros[0]
      || distros[0]
      || null;
    if (chosen && !this.distro) this.distro = chosen.name;

    if (!chosen) {
      return {
        kind: this.kind,
        label: 'WSL',
        ready: false,
        wslInstalled: false,
        wsl2: false,
        distro: null,
        distros: [],
        installGuide: probeError || 'Run `wsl --install -d Ubuntu` in PowerShell as Administrator, then restart NoteComplete.',
        workspace: this.workspace,
        git: { installed: false, version: null },
        python: { installed: false, version: null },
        node: { installed: false, version: null },
        capabilities: { terminal: false, files: false, git: false, bluetooth: true },
      };
    }

    const [gitVer, pyVer, nodeVer, homeDir] = await Promise.all([
      this.#runInWsl(['git', '--version']).catch(() => null),
      this.#runInWsl(['python3', '--version']).catch(() => null),
      this.#runInWsl(['node', '--version']).catch(() => null),
      this.#runInWsl(['sh', '-c', 'printf %s "$HOME"']).catch(() => '/home'),
    ]);
    if (this.workspace === '/home' && homeDir) this.workspace = homeDir;

    return {
      kind: this.kind,
      label: 'WSL',
      os: `wsl2-${chosen.name.toLowerCase()}`,
      ready: chosen.wsl2,
      wslInstalled: true,
      wsl2: chosen.wsl2,
      distro: chosen,
      distros,
      workspace: this.workspace,
      git: { installed: Boolean(gitVer), version: gitVer },
      python: { installed: Boolean(pyVer), version: pyVer },
      node: { installed: Boolean(nodeVer), version: nodeVer },
      capabilities: { terminal: chosen.wsl2, files: chosen.wsl2, git: Boolean(gitVer), bluetooth: true },
    };
  }

  async listProviders() {
    const defs = listProviderDefinitions();
    return Promise.all(defs.map(async (def) => {
      let bin = null;
      for (const alias of def.aliases || [def.cli]) {
        bin = await this.#runInWsl(['which', alias]).catch(() => null);
        if (bin) break;
      }
      const installed = Boolean(bin);
      return {
        ...def,
        binary: bin,
        installed,
        authenticated: installed,
        status: installed ? 'ready' : 'not_installed',
      };
    }));
  }

  async listModels() {
    return [];
  }

  async startSession({ provider, prompt = '', project = '', cwd = '', model = '' }, onEvent = () => {}) {
    const def = providerById(provider);
    if (!def) throw Error(`Unknown provider: ${provider}`);
    const wslCwd = cwd ? windowsPathToWsl(cwd) : this.workspace;
    const rec = this.sessions.create({ provider, project, cwd: wslCwd, prompt, model, metadata: { distro: this.distro } });
    this.sessions.update(rec.id, { state: SESSION_STATES.RUNNING });

    return new Promise((resolve, reject) => {
      const args = this.#wslArgs(['--cd', wslCwd, '--exec', def.cli, '-p', prompt]);
      const child = spawn('wsl.exe', args, { stdio: ['ignore', 'pipe', 'pipe'] });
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
    const target = relPath === '.' ? this.workspace : `${this.workspace}/${relPath.replace(/^\/+/, '')}`;
    const out = await this.#runInWsl(['ls', '-1Ap', target]).catch(() => '');
    return out.split('\n').filter(Boolean).slice(0, 500).map((entry) => {
      const isDir = entry.endsWith('/');
      const name = isDir ? entry.slice(0, -1) : entry;
      return { name, path: relPath === '.' ? name : `${relPath}/${name}`, type: isDir ? 'dir' : 'file' };
    });
  }

  async gitStatus(relPath = '.') {
    const target = relPath === '.' ? this.workspace : `${this.workspace}/${relPath.replace(/^\/+/, '')}`;
    try {
      const [branch, status] = await Promise.all([
        this.#runInWsl(['git', '-C', target, 'rev-parse', '--abbrev-ref', 'HEAD']),
        this.#runInWsl(['git', '-C', target, 'status', '--porcelain=v1']),
      ]);
      const entries = status.split('\n').filter(Boolean).map((line) => ({
        status: line.slice(0, 2).trim(),
        path: line.slice(3).trim(),
      }));
      return { available: true, branch, dirty: entries.length > 0, entries };
    } catch {
      return { available: false, branch: '', dirty: false, entries: [] };
    }
  }
}
