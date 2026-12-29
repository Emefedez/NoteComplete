const textDecoder = new TextDecoder('utf-8', { fatal: false });

function toUint8Array(input) {
  if (!input) return new Uint8Array(0);
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return new Uint8Array(0);
    const b64 = trimmed.includes(',') && /^data:/i.test(trimmed)
      ? trimmed.slice(trimmed.indexOf(',') + 1)
      : trimmed;
    if (typeof Buffer !== 'undefined') {
      try { return new Uint8Array(Buffer.from(b64, 'base64')); } catch { return new Uint8Array(0); }
    }
    if (typeof atob === 'function') {
      try {
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      } catch { return new Uint8Array(0); }
    }
    return new Uint8Array(0);
  }
  if (Array.isArray(input)) return new Uint8Array(input);
  return new Uint8Array(0);
}

/**
 * Decompress gzipped bytes (magic 0x1f 0x8b) in both browser and Node,
 * or return raw bytes unchanged if not gzipped (or if decompression fails).
 * @param {Uint8Array|ArrayBuffer|ArrayLike<number>|string} bytes
 * @returns {Promise<Uint8Array>}
 */
export async function maybeGunzip(bytes) {
  const buf = toUint8Array(bytes);
  if (buf.length < 2 || buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;

  if (typeof DecompressionStream === 'function') {
    try {
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(buf).then(() => writer.close()).catch(() => {});
      const reader = ds.readable.getReader();
      const chunks = [];
      let total = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.byteLength;
      }
      await writePromise;
      if (total > 0) {
        const out = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          out.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return out;
      }
    } catch {
      // Fall through to node:zlib fallback if available
    }
  }

  try {
    const zlib = await import('node:zlib');
    if (typeof zlib.gunzipSync === 'function') {
      return new Uint8Array(zlib.gunzipSync(buf));
    }
  } catch {
    // Browser environment without node:zlib, or invalid gzip payload
  }
  return buf;
}

function readVarint(buf, offset) {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length && shift < 53) {
    const b = buf[pos++];
    result += (b & 0x7f) * Math.pow(2, shift);
    if ((b & 0x80) === 0) return { value: result, next: pos, ok: true };
    shift += 7;
  }
  while (pos < buf.length && (buf[pos] & 0x80) !== 0) pos++;
  if (pos < buf.length) {
    pos++;
    return { value: result, next: pos, ok: true };
  }
  return { value: result, next: pos, ok: false };
}

function decodeZigZag(n) {
  return (n & 1) ? -((n + 1) / 2) : (n / 2);
}

function parseProtoFields(buf) {
  const fields = [];
  let pos = 0;
  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    if (!tag.ok || tag.next === pos) return { fields, valid: false };
    pos = tag.next;
    const fieldNum = Math.floor(tag.value / 8);
    const wireType = tag.value & 7;
    if (fieldNum === 0 || fieldNum > 0x1fffffff) return { fields, valid: false };
    if (wireType === 0) {
      const v = readVarint(buf, pos);
      if (!v.ok) return { fields, valid: false };
      pos = v.next;
      fields.push({ fieldNum, wireType, value: v.value });
    } else if (wireType === 1) {
      if (pos + 8 > buf.length) return { fields, valid: false };
      fields.push({ fieldNum, wireType, value: buf.subarray(pos, pos + 8) });
      pos += 8;
    } else if (wireType === 2) {
      const len = readVarint(buf, pos);
      if (!len.ok || len.value < 0 || pos + len.value > buf.length) {
        return { fields, valid: false };
      }
      pos = len.next;
      const end = pos + len.value;
      fields.push({ fieldNum, wireType, value: buf.subarray(pos, end) });
      pos = end;
    } else if (wireType === 5) {
      if (pos + 4 > buf.length) return { fields, valid: false };
      fields.push({ fieldNum, wireType, value: buf.subarray(pos, pos + 4) });
      pos += 4;
    } else {
      return { fields, valid: false };
    }
  }
  return { fields, valid: fields.length > 0 };
}

function readF32(bytes, offset = 0) {
  if (!bytes || offset + 4 > bytes.byteLength) return NaN;
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getFloat32(0, true);
}

function readF64(bytes, offset = 0) {
  if (!bytes || offset + 8 > bytes.byteLength) return NaN;
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 8).getFloat64(0, true);
}

function readU16(bytes, offset = 0) {
  if (!bytes || offset + 2 > bytes.byteLength) return 0;
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 2).getUint16(0, true);
}

function readFloatField(f) {
  if (f.wireType === 5) return readF32(f.value, 0);
  if (f.wireType === 1) return readF64(f.value, 0);
  return NaN;
}

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : (v > hi ? hi : v);
}

function rgbaToHex(r, g, b) {
  const c = (x) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function isReasonableCoord(v) {
  return Number.isFinite(v) && Math.abs(v) < 1e6;
}

function decodeRect(bytes) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid || fields.length < 2 || fields.length > 6) return null;
  let x = 0, y = 0, width = NaN, height = NaN;
  let floatCount = 0;
  for (const f of fields) {
    if (f.wireType !== 5 && f.wireType !== 1) return null;
    const v = readFloatField(f);
    if (!isReasonableCoord(v)) return null;
    floatCount++;
    if (f.fieldNum === 1) x = v;
    else if (f.fieldNum === 2) y = v;
    else if (f.fieldNum === 3) width = v;
    else if (f.fieldNum === 4) height = v;
  }
  if (floatCount < 2 || !Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

function decodeColor(bytes) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid || fields.length === 0 || fields.length > 6) return null;
  let r = 0, g = 0, b = 0, a = 1;
  let hasAlpha = false;
  let seen = 0;
  for (const f of fields) {
    if (f.wireType !== 5 && f.wireType !== 1) return null;
    const v = readFloatField(f);
    if (!Number.isFinite(v) || v < -0.5 || v > 1.5) return null;
    if (f.fieldNum === 1) { r = v; seen++; }
    else if (f.fieldNum === 2) { g = v; seen++; }
    else if (f.fieldNum === 3) { b = v; seen++; }
    else if (f.fieldNum === 4) { a = v; hasAlpha = true; seen++; }
  }
  if (seen === 0) return null;
  return {
    r: clamp(r, 0, 1),
    g: clamp(g, 0, 1),
    b: clamp(b, 0, 1),
    a: clamp(a, 0, 1),
    hasAlpha,
  };
}

function decodeTransform(bytes) {
  if (bytes.byteLength === 24) {
    const vals = [0, 4, 8, 12, 16, 20].map((o) => readF32(bytes, o));
    if (vals.every(isReasonableCoord) && (Math.abs(vals[0]) > 1e-4 || Math.abs(vals[3]) > 1e-4)) {
      return vals;
    }
  }
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid || fields.length < 2 || fields.length > 6) return null;
  const t = [1, 0, 0, 1, 0, 0];
  let seen = 0;
  for (const f of fields) {
    if (f.wireType !== 5 && f.wireType !== 1) return null;
    const v = readFloatField(f);
    if (!isReasonableCoord(v)) return null;
    if (f.fieldNum >= 1 && f.fieldNum <= 6) {
      t[f.fieldNum - 1] = v;
      seen++;
    }
  }
  return seen >= 2 ? t : null;
}

