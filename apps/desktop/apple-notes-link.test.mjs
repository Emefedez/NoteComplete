import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { runInNewContext } from 'node:vm';
import { parseAppleNotesUrl, isAppleNotesUrl, decodeAppleNoteProto } from '../reader/apple-notes-import.js';
import { extractCloudKitNoteFromJson, importAppleNoteFromUrl } from './apple-notes-link.js';

test('parseAppleNotesUrl extracts canonical URL, shortGUID, and decoded hash title', () => {
  const a = parseAppleNotesUrl('https://www.icloud.com/notes/0aB1cD2eF3gH4iJ#Exam_Notes_2025');
  assert.deepEqual(a, {
    url: 'https://www.icloud.com/notes/0aB1cD2eF3gH4iJ#Exam_Notes_2025',
    shortGUID: '0aB1cD2eF3gH4iJ',
    hintTitle: 'Exam Notes 2025',
  });
  const b = parseAppleNotesUrl('Check out my note:\nicloud.com/notes/0987654321abcd#Gu%C3%ADa_ESTI');
  assert.equal(b.shortGUID, '0987654321abcd');
  assert.equal(b.hintTitle, 'Guía ESTI');
  assert.equal(isAppleNotesUrl('https://example.com/notes/1234567'), false);
  assert.equal(parseAppleNotesUrl(''), null);
});

test('extractCloudKitNoteFromJson decodes unencrypted gzipped Apple Note protobufs', () => {
  // Minimal NoteStoreProto: field 2 (Document) -> field 3 (Note) -> field 2 (string text)
  const noteText = Buffer.from('Hello from CloudKit\nSecond line', 'utf8');
  const noteMsg = Buffer.concat([Buffer.from([0x12, noteText.length]), noteText]);
  const docMsg = Buffer.concat([Buffer.from([0x1a, noteMsg.length]), noteMsg]);
  const rootMsg = Buffer.concat([Buffer.from([0x12, docMsg.length]), docMsg]);
  const gz = gzipSync(rootMsg).toString('base64');

  const hit = extractCloudKitNoteFromJson({
    results: [{
      rootRecord: {
        fields: {
          Title: { value: Buffer.from('My Shared Note', 'utf8').toString('base64') },
          TextData: { value: gz },
        },
      },
    }],
  }, decodeAppleNoteProto);

  assert.ok(hit);
  assert.equal(hit.title, 'My Shared Note');
  assert.match(hit.markdown, /Hello from CloudKit/);
  assert.match(hit.markdown, /Second line/);
});

