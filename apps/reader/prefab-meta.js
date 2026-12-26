/**
 * Self-describing prefab metadata, animation settings, PNG iTXt / SVG <metadata>
 * interpreter blocks, and non-destructive document migration engine.
 *
 * Zero external dependencies — works in both browser and Node.js.
 */

import { normalizeParams, extractSpecParams } from './prefab-params.js';

export const PREFAB_META_SCHEMA_VERSION = 2;
export const PNG_PREFAB_META_KEYWORD = 'notecomplete-prefab-meta';
export const DEFAULT_ANIMATION_OPTIONS = Object.freeze({
  enabled: false,
  fps: 30,
  loop: true,
  reducedMotionFallback: 'static',
});

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PREFAB_META_FORMAT = 'notecomplete-prefab';
const DEFAULT_MIN_READER_VERSION = '2.2.12';
const DEFAULT_INTERPRETER_INSTRUCTIONS =
  'Render static PNG/SVG fallback if animated-prefab capability is unavailable; honor prefers-reduced-motion.';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let crcTable = null;
function crc32(bytes, crc = 0xffffffff) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return crc;
}
const finishCrc = (crc) => (crc ^ 0xffffffff) >>> 0;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Uint8Array);
}

function cloneValue(value) {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback for non-cloneable values
    }
  }
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

function isPngBytes(bytes) {
  return bytes instanceof Uint8Array && bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}

function parsePngChunks(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  for (let at = 8; at + 12 <= bytes.length; ) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > bytes.length) break;
    const typeAndData = bytes.subarray(at + 4, at + 8 + length);
    const type = decoder.decode(typeAndData.subarray(0, 4));
    const expectedCrc = view.getUint32(at + 8 + length);
    const crcOk = finishCrc(crc32(typeAndData)) === expectedCrc;
    out.push({ type, start: at, end, data: typeAndData.subarray(4), crcOk });
    if (type === 'IEND') break;
    at = end;
  }
  return out;
}

function makePngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(encoder.encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, finishCrc(crc32(out.subarray(4, 8 + data.length))));
  return out;
}

function isPrefabMetaChunk(chunk) {
  if (chunk.type !== 'iTXt') return false;
  const prefixLen = PNG_PREFAB_META_KEYWORD.length + 1;
  if (chunk.data.length < prefixLen) return false;
  return decoder.decode(chunk.data.subarray(0, prefixLen)) === `${PNG_PREFAB_META_KEYWORD}\0`;
}

