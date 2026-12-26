import { restoredScrollTop } from './reading-position.js';

export const READING_ANCHORS_KEY = 'notecomplete-reading-anchors';
export const DEVICE_ID_KEY = 'notecomplete-device-id';
export const BOOKMARKS_KEY_PREFIX = 'notecomplete-bookmarks:';
export const MAX_ANCHOR_DOCS = 200;
export const LINK_HOLD_MS = 320;
export const LINK_HOLD_DRAG_PX = 6;

export const BOOKMARK_COLORS = Object.freeze({
  amber: Object.freeze({ id: 'amber', label: 'Amber', hex: '#d97706', soft: '#fef3c7' }),
  crimson: Object.freeze({ id: 'crimson', label: 'Crimson', hex: '#dc2626', soft: '#fee2e2' }),
  emerald: Object.freeze({ id: 'emerald', label: 'Emerald', hex: '#059669', soft: '#d1fae5' }),
  cobalt: Object.freeze({ id: 'cobalt', label: 'Cobalt', hex: '#2563eb', soft: '#dbeafe' }),
  violet: Object.freeze({ id: 'violet', label: 'Violet', hex: '#7c3aed', soft: '#ede9fe' }),
  slate: Object.freeze({ id: 'slate', label: 'Slate', hex: '#475569', soft: '#e2e8f0' }),
});

export const BOOKMARK_COLOR_IDS = Object.freeze(Object.keys(BOOKMARK_COLORS));

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v) {
  return clamp(v, 0, 1);
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

function normalizeColor(color) {
  return typeof color === 'string' && Object.prototype.hasOwnProperty.call(BOOKMARK_COLORS, color)
    ? color
    : 'amber';
}

function compareBookmarks(a, b) {
  if (a.page !== b.page) return a.page - b.page;
  if (a.yRatio !== b.yRatio) return a.yRatio - b.yRatio;
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  return String(a.id).localeCompare(String(b.id));
}

function normalizeBookmark(entry, fallbackIndex = 0) {
  if (!entry || typeof entry !== 'object') return null;
  const page = Number(entry.page);
  if (!Number.isInteger(page) || page < 0) return null;
  const yRatio = round4(clamp01(Number.isFinite(Number(entry.yRatio)) ? Number(entry.yRatio) : 0.15));
  const color = normalizeColor(entry.color);
  const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, 120) : '';
  const createdAt = Number.isFinite(Number(entry.createdAt)) && Number(entry.createdAt) >= 0
    ? Math.floor(Number(entry.createdAt))
    : Date.now();
  const id = typeof entry.id === 'string' && entry.id.trim()
    ? entry.id.trim().slice(0, 96)
    : `bm-${page}-${Math.round(yRatio * 1000)}-${color}-${fallbackIndex}`;
  return { id, page, yRatio, color, label, createdAt };
}

export function addBookmark(list, entry) {
  const base = Array.isArray(list) ? list.map((item, i) => normalizeBookmark(item, i)).filter(Boolean) : [];
  const next = normalizeBookmark(entry, base.length);
  if (!next) return base.sort(compareBookmarks);
  const filtered = base.filter((b) => b.id !== next.id);
  filtered.push(next);
  return filtered.sort(compareBookmarks);
}

export function removeBookmark(list, idOrMatcher) {
  const base = Array.isArray(list) ? list : [];
  if (typeof idOrMatcher === 'function') {
    return base.filter((b) => !idOrMatcher(b));
  }
  if (typeof idOrMatcher === 'string') {
    return base.filter((b) => b?.id !== idOrMatcher);
  }
  if (idOrMatcher && typeof idOrMatcher === 'object') {
    const { page, color } = idOrMatcher;
    return base.filter((b) => {
      if (!b) return false;
      const pageMatches = page == null || b.page === page;
      const colorMatches = color == null || b.color === color;
      return !(pageMatches && colorMatches);
    });
  }
  return base.slice();
}

export function togglePageBookmark(list, page, opts = {}) {
  const base = Array.isArray(list) ? list.map((item, i) => normalizeBookmark(item, i)).filter(Boolean) : [];
  if (!Number.isInteger(page) || page < 0) {
    return { bookmarks: base.sort(compareBookmarks), added: false, bookmark: null };
  }
  const hasExplicitColor = typeof opts.color === 'string' && Object.prototype.hasOwnProperty.call(BOOKMARK_COLORS, opts.color);
  const targetColor = normalizeColor(opts.color);
  const existing = base.find((b) => b.page === page && (!hasExplicitColor || opts.matchAnyColor || b.color === targetColor));
  if (existing) {
    if (opts.replaceColor && hasExplicitColor && existing.color !== targetColor) {
      const updated = { ...existing, color: targetColor, label: opts.label ?? existing.label };
      const bookmarks = addBookmark(base.filter((b) => b.id !== existing.id), updated);
      return { bookmarks, added: true, bookmark: updated };
    }
    const bookmarks = base.filter((b) => b.id !== existing.id).sort(compareBookmarks);
    return { bookmarks, added: false, bookmark: existing };
  }
  const created = normalizeBookmark({
    id: opts.id || `bm-${page}-${targetColor}-${Date.now()}`,
    page,
    yRatio: opts.yRatio ?? 0.15,
    color: targetColor,
    label: opts.label || '',
    createdAt: opts.createdAt ?? Date.now(),
  }, base.length);
  const bookmarks = addBookmark(base, created);
  return { bookmarks, added: true, bookmark: created };
}