function decodeOriginPoint(bytes) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid || fields.length === 0 || fields.length > 3) return null;
  let x = 0, y = 0, seen = 0;
  for (const f of fields) {
    if (f.wireType !== 5 && f.wireType !== 1) return null;
    const v = readFloatField(f);
    if (!isReasonableCoord(v)) return null;
    if (f.fieldNum === 1) { x = v; seen++; }
    else if (f.fieldNum === 2) { y = v; seen++; }
  }
  return seen >= 1 ? { x, y } : null;
}

function mapInkTool(identifier, toolIndex) {
  const id = String(identifier || '').toLowerCase();
  if (id) {
    if (id.includes('eraser') || id.includes('lasso')) return null;
    if (id.includes('marker') || id.includes('highlight')) return 'marker';
    if (id.includes('pencil') || id.includes('crayon') || id.includes('charcoal')) return 'pencil';
    if (id.includes('monoline') || id.includes('fountain') || id.includes('technical') || id.includes('calligraphy')) return 'monoline';
    if (id.includes('pen') || id.includes('ink') || id.includes('watercolor')) return 'pen';
  }
  switch (toolIndex) {
    case 1: return 'pencil';
    case 2: return 'marker';
    case 3: return 'monoline';
    default: return 'pen';
  }
}

function isPrintableAscii(bytes) {
  if (!bytes || bytes.length < 3 || bytes.length > 128) return false;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b < 0x20 || b > 0x7e) return false;
  }
  return true;
}

function decodeInk(bytes) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid) return null;
  let color = null;
  let identifier = '';
  let toolType = 0;
  let width = 0;
  let foundInkSignal = false;

  for (const f of fields) {
    if (f.fieldNum === 1 && f.wireType === 2) {
      const c = decodeColor(f.value);
      if (c) {
        color = c;
        foundInkSignal = true;
      } else if (isPrintableAscii(f.value)) {
        const s = textDecoder.decode(f.value);
        if (/ink|pen|marker|pencil|monoline|eraser|crayon|fountain|watercolor/i.test(s)) {
          identifier = s;
          foundInkSignal = true;
        }
      }
    } else if (f.fieldNum === 2 && f.wireType === 2) {
      if (isPrintableAscii(f.value)) {
        const s = textDecoder.decode(f.value);
        if (/ink|pen|marker|pencil|monoline|eraser|crayon|fountain|watercolor/i.test(s)) {
          identifier = s;
          foundInkSignal = true;
        }
      } else {
        const c = decodeColor(f.value);
        if (c) {
          color = c;
          foundInkSignal = true;
        }
      }
    } else if ((f.fieldNum === 3 || f.fieldNum === 4) && f.wireType === 0) {
      if (f.fieldNum === 4 || !identifier) toolType = f.value;
    } else if ((f.fieldNum === 4 || f.fieldNum === 5) && (f.wireType === 5 || f.wireType === 1)) {
      const w = readFloatField(f);
      if (Number.isFinite(w) && w > 0 && w < 500) width = w;
    }
  }

  if (!foundInkSignal) return null;
  const tool = mapInkTool(identifier, toolType);
  if (tool === null) return { skip: true };
  const hex = color ? rgbaToHex(color.r, color.g, color.b) : '#000000';
  const opacity = color
    ? (color.hasAlpha ? color.a : (tool === 'marker' ? 0.5 : 1))
    : (tool === 'marker' ? 0.5 : 1);
  return {
    skip: false,
    tool,
    color: hex,
    opacity,
    width: width || (tool === 'marker' ? 14 : 3),
    hasExplicitWidth: width > 0,
  };
}

function decodePointMessage(bytes) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid || fields.length < 2) return null;
  let x = NaN, y = NaN, p = 0.5, opacity = NaN, radius = NaN;
  for (const f of fields) {
    if (f.wireType !== 5 && f.wireType !== 1) continue;
    const v = readFloatField(f);
    if (!Number.isFinite(v)) return null;
    if (f.fieldNum === 1) x = v;
    else if (f.fieldNum === 2) y = v;
    else if (f.fieldNum === 3) p = clamp(v, 0, 1);
    else if (f.fieldNum === 4) opacity = clamp(v, 0, 1);
    else if (f.fieldNum === 5) radius = v;
  }
  if (!isReasonableCoord(x) || !isReasonableCoord(y)) return null;
  return { x, y, p, opacity, radius };
}

function decodePackedPoints(buf, countHint = 0) {
  if (!buf || buf.byteLength < 8) return null;

  const tryStride = (stride) => {
    if (buf.byteLength < stride || buf.byteLength % stride !== 0) return null;
    const n = buf.byteLength / stride;
    if (countHint > 0 && n !== countHint) return null;
    if (n > 200000) return null;

    const points = [];
    let radiusSum = 0, radiusCount = 0;
    let opacitySum = 0, opacityCount = 0;

    for (let i = 0; i < n; i++) {
      const off = i * stride;
      let x, y, p = 0.5;

      if (stride === 8) {
        x = readF32(buf, off);
        y = readF32(buf, off + 4);
      } else if (stride === 12) {
        x = readF32(buf, off);
        y = readF32(buf, off + 4);
        const f = readF32(buf, off + 8);
        if (!Number.isFinite(f) || f < -1 || f > 100) return null;
        p = clamp(f, 0, 1);
      } else if (stride === 16) {
        x = readF32(buf, off);
        y = readF32(buf, off + 4);
        const f2 = readF32(buf, off + 8);
        const f3 = readF32(buf, off + 12);
        if (Number.isFinite(f2) && f2 >= 0 && f2 <= 10 && Number.isFinite(f3) && f3 >= 0 && f3 <= 1.05) {
          p = clamp(f2, 0, 1);
          opacitySum += clamp(f3, 0, 1);
          opacityCount++;
        } else {
          // Compressed u16 tail: radius, force, opacity, flags
          const rU16 = readU16(buf, off + 8);
          const fU16 = readU16(buf, off + 10);
          const oU16 = readU16(buf, off + 12);
          if (rU16 > 0 && rU16 < 50000) { radiusSum += rU16 / 100; radiusCount++; }
          p = fU16 > 0 ? clamp(fU16 / 1000, 0, 1) : 0.5;
          if (oU16 > 0 && oU16 <= 1000) { opacitySum += clamp(oU16 / 1000, 0, 1); opacityCount++; }
        }
      } else if (stride === 20) {
        // PencilKit v2 PKCompressedStrokePoint: f32 x, f32 y, u16 radius, aspect, edge, force, azimuth, altitude
        x = readF32(buf, off);
        y = readF32(buf, off + 4);
        const rU16 = readU16(buf, off + 8);
        const fU16 = readU16(buf, off + 14);
        if (rU16 > 0 && rU16 < 50000) { radiusSum += rU16 / 100; radiusCount++; }
        p = fU16 > 0 ? clamp(fU16 / 1000, 0, 1) : 0.5;
      } else if (stride === 24) {
        // f32 x, y, radius, force, opacity, timestamp
        x = readF32(buf, off);
        y = readF32(buf, off + 4);
        const r = readF32(buf, off + 8);
        const f = readF32(buf, off + 12);
        const o = readF32(buf, off + 16);
        if (!Number.isFinite(r) || !Number.isFinite(f) || !Number.isFinite(o)) return null;
        if (r > 0 && r < 500) { radiusSum += r; radiusCount++; }
        p = clamp(f, 0, 1);
        if (o >= 0 && o <= 1.05) { opacitySum += clamp(o, 0, 1); opacityCount++; }
      } else if (stride === 32) {
        // PKStrokePoint: f32 timestamp, x, y, radius, aspectRatio, edgeWidth, force, opacity
        x = readF32(buf, off + 4);
        y = readF32(buf, off + 8);
        const r = readF32(buf, off + 12);
        const f = readF32(buf, off + 24);
        const o = readF32(buf, off + 28);
        if (!Number.isFinite(r) || !Number.isFinite(f) || !Number.isFinite(o)) return null;
        if (r > 0 && r < 500) { radiusSum += r; radiusCount++; }
        p = clamp(f, 0, 1);
        if (o >= 0 && o <= 1.05) { opacitySum += clamp(o, 0, 1); opacityCount++; }
      } else {
        return null;
      }

      if (!isReasonableCoord(x) || !isReasonableCoord(y)) return null;
      points.push({ x, y, p });
    }

    return {
      points,
      avgRadius: radiusCount > 0 ? radiusSum / radiusCount : 0,
      avgOpacity: opacityCount > 0 ? opacitySum / opacityCount : NaN,
    };
  };

  if (countHint > 0) {
    const exactStride = buf.byteLength / countHint;
    if (Number.isInteger(exactStride)) {
      const res = tryStride(exactStride);
      if (res) return res;
    }
  }

  for (const stride of [20, 16, 12, 24, 32, 8]) {
    const res = tryStride(stride);
    if (res) return res;
  }
  return null;
}

