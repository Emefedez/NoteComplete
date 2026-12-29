import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function loadImporter() {
  const candidates = process.versions.electron
    ? [path.resolve(HERE, 'reader/apple-notes-import.js'), path.resolve(HERE, '../reader/apple-notes-import.js')]
    : [path.resolve(HERE, '../reader/apple-notes-import.js'), path.resolve(HERE, 'reader/apple-notes-import.js')];
  for (const p of candidates) {
    try {
      return await import(pathToFileURL(p).href);
    } catch { /* try next */ }
  }
  throw Error('Could not locate apple-notes-import.js decoder.');
}

/**
 * Attempt to extract an unencrypted Apple Note protobuf from a CloudKit JSON response
 * (e.g. records/resolve, records/lookup, records/changes).
 */
export function extractCloudKitNoteFromJson(payload, decodeAppleNoteProto, fallbackTitle = '') {
  if (!payload || typeof payload !== 'object') return null;
  const records = [];
  if (Array.isArray(payload.records)) records.push(...payload.records);
  if (Array.isArray(payload.results)) {
    for (const r of payload.results) {
      if (r?.rootRecord) records.push(r.rootRecord);
      if (r?.record) records.push(r.record);
      if (r?.fields) records.push(r);
    }
  }
  for (const rec of records) {
    const fields = rec?.fields;
    if (!fields || typeof fields !== 'object') continue;
    const rawB64 = fields.TextData?.value || fields.textData?.value;
    if (typeof rawB64 !== 'string' || rawB64.length < 12) continue;
    try {
      const buf = Buffer.from(rawB64, 'base64');
      const data = (buf[0] === 0x1f && buf[1] === 0x8b) ? gunzipSync(buf) : buf;
      const decoded = decodeAppleNoteProto(data);
      if (decoded?.markdown?.trim() && !decoded.markdown.includes('[Attachment:') && !decoded.markdown.includes('\uFFFC') && !decoded.hasAttachments) {
        let title = decoded.title || fallbackTitle || 'Apple Note';
        const titleField = fields.Title?.value || fields.title?.value;
        if (typeof titleField === 'string' && titleField.trim()) {
          const maybeUtf8 = /^[A-Za-z0-9+/=]{8,}$/.test(titleField)
            ? Buffer.from(titleField, 'base64').toString('utf8').trim()
            : titleField.trim();
          if (maybeUtf8 && !/[\x00-\x08]/.test(maybeUtf8)) title = maybeUtf8;
        }
        return { title, markdown: decoded.markdown, folder: 'Apple Notes' };
      }
    } catch { /* ignore encrypted or non-protobuf payloads */ }
  }
  return null;
}

