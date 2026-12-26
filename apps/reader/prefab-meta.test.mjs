import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { deflateSync } from 'node:zlib';
import { addClipChunk, readClipChunk, crc32, isPng } from './png-clip.js';
import {
  PREFAB_META_SCHEMA_VERSION,
  PNG_PREFAB_META_KEYWORD,
  DEFAULT_ANIMATION_OPTIONS,
  buildInterpreterBlock,
  normalizePrefabAnimation,
  isPrefabAnimated,
  wrapPrefabPayload,
  unwrapPrefabPayload,
  embedPrefabMetaInPng,
  extractPrefabMetaFromPng,
  embedPrefabMetaInSvg,
  extractPrefabMetaFromSvg,
  extractPrefabMetaFromDataUri,
  stripAnimationForStaticExport,
  stripAnimationFromDataUri,
  inspectMigrationPlan,
  migrateDocumentPrefabs,
} from './prefab-meta.js';

function makeChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE((crc32(out.subarray(4, 8 + data.length)) ^ 0xffffffff) >>> 0, 8 + data.length);
  return out;
}

function makeTinyPng(extraChunks = []) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(2 * (1 + 8), 0x42);
  raw[0] = 0;
  raw[9] = 0;
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      makeChunk('IHDR', ihdr),
      ...extraChunks,
      makeChunk('IDAT', deflateSync(raw)),
      makeChunk('IEND', Buffer.alloc(0)),
    ])
  );
}

function chunkTypes(png) {
  const out = [];
  for (let at = 8; at + 12 <= png.length; ) {
    const len = Buffer.from(png).readUInt32BE(at);
    out.push(Buffer.from(png.subarray(at + 4, at + 8)).toString('latin1'));
    at += 12 + len;
  }
  return out;
}

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><rect width="120" height="60" fill="#fff"/><text x="10" y="32">Hello</text></svg>';

// --- 1. Schema, Animation & Backward Compatibility ---

test('exports expected schema constants and default animation options', () => {
  assert.equal(PREFAB_META_SCHEMA_VERSION, 2);
  assert.equal(PNG_PREFAB_META_KEYWORD, 'notecomplete-prefab-meta');
  assert.deepEqual(DEFAULT_ANIMATION_OPTIONS, {
    enabled: false,
    fps: 30,
    loop: true,
    reducedMotionFallback: 'static',
  });
});

test('normalizePrefabAnimation & isPrefabAnimated keep legacy v1 static by default and honor reducedMotion', () => {
  const legacySpec = { type: 'timeline', title: 'World History' };
  assert.deepEqual(normalizePrefabAnimation(undefined), DEFAULT_ANIMATION_OPTIONS);
  assert.deepEqual(normalizePrefabAnimation(legacySpec), DEFAULT_ANIMATION_OPTIONS);
  assert.equal(isPrefabAnimated(legacySpec), false);

  const animatedSpec = {
    kind: 'algorithm',
    title: 'QuickSort',
    animation: { enabled: true, fps: 60, loop: false, reducedMotionFallback: 'static' },
  };
  assert.equal(isPrefabAnimated(animatedSpec), true);
  assert.equal(isPrefabAnimated(animatedSpec, { reducedMotion: false }), true);
  assert.equal(isPrefabAnimated(animatedSpec, { reducedMotion: true }), false);

  const nonStaticFallback = {
    kind: 'plot',
    animation: { enabled: true, fps: 24, reducedMotionFallback: 'none' },
  };
  assert.equal(isPrefabAnimated(nonStaticFallback, { reducedMotion: true }), true);

  // Shorthand boolean animated flag & fps clamping
  assert.equal(isPrefabAnimated({ type: 'chart', animated: true }), true);
  assert.equal(normalizePrefabAnimation({ enabled: true, fps: 999 }).fps, 120);
  assert.equal(normalizePrefabAnimation({ enabled: true, fps: -5 }).fps, 30);
});

test('buildInterpreterBlock describes capabilities and fallback instructions', () => {
  const staticBlock = buildInterpreterBlock({ type: 'uml', diagram: 'class' });
  assert.equal(staticBlock.schemaVersion, 2);
  assert.equal(staticBlock.format, 'notecomplete-prefab');
  assert.equal(staticBlock.kind, 'uml');
  assert.equal(staticBlock.minReaderVersion, '2.2.12');
  assert.equal(staticBlock.fallback, 'static-render');
  assert.deepEqual(staticBlock.capabilities, ['static-svg']);
  assert.match(staticBlock.instructions, /prefers-reduced-motion/i);

  const animBlock = buildInterpreterBlock({ kind: 'hanzi', animated: true });
  assert.equal(animBlock.kind, 'hanzi');
  assert.deepEqual(animBlock.capabilities, ['static-svg', 'animated-prefab']);
});