function decodeDeltaVarintPoints(buf, scale = 1, hasPressure = false) {
  const points = [];
  let pos = 0;
  let x = 0, y = 0;
  while (pos < buf.length) {
    const dx = readVarint(buf, pos);
    if (!dx.ok) return null;
    pos = dx.next;
    const dy = readVarint(buf, pos);
    if (!dy.ok) return null;
    pos = dy.next;
    x += decodeZigZag(dx.value) / scale;
    y += decodeZigZag(dy.value) / scale;
    let p = 0.5;
    if (hasPressure) {
      const dp = readVarint(buf, pos);
      if (!dp.ok) return null;
      pos = dp.next;
      p = clamp(dp.value / 1000, 0, 1);
    }
    if (!isReasonableCoord(x) || !isReasonableCoord(y)) return null;
    points.push({ x, y, p });
  }
  return points.length ? { points, avgRadius: 0, avgOpacity: NaN } : null;
}

function decodeStrokePath(bytes) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid) return null;

  let pointsBytes = null;
  let pointsCount = 0;
  let baseWidth = 0;
  let deltaEncoded = false;
  let deltaScale = 10;
  const repeatedPoints = [];

  for (const f of fields) {
    if (f.fieldNum === 2 && f.wireType === 2) {
      const pt = decodePointMessage(f.value);
      if (pt) repeatedPoints.push(pt);
      else if (!pointsBytes && f.value.byteLength >= 2) pointsBytes = f.value;
    } else if (f.fieldNum === 1 && f.wireType === 2) {
      const pt = decodePointMessage(f.value);
      if (pt) repeatedPoints.push(pt);
      else if (!pointsBytes && f.value.byteLength >= 2) pointsBytes = f.value;
    } else if (f.fieldNum === 3 && f.wireType === 0) {
      pointsCount = f.value;
    } else if (f.fieldNum === 4 && (f.wireType === 5 || f.wireType === 1)) {
      const w = readFloatField(f);
      if (Number.isFinite(w) && w > 0 && w < 500) baseWidth = w;
    } else if (f.fieldNum === 6 && f.wireType === 0) {
      deltaEncoded = f.value !== 0;
    } else if (f.fieldNum === 7 && f.wireType === 0 && f.value > 0) {
      deltaScale = f.value;
    }
  }

  if (repeatedPoints.length > 0) {
    let rSum = 0, rCnt = 0, oSum = 0, oCnt = 0;
    const pts = repeatedPoints.map((pt) => {
      if (Number.isFinite(pt.radius) && pt.radius > 0) { rSum += pt.radius; rCnt++; }
      if (Number.isFinite(pt.opacity)) { oSum += pt.opacity; oCnt++; }
      return { x: pt.x, y: pt.y, p: pt.p };
    });
    return {
      points: pts,
      width: baseWidth || (rCnt > 0 ? rSum / rCnt : 0),
      opacity: oCnt > 0 ? oSum / oCnt : NaN,
    };
  }

  if (pointsBytes) {
    const decoded = deltaEncoded
      ? decodeDeltaVarintPoints(pointsBytes, deltaScale, false)
      : decodePackedPoints(pointsBytes, pointsCount);
    if (decoded && decoded.points.length > 0) {
      return {
        points: decoded.points,
        width: baseWidth || decoded.avgRadius || 0,
        opacity: decoded.avgOpacity,
      };
    }
  }
  return null;
}

