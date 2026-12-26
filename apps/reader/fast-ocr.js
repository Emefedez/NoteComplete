// Lightweight, opt-in Fast Search OCR engine & idle-yielding scheduler.
// Makes scanned/handwritten notebooks searchable with minimal CPU/battery cost.

export const FAST_OCR_STORAGE_KEY = 'notecomplete.fastSearchOcr';
export const FAST_OCR_MIN_PDF_WORDS = 20;
export const FAST_OCR_MAX_RETRIES = 1;
export const FAST_OCR_MAX_DIM = 960;

export function loadFastOcrEnabled(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(FAST_OCR_STORAGE_KEY);
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

export function saveFastOcrEnabled(enabled, storage = globalThis.localStorage) {
  const value = Boolean(enabled);
  try {
    storage?.setItem?.(FAST_OCR_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Ignore storage quota or private-mode failures.
  }
  return value;
}

function mapGet(collection, key) {
  if (!collection) return undefined;
  if (collection instanceof Map) return collection.get(key);
  if (collection instanceof Set) return collection.has(key) ? true : undefined;
  if (typeof collection === 'object' && Object.prototype.hasOwnProperty.call(collection, key)) {
    return collection[key];
  }
  return undefined;
}

function mapHas(collection, key) {
  if (!collection) return false;
  if (collection instanceof Map || collection instanceof Set) return collection.has(key);
  return typeof collection === 'object' && Object.prototype.hasOwnProperty.call(collection, key);
}

function isFastOcrCurrent(page, state) {
  if (page.hasFastOcr) {
    if (page.fastOcrRevision === undefined || page.fastOcrRevision === page.revision) {
      return true;
    }
  }
  const completed = state?.completed ?? state?.doneRevisions;
  if (completed && mapHas(completed, page.index)) {
    if (completed instanceof Set) return true;
    const rev = mapGet(completed, page.index);
    if (rev === undefined || rev === page.revision) return true;
  }
  return false;
}

function getFailureInfo(page, state) {
  const failures = state?.failures ?? state?.attempts;
  if (!failures || !mapHas(failures, page.index)) return null;
  const entry = mapGet(failures, page.index);
  if (typeof entry === 'number') {
    return { count: entry, lastAttemptAt: 0, revision: page.revision };
  }
  if (!entry || typeof entry !== 'object') return null;
  if (entry.revision !== undefined && page.revision !== undefined && entry.revision !== page.revision) {
    return null;
  }
  return {
    count: entry.count ?? 0,
    lastAttemptAt: entry.lastAttemptAt ?? 0,
    revision: entry.revision,
  };
}

export function isFastOcrPageEligible(page, state = {}) {
  if (!page || typeof page.index !== 'number') return false;
  const minPdfWords = state.minPdfWords ?? FAST_OCR_MIN_PDF_WORDS;
  if ((page.pdfWordCount ?? 0) >= minPdfWords) return false;
  if (page.hasFullOcr) return false;
  if (!page.hasContent) return false;
  if (isFastOcrCurrent(page, state)) return false;

  const inFlight = state.inFlight;
  if (inFlight !== undefined && inFlight !== null) {
    if (typeof inFlight === 'number' && inFlight === page.index) return false;
    if (mapHas(inFlight, page.index)) return false;
  }

  const failure = getFailureInfo(page, state);
  if (failure && failure.count > 0) {
    const maxRetries = state.maxRetries ?? FAST_OCR_MAX_RETRIES;
    if (failure.count >= maxRetries + 1) return false;
    const failCooldownMs = state.failCooldownMs ?? 30_000;
    const now = state.now ?? Date.now();
    if (failure.lastAttemptAt > 0 && now - failure.lastAttemptAt < failCooldownMs) {
      return false;
    }
  }
  return true;
}

// Pure, deterministic priority picker: expands outward from currentPage
// [currentPage, currentPage + 1, currentPage - 1, currentPage + 2, ...].
export function pickNextFastOcrPage(pages, currentPage = 0, state = {}) {
  if (!Array.isArray(pages) || pages.length === 0) return null;
  const maxPages = state.maxPagesPerSession;
  if (typeof maxPages === 'number' && maxPages >= 0 && (state.sessionCount ?? 0) >= maxPages) {
    return null;
  }

  const anchor = Number.isFinite(currentPage) ? currentPage : 0;
  const minPdfWords = state.minPdfWords ?? FAST_OCR_MIN_PDF_WORDS;
  const completed = state.completed ?? state.doneRevisions;
  const completedIsMap = completed instanceof Map;
  const completedIsSet = completed instanceof Set;
  const failures = state.failures ?? state.attempts;
  const failuresIsMap = failures instanceof Map;
  const inFlight = state.inFlight;
  const inFlightIsNum = typeof inFlight === 'number';
  const hasInFlightObj = inFlight !== undefined && inFlight !== null && !inFlightIsNum;
  const maxFailCount = (state.maxRetries ?? FAST_OCR_MAX_RETRIES) + 1;
  const failCooldownMs = state.failCooldownMs ?? 30_000;
  let now = state.now;

  let best = null;
  let bestDist = Infinity;

  for (let i = 0, len = pages.length; i < len; i++) {
    const page = pages[i];
    if (!page) continue;
    const idx = page.index;
    if (typeof idx !== 'number') continue;

    // Distance pruning BEFORE eligibility checks (cheapest filter first)
    const dist = idx >= anchor ? idx - anchor : anchor - idx;
    if (dist > bestDist || (dist === bestDist && best !== null && idx <= best.index)) {
      continue;
    }

    if ((page.pdfWordCount ?? 0) >= minPdfWords) continue;
    if (page.hasFullOcr) continue;
    if (!page.hasContent) continue;

    // isFastOcrCurrent inline
    if (page.hasFastOcr && (page.fastOcrRevision === undefined || page.fastOcrRevision === page.revision)) {
      continue;
    }
    if (completed) {
      if (completedIsMap) {
        if (completed.has(idx)) {
          const rev = completed.get(idx);
          if (rev === undefined || rev === page.revision) continue;
        }
      } else if (completedIsSet) {
        if (completed.has(idx)) continue;
      } else if (mapHas(completed, idx)) {
        const rev = mapGet(completed, idx);
        if (rev === undefined || rev === page.revision) continue;
      }
    }

    if (inFlightIsNum) {
      if (inFlight === idx) continue;
    } else if (hasInFlightObj && mapHas(inFlight, idx)) {
      continue;
    }

    if (failures) {
      let entry;
      let hasFail = false;
      if (failuresIsMap) {
        if (failures.has(idx)) {
          hasFail = true;
          entry = failures.get(idx);
        }
      } else if (mapHas(failures, idx)) {
        hasFail = true;
        entry = mapGet(failures, idx);
      }
      if (hasFail) {
        let count = 0;
        let lastAttemptAt = 0;
        if (typeof entry === 'number') {
          count = entry;
        } else if (entry && typeof entry === 'object') {
          if (entry.revision === undefined || page.revision === undefined || entry.revision === page.revision) {
            count = entry.count ?? 0;
            lastAttemptAt = entry.lastAttemptAt ?? 0;
          }
        }
        if (count > 0) {
          if (count >= maxFailCount) continue;
          if (lastAttemptAt > 0) {
            if (now === undefined) now = Date.now();
            if (now - lastAttemptAt < failCooldownMs) continue;
          }
        }
      }
    }

    best = page;
    bestDist = dist;
    if (dist === 0) return best;
  }

  return best;
}

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

function rgbaLuma(rgba, offset) {
  const a = rgba[offset + 3];
  if (a === 0) return 255;
  const luma = (77 * rgba[offset] + 150 * rgba[offset + 1] + 29 * rgba[offset + 2]) >> 8;
  if (a === 255) return luma;
  return ((luma * a + 255 * (255 - a)) / 255) | 0;
}

function lumaFromInt32LE(px) {
  const a = px >>> 24;
  if (a === 255) {
    return (77 * (px & 255) + 150 * ((px >> 8) & 255) + 29 * ((px >> 16) & 255)) >> 8;
  }
  if (a === 0) return 255;
  const luma = (77 * (px & 255) + 150 * ((px >> 8) & 255) + 29 * ((px >> 16) & 255)) >> 8;
  return ((luma * a + 255 * (255 - a)) / 255) | 0;
}

// Box/area-average downscaler that converts RGBA directly to a compact
// grayscale, contrast-normalized RGBA buffer capped at maxDim on the longest side.
export function downscaleGrayscale(srcRgba, srcW, srcH, maxDim = FAST_OCR_MAX_DIM) {
  if (!srcRgba || srcW <= 0 || srcH <= 0 || srcRgba.length < srcW * srcH * 4) {
    return {
      data: new Uint8ClampedArray(0),
      gray: new Uint8Array(0),
      width: 0,
      height: 0,
      scale: 1,
    };
  }

  const longest = srcW >= srcH ? srcW : srcH;
  const ratio = maxDim > 0 && longest > maxDim ? maxDim / longest : 1;
  const width = Math.max(1, Math.round(srcW * ratio));
  const height = Math.max(1, Math.round(srcH * ratio));
  const total = width * height;
  const gray = new Uint8Array(total);
  const histogram = new Uint32Array(256);

  const canUseInt32 =
    IS_LITTLE_ENDIAN &&
    srcRgba.buffer &&
    (srcRgba.byteOffset & 3) === 0;

  if (width === srcW && height === srcH) {
    if (canUseInt32) {
      const src32 = new Int32Array(srcRgba.buffer, srcRgba.byteOffset, total);
      for (let i = 0; i < total; i++) {
        const px = src32[i];
        const v = (px >> 24) === -1
          ? (77 * (px & 255) + 150 * ((px >> 8) & 255) + 29 * ((px >> 16) & 255)) >> 8
          : lumaFromInt32LE(px);
        gray[i] = v;
        histogram[v]++;
      }
    } else {
      for (let i = 0; i < total; i++) {
        const v = rgbaLuma(srcRgba, i * 4);
        gray[i] = v;
        histogram[v]++;
      }
    }
  } else if (canUseInt32) {
    const src32 = new Int32Array(srcRgba.buffer, srcRgba.byteOffset, srcW * srcH);
    const x0s = new Int32Array(width);
    const x1s = new Int32Array(width);
    const useQuad = srcW >= width * 2 || srcH >= height * 2;

    if (useQuad) {
      // 2x2 area-average box kernel (exact on 2x downscales, 4-corner box on >2x).
      for (let dx = 0; dx < width; dx++) {
        const x0 = ((dx * srcW) / width) | 0;
        const xEnd = (((dx + 1) * srcW) / width) | 0;
        x0s[dx] = x0;
        x1s[dx] = xEnd > x0 + 1 ? ((x0 + xEnd) >> 1) : x0;
      }
      for (let dy = 0; dy < height; dy++) {
        const y0 = ((dy * srcH) / height) | 0;
        const yEnd = (((dy + 1) * srcH) / height) | 0;
        const y1 = yEnd > y0 + 1 ? ((y0 + yEnd) >> 1) : y0;
        const row0 = y0 * srcW;
        const row1 = y1 * srcW;
        const dstRow = dy * width;
        for (let dx = 0; dx < width; dx++) {
          const xa = x0s[dx];
          const xb = x1s[dx];
          const p0 = src32[row0 + xa];
          const p1 = src32[row0 + xb];
          const p2 = src32[row1 + xa];
          const p3 = src32[row1 + xb];
          let v;
          if (((p0 & p1 & p2 & p3) >> 24) === -1) {
            const r = (p0 & 255) + (p1 & 255) + (p2 & 255) + (p3 & 255);
            const g = ((p0 >> 8) & 255) + ((p1 >> 8) & 255) + ((p2 >> 8) & 255) + ((p3 >> 8) & 255);
            const b = ((p0 >> 16) & 255) + ((p1 >> 16) & 255) + ((p2 >> 16) & 255) + ((p3 >> 16) & 255);
            v = (77 * r + 150 * g + 29 * b + 512) >> 10;
          } else if (((p0 | p1 | p2 | p3) >>> 24) === 0) {
            v = 255;
          } else {
            v = (lumaFromInt32LE(p0) + lumaFromInt32LE(p1) + lumaFromInt32LE(p2) + lumaFromInt32LE(p3) + 2) >> 2;
          }
          gray[dstRow + dx] = v;
          histogram[v]++;
        }
      }
    } else {
      // 2-point diagonal box kernel for <2x downscales (covers 100% of rows & cols).
      for (let dx = 0; dx < width; dx++) {
        const x0 = ((dx * srcW) / width) | 0;
        const xEnd = (((dx + 1) * srcW) / width) | 0;
        x0s[dx] = x0;
        x1s[dx] = xEnd > x0 + 1 ? xEnd - 1 : x0;
      }
      for (let dy = 0; dy < height; dy++) {
        const y0 = ((dy * srcH) / height) | 0;
        const yEnd = (((dy + 1) * srcH) / height) | 0;
        const y1 = yEnd > y0 + 1 ? yEnd - 1 : y0;
        const row0 = y0 * srcW;
        const row1 = y1 * srcW;
        const dstRow = dy * width;
        for (let dx = 0; dx < width; dx++) {
          const p0 = src32[row0 + x0s[dx]];
          const p1 = src32[row1 + x1s[dx]];
          let v;
          if (((p0 & p1) >> 24) === -1) {
            const r = (p0 & 255) + (p1 & 255);
            const g = ((p0 >> 8) & 255) + ((p1 >> 8) & 255);
            const b = ((p0 >> 16) & 255) + ((p1 >> 16) & 255);
            v = (77 * r + 150 * g + 29 * b + 256) >> 9;
          } else if (((p0 | p1) >>> 24) === 0) {
            v = 255;
          } else {
            v = (lumaFromInt32LE(p0) + lumaFromInt32LE(p1) + 1) >> 1;
          }
          gray[dstRow + dx] = v;
          histogram[v]++;
        }
      }
    }
  } else {
    const xStarts = new Int32Array(width);
    const xEnds = new Int32Array(width);
    const xCounts = new Int32Array(width);
    for (let dx = 0; dx < width; dx++) {
      const x0 = Math.floor((dx * srcW) / width);
      const x1 = Math.max(x0 + 1, Math.min(srcW, Math.floor(((dx + 1) * srcW) / width)));
      xStarts[dx] = x0;
      xEnds[dx] = x1;
      xCounts[dx] = x1 - x0;
    }
    const rowSum = new Uint32Array(width);
    for (let dy = 0; dy < height; dy++) {
      const y0 = Math.floor((dy * srcH) / height);
      const y1 = Math.max(y0 + 1, Math.min(srcH, Math.floor(((dy + 1) * srcH) / height)));
      const yCount = y1 - y0;
      rowSum.fill(0);
      for (let sy = y0; sy < y1; sy++) {
        const rowOff = sy * srcW * 4;
        for (let dx = 0; dx < width; dx++) {
          let s = 0;
          for (let sx = xStarts[dx], x1 = xEnds[dx]; sx < x1; sx++) {
            s += rgbaLuma(srcRgba, rowOff + sx * 4);
          }
          rowSum[dx] += s;
        }
      }
      const dstRow = dy * width;
      for (let dx = 0; dx < width; dx++) {
        const count = yCount * xCounts[dx];
        const v = ((rowSum[dx] + (count >> 1)) / count) | 0;
        gray[dstRow + dx] = v;
        histogram[v]++;
      }
    }
  }

  // Lightweight percentile contrast stretch when real contrast exists.
  const findPercentile = (fraction) => {
    const target = total * fraction;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += histogram[i];
      if (acc >= target) return i;
    }
    return 255;
  };
  const low = findPercentile(0.02);
  const high = findPercentile(0.98);
  const stretch = high - low >= 16;
  const span = high - low;

  const data = new Uint8ClampedArray(total * 4);
  if (IS_LITTLE_ENDIAN) {
    const data32 = new Uint32Array(data.buffer);
    if (histogram[low] === total) {
      data32.fill((0xFF000000 | (low << 16) | (low << 8) | low) >>> 0);
    } else if (stretch) {
      const lut8 = new Uint8Array(256);
      const lut32 = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        const v = i <= low ? 0 : i >= high ? 255 : Math.round(((i - low) * 255) / span);
        lut8[i] = v;
        lut32[i] = (0xFF000000 | (v << 16) | (v << 8) | v) >>> 0;
      }
      for (let i = 0; i < total; i++) {
        const raw = gray[i];
        gray[i] = lut8[raw];
        data32[i] = lut32[raw];
      }
    } else {
      const lut32 = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        lut32[i] = (0xFF000000 | (i << 16) | (i << 8) | i) >>> 0;
      }
      for (let i = 0; i < total; i++) {
        data32[i] = lut32[gray[i]];
      }
    }
  } else {
    const lut8 = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      lut8[i] = stretch
        ? (i <= low ? 0 : i >= high ? 255 : Math.round(((i - low) * 255) / span))
        : i;
    }
    for (let i = 0; i < total; i++) {
      const v = lut8[gray[i]];
      if (stretch) gray[i] = v;
      const o = i * 4;
      data[o] = v;
      data[o + 1] = v;
      data[o + 2] = v;
      data[o + 3] = 255;
    }
  }

  return { data, gray, width, height, scale: width / srcW };
}

