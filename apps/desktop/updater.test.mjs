import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { newer, latestRelease, pickAsset, parseSums, updater } from './updater.js';

test('versions compare numerically, pre-releases before their release', () => {
  assert.equal(newer('v1.0.10', '1.0.9'), true);
  assert.equal(newer('1.0.0', '1.0.0'), false);
  assert.equal(newer('1.1.0-beta.2', '1.1.0-beta.1'), true);
  assert.equal(newer('1.1.0', '1.1.0-beta.3'), true);
  assert.equal(newer('1.1.0-beta.1', '1.1.0'), false);
  assert.equal(newer('nonsense', '1.0.0'), false);
});

test('the newest non-draft release and this machine\'s installer are picked', () => {
  const releases = [{ tag_name: 'v1.1.0', draft: true }, { tag_name: 'v1.0.2', assets: [] }, { tag_name: 'v1.0.10', assets: [
    { name: 'NoteComplete-1.0.10-linux-x86_64.AppImage' }, { name: 'NoteComplete-1.0.10-linux-arm64.AppImage' }, { name: 'NoteComplete-1.0.10-mac-arm64.dmg' }, { name: 'NoteComplete Setup 1.0.10.exe' }] }];
  const r = latestRelease(releases);
  assert.equal(r.tag_name, 'v1.0.10');
  assert.equal(pickAsset(r, 'linux', 'arm64').name, 'NoteComplete-1.0.10-linux-arm64.AppImage');
  assert.equal(pickAsset(r, 'linux', 'x64').name, 'NoteComplete-1.0.10-linux-x86_64.AppImage');
  assert.equal(pickAsset(r, 'darwin', 'arm64').name, 'NoteComplete-1.0.10-mac-arm64.dmg');
  assert.equal(pickAsset(r, 'win32', 'x64').name, 'NoteComplete Setup 1.0.10.exe');
});

test('checksums are read from sha256sum output', () => {
  const sums = parseSums(`${'a'.repeat(64)}  ./NoteComplete-1.0.1-linux-arm64.AppImage\n${'b'.repeat(64)} *other.zip\n`);
  assert.equal(sums.get('NoteComplete-1.0.1-linux-arm64.AppImage'), 'a'.repeat(64));
  assert.equal(sums.get('other.zip'), 'b'.repeat(64));
});

test('an AppImage updates itself only with a matching checksum, keeping the old copy', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-update-'));
  const appImage = path.join(dir, 'NoteComplete.AppImage');
  await writeFile(appImage, 'old', { mode: 0o755 });
  const payload = Buffer.from('new build'), hash = createHash('sha256').update(payload).digest('hex');
  let sums = `${hash}  ./NoteComplete-1.2.0-linux-arm64.AppImage\n`;
  const release = { tag_name: 'v1.2.0', html_url: 'https://example/r', assets: [
    { name: 'NoteComplete-1.2.0-linux-arm64.AppImage', browser_download_url: 'asset', size: payload.length },
    { name: 'SHA256SUMS.txt', browser_download_url: 'sums' }] };
  const fetch = async url => url.includes('api.github.com') ? { ok: true, json: async () => [release] }
    : url === 'sums' ? { ok: true, text: async () => sums }
    : { ok: true, headers: new Map([['content-length', String(payload.length)]]), body: [payload] };
  const u = updater({ app: { getVersion: () => '1.0.0' }, fetch, stateFile: path.join(dir, 'state.json'), appImage, platform: 'linux', arch: 'arm64' });
  const found = await u.check({ manual: true });
  assert.deepEqual([found.version, found.install], ['1.2.0', 'appimage']);
  sums = `${'0'.repeat(64)}  ./NoteComplete-1.2.0-linux-arm64.AppImage\n`;
  await assert.rejects(u.install(), /checksum/);
  assert.equal(await readFile(appImage, 'utf8'), 'old');
  sums = `${hash}  ./NoteComplete-1.2.0-linux-arm64.AppImage\n`;
  const progress = [];
  assert.equal((await u.install(p => progress.push(p))).version, '1.2.0');
  assert.equal(await readFile(appImage, 'utf8'), 'new build');
  assert.equal(await readFile(`${appImage}.previous`, 'utf8'), 'old');
  assert.equal(progress.at(-1), 1);
  const same = updater({ app: { getVersion: () => '1.2.0' }, fetch, stateFile: path.join(dir, 's2.json'), appImage, platform: 'linux', arch: 'arm64' });
  assert.equal((await same.check({ manual: true })).version, undefined);
});

