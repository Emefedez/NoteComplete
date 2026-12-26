import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BOOKMARK_COLORS,
  BOOKMARK_COLOR_IDS,
  READING_ANCHORS_KEY,
  addBookmark,
  removeBookmark,
  togglePageBookmark,
  filterBookmarks,
  nextBookmark,
  serializeBookmarks,
  deserializeBookmarks,
  getOrCreateDeviceId,
  readAnchorStore,
  writeAnchorStore,
  saveReadingAnchor,
  readReadingAnchor,
  mergeRemoteAnchors,
  detectAnchorConflict,
  resolveAnchorConflict,
  computeMinimapWindow,
  minimapTickPositions,
  pageFromMinimapY,
  captureViewportState,
  restoreViewportScroll,
  ViewportSnapshotStack,
  parseLinkTarget,
  createFocusLensState,
  createSpotlightState,
  createNavigationTools,
} from './navigation-tools.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8');

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

test('BOOKMARK_COLORS exposes the 6 accessible colors and bookmark CRUD/filter/cyclic jump work immutably', () => {
  assert.deepEqual(BOOKMARK_COLOR_IDS, ['amber', 'crimson', 'emerald', 'cobalt', 'violet', 'slate']);
  for (const id of BOOKMARK_COLOR_IDS) {
    assert.match(BOOKMARK_COLORS[id].hex, /^#[0-9a-f]{6}$/i);
    assert.ok(BOOKMARK_COLORS[id].label.length > 0);
  }

  const initial = Object.freeze([]);
  let list = addBookmark(initial, { id: 'b1', page: 10, yRatio: 0.5, color: 'cobalt', label: 'Theorem 4' });
  list = addBookmark(list, { id: 'b2', page: 2, yRatio: 0.2, color: 'crimson', label: 'Exam trap' });
  list = addBookmark(list, { id: 'b3', page: 2, yRatio: 0.8, color: 'amber', label: 'Diagram' });
  list = addBookmark(list, { id: 'b4', page: 25, yRatio: 0.1, color: 'crimson', label: 'Summary' });

  // Sorted by (page, yRatio)
  assert.deepEqual(list.map((b) => b.id), ['b2', 'b3', 'b1', 'b4']);

  // Filtering
  assert.deepEqual(filterBookmarks(list, { color: 'crimson' }).map((b) => b.id), ['b2', 'b4']);
  assert.deepEqual(filterBookmarks(list, { query: 'theorem' }).map((b) => b.id), ['b1']);

  // Cyclic jump forward & backward
  assert.equal(nextBookmark(list, 2, 1)?.id, 'b1');
  assert.equal(nextBookmark(list, 25, 1)?.id, 'b2'); // wraps to first
  assert.equal(nextBookmark(list, 2, -1)?.id, 'b4'); // wraps to last
  assert.equal(nextBookmark(list, 10, 1, { color: 'crimson' })?.id, 'b4');
  assert.equal(nextBookmark(list, 25, 1, { color: 'crimson' })?.id, 'b2');

  // Toggle page bookmark adds then removes
  const added = togglePageBookmark(list, 7, { color: 'emerald', yRatio: 0.3, label: 'Proof' });
  assert.equal(added.added, true);
  assert.equal(added.bookmarks.length, 5);
  const removed = togglePageBookmark(added.bookmarks, 7, { color: 'emerald' });
  assert.equal(removed.added, false);
  assert.equal(removed.bookmarks.length, 4);

  // Remove by id and by matcher
  assert.equal(removeBookmark(list, 'b3').length, 3);
  assert.equal(removeBookmark(list, { page: 2, color: 'crimson' }).length, 3);
});

test('serializeBookmarks and deserializeBookmarks sanitize, sort, and survive corrupt input', () => {
  const messy = [
    { id: 'z', page: 8, yRatio: 1.9, color: 'unknown', label: '  Clipped  ' },
    { id: 'a', page: 1, yRatio: -0.4, color: 'violet', label: 'Start' },
    { id: 'bad', page: -3, yRatio: 0.5, color: 'amber' },
    null,
    'junk',
  ];
  const roundTripped = deserializeBookmarks(serializeBookmarks(messy));
  assert.equal(roundTripped.length, 2);
  assert.equal(roundTripped[0].id, 'a');
  assert.equal(roundTripped[0].yRatio, 0);
  assert.equal(roundTripped[0].color, 'violet');
  assert.equal(roundTripped[1].id, 'z');
  assert.equal(roundTripped[1].yRatio, 1);
  assert.equal(roundTripped[1].color, 'amber');
  assert.equal(roundTripped[1].label, 'Clipped');
  assert.deepEqual(deserializeBookmarks('{not-json'), []);
});

test('multi-device reading anchors persist offline, detect competing vs stale revisions, resolve stay/jump, and prune LRU', () => {
  const storage = memStorage();
  const localId = getOrCreateDeviceId(storage);
  assert.equal(getOrCreateDeviceId(storage), localId); // stable across calls

  // Offline resume save/read
  saveReadingAnchor({
    fingerprint: 'fp-doc-1',
    revision: 'rev-3',
    deviceId: localId,
    deviceName: 'Mac',
    page: 12,
    pageOffset: 0.35,
    scrollTop: 9400,
    scrollLeft: 0,
    zoom: 1.25,
    updatedAt: 100_000,
  }, storage);

  const resumed = readReadingAnchor('fp-doc-1', 'rev-3', localId, storage);
  assert.equal(resumed.page, 12);
  assert.equal(resumed.zoom, 1.25);
  assert.equal(resumed.scrollTop, 9400);

  // Merge competing remote device on same revision
  const localStore = readAnchorStore(storage);
  const merged = mergeRemoteAnchors(localStore, [
    {
      fingerprint: 'fp-doc-1',
      revision: 'rev-3',
      deviceId: 'dev-ipad-1',
      deviceName: 'iPad Pro',
      page: 28,
      pageOffset: 0.12,
      scrollTop: 22100,
      scrollLeft: 0,
      zoom: 'fit',
      updatedAt: 120_000,
    },
  ]);

  const conflict = detectAnchorConflict(merged, {
    fingerprint: 'fp-doc-1',
    revision: 'rev-3',
    localDeviceId: localId,
    thresholdPages: 1,
    thresholdMs: 5000,
  });
  assert.equal(conflict?.kind, 'competing-device');
  assert.equal(conflict?.remote.deviceName, 'iPad Pro');
  assert.equal(conflict?.pageDelta, 16);

  // Resolve with 'stay': records ack so it does not re-prompt until remote advances
  const stayed = resolveAnchorConflict(merged, conflict, 'stay', { localDeviceId: localId, now: 121_000 });
  assert.equal(stayed.adopted, null);
  assert.equal(detectAnchorConflict(stayed.store, {
    fingerprint: 'fp-doc-1',
    revision: 'rev-3',
    localDeviceId: localId,
  }), null);

  // Once remote advances, it prompts again
  const advanced = mergeRemoteAnchors(stayed.store, [
    {
      fingerprint: 'fp-doc-1',
      revision: 'rev-3',
      deviceId: 'dev-ipad-1',
      deviceName: 'iPad Pro',
      page: 35,
      pageOffset: 0.4,
      scrollTop: 28000,
      scrollLeft: 12,
      zoom: 1.5,
      updatedAt: 150_000,
    },
  ]);
  const conflict2 = detectAnchorConflict(advanced, {
    fingerprint: 'fp-doc-1',
    revision: 'rev-3',
    localDeviceId: localId,
  });
  assert.equal(conflict2?.kind, 'competing-device');
  assert.equal(conflict2?.remote.page, 35);

  // Resolve with 'jump': adopts remote position
  const jumped = resolveAnchorConflict(advanced, conflict2, 'jump', { localDeviceId: localId, deviceName: 'Mac', now: 151_000 });
  assert.equal(jumped.adopted?.page, 35);
  assert.equal(jumped.adopted?.zoom, 1.5);
  assert.equal(detectAnchorConflict(jumped.store, {
    fingerprint: 'fp-doc-1',
    revision: 'rev-3',
    localDeviceId: localId,
  }), null);

  // Revision mismatch detection (remote on stale revision rev-2 while local is on rev-4)
  const mismatchStore = mergeRemoteAnchors(readAnchorStore(memStorage()), [
    { fingerprint: 'fp-rev', revision: 'rev-4', deviceId: localId, deviceName: 'Mac', page: 5, updatedAt: 10_000 },
    { fingerprint: 'fp-rev', revision: 'rev-2', deviceId: 'dev-old', deviceName: 'Old iPad', page: 18, updatedAt: 25_000 },
  ]);
  const revConflict = detectAnchorConflict(mismatchStore, {
    fingerprint: 'fp-rev',
    revision: 'rev-4',
    localDeviceId: localId,
  });
  assert.equal(revConflict?.kind, 'revision-mismatch');
  assert.equal(revConflict?.remoteRevision, 'rev-2');

  // LRU pruning past 200 docs
  const lruStorage = memStorage();
  for (let i = 0; i < 205; i++) {
    saveReadingAnchor({
      fingerprint: `doc-${i}`,
      revision: '1',
      deviceId: localId,
      page: i % 50,
      updatedAt: 1000 + i,
    }, lruStorage);
  }
  const stored = JSON.parse(lruStorage.getItem(READING_ANCHORS_KEY));
  assert.equal(Object.keys(stored.docs).length, 200);
  assert.equal(stored.docs['doc-0'], undefined);
  assert.ok(stored.docs['doc-204']);
});

test('virtualized minimap computes O(1) windows over 10,000+ pages, projects ticks, and handles rotated tablets', () => {
  const t0 = performance.now();
  const winMid = computeMinimapWindow({
    totalPages: 10000,
    scrollRatio: 0.5,
    viewportHeight: 600,
    itemHeight: 30,
    overscan: 4,
  });
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 20, `expected O(1) window calc, took ${elapsedMs}ms`);
  assert.equal(winMid.totalHeight, 300000);
  assert.ok(winMid.visibleCount <= 35, `expected bounded DOM window, got ${winMid.visibleCount}`);
  assert.ok(winMid.startIndex > 4800 && winMid.endIndex < 5200);
  assert.equal(winMid.offsetTop, winMid.startIndex * 30);

  // Clamping at boundaries & empty doc
  const winStart = computeMinimapWindow({ totalPages: 10000, scrollRatio: -5, viewportHeight: 400, itemHeight: 40, overscan: 2 });
  assert.equal(winStart.startIndex, 0);
  const winEnd = computeMinimapWindow({ totalPages: 10000, scrollRatio: 99, viewportHeight: 400, itemHeight: 40, overscan: 2 });
  assert.equal(winEnd.endIndex, 9999);
  assert.equal(computeMinimapWindow({ totalPages: 0 }).visibleCount, 0);

  // Edge bookmark tick projection
  const bms = [
    { id: 't1', page: 0, yRatio: 0, color: 'amber', label: 'Cover' },
    { id: 't2', page: 5000, yRatio: 0, color: 'crimson', label: 'Mid' },
    { id: 't3', page: 9999, yRatio: 1, color: 'cobalt', label: 'End' },
  ];
  const ticksPortrait = minimapTickPositions(bms, 10000, 1000);
  assert.equal(ticksPortrait.length, 3);
  assert.equal(ticksPortrait[0].y, 0);
  assert.equal(ticksPortrait[1].y, 500);
  assert.equal(ticksPortrait[2].y, 1000);
  assert.equal(ticksPortrait[1].hex, BOOKMARK_COLORS.crimson.hex);

  // Rotated tablet swap: trackHeight shrinks from 1000 (portrait) to 600 (landscape)
  assert.equal(pageFromMinimapY(500, 1000, 10000), 5000);
  assert.equal(pageFromMinimapY(300, 600, 10000), 5000);
  assert.equal(pageFromMinimapY(-10, 600, 10000), 0);
  assert.equal(pageFromMinimapY(999, 600, 10000), 9999);
});