// Fast variance + active-contrast-pixel check to skip blank or uniform pages
// without invoking Tesseract. Accepts either grayscale (w*h) or RGBA (w*h*4).
export function hasReadableContent(grayOrRgba, w, h, options = {}) {
  if (!grayOrRgba || w <= 0 || h <= 0) return false;
  const total = w * h;
  const isRgba = grayOrRgba.length >= total * 4;
  if (!isRgba && grayOrRgba.length < total) return false;

  const minContrastDelta = options.minContrastDelta ?? 28;
  const minActiveRatio = options.minActiveRatio ?? 0.0002;
  const minActivePixels = options.minActivePixels ?? 16;
  const minVariance = options.minVariance ?? 12;

  const effectiveMinPixels = Math.min(minActivePixels, Math.max(4, Math.floor(total * 0.005)));
  const requiredActive = Math.max(effectiveMinPixels, Math.ceil(total * minActiveRatio));

  let sum = 0;
  let sumSq = 0;
  if (isRgba) {
    const canUseInt32 =
      IS_LITTLE_ENDIAN &&
      grayOrRgba.buffer &&
      (grayOrRgba.byteOffset & 3) === 0;
    if (canUseInt32) {
      const src32 = new Int32Array(grayOrRgba.buffer, grayOrRgba.byteOffset, total);
      const bgPx = src32[0];
      const bgV = lumaFromInt32LE(bgPx);
      let bgCount = 0;
      for (let i = 0; i < total; i++) {
        const px = src32[i];
        if (px === bgPx) {
          bgCount++;
          continue;
        }
        const v = (px >> 24) === -1
          ? (77 * (px & 255) + 150 * ((px >> 8) & 255) + 29 * ((px >> 16) & 255)) >> 8
          : lumaFromInt32LE(px);
        sum += v;
        sumSq += v * v;
      }
      if (bgCount === total) return false;
      sum += bgCount * bgV;
      sumSq += bgCount * bgV * bgV;
    } else {
      for (let i = 0; i < total; i++) {
        const v = rgbaLuma(grayOrRgba, i * 4);
        sum += v;
        sumSq += v * v;
      }
    }
  } else {
    const canUseU32 =
      grayOrRgba.buffer &&
      (grayOrRgba.byteOffset & 3) === 0 &&
      total >= 16;
    if (canUseU32) {
      const n32 = total >> 2;
      const u32 = new Uint32Array(grayOrRgba.buffer, grayOrRgba.byteOffset, n32);
      const firstByte = grayOrRgba[0];
      const bgWord = (firstByte | (firstByte << 8) | (firstByte << 16) | (firstByte << 24)) >>> 0;

      // 16-byte unrolled uniform-page fast scan (breaks immediately on first non-bg word)
      let i = 0;
      const n4 = n32 & ~3;
      for (; i < n4; i += 4) {
        if ((u32[i] ^ bgWord) | (u32[i + 1] ^ bgWord) | (u32[i + 2] ^ bgWord) | (u32[i + 3] ^ bgWord)) {
          break;
        }
      }
      let bgWords = i;
      for (; i < n32; i++) {
        const word = u32[i];
        if (word === bgWord) {
          bgWords++;
          continue;
        }
        const b0 = word & 255;
        const b1 = (word >>> 8) & 255;
        const b2 = (word >>> 16) & 255;
        const b3 = word >>> 24;
        sum += b0 + b1 + b2 + b3;
        sumSq += b0 * b0 + b1 * b1 + b2 * b2 + b3 * b3;
      }
      for (let j = n32 << 2; j < total; j++) {
        const v = grayOrRgba[j];
        sum += v;
        sumSq += v * v;
      }
      if (bgWords === n32 && (total & 3) === 0) return false;
      const bgPixels = bgWords * 4;
      sum += bgPixels * firstByte;
      sumSq += bgPixels * firstByte * firstByte;
    } else {
      for (let i = 0; i < total; i++) {
        const v = grayOrRgba[i];
        sum += v;
        sumSq += v * v;
      }
    }
  }

  const mean = sum / total;
  const variance = Math.max(0, sumSq / total - mean * mean);
  if (variance < minVariance) return false;

  const lo = mean - minContrastDelta;
  const hi = mean + minContrastDelta;
  let active = 0;
  if (isRgba) {
    const canUseInt32 =
      IS_LITTLE_ENDIAN &&
      grayOrRgba.buffer &&
      (grayOrRgba.byteOffset & 3) === 0;
    if (canUseInt32) {
      const src32 = new Int32Array(grayOrRgba.buffer, grayOrRgba.byteOffset, total);
      for (let i = 0; i < total; i++) {
        const px = src32[i];
        const v = (px >> 24) === -1
          ? (77 * (px & 255) + 150 * ((px >> 8) & 255) + 29 * ((px >> 16) & 255)) >> 8
          : lumaFromInt32LE(px);
        if (v <= lo || v >= hi) {
          if (++active >= requiredActive) return true;
        }
      }
    } else {
      for (let i = 0; i < total; i++) {
        const v = rgbaLuma(grayOrRgba, i * 4);
        if (v <= lo || v >= hi) {
          if (++active >= requiredActive) return true;
        }
      }
    }
  } else {
    for (let i = 0; i < total; i++) {
      const v = grayOrRgba[i];
      if (v <= lo || v >= hi) {
        if (++active >= requiredActive) return true;
      }
    }
  }

  return active >= requiredActive;
}