function decodeStroke(bytes, inks) {
  const { fields, valid } = parseProtoFields(bytes);
  if (!valid) return null;

  let inkIndex = -1;
  let inlineInk = null;
  let inlineColor = null;
  let explicitWidth = 0;
  let explicitOpacity = NaN;
  let transform = null;
  let origin = null;
  let pathResult = null;
  let rawPointsBytes = null;
  let pointsCount = 0;
  const directPoints = [];

  for (const f of fields) {
    if (f.wireType === 0) {
      if ((f.fieldNum === 1 || f.fieldNum === 3 || f.fieldNum === 4) && inkIndex < 0 && f.value < 1000) {
        if (inks.length > 0 && f.value < inks.length) inkIndex = f.value;
      } else if (f.fieldNum === 9 || f.fieldNum === 10) {
        if (f.value > 0 && f.value < 200000) pointsCount = f.value;
      }
    } else if (f.wireType === 5 || f.wireType === 1) {
      const v = readFloatField(f);
      if (Number.isFinite(v)) {
        if ((f.fieldNum === 4 || f.fieldNum === 7 || f.fieldNum === 11) && v > 0 && v < 500 && !explicitWidth) {
          explicitWidth = v;
        } else if (f.fieldNum === 12 && v >= 0 && v <= 1) {
          explicitOpacity = v;
        }
      }
    } else if (f.wireType === 2) {
      // Field 2 or 3: could be inline Ink, StrokePath, or Color
      if (f.fieldNum === 2 || f.fieldNum === 3) {
        if (!inlineInk) {
          const maybeInk = decodeInk(f.value);
          if (maybeInk) { inlineInk = maybeInk; continue; }
        }
        if (!pathResult) {
          const maybePath = decodeStrokePath(f.value);
          if (maybePath) { pathResult = maybePath; continue; }
        }
        if (!inlineColor) {
          const maybeColor = decodeColor(f.value);
          if (maybeColor) { inlineColor = maybeColor; continue; }
        }
      }
      // Field 5 or 7: PKStrokePath, repeated Point, or packed points bytes
      if (f.fieldNum === 5 || f.fieldNum === 7) {
        const pt = decodePointMessage(f.value);
        if (pt) {
          directPoints.push(pt);
          continue;
        }
        if (!pathResult) {
          const maybePath = decodeStrokePath(f.value);
          if (maybePath) { pathResult = maybePath; continue; }
        }
        if (!rawPointsBytes && f.value.byteLength >= 8) {
          rawPointsBytes = f.value;
          continue;
        }
      }
      // Field 6 or 8: AffineTransform or origin Point
      if (f.fieldNum === 6 || f.fieldNum === 8) {
        if (!transform) {
          const t = decodeTransform(f.value);
          if (t) { transform = t; continue; }
        }
        if (!origin) {
          const o = decodeOriginPoint(f.value);
          if (o) { origin = o; continue; }
        }
      }
      // Fallback: try StrokePath on any other bytes field if we don't have points yet
      if (!pathResult && !directPoints.length && f.value.byteLength >= 8) {
        const maybePath = decodeStrokePath(f.value);
        if (maybePath) pathResult = maybePath;
      }
    }
  }

  // Resolve points
  let points = null;
  let pathWidth = 0;
  let pathOpacity = NaN;
  if (pathResult?.points?.length) {
    points = pathResult.points;
    pathWidth = pathResult.width || 0;
    pathOpacity = pathResult.opacity;
  } else if (directPoints.length) {
    points = directPoints.map((pt) => ({ x: pt.x, y: pt.y, p: pt.p }));
  } else if (rawPointsBytes) {
    const packed = decodePackedPoints(rawPointsBytes, pointsCount);
    if (packed?.points?.length) {
      points = packed.points;
      pathWidth = packed.avgRadius || 0;
      pathOpacity = packed.avgOpacity;
    }
  }

  if (!points || points.length === 0) return null;

  // Resolve ink
  const resolvedInk = inlineInk
    || (inkIndex >= 0 && inks[inkIndex] ? inks[inkIndex] : null)
    || (inks.length === 1 ? inks[0] : null);

  if (resolvedInk?.skip) return null;

  const tool = resolvedInk?.tool || 'pen';
  const color = inlineColor
    ? rgbaToHex(inlineColor.r, inlineColor.g, inlineColor.b)
    : (resolvedInk?.color || '#000000');

  let opacity = inlineColor?.hasAlpha
    ? inlineColor.a
    : (resolvedInk ? resolvedInk.opacity : (tool === 'marker' ? 0.5 : 1));
  if (Number.isFinite(explicitOpacity)) opacity = clamp(explicitOpacity, 0, 1);
  else if (Number.isFinite(pathOpacity)) opacity = clamp(opacity * pathOpacity, 0, 1);

  const width = explicitWidth
    || (resolvedInk?.hasExplicitWidth ? resolvedInk.width : 0)
    || pathWidth
    || (resolvedInk?.width || (tool === 'marker' ? 14 : 3));

  // Apply transform or origin
  const finalPoints = points.map(({ x, y, p }) => {
    let fx = x;
    let fy = y;
    if (transform) {
      const [a, b, c, d, tx, ty] = transform;
      fx = a * x + c * y + tx;
      fy = b * x + d * y + ty;
    } else if (origin) {
      fx = x + origin.x;
      fy = y + origin.y;
    }
    return {
      x: Math.round(fx * 1000) / 1000,
      y: Math.round(fy * 1000) / 1000,
      p: Math.round(clamp(p, 0, 1) * 1000) / 1000,
    };
  });

  return {
    tool,
    color,
    opacity: Math.round(clamp(opacity, 0, 1) * 1000) / 1000,
    width: Math.round(Math.max(0.5, width) * 1000) / 1000,
    points: finalPoints,
  };
}