test('parseLinkTarget, ViewportSnapshotStack, focus lens, and Pencil spotlight restore exact viewport with rotated-tablet fallback', () => {
  assert.deepEqual(parseLinkTarget('#page=14'), {
    kind: 'internal-page',
    href: '#page=14',
    page: 14,
    pageIndex: 13,
    sameDoc: true,
  });

  const nc = parseLinkTarget('notecomplete:open?fp=abc123&name=Calculus&page=7', { fingerprint: 'abc123' });
  assert.equal(nc.kind, 'notecomplete');
  assert.equal(nc.page, 7);
  assert.equal(nc.pageIndex, 6);
  assert.equal(nc.sameDoc, true);

  const fl = parseLinkTarget('file:///home/user/notes.pdf#page=3', { path: '/home/user/notes.pdf' });
  assert.equal(fl.kind, 'file');
  assert.equal(fl.page, 3);
  assert.equal(fl.sameDoc, true);

  const ext = parseLinkTarget('https://example.org/docs#page=2');
  assert.equal(ext.kind, 'external');
  assert.equal(ext.host, 'example.org');
  assert.equal(ext.sameDoc, false);

  // Exact restore when viewport unchanged
  const snap = captureViewportState({
    page: 16,
    zoom: 1.4,
    scrollTop: 27095,
    scrollLeft: 140,
    pageOffset: 0.25,
    viewportWidth: 1024,
    viewportHeight: 768,
  });
  const stack = new ViewportSnapshotStack();
  stack.push(snap, 'link-preview');
  assert.equal(stack.size, 1);
  const popped = stack.dismiss('link-preview');
  assert.equal(stack.size, 0);

  const exact = restoreViewportScroll(popped, 15000, 1200, { viewportWidth: 1024, viewportHeight: 768 });
  assert.deepEqual(exact, { page: 16, zoom: 1.4, scrollTop: 27095, scrollLeft: 140 });

  // Rotated tablet fallback: 1024x768 -> 768x1024 uses pageOffset (0.25 * 1200 = 300)
  const rotated = restoreViewportScroll(popped, 15000, 1200, { viewportWidth: 768, viewportHeight: 1024 });
  assert.equal(rotated.page, 16);
  assert.equal(rotated.zoom, 1.4);
  assert.equal(rotated.scrollTop, 15300);

  // Focus lens state machine saves and restores exact viewport
  const lens = createFocusLensState();
  lens.enter(snap, { magnification: 2.0 });
  assert.equal(lens.getState().active, true);
  assert.equal(lens.getState().magnification, 2.0);
  lens.move(0.3, 0.7);
  const restoredFromLens = lens.dismiss();
  assert.equal(lens.getState().active, false);
  assert.deepEqual(restoredFromLens, snap);

  // Pencil spotlight state machine saves and restores exact viewport
  const spot = createSpotlightState();
  spot.enable(snap, { radius: 160, dimOpacity: 0.6 });
  spot.updatePointer({ x: 420, y: 310, active: true });
  assert.equal(spot.getState().pointerActive, true);
  spot.leavePointer();
  assert.equal(spot.getState().pointerActive, false);
  const restoredFromSpot = spot.dismiss();
  assert.equal(spot.getState().active, false);
  assert.deepEqual(restoredFromSpot, snap);
});