test('a release published soon after an empty check is found on the next open, an hour later', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-update-'));
  let releases = [], asked = 0, clock = Date.UTC(2026, 10, 1);
  const fetch = async () => { asked++; return { ok: true, json: async () => releases }; };
  const u = updater({ app: { getVersion: () => '1.0.18' }, fetch, stateFile: path.join(dir, 'state.json'), platform: 'win32', arch: 'x64', now: () => clock });
  assert.equal((await u.check()).version, undefined);
  releases = [{ tag_name: 'v1.1.0', html_url: 'r', assets: [{ name: 'NoteComplete-1.1.0-win-x64.exe' }] }];
  clock += 10 * 60 * 1000;
  assert.equal((await u.check()).recent, true);
  clock += 60 * 60 * 1000;
  const found = await u.check();
  assert.deepEqual([found.version, found.install, asked], ['1.1.0', 'page', 2]);
});

test('an AppImage restarts through a shell outside its mount, after this process ends', () => {
  const calls = [], spawned = [];
  const app = { getVersion: () => '1.0.0', releaseSingleInstanceLock: () => calls.push('unlock'), relaunch: () => calls.push('relaunch'), exit: code => calls.push(`exit ${code}`) };
  const spawn = (cmd, args, options) => { spawned.push({ cmd, args, options }); return { unref: () => calls.push('unref') }; };
  const env = { APPDIR: '/tmp/.mount_x', APPIMAGE: '/a/N.AppImage', ARGV0: 'N', OWD: '/w', ELECTRON_OZONE_PLATFORM_HINT: 'auto' };
  updater({ app, stateFile: '/nonexistent', appImage: '/a/N.AppImage', platform: 'linux', spawn, pid: 4242, env }).restart();
  assert.deepEqual(calls, ['unlock', 'unref', 'exit 0']);
  const [{ cmd, args, options }] = spawned;
  assert.equal(cmd, '/bin/sh');
  assert.deepEqual(args.slice(2), ['/a/N.AppImage', '4242']);
  assert.equal(options.detached, true);
  assert.deepEqual(options.env, { ELECTRON_OZONE_PLATFORM_HINT: 'auto' });
});

test('elsewhere the app restarts with app.relaunch', () => {
  const calls = [];
  const app = { getVersion: () => '1.0.0', relaunch: () => calls.push('relaunch'), exit: code => calls.push(`exit ${code}`) };
  updater({ app, stateFile: '/nonexistent', appImage: '', platform: 'darwin', spawn: () => assert.fail('no shell') }).restart();
  assert.deepEqual(calls, ['relaunch', 'exit 0']);
});

test('falls back to GitHub releases.atom and expanded_assets when api.github.com is rate-limited (403)', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-update-fallback-'));
  const atom = '<feed><entry><link href="https://github.com/Emefedez/NoteComplete/releases/tag/v1.3.0"/></entry></feed>';
  const expanded = '<a href="/Emefedez/NoteComplete/releases/download/v1.3.0/NoteComplete-1.3.0-linux-x86_64.AppImage">AppImage</a>';
  const fetch = async (url) => {
    if (url.includes('api.github.com')) return { ok: false, status: 403 };
    if (url.endsWith('/releases.atom')) return { ok: true, text: async () => atom };
    if (url.includes('/releases/expanded_assets/v1.3.0')) return { ok: true, text: async () => expanded };
    return { ok: false, status: 404 };
  };
  const u = updater({ app: { getVersion: () => '1.2.46' }, fetch, stateFile: path.join(dir, 'state.json'), appImage: '/tmp/NC.AppImage', platform: 'linux', arch: 'x64' });
  const found = await u.check({ manual: true });
  assert.equal(found.version, '1.3.0');
  assert.equal(found.install, 'appimage');
});