test('wrapPrefabPayload and unwrapPrefabPayload handle v1 and v2 without mutating original spec', () => {
  const original = { type: 'timeline', title: 'Ancient Rome', items: [{ year: -753 }] };
  const snapshot = JSON.stringify(original);

  const wrapped = wrapPrefabPayload(original, { animated: true });
  assert.equal(JSON.stringify(original), snapshot, 'original spec must not be mutated');
  assert.equal(wrapped.schemaVersion, 2);
  assert.deepEqual(wrapped.spec, original);
  assert.equal(wrapped.animation.enabled, true);
  assert.deepEqual(wrapped.interpreter.capabilities, ['static-svg', 'animated-prefab']);

  // Unwrapping legacy v1
  const fromLegacy = unwrapPrefabPayload(original);
  assert.equal(fromLegacy.schemaVersion, 1);
  assert.equal(fromLegacy.isLegacy, true);
  assert.deepEqual(fromLegacy.spec, original);
  assert.equal(fromLegacy.animation.enabled, false);
  assert.equal(fromLegacy.interpreter.kind, 'timeline');

  // Unwrapping v2 container
  const fromV2 = unwrapPrefabPayload(wrapped);
  assert.equal(fromV2.schemaVersion, 2);
  assert.equal(fromV2.isLegacy, false);
  assert.deepEqual(fromV2.spec, original);
  assert.equal(fromV2.animation.enabled, true);
  assert.deepEqual(fromV2.interpreter, wrapped.interpreter);

  // Re-wrapping v2 should not double-wrap spec
  const rewrapped = wrapPrefabPayload(wrapped, { animation: { enabled: false, fps: 15 } });
  assert.deepEqual(rewrapped.spec, original);
  assert.equal(rewrapped.animation.enabled, false);
  assert.equal(rewrapped.animation.fps, 15);

  // Invalid inputs
  assert.equal(unwrapPrefabPayload(null), null);
  assert.equal(unwrapPrefabPayload('not json'), null);
  assert.equal(unwrapPrefabPayload([1, 2, 3]), null);
});

// --- 2. PNG iTXt Embedding & Extraction ---

test('PNG iTXt round-trip preserves UTF-8/CJK, existing chunks, and png-clip coexistence', async () => {
  const clipSample = {
    at: 42,
    lines: [{ points: [[0, 0], [10, 10]] }],
    images: [],
  };
  const textChunk = makeChunk('tEXt', Buffer.from('Software\0NoteComplete'));
  const pngWithClip = await addClipChunk(makeTinyPng([textChunk]), clipSample);

  const payload = wrapPrefabPayload(
    { kind: 'hanzi-stroke', title: '汉字笔画 · Ñandú ✓ — プロセス' },
    { animation: { enabled: true, fps: 24, loop: true } }
  );

  const embedded = embedPrefabMetaInPng(pngWithClip, payload);
  assert.ok(embedded instanceof Uint8Array);
  assert.ok(isPng(embedded));
  const types = chunkTypes(embedded);
  assert.equal(types[0], 'IHDR');
  assert.equal(types[types.length - 1], 'IEND');
  assert.ok(types.includes('tEXt'), 'unrelated tEXt chunk preserved');
  assert.equal(types.filter((t) => t === 'iTXt').length, 2, 'both NoteComplete clip and prefab-meta iTXt chunks coexist');

  // Both chunks read back cleanly!
  assert.deepEqual(await readClipChunk(embedded), clipSample);
  const extracted = extractPrefabMetaFromPng(embedded);
  assert.deepEqual(extracted, payload);
  assert.equal(extracted.spec.title, '汉字笔画 · Ñandú ✓ — プロセス');
});

