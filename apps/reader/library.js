import { isVideoName, isRDataName } from './text-types.js';

// Desktop IPC gives us exclusive ownership of these bytes. Keep the File
// snapshot for covers, fingerprints and retries, but transfer the original
// buffer to the document worker on the first open.
const desktopBuffers = new WeakMap();
export function desktopFile(bytes, name, options) {
  const file = new File([bytes], name, options);
  const buffer = bytes instanceof ArrayBuffer ? bytes : bytes.buffer;
  if (buffer instanceof ArrayBuffer && buffer.byteLength === file.size && file.size)
    desktopBuffers.set(file, buffer);
  return file;
}
export function takeDesktopBuffer(file) {
  const bytes = desktopBuffers.get(file);
  desktopBuffers.delete(file);
  return bytes;
}

export function idbStore(name = 'notecomplete-library') {
  let db;
  const open = () => db ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 3);
    request.onupgradeneeded = () => {
      for (const store of ['entries', 'covers', 'settings', 'search', 'files'])
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = async (store, mode, fn) => {
    const tx = (await open()).transaction(store, mode), request = fn(tx.objectStore(store));
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    get: (store, key) => run(store, 'readonly', s => s.get(key)),
    set: (store, key, value) => run(store, 'readwrite', s => s.put(value, key)),
    delete: (store, key) => run(store, 'readwrite', s => s.delete(key)),
    values: store => run(store, 'readonly', s => s.getAll()),
    keys: store => run(store, 'readonly', s => s.getAllKeys()),
  };
}

export function memoryStore() {
  const stores = { entries: new Map(), covers: new Map(), settings: new Map(), search: new Map(), files: new Map() };
  return {
    get: async (store, key) => stores[store].get(key),
    set: async (store, key, value) => { stores[store].set(key, value); },
    delete: async (store, key) => { stores[store].delete(key); },
    values: async store => [...stores[store].values()],
    keys: async store => [...stores[store].keys()],
  };
}

export function sameContentOnce(entries) {
  const best = new Map();
  for (const e of entries) {
    if (!e.md5) continue;
    const seen = best.get(e.md5);
    if (!seen || Date.parse(e.modifiedTime || 0) > Date.parse(seen.modifiedTime || 0)) best.set(e.md5, e);
  }
  return entries.filter(e => !e.md5 || best.get(e.md5) === e);
}
export async function freeName(name, isTaken) {
  if (!(await isTaken(name))) return name;
  for (let n = 2; ; n++) {
    const next = name.replace(/(\.[^.]*)?$/, ` (${n})$1`);
    if (!(await isTaken(next))) return next;
  }
}

export function safeName(name) {
  const cleaned = String(name || 'Note').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '_').slice(0, 180).trim();
  return cleaned || 'Note';
}

function directoryFolder(handle, kind, label) {
  const permitted = async (ask) => {
    if (!handle.queryPermission) return true;
    let state = await handle.queryPermission({ mode: 'readwrite' });
    if (state === 'prompt' && ask) state = await handle.requestPermission({ mode: 'readwrite' });
    return state === 'granted';
  };
  return {
    kind, label,
    async read(name) {
      if (!(await permitted(true))) return null;
      try { return await (await handle.getFileHandle(name)).getFile(); } catch { return null; }
    },
    async remove(name) {
      if (!(await permitted(true))) return;
      await handle.removeEntry(name).catch(() => {   });
    },
    async write(name, blob) {
      if (!(await permitted(true))) throw Error('NoteComplete no longer has access to the downloads folder. Choose it again.');
      const writable = await (await handle.getFileHandle(name, { create: true })).createWritable();
      await writable.write(blob);
      await writable.close();
    },
  };
}

function storeFolder(store) {
  return {
    kind: 'browser', label: 'Browser storage',
    async read(name) {
      const kept = await store.get('files', name).catch(() => null);
      return kept ? new Blob([kept.bytes], { type: kept.type || '' }) : null;
    },
    async write(name, blob) { await store.set('files', name, { bytes: await blob.arrayBuffer(), type: blob.type || '' }); },
    remove: name => store.delete('files', name).catch(() => {   }),
  };
}
export function canWriteFiles(scope = globalThis) {
  return !scope.FileSystemFileHandle || typeof scope.FileSystemFileHandle.prototype?.createWritable === 'function';
}

