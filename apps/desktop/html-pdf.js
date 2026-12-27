import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { A4_UNITS, paginateAndMeasureDom, tapeLinesFromNormalized } = await import(
  process.versions.electron ? './reader/exam-pagination.js' : '../reader/exam-pagination.js'
);
export { A4_UNITS, tapeLinesFromNormalized };

export const PAGINATE_AND_MEASURE_SCRIPT = `(() => {
  const { pages, tapes } = (${paginateAndMeasureDom.toString()})();
  return { pageCount: pages.length, tapes };
})()`;

export async function printHtmlToPrinter({ BrowserWindow, html, parent: owner = null, timeoutMs = 25000 }) {
  if (typeof BrowserWindow !== 'function') throw Error('Desktop printer unavailable.');
  // GTK/Wayland need a native transient parent for the print dialog. Prefer the window
  // that requested printing; fall back to the focused/only window when called directly.
  const parent = (owner && typeof owner.isDestroyed === 'function' && !owner.isDestroyed())
    ? owner
    : (typeof BrowserWindow.getFocusedWindow === 'function'
      ? (BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows?.()[0] || undefined)
      : undefined);
  const win = new BrowserWindow({
    // Printing from a hidden window trips an Electron/GTK CHECK and crashes the app on
    // Linux. A mapped, zero-opacity frameless surface parented to the requesting window
    // keeps GTK/Wayland happy without flashing a bare preview window behind the OS dialog.
    show: true,
    parent,
    width: 794,
    height: 1123,
    frame: false,
    opacity: 0,
    skipTaskbar: true,
    focusable: false,
    resizable: false,
    autoHideMenuBar: true,
    title: 'Print — NoteComplete',
    useContentSize: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: true,
    },
  });
  let timer, folder = '';
  const loadTimeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error('Timed out preparing the print dialog.')), timeoutMs);
  });
  try {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, targetUrl) => {
      if (!/^(data:text\/html|file:|about:blank)/.test(String(targetUrl))) event.preventDefault();
    });
    folder = await mkdtemp(path.join(tmpdir(), 'notecomplete-print-'));
    const file = path.join(folder, 'print.html');
    await writeFile(file, String(html || ''), 'utf8');
    await Promise.race([win.webContents.loadURL(pathToFileURL(file).href), loadTimeout]);
    clearTimeout(timer);
    // Wait for the compositor to map the window before invoking the native dialog;
    // on Wayland an unmapped surface makes GTK close (or CHECK-crash on) print().
    if (typeof win.isVisible === 'function' && !win.isVisible()) {
      await new Promise((resolve) => {
        const done = () => { clearTimeout(showTimer); resolve(); };
        const showTimer = setTimeout(done, 500);
        win.once?.('show', done);
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 80));
    await new Promise((resolve, reject) => {
      const ret = win.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
        // Electron reports a dismissed dialog as "Print job canceled", not just "canceled".
        // A user closing the dialog is a normal outcome, never an error to show in the app.
        const cancelled = /cancel/i.test(String(failureReason || ''));
        if (!success && failureReason && !cancelled) {
          reject(Error(String(failureReason)));
        } else {
          resolve();
        }
      });
      if (ret && typeof ret.then === 'function') ret.then(resolve, reject);
    });
  } finally {
    clearTimeout(timer);
    if (folder) await rm(folder, { recursive: true, force: true }).catch(() => {});
    if (!win.isDestroyed()) win.destroy();
  }
}

export async function renderHtmlToPdfWithTapes({ BrowserWindow, html, timeoutMs = 25000 }) {
  if (typeof BrowserWindow !== 'function') throw Error('Desktop PDF renderer unavailable.');
  const win = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    useContentSize: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: true,
    },
  });
  let timer, folder = '';
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error('Timed out rendering exam PDF.')), timeoutMs);
  });
  try {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, targetUrl) => {
      if (!/^(data:text\/html|file:|about:blank)/.test(String(targetUrl))) event.preventDefault();
    });
    folder = await mkdtemp(path.join(tmpdir(), 'notecomplete-pdf-'));
    const file = path.join(folder, 'print.html');
    await writeFile(file, String(html || ''), 'utf8');
    await Promise.race([win.webContents.loadURL(pathToFileURL(file).href), timeout]);
    const paginate = !String(html || '').includes('data-paginate="off"');
    const measured = paginate ? await Promise.race([
      win.webContents.executeJavaScript(PAGINATE_AND_MEASURE_SCRIPT, true),
      timeout,
    ]) : { pageCount: 0, tapes: [] };
    const pdfBytes = await Promise.race([
      win.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      }),
      timeout,
    ]);
    const count = Math.max(1, Number(measured?.pageCount) || 1);
    const sizes = Array.from({ length: count }, () => [...A4_UNITS]);
    return {
      pdf: new Uint8Array(pdfBytes),
      pageCount: count,
      sizes,
      tapes: tapeLinesFromNormalized(measured?.tapes, sizes),
    };
  } finally {
    clearTimeout(timer);
    if (folder) await rm(folder, { recursive: true, force: true }).catch(() => {});
    if (!win.isDestroyed()) win.destroy();
  }
}