test('PNG iTXt replaces prior prefab-meta chunk and rejects invalid/damaged PNGs', () => {
  const basePng = makeTinyPng();
  const first = embedPrefabMetaInPng(basePng, { kind: 'plot', title: 'First' });
  const second = embedPrefabMetaInPng(first, wrapPrefabPayload({ kind: 'plot', title: 'Second' }, { animated: true }));

  assert.equal(chunkTypes(second).filter((t) => t === 'iTXt').length, 1);
  const extracted = extractPrefabMetaFromPng(second);
  assert.equal(extracted.spec.title, 'Second');
  assert.equal(extracted.animation.enabled, true);

  // Corrupt one byte inside the iTXt payload -> CRC check must reject it
  const corrupted = new Uint8Array(second);
  const idx = Buffer.from(corrupted).indexOf(PNG_PREFAB_META_KEYWORD);
  corrupted[idx + PNG_PREFAB_META_KEYWORD.length + 10] ^= 0xff;
  assert.equal(extractPrefabMetaFromPng(corrupted), null);

  // Non-PNG / missing chunk
  assert.equal(embedPrefabMetaInPng(new Uint8Array([1, 2, 3, 4]), { kind: 'plot' }), null);
  assert.equal(extractPrefabMetaFromPng(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), null);
  assert.equal(extractPrefabMetaFromPng(basePng), null);
  assert.equal(extractPrefabMetaFromPng(null), null);
});

// --- 3. SVG <metadata> & Data URI Embedding / Extraction ---

test('SVG <metadata> round-trip escapes XML safely, preserves markup, and replaces on update', () => {
  const svgWithOtherMeta =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><metadata id="author">Alice</metadata><circle cx="25" cy="25" r="20"/></svg>';
  const payload = wrapPrefabPayload(
    { kind: 'truth-table', expr: 'A & B < C > D </metadata>', title: '逻辑表' },
    { animated: true }
  );

  const embedded = embedPrefabMetaInSvg(svgWithOtherMeta, payload);
  assert.ok(embedded.includes('<metadata id="author">Alice</metadata>'));
  assert.ok(embedded.includes('<circle cx="25" cy="25" r="20"/>'));
  assert.ok(embedded.includes('data-nc-prefab-meta="2"'));

  const extracted = extractPrefabMetaFromSvg(embedded);
  assert.deepEqual(extracted, payload);
  assert.equal(extracted.spec.expr, 'A & B < C > D </metadata>');

  // Replacing existing metadata block should not duplicate it
  const updated = embedPrefabMetaInSvg(embedded, wrapPrefabPayload({ kind: 'truth-table', title: 'Updated' }));
  assert.equal((updated.match(/data-nc-prefab-meta=/g) || []).length, 1);
  assert.equal(extractPrefabMetaFromSvg(updated).spec.title, 'Updated');

  // Invalid SVG
  assert.equal(embedPrefabMetaInSvg('<div>not svg</div>', payload), null);
  assert.equal(extractPrefabMetaFromSvg(SAMPLE_SVG), null);
});

test('extractPrefabMetaFromDataUri reads svg+xml (utf8 & base64) and png;base64 URIs', () => {
  const payload = wrapPrefabPayload({ kind: 'chart', title: '売上チャート' }, { animated: true });

  const svgWithMeta = embedPrefabMetaInSvg(SAMPLE_SVG, payload);
  const svgUtf8Uri = `data:image/svg+xml;utf8,${encodeURIComponent(svgWithMeta)}`;
  const svgBase64Uri = `data:image/svg+xml;base64,${Buffer.from(svgWithMeta, 'utf8').toString('base64')}`;

  const pngWithMeta = embedPrefabMetaInPng(makeTinyPng(), payload);
  const pngBase64Uri = `data:image/png;base64,${Buffer.from(pngWithMeta).toString('base64')}`;

  assert.deepEqual(extractPrefabMetaFromDataUri(svgUtf8Uri), payload);
  assert.deepEqual(extractPrefabMetaFromDataUri(svgBase64Uri), payload);
  assert.deepEqual(extractPrefabMetaFromDataUri(pngBase64Uri), payload);

  // Unsupported / missing
  assert.equal(extractPrefabMetaFromDataUri('data:text/plain;base64,SGVsbG8='), null);
  assert.equal(extractPrefabMetaFromDataUri(`data:image/svg+xml;utf8,${encodeURIComponent(SAMPLE_SVG)}`), null);
  assert.equal(extractPrefabMetaFromDataUri('https://example.com/image.png'), null);
});

// --- 4. Document Migration Engine ---

