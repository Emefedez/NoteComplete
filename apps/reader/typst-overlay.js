import { UNITS_PER_POINT } from './insert-pages.js';

export { UNITS_PER_POINT };

function normalizeSize(entry) {
  if (Array.isArray(entry)) {
    return { width: Number(entry[0]) || 0, height: Number(entry[1]) || 0 };
  }
  return {
    width: Number(entry?.width) || 0,
    height: Number(entry?.height) || 0,
  };
}

/**
 * Build an incremental recompile plan that updates a `.nfedit` overlay's PDF
 * backgrounds in-place while preserving existing user ink and any trailing pages.
 *
 * `pdfSizes` are in Noteful units (1 pt = `UNITS_PER_POINT`), as `{ width, height }`
 * objects (or `[width, height]` pairs).
 */
export function buildTypstRecompilePlan({
  existingPageCount = 0,
  pdfSizes = [],
  pdfResourceId = '',
  pdfBase64 = '',
} = {}) {
  const existing = Math.max(0, Math.floor(Number(existingPageCount) || 0));
  const sizes = Array.isArray(pdfSizes) ? pdfSizes.map(normalizeSize) : [];

  const pagesToInsert = [];
  for (let i = existing; i < sizes.length; i++) {
    pagesToInsert.push({
      afterPage: i - 1,
      width: sizes[i].width,
      height: sizes[i].height,
    });
  }

  const backgroundPages = sizes.map(({ width, height }, i) => ({
    page: i,
    size: [width, height],
    pdf: {
      resource: pdfResourceId,
      page_index: i,
      rect: [0, 0, width, height],
    },
  }));

  return {
    pagesToInsert,
    backgroundPages,
    pdf: { id: pdfResourceId, base64: pdfBase64 },
    extraExistingPages: Math.max(0, existing - sizes.length),
  };
}

/**
 * Derive the companion `.nfedit` overlay filename from a Typst filename.
 * E.g. `notes.typ` -> `notes.nfedit`.
 */
export function typstOverlayFileName(typstName) {
  const raw = String(typstName ?? '').trim();
  if (!raw) return 'Untitled.nfedit';
  if (/\.nfedit$/i.test(raw)) return raw;
  if (/\.typ$/i.test(raw)) return raw.replace(/\.typ$/i, '.nfedit');
  return `${raw}.nfedit`;
}
