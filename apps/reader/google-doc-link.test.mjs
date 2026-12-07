import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGoogleDocLink,
  isGoogleDocLink,
  googleExportTarget,
  publicExportUrl,
  filenameFromDisposition,
  sanitizeLocalFilename,
  downloadGoogleDocViaDrive,
} from './google-doc-link.js';
import { downloadGoogleDocFromLink } from '../desktop/google-doc-link.js';

test('parseGoogleDocLink recognises Docs, Sheets, Slides, Drawings and Drive file links and ignores folders', () => {
  assert.deepEqual(
    parseGoogleDocLink('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit?usp=sharing'),
    {
      kind: 'document',
      id: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
      resourceKey: undefined,
      url: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit?usp=sharing',
      label: 'Google Docs',
    },
  );
  assert.equal(parseGoogleDocLink('https://docs.google.com/spreadsheets/u/1/d/1AbCdEfGhIjKlMn/edit#gid=0')?.kind, 'spreadsheet');
  assert.equal(parseGoogleDocLink('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn/edit')?.kind, 'presentation');
  assert.equal(parseGoogleDocLink('https://docs.google.com/drawings/d/1AbCdEfGhIjKlMn/edit')?.kind, 'drawing');

  const driveFile = parseGoogleDocLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?resourcekey=0-abc123');
  assert.equal(driveFile?.kind, 'file');
  assert.equal(driveFile?.id, '1AbCdEfGhIjKlMn');
  assert.equal(driveFile?.resourceKey, '0-abc123');

  assert.equal(parseGoogleDocLink('https://drive.google.com/open?id=1AbCdEfGhIjKlMn')?.kind, 'file');
  assert.equal(parseGoogleDocLink('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMn'), null);
  assert.equal(isGoogleDocLink('https://example.com/document/d/1AbCdEfGhIjKlMn'), false);
});

test('publicExportUrl and googleExportTarget map formats accurately', () => {
  const doc = parseGoogleDocLink('https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit?resourcekey=rk1');
  assert.equal(googleExportTarget('document', 'auto').ext, '.docx');
  assert.equal(googleExportTarget('document', 'pdf').ext, '.pdf');
  assert.equal(googleExportTarget('document', 'markdown').ext, '.md');
  assert.equal(
    publicExportUrl(doc, 'auto'),
    'https://docs.google.com/document/d/1AbCdEfGhIjKlMn/export?format=docx&resourcekey=rk1',
  );
  assert.equal(
    publicExportUrl(doc, 'markdown'),
    'https://docs.google.com/document/d/1AbCdEfGhIjKlMn/export?format=md&resourcekey=rk1',
  );

  const file = parseGoogleDocLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view');
  assert.equal(
    publicExportUrl(file, 'auto'),
    'https://drive.usercontent.google.com/download?id=1AbCdEfGhIjKlMn&export=download&confirm=t',
  );
});

test('filenameFromDisposition and sanitizeLocalFilename handle UTF-8 and extensions', () => {
  assert.equal(
    filenameFromDisposition(`attachment; filename="fallback.docx"; filename*=UTF-8''Apuntes%20de%20F%C3%ADsica.docx`),
    'Apuntes de Física.docx',
  );
  assert.equal(filenameFromDisposition('attachment; filename="Report.pdf"'), 'Report.pdf');
  assert.equal(sanitizeLocalFilename('My: Doc / 1', 'Google Document', '.docx'), 'My Doc 1.docx');
  assert.equal(sanitizeLocalFilename('Already.pdf', 'Google Document', '.pdf'), 'Already.pdf');
});

test('downloadGoogleDocViaDrive exports Google Docs and downloads binary Drive files', async () => {
  const calls = [];
  const fakeDrive = {
    connected: true,
    async request(route, params) {
      calls.push([route, params]);
      if (route === 'files/1DocId123456' && params.fields) {
        return new Response(JSON.stringify({
          id: '1DocId123456',
          name: 'Lecture Notes',
          mimeType: 'application/vnd.google-apps.document',
        }), { status: 200 });
      }
      if (route === 'files/1DocId123456/export') {
        return new Response(new Uint8Array([80, 75, 3, 4]), { status: 200 });
      }
      if (route === 'files/1PdfId123456' && params.fields) {
        return new Response(JSON.stringify({
          id: '1PdfId123456',
          name: 'Exam.pdf',
          mimeType: 'application/pdf',
          capabilities: { canDownload: true },
        }), { status: 200 });
      }
      if (route === 'files/1PdfId123456' && params.alt === 'media') {
        return new Response(new Uint8Array([37, 80, 68, 70]), { status: 200 });
      }
      throw Error(`unexpected request ${route}`);
    },
  };

  const docRes = await downloadGoogleDocViaDrive(
    fakeDrive,
    parseGoogleDocLink('https://docs.google.com/document/d/1DocId123456/edit'),
    'auto',
  );
  assert.equal(docRes.file.name, 'Lecture Notes.docx');
  assert.equal(docRes.origin, 'Google Docs');
  assert.equal(docRes.file.size, 4);

  const pdfRes = await downloadGoogleDocViaDrive(
    fakeDrive,
    parseGoogleDocLink('https://drive.google.com/file/d/1PdfId123456/view'),
    'auto',
  );
  assert.equal(pdfRes.file.name, 'Exam.pdf');
  assert.equal(pdfRes.file.type, 'application/pdf');
  assert.equal(pdfRes.file.size, 4);
});

test('desktop downloadGoogleDocFromLink downloads public docs, handles auth redirects and Drive confirm pages', async () => {
  const okRes = await downloadGoogleDocFromLink({
    url: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit',
    format: 'pdf',
    fetcher: async () => new Response(new Uint8Array([37, 80, 68, 70]), {
      status: 200,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename*=UTF-8''Tema%201.pdf`,
      },
    }),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.name, 'Tema 1.pdf');
  assert.equal(okRes.mime, 'application/pdf');
  assert.equal(okRes.bytes.byteLength, 4);

  const privateRes = await downloadGoogleDocFromLink({
    url: 'https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit',
    format: 'auto',
    fetcher: async () => {
      const r = new Response('<html>Sign in</html>', { status: 200, headers: { 'content-type': 'text/html' } });
      Object.defineProperty(r, 'url', { value: 'https://accounts.google.com/ServiceLogin' });
      return r;
    },
  });
  assert.equal(privateRes.ok, false);
  assert.equal(privateRes.authRequired, true);

  let step = 0;
  const confirmRes = await downloadGoogleDocFromLink({
    url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view',
    format: 'auto',
    fetcher: async (u) => {
      step++;
      if (step === 1) {
        return new Response(
          '<form action="https://drive.usercontent.google.com/download" method="get"><input name="uuid" value="u-999"><input name="confirm" value="t"></form>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        );
      }
      assert.ok(u.includes('uuid=u-999'));
      return new Response(new Uint8Array([1, 2, 3, 4, 5]), {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': 'attachment; filename="Large.pdf"',
        },
      });
    },
  });
  assert.equal(confirmRes.ok, true);
  assert.equal(confirmRes.name, 'Large.pdf');
  assert.equal(confirmRes.bytes.byteLength, 5);
});
