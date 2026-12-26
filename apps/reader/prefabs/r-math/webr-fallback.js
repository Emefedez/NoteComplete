// Lazy WebR (WebAssembly R) backup runner for Web & Mobile when no native
// Desktop R or Companion R bridge (`window.notecompleteRBridge`) is present.

const WEBR_CDN_URL = 'https://webr.r-wasm.org/latest/webr.mjs';
let webRPromise = null;

export function buildWebRFigureScript(rCode, { width = 480, height = 300, bg = '#ffffff' } = {}) {
  const wIn = Math.max(1.5, Math.min(20, (Number(width) || 480) / 72)).toFixed(3);
  const hIn = Math.max(1.5, Math.min(20, (Number(height) || 300) / 72)).toFixed(3);
  const safeBg = /^#[0-9a-fA-F]{6}$/.test(String(bg || '')) ? bg : '#ffffff';
  return [
    `grDevices::svg("/tmp/nc_plot.svg", width = ${wIn}, height = ${hIn}, bg = "${safeBg}")`,
    'tryCatch({',
    String(rCode || ''),
    '}, finally = { if (grDevices::dev.cur() > 1L) grDevices::dev.off() })',
  ].join('\n');
}

async function getWebR(onStatus) {
  if (webRPromise) return webRPromise;
  webRPromise = (async () => {
    onStatus?.('Loading WebR (in-browser R backup)…');
    const mod = await import(/* webpackIgnore: true */ WEBR_CDN_URL);
    const WebR = mod?.WebR || mod?.default;
    if (!WebR) throw new Error('WebR runtime could not be loaded.');
    const instance = new WebR();
    await instance.init();
    return instance;
  })().catch((err) => {
    webRPromise = null;
    throw err;
  });
  return webRPromise;
}

export async function evalFigureWithWebR({ rCode, width = 480, height = 300, bg = '#ffffff', onStatus = null } = {}) {
  if (typeof globalThis.WebAssembly !== 'object') {
    return { ok: false, error: 'WebAssembly is not available on this browser.' };
  }
  const webr = await getWebR(onStatus);
  onStatus?.('Running R in WebR…');
  const script = buildWebRFigureScript(rCode, { width, height, bg });
  const shelter = await new webr.Shelter();
  try {
    const captured = await shelter.captureR(script, {
      withAutoprint: true,
      captureStreams: true,
      captureConditions: false,
    });
    const stdout = (captured.output || [])
      .filter((o) => o.type === 'stdout' || o.type === 'stderr')
      .map((o) => o.data)
      .join('\n')
      .trim();
    let svg = '';
    try {
      const bytes = await webr.FS.readFile('/tmp/nc_plot.svg');
      svg = new TextDecoder().decode(bytes);
      try { await webr.FS.unlink('/tmp/nc_plot.svg'); } catch {   }
    } catch {
      svg = '';
    }
    if (!svg) {
      return { ok: false, stdout, error: stdout || 'WebR ran the script but no plot was produced.' };
    }
    return { ok: true, svg, stdout, engine: 'webr' };
  } finally {
    await shelter.purge();
  }
}
