import { copyFile, mkdtemp, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APPLE_EPOCH_MS = 978307200 * 1000;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DRAWING_UTIS = new Set([
  'com.apple.drawing',
  'com.apple.drawing.2',
  'com.apple.paper',
  'com.apple.drawing.legacy',
]);

let protoMod = null;
async function getProtoMod() {
  if (protoMod) return protoMod;
  const candidates = [
    path.resolve(HERE, 'reader/apple-notes-import.js'),
    path.resolve(HERE, '../reader/apple-notes-import.js'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      protoMod = await import(pathToFileURL(p).href);
      return protoMod;
    }
  }
  throw Error('Could not locate apple-notes-import.js decoder.');
}

export function defaultMacAppleNotesPath() {
  return path.join(os.homedir(), 'Library', 'Group Containers', 'group.com.apple.notes', 'NoteStore.sqlite');
}

export async function detectMacAppleNotesDb() {
  if (process.platform !== 'darwin') return { available: false, path: '' };
  const p = defaultMacAppleNotesPath();
  try {
    const s = await stat(p);
    return { available: s.isFile(), path: p };
  } catch {
    return { available: false, path: p };
  }
}

function maybeGunzip(buf) {
  if (!buf || buf.length < 2) return buf;
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try { return gunzipSync(buf); } catch { return buf; }
  }
  return buf;
}

