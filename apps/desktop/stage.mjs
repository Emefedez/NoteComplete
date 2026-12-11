import { readFile, writeFile, rm, mkdir, copyFile, cp } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { isUtf8 } from 'node:buffer';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const source = fileURLToPath(new URL('../reader/', import.meta.url));
const destination = fileURLToPath(new URL('./reader/', import.meta.url));
const manifest = JSON.parse(await readFile(path.join(source, 'precache.json'), 'utf8'));
await rm(destination, { recursive: true, force: true });
for (const relative of [...Object.keys(manifest.files), 'precache.json']) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).some(part => part === '..')) throw Error('Invalid asset path');
  const output = path.join(destination, relative);
  await mkdir(path.dirname(output), { recursive: true });
  await copyFile(path.join(source, relative), output);
}
const { version } = JSON.parse(await readFile(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'));
const page = path.join(destination, 'index.html');
const html = await readFile(page, 'utf8');
const stamped = html.replace(/(id="homeVersion"[^>]*>)v[^<]*</, `$1v${version}<`);
if (stamped === html && !html.includes(`>v${version}<`)) throw Error('Home version badge not found in index.html');
await writeFile(page, stamped);
manifest.files['index.html'] = createHash('sha256').update(stamped).digest('hex').slice(0, 16);
// A reader can be reloaded only when the installed native code matches.
const repo = fileURLToPath(new URL('../../', import.meta.url));
async function nativeFingerprint(paths) {
  const { stdout: sources } = await promisify(execFile)('git', ['ls-files', '-z', '--', ...paths], { cwd: repo, encoding: 'utf8' });
  const hash = createHash('sha256');
  for (const name of sources.split('\0').filter(name => name && !/\.test\.m?js$|\.md$/.test(name))) {
    let content = await readFile(path.join(repo, name));
    if (name.endsWith('/package.json') || name.endsWith('/package-lock.json') || name.endsWith('/app.json')) {
      const config = JSON.parse(content);
      delete config.version;
      if (config.expo) delete config.expo.version;
      if (config.packages?.['']) delete config.packages[''].version;
      content = JSON.stringify(config);
    } else if (isUtf8(content) && !content.includes(0)) {
      content = content.toString('utf8').replace(/\r\n/g, '\n');
    }
    hash.update(name).update('\0').update(createHash('sha256').update(content).digest());
  }
  return hash.digest('hex');
}
manifest.version = version;
manifest.native = {
  desktop: await nativeFingerprint(['apps/desktop', 'agent-runtime', 'crates/noteful-cli', 'crates/noteful-core', 'crates/noteful-import', 'Cargo.toml', 'Cargo.lock']),
  mobile: await nativeFingerprint(['apps/mobile']),
};
await writeFile(path.join(destination, 'precache.json'), JSON.stringify(manifest) + '\n');

const runtimeSrc = fileURLToPath(new URL('../../agent-runtime/', import.meta.url));
const runtimeDst = fileURLToPath(new URL('./agent-runtime/', import.meta.url));
await rm(runtimeDst, { recursive: true, force: true });
await cp(runtimeSrc, runtimeDst, {
  recursive: true,
  filter: (src) => !src.includes(`${path.sep}tests`) && !/\.test\.m?js$/i.test(src),
});
console.log('Staged reader assets and agent-runtime; original notes and development dependencies excluded.');
