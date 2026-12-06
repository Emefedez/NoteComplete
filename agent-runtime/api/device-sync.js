import crypto from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const SYNCABLE_EXTENSIONS = new Set([
  '.noteful',
  '.nfedit',
  '.notecomp',
  '.notecomplete',
  '.notepart',
  '.ncstudy',
  '.pdf',
  '.md',
  '.html',
  '.docx',
  '.pptx',
  '.odt',
  '.odp',
]);

function sha256Hex(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function formatConflictTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`,
  ].join('-');
}

export function resolveSafeNotePath(rootDir, relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    throw Error('Invalid note path: path is required.');
  }
  if (relPath.includes('\0')) {
    throw Error('Invalid note path: null byte not allowed.');
  }
  const normalized = relPath.replace(/\\/g, '/').trim();
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw Error('Invalid note path: absolute paths are not allowed.');
  }
  const segments = normalized.split('/').filter(Boolean);
  if (!segments.length) {
    throw Error('Invalid note path: empty path.');
  }
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      throw Error('Invalid note path: path traversal is not allowed.');
    }
    if (seg.startsWith('.')) {
      throw Error('Invalid note path: hidden files or directories are not allowed.');
    }
  }
  const resolvedRoot = path.resolve(rootDir);
  const cleanRel = segments.join('/');
  const resolved = path.resolve(resolvedRoot, cleanRel);
  if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) {
    throw Error('Invalid note path: escapes notes directory.');
  }
  if (resolved === resolvedRoot) {
    throw Error('Invalid note path: points to notes root.');
  }
  return { resolved, relPath: cleanRel };
}

async function atomicWriteFile(destPath, data, { mtimeMs = null, mode = undefined } = {}) {
  const dir = path.dirname(destPath);
  await mkdir(dir, { recursive: true });
  const tmpPath = path.join(dir, `.nc-sync-tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
  try {
    await writeFile(tmpPath, data, mode ? { mode } : undefined);
    const ms = Number(mtimeMs);
    if (Number.isFinite(ms) && ms > 0) {
      const sec = ms / 1000;
      await utimes(tmpPath, sec, sec);
    }
    await rename(tmpPath, destPath);
  } catch (err) {
    await unlink(tmpPath).catch(() => {});
    throw err;
  }
}