test('createNavigationTools coordinates link preview, focus lens, spotlight, bookmarks, and anchor conflicts cleanly', () => {
  const storage = memStorage();
  let vp = { page: 4, zoom: 1.2, scrollTop: 3200, scrollLeft: 45, pageOffset: 0.3, viewportWidth: 1000, viewportHeight: 700 };
  const restoredCalls = [];
  const zoomCalls = [];

  // Seed a remote competing anchor before opening
  const preStore = mergeRemoteAnchors(readAnchorStore(storage), [
    {
      fingerprint: 'fp-1',
      revision: 'rev-1',
      deviceId: 'remote-ipad',
      deviceName: 'iPad Air',
      page: 19,
      pageOffset: 0.2,
      scrollTop: 14200,
      scrollLeft: 0,
      zoom: 'fit',
      updatedAt: Date.now() + 20_000,
    },
  ]);
  writeAnchorStore(preStore, storage);

  const nav = createNavigationTools({
    storage,
    document: null,
    getViewportState: () => ({ ...vp }),
    restoreViewportState: (snap) => {
      restoredCalls.push(snap);
      vp = { ...vp, page: snap.page, zoom: snap.zoom, scrollTop: snap.scrollTop, scrollLeft: snap.scrollLeft };
    },
    setZoom: (z) => { zoomCalls.push(z); vp.zoom = z; },
    jumpToPage: (p) => { vp.page = p; },
    status: () => {},
  });

  const loaded = nav.load({ fingerprint: 'fp-1', revision: 'rev-1', pages: 50, title: 'Lecture' });
  assert.equal(loaded.conflict?.kind, 'competing-device');
  assert.equal(loaded.conflict?.remote.page, 19);

  // Stay keeps local position and clears conflict
  nav.applyConflictChoice('stay');
  assert.equal(nav.getActiveConflict(), null);

  // Ctrl+Shift+B toggles bookmark on current page
  assert.equal(nav.handleKeyDown({ ctrlKey: true, shiftKey: true, altKey: false, code: 'KeyB' }), true);
  assert.equal(nav.getBookmarks().length, 1);
  assert.equal(nav.getBookmarks()[0].page, 4);

  // Link preview + Escape restores exact viewport
  assert.equal(nav.showLinkPreview('#page=22'), true);
  vp.scrollTop = 9999;
  assert.equal(nav.handleKeyDown({ key: 'Escape' }), true);
  assert.equal(restoredCalls.at(-1).scrollTop, 3200);
  assert.equal(restoredCalls.at(-1).zoom, 1.2);

  // Focus lens + Escape restores exact zoom & scroll
  nav.toggleFocusLens(true);
  assert.ok(zoomCalls.at(-1) > 1.2);
  assert.equal(nav.handleKeyDown({ key: 'Escape' }), true);
  assert.equal(vp.zoom, 1.2);
  assert.equal(vp.scrollTop, 3200);

  // Pencil spotlight + Escape restores exact viewport
  nav.toggleSpotlight(true);
  assert.equal(nav.handleKeyDown({ key: 'Escape' }), true);
  assert.equal(vp.scrollTop, 3200);
});