for (const [platform, arch, assetName] of [
  ['win32', 'x64', 'NoteComplete-2.0.0-win-x64.exe'],
  ['darwin', 'arm64', 'NoteComplete-2.0.0-mac-arm64.dmg'],
]) {
  test(`${platform} downloads only verified installers, cleans up failures and reuses a verified copy`, async t => {
    const dir = await mkdtemp(path.join(tmpdir(), 'nc-installer-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const downloads = path.join(dir, 'Downloads');
    const payload = Buffer.from('new version');
    const digest = createHash('sha256').update(payload).digest('hex');
    const asset = { name: assetName, browser_download_url: 'asset' };
    const release = { tag_name: 'v2.0.0', assets: [asset, { name: 'SHA256SUMS.txt', browser_download_url: 'sums' }] };
    let checksum = 'a'.repeat(64), assetRequests = 0, interrupted = false;
    const fetch = async url => {
      if (url.includes('api.github.com')) return { ok: true, json: async () => [release] };
      if (url === 'sums') return { ok: true, text: async () => `${checksum}  ${assetName}` };
      assetRequests++;
      return { ok: true, headers: new Map(), body: (async function* () {
        yield payload;
        if (interrupted) throw Error('disconnected');
      })() };
    };
    const app = { getVersion: () => '1.0.0', getPath: key => { assert.equal(key, 'downloads'); return downloads; } };
    const start = () => updater({ app, fetch, platform, arch, stateFile: path.join(dir, 'state.json') });
    const u = start();
    assert.equal((await u.check({ manual: true })).install, 'download');
    assert.equal((await u.stable()).install, 'download');
    await assert.rejects(u.install(), /checksum/);
    assert.deepEqual(await readdir(downloads), []);
    checksum = digest;
    interrupted = true;
    await assert.rejects(u.install(), /disconnected/);
    assert.deepEqual(await readdir(downloads), []);
    interrupted = false;
    const [one, two] = await Promise.all([u.install(), u.install()]);
    assert.deepEqual(one, two);
    assert.equal(one.version, '2.0.0');
    assert.equal(path.dirname(one.path), path.join(downloads, 'NoteComplete-update'));
    assert.equal(path.basename(one.path), assetName);
    assert.deepEqual(await readFile(one.path), payload);
    const restarted = start();
    await restarted.check({ manual: true });
    assert.deepEqual(await restarted.install(), one);
    assert.equal(assetRequests, 3);
    // Re-downloading replaces the installer inside the same NoteComplete-update folder.
    await writeFile(one.path, 'altered');
    const fresh = await restarted.install();
    assert.equal(fresh.path, one.path);
    assert.deepEqual(await readFile(fresh.path), payload);
    assert.deepEqual(await readdir(downloads), ['NoteComplete-update']);
    assert.deepEqual(await readdir(path.join(downloads, 'NoteComplete-update')), [assetName]);
  });
}

test('installer selection rejects mismatched architectures and path components', () => {
  const release = { tag_name: 'v2.0.0', assets: [
    { name: 'NoteComplete-2.0.0-win-arm64.exe' }, { name: '../NoteComplete-2.0.0-mac-x64.dmg' },
  ] };
  assert.equal(pickAsset(release, 'win32', 'x64'), null);
  assert.equal(pickAsset(release, 'darwin', 'x64'), null);
});
