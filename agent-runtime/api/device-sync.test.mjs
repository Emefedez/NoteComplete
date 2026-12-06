import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createDeviceSync, resolveSafeNotePath } from './device-sync.js';
import { startAgentBridgeServer } from './bridge-server.js';
import { MockAgentRuntime } from '../core/mock-runtime.js';
import { syncBundleWithBridge } from '../../apps/reader/device-sync-client.js';

async function makeTempDirs() {
  const base = await mkdtemp(path.join(tmpdir(), 'nc-device-sync-'));
  const notesDir = path.join(base, 'notes');
  const stateDir = path.join(base, 'state');
  await mkdir(notesDir, { recursive: true });
  await mkdir(stateDir, { recursive: true });
  return { base, notesDir, stateDir, cleanup: () => rm(base, { recursive: true, force: true }) };
}

test('listManifest scans recursively, filters extensions, and skips dotfiles/hidden dirs', async () => {
  const { notesDir, stateDir, cleanup } = await makeTempDirs();
  try {
    await mkdir(path.join(notesDir, 'math'), { recursive: true });
    await mkdir(path.join(notesDir, '.hidden-dir'), { recursive: true });
    await writeFile(path.join(notesDir, 'lecture.noteful'), Buffer.from('noteful-bytes'));
    await writeFile(path.join(notesDir, 'math', 'algebra.pdf'), Buffer.from('%PDF-1.7'));
    await writeFile(path.join(notesDir, 'math', 'slides.pptx'), Buffer.from('pptx-data'));
    await writeFile(path.join(notesDir, 'ignore.exe'), Buffer.from('binary'));
    await writeFile(path.join(notesDir, '.secret.md'), Buffer.from('hidden'));
    await writeFile(path.join(notesDir, '.hidden-dir', 'inside.md'), Buffer.from('hidden-dir'));

    const sync = createDeviceSync({ notesDir, stateDir });
    const manifest = await sync.listManifest();

    assert.deepEqual(
      manifest.map((n) => n.relPath),
      ['lecture.noteful', 'math/algebra.pdf', 'math/slides.pptx'],
    );
    for (const item of manifest) {
      assert.match(item.id, /^[0-9a-f]{16}$/);
      assert.match(item.sha256, /^[0-9a-f]{64}$/);
      assert.ok(item.size > 0);
      assert.ok(item.mtimeMs > 0);
    }
  } finally {
    await cleanup();
  }
});

test('resolveSafeNotePath blocks path traversal, absolute paths, and hidden segments', () => {
  const root = '/tmp/nc-notes';
  assert.throws(() => resolveSafeNotePath(root, '../etc/passwd'), /traversal|escapes/i);
  assert.throws(() => resolveSafeNotePath(root, 'sub/../../etc/passwd'), /traversal|escapes/i);
  assert.throws(() => resolveSafeNotePath(root, '/etc/passwd'), /absolute/i);
  assert.throws(() => resolveSafeNotePath(root, '.env'), /hidden/i);
  assert.throws(() => resolveSafeNotePath(root, 'folder/.secret/note.md'), /hidden/i);
  assert.throws(() => resolveSafeNotePath(root, 'note.md\0.pdf'), /null byte/i);
  const ok = resolveSafeNotePath(root, 'folder\\sub/note.nfedit');
  assert.equal(ok.relPath, 'folder/sub/note.nfedit');
  assert.equal(ok.resolved, path.resolve(root, 'folder/sub/note.nfedit'));
});

