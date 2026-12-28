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