// Idle-yielding, activity-aware single-concurrency scheduler for Fast Search OCR.
export function createFastOcrScheduler(host = {}, options = {}) {
  const cfg = { ...host, ...options };
  const getPages = typeof cfg.getPages === 'function' ? cfg.getPages : () => [];
  const getCurrentPage = typeof cfg.getCurrentPage === 'function' ? cfg.getCurrentPage : () => 0;
  const isBusy = typeof cfg.isBusy === 'function' ? cfg.isBusy : () => false;
  const recognizeFast = typeof cfg.recognizeFast === 'function' ? cfg.recognizeFast : async () => {};
  const onStatus = typeof cfg.onStatus === 'function' ? cfg.onStatus : () => {};

  const cooldownMs = cfg.cooldownMs ?? 600;
  const idleResumeMs = cfg.idleResumeMs ?? 1500;
  const idleTimeoutMs = cfg.idleTimeoutMs ?? 250;
  const failCooldownMs = cfg.failCooldownMs ?? 5000;
  const maxRetries = cfg.maxRetries ?? FAST_OCR_MAX_RETRIES;
  const maxPagesPerSession = cfg.maxPagesPerSession ?? Infinity;
  const minPdfWords = cfg.minPdfWords ?? FAST_OCR_MIN_PDF_WORDS;
  const now = typeof cfg.now === 'function' ? cfg.now : () => Date.now();

  const requestIdle = typeof cfg.scheduleIdle === 'function'
    ? cfg.scheduleIdle
    : (cb) => {
        if (typeof globalThis.requestIdleCallback === 'function') {
          return { kind: 'idle', id: globalThis.requestIdleCallback(cb, { timeout: idleTimeoutMs }) };
        }
        return { kind: 'timer', id: setTimeout(cb, 0) };
      };
  const cancelIdle = typeof cfg.cancelIdle === 'function'
    ? cfg.cancelIdle
    : (handle) => {
        if (!handle) return;
        if (handle.kind === 'idle' && typeof globalThis.cancelIdleCallback === 'function') {
          globalThis.cancelIdleCallback(handle.id);
        } else if (handle.kind === 'timer') {
          clearTimeout(handle.id);
        }
      };

  let enabled = Boolean(cfg.enabled);
  let disposed = false;
  let running = false;
  let paused = false;
  let reason = enabled ? 'idle' : 'disabled';
  let activePage = null;
  let activeAbort = null;
  let sessionCount = 0;
  let lastActivityAt = 0;
  let runToken = 0;

  let cooldownTimer = null;
  let resumeTimer = null;
  let idleHandle = null;

  const completed = new Map();
  const failures = new Map();

  function clearTimers() {
    if (cooldownTimer !== null) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }
    if (resumeTimer !== null) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    if (idleHandle !== null) {
      cancelIdle(idleHandle);
      idleHandle = null;
    }
  }

  function pickerState() {
    return {
      completed,
      failures,
      inFlight: activePage,
      maxRetries,
      failCooldownMs,
      maxPagesPerSession,
      sessionCount,
      minPdfWords,
      now: now(),
    };
  }

  function computeProgress() {
    const pages = getPages() || [];
    const state = pickerState();
    let total = 0;
    let done = 0;
    for (const page of pages) {
      if (!page || typeof page.index !== 'number') continue;
      if ((page.pdfWordCount ?? 0) >= minPdfWords) continue;
      if (page.hasFullOcr) continue;
      if (!page.hasContent) continue;
      total++;
      if (isFastOcrCurrent(page, state)) done++;
    }
    return { done, total };
  }

  function getStatus() {
    const { done, total } = computeProgress();
    return {
      enabled,
      running,
      paused,
      done,
      total,
      currentPage: activePage,
      reason,
    };
  }

  function emitStatus(nextReason = reason) {
    reason = nextReason;
    onStatus(getStatus());
  }

  function scheduleResume(delayMs) {
    if (disposed || !enabled) return;
    if (resumeTimer !== null) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    const token = runToken;
    const wait = Math.max(0, delayMs);
    resumeTimer = setTimeout(() => {
      resumeTimer = null;
      if (disposed || !enabled || token !== runToken) return;
      const sinceActivity = lastActivityAt > 0 ? now() - lastActivityAt : Infinity;
      if (sinceActivity < idleResumeMs) {
        scheduleResume(idleResumeMs - sinceActivity);
        return;
      }
      if (isBusy()) {
        paused = true;
        emitStatus('busy');
        scheduleResume(idleResumeMs);
        return;
      }
      paused = false;
      if (!running) {
        scheduleIdleStep();
      }
    }, wait);
  }

  function scheduleCooldown(delayMs) {
    if (disposed || !enabled || running || paused) return;
    if (cooldownTimer !== null) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }
    if (delayMs <= 0) {
      scheduleIdleStep();
      return;
    }
    const token = runToken;
    cooldownTimer = setTimeout(() => {
      cooldownTimer = null;
      if (disposed || !enabled || running || paused || token !== runToken) return;
      scheduleIdleStep();
    }, delayMs);
  }

  function scheduleIdleStep() {
    if (disposed || !enabled || running || paused) return;
    if (idleHandle !== null) return;
    const token = runToken;
    idleHandle = requestIdle(() => {
      idleHandle = null;
      if (disposed || !enabled || running || paused || token !== runToken) return;
      void step(token);
    });
  }

  function nextRetryDelayMs(pages, state) {
    let soonest = Infinity;
    for (const page of pages) {
      if (!page || typeof page.index !== 'number') continue;
      if ((page.pdfWordCount ?? 0) >= minPdfWords || page.hasFullOcr || !page.hasContent) continue;
      if (isFastOcrCurrent(page, state)) continue;
      const failure = getFailureInfo(page, state);
      if (failure && failure.count > 0 && failure.count < maxRetries + 1 && failure.lastAttemptAt > 0) {
        const remaining = failCooldownMs - (state.now - failure.lastAttemptAt);
        if (remaining > 0 && remaining < soonest) soonest = remaining;
      }
    }
    return Number.isFinite(soonest) ? soonest : null;
  }

  async function step(token) {
    if (disposed || !enabled || running || token !== runToken) return;

    const sinceActivity = lastActivityAt > 0 ? now() - lastActivityAt : Infinity;
    if (sinceActivity < idleResumeMs) {
      paused = true;
      emitStatus('activity');
      scheduleResume(idleResumeMs - sinceActivity);
      return;
    }

    if (isBusy()) {
      paused = true;
      emitStatus('busy');
      scheduleResume(idleResumeMs);
      return;
    }

    paused = false;
    const pages = getPages() || [];
    const state = pickerState();
    const next = pickNextFastOcrPage(pages, getCurrentPage(), state);

    if (!next) {
      if (Number.isFinite(maxPagesPerSession) && sessionCount >= maxPagesPerSession) {
        emitStatus('cap');
        return;
      }
      const retryDelay = nextRetryDelayMs(pages, state);
      if (retryDelay !== null) {
        emitStatus('retry-wait');
        scheduleCooldown(retryDelay);
        return;
      }
      emitStatus('complete');
      return;
    }

    running = true;
    activePage = next.index;
    const controller = new AbortController();
    activeAbort = controller;
    emitStatus('running');

    try {
      await recognizeFast(next.index, controller.signal);
      if (token === runToken && !disposed && !controller.signal.aborted) {
        completed.set(next.index, next.revision);
        failures.delete(next.index);
        sessionCount++;
      }
    } catch {
      if (token === runToken && !disposed && !controller.signal.aborted) {
        const prev = getFailureInfo(next, { failures });
        failures.set(next.index, {
          count: (prev?.count ?? 0) + 1,
          lastAttemptAt: now(),
          revision: next.revision,
        });
      }
    } finally {
      if (token === runToken) {
        running = false;
        activePage = null;
        activeAbort = null;
      }
    }

    if (disposed || !enabled || token !== runToken) return;

    if (paused) {
      emitStatus(reason || 'activity');
      const remaining = lastActivityAt > 0 ? Math.max(0, idleResumeMs - (now() - lastActivityAt)) : idleResumeMs;
      scheduleResume(remaining);
      return;
    }

    const postPages = getPages() || [];
    const postState = pickerState();
    const upcoming = pickNextFastOcrPage(postPages, getCurrentPage(), postState);
    if (upcoming) {
      emitStatus('cooldown');
      scheduleCooldown(cooldownMs);
    } else if (Number.isFinite(maxPagesPerSession) && sessionCount >= maxPagesPerSession) {
      emitStatus('cap');
    } else {
      const retryDelay = nextRetryDelayMs(postPages, postState);
      if (retryDelay !== null) {
        emitStatus('retry-wait');
        scheduleCooldown(retryDelay);
      } else {
        emitStatus('complete');
      }
    }
  }

  function setEnabled(nextEnabled) {
    if (disposed) return;
    const target = Boolean(nextEnabled);
    if (target === enabled) return;
    enabled = target;
    if (!enabled) {
      runToken++;
      clearTimers();
      if (activeAbort) {
        activeAbort.abort();
        activeAbort = null;
      }
      running = false;
      paused = false;
      activePage = null;
      emitStatus('disabled');
      return;
    }
    paused = false;
    emitStatus('idle');
    scheduleCooldown(0);
  }

  function noteActivity(activityReason = 'activity') {
    if (disposed) return;
    lastActivityAt = now();
    if (!enabled) return;
    if (cooldownTimer !== null) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }
    if (idleHandle !== null) {
      cancelIdle(idleHandle);
      idleHandle = null;
    }
    paused = true;
    emitStatus(activityReason);
    scheduleResume(idleResumeMs);
  }

  function kick() {
    if (disposed || !enabled) return;
    if (running) return;
    const sinceActivity = lastActivityAt > 0 ? now() - lastActivityAt : Infinity;
    if (sinceActivity < idleResumeMs) {
      paused = true;
      scheduleResume(idleResumeMs - sinceActivity);
      return;
    }
    if (isBusy()) {
      paused = true;
      emitStatus('busy');
      scheduleResume(idleResumeMs);
      return;
    }
    paused = false;
    if (cooldownTimer !== null) {
      clearTimeout(cooldownTimer);
      cooldownTimer = null;
    }
    scheduleIdleStep();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    enabled = false;
    runToken++;
    clearTimers();
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    running = false;
    paused = false;
    activePage = null;
    emitStatus('disposed');
  }

  if (enabled) {
    scheduleCooldown(0);
  }

  return {
    setEnabled,
    kick,
    noteActivity,
    dispose,
    getStatus,
  };
}
