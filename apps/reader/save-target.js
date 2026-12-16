
export function hasMatchingExtension(nameOrPath, targetExt) {
  if (typeof nameOrPath !== 'string' || typeof targetExt !== 'string' || !targetExt) return false;
  return nameOrPath.toLowerCase().endsWith(targetExt.toLowerCase());
}

async function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (typeof data === 'string') return new TextEncoder().encode(data);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (typeof Blob !== 'undefined' && data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  throw Error('Expected file bytes.');
}

function saveFiltersFor(targetExt) {
  const ext = String(targetExt || '').toLowerCase();
  if (ext === '.noteful') return [{ name: 'Noteful note', extensions: ['noteful'] }];
  if (ext === '.nfedit') return [{ name: 'NoteComplete project', extensions: ['nfedit'] }];
  if (ext === '.md' || ext === '.markdown') return [{ name: 'Markdown', extensions: ['md', 'markdown'] }];
  if (ext === '.html' || ext === '.htm') return [{ name: 'HTML', extensions: ['html', 'htm'] }];
  if (ext === '.txt') return [{ name: 'Text file', extensions: ['txt'] }];
  const bare = ext.replace(/^\./, '');
  return bare ? [{ name: `${bare.toUpperCase()} file`, extensions: [bare] }] : [];
}

async function ensureReadWritePermission(handle) {
  if (!handle) return false;
  if (typeof handle.queryPermission === 'function') {
    const state = await handle.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt');
    if (state === 'granted') return true;
    if (typeof handle.requestPermission === 'function') {
      const next = await handle.requestPermission({ mode: 'readwrite' }).catch(() => 'denied');
      return next === 'granted';
    }
    return false;
  }
  return true;
}

export async function saveDocumentInPlace({
  bytes,
  suggestedName,
  targetExt,
  mime = 'application/octet-stream',
  docMember = null,
  noteEntryKey = '',
  saveFileHandle = null,
  bridge = null,
  library = null,
  showSaveFilePicker = null,
  download = null,
}) {
  const payload = await toUint8Array(bytes);
  if (
    docMember?.source === 'local'
    && docMember.path
    && typeof bridge?.writeOpened === 'function'
    && hasMatchingExtension(docMember.path, targetExt)
  ) {
    await bridge.writeOpened(docMember.path, payload);
    return {
      kind: 'local',
      overwritten: true,
      cancelled: false,
      shared: false,
      path: docMember.path,
      name: docMember.name || suggestedName,
      size: payload.byteLength,
    };
  }

  if (
    saveFileHandle
    && typeof saveFileHandle.createWritable === 'function'
    && hasMatchingExtension(saveFileHandle.name, targetExt)
    && await ensureReadWritePermission(saveFileHandle)
  ) {
    const writable = await saveFileHandle.createWritable();
    await writable.write(payload);
    await writable.close();
    return {
      kind: 'handle',
      overwritten: true,
      cancelled: false,
      shared: false,
      handle: saveFileHandle,
      name: saveFileHandle.name,
      size: payload.byteLength,
    };
  }

  const importedKey = docMember?.source === 'imported'
    ? docMember.key
    : (typeof noteEntryKey === 'string' && noteEntryKey.startsWith('imported:') ? noteEntryKey : '');
  if (importedKey && typeof library?.keepSaved === 'function') {
    const entry = await library.entry(importedKey).catch(() => null);
    if (entry?.source === 'imported' && entry.filename) {
      const same = hasMatchingExtension(entry.filename, targetExt) && hasMatchingExtension(entry.name || entry.filename, targetExt);
      const updated = await library.keepSaved(same ? entry.name || entry.filename : suggestedName, new Blob([payload], { type: mime }), { key: entry.key });
      return {
        kind: 'imported',
        overwritten: same,
        cancelled: false,
        shared: false,
        entry: updated,
        name: updated.name,
        size: payload.byteLength,
      };
    }
  }

  if (typeof bridge?.saveFile === 'function') {
    const chosen = await bridge.saveFile(suggestedName, payload, saveFiltersFor(targetExt));
    if (!chosen) return { kind: 'cancelled', overwritten: false, cancelled: true, shared: false };
    return {
      kind: 'local',
      overwritten: false,
      cancelled: false,
      shared: false,
      path: chosen.path,
      name: chosen.name,
      size: chosen.size ?? payload.byteLength,
    };
  }

  if (typeof library?.keepSaved === 'function') {
    const entry = await library.keepSaved(suggestedName, new Blob([payload], { type: mime }));
    return {
      kind: 'imported',
      overwritten: false,
      created: true,
      cancelled: false,
      shared: false,
      entry,
      name: entry.name,
      size: payload.byteLength,
    };
  }

  if (typeof showSaveFilePicker === 'function') {
    try {
      const filters = saveFiltersFor(targetExt);
      const handle = await showSaveFilePicker({
        suggestedName,
        types: [{
          description: filters[0]?.name || 'File',
          accept: { [mime]: [targetExt] },
        }],
      });
      const writable = await handle.createWritable();
      await writable.write(payload);
      await writable.close();
      return {
        kind: 'handle',
        overwritten: false,
        cancelled: false,
        shared: false,
        handle,
        name: handle.name || suggestedName,
        size: payload.byteLength,
      };
    } catch (error) {
      if (error?.name === 'AbortError') {
        return { kind: 'cancelled', overwritten: false, cancelled: true, shared: false };
      }
      throw error;
    }
  }

  if (typeof download !== 'function') throw Error('No save handler available.');
  const delivery = await download(payload, suggestedName, mime);
  return {
    kind: 'download',
    overwritten: false,
    cancelled: Boolean(delivery?.cancelled),
    shared: Boolean(delivery?.shared),
    name: suggestedName,
    size: payload.byteLength,
  };
}
