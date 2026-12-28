import { readFile, writeFile, rename, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = path.resolve(process.argv[2] || path.join(root, 'apps/desktop/reader'));
const built = await readFile(path.join(out, 'app.html')).then(() => true, () => false);
if (!built) await rename(path.join(out, 'index.html'), path.join(out, 'app.html'));
const tabs = (await readFile(path.join(root, 'apps/reader/tabs.html'), 'utf8')).replace('content="./index.html"', 'content="./app.html"');
await writeFile(path.join(out, 'index.html'), tabs);
const precache = JSON.parse(await readFile(path.join(out, 'precache.json'), 'utf8'));
// The native apps use the packaged entry page and the same hashed assets as the website.
await writeFile(path.join(out, 'reader-update.json'), JSON.stringify(precache) + '\n');
// Also publish desktop-update.json and its hashed JS/runtime files for fast partial desktop upgrades.
const desktopManifestPath = path.join(root, 'apps/desktop/desktop-manifest.json');
const desktopManifestRaw = await readFile(desktopManifestPath, 'utf8').catch(() => null);
if (desktopManifestRaw) {
  const desktopManifest = JSON.parse(desktopManifestRaw);
  await writeFile(path.join(out, 'desktop-update.json'), desktopManifestRaw);
  for (const rel of Object.keys(desktopManifest.files || {})) {
    const src = rel.startsWith('agent-runtime/')
      ? path.join(root, rel)
      : path.join(root, 'apps/desktop', rel);
    const dest = path.join(out, 'desktop-files', rel);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(src, dest);
  }
}
for (const name of ['index.html', 'app.html']) {
  precache.files[name] = createHash('sha256').update(await readFile(path.join(out, name))).digest('hex').slice(0, 16);
  if (!precache.shell.includes(name)) precache.shell.push(name);
}
await writeFile(path.join(out, 'precache.json'), JSON.stringify(precache) + '\n');
console.log(`Website built in ${path.relative(root, out) || '.'}: tabs at index.html.`);