test('inspectMigrationPlan classifies mixed legacy, current, and unsupported items accurately', () => {
  const v2Payload = wrapPrefabPayload({ kind: 'uml', diagram: 'sequence' }, { animated: true });
  const pngUri = `data:image/png;base64,${Buffer.from(makeTinyPng()).toString('base64')}`;

  const entries = [
    { id: 'p1', page: 0, kind: 'timeline', spec: { type: 'timeline', title: 'Legacy Obj' }, svg: SAMPLE_SVG },
    { id: 'p2', page: 1, kind: 'chart', spec: JSON.stringify({ type: 'chart', title: 'Legacy JSON', animated: true }), dataUri: pngUri },
    { id: 'p3', page: 2, kind: 'uml', spec: v2Payload },
    { id: 'p4', page: 3, kind: 'broken', spec: '{invalid-json' },
    { id: 'p5', page: 4, spec: {} },
  ];

  const plan = inspectMigrationPlan(entries);
  assert.equal(plan.total, 5);
  assert.equal(plan.legacyCount, 2);
  assert.equal(plan.currentCount, 1);
  assert.equal(plan.unsupportedCount, 2);

  assert.deepEqual(plan.items[0], {
    id: 'p1',
    page: 0,
    kind: 'timeline',
    status: 'legacy',
    willAddInterpreter: true,
    animated: false,
  });
  assert.deepEqual(plan.items[1], {
    id: 'p2',
    page: 1,
    kind: 'chart',
    status: 'legacy',
    willAddInterpreter: true,
    animated: true,
  });
  assert.deepEqual(plan.items[2], {
    id: 'p3',
    page: 2,
    kind: 'uml',
    status: 'current',
    willAddInterpreter: false,
    animated: true,
  });
  assert.equal(plan.items[3].status, 'unsupported');
  assert.equal(plan.items[3].willAddInterpreter, false);
  assert.equal(plan.items[4].status, 'unsupported');
});

test('migrateDocumentPrefabs upgrades legacy items non-destructively, re-embeds media, is idempotent, and preserves backups', () => {
  const originalPng = makeTinyPng();
  const originalSvgUri = `data:image/svg+xml;base64,${Buffer.from(SAMPLE_SVG, 'utf8').toString('base64')}`;
  const alreadyV2 = wrapPrefabPayload({ kind: 'uml', diagram: 'class' });

  const entries = [
    {
      id: 'legacy-png-svg',
      page: 0,
      kind: 'process-state',
      spec: { kind: 'process-state', title: 'OS Scheduler' },
      pngBytes: originalPng,
      svg: SAMPLE_SVG,
      dataUri: originalSvgUri,
    },
    {
      id: 'legacy-explicit-static',
      page: 1,
      spec: { type: 'table', animated: false },
    },
    {
      id: 'already-current',
      page: 2,
      spec: alreadyV2,
    },
    {
      id: 'malformed',
      page: 3,
      spec: '<<<not-json>>>',
    },
  ];

  const originalSpecSnapshot = JSON.stringify(entries[0].spec);
  const result = migrateDocumentPrefabs(entries, { defaultAnimated: true, preserveBackup: true });

  // Input not mutated
  assert.equal(JSON.stringify(entries[0].spec), originalSpecSnapshot);
  assert.equal(extractPrefabMetaFromPng(originalPng), null);

  assert.equal(result.migratedCount, 2);
  assert.equal(result.skippedCount, 2);
  assert.equal(result.items.length, 4);
  assert.equal(result.backups.length, 2);

  // Item 0 upgraded with defaultAnimated: true and re-embedded into pngBytes, svg, dataUri
  const m0 = result.items[0];
  assert.equal(m0.spec.schemaVersion, 2);
  assert.equal(m0.spec.animation.enabled, true);
  assert.deepEqual(m0.spec.interpreter.capabilities, ['static-svg', 'animated-prefab']);
  assert.deepEqual(extractPrefabMetaFromPng(m0.pngBytes), m0.spec);
  assert.deepEqual(extractPrefabMetaFromSvg(m0.svg), m0.spec);
  assert.deepEqual(extractPrefabMetaFromDataUri(m0.dataUri), m0.spec);

  // Item 1 preserved its explicit animated: false despite defaultAnimated: true
  const m1 = result.items[1];
  assert.equal(m1.spec.schemaVersion, 2);
  assert.equal(m1.spec.animation.enabled, false);

  // Item 2 & 3 untouched
  assert.equal(result.items[2], entries[2]);
  assert.equal(result.items[3], entries[3]);

  // Backup rollback integrity (isolated deep clones)
  assert.equal(result.backups[0].id, 'legacy-png-svg');
  assert.deepEqual(result.backups[0].snapshot.spec, { kind: 'process-state', title: 'OS Scheduler' });
  assert.equal(extractPrefabMetaFromPng(result.backups[0].snapshot.pngBytes), null);
  assert.notEqual(result.backups[0].snapshot.pngBytes, m0.pngBytes);

  // Idempotency on second run
  const secondRun = migrateDocumentPrefabs(result.items, { defaultAnimated: false, preserveBackup: true });
  assert.equal(secondRun.migratedCount, 0);
  assert.equal(secondRun.skippedCount, 4);
  assert.equal(secondRun.backups.length, 0);

  const postPlan = inspectMigrationPlan(result.items);
  assert.equal(postPlan.legacyCount, 0);
  assert.equal(postPlan.currentCount, 3);
  assert.equal(postPlan.unsupportedCount, 1);

  // preserveBackup: false omits backups
  const noBackup = migrateDocumentPrefabs([entries[0]], { defaultAnimated: false, preserveBackup: false });
  assert.equal(noBackup.migratedCount, 1);
  assert.deepEqual(noBackup.backups, []);
  assert.equal(noBackup.items[0].spec.animation.enabled, false);
});

