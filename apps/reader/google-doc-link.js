const GOOGLE_MIME_MAP = {
  'application/vnd.google-apps.document': 'document',
  'application/vnd.google-apps.spreadsheet': 'spreadsheet',
  'application/vnd.google-apps.presentation': 'presentation',
  'application/vnd.google-apps.drawing': 'drawing',
};

const KIND_LABELS = {
  document: 'Google Docs',
  spreadsheet: 'Google Sheets',
  presentation: 'Google Slides',
  drawing: 'Google Drawings',
  file: 'Google Drive',
};

const DEFAULT_NAMES = {
  document: 'Google Document',
  spreadsheet: 'Google Spreadsheet',
  presentation: 'Google Presentation',
  drawing: 'Google Drawing',
  file: 'Google Drive File',
};

export function parseGoogleDocLink(raw) {
  const input = String(raw || '').trim();
  if (!input) return null;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  const resourceKey = url.searchParams.get('resourcekey') || undefined;

  if (host === 'docs.google.com') {
    const m = path.match(/^\/(document|spreadsheets|presentation|drawings)(?:\/u\/\d+)?\/d\/([A-Za-z0-9_-]{10,})/);
    if (!m) return null;
    const kind = m[1] === 'spreadsheets' ? 'spreadsheet' : m[1] === 'drawings' ? 'drawing' : m[1];
    return { kind, id: m[2], resourceKey, url: url.href, label: KIND_LABELS[kind] };
  }

  if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
    if (/\/folders\//i.test(path)) return null;
    const fileMatch = path.match(/^\/file(?:\/u\/\d+)?\/d\/([A-Za-z0-9_-]{10,})/);
    if (fileMatch) {
      return { kind: 'file', id: fileMatch[1], resourceKey, url: url.href, label: KIND_LABELS.file };
    }
    const queryId = url.searchParams.get('id');
    if (queryId && /^[A-Za-z0-9_-]{10,}$/.test(queryId) && (/^\/(open|uc|download)\b/i.test(path) || host === 'drive.usercontent.google.com')) {
      return { kind: 'file', id: queryId, resourceKey, url: url.href, label: KIND_LABELS.file };
    }
  }

  return null;
}

export function isGoogleDocLink(raw) {
  return parseGoogleDocLink(raw) !== null;
}

export function googleKindFromMime(mimeType) {
  return GOOGLE_MIME_MAP[String(mimeType || '').toLowerCase()] || null;
}

