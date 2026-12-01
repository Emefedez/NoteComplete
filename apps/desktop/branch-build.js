import { spawn as spawnProcess } from 'node:child_process';
import { access, chmod, copyFile, mkdir, open, readFile, readdir, rename, rm, stat, writeFile, appendFile } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { REPOSITORY, parseVersion } from './updater.js';

export const REMOTE = `https://github.com/${REPOSITORY}.git`;
export const NEEDED = ['git', 'cargo', 'node', 'npm', 'python3', 'mksquashfs', 'unsquashfs'];
const ARCH = { arm64: 'arm64', x64: 'x64' };
const GIT_TIMEOUT = 5 * 60_000;
const GIT_NETWORK = ['-c', 'http.lowSpeedLimit=1', '-c', 'http.lowSpeedTime=45', '-c', 'credential.interactive=false'];

export function validBranch(name) {
  const b = String(name ?? '').trim();
  if (!b || b.length > 200 || b.startsWith('-') || b.startsWith('/') || b.endsWith('/') || b.endsWith('.') || b.endsWith('.lock')) return false;
  if (/\.\.|\/\/|@\{|\/\./.test(b)) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._\/-]*$/.test(b);
}

export function branchVersion(base, branch, sha) {
  const core = parseVersion(base)?.parts.join('.') || '0.0.0';
  const slug = String(branch).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(p => /^\d+$/.test(p) ? `n${p}` : p).join('.').slice(0, 48).replace(/\.+$/, '');
  return `${core}-branch.${slug || 'x'}.g${String(sha).slice(0, 7).toLowerCase()}`;
}
export function branchOf(version) {
  const v = parseVersion(version);
  if (!v || !v.pre.startsWith('branch.')) return null;
  const m = v.pre.match(/\.g([0-9a-f]{7,40})$/);
  return { base: v.parts.join('.'), sha: m ? m[1] : '' };
}

export function parseHeads(text) {
  const heads = [];
  for (const line of String(text).split('\n')) {
    const m = line.trim().match(/^([0-9a-f]{40})\s+refs\/heads\/(.+)$/);
    if (m) heads.push({ name: m[2], sha: m[1] });
  }
  return heads.sort((a, b) => (a.name === 'main' ? -1 : b.name === 'main' ? 1 : a.name.localeCompare(b.name)));
}

export function buildEnv(env, loginPath = '', home = homedir()) {
  const clean = { ...env };
  const mount = env.APPDIR || '';
  for (const name of ['APPDIR', 'APPIMAGE', 'ARGV0', 'OWD', 'ELECTRON_RUN_AS_NODE', 'ELECTRON_NO_ATTACH_CONSOLE', 'NODE_OPTIONS', 'CHROME_DESKTOP']) delete clean[name];
  if (mount) {
    for (const [name, value] of Object.entries(clean)) {
      if (typeof value !== 'string' || !value.includes(mount)) continue;
      const kept = value.split(':').filter(part => part && !part.startsWith(mount));
      if (kept.length) clean[name] = kept.join(':'); else delete clean[name];
    }
  }
  const dirs = [...String(loginPath).split(':'), ...String(clean.PATH || '').split(':'), path.join(home, '.cargo/bin'), path.join(home, '.local/bin'), '/usr/local/bin', '/usr/bin', '/bin']
    .filter(d => d && path.isAbsolute(d) && (!mount || !d.startsWith(mount)));
  clean.PATH = [...new Set(dirs)].join(':');
  return clean;
}

export async function missingTools(PATH, needed = NEEDED, exists = async f => { await access(f, fsConstants.X_OK); return true; }) {
  const missing = [];
  for (const tool of needed) {
    let found = false;
    for (const dir of String(PATH).split(':').filter(Boolean)) {
      try { if (await exists(path.join(dir, tool))) { found = true; break; } } catch {   }
    }
    if (!found) missing.push(tool);
  }
  return missing;
}

export async function looksLikeAppImage(file) {
  const handle = await open(file, 'r');
  try {
    const head = Buffer.alloc(11);
    await handle.read(head, 0, 11, 0);
    return head.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46])) && head[8] === 0x41 && head[9] === 0x49 && head[10] === 0x02;
  } finally { await handle.close(); }
}