function bridgeFolder(bridge, label) {
  return {
    kind: 'folder', label,
    async read(name) {
      const bytes = await bridge.read(name);
      return bytes ? new Blob([bytes]) : null;
    },
    async write(name, blob) { await bridge.write(name, new Uint8Array(await blob.arrayBuffer())); },
    remove: name => bridge.remove(name),
  };
}

export const plainTitle = (name) => String(name || '').replace(/\.(noteful|notepart|notecomp|notecomplete|nfedit)$/i, '');
export const entryTitle = (entry) => entry?.title || plainTitle(entry?.name);
export function parentFolderName(path) {
  const parts = String(path || '').split(/[\\/]/).filter(Boolean);
  return parts.length >= 2 ? parts.at(-2) : '';
}
export function entrySourceLabel(entry) {
  if (!entry) return 'This device';
  if (entry.source === 'drive') return entry.folder ? `Google Drive / ${entry.folder}` : 'Google Drive';
  if (entry.source === 'archive') return entry.folder ? `Internet Archive / ${entry.folder}` : 'Internet Archive';
  if (entry.source === 'dropbox') return entry.folder ? `Dropbox / ${entry.folder}` : 'Dropbox';
  if (entry.source === 'github') return entry.folder ? `GitHub / ${entry.folder}` : 'GitHub';
  if (entry.source === 'webdav') return entry.folder ? `WebDAV / ${entry.folder}` : 'Nextcloud / WebDAV';
  if (entry.source === 'web') {
    try {
      const host = new URL(entry.url).hostname.replace(/^www\./, '');
      if (host) return `Web link · ${host}`;
    } catch {   }
    return 'Web link';
  }
  if (entry.source === 'imported') return [entry.origin || 'Imported', entry.folder].filter(Boolean).join(' / ');
  if (entry.source === 'local') {
    const folder = parentFolderName(entry.path);
    return folder ? `This device / ${folder}` : 'This device';
  }
  return entry.folder || entry.origin || 'This device';
}
export class Library {
  constructor({ store = idbStore(), bridge = globalThis.notecompleteFiles, storage = globalThis.navigator?.storage, picker = globalThis.showDirectoryPicker, md5 = null, writable = canWriteFiles() } = {}) {
    Object.assign(this, { store, bridge, storage, picker, md5, writable });
    this.folder = null;
    this.last = 0;
  }
  now() { return (this.last = Math.max(Date.now(), this.last + 1)); }
  async location() {
    if (this.folder) return this.folder;
    if (this.bridge) {
      const label = await this.bridge.folder();
      return (this.folder = bridgeFolder(this.bridge, label));
    }
    const handle = await this.store.get('settings', 'directory').catch(() => null);
    if (handle) return (this.folder = directoryFolder(handle, 'directory', handle.name));
    this.storage?.persist?.().catch(() => {   });
    if (this.storage?.getDirectory && this.writable) {
      const root = await this.storage.getDirectory().catch(() => null);
      if (root) return (this.folder = directoryFolder(root, 'browser', 'Browser storage'));
    }
    return (this.folder = storeFolder(this.store));
  }
  entryLocation(entry) {
    return entry?.storage === 'browser' ? storeFolder(this.store) : this.location();
  }
  get canChoose() { return !!(this.bridge || this.picker); }
  async choose() {
    if (this.bridge) {
      const label = await this.bridge.choose();
      if (!label) return null;
      this.folder = bridgeFolder(this.bridge, label);
    } else if (this.picker) {
      const handle = await this.picker({ id: 'notecomplete-downloads', mode: 'readwrite' });
      await this.store.set('settings', 'directory', handle);
      this.folder = directoryFolder(handle, 'directory', handle.name);
    } else return null;
    return this.folder;
  }
  key(file) {
    if (typeof file === 'string') return file;
    if (file?.source === 'archive' || file?.archiveId) return `archive:${file.archiveId}:${file.path || file.name}`;
    if (file?.source === 'dropbox') return 'dropbox:' + (file.dropboxId || file.id);
    if (file?.source === 'github') return 'github:' + (file.githubId || file.id || `${file.repo}:${file.path || file.name}`);
    if (file?.source === 'webdav') return 'webdav:' + (file.webdavId || file.id || file.path || file.name);
    return 'drive:' + file.id;
  }
  entry(file) { return this.store.get('entries', this.key(file)); }
  async cached(file) {
    const entry = await this.entry(file);
    if (entry && (!file.rev || !entry.rev || entry.rev === file.rev) && (!file.modifiedTime || entry.modifiedTime === file.modifiedTime) && (!file.size || String(entry.size) === String(file.size))) {
      const blob = await (await this.location()).read(entry.filename);
      if (blob && (!entry.size || blob.size === Number(entry.size))) return new File([blob], file.name, { type: file.mimeType || '' });
    }
    return this.reuse(file);
  }
  async reuse(file) {
    if (!file.md5Checksum) return null;
    const entries = (await this.store.values('entries')).filter(e => e.source === 'drive');
    let match = entries.find(e => e.md5 === file.md5Checksum);
    if (!match && this.md5) {
      for (const e of entries.filter(e => !e.md5 && e.name === file.name && String(e.size) === String(file.size))) {
        const blob = await (await this.location()).read(e.filename);
        if (!blob) continue;
        e.md5 = await this.md5(new Uint8Array(await blob.arrayBuffer()));
        await this.store.set('entries', e.key, e);
        if (e.md5 === file.md5Checksum) { match = e; break; }
      }
    }
    if (!match) return null;
    const blob = await (await this.location()).read(match.filename);
    if (!blob) return null;
    const entry = { ...match, key: this.key(file), driveId: file.id, resourceKey: file.resourceKey, name: file.name, mimeType: file.mimeType, modifiedTime: file.modifiedTime, size: String(blob.size), md5: file.md5Checksum, parent: file.parents?.[0] || match.parent || null };
    await this.store.set('entries', entry.key, entry);
    if (match.key !== entry.key) {
      const cover = await this.cover(this.coverKey({ id: match.driveId, modifiedTime: match.modifiedTime }));
      if (cover) await this.saveCover(this.coverKey(file), cover);
      await this.store.delete('entries', match.key);
    }
    return new File([blob], file.name, { type: file.mimeType || '' });
  }
  async keep(file, downloaded) {
    const folder = await this.location();
    const previous = await this.entry(file);
    const others = (await this.store.values('entries')).filter(e => e.key !== this.key(file));
    const filename = previous?.filename || await freeName(safeName(file.name), name => others.some(e => e.filename === name));
    await folder.write(filename, downloaded);
    const isArchive = file.source === 'archive' || !!file.archiveId, isDropbox = file.source === 'dropbox';
    const isGithub = file.source === 'github', isWebdav = file.source === 'webdav';
    const entry = {
      key: this.key(file),
      source: isArchive ? 'archive' : isDropbox ? 'dropbox' : isGithub ? 'github' : isWebdav ? 'webdav' : 'drive',
      name: file.name,
      mimeType: file.mimeType || (file.name.endsWith('.pdf') ? 'application/pdf' : ''),
      modifiedTime: file.modifiedTime || null,
      size: String(downloaded.size),
      filename,
      openedAt: this.now(),
      ...(isArchive
        ? { archiveId: file.archiveId, path: file.path, ...(file.folderName || previous?.folder ? { folder: file.folderName || previous.folder } : {}) }
        : isDropbox
        ? { dropboxId: file.id, path: file.path, rev: file.rev || null, contentHash: file.contentHash || null, parent: file.parents?.[0] ?? null, ...(file.folderName || previous?.folder ? { folder: file.folderName || previous.folder } : {}) }
        : isGithub
        ? { githubId: file.id, repo: file.repo, branch: file.branch || 'main', path: file.path, sha: file.sha || null, ...(file.folderName || previous?.folder ? { folder: file.folderName || previous.folder } : {}) }
        : isWebdav
        ? { webdavId: file.id, path: file.path, etag: file.etag || null, ...(file.folderName || previous?.folder ? { folder: file.folderName || previous.folder } : {}) }
        : { driveId: file.id, resourceKey: file.resourceKey, md5: file.md5Checksum || null, parent: file.parents?.[0] || null, ...(file.folderName || previous?.folder ? { folder: file.folderName || previous.folder } : {}) }),
      ...(previous?.title ? { title: previous.title } : {})
    };
    await this.store.set('entries', entry.key, entry);
    return entry;
  }
  async rememberImported(file, { origin = 'Imported', folder = '', fallbackToBrowser = false } = {}) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let digest = '';
    if (this.md5) {
      try { digest = await this.md5(bytes); } catch {   }
    } else if (globalThis.crypto?.subtle?.digest) {
      try {
        const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
        digest = Array.from(hash.slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
      } catch {   }
    }
    if (!digest) digest = `${safeName(file.name)}:${file.size}`;
    let key = 'imported:' + digest;
    let previous = await this.store.get('entries', key);
    for (let n = 2; previous?.edited && n < 100; n++) previous = await this.store.get('entries', (key = `imported:${digest}:${n}`));
    const entries = await this.store.values('entries');
    const write = async (loc, name) => {
      const filename = name || await freeName(safeName(file.name),
        async next => entries.some(e => e.filename === next && e.key !== key) || !!(await loc.read(next).catch(() => null)));
      await loc.write(filename, file);
      return filename;
    };
    let filename, storage = previous?.storage;
    try {
      filename = await write(await this.entryLocation(previous), previous?.filename);
    } catch (error) {
      if (!fallbackToBrowser || storage === 'browser') throw error;
      filename = await write(storeFolder(this.store));
      storage = 'browser';
    }
    const entry = {
      key,
      source: 'imported',
      origin: String(origin || previous?.origin || 'Imported').trim() || 'Imported',
      ...(folder || previous?.folder ? { folder: folder || previous.folder } : {}),
      name: file.name || previous?.name || 'Imported file',
      mimeType: file.type || previous?.mimeType || '',
      size: String(bytes.byteLength),
      filename,
      ...(storage ? { storage } : {}),
      openedAt: this.now(),
      ...(previous?.title ? { title: previous.title } : {}),
    };
    await this.store.set('entries', key, entry);
    return entry;
  }
  async keepSaved(name, blob, { key = '', origin = 'This device' } = {}) {
    const previous = key ? await this.store.get('entries', key) : null;
    const entryKey = previous?.key || key || `imported:saved-${this.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const loc = await this.entryLocation(previous);
    const entries = await this.store.values('entries');
    const ext = (n) => (/\.[^.]+$/.exec(String(n || ''))?.[0] || '').toLowerCase();
    const sameName = previous?.filename && ext(previous.filename) === ext(name);
    const filename = sameName ? previous.filename : await freeName(safeName(name),
      async n => entries.some(e => e.filename === n && e.key !== entryKey) || !!(await loc.read(n).catch(() => null)));
    await loc.write(filename, blob);
    if (previous?.filename && previous.filename !== filename && !entries.some(e => e.key !== entryKey && e.filename === previous.filename))
      await loc.remove?.(previous.filename);
    const entry = {
      ...(previous || {}),
      key: entryKey,
      source: 'imported',
      origin: previous?.origin || origin,
      name,
      mimeType: blob.type || '',
      size: String(blob.size),
      filename,
      edited: true,
      openedAt: this.now(),
    };
    await this.store.set('entries', entryKey, entry);
    return entry;
  }
  async rememberLocal(path, name, size) {
    const previous = await this.store.get('entries', 'local:' + path);
    const entry = { key: 'local:' + path, source: 'local', path, name, size: String(size), openedAt: this.now(), ...(previous?.title ? { title: previous.title } : {}) };
    await this.store.set('entries', entry.key, entry);
    return entry;
  }
  async moveLocal(oldPath, newPath, name) {
    const oldKey = 'local:' + oldPath, entry = await this.store.get('entries', oldKey);
    if (!entry) return null;
    const moved = { ...entry, key: 'local:' + newPath, path: newPath, name };
    await this.store.set('entries', moved.key, moved);
    const cover = await this.cover(oldKey);
    if (cover) await this.saveCover(moved.key, cover);
    await this.store.delete('entries', oldKey);
    await this.store.delete('covers', oldKey);
    return moved;
  }
  async rename(key, title) {
    const entry = await this.store.get('entries', key);
    if (!entry) return null;
    const next = String(title || '').trim().slice(0, 200);
    const { title: _old, ...rest } = entry;
    const renamed = next && next !== plainTitle(entry.name) ? { ...rest, title: next } : rest;
    await this.store.set('entries', key, renamed);
    return renamed;
  }
  async rememberWeb(url, name) {
    const key = 'web:' + url, previous = await this.store.get('entries', key);
    const entry = { key, source: 'web', url, name: name || previous?.name || url, openedAt: this.now(), ...(previous?.title ? { title: previous.title } : {}) };
    await this.store.set('entries', key, entry);
    return entry;
  }
  async touch(key) {
    const entry = await this.store.get('entries', key);
    if (entry) await this.store.set('entries', key, { ...entry, openedAt: this.now() });
  }
  async forget(key, { deleteFile = false } = {}) {
    const entry = await this.store.get('entries', key);
    if (deleteFile && entry?.filename && entry.source !== 'local') await (await this.entryLocation(entry)).remove?.(entry.filename);
    await this.store.delete('entries', key);
    await this.store.delete('covers', key);
    if (entry?.source === 'drive') await this.store.delete('covers', this.coverKey({ id: entry.driveId, modifiedTime: entry.modifiedTime }));
    if (['dropbox', 'github', 'webdav'].includes(entry?.source)) await this.store.delete('covers', this.coverKey(entry));
  }
  async recent(limit = 24) {
    const all = (await this.store.values('entries')).sort((a, b) => b.openedAt - a.openedAt);
    return sameContentOnce(all).slice(0, limit);
  }
  async mergeDuplicates() {
    if (!this.md5) return 0;
    const drive = (await this.store.values('entries')).filter(e => e.source === 'drive');
    const groups = new Map();
    for (const e of drive) { const k = `${e.name}\u0000${e.size}`; groups.set(k, [...(groups.get(k) || []), e]); }
    let merged = 0;
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      for (const e of group.filter(e => !e.md5)) {
        const blob = await (await this.location()).read(e.filename);
        if (!blob) continue;
        e.md5 = await this.md5(new Uint8Array(await blob.arrayBuffer()));
        await this.store.set('entries', e.key, e);
      }
      const byMd5 = new Map();
      for (const e of group.filter(e => e.md5)) byMd5.set(e.md5, [...(byMd5.get(e.md5) || []), e]);
      for (const same of byMd5.values()) {
        const [keep, ...extra] = same.sort((a, b) => Date.parse(b.modifiedTime || 0) - Date.parse(a.modifiedTime || 0));
        for (const e of extra) {
          if (e.filename !== keep.filename) await (await this.location()).remove?.(e.filename);
          await this.store.delete('entries', e.key);
          keep.openedAt = Math.max(keep.openedAt, e.openedAt);
          merged++;
        }
        await this.store.set('entries', keep.key, keep);
      }
    }
    return merged;
  }
  async pathOf(entry) {
    if (!entry) return '';
    if (entry.source === 'local') return entry.path || '';
    if (!entry.filename) return '';
    const folder = await this.entryLocation(entry);
    if (folder.kind !== 'folder') return '';
    const sep = folder.label.includes('\\') && !folder.label.includes('/') ? '\\' : '/';
    return `${folder.label.replace(/[\\/]+$/, '')}${sep}${entry.filename}`;
  }
  async open(entry) {
    if (entry.source === 'web' || entry.source === 'archive') return null;
    if (entry.source === 'local') {
      if (isVideoName(entry.name) || isRDataName(entry.name)) return new File([], entry.name);
      const bytes = await this.bridge?.readRecent(entry.path);
      return bytes ? desktopFile(bytes, entry.name) : null;
    }
    const blob = await (await this.entryLocation(entry)).read(entry.filename);
    return blob ? new File([blob], entry.name, { type: entry.mimeType || '' }) : null;
  }
  coverKey(file) { return `${this.key(file)}@${file.modifiedTime || ''}`; }
  cover(key) { return this.store.get('covers', key).catch(() => null); }
  facts(key) { return this.store.get('settings', `facts:${key}`).catch(() => null); }
  saveFacts(key, value) { return this.store.set('settings', `facts:${key}`, value).catch(() => {   }); }
  searchData(fingerprint) { return this.store.get('search', fingerprint).catch(() => null); }
  saveSearchData(fingerprint, value) { return this.store.set('search', fingerprint, value).catch(() => {   }); }
  saveCover(key, url) { return this.store.set('covers', key, url).catch(() => {   }); }
}