// --- 5. Static Export Fidelity (.noteful & PDF) ---

test('stripAnimationForStaticExport removes SMIL and CSS animations while keeping static graphics and v2 metadata intact', () => {
  const payload = wrapPrefabPayload(
    { kind: 'algorithm', title: 'Animated MergeSort' },
    { animation: { enabled: true, fps: 30, loop: true } }
  );
  const animatedSvg = embedPrefabMetaInSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" data-nc-animated="true">` +
      `<style>@keyframes pulse { 0% { opacity: 0.4; } 100% { opacity: 1; } } .bar { fill: #2563eb; animation: pulse 1.2s infinite; }</style>` +
      `<rect class="bar" x="10" y="10" width="80" height="40" style="stroke:#111; animation-name: pulse; animation-duration: 1s;">` +
      `<animate attributeName="opacity" values="0.5;1;0.5" dur="1s" repeatCount="indefinite"/>` +
      `<animateTransform attributeName="transform" type="scale" from="1" to="1.1" dur="1s"></animateTransform>` +
      `<set attributeName="fill" to="#f00" begin="0.5s"/>` +
      `</rect>` +
      `<text x="50" y="34">Static Label</text>` +
      `</svg>`,
    payload
  );

  const staticSvg = stripAnimationForStaticExport(animatedSvg);
  assert.ok(!/<animate\b|<animateTransform\b|<animateMotion\b|<set\b/i.test(staticSvg), 'SMIL animation tags stripped');
  assert.ok(!/@keyframes/i.test(staticSvg), '@keyframes stripped');
  assert.ok(!/animation\s*:|animation-name\s*:|animation-duration\s*:/i.test(staticSvg), 'CSS animation properties stripped');
  assert.ok(!/data-nc-animated=/i.test(staticSvg), 'animated marker attribute stripped');
  assert.ok(staticSvg.includes('fill: #2563eb') && staticSvg.includes('stroke:#111'), 'non-animation styles preserved');
  assert.ok(staticSvg.includes('Static Label') && staticSvg.includes('<rect'), 'static graphics preserved');
  assert.deepEqual(extractPrefabMetaFromSvg(staticSvg), payload, 'v2 <metadata> preserved verbatim');

  // Data URI static export (utf8 & base64) + PNG iTXt coexistence
  const utf8Uri = `data:image/svg+xml;utf8,${encodeURIComponent(animatedSvg)}`;
  const staticUtf8Uri = stripAnimationFromDataUri(utf8Uri);
  assert.ok(!decodeURIComponent(staticUtf8Uri).includes('<animate'), 'utf8 SVG data URI stripped');
  assert.deepEqual(extractPrefabMetaFromDataUri(staticUtf8Uri), payload, 'utf8 data URI keeps v2 metadata');

  const b64Uri = `data:image/svg+xml;base64,${Buffer.from(animatedSvg, 'utf8').toString('base64')}`;
  const staticB64Uri = stripAnimationFromDataUri(b64Uri);
  const decodedB64 = Buffer.from(staticB64Uri.split(',')[1], 'base64').toString('utf8');
  assert.ok(!decodedB64.includes('@keyframes') && !decodedB64.includes('<animate'), 'base64 SVG data URI stripped');
  assert.deepEqual(extractPrefabMetaFromDataUri(staticB64Uri), payload, 'base64 data URI keeps v2 metadata');

  const staticPng = embedPrefabMetaInPng(makeTinyPng(), payload);
  assert.deepEqual(extractPrefabMetaFromPng(staticPng), payload, 'static PNG keeps v2 iTXt metadata for .noteful/PDF');
});