export function createDeviceSync({ notesDir, stateDir } = {}) {
  if (!notesDir) throw Error('createDeviceSync requires notesDir.');
  if (!stateDir) throw Error('createDeviceSync requires stateDir.');

  const resolveNotesDir = async () => {
    const dir = typeof notesDir === 'function' ? await notesDir() : notesDir;
    if (!dir || typeof dir !== 'string') throw Error('Invalid notesDir.');
    return path.resolve(dir);
  };

  const bundleFile = path.join(path.resolve(stateDir), 'device-sync-bundle.json');

  async function listManifest() {
    const root = await resolveNotesDir();
    const results = [];

    async function walk(currentDir, prefix) {
      let entries;
      try {
        entries = await readdir(currentDir, { withFileTypes: true });
      } catch (err) {
        if (err?.code === 'ENOENT') return;
        throw err;
      }
      for (const entry of entries) {
        if (!entry.name || entry.name.startsWith('.')) continue;
        const full = path.join(currentDir, entry.name);
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          await walk(full, rel);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (!SYNCABLE_EXTENSIONS.has(ext)) continue;
          const [st, bytes] = await Promise.all([stat(full), readFile(full)]);
          results.push({
            id: sha256Hex(rel).slice(0, 16),
            relPath: rel,
            size: st.size,
            mtimeMs: Math.round(st.mtimeMs),
            sha256: sha256Hex(bytes),
          });
        }
      }
    }

    await walk(root, '');
    results.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return results;
  }

  async function readNote(relPath) {
    const root = await resolveNotesDir();
    const { resolved, relPath: cleanRel } = resolveSafeNotePath(root, relPath);
    const [st, bytes] = await Promise.all([stat(resolved), readFile(resolved)]);
    return {
      relPath: cleanRel,
      bytes,
      size: st.size,
      mtimeMs: Math.round(st.mtimeMs),
      sha256: sha256Hex(bytes),
    };
  }

  async function writeNote(relPath, buffer, { mtimeMs = null, baseSha256 = null } = {}) {
    const root = await resolveNotesDir();
    const { resolved, relPath: cleanRel } = resolveSafeNotePath(root, relPath);
    const buf = Buffer.isBuffer(buffer)
      ? buffer
      : (buffer instanceof Uint8Array ? Buffer.from(buffer) : Buffer.from(String(buffer ?? ''), 'utf8'));
    const newSha = sha256Hex(buf);

    let conflict = false;
    let targetPath = resolved;
    let savedRelPath = cleanRel;

    if (typeof baseSha256 === 'string' && baseSha256.trim()) {
      let existingBytes = null;
      try {
        existingBytes = await readFile(resolved);
      } catch (err) {
        if (err?.code !== 'ENOENT') throw err;
      }
      if (existingBytes !== null) {
        const existingSha = sha256Hex(existingBytes);
        if (existingSha !== baseSha256.trim() && existingSha !== newSha) {
          conflict = true;
          const dirRel = path.posix.dirname(cleanRel);
          const baseName = path.posix.basename(cleanRel);
          const ext = path.posix.extname(baseName);
          const stem = ext ? baseName.slice(0, -ext.length) : baseName;
          const stamp = formatConflictTimestamp(new Date());
          let candidateName = `${stem} (conflict ${stamp})${ext}`;
          let candidateRel = dirRel === '.' ? candidateName : `${dirRel}/${candidateName}`;
          let candidateResolved = resolveSafeNotePath(root, candidateRel).resolved;
          let attempt = 1;
          while (true) {
            try {
              await stat(candidateResolved);
              candidateName = `${stem} (conflict ${stamp}-${attempt})${ext}`;
              candidateRel = dirRel === '.' ? candidateName : `${dirRel}/${candidateName}`;
              candidateResolved = resolveSafeNotePath(root, candidateRel).resolved;
              attempt += 1;
            } catch (err) {
              if (err?.code === 'ENOENT') break;
              throw err;
            }
          }
          targetPath = candidateResolved;
          savedRelPath = candidateRel;
        }
      }
    }

    await atomicWriteFile(targetPath, buf, { mtimeMs });
    const finalStat = await stat(targetPath);
    return {
      ok: true,
      conflict,
      savedPath: savedRelPath,
      sha256: newSha,
      size: finalStat.size,
      mtimeMs: Math.round(finalStat.mtimeMs),
    };
  }

  async function readStoredBundle() {
    try {
      const parsed = JSON.parse(await readFile(bundleFile, 'utf8'));
      return {
        updatedAt: Number(parsed?.updatedAt) || 0,
        settings: isPlainObject(parsed?.settings) ? { ...parsed.settings } : {},
        auth: isPlainObject(parsed?.auth) ? { ...parsed.auth } : {},
        _keyUpdatedAt: {
          settings: isPlainObject(parsed?._keyUpdatedAt?.settings) ? { ...parsed._keyUpdatedAt.settings } : {},
          auth: isPlainObject(parsed?._keyUpdatedAt?.auth) ? { ...parsed._keyUpdatedAt.auth } : {},
        },
      };
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return {
          updatedAt: 0,
          settings: {},
          auth: {},
          _keyUpdatedAt: { settings: {}, auth: {} },
        };
      }
      throw err;
    }
  }

  async function getBundle({ includeAuth = false } = {}) {
    const state = await readStoredBundle();
    const out = {
      updatedAt: state.updatedAt,
      settings: { ...state.settings },
    };
    if (includeAuth === true) {
      out.auth = { ...state.auth };
    }
    return out;
  }

  async function mergeBundle(incoming = {}, { includeAuth = false } = {}) {
    const state = await readStoredBundle();
    const incomingTs = Number.isFinite(Number(incoming?.updatedAt)) && Number(incoming.updatedAt) > 0
      ? Number(incoming.updatedAt)
      : Date.now();

    if (isPlainObject(incoming?.settings)) {
      for (const [key, val] of Object.entries(incoming.settings)) {
        if (val === undefined) continue;
        const prevTs = Number(state._keyUpdatedAt.settings[key]) || 0;
        if (!(key in state.settings) || incomingTs >= prevTs) {
          state.settings[key] = val;
          state._keyUpdatedAt.settings[key] = incomingTs;
        }
      }
    }

    if (includeAuth === true && isPlainObject(incoming?.auth)) {
      for (const [key, val] of Object.entries(incoming.auth)) {
        if (val === undefined) continue;
        const prevTs = Number(state._keyUpdatedAt.auth[key]) || 0;
        if (!(key in state.auth) || incomingTs >= prevTs) {
          state.auth[key] = val;
          state._keyUpdatedAt.auth[key] = incomingTs;
        }
      }
    }

    state.updatedAt = Math.max(state.updatedAt || 0, incomingTs);
    await atomicWriteFile(bundleFile, JSON.stringify(state, null, 2), { mode: 0o600 });

    const out = {
      updatedAt: state.updatedAt,
      settings: { ...state.settings },
    };
    if (includeAuth === true) {
      out.auth = { ...state.auth };
    }
    return out;
  }

  return {
    listManifest,
    readNote,
    writeNote,
    getBundle,
    mergeBundle,
  };
}