export async function readAppleNotesSqlite(dbPath) {
  if (!dbPath || !existsSync(dbPath)) throw Error('NoteStore.sqlite file not found.');
  const { decodeAppleNoteProto: decodeProto, decodeAppleNoteTableProto: decodeTable } = await getProtoMod();
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'nc-apple-notes-'));
  const tmpDb = path.join(tmpDir, 'NoteStore.sqlite');

  try {
    await copyFile(dbPath, tmpDb);
    for (const suffix of ['-wal', '-shm']) {
      if (existsSync(`${dbPath}${suffix}`)) {
        await copyFile(`${dbPath}${suffix}`, `${tmpDb}${suffix}`).catch(() => {});
      }
    }

    const db = new DatabaseSync(tmpDb, { readOnly: true });
    try {
      const cols = new Set(db.prepare('PRAGMA table_info(ZICCLOUDSYNCINGOBJECT)').all().map((r) => r.name));
      if (!cols.size) throw Error('This SQLite file does not look like an Apple Notes NoteStore.sqlite database.');

      const hasDeleted = cols.has('ZMARKEDFORDELETION');
      const hasLocked = cols.has('ZISPASSWORDPROTECTED');
      const hasPinned = cols.has('ZISPINNED');
      const hasFolder = cols.has('ZFOLDER');
      const hasTitle2 = cols.has('ZTITLE2');
      const hasParent = cols.has('ZPARENT');
      const hasSnippet = cols.has('ZSNIPPET');
      const hasCreated = ['ZCREATIONDATE3', 'ZCREATIONDATE1', 'ZCREATIONDATE'].find(col => cols.has(col));
      const hasModified = ['ZMODIFICATIONDATE1', 'ZMODIFICATIONDATE'].find(col => cols.has(col));

      const folderMap = new Map();
      if (hasTitle2) {
        const fRows = db.prepare(
          `SELECT Z_PK as id, ZTITLE2 as title${hasParent ? ', ZPARENT as parent' : ''} FROM ZICCLOUDSYNCINGOBJECT WHERE ZTITLE2 IS NOT NULL${hasDeleted ? ' AND (ZMARKEDFORDELETION IS NULL OR ZMARKEDFORDELETION = 0)' : ''}`,
        ).iterate();
        for (const r of fRows) {
          if (r.title) folderMap.set(Number(r.id), { title: String(r.title).trim(), parent: Number(r.parent) || 0 });
        }
      }
      const folderPathOf = (fid) => {
        const parts = [];
        let cur = Number(fid) || 0;
        const seen = new Set();
        while (cur && folderMap.has(cur) && !seen.has(cur)) {
          seen.add(cur);
          const f = folderMap.get(cur);
          if (f.title) parts.unshift(f.title);
          cur = f.parent;
        }
        return parts.length ? parts.join(' / ') : 'Apple Notes';
      };

      const attachments = {};
      const drawingsByNoteId = new Map();
      if (cols.has('ZIDENTIFIER') && cols.has('ZTYPEUTI')) {
        const aCols = ['ZIDENTIFIER as id', 'ZTYPEUTI as uti'];
        if (cols.has('ZTITLE')) aCols.push('ZTITLE as title');
        if (cols.has('ZFILENAME')) aCols.push('ZFILENAME as filename');
        if (cols.has('ZALTTEXT')) aCols.push('ZALTTEXT as altText');
        if (cols.has('ZNOTE')) aCols.push('ZNOTE as noteId');
        const mergeCol = cols.has('ZMERGEABLEDATA1') ? 'ZMERGEABLEDATA1' : (cols.has('ZMERGEABLEDATA') ? 'ZMERGEABLEDATA' : null);
        if (mergeCol) {
          aCols.push(
            `CASE WHEN ZTYPEUTI IN ('com.apple.notes.table', 'com.apple.drawing', 'com.apple.drawing.2', 'com.apple.paper', 'com.apple.drawing.legacy') THEN ${mergeCol} END as mergeable`,
          );
        }
        const aRows = db.prepare(`SELECT ${aCols.join(', ')} FROM ZICCLOUDSYNCINGOBJECT WHERE ZIDENTIFIER IS NOT NULL AND ZTYPEUTI IS NOT NULL`).iterate();
        for (const a of aRows) {
          if (!a.id) continue;
          const id = String(a.id);
          const uti = String(a.uti || '');
          let tableMd = '';
          let vectorData = null;
          if (a.mergeable?.length) {
            if (uti === 'com.apple.notes.table') {
              tableMd = decodeTable(maybeGunzip(a.mergeable));
            } else if (DRAWING_UTIS.has(uti)) {
              vectorData = [new Uint8Array(a.mergeable)];
            }
          }
          attachments[id] = {
            title: a.title ? String(a.title) : '',
            filename: a.filename ? String(a.filename) : '',
            altText: a.altText ? String(a.altText) : '',
            uti,
            markdown: tableMd,
            vectorData,
          };
          if (DRAWING_UTIS.has(uti) && a.noteId != null) {
            const nid = Number(a.noteId);
            if (!drawingsByNoteId.has(nid)) drawingsByNoteId.set(nid, []);
            drawingsByNoteId.get(nid).push(id);
          }
        }
      }

      const noteSelect = [
        'o.Z_PK as id',
        'o.ZTITLE1 as title',
        hasSnippet ? 'o.ZSNIPPET as snippet' : 'NULL as snippet',
        hasFolder ? 'o.ZFOLDER as folderId' : '0 as folderId',
        hasLocked ? 'o.ZISPASSWORDPROTECTED as locked' : '0 as locked',
        hasPinned ? 'o.ZISPINNED as pinned' : '0 as pinned',
        hasCreated ? `o.${hasCreated} as created` : '0 as created',
        hasModified ? `o.${hasModified} as modified` : '0 as modified',
        hasLocked ? 'CASE WHEN o.ZISPASSWORDPROTECTED = 1 THEN NULL ELSE d.ZDATA END as zdata' : 'd.ZDATA as zdata',
      ];
      const rows = db.prepare(
        `SELECT ${noteSelect.join(', ')}
         FROM ZICCLOUDSYNCINGOBJECT o
         LEFT JOIN ZICNOTEDATA d ON d.ZNOTE = o.Z_PK
         WHERE (o.ZTITLE1 IS NOT NULL OR d.ZDATA IS NOT NULL)
           ${hasDeleted ? 'AND (o.ZMARKEDFORDELETION IS NULL OR o.ZMARKEDFORDELETION = 0)' : ''}`,
      ).iterate();

      const notes = [];
      const folderSet = new Set();
      let lockedCount = 0;

      for (const r of rows) {
        if (Number(r.locked) === 1) {
          lockedCount++;
          continue;
        }
        const folder = folderPathOf(r.folderId);
        let markdown = '';
        let decodedTitle = '';
        const referencedIds = [];
        const referencedSet = new Set();
        if (r.zdata?.length) {
          const trackedAttachments = new Proxy(attachments, {
            get(target, prop, receiver) {
              if (typeof prop === 'string' && Object.prototype.hasOwnProperty.call(target, prop)) {
                if (!referencedSet.has(prop)) {
                  referencedSet.add(prop);
                  referencedIds.push(prop);
                }
              }
              return Reflect.get(target, prop, receiver);
            },
          });
          const decoded = decodeProto(maybeGunzip(r.zdata), { attachments: trackedAttachments });
          markdown = decoded.markdown;
          decodedTitle = decoded.title;
        }
        const linkedDrawings = drawingsByNoteId.get(Number(r.id)) || [];
        for (const id of linkedDrawings) {
          if (!referencedSet.has(id)) {
            referencedSet.add(id);
            referencedIds.push(id);
          }
        }
        const noteAttachments = [];
        for (const id of referencedIds) {
          const att = attachments[id];
          if (att && DRAWING_UTIS.has(att.uti)) {
            noteAttachments.push({
              id,
              uti: att.uti,
              vectorData: att.vectorData || [],
            });
          }
        }
        const title = String(r.title || decodedTitle || 'Apple Note').trim();
        if (!markdown) {
          markdown = [title, r.snippet ? String(r.snippet).trim() : ''].filter(Boolean).join('\n\n');
        }
        if (!markdown.trim() && !noteAttachments.length) continue;
        folderSet.add(folder);
        const noteObj = {
          title,
          folder,
          markdown,
          createdAt: r.created ? Math.round(APPLE_EPOCH_MS + Number(r.created) * 1000) : 0,
          modifiedAt: r.modified ? Math.round(APPLE_EPOCH_MS + Number(r.modified) * 1000) : 0,
          pinned: Number(r.pinned) === 1,
        };
        if (noteAttachments.length) noteObj.attachments = noteAttachments;
        notes.push(noteObj);
      }

      return {
        notes,
        folders: [...folderSet],
        lockedCount,
        totalCount: notes.length + lockedCount,
      };
    } finally {
      db.close();
    }
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
