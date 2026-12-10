import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { desktopEntry, integrateLinux, mimeXml } from './linux-integration.js';

test('desktop entry passes file URLs and lists every type', () => {
  const e = desktopEntry('/opt/My Apps/NoteComplete.AppImage');
  assert.match(e, /Exec=env ELECTRON_OZONE_PLATFORM_HINT=auto "\/opt\/My Apps\/NoteComplete.AppImage" %U/);
  assert.match(e, /MimeType=application\/x-noteful;application\/x-nfedit;/);
  assert.match(e, /application\/pdf;/);
});
test('mime xml globs the own extensions', () => {
  const x = mimeXml();
  for (const g of ['*.noteful', '*.nfedit', '*.notecomp', '*.notecomplete', '*.notepart']) assert.ok(x.includes(`pattern="${g}"`), g);
});
test('integrates once and updates a changed icon without touching file associations', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'nc-int-'));
  const calls = [];
  const exec = async (f, a) => { calls.push([f, ...a]); return ''; };
  const iconPath = path.join(home, 'bundled.png');
  const iconTheme = path.join(home, '.local/share/icons/hicolor');
  const launcherIcon = path.join(iconTheme, '512x512/apps/notecomplete.png');
  const options = { appImage: '/x/NC.AppImage', iconPath, platform: 'linux', home, exec };
  const env = process.env.XDG_DATA_HOME; delete process.env.XDG_DATA_HOME;
  try {
    const original = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const updated = Buffer.concat([original, Buffer.from([1])]);
    await writeFile(iconPath, original);
    assert.equal(await integrateLinux(options), true);
    assert.deepEqual(calls.map(c => c[0]), ['gtk-update-icon-cache', 'update-mime-database', 'update-desktop-database', 'xdg-mime']);
    assert.deepEqual(await readFile(launcherIcon), original);
    assert.ok((await readFile(path.join(home, '.local/share/applications/notecomplete.desktop'), 'utf8')).includes('%U'));
    calls.length = 0;
    await writeFile(iconPath, updated);
    assert.equal(await integrateLinux(options), true);
    assert.deepEqual(await readFile(launcherIcon), updated);
    assert.deepEqual(calls.splice(0), [['gtk-update-icon-cache', '-f', '-t', iconTheme]]);
    assert.equal(await integrateLinux(options), false);
    assert.equal(calls.length, 0);
    assert.equal(await integrateLinux({ ...options, appImage: '' }), false);
  } finally {
    if (env !== undefined) process.env.XDG_DATA_HOME = env;
    await rm(home, { recursive: true, force: true });
  }
});