function finalizeDrawing(strokes, bounds) {
  if (!strokes.length) return null;
  if (bounds && bounds.width > 0 && bounds.height > 0) {
    return {
      width: Math.round(bounds.width * 1000) / 1000,
      height: Math.round(bounds.height * 1000) / 1000,
      originX: Math.round(bounds.x * 1000) / 1000,
      originY: Math.round(bounds.y * 1000) / 1000,
      strokes,
    };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) {
    for (const pt of s.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  const pad = 8;
  const originX = Number.isFinite(minX) ? minX - pad : 0;
  const originY = Number.isFinite(minY) ? minY - pad : 0;
  const width = Number.isFinite(maxX) ? Math.max(1, (maxX - minX) + pad * 2) : 1;
  const height = Number.isFinite(maxY) ? Math.max(1, (maxY - minY) + pad * 2) : 1;
  return {
    width: Math.round(width * 1000) / 1000,
    height: Math.round(height * 1000) / 1000,
    originX: Math.round(originX * 1000) / 1000,
    originY: Math.round(originY * 1000) / 1000,
    strokes,
  };
}

function decodePKDrawingProto(buf) {
  if (!buf || buf.byteLength < 6) return null;
  const { fields, valid } = parseProtoFields(buf);
  if (!valid) return null;

  let bounds = null;
  const inks = [];
  const strokePayloads = [];

  // Pass 1: collect bounds and ink palette
  for (const f of fields) {
    if (f.wireType !== 2) continue;
    if ((f.fieldNum === 3 || f.fieldNum === 4) && !bounds) {
      const rect = decodeRect(f.value);
      if (rect) { bounds = rect; continue; }
    }
    if (f.fieldNum === 4 || f.fieldNum === 6 || f.fieldNum === 8) {
      const ink = decodeInk(f.value);
      if (ink) { inks.push(ink); continue; }
    }
    if (f.fieldNum === 5) {
      strokePayloads.push(f.value);
    }
  }

  // Pass 2: decode strokes
  const strokes = [];
  for (const payload of strokePayloads) {
    const s = decodeStroke(payload, inks);
    if (s) strokes.push(s);
  }
  return finalizeDrawing(strokes, bounds);
}

function findEmbeddedGzipOffsets(buf, limit = 32) {
  const offsets = [];
  for (let i = 1; i + 10 < buf.length && offsets.length < limit; i++) {
    // Gzip header: 1f 8b 08 (deflate) and valid flags byte (< 0x20)
    if (buf[i] === 0x1f && buf[i + 1] === 0x8b && buf[i + 2] === 0x08 && (buf[i + 3] & 0xe0) === 0) {
      offsets.push(i);
    }
  }
  return offsets;
}

async function scanEmbeddedDrawings(buf, depth = 0, seenCount = { n: 0 }) {
  if (!buf || buf.byteLength < 10 || depth > 6 || seenCount.n > 64) return [];
  const found = [];

  // Direct check
  const direct = decodePKDrawingProto(buf);
  if (direct) {
    found.push(direct);
    return found;
  }

  // Recurse into protobuf wireType 2 sub-blobs (handles com.apple.drawing CRDT & com.apple.paper)
  const { fields, valid } = parseProtoFields(buf);
  if (valid) {
    for (const f of fields) {
      if (f.wireType !== 2 || f.value.byteLength < 10) continue;
      seenCount.n++;
      if (seenCount.n > 64) break;
      const sub = (f.value[0] === 0x1f && f.value[1] === 0x8b)
        ? await maybeGunzip(f.value)
        : f.value;
      const subHits = await scanEmbeddedDrawings(sub, depth + 1, seenCount);
      for (const h of subHits) found.push(h);
    }
  }
  if (found.length) return found;

  // Scan for embedded gzipped sub-blobs (e.g. inside com.apple.paper containers)
  if (depth === 0) {
    const gzOffsets = findEmbeddedGzipOffsets(buf, 16);
    for (const off of gzOffsets) {
      const slice = buf.subarray(off);
      const unzipped = await maybeGunzip(slice);
      if (unzipped !== slice && unzipped.byteLength >= 10) {
        const subHits = await scanEmbeddedDrawings(unzipped, depth + 1, seenCount);
        for (const h of subHits) found.push(h);
      }
    }
  }
  return found;
}

function mergeDrawings(drawings) {
  if (!drawings.length) return null;
  if (drawings.length === 1) return drawings[0];
  const strokes = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const d of drawings) {
    strokes.push(...d.strokes);
    if (d.originX < minX) minX = d.originX;
    if (d.originY < minY) minY = d.originY;
    if (d.originX + d.width > maxX) maxX = d.originX + d.width;
    if (d.originY + d.height > maxY) maxY = d.originY + d.height;
  }
  if (!strokes.length) return null;
  return {
    width: Math.round(Math.max(1, maxX - minX) * 1000) / 1000,
    height: Math.round(Math.max(1, maxY - minY) * 1000) / 1000,
    originX: Math.round((Number.isFinite(minX) ? minX : 0) * 1000) / 1000,
    originY: Math.round((Number.isFinite(minY) ? minY : 0) * 1000) / 1000,
    strokes,
  };
}

/**
 * Decode an Apple PencilKit (PKDrawing v1/v2), legacy com.apple.drawing CRDT,
 * or PaperKit (com.apple.paper) binary payload into NoteComplete-ready vector strokes.
 *
 * @param {Uint8Array|ArrayBuffer|ArrayLike<number>|string} bytes
 * @returns {Promise<{ width: number, height: number, originX: number, originY: number, strokes: Array<{ tool: string, color: string, opacity: number, width: number, points: Array<{ x: number, y: number, p: number }> }> } | null>}
 */
export async function decodePencilKitDrawing(bytes) {
  const raw = toUint8Array(bytes);
  if (raw.byteLength < 6) return null;
  const unzipped = await maybeGunzip(raw);
  const direct = decodePKDrawingProto(unzipped);
  if (direct) return direct;
  const embedded = await scanEmbeddedDrawings(unzipped, 0, { n: 0 });
  return mergeDrawings(embedded);
}

/**
 * Decode an array of Apple Notes attachments into vector pages with raster/PDF fallbacks.
 *
 * @param {Array<{ id?: string, uti?: string, pngDataUrl?: string, pdfBytes?: Uint8Array|ArrayBuffer, vectorData?: Uint8Array|ArrayBuffer|Array<Uint8Array|ArrayBuffer>, width?: number, height?: number }>} attachments
 * @returns {Promise<Array<{ id: string, uti: string, width: number, height: number, originX: number, originY: number, strokes: Array<object>, fallbackPngDataUrl: string|null, fallbackPdfBytes: Uint8Array|null }>>}
 */
export async function extractVectorPagesFromAttachments(attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return [];
  const pages = [];

  for (let i = 0; i < attachments.length; i++) {
    const att = attachments[i];
    if (!att || typeof att !== 'object') continue;
    const id = String(att.id || `attachment-${i + 1}`);
    const uti = String(att.uti || '');

    const blobs = Array.isArray(att.vectorData)
      ? att.vectorData
      : (att.vectorData ? [att.vectorData] : []);

    const decodedList = [];
    for (const blob of blobs) {
      try {
        const d = await decodePencilKitDrawing(blob);
        if (d) decodedList.push(d);
      } catch {
        // Ignore undecodable blob and fall back to PNG/PDF
      }
    }

    const merged = mergeDrawings(decodedList);
    const pdfRaw = att.pdfBytes ? toUint8Array(att.pdfBytes) : null;
    const fallbackPdfBytes = pdfRaw && pdfRaw.byteLength > 0 ? pdfRaw : null;
    const fallbackPngDataUrl = typeof att.pngDataUrl === 'string' && att.pngDataUrl.trim()
      ? att.pngDataUrl
      : null;

    pages.push({
      id,
      uti,
      width: merged ? merged.width : (Number(att.width) || 0),
      height: merged ? merged.height : (Number(att.height) || 0),
      originX: merged ? merged.originX : 0,
      originY: merged ? merged.originY : 0,
      strokes: merged ? merged.strokes : [],
      fallbackPngDataUrl,
      fallbackPdfBytes,
    });
  }

  return pages;
}

// ============================================================================
// Color-aware raster-to-vector stroke tracer (for iCloud web PNG fallbacks)
// ============================================================================

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToHex(h, s, l) {
  const hn = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const r = Math.round(hue2rgb(hn + 1 / 3) * 255);
  const g = Math.round(hue2rgb(hn) * 255);
  const b = Math.round(hue2rgb(hn - 1 / 3) * 255);
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

function detectRasterBg(rgba, width, height) {
  const rs = [], gs = [], bs = [];
  const stepX = Math.max(1, width >> 4);
  const stepY = Math.max(1, height >> 4);
  const sample = (x, y) => {
    const i = (y * width + x) * 4;
    if (rgba[i + 3] < 128) return;
    rs.push(rgba[i]); gs.push(rgba[i + 1]); bs.push(rgba[i + 2]);
  };
  for (let x = 0; x < width; x += stepX) { sample(x, 0); sample(x, height - 1); }
  for (let y = 0; y < height; y += stepY) { sample(0, y); sample(width - 1, y); }
  if (!rs.length) return { r: 255, g: 255, b: 255, dark: false };
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const r = med(rs), g = med(gs), b = med(bs);
  return { r, g, b, dark: (0.2126 * r + 0.7152 * g + 0.0722 * b) < 85 };
}

function zhangSuenThin(mask, w, h) {
  const skel = new Uint8Array(mask);
  const toClear = new Uint8Array(w * h);
  for (let iter = 0; iter < 32; iter++) {
    let changed = false;
    for (let step = 0; step < 2; step++) {
      let count = 0;
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          if (!skel[idx]) continue;
          const p2 = skel[idx - w];
          const p3 = skel[idx - w + 1];
          const p4 = skel[idx + 1];
          const p5 = skel[idx + w + 1];
          const p6 = skel[idx + w];
          const p7 = skel[idx + w - 1];
          const p8 = skel[idx - 1];
          const p9 = skel[idx - w - 1];
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;
          const a = (!p2 && p3 ? 1 : 0) + (!p3 && p4 ? 1 : 0) + (!p4 && p5 ? 1 : 0) + (!p5 && p6 ? 1 : 0)
            + (!p6 && p7 ? 1 : 0) + (!p7 && p8 ? 1 : 0) + (!p8 && p9 ? 1 : 0) + (!p9 && p2 ? 1 : 0);
          if (a !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else {
            if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
          }
          toClear[idx] = 1;
          count++;
        }
      }
      if (count > 0) {
        changed = true;
        for (let i = 0; i < skel.length; i++) {
          if (toClear[i]) { skel[i] = 0; toClear[i] = 0; }
        }
      }
    }
    if (!changed) break;
  }
  return skel;
}

function chamferDistance(mask, w, h) {
  const dt = new Float32Array(w * h);
  const INF = 1e6;
  for (let i = 0; i < mask.length; i++) dt[i] = mask[i] ? INF : 0;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      if (!dt[idx]) continue;
      let v = dt[idx];
      if (x > 0) v = Math.min(v, dt[idx - 1] + 1);
      if (y > 0) v = Math.min(v, dt[idx - w] + 1);
      if (x > 0 && y > 0) v = Math.min(v, dt[idx - w - 1] + 1.414);
      if (x < w - 1 && y > 0) v = Math.min(v, dt[idx - w + 1] + 1.414);
      dt[idx] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    const row = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const idx = row + x;
      if (!dt[idx]) continue;
      let v = dt[idx];
      if (x < w - 1) v = Math.min(v, dt[idx + 1] + 1);
      if (y < h - 1) v = Math.min(v, dt[idx + w] + 1);
      if (x < w - 1 && y < h - 1) v = Math.min(v, dt[idx + w + 1] + 1.414);
      if (x > 0 && y < h - 1) v = Math.min(v, dt[idx + w - 1] + 1.414);
      dt[idx] = v;
    }
  }
  return dt;
}