test('importAppleNoteFromUrl waits past the invitation page and imports the rendered editor', async () => {
  let destroyed = false;
  let loadedUrl = '';
  let optsCaptured = null;
  let polls = 0;
  const invitation = {
    innerText: 'Shared via iCloud. Accept Invitation. Sign in to your Apple Account.',
    innerHTML: '<h2>Shared via iCloud</h2><p>Accept Invitation</p>',
    closest: () => null,
    querySelectorAll: () => [],
    cloneNode() { return this; },
  };
  const editor = {
    ...invitation,
    innerText: 'Lecture 5. Key formula and link. Done item.',
    innerHTML: '<h1>Lecture 5</h1><p>Key <strong>formula</strong> and <a href="https://example.com">link</a>.</p><ul><li><input type="checkbox" checked>Done item</li></ul>',
  };

  class FakeWindow {
    constructor(opts) {
      optsCaptured = opts;
      this.handlers = {};
      this.webContents = {
        setWindowOpenHandler() {},
        mainFrame: {
          framesInSubtree: [{
            async executeJavaScript(script) {
              // Keep the invitation visible for longer than the stability check.
              const notesOpen = ++polls >= 4;
              return runInNewContext(script, {
                URL,
                location: { href: notesOpen
                  ? 'https://www.icloud.com/applications/notes3/current/en-us/index.html'
                  : 'https://www.icloud.com/notes/0aB1cD2eF3gH4iJ' },
                document: {
                  title: 'Lecture 5',
                  querySelector: () => null,
                  querySelectorAll(selector) {
                    if (selector === 'main') return [invitation];
                    if (selector === '.notes-editor-view' && notesOpen) return [editor];
                    return [];
                  },
                },
              });
            },
          }],
        },
      };
    }
    on(ev, fn) { this.handlers[ev] = fn; }
    async loadURL(u) { loadedUrl = u; }
    isDestroyed() { return destroyed; }
    destroy() { destroyed = true; }
  }

  const res = await importAppleNoteFromUrl({
    BrowserWindow: FakeWindow,
    url: 'https://www.icloud.com/notes/0aB1cD2eF3gH4iJ#Lecture_5',
    pollIntervalMs: 10,
    timeoutMs: 3000,
  });

  assert.ok(destroyed);
  assert.equal(optsCaptured.webPreferences.partition, 'persist:icloud-notes');
  assert.equal(loadedUrl, 'https://www.icloud.com/notes/0aB1cD2eF3gH4iJ#Lecture_5');
  assert.equal(res.notes.length, 1);
  assert.equal(res.notes[0].title, 'Lecture 5');
  assert.match(res.notes[0].markdown, /# Lecture 5/);
  assert.doesNotMatch(res.notes[0].markdown, /Shared via iCloud|Accept Invitation/);
  assert.match(res.notes[0].markdown, /\*\*formula\*\*/);
  assert.match(res.notes[0].markdown, /- \[x\] Done item/);
});

test('importAppleNoteFromUrl returns null cleanly when user closes the window', async () => {
  class FakeWindow {
    constructor() {
      this.handlers = {};
      this.webContents = {
        setWindowOpenHandler() {},
        mainFrame: { framesInSubtree: [] },
      };
    }
    on(ev, fn) { this.handlers[ev] = fn; }
    async loadURL() {
      setTimeout(() => this.handlers.closed?.(), 15);
    }
    isDestroyed() { return true; }
    destroy() {}
  }

  const res = await importAppleNoteFromUrl({
    BrowserWindow: FakeWindow,
    url: 'https://www.icloud.com/notes/0aB1cD2eF3gH4iJ',
    pollIntervalMs: 10,
    timeoutMs: 3000,
  });
  assert.equal(res, null);
});

test('importAppleNoteFromUrl rejects non-iCloud URLs', async () => {
  await assert.rejects(
    () => importAppleNoteFromUrl({ BrowserWindow: class {}, url: 'https://example.com/foo' }),
    /valid Apple Notes link/i,
  );
});

test('notes3 waits for every drawing and replaces placeholders in document order', async () => {
  const frames = new Map();
  const controller = {
    note: {
      Title: 'Drawings',
      TopoTextString: 'First\n\uFFFC\nSecond\n\uFFFC',
      getOrderedAttachmentInfo: () => [{ attachmentIdentifier: 'a' }, { attachmentIdentifier: 'b' }],
    },
    textController: { frames },
  };
  let polls = 0;
  const frame = {
    executeJavaScript(script) {
      polls++;
      for (const id of polls < 4 ? ['b'] : ['b', 'a']) {
        frames.set(id, { currentContent: { attachment: { id }, image: { naturalWidth: 3, naturalHeight: 4, id } } });
      }
      return runInNewContext(script, {
        URL, location: { href: 'https://www.icloud.com/applications/notes3/current/en-us/index.html' },
        document: {
          querySelector: sel => sel === '.notes-note-editor-view-controller' ? { view: { viewController: controller } } : null,
          createElement() {
            let id;
            return { getContext: () => ({ drawImage: img => { id = img.id; } }), toDataURL: () => 'data:image/png;base64,' + id };
          },
        },
      });
    },
  };
  class Window {
    webContents = { setWindowOpenHandler() {}, mainFrame: { framesInSubtree: [frame] } };
    on() {}
    async loadURL() {}
    isDestroyed() { return false; }
    destroy() {}
  }
  const result = await importAppleNoteFromUrl({ BrowserWindow: Window, url: 'https://www.icloud.com/notes/0123456789', pollIntervalMs: 5, timeoutMs: 1000 });
  assert.equal(result.notes[0].title, 'Drawings');
  assert.match(result.notes[0].markdown, /First[\s\S]*base64,a\)[\s\S]*Second[\s\S]*base64,b\)/);
  assert.ok(!result.notes[0].markdown.includes('\uFFFC'));
  assert.equal(result.notes[0].attachments.length, 2);
  assert.equal(result.notes[0].attachments[0].id, 'a');
  assert.equal(result.notes[0].attachments[0].width, 3);
  assert.equal(result.notes[0].attachments[0].height, 4);
  assert.equal(result.notes[0].attachments[0].pngDataUrl, 'data:image/png;base64,a');
});