test('HTML, CSS, and app.js wire Navigation & Reading Anchors cleanly', () => {
  const html = read('index.html');
  const css = read('style.css');
  const app = read('app.js');

  for (const id of [
    'navMinimapToggle',
    'navFocusLensToggle',
    'navSpotlightToggle',
    'navMinimapRail',
    'navMinimapTrack',
    'navMinimapTicks',
    'navAnchorBanner',
    'navLinkPreview',
    'navPinnedComparison',
    'navFocusLensOverlay',
    'navSpotlightOverlay',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html should define #${id}`);
  }

  for (const sel of [
    '.nav-minimap-rail',
    '.nav-edge-tick',
    '.nav-anchor-banner',
    '.nav-link-preview',
    '.nav-focus-lens-overlay',
    '.nav-spotlight-overlay',
  ]) {
    assert.ok(css.includes(sel), `style.css should style ${sel}`);
  }

  assert.ok(app.includes('createNavigationTools'), 'app.js should import and create navigationTools');
  assert.ok(app.includes('navigationTools?.load('), 'app.js should call navigationTools.load()');
  assert.ok(app.includes('navigationTools?.recordReadingAnchor('), 'app.js should record reading anchors in saveReadingPosition()');
  assert.ok(app.includes('navigationTools?.onPageChanged('), 'app.js should notify navigationTools on page change');
  assert.ok(app.includes('navigationTools?.onResize()'), 'app.js should notify navigationTools on resize');
  assert.ok(app.includes('navigationTools?.reset()'), 'app.js should reset navigationTools');
  assert.ok(app.includes('navigationTools?.handleKeyDown(e)'), 'app.js should delegate shortcuts to navigationTools');
});