function rdpSimplify(pts, eps) {
  if (pts.length <= 2) return pts;
  const first = pts[0], last = pts[pts.length - 1];
  const dx = last.x - first.x, dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;
  let maxDist = -1, maxIdx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    let d;
    if (lenSq < 1e-9) {
      d = Math.hypot(pts[i].x - first.x, pts[i].y - first.y);
    } else {
      const t = Math.max(0, Math.min(1, ((pts[i].x - first.x) * dx + (pts[i].y - first.y) * dy) / lenSq));
      d = Math.hypot(pts[i].x - (first.x + t * dx), pts[i].y - (first.y + t * dy));
    }
    if (d > maxDist) { maxDist = d; maxIdx = i; }
  }
  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, maxIdx + 1), eps);
    const right = rdpSimplify(pts.slice(maxIdx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function traceSkeletonPolylines(skel, dt, w, h) {
  const visited = new Uint8Array(w * h);
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  const neighborsOf = (x, y) => {
    const out = [];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && skel[ny * w + nx]) out.push([nx, ny]);
    }
    return out;
  };
  const degree = new Uint8Array(w * h);
  const seeds = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!skel[idx]) continue;
      const deg = neighborsOf(x, y).length;
      degree[idx] = deg;
      if (deg === 1 || deg === 0) seeds.push([x, y, 0]);
      else if (deg >= 3) seeds.push([x, y, 1]);
    }
  }
  // Prefer endpoints (deg 0/1) first, then junctions, then remaining loop pixels.
  seeds.sort((a, b) => a[2] - b[2]);

  const paths = [];
  const walkFrom = (sx, sy) => {
    const sIdx = sy * w + sx;
    if (visited[sIdx] && degree[sIdx] <= 2) return;
    const nbs = neighborsOf(sx, sy).filter(([nx, ny]) => !visited[ny * w + nx]);
    if (!nbs.length) {
      if (!visited[sIdx]) {
        visited[sIdx] = 1;
        const r = Math.max(0.8, dt[sIdx]);
        paths.push([{ x: sx, y: sy, r }, { x: sx + 0.1, y: sy, r }]);
      }
      return;
    }
    visited[sIdx] = 1;
    for (const [nx0, ny0] of nbs) {
      if (visited[ny0 * w + nx0]) continue;
      const pts = [{ x: sx, y: sy, r: Math.max(0.8, dt[sIdx]) }];
      let cx = nx0, cy = ny0;
      let prevDx = cx - sx, prevDy = cy - sy;
      while (true) {
        const cIdx = cy * w + cx;
        visited[cIdx] = 1;
        pts.push({ x: cx, y: cy, r: Math.max(0.8, dt[cIdx]) });
        const nexts = neighborsOf(cx, cy).filter(([nx, ny]) => !visited[ny * w + nx]);
        if (!nexts.length) break;
        // Pick neighbor most aligned with current direction for smooth stroke continuation.
        let best = nexts[0], bestDot = -2;
        const pLen = Math.hypot(prevDx, prevDy) || 1;
        for (const cand of nexts) {
          const cdx = cand[0] - cx, cdy = cand[1] - cy;
          const dot = (cdx * prevDx + cdy * prevDy) / (pLen * (Math.hypot(cdx, cdy) || 1));
          if (dot > bestDot) { bestDot = dot; best = cand; }
        }
        prevDx = best[0] - cx;
        prevDy = best[1] - cy;
        cx = best[0];
        cy = best[1];
        if (pts.length > 4000) break;
      }
      if (pts.length >= 2) paths.push(pts);
    }
  };

  for (const [x, y] of seeds) walkFrom(x, y);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (skel[y * w + x] && !visited[y * w + x]) walkFrom(x, y);
    }
  }
  return paths;
}

function upscaleRgba2x(rgba, w, h) {
  const nw = w * 2, nh = h * 2;
  const out = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(h - 1, y * 0.5);
    const y0 = Math.floor(sy), y1 = Math.min(h - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(w - 1, x * 0.5);
      const x0 = Math.floor(sx), x1 = Math.min(w - 1, x0 + 1);
      const fx = sx - x0;
      const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4;
      const i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
      const o = (y * nw + x) * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      out[o] = rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11;
      out[o + 1] = rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11;
      out[o + 2] = rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11;
      out[o + 3] = rgba[i00 + 3] * w00 + rgba[i10 + 3] * w10 + rgba[i01 + 3] * w01 + rgba[i11 + 3] * w11;
    }
  }
  return { rgba: out, width: nw, height: nh };
}