export function branchBuilder({
  app, stateFile, workDir = path.join(process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache'), 'notecomplete', 'branch-build'),
  appImage = process.env.APPIMAGE || '', platform = process.platform, arch = process.arch, env = process.env,
  spawn = spawnProcess, now = () => Date.now(), checkAppImage = looksLikeAppImage, minSize = 20e6, toolExists,
}) {
  const repo = path.join(workDir, 'NoteComplete');
  const logFile = path.join(workDir, 'build.log');
  let job = null;
  let envPromise = null, logWrites = Promise.resolve();
  const state = async () => { try { return JSON.parse(await readFile(stateFile, 'utf8')); } catch { return {}; } };
  const remember = async patch => { await writeFile(stateFile, JSON.stringify({ ...(await state()), ...patch })).catch(() => {}); };
  const supported = () => platform === 'linux' && !!appImage && !!ARCH[arch];

  function writeLog(line) {
    logWrites = logWrites.then(() => appendFile(logFile, line + '\n')).catch(() => {});
    return logWrites;
  }
  function runCommand(cmd, args, { cwd = repo, capture = false, onLine = () => {}, quiet = false, track = false, commandEnv, timeout = 0 } = {}) {
    return new Promise((resolve, reject) => {
      if (track && job?.cancelled) return reject(Error('Build cancelled.'));
      const report = line => { if (!quiet) { writeLog(line); onLine(line); } };
      report(`+ ${[cmd, ...args].join(' ')}`);
      let child;
      try { child = spawn(cmd, args, { cwd, env: commandEnv, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (error) { return reject(error); }
      if (track && job) job.child = child;
      let out = '', lastError = '', timedOut = false;
      const label = `${path.basename(cmd)} ${args.find(arg => !arg.startsWith('-') && !arg.includes('=')) ?? ''}`.trim();
      const timer = timeout && setTimeout(() => { timedOut = true; stopProcess(child); }, timeout);
      function read(stream, stderr) {
        let partial = '';
        stream?.setEncoding?.('utf8');
        stream?.on('data', chunk => {
          if (capture && !stderr) out += chunk.toString();
          const parts = (partial + chunk).split(/[\r\n]/);
          partial = parts.pop();
          for (const part of parts) line(part);
        });
        function line(value) {
          if (!value.trim()) return;
          if (stderr) lastError = value.trim();
          report(value);
        }
        return () => line(partial);
      }
      const flushOut = read(child.stdout, false), flushErr = read(child.stderr, true);
      child.on('error', error => { clearTimeout(timer); reject(error); });
      child.on('close', (code, signal) => {
        clearTimeout(timer);
        if (track && job) job.child = null;
        flushOut();
        flushErr();
        if (track && job?.cancelled) return reject(Error('Build cancelled.'));
        if (timedOut) return reject(Error(`${label} timed out.`));
        if (code === 0) return resolve(out);
        reject(Error(`${label} failed (${signal || `exit ${code}`}).${lastError ? ` ${lastError.slice(0, 400)}` : ''}`));
      });
    });
  }
  function stopProcess(child) {
    if (!child?.pid) return;
    const kill = signal => {
      try { process.kill(-child.pid, signal); } catch { try { child.kill(signal); } catch {   } }
    };
    const timer = setTimeout(() => kill('SIGKILL'), 4000);
    timer.unref?.();
    child.once('close', () => clearTimeout(timer));
    kill('SIGTERM');
  }
  async function discoverEnv() {
    let loginPath = '';
    const shell = env.SHELL && path.isAbsolute(env.SHELL) ? env.SHELL : '/bin/sh';
    try {
      const out = await runCommand(shell, ['-l', '-c', 'env'], { cwd: homedir(), capture: true, quiet: true, commandEnv: buildEnv(env), timeout: 8000 });
      loginPath = (String(out).split('\n').find(l => l.startsWith('PATH=')) || '').slice(5);
    } catch {   }
    return buildEnv(env, loginPath);
  }
  const prepareEnv = () => envPromise ||= discoverEnv();
  const gitEnv = e => ({ ...e, GIT_TERMINAL_PROMPT: '0' });
  async function remoteHeads(refs = []) {
    const commandEnv = gitEnv(await prepareEnv());
    const out = await runCommand('git', [...GIT_NETWORK, 'ls-remote', '--heads', REMOTE, ...refs],
      { cwd: homedir(), capture: true, quiet: true, commandEnv, timeout: 60_000 });
    return parseHeads(out);
  }

  return {
    supported,
    logFile,
    async info() {
      const s = await state();
      return {
        supported: supported(), platform, appImage: !!appImage, current: app.getVersion(),
        running: branchOf(app.getVersion()), last: s.last || null, building: job ? job.branch : null,
      };
    },
    branches: () => remoteHeads(),
    async status(branch) {
      if (!validBranch(branch)) throw Error('That is not a branch name.');
      const head = (await remoteHeads([`refs/heads/${branch}`])).find(h => h.name === branch);
      if (!head) throw Error(`There is no branch "${branch}" on GitHub.`);
      const s = await state();
      const running = branchOf(app.getVersion());
      const built = s.last?.branch === branch ? s.last.sha : '';
      return { branch, sha: head.sha, built, current: !!running && head.sha.startsWith(running.sha) && s.last?.branch === branch };
    },
    async missing() { return missingTools((await prepareEnv()).PATH, NEEDED, toolExists); },
    async build(branch, { onLine = () => {}, onStep = () => {} } = {}) {
      if (!supported()) throw Error('Branch builds need the Linux AppImage of NoteComplete.');
      if (!validBranch(branch)) throw Error('That is not a branch name.');
      if (job) throw Error(`A build of ${job.branch} is already running.`);
      job = { branch, child: null, cancelled: false };
      const started = now();
      try {
        await mkdir(workDir, { recursive: true });
        await writeFile(logFile, `NoteComplete branch build: ${branch}, ${new Date(started).toISOString()}\n`);
        const e = await prepareEnv();
        const run = (cmd, args, options = {}) => runCommand(cmd, args, { track: true, commandEnv: e, ...options });
        const missing = await missingTools(e.PATH, NEEDED, toolExists);
        if (missing.length) throw Error(`Install ${missing.join(', ')} first (the build runs them).`);
        onStep('Fetching the branch');
        await mkdir(repo, { recursive: true });
        try { await access(path.join(repo, '.git')); } catch { await run('git', ['init', '--quiet'], { onLine }); }
        await run('git', [...GIT_NETWORK, 'fetch', '--progress', '--depth', '1', '--no-tags', REMOTE, `refs/heads/${branch}`],
          { onLine, commandEnv: gitEnv(e), timeout: GIT_TIMEOUT });
        await run('git', ['checkout', '--force', '--detach', 'FETCH_HEAD'], { onLine });
        await run('git', ['clean', '-ffdxq', '-e', '/target/', '-e', '/work/'], { onLine });
        const sha = (await run('git', ['rev-parse', 'HEAD'], { capture: true, onLine })).trim();
        const script = path.join(repo, 'tools/update_appimage.py');
        try { await access(script); } catch { throw Error(`The branch ${branch} has no tools/update_appimage.py to build with.`); }
        const pkgFile = path.join(repo, 'apps/desktop/package.json');
        const pkg = JSON.parse(await readFile(pkgFile, 'utf8'));
        const version = branchVersion(pkg.version, branch, sha);
        pkg.version = version;
        await writeFile(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
        onLine(`Building ${version}`);
        onStep('Preparing the Rust toolchain');
        if (!(await missingTools(e.PATH, ['rustup'], toolExists)).length) await run('rustup', ['target', 'add', 'wasm32-unknown-unknown'], { onLine });
        const lock = await readFile(path.join(repo, 'Cargo.lock'), 'utf8');
        const bindgen = lock.match(/name = "wasm-bindgen"\nversion = "([^"]+)"/)?.[1];
        if (bindgen) {
          let have = '';
          try { have = (await run(path.join(repo, 'work/wasm-tools/bin/wasm-bindgen'), ['--version'], { capture: true, quiet: true })).trim().split(/\s+/).pop(); } catch {   }
          if (have !== bindgen) {
            onStep(`Installing wasm-bindgen ${bindgen} (first build only)`);
            await run('cargo', ['install', 'wasm-bindgen-cli', '--version', bindgen, '--locked', '--root', 'work/wasm-tools'], { onLine });
          }
        }
        onStep('Installing the desktop packages');
        await run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(repo, 'apps/desktop'), onLine });
        onStep('Building (this takes a while)');
        await run('python3', ['tools/update_appimage.py', '--no-install'], { onLine });
        onStep('Checking the build');
        const dist = path.join(repo, 'apps/desktop/dist');
        const name = `NoteComplete-${version}-linux-${ARCH[arch]}.AppImage`;
        const built = (await readdir(dist)).includes(name) ? path.join(dist, name) : null;
        if (!built) throw Error(`The build did not produce ${name}.`);
        const size = (await stat(built)).size;
        if (size < minSize || !(await checkAppImage(built))) throw Error('The build produced something that is not a working AppImage; not installing it.');
        if (job.cancelled) throw Error('Build cancelled.');
        onStep('Installing');
        const next = `${appImage}.download`, previous = `${appImage}.previous`;
        const backup = `${previous}.partial`;
        try {
          const mode = (await stat(appImage)).mode | 0o755;
          await copyFile(built, next);
          await chmod(next, mode);
          await copyFile(appImage, backup);
          await chmod(backup, mode);
          if (job.cancelled) throw Error('Build cancelled.');
          await rename(backup, previous);
          await rename(next, appImage);
        } finally {
          await Promise.allSettled([rm(next, { force: true }), rm(backup, { force: true })]);
        }
        const last = { branch, sha, version, builtAt: now(), seconds: Math.round((now() - started) / 1000) };
        await remember({ last });
        await writeLog(`Installed ${version} as ${appImage}; previous copy kept as ${path.basename(previous)}`);
        return last;
      } catch (error) {
        await writeLog(`\nFAILED: ${error.message}\nThe installed copy was not changed.`);
        throw error;
      } finally {
        job = null;
      }
    },
    cancel() {
      if (!job) return false;
      job.cancelled = true;
      stopProcess(job.child);
      return true;
    },
    get building() { return job?.branch || null; },
  };
}
