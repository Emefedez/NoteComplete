import { app } from 'electron';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const bundled = path.dirname(fileURLToPath(import.meta.url));
process.env.NOTECOMPLETE_BUNDLED_DIR = bundled;

function resolveStagedMain() {
  if (!app?.isPackaged) return null;
  try {
    const version = app.getVersion();
    if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
    const original = JSON.parse(readFileSync(path.join(bundled, 'desktop-manifest.json'), 'utf8'));
    if (original?.version !== version || !original?.native?.desktopShell) return null;
    const storage = path.join(app.getPath('userData'), 'desktop-updates');
    const saved = JSON.parse(readFileSync(path.join(storage, 'current.json'), 'utf8'));
    if (saved?.bundle !== version || !/^desktop-[a-zA-Z0-9]+$/.test(saved?.directory || '')) return null;
    const candidate = path.join(storage, saved.directory);
    const manifest = JSON.parse(readFileSync(path.join(candidate, 'desktop-manifest.json'), 'utf8'));
    if (manifest?.native?.desktopShell !== original.native.desktopShell) return null;
    const entry = path.join(candidate, 'main.js');
    return existsSync(entry) ? entry : null;
  } catch {
    return null;
  }
}

const stagedMain = resolveStagedMain();
if (stagedMain) {
  if (typeof registerHooks === 'function') {
    const bundledMainUrl = pathToFileURL(path.join(bundled, 'main.js')).href;
    registerHooks({
      resolve(specifier, context, nextResolve) {
        try {
          return nextResolve(specifier, context);
        } catch (err) {
          if (specifier && !specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.startsWith('node:') && !specifier.startsWith('file:') && specifier !== 'electron') {
            return nextResolve(specifier, { ...context, parentURL: bundledMainUrl });
          }
          throw err;
        }
      },
    });
  }
  try {
    await import(pathToFileURL(stagedMain).href);
  } catch (error) {
    console.error('Staged desktop update failed to load; falling back to bundled app:', error);
    await import('./main.js');
  }
} else {
  await import('./main.js');
}