function sharpenRgba(rgba, w, h, amount = 0.85) {
  const out = new Uint8ClampedArray(rgba);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = (row + x) * 4;
      if (rgba[idx + 3] < 80) continue;
      for (let c = 0; c < 3; c++) {
        const center = rgba[idx + c];
        const avg = (
          rgba[((row - w) + x) * 4 + c] +
          rgba[((row + w) + x) * 4 + c] +
          rgba[(row + x - 1) * 4 + c] +
          rgba[(row + x + 1) * 4 + c]
        ) * 0.25;
        const v = center + (center - avg) * amount;
        out[idx + c] = v < 0 ? 0 : (v > 255 ? 255 : v);
      }
    }
  }
  return out;
}

function chaikinSmooth(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    out.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y, r: 0.75 * a.r + 0.25 * b.r });
    out.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y, r: 0.25 * a.r + 0.75 * b.r });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Trace a raster handwriting image (RGBA pixel buffer) into editable vector strokes.
 * Separates ink from background, groups strokes by color bucket, runs Zhang-Suen
 * centerline thinning + distance-transform width estimation, and simplifies curves.
 *
 * @param {Uint8ClampedArray|Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {{ targetWidthPt?: number, lightMode?: boolean, simplifyEps?: number }} [options]
 */
/**
 * Heal 1–3 px horizontal tile seams that iCloud web sometimes leaves in FallbackImage
 * rasters (a full row of background pixels cutting cleanly across ink strokes).
 */
export function healHorizontalTileSeams(rgba, width, height, bg = null) {
  if (!rgba?.length || width < 8 || height < 8) return 0;
  const b = bg || detectRasterBg(rgba, width, height);
  const rowInk = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let c = 0;
    const off = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = off + x * 4;
      if (rgba[i + 3] < 80) continue;
      if (Math.hypot(rgba[i] - b.r, rgba[i + 1] - b.g, rgba[i + 2] - b.b) > 55) c++;
    }
    rowInk[y] = c;
  }
  const isInk = (x, y) => {
    const i = (y * width + x) * 4;
    return rgba[i + 3] >= 80 && Math.hypot(rgba[i] - b.r, rgba[i + 1] - b.g, rgba[i + 2] - b.b) > 55;
  };
  let healed = 0;
  for (let y = 1; y < height - 1; y++) {
    if (rowInk[y] > 2) continue;
    let yEnd = y;
    while (yEnd + 1 < height - 1 && yEnd - y < 2 && rowInk[yEnd + 1] <= 2) yEnd++;
    const topY = y - 1;
    const botY = yEnd + 1;
    if (rowInk[topY] < 8 || rowInk[botY] < 8) { y = yEnd; continue; }
    let bridged = 0;
    for (let x = 0; x < width; x++) {
      if (isInk(x, topY) && isInk(x, botY)) bridged++;
    }
    if (bridged >= 8) {
      const span = botY - topY;
      for (let ry = y; ry <= yEnd; ry++) {
        const t = (ry - topY) / span;
        for (let x = 0; x < width; x++) {
          const i = (ry * width + x) * 4;
          const up = (topY * width + x) * 4;
          const dn = (botY * width + x) * 4;
          rgba[i] = Math.round(rgba[up] * (1 - t) + rgba[dn] * t);
          rgba[i + 1] = Math.round(rgba[up + 1] * (1 - t) + rgba[dn + 1] * t);
          rgba[i + 2] = Math.round(rgba[up + 2] * (1 - t) + rgba[dn + 2] * t);
          rgba[i + 3] = Math.round(rgba[up + 3] * (1 - t) + rgba[dn + 3] * t);
        }
        healed++;
      }
    }
    y = yEnd;
  }
  return healed;
}

