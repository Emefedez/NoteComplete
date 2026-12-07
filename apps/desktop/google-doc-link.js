import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAX_BYTES = 200 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

const MIME_EXT = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'text/markdown': '.md',
  'text/plain': '.txt',
  'text/html': '.html',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

async function loadHelper() {
  const candidates = process.versions.electron
    ? [path.resolve(HERE, 'reader/google-doc-link.js'), path.resolve(HERE, '../reader/google-doc-link.js')]
    : [path.resolve(HERE, '../reader/google-doc-link.js'), path.resolve(HERE, 'reader/google-doc-link.js')];
  for (const p of candidates) {
    try {
      return await import(pathToFileURL(p).href);
    } catch { /* try next */ }
  }
  throw Error('Could not locate google-doc-link.js helper.');
}

function isLoginResponse(res, contentType) {
  try {
    const finalHost = new URL(res.url).hostname.toLowerCase();
    if (finalHost === 'accounts.google.com') return true;
  } catch { /* ignore */ }
  if (res.status === 401 || res.status === 403) return true;
  if (/text\/html/i.test(contentType)) return true;
  return false;
}

function extractDriveConfirmUrl(html, id, resourceKey) {
  const action = html.match(/action="(https:\/\/drive\.usercontent\.google\.com\/download[^"]*)"/i)?.[1]?.replace(/&amp;/g, '&');
  const uuid = html.match(/name="uuid"\s+value="([^"]+)"/i)?.[1];
  const confirm = html.match(/name="confirm"\s+value="([^"]+)"/i)?.[1] || 't';
  if (!action && !uuid) return null;
  const u = new URL(action || 'https://drive.usercontent.google.com/download');
  if (!u.searchParams.get('id')) u.searchParams.set('id', id);
  u.searchParams.set('export', 'download');
  u.searchParams.set('confirm', confirm);
  if (uuid) u.searchParams.set('uuid', uuid);
  if (resourceKey && !u.searchParams.get('resourcekey')) u.searchParams.set('resourcekey', resourceKey);
  return u.href;
}

async function readBoundedBytes(res) {
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > MAX_BYTES) throw Error(`This file is too large to download (${Math.round(declared / 1e6)} MB; limit is ${MAX_BYTES / 1e6} MB).`);
  if (!res.body?.getReader) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw Error('This file exceeds the 200 MB download limit.');
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw Error('This file exceeds the 200 MB download limit.');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.byteLength; }
  return out;
}

export async function downloadGoogleDocFromLink({ url, format = 'auto', fetcher = globalThis.fetch } = {}) {
  const helper = await loadHelper();
  const parsed = helper.parseGoogleDocLink(url);
  if (!parsed) throw Error('Paste a Google Docs, Sheets, Slides, Drawings, or Drive file link.');

  const exportUrl = helper.publicExportUrl(parsed, format);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res = await fetcher(exportUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'NoteComplete/2.1' },
    });

    let contentType = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

    // Google Drive sometimes returns an HTML virus-scan confirmation page for larger public files.
    if (res.ok && parsed.kind === 'file' && contentType === 'text/html') {
      const html = await res.text();
      if (/accounts\.google\.com|ServiceLogin/i.test(html)) {
        return { ok: false, authRequired: true, error: 'This Google document is private. Connect Google Drive in NoteComplete or share it as "Anyone with the link".' };
      }
      const confirmUrl = extractDriveConfirmUrl(html, parsed.id, parsed.resourceKey);
      if (confirmUrl) {
        res = await fetcher(confirmUrl, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: { 'User-Agent': 'NoteComplete/2.1' },
        });
        contentType = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      } else {
        return { ok: false, authRequired: true, error: 'Google did not return a downloadable file. Connect Google Drive or check the link permissions.' };
      }
    }

    if (!res.ok || isLoginResponse(res, contentType)) {
      if (res.status === 404) {
        return { ok: false, authRequired: false, error: 'Google document not found. Check the link and try again.' };
      }
      return {
        ok: false,
        authRequired: true,
        error: 'This Google document requires sign-in. Connect Google Drive in NoteComplete, or share the document as "Anyone with the link".',
      };
    }

    const bytes = await readBoundedBytes(res);
    if (!bytes.byteLength) {
      return { ok: false, authRequired: false, error: 'Google returned an empty file.' };
    }

    const target = helper.googleExportTarget(parsed.kind, format);
    const mime = contentType && contentType !== 'application/octet-stream'
      ? contentType
      : (target?.mime || 'application/octet-stream');
    const dispositionName = helper.filenameFromDisposition(res.headers.get('content-disposition'));
    const fallbackName = helper.defaultFilenameFor(parsed, format);
    const inferredExt = target?.ext || MIME_EXT[mime] || '';
    const hasExt = /\.[a-z0-9]{1,8}$/i.test(dispositionName || '');
    const name = helper.sanitizeLocalFilename(
      dispositionName || fallbackName,
      fallbackName,
      hasExt ? '' : inferredExt,
    );

    return {
      ok: true,
      name,
      mime,
      origin: parsed.label || 'Google Drive',
      bytes,
    };
  } catch (e) {
    if (e?.name === 'AbortError') throw Error('Downloading from Google timed out. Try again.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