function encodeBase64(bytes) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function decodeBase64(b64) {
  const clean = String(b64).replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(clean, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeXml(str) {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}

function hasExplicitAnimation(raw) {
  if (!isPlainObject(raw)) return false;
  return raw.animation !== undefined || raw.animated !== undefined;
}

function isV2Container(raw) {
  return (
    isPlainObject(raw) &&
    raw.schemaVersion === PREFAB_META_SCHEMA_VERSION &&
    isPlainObject(raw.spec)
  );
}

function hasValidInterpreter(raw) {
  return (
    isPlainObject(raw?.interpreter) &&
    raw.interpreter.schemaVersion === PREFAB_META_SCHEMA_VERSION &&
    raw.interpreter.format === PREFAB_META_FORMAT &&
    typeof raw.interpreter.instructions === 'string' &&
    raw.interpreter.instructions.length > 0
  );
}

function parseMaybeJson(raw) {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  return raw;
}

/**
 * Normalize animation settings into a canonical object, defaulting to static
 * (enabled: false) for backward compatibility with legacy v1 documents.
 */
export function normalizePrefabAnimation(raw) {
  if (typeof raw === 'boolean') {
    return { ...DEFAULT_ANIMATION_OPTIONS, enabled: raw };
  }
  if (!isPlainObject(raw)) {
    return { ...DEFAULT_ANIMATION_OPTIONS };
  }

  let src = raw;
  if (!('enabled' in raw)) {
    if (raw.animation !== undefined) {
      return normalizePrefabAnimation(raw.animation);
    }
    if (raw.animated !== undefined) {
      return { ...DEFAULT_ANIMATION_OPTIONS, enabled: Boolean(raw.animated) };
    }
    if (isPlainObject(raw.spec) && hasExplicitAnimation(raw.spec)) {
      return normalizePrefabAnimation(raw.spec);
    }
  }

  const fpsNum = Number(src.fps);
  const fps =
    Number.isFinite(fpsNum) && fpsNum > 0
      ? Math.min(120, Math.max(1, Math.round(fpsNum)))
      : DEFAULT_ANIMATION_OPTIONS.fps;

  const loop = typeof src.loop === 'boolean' ? src.loop : DEFAULT_ANIMATION_OPTIONS.loop;

  const fallback =
    typeof src.reducedMotionFallback === 'string' && src.reducedMotionFallback.trim()
      ? src.reducedMotionFallback.trim()
      : DEFAULT_ANIMATION_OPTIONS.reducedMotionFallback;

  return {
    enabled: Boolean(src.enabled),
    fps,
    loop,
    reducedMotionFallback: fallback,
  };
}

/**
 * Check whether a prefab spec or v2 container should animate under the given
 * motion preference. Legacy v1 specs default to false; reducedMotion honors
 * reducedMotionFallback === 'static'.
 */
export function isPrefabAnimated(spec, { reducedMotion = false } = {}) {
  if (spec == null) return false;
  const parsed = parseMaybeJson(spec);
  if (!isPlainObject(parsed)) return false;

  const anim = normalizePrefabAnimation(parsed);
  if (!anim.enabled) return false;
  if (reducedMotion && anim.reducedMotionFallback === 'static') return false;
  return true;
}

/**
 * Build a compact, self-describing interpreter instruction block for a prefab.
 */
export function buildInterpreterBlock(spec, opts = {}) {
  const innerSpec = isV2Container(spec) ? spec.spec : isPlainObject(spec) ? spec : {};
  const animation =
    opts.animation !== undefined
      ? normalizePrefabAnimation(opts.animation)
      : opts.animated !== undefined
        ? normalizePrefabAnimation(Boolean(opts.animated))
        : normalizePrefabAnimation(isPlainObject(spec) ? spec : innerSpec);

  const capabilities = ['static-svg'];
  if (animation.enabled) capabilities.push('animated-prefab');
  const interactiveParams =
    opts.params !== undefined
      ? normalizeParams(opts.params)
      : extractSpecParams(isPlainObject(spec) && Array.isArray(spec.params) ? spec : innerSpec);
  if (interactiveParams.length > 0) capabilities.push('interactive-params');
  if (Array.isArray(opts.capabilities)) {
    for (const cap of opts.capabilities) {
      if (typeof cap === 'string' && cap && !capabilities.includes(cap)) {
        capabilities.push(cap);
      }
    }
  }

  return {
    schemaVersion: PREFAB_META_SCHEMA_VERSION,
    format: PREFAB_META_FORMAT,
    kind: innerSpec.kind || innerSpec.type || 'unknown',
    minReaderVersion: opts.minReaderVersion || DEFAULT_MIN_READER_VERSION,
    fallback: opts.fallback || 'static-render',
    capabilities,
    instructions: opts.instructions || DEFAULT_INTERPRETER_INSTRUCTIONS,
  };
}

/**
 * Wrap any legacy v1 prefab spec (or existing v2 container) into a v2
 * self-describing payload without mutating the original input.
 */
export function wrapPrefabPayload(spec, opts = {}) {
  const parsed = parseMaybeJson(spec);
  if (!isPlainObject(parsed)) {
    throw new TypeError('wrapPrefabPayload expects a prefab spec object or JSON string.');
  }

  const alreadyV2 = isV2Container(parsed);
  const innerSpec = cloneValue(alreadyV2 ? parsed.spec : parsed);

  let animationInput;
  if (opts.animation !== undefined) {
    animationInput = opts.animation;
  } else if (opts.animated !== undefined) {
    animationInput = Boolean(opts.animated);
  } else if (alreadyV2 && parsed.animation !== undefined) {
    animationInput = parsed.animation;
  } else if (hasExplicitAnimation(innerSpec)) {
    animationInput = innerSpec;
  } else {
    animationInput = DEFAULT_ANIMATION_OPTIONS;
  }

  const animation = normalizePrefabAnimation(animationInput);
  const resolvedParams =
    opts.params !== undefined
      ? normalizeParams(opts.params)
      : alreadyV2 && Array.isArray(parsed.params)
        ? normalizeParams(parsed.params)
        : extractSpecParams(innerSpec);
  const interpreter = buildInterpreterBlock(innerSpec, { ...opts, animation, params: resolvedParams });

  return {
    schemaVersion: PREFAB_META_SCHEMA_VERSION,
    spec: innerSpec,
    animation,
    ...(resolvedParams.length ? { params: resolvedParams } : {}),
    interpreter,
  };
}

/**
 * Seamlessly read both legacy v1 prefab specs and v2 self-describing containers.
 * Returns null if raw is not a valid prefab object/JSON.
 */
export function unwrapPrefabPayload(raw) {
  const parsed = parseMaybeJson(raw);
  if (!isPlainObject(parsed)) return null;

  if (isV2Container(parsed)) {
    const spec = cloneValue(parsed.spec);
    const animation = normalizePrefabAnimation(
      parsed.animation !== undefined ? parsed.animation : spec
    );
    const params = Array.isArray(parsed.params)
      ? normalizeParams(parsed.params)
      : extractSpecParams(spec);
    const baseInterpreter = buildInterpreterBlock(spec, { animation, params });
    const interpreter = isPlainObject(parsed.interpreter)
      ? { ...baseInterpreter, ...cloneValue(parsed.interpreter) }
      : baseInterpreter;
    return {
      schemaVersion: PREFAB_META_SCHEMA_VERSION,
      isLegacy: false,
      spec,
      animation,
      ...(params.length ? { params } : {}),
      interpreter,
    };
  }

  const spec = cloneValue(parsed);
  const animation = normalizePrefabAnimation(spec);
  const params = extractSpecParams(spec);
  const interpreter = buildInterpreterBlock(spec, { animation, params });
  return {
    schemaVersion: 1,
    isLegacy: true,
    spec,
    animation,
    ...(params.length ? { params } : {}),
    interpreter,
  };
}

function normalizePayloadForEmbedding(payload) {
  const parsed = parseMaybeJson(payload);
  if (!isPlainObject(parsed)) return null;
  if (isV2Container(parsed) && hasValidInterpreter(parsed)) {
    const params = Array.isArray(parsed.params)
      ? normalizeParams(parsed.params)
      : extractSpecParams(parsed.spec);
    return {
      schemaVersion: PREFAB_META_SCHEMA_VERSION,
      spec: cloneValue(parsed.spec),
      animation: normalizePrefabAnimation(parsed.animation ?? parsed.spec),
      ...(params.length ? { params } : {}),
      interpreter: cloneValue(parsed.interpreter),
    };
  }
  return wrapPrefabPayload(parsed);
}

/**
 * Embed a self-describing prefab metadata payload into a PNG's iTXt chunk
 * (keyword: 'notecomplete-prefab-meta'), preserving all unrelated chunks
 * (including png-clip.js's clip chunk), replacing any prior prefab-meta chunk,
 * and inserting immediately before IEND with an IEEE CRC32.
 * Returns null if pngBytes is not a valid PNG or payload is invalid.
 */
export function embedPrefabMetaInPng(pngBytes, payload) {
  const bytes = toUint8Array(pngBytes);
  if (!isPngBytes(bytes)) return null;

  const list = parsePngChunks(bytes);
  const iend = list.find((c) => c.type === 'IEND');
  if (!iend) return null;

  const normalized = normalizePayloadForEmbedding(payload);
  if (!normalized) return null;

  const jsonBytes = encoder.encode(JSON.stringify(normalized));
  // iTXt: keyword + \0 + compFlag(0) + compMethod(0) + langTag("") + \0 + translatedKw("") + \0 + text
  const header = encoder.encode(`${PNG_PREFAB_META_KEYWORD}\0\0\0\0\0`);
  const chunkData = new Uint8Array(header.length + jsonBytes.length);
  chunkData.set(header, 0);
  chunkData.set(jsonBytes, header.length);

  const parts = [bytes.subarray(0, 8)];
  for (const c of list) {
    if (c !== iend && !isPrefabMetaChunk(c)) {
      parts.push(bytes.subarray(c.start, c.end));
    }
  }
  parts.push(makePngChunk('iTXt', chunkData), bytes.subarray(iend.start, iend.end));

  const totalLen = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/**
 * Extract the self-describing prefab metadata payload from a PNG's iTXt chunk.
 * Returns null on non-PNG input, missing chunk, damaged CRC, or invalid JSON.
 */
export function extractPrefabMetaFromPng(pngBytes) {
  try {
    const bytes = toUint8Array(pngBytes);
    if (!isPngBytes(bytes)) return null;

    for (const c of parsePngChunks(bytes)) {
      if (!c.crcOk || !isPrefabMetaChunk(c)) continue;
      const d = c.data;
      const k = PNG_PREFAB_META_KEYWORD.length + 1;
      if (d.length < k + 4) continue;
      const compressionFlag = d[k];
      if (compressionFlag !== 0) continue;
      // Skip compressionMethod (k + 1), languageTag (null-terminated), translatedKeyword (null-terminated)
      let at = k + 2;
      const langEnd = d.indexOf(0, at);
      if (langEnd === -1) continue;
      at = langEnd + 1;
      const transEnd = d.indexOf(0, at);
      if (transEnd === -1) continue;
      at = transEnd + 1;

      const text = decoder.decode(d.subarray(at));
      const parsed = JSON.parse(text);
      if (isPlainObject(parsed)) return parsed;
    }
  } catch {
    // Ignore malformed PNG or JSON
  }
  return null;
}

const SVG_META_TAG_RE = /<metadata\b[^>]*\bdata-nc-prefab-meta=(?:"[^"]*"|'[^']*')[^>]*>[\s\S]*?<\/metadata>/i;
const SVG_META_CAPTURE_RE = /<metadata\b[^>]*\bdata-nc-prefab-meta=(?:"[^"]*"|'[^']*')[^>]*>([\s\S]*?)<\/metadata>/i;
const SVG_OPEN_TAG_RE = /<svg\b[^>]*>/i;

/**
 * Embed or replace a <metadata data-nc-prefab-meta="2">...</metadata> block
 * inside an SVG string without corrupting standard SVG markup.
 * Returns null if svgString is not a valid SVG or payload is invalid.
 */
export function embedPrefabMetaInSvg(svgString, payload) {
  if (typeof svgString !== 'string' || !SVG_OPEN_TAG_RE.test(svgString) || !/<\/svg\s*>/i.test(svgString)) {
    return null;
  }
  const normalized = normalizePayloadForEmbedding(payload);
  if (!normalized) return null;

  const block = `<metadata data-nc-prefab-meta="${PREFAB_META_SCHEMA_VERSION}">${escapeXml(JSON.stringify(normalized))}</metadata>`;

  if (SVG_META_TAG_RE.test(svgString)) {
    return svgString.replace(SVG_META_TAG_RE, () => block);
  }
  return svgString.replace(SVG_OPEN_TAG_RE, (openTag) => `${openTag}${block}`);
}

/**
 * Extract the self-describing prefab metadata payload from an SVG string's
 * <metadata data-nc-prefab-meta="..."> block. Returns null if missing or invalid.
 */
export function extractPrefabMetaFromSvg(svgString) {
  if (typeof svgString !== 'string') return null;
  const match = SVG_META_CAPTURE_RE.exec(svgString);
  if (!match) return null;
  try {
    const parsed = JSON.parse(unescapeXml(match[1].trim()));
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function stripKeyframesFromCss(css) {
  let out = '';
  const src = String(css || '');
  const re = /@(?:-[a-z]+-)?keyframes\b/gi;
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    out += src.slice(last, m.index);
    const open = src.indexOf('{', re.lastIndex);
    if (open === -1) {
      last = src.length;
      break;
    }
    let depth = 0;
    let i = open;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') {
        depth--;
        if (depth === 0) {
          i++;
          break;
        }
      }
    }
    last = i;
    re.lastIndex = i;
  }
  out += src.slice(last);
  return out;
}

function stripAnimationDeclsFromCss(css) {
  return String(css || '').replace(/(?:^|[;\s{])(?:-[a-z]+-)?animation(?:-[a-z-]+)?\s*:[^;{}]*;?/gi, (match) => {
    const first = match[0];
    return first === '{' || first === ';' ? first : '';
  });
}

/**
 * Strip SMIL animation elements (<animate>, <animateTransform>, <animateMotion>, <set>)
 * and CSS @keyframes / animation declarations from an SVG string so static exports
 * (.noteful, PDF, Office) always render a crisp static frame while keeping all
 * static graphics and <metadata data-nc-prefab-meta="..."> intact.
 */
export function stripAnimationForStaticExport(svgString) {
  if (typeof svgString !== 'string') return svgString;
  if (!SVG_OPEN_TAG_RE.test(svgString)) return svgString;

  // Protect <metadata data-nc-prefab-meta="..."> blocks from any regex rewrites.
  const savedMeta = [];
  let out = svgString.replace(new RegExp(SVG_META_TAG_RE.source, 'gi'), (block) => {
    const token = `__NC_PREFAB_META_${savedMeta.length}__`;
    savedMeta.push(block);
    return token;
  });

  // Remove SMIL animation elements (paired and self-closing).
  const smilTags = ['animate', 'animateTransform', 'animateMotion', 'set'];
  for (const tag of smilTags) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*\\/>`, 'gi'), '');
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '');
  }

  // Strip @keyframes and animation CSS declarations inside <style> blocks.
  out = out.replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (_full, attrs, css) => {
    const cleaned = stripAnimationDeclsFromCss(stripKeyframesFromCss(css)).trim();
    return cleaned ? `<style${attrs}>${cleaned}</style>` : '';
  });

  // Strip inline animation CSS declarations from style="..." attributes.
  out = out.replace(/\sstyle=(["'])([\s\S]*?)\1/gi, (_full, quote, styleVal) => {
    const cleaned = stripAnimationDeclsFromCss(styleVal)
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
      .join(';');
    return cleaned ? ` style=${quote}${cleaned}${quote}` : '';
  });

  // Remove animated state marker attributes/classes while preserving other attributes.
  out = out.replace(/\sdata-nc-animated=(?:"[^"]*"|'[^']*')/gi, '');

  // Restore protected metadata blocks verbatim.
  for (let i = 0; i < savedMeta.length; i++) {
    out = out.replace(`__NC_PREFAB_META_${i}__`, () => savedMeta[i]);
  }
  return out;
}

/**
 * Strip animations from an SVG data URI (utf8 or base64) for static export,
 * leaving non-SVG URIs unchanged.
 */
export function stripAnimationFromDataUri(uri) {
  if (typeof uri !== 'string') return uri;
  const match = DATA_URI_RE.exec(uri.trim());
  if (!match) return uri;
  const mime = match[1].toLowerCase();
  if (mime !== 'image/svg+xml') return uri;
  const params = match[2];
  const body = match[3];
  const isBase64 = params.toLowerCase().split(';').includes('base64');
  try {
    let svgText;
    if (isBase64) {
      svgText = decoder.decode(decodeBase64(body));
    } else {
      try {
        svgText = decodeURIComponent(body);
      } catch {
        svgText = body;
      }
    }
    const stripped = stripAnimationForStaticExport(svgText);
    if (stripped === svgText) return uri;
    if (isBase64) {
      return `data:${match[1]}${params},${encodeBase64(encoder.encode(stripped))}`;
    }
    return `data:${match[1]}${params},${encodeURIComponent(stripped).replace(/\(/g, '%28').replace(/\)/g, '%29')}`;
  } catch {
    return uri;
  }
}

const DATA_URI_RE = /^data:([^;,]+)((?:;[^;,=]+(?:=[^;,]+)?)*),(.*)$/is;

/**
 * Extract prefab metadata from a data:image/png;base64,... or
 * data:image/svg+xml;... URI. Returns null if unsupported or missing.
 */
export function extractPrefabMetaFromDataUri(uri) {
  if (typeof uri !== 'string') return null;
  const match = DATA_URI_RE.exec(uri.trim());
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const params = match[2].toLowerCase();
  const body = match[3];
  const isBase64 = params.split(';').includes('base64');

  try {
    if (mime === 'image/png') {
      if (!isBase64) return null;
      return extractPrefabMetaFromPng(decodeBase64(body));
    }
    if (mime === 'image/svg+xml') {
      let svgText;
      if (isBase64) {
        svgText = decoder.decode(decodeBase64(body));
      } else {
        try {
          svgText = decodeURIComponent(body);
        } catch {
          svgText = body;
        }
      }
      return extractPrefabMetaFromSvg(svgText);
    }
  } catch {
    // Ignore malformed data URIs
  }
  return null;
}

function embedPrefabMetaInDataUri(uri, payload) {
  if (typeof uri !== 'string') return null;
  const match = DATA_URI_RE.exec(uri.trim());
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const params = match[2];
  const body = match[3];
  const isBase64 = params.toLowerCase().split(';').includes('base64');

  try {
    if (mime === 'image/png') {
      if (!isBase64) return null;
      const updated = embedPrefabMetaInPng(decodeBase64(body), payload);
      if (!updated) return null;
      return `data:${match[1]}${params},${encodeBase64(updated)}`;
    }
    if (mime === 'image/svg+xml') {
      let svgText;
      if (isBase64) {
        svgText = decoder.decode(decodeBase64(body));
      } else {
        try {
          svgText = decodeURIComponent(body);
        } catch {
          svgText = body;
        }
      }
      const updatedSvg = embedPrefabMetaInSvg(svgText, payload);
      if (!updatedSvg) return null;
      if (isBase64) {
        return `data:${match[1]}${params},${encodeBase64(encoder.encode(updatedSvg))}`;
      }
      return `data:${match[1]}${params},${encodeURIComponent(updatedSvg)}`;
    }
  } catch {
    // Ignore malformed data URIs
  }
  return null;
}

function isRecognizableSpecObject(obj) {
  if (!isPlainObject(obj)) return false;
  if (isV2Container(obj)) return true;
  return (
    (typeof obj.kind === 'string' && obj.kind.trim().length > 0) ||
    (typeof obj.type === 'string' && obj.type.trim().length > 0)
  );
}

function resolveEntrySource(entry) {
  if (!isPlainObject(entry)) {
    return { status: 'unsupported', rawPayload: null, kind: 'unknown', animated: false };
  }

  let candidate = null;
  if (entry.spec !== undefined && entry.spec !== null) {
    const parsedSpec = parseMaybeJson(entry.spec);
    if (!isPlainObject(parsedSpec)) {
      return { status: 'unsupported', rawPayload: null, kind: entry.kind || 'unknown', animated: false };
    }
    candidate = parsedSpec;
  }

  if (!candidate && entry.pngBytes) {
    candidate = extractPrefabMetaFromPng(entry.pngBytes);
  }
  if (!candidate && entry.svg) {
    candidate = extractPrefabMetaFromSvg(entry.svg);
  }
  if (!candidate && entry.dataUri) {
    candidate = extractPrefabMetaFromDataUri(entry.dataUri);
  }

  if (!candidate || !isRecognizableSpecObject(candidate)) {
    return {
      status: 'unsupported',
      rawPayload: null,
      kind: entry.kind || 'unknown',
      animated: false,
    };
  }

  if (
    typeof candidate.schemaVersion === 'number' &&
    candidate.schemaVersion > PREFAB_META_SCHEMA_VERSION
  ) {
    return {
      status: 'unsupported',
      rawPayload: candidate,
      kind: candidate.spec?.kind || candidate.spec?.type || entry.kind || 'unknown',
      animated: false,
    };
  }

  const isCurrent = isV2Container(candidate) && hasValidInterpreter(candidate);
  const innerSpec = isV2Container(candidate) ? candidate.spec : candidate;
  const kind = innerSpec.kind || innerSpec.type || entry.kind || 'unknown';
  const animated = isPrefabAnimated(candidate);

  return {
    status: isCurrent ? 'current' : 'legacy',
    rawPayload: candidate,
    kind,
    animated,
  };
}

/**
 * Inspect an array of document prefab entries and classify each into
 * 'legacy', 'current', or 'unsupported' without mutating anything.
 */
export function inspectMigrationPlan(items) {
  const list = Array.isArray(items) ? items : [];
  let legacyCount = 0;
  let currentCount = 0;
  let unsupportedCount = 0;

  const planItems = list.map((entry) => {
    const info = resolveEntrySource(entry);
    if (info.status === 'legacy') legacyCount++;
    else if (info.status === 'current') currentCount++;
    else unsupportedCount++;

    return {
      id: isPlainObject(entry) && entry.id !== undefined ? entry.id : null,
      page: isPlainObject(entry) && entry.page !== undefined ? entry.page : null,
      kind: info.kind,
      status: info.status,
      willAddInterpreter: info.status === 'legacy',
      animated: info.animated,
    };
  });

  return {
    total: list.length,
    legacyCount,
    currentCount,
    unsupportedCount,
    items: planItems,
  };
}

/**
 * Non-destructively migrate legacy v1 prefab entries to v2 self-describing
 * payloads (with interpreter + animation blocks) and re-embed into pngBytes,
 * svg, and dataUri when present. Already-current and unsupported entries are
 * skipped untouched.
 */
export function migrateDocumentPrefabs(items, opts = {}) {
  const { defaultAnimated = false, preserveBackup = true } = opts || {};
  const list = Array.isArray(items) ? items : [];

  let migratedCount = 0;
  let skippedCount = 0;
  const migratedItems = [];
  const backups = [];

  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    const info = resolveEntrySource(entry);

    if (info.status !== 'legacy') {
      skippedCount++;
      migratedItems.push(entry);
      continue;
    }

    if (preserveBackup) {
      backups.push({
        index: i,
        id: entry.id ?? null,
        snapshot: cloneValue(entry),
      });
    }

    const raw = info.rawPayload;
    const inner = isV2Container(raw) ? raw.spec : raw;
    const animationOpt = hasExplicitAnimation(raw)
      ? normalizePrefabAnimation(raw)
      : hasExplicitAnimation(inner)
        ? normalizePrefabAnimation(inner)
        : normalizePrefabAnimation({ enabled: Boolean(defaultAnimated) });

    const wrapped = wrapPrefabPayload(raw, { animation: animationOpt });
    const updated = { ...cloneValue(entry), spec: wrapped };

    if (updated.pngBytes) {
      const nextPng = embedPrefabMetaInPng(updated.pngBytes, wrapped);
      if (nextPng) updated.pngBytes = nextPng;
    }
    if (typeof updated.svg === 'string') {
      const nextSvg = embedPrefabMetaInSvg(updated.svg, wrapped);
      if (nextSvg) updated.svg = nextSvg;
    }
    if (typeof updated.dataUri === 'string') {
      const nextUri = embedPrefabMetaInDataUri(updated.dataUri, wrapped);
      if (nextUri) updated.dataUri = nextUri;
    }

    migratedCount++;
    migratedItems.push(updated);
  }

  return {
    migratedCount,
    skippedCount,
    items: migratedItems,
    backups,
  };
}