export function traceRasterToStrokes(rgba, width, height, { targetWidthPt = 595.28, lightMode = true, simplifyEps, strokeWeight = 'normal', strokeScale = 1.0, smoothness = 0.5, tracerPreset = 'v8' } = {}) {
  if (!rgba?.length || width < 4 || height < 4) return null;
  const preset = tracerPreset === 'v6' || tracerPreset === 'v7' ? tracerPreset : 'v8';
  const eps = Number.isFinite(simplifyEps) ? simplifyEps : (preset === 'v7' ? 0.45 : 0.85);
  const useSharpen = preset === 'v8';
  const smoothClamped = Math.max(0, Math.min(1, Number.isFinite(Number(smoothness)) ? Number(smoothness) : 0.5));
  const sharpenAmt = Math.max(0.25, Math.min(1.4, 1.35 - smoothClamped * 0.9));
  const userStrokeScale = Math.max(0.5, Math.min(1.8, Number.isFinite(Number(strokeScale)) ? Number(strokeScale) : 1.0));
  const baseDist = preset === 'v6' ? 76 : (preset === 'v7' ? 66 : 64);
  const neutralDist = preset === 'v8' ? 112 : baseDist;
  let srcRgba = new Uint8ClampedArray(rgba), w = width, h = height;
  healHorizontalTileSeams(srcRgba, w, h);
  // Upscale low-res captures 2x for sub-pixel centerline precision on small text & exponents.
  if (w < 850 && w * h * 4 <= 8_000_000) {
    const up = upscaleRgba2x(srcRgba, w, h);
    srcRgba = useSharpen ? sharpenRgba(up.rgba, up.width, up.height, sharpenAmt) : up.rgba;
    w = up.width; h = up.height;
  }
  const bg = detectRasterBg(srcRgba, w, h);
  const n = w * h;
  // 7 buckets: 0 = neutral ink, 1..6 = hue sectors (red, orange/yellow, green, cyan, blue, purple)
  const masks = Array.from({ length: 7 }, () => new Uint8Array(n));
  const anyChromatic = new Uint8Array(n);
  const counts = new Int32Array(7);
  const sumR = new Float64Array(7);
  const sumG = new Float64Array(7);
  const sumB = new Float64Array(7);

  for (let p = 0, i = 0; p < n; p++, i += 4) {
    if (srcRgba[i + 3] < 80) continue;
    const r = srcRgba[i], g = srcRgba[i + 1], b = srcRgba[i + 2];
    const dist = Math.hypot(r - bg.r, g - bg.g, b - bg.b);
    if (dist < baseDist) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const chroma = max - min;
    let bucket = 0;
    if (chroma >= 22) {
      const [hue] = rgbToHsl(r, g, b);
      if (hue < 22 || hue >= 330) bucket = 1;    // red / pink
      else if (hue < 72) bucket = 2;             // orange / yellow
      else if (hue < 165) bucket = 3;            // green
      else if (hue < 205) bucket = 4;            // cyan
      else if (hue < 265) bucket = 5;            // blue
      else bucket = 6;                           // purple / magenta
      anyChromatic[p] = 1;
    } else if (dist < neutralDist) {
      // Higher threshold for neutral ink keeps tight letter loops (8, 6, e, a) open instead of fusing.
      continue;
    }
    masks[bucket][p] = 1;
    counts[bucket]++;
    sumR[bucket] += r;
    sumG[bucket] += g;
    sumB[bucket] += b;
  }

  // Remove anti-aliased fringe pixels in neutral bucket 0 that sit right next to chromatic ink
  // (prevents stray black speckles around colored letters).
  if (counts[0] > 0) {
    const m0 = masks[0];
    for (let y = 2; y < h - 2; y++) {
      const row = y * w;
      for (let x = 2; x < w - 2; x++) {
        const idx = row + x;
        if (!m0[idx]) continue;
        // If pixel is faint (low contrast) and within 2px of a chromatic stroke, drop from neutral bucket.
        const i = idx * 4;
        const dist = Math.hypot(srcRgba[i] - bg.r, srcRgba[i + 1] - bg.g, srcRgba[i + 2] - bg.b);
        if (dist < 135) {
          let nearChroma = false;
          for (let dy = -2; dy <= 2 && !nearChroma; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (anyChromatic[idx + dy * w + dx]) { nearChroma = true; break; }
            }
          }
          if (nearChroma) { m0[idx] = 0; counts[0]--; }
        }
      }
    }
  }

  const ptScale = targetWidthPt / w;
  const underStrokes = [];
  const penStrokes = [];

  for (let b = 0; b < 7; b++) {
    if (counts[b] < 8) continue;
    const avgR = sumR[b] / counts[b];
    const avgG = sumG[b] / counts[b];
    const avgB = sumB[b] / counts[b];
    let color;
    if (b === 0) {
      color = (bg.dark && lightMode) ? '#1a1c20' : hslToHex(0, 0, Math.max(0.08, Math.min(0.92, (0.2126 * avgR + 0.7152 * avgG + 0.0722 * avgB) / 255)));
    } else {
      const [hue, s, l] = rgbToHsl(avgR, avgG, avgB);
      color = (bg.dark && lightMode)
        ? hslToHex(hue, Math.min(0.92, Math.max(0.65, s)), Math.min(0.44, Math.max(0.28, 1 - l * 0.78)))
        : hslToHex(hue, Math.min(0.95, s * 1.1), l);
    }

    // For yellow/orange bucket (b === 2), detect filled highlighter boxes (high fill density & area)
    // and emit a single clean horizontal highlighter stroke instead of messy skeleton branches.
    if (b === 2) {
      const m2 = masks[2];
      const seen = new Uint8Array(n);
      const stack = [];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const start = y * w + x;
          if (!m2[start] || seen[start]) continue;
          seen[start] = 1;
          stack.push(start);
          let minX = x, maxX = x, minY = y, maxY = y;
          const pixels = [];
          while (stack.length) {
            const cur = stack.pop();
            pixels.push(cur);
            const cx = cur % w, cy = (cur / w) | 0;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                const ni = ny * w + nx;
                if (m2[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
              }
            }
          }
          const bw = maxX - minX + 1, bh = maxY - minY + 1;
          const fillRatio = pixels.length / Math.max(1, bw * bh);
          if (bw >= 24 && bh >= 16 && fillRatio >= 0.32) {
            // Clear these pixels from skeletonization and emit one clean highlighter stroke.
            for (const px of pixels) m2[px] = 0;
            const cy = (minY + maxY) * 0.5;
            const pad = Math.min(bw * 0.35, bh * 0.45);
            const hlW = Math.max(8, Math.min(60, bh * ptScale * 0.92));
            underStrokes.push({
              tool: 'marker',
              color: '#f2c94c',
              opacity: 0.42,
              width: Math.round(hlW * 100) / 100,
              points: [
                { x: Math.round((minX + pad) * ptScale * 100) / 100, y: Math.round(cy * ptScale * 100) / 100, p: 1 },
                { x: Math.round((maxX - pad) * ptScale * 100) / 100, y: Math.round(cy * ptScale * 100) / 100, p: 1 },
              ],
            });
          }
        }
      }
    }

    const dt = chamferDistance(masks[b], w, h);
    const skel = zhangSuenThin(masks[b], w, h);
    const paths = traceSkeletonPolylines(skel, dt, w, h);

    for (const rawPath of paths) {
      // Skip tiny 1-pixel stray dust specks
      if (rawPath.length <= 2) {
        const d0 = Math.hypot(rawPath[rawPath.length - 1].x - rawPath[0].x, rawPath[rawPath.length - 1].y - rawPath[0].y);
        if (d0 < 0.6 && rawPath[0].r < 1.8) continue;
      }
      const smoothed = chaikinSmooth(rdpSimplify(rawPath, eps * 0.8));
      const simp = rdpSimplify(smoothed, eps * 0.4);
      if (simp.length < 2) continue;
      const radii = rawPath.map((pt) => pt.r).sort((x, y) => x - y);
      const medR = radii[radii.length >> 1] || 1;
      // Exact Chamfer diameter: a k-pixel-wide stroke has center dt = (k + 1) / 2 => k = 2*dt - 1.
      const baseMult = preset === 'v8'
        ? (strokeWeight === 'thin' ? 0.9 : 1.18)
        : (preset === 'v7' ? (strokeWeight === 'thin' ? 0.95 : 1.15) : (strokeWeight === 'thin' ? 0.85 : 1.15));
      const weightMult = baseMult * userStrokeScale;
      const medDiamPx = Math.max(0.8, 2 * medR - 1);
      const strokeW = Math.max(0.8, Math.min(18, medDiamPx * weightMult * ptScale));
      const isHighlighter = b === 2 && strokeW > 9;
      const strokeObj = {
        tool: isHighlighter ? 'marker' : 'pen',
        color,
        opacity: isHighlighter ? 0.35 : 1,
        width: Math.round(strokeW * 100) / 100,
        points: simp.map((pt) => ({
          x: Math.round(pt.x * ptScale * 100) / 100,
          y: Math.round(pt.y * ptScale * 100) / 100,
          p: Math.max(0.45, Math.min(1.4, Math.max(0.7, 2 * pt.r - 1) / medDiamPx)),
        })),
      };
      if (isHighlighter) underStrokes.push(strokeObj);
      else penStrokes.push(strokeObj);
    }
  }

  const strokes = [...underStrokes, ...penStrokes];
  if (!strokes.length) return null;
  return {
    width: Math.round(targetWidthPt * 100) / 100,
    height: Math.round(h * ptScale * 100) / 100,
    originX: 0,
    originY: 0,
    strokes,
  };
}

/**
 * Browser helper: decode a PNG/JPEG data URL via Image + Canvas and trace it to editable vector strokes.
 */
export async function traceImageDataUrlToStrokes(dataUrl, options = {}) {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || !dataUrl) return null;
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const maxDim = 2400;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return traceRasterToStrokes(data, w, h, options);
}