test('writeNote writes atomically, preserves mtimeMs, and creates conflict copy on sha256 mismatch', async () => {
  const { notesDir, stateDir, cleanup } = await makeTempDirs();
  try {
    const sync = createDeviceSync({ notesDir, stateDir });
    const targetMtime = 1710000000000;

    const first = await sync.writeNote('bio/cell.md', Buffer.from('# Version 1'), { mtimeMs: targetMtime });
    assert.equal(first.ok, true);
    assert.equal(first.conflict, false);
    assert.equal(first.savedPath, 'bio/cell.md');
    assert.ok(Math.abs(first.mtimeMs - targetMtime) < 2000);

    const read1 = await sync.readNote('bio/cell.md');
    assert.equal(read1.bytes.toString('utf8'), '# Version 1');
    assert.equal(read1.sha256, first.sha256);

    // Matching baseSha256 updates in place
    const second = await sync.writeNote('bio/cell.md', Buffer.from('# Version 2'), { baseSha256: first.sha256 });
    assert.equal(second.conflict, false);
    assert.equal(second.savedPath, 'bio/cell.md');

    // Stale baseSha256 creates a conflict copy without overwriting Version 2
    const conflictRes = await sync.writeNote('bio/cell.md', Buffer.from('# Conflicting edit'), { baseSha256: first.sha256 });
    assert.equal(conflictRes.ok, true);
    assert.equal(conflictRes.conflict, true);
    assert.match(conflictRes.savedPath, /^bio\/cell \(conflict \d{4}-\d{2}-\d{2}-\d{6}\)\.md$/);

    const origAfter = await sync.readNote('bio/cell.md');
    assert.equal(origAfter.bytes.toString('utf8'), '# Version 2');

    const conflictAfter = await sync.readNote(conflictRes.savedPath);
    assert.equal(conflictAfter.bytes.toString('utf8'), '# Conflicting edit');
  } finally {
    await cleanup();
  }
});

test('settings and opt-in auth bundle merges newer keys and omits auth unless requested', async () => {
  const { notesDir, stateDir, cleanup } = await makeTempDirs();
  try {
    const sync = createDeviceSync({ notesDir, stateDir });

    const merged1 = await sync.mergeBundle({
      updatedAt: 2000,
      settings: { 'notecomplete-dark-pages': '1', 'notecomplete-ocr-quality': 'high' },
      auth: { 'notecomplete-drive-token': 'secret-should-not-save' },
    }, { includeAuth: false });

    assert.equal(merged1.settings['notecomplete-dark-pages'], '1');
    assert.equal('auth' in merged1, false);

    // Verify auth was NOT persisted when includeAuth was false
    const checkAuth = await sync.getBundle({ includeAuth: true });
    assert.deepEqual(checkAuth.auth, {});

    // Older timestamp should NOT overwrite newer key, but new key is added
    const merged2 = await sync.mergeBundle({
      updatedAt: 1000,
      settings: { 'notecomplete-dark-pages': '0', 'notecomplete-audio-speed': '1.25' },
    }, { includeAuth: false });
    assert.equal(merged2.settings['notecomplete-dark-pages'], '1');
    assert.equal(merged2.settings['notecomplete-audio-speed'], '1.25');

    // Opt-in auth merge persists and returns auth
    const merged3 = await sync.mergeBundle({
      updatedAt: 3000,
      settings: { 'notecomplete-dark-pages': '0' },
      auth: { 'notecomplete-drive-token': 'drive-tok-123' },
    }, { includeAuth: true });
    assert.equal(merged3.settings['notecomplete-dark-pages'], '0');
    assert.equal(merged3.auth['notecomplete-drive-token'], 'drive-tok-123');

    // Persisted JSON exists in stateDir/device-sync-bundle.json
    const raw = JSON.parse(await readFile(path.join(stateDir, 'device-sync-bundle.json'), 'utf8'));
    assert.equal(raw.auth['notecomplete-drive-token'], 'drive-tok-123');
  } finally {
    await cleanup();
  }
});