// Runs inside the notes3 frame, where the editor owns the decoded attachment images.
async function readEditorAttachments(controller) {
  const note = controller?.note;
  if (!note?.TopoTextString) return undefined;
  const text = note.TopoTextString.toString();
  const slots = text.split('\uFFFC');
  if (slots.length === 1) return undefined;

  const ordered = note.getOrderedAttachmentInfo?.();
  const frames = controller.textController?.frames;
  if (!frames || ordered?.length !== slots.length - 1) return null;
  const images = new Map();
  for (const frame of frames.values()) {
    const content = frame.currentContent;
    if (content?.attachment?.id && content.image?.naturalWidth) {
      images.set(content.attachment.id, content);
    }
  }
  if (!ordered.every(item => images.has(item.attachmentIdentifier))) return null;

  const toBytes = (val) => {
    if (!val) return null;
    if (val instanceof Uint8Array) return val.byteLength ? val : null;
    if (val instanceof ArrayBuffer) return val.byteLength ? new Uint8Array(val) : null;
    if (ArrayBuffer.isView(val)) {
      return val.byteLength ? new Uint8Array(val.buffer, val.byteOffset, val.byteLength) : null;
    }
    return null;
  };
  const collectBuffers = (val, out) => {
    if (!val) return;
    const direct = toBytes(val);
    if (direct) { out.push(direct); return; }
    if (Array.isArray(val)) {
      for (const el of val) collectBuffers(el, out);
      return;
    }
    if (typeof val === 'object') {
      const inner = toBytes(val.data) || toBytes(val.bytes) || toBytes(val.buffer);
      if (inner) out.push(inner);
    }
  };
  const fetchBytesWithTimeout = async (url, ms = 1500) => {
    if (typeof url !== 'string' || !/^(?:https?:|blob:)/i.test(url) || typeof fetch !== 'function') return null;
    let timer = null;
    try {
      const ac = typeof AbortController === 'function' ? new AbortController() : null;
      const req = fetch(url, ac ? { signal: ac.signal } : undefined).then(r => (r.ok ? r.arrayBuffer() : null));
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => { try { ac?.abort(); } catch {} resolve(null); }, ms);
      });
      const buf = await Promise.race([req, timeout]);
      return buf && buf.byteLength ? new Uint8Array(buf) : null;
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const loadHigherResImage = async (att, currentImg) => {
    if (!att || typeof Image === 'undefined') return currentImg;
    const urls = [];
    const pushUrl = (u) => { if (typeof u === 'string' && /^(?:https?:|blob:)/i.test(u) && !urls.includes(u)) urls.push(u); };
    pushUrl(att.fallbackImage?.imageURL || att.fallbackImage?.downloadURL || att.fallbackImageURL);
    if (Array.isArray(att.previews)) {
      const sorted = [...att.previews].sort((a, b) => ((b?.pixelWidth || b?.width || 0) - (a?.pixelWidth || a?.width || 0)));
      for (const p of sorted) {
        if ((p?.pixelWidth || p?.width || 0) > (currentImg?.naturalWidth || 0)) {
          pushUrl(p?.imageURL || p?.asset?.downloadURL);
        }
      }
    }
    for (const url of urls.slice(0, 2)) {
      try {
        const loaded = await new Promise((resolve) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          const t = setTimeout(() => resolve(null), 2500);
          im.onload = () => { clearTimeout(t); resolve(im); };
          im.onerror = () => { clearTimeout(t); resolve(null); };
          im.src = url;
        });
        if (loaded && loaded.naturalWidth > (currentImg?.naturalWidth || 0)) return loaded;
      } catch { /* fallback to currentImg */ }
    }
    return currentImg;
  };

  const parts = [slots[0]];
  const attachments = [];
  for (const [index, item] of ordered.entries()) {
    const content = images.get(item.attachmentIdentifier);
    const img = await loadHigherResImage(content.attachment, content.image);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (content.isDrawing || content.isSketch) {
      ctx.fillStyle = matchMedia('(prefers-color-scheme: dark)').matches ? '#1c1c1e' : '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const pngDataUrl = canvas.toDataURL('image/png');
    parts.push('\n\n![Attachment ' + (index + 1) + '](' + pngDataUrl + ')\n\n', slots[index + 1]);

    const attEntry = {
      id: String(item.attachmentIdentifier || content.attachment?.id || ''),
      uti: '',
      pngDataUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
    try {
      const att = content.attachment || {};
      attEntry.uti = String(
        att.typeUTI || att.uti || item.typeUTI || (content.isDrawing ? 'com.apple.drawing.2' : content.isSketch ? 'com.apple.drawing' : ''),
      );
      const vectorBufs = [];
      for (const candidate of [
        att.mergeableData,
        att.mergeableData1,
        att.drawingData,
        att.paperAssets,
        att.drawing,
        content.mergeableData,
        content.drawingData,
      ]) {
        collectBuffers(candidate, vectorBufs);
      }
      if (vectorBufs.length) attEntry.vectorData = vectorBufs;

      const pdfCandidate = att.fallbackPDF || att.fallbackPdf || att.pdfData || att.fallbackPDFData || att.fallbackPDFUrl || att.fallbackPdfUrl;
      if (pdfCandidate) {
        const directPdf = toBytes(pdfCandidate) || toBytes(pdfCandidate?.data) || toBytes(pdfCandidate?.bytes);
        if (directPdf) {
          attEntry.pdfBytes = directPdf;
        } else {
          const pdfUrl = typeof pdfCandidate === 'string'
            ? pdfCandidate
            : (pdfCandidate.downloadURL || pdfCandidate.url || pdfCandidate.href || '');
          const fetched = await fetchBytesWithTimeout(pdfUrl, 1500);
          if (fetched) attEntry.pdfBytes = fetched;
        }
      }
    } catch { /* never break PNG capture */ }
    attachments.push(attEntry);
  }
  return { title: note.Title || 'Apple Note', markdown: parts.join('').trim(), textLen: text.length, attachments };
}

const FRAME_EXTRACT_SCRIPT = `(async () => {
  try {
    const href = String(location.href || '');
    const page = new URL(href);
    if (page.protocol !== 'https:' || !/^(?:www\\.)?icloud\\.com$/i.test(page.hostname)) return null;
    if (!/^\\/(?:notes(?:\\/|$)|applications\\/notes[0-9]*\\/)/i.test(page.pathname)) return null;
    if (document.querySelector('input[type="password"], #account_name_text_field, iframe[src*="idmsa.apple.com"]')) return null;

    const controller = document.querySelector('.notes-note-editor-view-controller')?.view?.viewController;
    const attachmentNote = await (${readEditorAttachments.toString()})(controller);
    if (attachmentNote !== undefined) return attachmentNote;

    // The invitation page has a main/article too. Only inspect the Notes editor.
    const selectors = [
      '.notes-editor-view',
      '.note-editor',
      '.notes-editor',
      '.cw-editor',
      '[data-testid*="note-editor"]',
      '[contenteditable="true"]',
    ];
    let best = null;
    let bestLen = 0;
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const text = (el.innerText || '').trim();
        if (text.includes('\uFFFC')) continue;
        if (!text && !el.querySelector('img, canvas')) continue;
        // Skip tiny UI chrome like search boxes or sidebar lists.
        if (el.closest('nav, aside, header, dialog, [role="dialog"], [role="search"], [role="navigation"], [role="listbox"], [role="tree"]')) continue;
        if (!best || text.length > bestLen) {
          best = el;
          bestLen = text.length;
        }
      }
    }
    if (!best) return null;

    // Clone and inline any images so the imported Markdown keeps them offline.
    const clone = best.cloneNode(true);
    const origImgs = [...best.querySelectorAll('img')];
    const cloneImgs = [...clone.querySelectorAll('img')];
    for (let i = 0; i < Math.min(origImgs.length, cloneImgs.length); i++) {
      const img = origImgs[i];
      const out = cloneImgs[i];
      const src = img.currentSrc || img.src || '';
      if (!src || !img.complete || !img.naturalWidth) return null;
      if (src.startsWith('data:')) {
        out.setAttribute('src', src);
        continue;
      }
      try {
        if (img.complete && img.naturalWidth > 0) {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          out.setAttribute('src', canvas.toDataURL('image/png'));
        }
      } catch {
        const response = await fetch(src);
        if (!response.ok) return null;
        const blob = await response.blob();
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        out.setAttribute('src', data);
      }
    }
    const canvases = [...best.querySelectorAll('canvas')];
    const copies = [...clone.querySelectorAll('canvas')];
    for (let i = 0; i < canvases.length; i++) {
      if (!canvases[i].width || !canvases[i].height) continue;
      const image = document.createElement('img');
      image.src = canvases[i].toDataURL('image/png');
      image.alt = 'Handwriting';
      copies[i].replaceWith(image);
    }
    for (const bad of clone.querySelectorAll('script, style, button, [aria-hidden="true"]')) bad.remove();
    const title = String(document.title || '').replace(/\\s*[-—|·]\\s*iCloud.*$/i, '').trim();
    return {
      title,
      html: clone.innerHTML,
      textLen: bestLen,
      href,
    };
  } catch {
    return null;
  }
})()`;

/**
 * Open an iCloud shared Apple Notes hyperlink in a persistent Electron window,
 * letting the user sign into iCloud once if needed, and extract the note into
 * native NoteComplete Markdown.
 */
export async function importAppleNoteFromUrl({
  BrowserWindow,
  url,
  parent = null,
  timeoutMs = 180000,
  pollIntervalMs = 700,
} = {}) {
  if (typeof BrowserWindow !== 'function') {
    throw Error('Importing Apple Notes links requires the desktop app.');
  }
  const importer = await loadImporter();
  const parsed = importer.parseAppleNotesUrl(url);
  if (!parsed) {
    throw Error('Please paste a valid Apple Notes link (https://www.icloud.com/notes/…).');
  }

  const owner = (parent && typeof parent.isDestroyed === 'function' && !parent.isDestroyed())
    ? parent
    : (typeof BrowserWindow.getFocusedWindow === 'function'
      ? (BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows?.()[0] || undefined)
      : undefined);

  const win = new BrowserWindow({
    show: true,
    parent: owner,
    width: 960,
    height: 740,
    autoHideMenuBar: true,
    title: 'Import Apple Note from iCloud — NoteComplete',
    backgroundColor: '#ffffff',
    webPreferences: {
      partition: 'persist:icloud-notes',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: true,
    },
  });

  let closedByUser = false;
  let resolved = false;
  let pollTimer = null;
  let timeoutTimer = null;
  let lastHtml = '';
  let stableHits = 0;

  return await new Promise((resolve, reject) => {
    const cleanup = () => {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = null; }
      try { win.webContents?.debugger?.detach?.(); } catch { /* ignore */ }
      if (!win.isDestroyed()) win.destroy();
    };
    const finish = (result) => {
      if (resolved) return;
      resolved = true;
      cleanup();
      resolve(result);
    };
    const fail = (err) => {
      if (resolved) return;
      resolved = true;
      cleanup();
      reject(err);
    };

    win.on('closed', () => {
      closedByUser = true;
      if (!resolved) {
        resolved = true;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = null; }
        resolve(null);
      }
    });

    win.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
      if (/^https:\/\/(?:[a-z0-9-]+\.)*(?:icloud|apple)\.com\//i.test(String(targetUrl || ''))) {
        win.loadURL(targetUrl).catch(() => {});
      }
      return { action: 'deny' };
    });

    // Layer 1: sniff CloudKit JSON responses for unencrypted Note protobufs.
    try {
      const dbg = win.webContents.debugger;
      if (dbg && typeof dbg.attach === 'function') {
        dbg.attach('1.3');
        dbg.sendCommand('Network.enable').catch(() => {});
        dbg.sendCommand('Page.enable').catch(() => {});
        // Force light color scheme across main frame and child iframes (including notes3)
        // before iCloud's main.js runs, so iCloud serves crisp light-mode FallbackImages
        // instead of running lightImageToDarkImage.
        dbg.sendCommand('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: 'light' }],
        }).catch(() => {});
        dbg.sendCommand('Page.addScriptToEvaluateOnNewDocument', {
          source: `(() => {
            try {
              const orig = window.matchMedia.bind(window);
              window.matchMedia = (q) => {
                const s = String(q || '');
                if (/prefers-color-scheme\\s*:\\s*dark/i.test(s)) {
                  return { matches: false, media: s, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } };
                }
                if (/prefers-color-scheme\\s*:\\s*light/i.test(s)) {
                  return { matches: true, media: s, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } };
                }
                return orig(q);
              };
              const origDpr = Number(window.devicePixelRatio) || 1;
              if (origDpr < 2) {
                Object.defineProperty(window, 'devicePixelRatio', { get: () => 2, configurable: true });
              }
            } catch {}
          })();`,
        }).catch(() => {});
        const pendingIds = new Set();
        dbg.on('message', (_ev, method, params) => {
          if (resolved) return;
          if (method === 'Network.responseReceived') {
            const respUrl = String(params?.response?.url || '');
            const mime = String(params?.response?.mimeType || '');
            if (/records\/(?:resolve|lookup|changes|query)/i.test(respUrl) && /json/i.test(mime)) {
              pendingIds.add(params.requestId);
            }
          } else if (method === 'Network.loadingFinished' && pendingIds.has(params?.requestId)) {
            pendingIds.delete(params.requestId);
            dbg.sendCommand('Network.getResponseBody', { requestId: params.requestId })
              .then((bodyObj) => {
                if (resolved || !bodyObj?.body) return;
                const raw = bodyObj.base64Encoded
                  ? Buffer.from(bodyObj.body, 'base64').toString('utf8')
                  : String(bodyObj.body);
                const json = JSON.parse(raw);
                const note = extractCloudKitNoteFromJson(json, importer.decodeAppleNoteProto, parsed.hintTitle);
                if (note) {
                  finish({ notes: [note], lockedCount: 0, sourceUrl: parsed.url });
                }
              })
              .catch(() => {});
          }
        });
      }
    } catch { /* debugger optional; DOM extractor handles everything */ }

    // Layer 2: poll all frames in the loaded iCloud Notes web app for rendered note DOM.
    const pollFrames = async () => {
      if (resolved || closedByUser || win.isDestroyed()) return;
      const mainFrame = win.webContents?.mainFrame;
      const frames = mainFrame?.framesInSubtree || (mainFrame ? [mainFrame] : []);
      let best = null;
      for (const frame of frames) {
        if (!frame || typeof frame.executeJavaScript !== 'function') continue;
        try {
          const hit = await frame.executeJavaScript(FRAME_EXTRACT_SCRIPT, true);
          if (hit?.markdown) {
            const noteObj = { title: hit.title, markdown: hit.markdown, folder: 'Apple Notes' };
            if (Array.isArray(hit.attachments) && hit.attachments.length) {
              noteObj.attachments = hit.attachments.map((att) => {
                const norm = {
                  id: String(att.id || ''),
                  uti: String(att.uti || ''),
                  pngDataUrl: att.pngDataUrl || '',
                  width: Number(att.width) || 0,
                  height: Number(att.height) || 0,
                };
                if (Array.isArray(att.vectorData) && att.vectorData.length) {
                  norm.vectorData = att.vectorData.map((b) => new Uint8Array(b));
                }
                if (att.pdfBytes && att.pdfBytes.byteLength) {
                  norm.pdfBytes = new Uint8Array(att.pdfBytes);
                }
                return norm;
              });
            }
            finish({ notes: [noteObj], lockedCount: 0, sourceUrl: parsed.url });
            return;
          }
          if (hit?.html && (!best || hit.textLen > best.textLen)) best = hit;
        } catch { /* frame navigating or disposed */ }
      }
      if (!best) {
        stableHits = 0;
        lastHtml = '';
        return;
      }
      if (best.html === lastHtml) {
        stableHits += 1;
      } else {
        lastHtml = best.html;
        stableHits = 1;
      }
      // Wait for two consecutive identical polls (~700ms) so the full note finishes rendering.
      if (stableHits >= 2) {
        const converted = importer.appleNotesHtmlToMarkdown(best.html, parsed.hintTitle || best.title);
        if (converted?.markdown?.trim() && !converted.markdown.includes('\uFFFC')) {
          finish({
            notes: [{
              title: parsed.hintTitle || converted.title || 'Apple Note',
              folder: 'Apple Notes',
              markdown: converted.markdown,
            }],
            lockedCount: 0,
            sourceUrl: parsed.url,
          });
        }
      }
    };

    pollTimer = setInterval(() => { void pollFrames(); }, pollIntervalMs);
    timeoutTimer = setTimeout(() => {
      fail(Error('The shared note did not open in time. Try again, then accept the invitation, sign in if prompted, and open the note in iCloud.'));
    }, timeoutMs);

    win.loadURL(parsed.url).catch((err) => {
      if (!closedByUser) fail(err);
    });
  });
}