test('notes3 captures UTI, vectorData, and fallbackPDF bytes alongside PNGs without breaking PNG capture', async () => {
  const vecBytes = new Uint8Array([0x08, 0x02, 0x1a, 0x02, 0xaa, 0xbb]);
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  const frames = new Map([
    ['d1', {
      currentContent: {
        isDrawing: true,
        attachment: {
          id: 'd1',
          typeUTI: 'com.apple.drawing.2',
          mergeableData: vecBytes,
          fallbackPDF: { downloadURL: 'https://cvws.icloud-content.com/test.pdf' },
        },
        image: { naturalWidth: 640, naturalHeight: 480, id: 'd1' },
      },
    }],
  ]);
  const controller = {
    note: {
      Title: 'Vector Note',
      TopoTextString: 'Intro\n\uFFFC',
      getOrderedAttachmentInfo: () => [{ attachmentIdentifier: 'd1', typeUTI: 'com.apple.drawing.2' }],
    },
    textController: { frames },
  };
  const frame = {
    executeJavaScript(script) {
      return runInNewContext(script, {
        URL,
        Uint8Array,
        ArrayBuffer,
        setTimeout,
        clearTimeout,
        AbortController,
        matchMedia: () => ({ matches: false }),
        fetch: async () => ({ ok: true, arrayBuffer: async () => pdfBytes.buffer }),
        location: { href: 'https://www.icloud.com/applications/notes3/current/en-us/index.html' },
        document: {
          querySelector: sel => sel === '.notes-note-editor-view-controller' ? { view: { viewController: controller } } : null,
          createElement() {
            let id;
            return {
              getContext: () => ({ fillRect() {}, drawImage: img => { id = img.id; } }),
              toDataURL: () => 'data:image/png;base64,' + id,
            };
          },
        },
      });
    },
  };
  class Window {
    webContents = { setWindowOpenHandler() {}, mainFrame: { framesInSubtree: [frame] } };
    on() {}
    async loadURL() {}
    isDestroyed() { return false; }
    destroy() {}
  }
  const result = await importAppleNoteFromUrl({ BrowserWindow: Window, url: 'https://www.icloud.com/notes/0123456789', pollIntervalMs: 5, timeoutMs: 1000 });
  assert.equal(result.notes[0].title, 'Vector Note');
  assert.match(result.notes[0].markdown, /data:image\/png;base64,d1/);
  assert.equal(result.notes[0].attachments.length, 1);
  assert.equal(result.notes[0].attachments[0].id, 'd1');
  assert.equal(result.notes[0].attachments[0].uti, 'com.apple.drawing.2');
  assert.equal(result.notes[0].attachments[0].width, 640);
  assert.equal(result.notes[0].attachments[0].height, 480);
  assert.equal(result.notes[0].attachments[0].vectorData.length, 1);
  assert.deepEqual(result.notes[0].attachments[0].vectorData[0], vecBytes);
  assert.deepEqual(result.notes[0].attachments[0].pdfBytes, pdfBytes);
});