export function filterBookmarks(list, { color = null, query = '' } = {}) {
  const base = Array.isArray(list) ? list : [];
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const wantColor = color && Object.prototype.hasOwnProperty.call(BOOKMARK_COLORS, color) ? color : null;
  return base.filter((b) => {
    if (!b || !Number.isInteger(b.page)) return false;
    if (wantColor && b.color !== wantColor) return false;
    if (q) {
      const hay = `${b.label || ''} page ${b.page + 1} ${BOOKMARK_COLORS[b.color]?.label || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function nextBookmark(list, currentPage = 0, direction = 1, { color = null } = {}) {
  const filtered = filterBookmarks(list, { color }).slice().sort(compareBookmarks);
  if (!filtered.length) return null;
  const page = Number.isInteger(currentPage) ? currentPage : 0;
  if (direction >= 0) {
    return filtered.find((b) => b.page > page) || filtered[0];
  }
  for (let i = filtered.length - 1; i >= 0; i--) {
    if (filtered[i].page < page) return filtered[i];
  }
  return filtered[filtered.length - 1];
}

export function serializeBookmarks(list) {
  const clean = (Array.isArray(list) ? list : [])
    .map((item, i) => normalizeBookmark(item, i))
    .filter(Boolean)
    .sort(compareBookmarks)
    .slice(0, 2000);
  return JSON.stringify(clean);
}

export function deserializeBookmarks(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < parsed.length; i++) {
    const bm = normalizeBookmark(parsed[i], i);
    if (!bm || seen.has(bm.id)) continue;
    seen.add(bm.id);
    out.push(bm);
  }
  return out.sort(compareBookmarks);
}

/* ============================================================================
 * Revisioned Multi-Device Reading Anchors
 * ========================================================================== */

function anchorKey(revision, deviceId) {
  return `${String(revision || '0')}::${String(deviceId || '')}`;
}

function normalizeAnchorRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const fingerprint = typeof raw.fingerprint === 'string' ? raw.fingerprint.trim() : '';
  const deviceId = typeof raw.deviceId === 'string' ? raw.deviceId.trim() : '';
  if (!fingerprint || !deviceId) return null;
  const revision = raw.revision != null && String(raw.revision).trim() ? String(raw.revision).trim() : '0';
  const page = Number.isInteger(Number(raw.page)) && Number(raw.page) >= 0 ? Number(raw.page) : 0;
  const pageOffset = Number.isFinite(Number(raw.pageOffset)) ? round4(Number(raw.pageOffset)) : 0;
  const scrollTop = Number.isFinite(Number(raw.scrollTop)) && Number(raw.scrollTop) >= 0 ? Math.round(Number(raw.scrollTop)) : 0;
  const scrollLeft = Number.isFinite(Number(raw.scrollLeft)) && Number(raw.scrollLeft) >= 0 ? Math.round(Number(raw.scrollLeft)) : 0;
  const zoom = raw.zoom === 'fit'
    ? 'fit'
    : (Number.isFinite(Number(raw.zoom)) && Number(raw.zoom) > 0 ? round4(Number(raw.zoom)) : 'fit');
  const deviceName = typeof raw.deviceName === 'string' && raw.deviceName.trim()
    ? raw.deviceName.trim().slice(0, 64)
    : 'Another device';
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) >= 0
    ? Math.floor(Number(raw.updatedAt))
    : Date.now();
  return {
    fingerprint,
    revision,
    deviceId,
    deviceName,
    page,
    pageOffset,
    scrollTop,
    scrollLeft,
    zoom,
    updatedAt,
  };
}

function emptyStore() {
  return { version: 1, docs: {} };
}

function cloneStore(store) {
  const out = emptyStore();
  if (!store || typeof store !== 'object' || !store.docs || typeof store.docs !== 'object') return out;
  for (const [fp, entry] of Object.entries(store.docs)) {
    if (!entry || typeof entry !== 'object') continue;
    const anchors = {};
    if (entry.anchors && typeof entry.anchors === 'object') {
      for (const [k, a] of Object.entries(entry.anchors)) {
        const norm = normalizeAnchorRecord({ fingerprint: fp, ...a });
        if (norm) anchors[anchorKey(norm.revision, norm.deviceId)] = norm;
      }
    }
    const acks = {};
    if (entry.acks && typeof entry.acks === 'object') {
      for (const [k, ts] of Object.entries(entry.acks)) {
        if (Number.isFinite(Number(ts)) && Number(ts) >= 0) acks[k] = Math.floor(Number(ts));
      }
    }
    const updatedAt = Number.isFinite(Number(entry.updatedAt)) ? Math.floor(Number(entry.updatedAt)) : 0;
    out.docs[fp] = { updatedAt, anchors, acks };
  }
  return out;
}

function pruneAnchorStore(store, maxDocs = MAX_ANCHOR_DOCS) {
  const keys = Object.keys(store.docs);
  if (keys.length <= maxDocs) return store;
  keys.sort((a, b) => (store.docs[b]?.updatedAt || 0) - (store.docs[a]?.updatedAt || 0));
  for (const k of keys.slice(maxDocs)) delete store.docs[k];
  return store;
}

export function getOrCreateDeviceId(storage = globalThis.localStorage) {
  if (storage) {
    try {
      const existing = storage.getItem(DEVICE_ID_KEY);
      if (existing && typeof existing === 'string' && existing.trim().length >= 6) {
        return existing.trim();
      }
    } catch {
      // fall through
    }
  }
  const rand = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  const id = `dev-${Date.now().toString(36)}-${rand}`;
  if (storage) {
    try {
      storage.setItem(DEVICE_ID_KEY, id);
    } catch {
      // ignore quota/private mode errors
    }
  }
  return id;
}

export function defaultDeviceName(nav = globalThis.navigator) {
  const ua = String(nav?.userAgent || '');
  if (/iPad/i.test(ua) || (nav?.platform === 'MacIntel' && (nav?.maxTouchPoints || 0) > 1)) return 'iPad';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Android Phone' : 'Android Tablet';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'This device';
}

export function readAnchorStore(storage = globalThis.localStorage) {
  if (!storage) return emptyStore();
  try {
    const raw = storage.getItem(READING_ANCHORS_KEY);
    if (!raw) return emptyStore();
    return cloneStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

export function writeAnchorStore(store, storage = globalThis.localStorage, maxDocs = MAX_ANCHOR_DOCS) {
  if (!storage || !store) return false;
  const copy = pruneAnchorStore(cloneStore(store), maxDocs);
  try {
    storage.setItem(READING_ANCHORS_KEY, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function saveReadingAnchor(anchor, storage = globalThis.localStorage, maxDocs = MAX_ANCHOR_DOCS) {
  const norm = normalizeAnchorRecord(anchor);
  if (!norm) return null;
  const store = readAnchorStore(storage);
  const docEntry = store.docs[norm.fingerprint] || { updatedAt: 0, anchors: {}, acks: {} };
  docEntry.anchors[anchorKey(norm.revision, norm.deviceId)] = norm;
  docEntry.updatedAt = Math.max(docEntry.updatedAt || 0, norm.updatedAt);
  store.docs[norm.fingerprint] = docEntry;
  pruneAnchorStore(store, maxDocs);
  writeAnchorStore(store, storage, maxDocs);
  return norm;
}

export function readReadingAnchor(fingerprint, revision, deviceId, storage = globalThis.localStorage) {
  if (!fingerprint) return null;
  const store = readAnchorStore(storage);
  const docEntry = store.docs[String(fingerprint)];
  if (!docEntry) return null;
  if (revision != null && deviceId) {
    const exact = docEntry.anchors[anchorKey(revision, deviceId)];
    if (exact) return exact;
  }
  // Fallback for offline resume: newest anchor for this device (or any device if deviceId omitted)
  const list = Object.values(docEntry.anchors).filter((a) => !deviceId || a.deviceId === deviceId);
  if (!list.length) return null;
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  return list[0];
}

export function getDocAnchors(store, fingerprint) {
  if (!store || !fingerprint) return [];
  const docEntry = store.docs?.[String(fingerprint)];
  if (!docEntry?.anchors) return [];
  return Object.values(docEntry.anchors).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function mergeRemoteAnchors(localStore, incoming, maxDocs = MAX_ANCHOR_DOCS) {
  const merged = cloneStore(localStore);
  const ingestAnchor = (raw) => {
    const norm = normalizeAnchorRecord(raw);
    if (!norm) return;
    const docEntry = merged.docs[norm.fingerprint] || { updatedAt: 0, anchors: {}, acks: {} };
    const key = anchorKey(norm.revision, norm.deviceId);
    const prev = docEntry.anchors[key];
    if (!prev || norm.updatedAt > prev.updatedAt) {
      docEntry.anchors[key] = norm;
    }
    docEntry.updatedAt = Math.max(docEntry.updatedAt || 0, norm.updatedAt);
    merged.docs[norm.fingerprint] = docEntry;
  };

  if (Array.isArray(incoming)) {
    for (const item of incoming) ingestAnchor(item);
  } else if (incoming && typeof incoming === 'object' && incoming.docs && typeof incoming.docs === 'object') {
    for (const [fp, entry] of Object.entries(incoming.docs)) {
      if (!entry || typeof entry !== 'object') continue;
      if (entry.anchors && typeof entry.anchors === 'object') {
        for (const a of Object.values(entry.anchors)) {
          ingestAnchor({ fingerprint: fp, ...a });
        }
      }
      if (entry.acks && typeof entry.acks === 'object') {
        const docEntry = merged.docs[fp] || { updatedAt: 0, anchors: {}, acks: {} };
        for (const [k, ts] of Object.entries(entry.acks)) {
          const n = Math.floor(Number(ts));
          if (Number.isFinite(n) && n >= 0) {
            docEntry.acks[k] = Math.max(docEntry.acks[k] || 0, n);
          }
        }
        merged.docs[fp] = docEntry;
      }
    }
  }
  return pruneAnchorStore(merged, maxDocs);
}

export function detectAnchorConflict(anchorsOrStore, {
  fingerprint,
  revision = '0',
  localDeviceId,
  thresholdPages = 1,
  thresholdMs = 5000,
} = {}) {
  if (!fingerprint || !localDeviceId) return null;
  const rev = String(revision || '0');
  let list = [];
  let acks = {};
  if (Array.isArray(anchorsOrStore)) {
    list = anchorsOrStore.map(normalizeAnchorRecord).filter((a) => a && a.fingerprint === fingerprint);
  } else if (anchorsOrStore && typeof anchorsOrStore === 'object') {
    const docEntry = anchorsOrStore.docs?.[fingerprint];
    if (!docEntry) return null;
    list = Object.values(docEntry.anchors || {}).map(normalizeAnchorRecord).filter(Boolean);
    acks = docEntry.acks || {};
  }
  if (!list.length) return null;

  const local = list.find((a) => a.deviceId === localDeviceId && a.revision === rev)
    || list.filter((a) => a.deviceId === localDeviceId).sort((a, b) => b.updatedAt - a.updatedAt)[0]
    || null;

  const isMeaningfulDiff = (remote) => {
    const ackedAt = acks[anchorKey(remote.revision, remote.deviceId)] || 0;
    if (remote.updatedAt <= ackedAt) return false;
    if (!local) {
      return remote.page >= thresholdPages || remote.scrollTop > 0;
    }
    const pageDelta = Math.abs(remote.page - local.page);
    const offsetDelta = Math.abs((remote.pageOffset || 0) - (local.pageOffset || 0));
    const pageDiffers = thresholdPages <= 0 ? (pageDelta > 0 || offsetDelta >= 0.2) : pageDelta >= thresholdPages;
    if (!pageDiffers) return false;
    return remote.updatedAt - local.updatedAt >= thresholdMs;
  };

  const remotes = list
    .filter((a) => a.deviceId !== localDeviceId)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  // 1. Same-revision competing device
  const sameRev = remotes.find((r) => r.revision === rev && isMeaningfulDiff(r));
  if (sameRev) {
    return {
      kind: 'competing-device',
      fingerprint,
      revision: rev,
      remoteRevision: sameRev.revision,
      local,
      remote: sameRev,
      pageDelta: Math.abs(sameRev.page - (local?.page ?? 0)),
    };
  }

  // 2. Stale/different revision mismatch
  const staleRev = remotes.find((r) => r.revision !== rev && isMeaningfulDiff(r));
  if (staleRev) {
    return {
      kind: 'revision-mismatch',
      fingerprint,
      revision: rev,
      remoteRevision: staleRev.revision,
      local,
      remote: staleRev,
      pageDelta: Math.abs(staleRev.page - (local?.page ?? 0)),
    };
  }

  return null;
}

export function resolveAnchorConflict(store, conflict, choice, {
  localDeviceId,
  deviceName = 'This device',
  now = Date.now(),
} = {}) {
  const next = cloneStore(store);
  if (!conflict || !conflict.fingerprint || !conflict.remote) {
    return { store: next, adopted: null };
  }
  const fp = conflict.fingerprint;
  const docEntry = next.docs[fp] || { updatedAt: 0, anchors: {}, acks: {} };
  const ackK = anchorKey(conflict.remote.revision, conflict.remote.deviceId);
  docEntry.acks[ackK] = Math.max(docEntry.acks[ackK] || 0, conflict.remote.updatedAt);

  if (choice === 'jump') {
    const devId = localDeviceId || conflict.local?.deviceId || 'local';
    const adopted = normalizeAnchorRecord({
      fingerprint: fp,
      revision: conflict.revision,
      deviceId: devId,
      deviceName,
      page: conflict.remote.page,
      pageOffset: conflict.remote.pageOffset,
      scrollTop: conflict.remote.scrollTop,
      scrollLeft: conflict.remote.scrollLeft,
      zoom: conflict.remote.zoom,
      updatedAt: Math.max(Math.floor(now), conflict.remote.updatedAt + 1),
    });
    if (adopted) {
      docEntry.anchors[anchorKey(adopted.revision, adopted.deviceId)] = adopted;
      docEntry.updatedAt = Math.max(docEntry.updatedAt || 0, adopted.updatedAt);
    }
    next.docs[fp] = docEntry;
    return { store: next, adopted };
  }

  // 'stay': keep local position, record ack so we don't re-prompt until remote advances
  docEntry.updatedAt = Math.max(docEntry.updatedAt || 0, Math.floor(now));
  next.docs[fp] = docEntry;
  return { store: next, adopted: null };
}

/* ============================================================================
 * Virtualized Page Minimap Model (O(1) over 10,000+ pages)
 * ========================================================================== */

export function computeMinimapWindow({
  totalPages = 0,
  scrollRatio = 0,
  viewportHeight = 400,
  itemHeight = 36,
  overscan = 3,
} = {}) {
  const count = Math.max(0, Math.floor(Number(totalPages) || 0));
  if (count === 0) {
    return { startIndex: 0, endIndex: -1, totalHeight: 0, offsetTop: 0, visibleCount: 0, scrollTop: 0 };
  }
  const safeItemH = Math.max(4, Number(itemHeight) || 36);
  const safeVpH = Math.max(safeItemH, Number(viewportHeight) || 400);
  const safeOverscan = Math.max(0, Math.floor(Number.isFinite(Number(overscan)) ? Number(overscan) : 3));
  const ratio = clamp01(Number(scrollRatio));
  const totalHeight = count * safeItemH;
  const maxScroll = Math.max(0, totalHeight - safeVpH);
  const scrollTop = ratio * maxScroll;
  const firstVisible = Math.floor(scrollTop / safeItemH);
  const visibleSpan = Math.ceil(safeVpH / safeItemH) + 1;
  const startIndex = Math.max(0, firstVisible - safeOverscan);
  const endIndex = Math.min(count - 1, firstVisible + visibleSpan + safeOverscan - 1);
  const offsetTop = startIndex * safeItemH;
  const visibleCount = Math.max(0, endIndex - startIndex + 1);
  return { startIndex, endIndex, totalHeight, offsetTop, visibleCount, scrollTop };
}

export function minimapTickPositions(bookmarks, totalPages, trackHeight) {
  const count = Math.max(0, Math.floor(Number(totalPages) || 0));
  const height = Number(trackHeight) || 0;
  if (!Array.isArray(bookmarks) || count <= 0 || height <= 0) return [];
  const ticks = [];
  for (let i = 0; i < bookmarks.length; i++) {
    const b = bookmarks[i];
    if (!b || !Number.isInteger(b.page) || b.page < 0 || b.page >= count) continue;
    const yRatio = clamp01(Number.isFinite(Number(b.yRatio)) ? Number(b.yRatio) : 0.15);
    const ratio = count === 1 ? yRatio : clamp01((b.page + yRatio) / count);
    const y = Math.round(ratio * height * 100) / 100;
    const color = normalizeColor(b.color);
    ticks.push({
      id: b.id,
      page: b.page,
      color,
      hex: BOOKMARK_COLORS[color].hex,
      label: b.label || '',
      y,
      ratio,
    });
  }
  return ticks;
}

export function pageFromMinimapY(y, trackHeight, totalPages) {
  const count = Math.max(0, Math.floor(Number(totalPages) || 0));
  const height = Number(trackHeight) || 0;
  if (count <= 1 || height <= 0) return 0;
  const ratio = clamp01(Number(y) / height);
  return Math.min(count - 1, Math.max(0, Math.floor(ratio * count)));
}

/* ============================================================================
 * Viewport Snapshot Stack & Ephemeral Modes
 * ========================================================================== */

export function captureViewportState({
  page = 0,
  zoom = 'fit',
  scrollTop = 0,
  scrollLeft = 0,
  pageOffset = 0,
  viewportWidth = 0,
  viewportHeight = 0,
} = {}) {
  return Object.freeze({
    page: Number.isInteger(page) && page >= 0 ? page : 0,
    zoom: zoom === 'fit' ? 'fit' : (Number.isFinite(Number(zoom)) && Number(zoom) > 0 ? Number(zoom) : 'fit'),
    scrollTop: Number.isFinite(Number(scrollTop)) && Number(scrollTop) >= 0 ? Number(scrollTop) : 0,
    scrollLeft: Number.isFinite(Number(scrollLeft)) && Number(scrollLeft) >= 0 ? Number(scrollLeft) : 0,
    pageOffset: Number.isFinite(Number(pageOffset)) ? Number(pageOffset) : 0,
    viewportWidth: Number.isFinite(Number(viewportWidth)) && Number(viewportWidth) > 0 ? Number(viewportWidth) : 0,
    viewportHeight: Number.isFinite(Number(viewportHeight)) && Number(viewportHeight) > 0 ? Number(viewportHeight) : 0,
  });
}

export function restoreViewportScroll(snapshot, panelTop, panelHeight, currentViewport = {}) {
  if (!snapshot) return { page: 0, zoom: 'fit', scrollTop: 0, scrollLeft: 0 };
  const curW = Number(currentViewport.viewportWidth) || 0;
  const curH = Number(currentViewport.viewportHeight) || 0;
  const sizeChanged = Boolean(
    snapshot.viewportWidth > 0 && snapshot.viewportHeight > 0 && curW > 0 && curH > 0 &&
    (Math.abs(curW - snapshot.viewportWidth) > 16 || Math.abs(curH - snapshot.viewportHeight) > 16)
  );
  let scrollTop = snapshot.scrollTop;
  let scrollLeft = snapshot.scrollLeft;
  if (sizeChanged && Number.isFinite(panelTop) && Number(panelHeight) > 0) {
    scrollTop = restoredScrollTop(
      { page: snapshot.page, pageOffset: snapshot.pageOffset, scrollTop: snapshot.scrollTop },
      panelTop,
      panelHeight,
    );
    if (snapshot.zoom === 'fit') scrollLeft = 0;
  }
  return {
    page: snapshot.page,
    zoom: snapshot.zoom,
    scrollTop: Math.max(0, scrollTop),
    scrollLeft: Math.max(0, scrollLeft),
  };
}

export class ViewportSnapshotStack {
  constructor() {
    this._stack = [];
  }

  get size() {
    return this._stack.length;
  }

  push(state, reason = 'ephemeral') {
    const snapshot = captureViewportState(state);
    this._stack.push({ snapshot, reason: String(reason || 'ephemeral') });
    return this._stack.length;
  }

  peek() {
    return this._stack.length ? this._stack[this._stack.length - 1] : null;
  }

  dismiss(reason = null) {
    if (!this._stack.length) return null;
    if (reason != null) {
      for (let i = this._stack.length - 1; i >= 0; i--) {
        if (this._stack[i].reason === reason) {
          return this._stack.splice(i, 1)[0].snapshot;
        }
      }
      return null;
    }
    return this._stack.pop().snapshot;
  }

  clear() {
    this._stack.length = 0;
  }
}

export function parseLinkTarget(href, currentDoc = {}) {
  const raw = typeof href === 'string' ? href.trim() : '';
  if (!raw) return { kind: 'unknown', href: '', page: null, pageIndex: null, sameDoc: false };

  // 1. Hash-only page link: #page=5, #p5, #page-5
  const hashOnly = raw.match(/^#(?:page[=-]?|p)(\d+)\b/i);
  if (hashOnly) {
    const page = Number(hashOnly[1]);
    return {
      kind: 'internal-page',
      href: raw,
      page: page > 0 ? page : null,
      pageIndex: page > 0 ? page - 1 : null,
      sameDoc: true,
    };
  }

  // 2. notecomplete:open?...&page=N
  if (/^notecomplete:open\b/i.test(raw)) {
    const qIdx = raw.indexOf('?');
    const params = new URLSearchParams(qIdx >= 0 ? raw.slice(qIdx + 1) : '');
    const pageParam = Number(params.get('page') || params.get('p') || 0);
    const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : null;
    const key = params.get('key') || '';
    const fingerprint = params.get('fp') || params.get('fingerprint') || '';
    const name = params.get('name') || params.get('title') || '';
    const sameDoc = Boolean(
      (fingerprint && currentDoc.fingerprint && fingerprint === currentDoc.fingerprint) ||
      (key && currentDoc.key && key === currentDoc.key) ||
      (!fingerprint && !key && !name && page != null)
    );
    return {
      kind: 'notecomplete',
      href: raw,
      key,
      fingerprint,
      name,
      page,
      pageIndex: page != null ? page - 1 : null,
      sameDoc,
    };
  }

  // 3. file://...#page=N
  if (/^file:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      let filePath = decodeURIComponent(u.pathname);
      if (/^\/[A-Za-z]:\//.test(filePath)) filePath = filePath.slice(1);
      const pm = u.hash.match(/^#(?:page[=-]?|p|L)(\d+)\b/i);
      const page = pm && Number(pm[1]) > 0 ? Number(pm[1]) : null;
      const sameDoc = Boolean(currentDoc.path && filePath === currentDoc.path);
      return {
        kind: 'file',
        href: raw,
        filePath,
        page,
        pageIndex: page != null ? page - 1 : null,
        sameDoc,
      };
    } catch {
      return { kind: 'unknown', href: raw, page: null, pageIndex: null, sameDoc: false };
    }
  }

  // 4. http(s)://...
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      const pm = u.hash.match(/^#(?:page[=-]?|p)(\d+)\b/i);
      const page = pm && Number(pm[1]) > 0 ? Number(pm[1]) : null;
      return {
        kind: 'external',
        href: raw,
        url: u.href,
        host: u.host,
        page,
        pageIndex: page != null ? page - 1 : null,
        sameDoc: false,
      };
    } catch {
      return { kind: 'unknown', href: raw, page: null, pageIndex: null, sameDoc: false };
    }
  }

  return { kind: 'unknown', href: raw, page: null, pageIndex: null, sameDoc: false };
}

export function createFocusLensState() {
  const state = {
    active: false,
    magnification: 1.75,
    centerX: 0.5,
    centerY: 0.5,
    savedViewport: null,
  };
  return {
    getState() {
      return { ...state };
    },
    enter(viewportState, { magnification = 1.75, centerX = 0.5, centerY = 0.5 } = {}) {
      if (!state.active) {
        state.savedViewport = captureViewportState(viewportState);
      }
      state.active = true;
      state.magnification = round4(clamp(Number(magnification) || 1.75, 1.25, 3.0));
      state.centerX = clamp01(centerX);
      state.centerY = clamp01(centerY);
      return this.getState();
    },
    move(centerX, centerY) {
      if (!state.active) return this.getState();
      state.centerX = clamp01(centerX);
      state.centerY = clamp01(centerY);
      return this.getState();
    },
    setMagnification(factor) {
      state.magnification = round4(clamp(Number(factor) || 1.75, 1.25, 3.0));
      return this.getState();
    },
    dismiss() {
      const saved = state.savedViewport;
      state.active = false;
      state.savedViewport = null;
      return saved;
    },
  };
}

export function createSpotlightState() {
  const state = {
    active: false,
    pointerActive: false,
    x: 0,
    y: 0,
    radius: 130,
    dimOpacity: 0.58,
    savedViewport: null,
  };
  return {
    getState() {
      return { ...state };
    },
    enable(viewportState, { radius = 130, dimOpacity = 0.58 } = {}) {
      if (!state.active) {
        state.savedViewport = captureViewportState(viewportState);
      }
      state.active = true;
      state.radius = clamp(Number(radius) || 130, 60, 320);
      state.dimOpacity = round4(clamp(Number(dimOpacity) || 0.58, 0.2, 0.85));
      return this.getState();
    },
    updatePointer({ x = 0, y = 0, active = true } = {}) {
      if (!state.active) return this.getState();
      state.x = Number.isFinite(Number(x)) ? Number(x) : 0;
      state.y = Number.isFinite(Number(y)) ? Number(y) : 0;
      state.pointerActive = Boolean(active);
      return this.getState();
    },
    leavePointer() {
      state.pointerActive = false;
      return this.getState();
    },
    setRadius(radius) {
      state.radius = clamp(Number(radius) || 130, 60, 320);
      return this.getState();
    },
    dismiss() {
      const saved = state.savedViewport;
      state.active = false;
      state.pointerActive = false;
      state.savedViewport = null;
      return saved;
    },
  };
}

/* ============================================================================
 * Thin Reader Controller & UI
 * ========================================================================== */

const MINIMAP_ITEM_HEIGHT = 34;
const MINIMAP_SLOT_POOL_MAX = 48;

export function createNavigationTools(host = {}) {
  const storage = host.storage || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
  const docRef = host.document || (typeof globalThis.document !== 'undefined' ? globalThis.document : null);
  const $ = (id) => docRef?.getElementById?.(id) || null;

  const deviceId = getOrCreateDeviceId(storage);
  const deviceName = host.deviceName || defaultDeviceName();
  const snapshots = new ViewportSnapshotStack();
  const focusLens = createFocusLensState();
  const spotlight = createSpotlightState();

  let currentDoc = { fingerprint: '', revision: '0', pages: 0, title: '', path: '', key: '' };
  let bookmarks = [];
  let activeColor = 'amber';
  let filterColor = null;
  let minimapOpen = false;
  let activeConflict = null;
  let activePreview = null;
  let pinnedTarget = null;
  let holdTimer = 0;
  let holdStart = null;
  let suppressNextLinkClick = false;
  let slotPool = [];
  let scrubbingMinimap = false;

  const bookmarkStorageKey = (fp) => (fp ? `${BOOKMARKS_KEY_PREFIX}${fp}` : '');

  function loadBookmarksFor(fp) {
    if (!fp || !storage) return [];
    try {
      return deserializeBookmarks(storage.getItem(bookmarkStorageKey(fp)) || '[]');
    } catch {
      return [];
    }
  }

  function saveBookmarksFor(fp, list) {
    if (!fp || !storage) return;
    try {
      storage.setItem(bookmarkStorageKey(fp), serializeBookmarks(list));
    } catch {
      // ignore quota errors
    }
  }

  function syncMenuChecks() {
    $('navMinimapToggle')?.setAttribute('aria-checked', String(minimapOpen));
    $('navFocusLensToggle')?.setAttribute('aria-checked', String(focusLens.getState().active));
    $('navSpotlightToggle')?.setAttribute('aria-checked', String(spotlight.getState().active));
  }

  function renderColorBar() {
    const bar = $('navBookmarkColors');
    if (!bar || !docRef) return;
    if (!bar.childElementCount) {
      const allBtn = docRef.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'nav-color-all';
      allBtn.textContent = 'All';
      allBtn.title = 'Show all bookmark colors';
      allBtn.dataset.colorFilter = '';
      allBtn.onclick = () => {
        filterColor = null;
        renderColorBar();
        renderMinimap();
      };
      bar.append(allBtn);

      for (const id of BOOKMARK_COLOR_IDS) {
        const meta = BOOKMARK_COLORS[id];
        const btn = docRef.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-color-dot';
        btn.dataset.color = id;
        btn.title = `${meta.label} bookmarks (click to pick/filter)`;
        btn.setAttribute('aria-label', `${meta.label} bookmarks`);
        btn.style.setProperty('--bm-hex', meta.hex);
        btn.onclick = () => {
          if (activeColor === id && filterColor === id) {
            filterColor = null;
          } else {
            activeColor = id;
            filterColor = id;
          }
          renderColorBar();
          renderMinimap();
        };
        bar.append(btn);
      }
    }
    const allBtn = bar.querySelector('.nav-color-all');
    if (allBtn) allBtn.setAttribute('aria-pressed', String(filterColor === null));
    for (const btn of bar.querySelectorAll('.nav-color-dot')) {
      const id = btn.dataset.color;
      btn.setAttribute('aria-pressed', String(filterColor === id));
      btn.classList.toggle('is-active', activeColor === id);
    }
  }

  function ensureSlotPool(container, needed) {
    if (!container || !docRef) return;
    const count = Math.min(MINIMAP_SLOT_POOL_MAX, Math.max(needed, slotPool.length));
    while (slotPool.length < count) {
      const btn = docRef.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-minimap-slot';
      btn.hidden = true;
      btn.onclick = () => {
        const idx = Number(btn.dataset.pageIndex);
        if (Number.isInteger(idx) && idx >= 0) host.jumpToPage?.(idx);
      };
      container.append(btn);
      slotPool.push(btn);
    }
  }

  function renderMinimap() {
    const rail = $('navMinimapRail');
    if (!rail) return;
    rail.hidden = !minimapOpen;
    syncMenuChecks();
    if (!minimapOpen) return;

    const track = $('navMinimapTrack');
    const spacer = $('navMinimapSpacer');
    const slotsEl = $('navMinimapSlots');
    const ticksEl = $('navMinimapTicks');
    if (!track || !spacer || !slotsEl || !ticksEl) return;

    const totalPages = currentDoc.pages || 0;
    const vpState = host.getViewportState?.() || { page: 0 };
    const trackH = track.clientHeight || 420;
    const maxTrackScroll = Math.max(1, (totalPages * MINIMAP_ITEM_HEIGHT) - trackH);
    const ratio = totalPages > 1 ? clamp01((track.scrollTop || 0) / maxTrackScroll) : 0;
    const win = computeMinimapWindow({
      totalPages,
      scrollRatio: ratio,
      viewportHeight: trackH,
      itemHeight: MINIMAP_ITEM_HEIGHT,
      overscan: 3,
    });

    spacer.style.height = `${win.totalHeight}px`;
    slotsEl.style.transform = `translateY(${win.offsetTop}px)`;
    ensureSlotPool(slotsEl, win.visibleCount);

    const visibleBookmarks = filterBookmarks(bookmarks, { color: filterColor });
    const bmByPage = new Map();
    for (const b of visibleBookmarks) {
      if (!bmByPage.has(b.page)) bmByPage.set(b.page, b);
    }

    for (let i = 0; i < slotPool.length; i++) {
      const slot = slotPool[i];
      const pageIdx = win.startIndex + i;
      if (pageIdx <= win.endIndex && pageIdx < totalPages) {
        const bm = bmByPage.get(pageIdx);
        slot.hidden = false;
        slot.dataset.pageIndex = String(pageIdx);
        slot.textContent = String(pageIdx + 1);
        slot.classList.toggle('is-current', pageIdx === vpState.page);
        slot.classList.toggle('has-bookmark', Boolean(bm));
        if (bm) {
          slot.style.setProperty('--bm-hex', BOOKMARK_COLORS[bm.color]?.hex || BOOKMARK_COLORS.amber.hex);
        } else {
          slot.style.removeProperty('--bm-hex');
        }
        slot.setAttribute('aria-label', bm ? `Page ${pageIdx + 1}, ${BOOKMARK_COLORS[bm.color]?.label} bookmark` : `Page ${pageIdx + 1}`);
      } else {
        slot.hidden = true;
      }
    }

    // Edge bookmark ticks (O(B))
    const ticks = minimapTickPositions(visibleBookmarks, totalPages, trackH);
    ticksEl.textContent = '';
    for (const t of ticks) {
      const dot = docRef.createElement('button');
      dot.type = 'button';
      dot.className = 'nav-edge-tick';
      dot.style.top = `${t.y}px`;
      dot.style.background = t.hex;
      dot.title = t.label ? `Page ${t.page + 1}: ${t.label}` : `Page ${t.page + 1} (${BOOKMARK_COLORS[t.color]?.label || 'Bookmark'})`;
      dot.setAttribute('aria-label', dot.title);
      dot.onclick = (e) => {
        e.stopPropagation();
        host.jumpToPage?.(t.page);
      };
      ticksEl.append(dot);
    }
  }

  function renderConflictBanner() {
    const banner = $('navAnchorBanner');
    if (!banner) return;
    if (!activeConflict) {
      banner.hidden = true;
      return;
    }
    const msg = $('navAnchorMsg');
    const jumpBtn = $('navAnchorJump');
    const remote = activeConflict.remote;
    const revNote = activeConflict.kind === 'revision-mismatch' ? ' (different revision)' : '';
    if (msg) {
      msg.textContent = `${remote.deviceName} is on page ${remote.page + 1}${revNote}.`;
    }
    if (jumpBtn) {
      jumpBtn.textContent = `Jump to ${remote.deviceName} p.${remote.page + 1}`;
    }
    banner.hidden = false;
  }

  function applyConflictChoice(choice) {
    if (!activeConflict) return;
    const store = readAnchorStore(storage);
    const { store: nextStore, adopted } = resolveAnchorConflict(store, activeConflict, choice, {
      localDeviceId: deviceId,
      deviceName,
    });
    writeAnchorStore(nextStore, storage);
    activeConflict = null;
    renderConflictBanner();
    if (choice === 'jump' && adopted) {
      host.restoreViewportState?.(adopted);
      host.status?.(`Jumped to page ${adopted.page + 1}.`);
    }
  }

  function restoreSavedViewport(snapshot) {
    if (!snapshot) return;
    host.restoreViewportState?.(snapshot);
  }

  function showLinkPreview(href, anchorEl = null) {
    const target = parseLinkTarget(href, currentDoc);
    if (target.kind === 'unknown') return false;
    if (!activePreview) {
      snapshots.push(host.getViewportState?.() || {}, 'link-preview');
    }
    activePreview = { target, anchorEl };

    const card = $('navLinkPreview');
    const titleEl = $('navLinkPreviewTitle');
    const bodyEl = $('navLinkPreviewBody');
    if (!card) return true;

    if (titleEl) {
      if (target.kind === 'internal-page') titleEl.textContent = `Page ${target.page}`;
      else if (target.kind === 'notecomplete') titleEl.textContent = `${target.name || 'Linked note'}${target.page ? ` · p.${target.page}` : ''}`;
      else if (target.kind === 'file') titleEl.textContent = `${target.filePath.split('/').pop() || 'Local file'}${target.page ? ` · p.${target.page}` : ''}`;
      else titleEl.textContent = target.host || 'External link';
    }
    if (bodyEl) {
      if (target.sameDoc && target.pageIndex != null) {
        const snippet = host.getPagePreviewText?.(target.pageIndex) || `Jump preview for page ${target.page} of this document.`;
        bodyEl.textContent = snippet;
      } else {
        bodyEl.textContent = target.href;
      }
    }

    card.hidden = false;
    if (anchorEl?.getBoundingClientRect) {
      const rect = anchorEl.getBoundingClientRect();
      const top = Math.max(56, Math.min((globalThis.innerHeight || 720) - 180, rect.bottom + 8));
      const left = Math.max(12, Math.min((globalThis.innerWidth || 1024) - 320, rect.left));
      card.style.top = `${Math.round(top)}px`;
      card.style.left = `${Math.round(left)}px`;
    }
    return true;
  }

  function dismissLinkPreview({ restore = true } = {}) {
    if (!activePreview) return false;
    activePreview = null;
    const card = $('navLinkPreview');
    if (card) card.hidden = true;
    const saved = snapshots.dismiss('link-preview');
    if (restore && saved) restoreSavedViewport(saved);
    return true;
  }

  function pinComparison(target) {
    if (!target) return;
    pinnedTarget = target;
    const dlg = $('navPinnedComparison');
    const titleEl = $('navPinnedTitle');
    const bodyEl = $('navPinnedBody');
    if (!dlg) return;
    if (titleEl) {
      titleEl.textContent = target.page ? `Pinned · Page ${target.page}` : `Pinned · ${target.name || target.host || 'Reference'}`;
    }
    if (bodyEl) {
      bodyEl.textContent = (target.sameDoc && target.pageIndex != null)
        ? (host.getPagePreviewText?.(target.pageIndex) || `Page ${target.page}`)
        : target.href;
    }
    if (typeof dlg.show === 'function' && !dlg.open) dlg.show();
    else dlg.hidden = false;
  }

  function renderFocusLens() {
    const overlay = $('navFocusLensOverlay');
    const st = focusLens.getState();
    syncMenuChecks();
    if (!overlay) return;
    overlay.hidden = !st.active;
    const label = $('navFocusLensLabel');
    if (label && st.active) {
      label.textContent = `Focus lens · ${st.magnification.toFixed(2)}×`;
    }
  }

  function toggleFocusLens(force = null) {
    const cur = focusLens.getState();
    const want = force === null ? !cur.active : Boolean(force);
    if (want && !cur.active) {
      const vpState = host.getViewportState?.() || {};
      focusLens.enter(vpState, { magnification: 1.75 });
      const baseZoom = typeof vpState.zoom === 'number' ? vpState.zoom : 1;
      host.setZoom?.(baseZoom * 1.75);
      renderFocusLens();
      host.status?.('Focus lens active. Press Escape to restore your view.');
    } else if (!want && cur.active) {
      const saved = focusLens.dismiss();
      renderFocusLens();
      if (saved) restoreSavedViewport(saved);
      host.status?.('Focus lens dismissed.');
    }
  }

  function renderSpotlight() {
    const overlay = $('navSpotlightOverlay');
    const st = spotlight.getState();
    syncMenuChecks();
    if (!overlay) return;
    overlay.hidden = !st.active;
    if (!st.active) return;
    const mask = $('navSpotlightMask');
    if (mask) {
      if (st.pointerActive) {
        mask.style.background = `radial-gradient(circle ${st.radius}px at ${Math.round(st.x)}px ${Math.round(st.y)}px, transparent 0%, rgba(10,12,18,${st.dimOpacity}) 100%)`;
      } else {
        mask.style.background = `rgba(10,12,18,${(st.dimOpacity * 0.45).toFixed(2)})`;
      }
    }
  }

  function toggleSpotlight(force = null) {
    const cur = spotlight.getState();
    const want = force === null ? !cur.active : Boolean(force);
    if (want && !cur.active) {
      spotlight.enable(host.getViewportState?.() || {});
      renderSpotlight();
      host.status?.('Pencil spotlight active. Hover with stylus or pointer; press Escape to dismiss.');
    } else if (!want && cur.active) {
      const saved = spotlight.dismiss();
      renderSpotlight();
      if (saved) restoreSavedViewport(saved);
      host.status?.('Pencil spotlight dismissed.');
    }
  }

  function toggleBookmarkOnCurrentPage() {
    if (!currentDoc.fingerprint) return null;
    const vpState = host.getViewportState?.() || { page: 0, pageOffset: 0.15 };
    const res = togglePageBookmark(bookmarks, vpState.page, {
      color: activeColor,
      yRatio: clamp01(vpState.pageOffset || 0.15),
    });
    bookmarks = res.bookmarks;
    saveBookmarksFor(currentDoc.fingerprint, bookmarks);
    renderMinimap();
    host.status?.(res.added
      ? `Bookmarked page ${vpState.page + 1} (${BOOKMARK_COLORS[activeColor].label}).`
      : `Removed bookmark on page ${vpState.page + 1}.`);
    return res;
  }

  function jumpNextBookmark(direction = 1) {
    const vpState = host.getViewportState?.() || { page: 0 };
    const target = nextBookmark(bookmarks, vpState.page, direction, { color: filterColor });
    if (!target) {
      host.status?.('No bookmarks in this document yet.');
      return null;
    }
    host.jumpToPage?.(target.page);
    return target;
  }

  function dismissActiveMode() {
    if (activePreview) {
      dismissLinkPreview({ restore: true });
      return true;
    }
    if (focusLens.getState().active) {
      toggleFocusLens(false);
      return true;
    }
    if (spotlight.getState().active) {
      toggleSpotlight(false);
      return true;
    }
    return false;
  }

  function cancelHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
    holdStart = null;
  }

  // Wire DOM listeners once when running in a browser
  if (docRef) {
    if ($('navMinimapToggle')) {
      $('navMinimapToggle').onclick = () => {
        host.closeMenus?.();
        minimapOpen = !minimapOpen;
        renderColorBar();
        renderMinimap();
      };
    }
    if ($('navMinimapClose')) {
      $('navMinimapClose').onclick = () => {
        minimapOpen = false;
        renderMinimap();
      };
    }
    if ($('navFocusLensToggle')) {
      $('navFocusLensToggle').onclick = () => {
        host.closeMenus?.();
        toggleFocusLens();
      };
    }
    if ($('navFocusLensDismiss')) {
      $('navFocusLensDismiss').onclick = () => toggleFocusLens(false);
    }
    if ($('navFocusLensPlus')) {
      $('navFocusLensPlus').onclick = () => {
        const st = focusLens.setMagnification(focusLens.getState().magnification + 0.25);
        const baseZoom = typeof st.savedViewport?.zoom === 'number' ? st.savedViewport.zoom : 1;
        host.setZoom?.(baseZoom * st.magnification);
        renderFocusLens();
      };
    }
    if ($('navFocusLensMinus')) {
      $('navFocusLensMinus').onclick = () => {
        const st = focusLens.setMagnification(focusLens.getState().magnification - 0.25);
        const baseZoom = typeof st.savedViewport?.zoom === 'number' ? st.savedViewport.zoom : 1;
        host.setZoom?.(baseZoom * st.magnification);
        renderFocusLens();
      };
    }
    if ($('navSpotlightToggle')) {
      $('navSpotlightToggle').onclick = () => {
        host.closeMenus?.();
        toggleSpotlight();
      };
    }
    if ($('navSpotlightDismiss')) {
      $('navSpotlightDismiss').onclick = () => toggleSpotlight(false);
    }
    if ($('navBookmarkAdd')) {
      $('navBookmarkAdd').onclick = () => toggleBookmarkOnCurrentPage();
    }
    if ($('navBookmarkNext')) {
      $('navBookmarkNext').onclick = () => jumpNextBookmark(1);
    }
    if ($('navAnchorStay')) {
      $('navAnchorStay').onclick = () => applyConflictChoice('stay');
    }
    if ($('navAnchorJump')) {
      $('navAnchorJump').onclick = () => applyConflictChoice('jump');
    }
    if ($('navLinkDismiss')) {
      $('navLinkDismiss').onclick = () => dismissLinkPreview({ restore: true });
    }
    if ($('navLinkPin')) {
      $('navLinkPin').onclick = () => {
        if (activePreview?.target) pinComparison(activePreview.target);
        dismissLinkPreview({ restore: false });
      };
    }
    if ($('navLinkFollow')) {
      $('navLinkFollow').onclick = () => {
        const href = activePreview?.target?.href;
        dismissLinkPreview({ restore: false });
        if (href) host.followLink?.(href);
      };
    }
    if ($('navPinnedJump')) {
      $('navPinnedJump').onclick = () => {
        if (pinnedTarget?.sameDoc && pinnedTarget.pageIndex != null) {
          host.jumpToPage?.(pinnedTarget.pageIndex);
        } else if (pinnedTarget?.href) {
          host.followLink?.(pinnedTarget.href);
        }
      };
    }
    if ($('navPinnedClose')) {
      $('navPinnedClose').onclick = () => {
        const dlg = $('navPinnedComparison');
        if (dlg?.open && typeof dlg.close === 'function') dlg.close();
        else if (dlg) dlg.hidden = true;
        pinnedTarget = null;
      };
    }

    const track = $('navMinimapTrack');
    if (track) {
      track.addEventListener('scroll', () => renderMinimap(), { passive: true });
      track.addEventListener('pointerdown', (e) => {
        if (e.target.closest?.('.nav-minimap-slot, .nav-edge-tick')) return;
        scrubbingMinimap = true;
        const rect = track.getBoundingClientRect();
        const target = pageFromMinimapY(e.clientY - rect.top, rect.height, currentDoc.pages);
        host.jumpToPage?.(target);
      });
      track.addEventListener('pointermove', (e) => {
        if (!scrubbingMinimap) return;
        const rect = track.getBoundingClientRect();
        const target = pageFromMinimapY(e.clientY - rect.top, rect.height, currentDoc.pages);
        host.jumpToPage?.(target);
      });
      globalThis.addEventListener?.('pointerup', () => { scrubbingMinimap = false; });
    }

    // Hold-to-preview (320ms, cancelled on drag > 6px) on .ink-link anchors
    docRef.addEventListener('pointerdown', (e) => {
      const link = e.target?.closest?.('a.ink-link, a[href^="notecomplete:"]');
      if (!link || e.button === 2) return;
      cancelHold();
      holdStart = { x: e.clientX, y: e.clientY, link };
      holdTimer = setTimeout(() => {
        holdTimer = 0;
        const href = link.getAttribute('href') || '';
        if (showLinkPreview(href, link)) {
          suppressNextLinkClick = true;
        }
      }, LINK_HOLD_MS);
    }, true);

    docRef.addEventListener('pointermove', (e) => {
      if (holdStart) {
        const dist = Math.hypot(e.clientX - holdStart.x, e.clientY - holdStart.y);
        if (dist > LINK_HOLD_DRAG_PX) cancelHold();
      }
      if (spotlight.getState().active) {
        const ws = $('editor')?.querySelector?.('.workspace');
        const rect = ws?.getBoundingClientRect?.();
        if (rect) {
          spotlight.updatePointer({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            active: e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom,
          });
          renderSpotlight();
        }
      }
    }, { passive: true });

    docRef.addEventListener('pointerup', cancelHold, true);
    docRef.addEventListener('pointercancel', cancelHold, true);

    docRef.addEventListener('click', (e) => {
      if (suppressNextLinkClick && e.target?.closest?.('a.ink-link, a[href^="notecomplete:"]')) {
        suppressNextLinkClick = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  return {
    deviceId,
    load(meta = {}) {
      currentDoc = {
        fingerprint: meta.fingerprint || '',
        revision: String(meta.revision || '0'),
        pages: Number(meta.pages) || 0,
        title: meta.title || '',
        path: meta.path || '',
        key: meta.key || '',
      };
      bookmarks = loadBookmarksFor(currentDoc.fingerprint);
      filterColor = null;
      renderColorBar();
      renderMinimap();
      const store = readAnchorStore(storage);
      activeConflict = detectAnchorConflict(store, {
        fingerprint: currentDoc.fingerprint,
        revision: currentDoc.revision,
        localDeviceId: deviceId,
      });
      renderConflictBanner();
      return { bookmarks, conflict: activeConflict };
    },
    recordReadingAnchor(stateOverride = null) {
      if (!currentDoc.fingerprint) return null;
      const vp = stateOverride || host.getViewportState?.() || {};
      return saveReadingAnchor({
        fingerprint: currentDoc.fingerprint,
        revision: currentDoc.revision,
        deviceId,
        deviceName,
        page: vp.page || 0,
        pageOffset: vp.pageOffset || 0,
        scrollTop: vp.scrollTop || 0,
        scrollLeft: vp.scrollLeft || 0,
        zoom: vp.zoom || 'fit',
        updatedAt: Date.now(),
      }, storage);
    },
    onPageChanged() {
      renderMinimap();
    },
    onResize() {
      renderMinimap();
      if (spotlight.getState().active) renderSpotlight();
    },
    reset() {
      cancelHold();
      dismissLinkPreview({ restore: false });
      if (focusLens.getState().active) {
        focusLens.dismiss();
        renderFocusLens();
      }
      if (spotlight.getState().active) {
        spotlight.dismiss();
        renderSpotlight();
      }
      snapshots.clear();
      activeConflict = null;
      renderConflictBanner();
      currentDoc = { fingerprint: '', revision: '0', pages: 0, title: '', path: '', key: '' };
      bookmarks = [];
      renderMinimap();
    },
    handleKeyDown(e) {
      if (!e) return false;
      // Escape dismisses link preview, focus lens, or Pencil spotlight and restores exact viewport
      if (e.key === 'Escape' && dismissActiveMode()) {
        return true;
      }
      // Ctrl+Shift+B toggles colored edge bookmark on current page
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.code === 'KeyB') {
        if (currentDoc.fingerprint) {
          toggleBookmarkOnCurrentPage();
          return true;
        }
      }
      // Alt+Enter or Alt+Space previews focused .ink-link anchor
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'Enter' || e.code === 'Space')) {
        const link = e.target?.closest?.('a.ink-link, a[href^="notecomplete:"]');
        if (link) {
          const href = link.getAttribute('href') || '';
          return showLinkPreview(href, link);
        }
      }
      return false;
    },
    toggleMinimap(force = null) {
      minimapOpen = force === null ? !minimapOpen : Boolean(force);
      renderColorBar();
      renderMinimap();
      return minimapOpen;
    },
    toggleFocusLens,
    toggleSpotlight,
    toggleBookmarkOnCurrentPage,
    jumpNextBookmark,
    showLinkPreview,
    dismissLinkPreview,
    pinComparison,
    dismissActiveMode,
    applyConflictChoice,
    getBookmarks: () => bookmarks.slice(),
    getActiveConflict: () => activeConflict,
  };
}
