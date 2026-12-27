import { execFile as nodeExecFile } from 'node:child_process';
import { accessSync, constants as fsConstants, existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const MAX_TYPST_SOURCE = 4 * 1024 * 1024;
const COMPILE_TIMEOUT_MS = 30000;
const STATUS_TIMEOUT_MS = 10000;
const MAX_EXEC_BUFFER = 16 * 1024 * 1024;
const MAX_PDF_BUFFER = 64 * 1024 * 1024;
const ANSI_ESCAPE = /\x1b\[[0-9;]*m/g;

export function parseTypstDiagnostics(stderr) {
  const clean = String(stderr || '').replace(ANSI_ESCAPE, '');
  if (!clean.trim()) return [];
  const lines = clean.split(/\r?\n/);
  const diagnostics = [];
  let current = null;

  for (const rawLine of lines) {
    const header = /^(error|warning):\s*(.*)$/i.exec(rawLine);
    if (header) {
      current = {
        severity: header[1].toLowerCase() === 'warning' ? 'warning' : 'error',
        message: header[2].trim(),
        line: null,
        col: null,
        hint: null,
      };
      diagnostics.push(current);
      continue;
    }
    if (!current) continue;

    const loc = /^\s*(?:┌─|-->)\s+.*:(\d+):(\d+)\s*$/.exec(rawLine);
    if (loc && current.line === null) {
      current.line = Number(loc[1]);
      current.col = Number(loc[2]);
      continue;
    }

    const hint = /^\s*=\s*hint:\s*(.+?)\s*$/i.exec(rawLine);
    if (hint) {
      current.hint = current.hint ? `${current.hint}\n${hint[1]}` : hint[1];
      continue;
    }

    // Continuation line of a multi-line message before any span/source box starts.
    if (current.line === null && /^\s{2,}\S/.test(rawLine) && !/^\s*[│┌├└╰^~=-]/.test(rawLine)) {
      current.message = `${current.message}\n${rawLine.trim()}`;
    }
  }

  return diagnostics;
}

function extraBinDirs(platform, home = os.homedir(), env = process.env) {
  if (platform === 'win32') {
    const dirs = [path.join(home, '.cargo', 'bin')];
    if (env.LOCALAPPDATA) dirs.push(path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'));
    return dirs;
  }
  return [
    path.join(home, '.local', 'bin'),
    path.join(home, '.cargo', 'bin'),
    '/usr/local/bin',
    '/opt/homebrew/bin',
  ];
}

function augmentedEnv(platform, home = os.homedir(), baseEnv = process.env) {
  const sep = platform === 'win32' ? ';' : ':';
  const existing = String(baseEnv.PATH || '').split(sep).filter(Boolean);
  const extras = extraBinDirs(platform, home, baseEnv).filter((d) => d && !existing.includes(d));
  return { ...baseEnv, PATH: [...existing, ...extras].join(sep) };
}

function isExecutableFile(filePath, platform) {
  try {
    if (platform === 'win32') return existsSync(filePath);
    accessSync(filePath, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function candidateBinaries(platform, env, home = os.homedir()) {
  const binName = platform === 'win32' ? 'typst.exe' : 'typst';
  const sep = platform === 'win32' ? ';' : ':';
  const dirs = [
    ...String(env.PATH || '').split(sep).filter(Boolean),
    ...extraBinDirs(platform, home, env),
  ];
  const seen = new Set();
  const candidates = [];
  for (const dir of dirs) {
    if (seen.has(dir)) continue;
    seen.add(dir);
    const full = path.join(dir, binName);
    if (isExecutableFile(full, platform)) candidates.push(full);
  }
  candidates.push(binName);
  return candidates;
}

function parseVersion(stdout) {
  const text = String(stdout || '').trim();
  const match = /\btypst\s+([^\s(]+)/i.exec(text);
  if (match) return match[1];
  return text.split(/\r?\n/)[0]?.trim() || null;
}

function invokeExec(execFn, file, args, options, stdinText = null, { binaryStdout = false, onSpawn = null } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (error, stdout = '', stderr = '') => {
      if (settled) return;
      settled = true;
      resolve({
        error: error || null,
        stdout: binaryStdout
          ? (Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || ''))
          : (typeof stdout === 'string' ? stdout : Buffer.from(stdout || '').toString('utf8')),
        stderr: typeof stderr === 'string' ? stderr : Buffer.from(stderr || '').toString('utf8'),
      });
    };
    try {
      const ret = execFn(file, args, options, (error, stdout, stderr) => done(error, stdout, stderr));
      if (ret && typeof ret.then === 'function') {
        ret.then(
          (res) => done(null, res?.stdout ?? '', res?.stderr ?? ''),
          (err) => done(err, err?.stdout ?? '', err?.stderr ?? ''),
        );
        return;
      }
      if (onSpawn && ret) onSpawn(ret);
      if (stdinText !== null && ret?.stdin) {
        ret.stdin.on?.('error', () => {});
        ret.stdin.end(stdinText);
      }
    } catch (err) {
      done(err);
    }
  });
}

function normalizePages(pages) {
  if (pages === undefined || pages === null || pages === '') return null;
  const raw = String(pages).trim();
  if (!/^[1-9]\d*(?:-(?:[1-9]\d*)?)?(?:,[1-9]\d*(?:-(?:[1-9]\d*)?)?)*$/.test(raw)) return null;
  return raw;
}

function toUnpooledBytes(buf) {
  return buf.byteLength === buf.buffer.byteLength
    ? new Uint8Array(buf.buffer)
    : new Uint8Array(buf);
}

export function createTypstBridge({ execFile = null, platform = process.platform, files = null } = {}) {
  const execFn = execFile || nodeExecFile;
  const useStdoutPdf = !execFile;
  let cachedTool = null;
  const activeSvgCompiles = new Map();

  async function locateTypst() {
    if (cachedTool) return cachedTool;
    const env = augmentedEnv(platform);
    const candidates = candidateBinaries(platform, env);
    for (const candidate of candidates) {
      const { error, stdout } = await invokeExec(execFn, candidate, ['--version'], {
        env,
        timeout: STATUS_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        maxBuffer: 1024 * 1024,
        windowsHide: true,
        encoding: 'utf8',
      });
      if (!error) {
        cachedTool = { installed: true, path: candidate, version: parseVersion(stdout), env };
        return cachedTool;
      }
    }
    return { installed: false, path: null, version: null, env };
  }

  async function resolveRootDir(filePath, tmpDir) {
    if (!filePath) return tmpDir;
    if (typeof filePath !== 'string') throw Error('Invalid file path.');
    if (files?.assertOpened) {
      await files.assertOpened(filePath);
    } else {
      if (!path.isAbsolute(filePath)) throw Error('Choose an absolute file path.');
      const dirInfo = await stat(path.dirname(filePath));
      if (!dirInfo.isDirectory()) throw Error('Document folder does not exist.');
    }
    return path.dirname(filePath);
  }

  function missingResult(kind, durationMs) {
    const error = {
      severity: 'error',
      message: 'Typst is not installed.',
      line: null,
      col: null,
      hint: 'Install Typst and ensure it is on PATH or in ~/.local/bin.',
    };
    return kind === 'pdf'
      ? { ok: false, missing: true, bytes: new Uint8Array(0), warnings: [], errors: [error], stderr: '', durationMs }
      : { ok: false, missing: true, pages: [], warnings: [], errors: [error], stderr: '', durationMs };
  }

  function invalidSourceResult(kind, message, durationMs) {
    const error = { severity: 'error', message, line: null, col: null, hint: null };
    return kind === 'pdf'
      ? { ok: false, bytes: new Uint8Array(0), warnings: [], errors: [error], stderr: '', durationMs }
      : { ok: false, pages: [], warnings: [], errors: [error], stderr: '', durationMs };
  }

  async function compile(kind, { source, filePath, pages: requestedPages, noCancel = false } = {}) {
    const started = performance.now();
    const elapsed = () => Math.round((performance.now() - started) * 100) / 100;

    if (typeof source !== 'string') {
      return invalidSourceResult(kind, 'Expected Typst source text.', elapsed());
    }
    if (source.length > MAX_TYPST_SOURCE) {
      return invalidSourceResult(kind, 'Typst source is too large.', elapsed());
    }

    const svgKey = kind === 'svg' && !noCancel ? (typeof filePath === 'string' ? filePath : '') : null;
    let state = null;
    if (svgKey !== null) {
      const prev = activeSvgCompiles.get(svgKey);
      if (prev) prev.cancel();
      state = {
        cancelled: false,
        child: null,
        cancel() {
          if (this.cancelled) return;
          this.cancelled = true;
          try { this.child?.kill?.('SIGKILL'); } catch {}
        },
      };
      activeSvgCompiles.set(svgKey, state);
    }

    const cancelledResult = () => ({
      ok: false,
      cancelled: true,
      pages: [],
      warnings: [],
      errors: [],
      stderr: '',
      durationMs: elapsed(),
    });

    let tmpDir = null;
    try {
      const tool = await locateTypst();
      if (state?.cancelled) return cancelledResult();
      if (!tool.installed || !tool.path) {
        return missingResult(kind, elapsed());
      }

      const streamPdf = kind === 'pdf' && useStdoutPdf;
      let rootDir;
      if (streamPdf) {
        rootDir = await resolveRootDir(filePath, os.tmpdir());
      } else {
        tmpDir = await mkdtemp(path.join(os.tmpdir(), 'notecomplete-typst-'));
        if (state?.cancelled) return cancelledResult();
        rootDir = await resolveRootDir(filePath, tmpDir);
        if (state?.cancelled) return cancelledResult();
      }

      const outputTarget = streamPdf
        ? '-'
        : kind === 'pdf'
          ? path.join(tmpDir, 'out.pdf')
          : path.join(tmpDir, 'page-{p}.svg');
      const pagesArg = normalizePages(requestedPages);
      const args = ['compile', '--format', kind];
      if (pagesArg) args.push('--pages', pagesArg);
      args.push('--root', rootDir, '-', outputTarget);
      const { error, stdout, stderr } = await invokeExec(execFn, tool.path, args, {
        env: tool.env,
        cwd: rootDir,
        timeout: COMPILE_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        maxBuffer: streamPdf ? MAX_PDF_BUFFER : MAX_EXEC_BUFFER,
        windowsHide: true,
        encoding: streamPdf ? 'buffer' : 'utf8',
      }, source, {
        binaryStdout: streamPdf,
        onSpawn: state
          ? (child) => {
              state.child = child;
              if (state.cancelled) {
                try { child.kill?.('SIGKILL'); } catch {}
              }
            }
          : null,
      });

      if (state?.cancelled) return cancelledResult();

      const diagnostics = parseTypstDiagnostics(stderr);
      const warnings = diagnostics.filter((d) => d.severity === 'warning');
      const errors = diagnostics.filter((d) => d.severity === 'error');

      if (error) {
        if (error.code === 'ENOENT') {
          cachedTool = null;
          return missingResult(kind, elapsed());
        }
        const finalErrors = errors.length
          ? errors
          : [{ severity: 'error', message: stderr.trim() || error.message || 'Typst compilation failed.', line: null, col: null, hint: null }];
        return kind === 'pdf'
          ? { ok: false, bytes: new Uint8Array(0), warnings, errors: finalErrors, stderr, durationMs: elapsed() }
          : { ok: false, pages: [], warnings, errors: finalErrors, stderr, durationMs: elapsed() };
      }

      if (kind === 'pdf') {
        const buf = streamPdf ? stdout : await readFile(outputTarget);
        return { ok: true, bytes: toUnpooledBytes(buf), warnings, errors: [], durationMs: elapsed() };
      }

      const entries = await readdir(tmpDir);
      if (state?.cancelled) return cancelledResult();
      const pageFiles = entries
        .map((name) => {
          const match = /^page-(\d+)\.svg$/.exec(name);
          return match ? { name, page: Number(match[1]) } : null;
        })
        .filter(Boolean)
        .sort((a, b) => a.page - b.page);
      const pages = await Promise.all(pageFiles.map((p) => readFile(path.join(tmpDir, p.name), 'utf8')));
      if (state?.cancelled) return cancelledResult();
      return { ok: true, pages, warnings, errors: [], durationMs: elapsed() };
    } finally {
      if (svgKey !== null && activeSvgCompiles.get(svgKey) === state) {
        activeSvgCompiles.delete(svgKey);
      }
      if (tmpDir) {
        await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  return {
    async status() {
      const tool = await locateTypst();
      return { installed: tool.installed, path: tool.path, version: tool.version };
    },
    compileSvg(request = {}) {
      return compile('svg', request);
    },
    compilePdf(request = {}) {
      return compile('pdf', request);
    },
  };
}