test('Bridge HTTP sync routes enforce bearer auth, stream notes with headers, and work with reader sync client', async () => {
  const { notesDir, stateDir, cleanup } = await makeTempDirs();
  const deviceSync = createDeviceSync({ notesDir, stateDir });
  const runtime = new MockAgentRuntime();
  const bridge = await startAgentBridgeServer({
    runtime,
    host: '127.0.0.1',
    port: 0,
    allowLocalhostWithoutToken: false,
    deviceSync,
  });

  try {
    // 1. Health advertises sync capability
    const health = await (await fetch(`${bridge.origin}/health`)).json();
    assert.equal(health.capabilities.sync, true);

    // 2. Unauthenticated requests rejected
    assert.equal((await fetch(`${bridge.origin}/sync/manifest`)).status, 401);
    assert.equal((await fetch(`${bridge.origin}/sync/bundle`)).status, 401);

    // 3. Pair device
    const { code } = bridge.pairing.createPairingCode();
    const paired = await (await fetch(`${bridge.origin}/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, deviceName: 'iPad Air', platform: 'ios', transport: 'lan' }),
    })).json();
    const authHeaders = { Authorization: `Bearer ${paired.token}` };

    // 4. PUT /sync/note & GET /sync/note
    const putRes = await (await fetch(`${bridge.origin}/sync/note?path=physics/waves.md`, {
      method: 'PUT',
      headers: { ...authHeaders, 'X-NoteComplete-Mtime': '1715000000000' },
      body: Buffer.from('# Waves\nE = hf'),
    })).json();
    assert.equal(putRes.ok, true);
    assert.equal(putRes.conflict, false);

    const getRes = await fetch(`${bridge.origin}/sync/note?path=physics/waves.md`, { headers: authHeaders });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get('x-notecomplete-sha256'), putRes.sha256);
    assert.ok(Number(getRes.headers.get('x-notecomplete-mtime')) > 0);
    assert.equal(await getRes.text(), '# Waves\nE = hf');

    // 5. GET /sync/manifest
    const manifest = await (await fetch(`${bridge.origin}/sync/manifest`, { headers: authHeaders })).json();
    assert.equal(manifest.notes.length, 1);
    assert.equal(manifest.notes[0].relPath, 'physics/waves.md');

    // 6. Test reader device-sync-client against live bridge
    const fakeStoreMap = new Map([
      ['notecomplete-dark-pages', '1'],
      ['notecomplete-drive-token', 'secret-drive-tok'],
      ['notecomplete-agent-bridge-v1', '{"url":"local"}'],
    ]);
    const fakeStore = {
      get length() { return fakeStoreMap.size; },
      key: (i) => [...fakeStoreMap.keys()][i] ?? null,
      getItem: (k) => (fakeStoreMap.has(k) ? fakeStoreMap.get(k) : null),
      setItem: (k, v) => { fakeStoreMap.set(k, String(v)); },
      removeItem: (k) => { fakeStoreMap.delete(k); },
    };

    const syncResult = await syncBundleWithBridge(
      { url: bridge.origin, token: paired.token },
      { includeAuth: false, store: fakeStore },
    );
    assert.equal(syncResult.ok, true);
    assert.equal(syncResult.noteCount, 1);
    assert.equal(syncResult.merged.settings['notecomplete-dark-pages'], '1');
    assert.equal('auth' in syncResult.merged, false);

    // GET /sync/bundle?includeAuth=0 omits auth
    const bNoAuth = await (await fetch(`${bridge.origin}/sync/bundle?includeAuth=0`, { headers: authHeaders })).json();
    assert.equal('auth' in bNoAuth, false);

    // Sync with includeAuth: true includes auth token
    const syncWithAuth = await syncBundleWithBridge(
      { url: bridge.origin, token: paired.token },
      { includeAuth: true, store: fakeStore },
    );
    assert.equal(syncWithAuth.merged.auth['notecomplete-drive-token'], 'secret-drive-tok');

    const bWithAuth = await (await fetch(`${bridge.origin}/sync/bundle?includeAuth=1`, { headers: authHeaders })).json();
    assert.equal(bWithAuth.auth['notecomplete-drive-token'], 'secret-drive-tok');
  } finally {
    await bridge.stop();
    await cleanup();
  }
});