export function googleExportTarget(kindOrMime, preferredFormat = 'auto') {
  const kind = GOOGLE_MIME_MAP[String(kindOrMime || '').toLowerCase()] || kindOrMime;
  const fmt = String(preferredFormat || 'auto').toLowerCase();
  if (kind === 'document') {
    if (fmt === 'pdf') return { ext: '.pdf', mime: 'application/pdf', queryFormat: 'pdf' };
    if (fmt === 'markdown' || fmt === 'md') return { ext: '.md', mime: 'text/markdown', queryFormat: 'md' };
    return { ext: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', queryFormat: 'docx' };
  }
  if (kind === 'spreadsheet') {
    if (fmt === 'pdf') return { ext: '.pdf', mime: 'application/pdf', queryFormat: 'pdf' };
    return { ext: '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', queryFormat: 'xlsx' };
  }
  if (kind === 'presentation') {
    if (fmt === 'pdf') return { ext: '.pdf', mime: 'application/pdf', queryFormat: 'pdf' };
    return { ext: '.pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', queryFormat: 'pptx' };
  }
  if (kind === 'drawing') {
    return { ext: '.pdf', mime: 'application/pdf', queryFormat: 'pdf' };
  }
  return null;
}

export function publicExportUrl(parsed, preferredFormat = 'auto') {
  if (!parsed?.id) throw Error('Invalid Google document link.');
  const rk = parsed.resourceKey ? `&resourcekey=${encodeURIComponent(parsed.resourceKey)}` : '';
  if (parsed.kind === 'document') {
    const t = googleExportTarget('document', preferredFormat);
    return `https://docs.google.com/document/d/${encodeURIComponent(parsed.id)}/export?format=${t.queryFormat}${rk}`;
  }
  if (parsed.kind === 'spreadsheet') {
    const t = googleExportTarget('spreadsheet', preferredFormat);
    return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(parsed.id)}/export?format=${t.queryFormat}${rk}`;
  }
  if (parsed.kind === 'presentation') {
    const t = googleExportTarget('presentation', preferredFormat);
    return `https://docs.google.com/presentation/d/${encodeURIComponent(parsed.id)}/export/${t.queryFormat}${parsed.resourceKey ? `?resourcekey=${encodeURIComponent(parsed.resourceKey)}` : ''}`;
  }
  if (parsed.kind === 'drawing') {
    const t = googleExportTarget('drawing', preferredFormat);
    return `https://docs.google.com/drawings/d/${encodeURIComponent(parsed.id)}/export/${t.queryFormat}${parsed.resourceKey ? `?resourcekey=${encodeURIComponent(parsed.resourceKey)}` : ''}`;
  }
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(parsed.id)}&export=download&confirm=t${rk}`;
}

export function filenameFromDisposition(header) {
  const value = String(header || '');
  if (!value) return '';
  const utf8Match = value.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;]+)/i);
  if (utf8Match) {
    try { return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, '')); } catch { /* fall through */ }
  }
  const plainMatch = value.match(/filename\s*=\s*"([^"]+)"/i) || value.match(/filename\s*=\s*([^;]+)/i);
  if (plainMatch) return plainMatch[1].trim().replace(/^"|"$/g, '');
  return '';
}

export function sanitizeLocalFilename(name, fallbackBase = 'Google Document', ext = '') {
  const cleaned = String(name || '')
    .replace(/[\x00-\x1f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  const base = cleaned || fallbackBase;
  if (!ext) return base;
  const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`;
  if (base.toLowerCase().endsWith(normalizedExt.toLowerCase())) return base;
  return `${base}${normalizedExt}`;
}

export function defaultFilenameFor(parsed, preferredFormat = 'auto') {
  const target = googleExportTarget(parsed?.kind, preferredFormat);
  return sanitizeLocalFilename(DEFAULT_NAMES[parsed?.kind] || 'Google Document', 'Google Document', target?.ext || '');
}

export async function downloadGoogleDocViaDrive(driveClient, parsed, preferredFormat = 'auto', signal) {
  if (!driveClient?.connected) throw Error('Google Drive is not connected.');
  const metaRes = await driveClient.request(
    `files/${encodeURIComponent(parsed.id)}`,
    { fields: 'id,name,mimeType,size,resourceKey,capabilities(canDownload)', supportsAllDrives: 'true' },
    signal,
    parsed,
  );
  const meta = await metaRes.json();
  if (!meta?.id) throw Error('Google Drive did not return file metadata.');
  const workspaceKind = googleKindFromMime(meta.mimeType);
  if (workspaceKind) {
    const target = googleExportTarget(workspaceKind, preferredFormat);
    const res = await driveClient.request(
      `files/${encodeURIComponent(meta.id)}/export`,
      { mimeType: target.mime },
      signal,
      { id: meta.id, resourceKey: meta.resourceKey || parsed.resourceKey },
    );
    const blob = await res.blob();
    const name = sanitizeLocalFilename(meta.name, DEFAULT_NAMES[workspaceKind], target.ext);
    return {
      file: new File([blob], name, { type: target.mime }),
      origin: KIND_LABELS[workspaceKind] || 'Google Drive',
    };
  }
  if (meta.mimeType === 'application/vnd.google-apps.folder') {
    throw Error('That link points to a Google Drive folder, not a document.');
  }
  if (meta.capabilities?.canDownload === false) {
    throw Error('The owner of this Google Drive file disabled downloads.');
  }
  const res = await driveClient.request(
    `files/${encodeURIComponent(meta.id)}`,
    { alt: 'media', supportsAllDrives: 'true' },
    signal,
    { id: meta.id, resourceKey: meta.resourceKey || parsed.resourceKey },
  );
  const blob = await res.blob();
  const mime = meta.mimeType || blob.type || 'application/octet-stream';
  const name = sanitizeLocalFilename(meta.name, DEFAULT_NAMES.file, '');
  return {
    file: new File([blob], name, { type: mime }),
    origin: KIND_LABELS.file,
  };
}
