import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  ALTSTORE_SOURCE_URL,
  createIosSigner,
  findDisableHeartbeatNetmuxdPids,
  installNoteCompleteWithPymobiledevice,
  isExpiredAppleSessionError,
  isTransientAppleGsaError,
  isTwoFactorPrompt,
  isUnixSocketAlive,
  SEVEN_DAYS_MS,
} from './ios-signer.js';
import { startAgentBridgeServer } from '../../agent-runtime/api/bridge-server.js';
import { MockAgentRuntime } from '../../agent-runtime/core/mock-runtime.js';

async function makeTempState() {
  const dir = await mkdtemp(path.join(tmpdir(), 'nc-ios-signer-'));
  return { stateDir: dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

test('a disconnect after upload only reports success once the iPad confirms the refresh', async () => {
  const id = 'com.notecomplete.viewer.TEAM123';
  const old = { CFBundleShortVersionString: '2.1.67', SequenceNumber: 40, ProfileValidated: true };
  const refreshed = { ...old, SequenceNumber: 41 };
  const connection = ['--usbmux', '/test.sock', '--udid', 'test-ipad'];
  const cases = [
    { before: {}, after: { [id]: refreshed }, recovered: true },
    { before: { [id]: old }, after: { [id]: refreshed }, recovered: true },
    { before: { [id]: old }, after: { [id]: old }, recovered: false },
    { before: {}, after: { [id]: { ...refreshed, IsPlaceholder: true } }, recovered: false },
    { before: {}, after: { [id]: { ...refreshed, ProfileValidated: false } }, recovered: false },
    { before: {}, after: { [id]: { ...refreshed, CFBundleShortVersionString: '2.1.66' } }, recovered: false },
    { before: null, after: { [id]: refreshed }, recovered: false },
  ];
  for (const { before, after, recovered } of cases) {
    let queries = 0;
    let installs = 0;
    const runExec = async (bin, args) => {
      assert.equal(bin, 'pymobiledevice3');
      if (args[1] === 'list') {
        assert.deepEqual(args.slice(2), ['--type', 'User', ...connection]);
        const apps = queries++ ? after : before;
        if (!apps) throw Error('Device unavailable');
        return { stdout: JSON.stringify(apps), stderr: '' };
      }
      assert.deepEqual(args, ['apps', 'install', ...connection, 'signed.ipa']);
      installs++;
      throw Object.assign(Error('exit code 1'), {
        stderr: 'INFO Upload complete.\nERROR Connection was terminated abruptly.',
      });
    };
    const result = await installNoteCompleteWithPymobiledevice(
      runExec, 'pymobiledevice3', connection, 'signed.ipa', 'v2.1.67', { wait: async () => {} },
    );
    assert.equal(result.ok, recovered);
    assert.equal(installs, 1);
    if (recovered) assert.equal(result.recovered, true);
    else assert.match(result.message, /could not be confirmed/);
  }
});

test('detectTools and listDevices parse idevice_id and ideviceinfo cleanly', async () => {
  const { stateDir, cleanup } = await makeTempState();
  try {
    const installedTools = new Map([
      ['idevice_id', '/usr/bin/idevice_id'],
      ['ideviceinfo', '/usr/bin/ideviceinfo'],
      ['altserver', '/usr/local/bin/altserver'],
      ['usbmuxd', '/usr/sbin/usbmuxd'],
    ]);

    const mockExec = async (cmd, args) => {
      if (cmd === 'which' || cmd === 'where') {
        const found = installedTools.get(args[0]);
        if (!found) throw Error(`not found: ${args[0]}`);
        return { stdout: `${found}\n`, stderr: '' };
      }
      if (cmd.endsWith('idevice_id') && args[0] === '-l') {
        return { stdout: '00008110-0011223344556677\n00008110-0011223344556677\n', stderr: '' };
      }
      if (cmd.endsWith('ideviceinfo') && args.includes('DeviceName')) {
        return { stdout: "Alex's iPad Pro\n", stderr: '' };
      }
      throw Error(`unexpected command: ${cmd} ${args.join(' ')}`);
    };

    const signer = createIosSigner({ stateDir, execFile: mockExec, platform: 'linux' });
    const tools = await signer.detectTools();
    assert.equal(tools.idevice_id.installed, true);
    assert.equal(tools.altserver.installed, true);
    assert.equal(tools.netmuxd.installed, false);
    assert.equal(tools.SideServer.installed, false);

    const devices = await signer.listDevices();
    assert.deepEqual(devices, [{ udid: '00008110-0011223344556677', name: "Alex's iPad Pro" }]);
  } finally {
    await cleanup();
  }
});

test('status computes needsRefresh for 7-day expiry window and exposes altStoreSourceUrl', async () => {
  const { stateDir, cleanup } = await makeTempState();
  try {
    let clock = 1_700_000_000_000;
    const mockExec = async () => { throw Error('not installed'); };
    const signer = createIosSigner({ stateDir, execFile: mockExec, now: () => clock, platform: 'linux' });

    const initial = await signer.status();
    assert.equal(initial.altStoreSourceUrl, ALTSTORE_SOURCE_URL);
    assert.equal(initial.needsRefresh, false);
    assert.deepEqual(initial.devices, []);

    await signer.recordSign('UDID-IPAD-1', 'v2.1.22');

    // 2 days later -> still healthy
    clock += 2 * 24 * 60 * 60 * 1000;
    const mid = await signer.status();
    assert.equal(mid.needsRefresh, false);
    assert.equal(mid.signingHistory.length, 1);
    assert.equal(mid.signingHistory[0].needsRefresh, false);

    // 5.5 days after sign (within 48h of 7-day expiry) -> needsRefresh = true
    clock += 3.5 * 24 * 60 * 60 * 1000;
    const due = await signer.status();
    assert.equal(due.needsRefresh, true);
    assert.equal(due.signingHistory[0].needsRefresh, true);
    assert.equal(due.signingHistory[0].expiresAt - due.signingHistory[0].signedAt, SEVEN_DAYS_MS);
  } finally {
    await cleanup();
  }
});

test('fetchLatestIpa caches IPA and refreshDevice handles missing tools, missing creds, and successful sign', async () => {
  const { stateDir, cleanup } = await makeTempState();
  try {
    // 1. Missing tools never crashes
    const noToolsSigner = createIosSigner({
      stateDir,
      execFile: async () => { throw Error('not found'); },
      platform: 'linux',
    });
    const noToolRes = await noToolsSigner.refreshDevice('UDID-1', { appleId: 'a@b.com', password: 'pw' });
    assert.equal(noToolRes.ok, false);
    assert.match(noToolRes.message, /AltServer/i);
    assert.ok(noToolRes.installHint);

    // 2. Fetch latest IPA with mocked GitHub API
    const execCalls = [];
    const mockExec = async (cmd, args) => {
      execCalls.push({ cmd, args });
      if (cmd === 'which') {
        if (args[0] === 'altserver') return { stdout: '/usr/local/bin/altserver\n', stderr: '' };
        if (args[0] === 'idevice_id') return { stdout: '/usr/bin/idevice_id\n', stderr: '' };
        throw Error('missing');
      }
      if (cmd.endsWith('idevice_id')) return { stdout: 'UDID-IPAD-99\n', stderr: '' };
      if (cmd.endsWith('altserver')) return { stdout: 'Signed and installed successfully\n', stderr: '' };
      throw Error(`unexpected: ${cmd}`);
    };

    const mockFetch = async (url) => {
      if (String(url).includes('releases/latest')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            tag_name: 'v2.1.23',
            assets: [
              { name: 'NoteComplete-Linux.AppImage', browser_download_url: 'https://example.invalid/appimage' },
              { name: 'NoteComplete-iPad-2.1.23.ipa', browser_download_url: 'https://example.invalid/nc.ipa' },
            ],
          }),
        };
      }
      if (String(url) === 'https://example.invalid/nc.ipa') {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => Uint8Array.from([0x50, 0x4b, 0x03, 0x04]).buffer,
        };
      }
      return { ok: false, status: 404 };
    };

    const signer = createIosSigner({ stateDir, execFile: mockExec, fetchImpl: mockFetch, platform: 'linux' });
    const fetched = await signer.fetchLatestIpa();
    assert.equal(fetched.ok, true);
    assert.equal(fetched.fileName, 'NoteComplete-iPad-2.1.23.ipa');
    assert.equal(fetched.version, 'v2.1.23');
    assert.equal((await readFile(fetched.path)).length, 4);

    // 3. Missing credentials returns actionable hint without crashing
    const noCredRes = await signer.refreshDevice('UDID-IPAD-99');
    assert.equal(noCredRes.ok, false);
    assert.equal(noCredRes.needsCredentials, true);
    assert.ok(noCredRes.installHint);

    // 4. Full non-interactive refresh runs altserver and records signing history
    const okRes = await signer.refreshDevice('', { appleId: 'user@icloud.com', password: 'app-password' });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.udid, 'UDID-IPAD-99');
    assert.equal(okRes.version, 'v2.1.23');
    const altCall = execCalls.find((c) => c.cmd.endsWith('altserver'));
    assert.ok(altCall);
    assert.deepEqual(altCall.args, ['-u', 'UDID-IPAD-99', '-a', 'user@icloud.com', '-p', 'app-password', fetched.path]);

    const st = await signer.status();
    assert.equal(st.cachedIpa.fileName, 'NoteComplete-iPad-2.1.23.ipa');
    assert.equal(st.signingHistory.length, 1);
    assert.equal(st.needsRefresh, false);
  } finally {
    await cleanup();
  }
});

test('Bridge exposes /ios-signer/status and /ios-signer/refresh behind paired bearer auth', async () => {
  const { stateDir, cleanup } = await makeTempState();
  const iosSigner = createIosSigner({
    stateDir,
    execFile: async () => { throw Error('not installed'); },
    platform: 'linux',
  });
  const runtime = new MockAgentRuntime();
  const bridge = await startAgentBridgeServer({
    runtime,
    host: '127.0.0.1',
    port: 0,
    allowLocalhostWithoutToken: false,
    iosSigner,
  });

  try {
    assert.equal((await fetch(`${bridge.origin}/ios-signer/status`)).status, 401);

    const { code } = bridge.pairing.createPairingCode();
    const paired = await (await fetch(`${bridge.origin}/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, deviceName: 'iPad Mini', platform: 'ios' }),
    })).json();
    const headers = { Authorization: `Bearer ${paired.token}`, 'Content-Type': 'application/json' };

    const st = await (await fetch(`${bridge.origin}/ios-signer/status`, { headers })).json();
    assert.equal(st.altStoreSourceUrl, ALTSTORE_SOURCE_URL);
    assert.equal(st.needsRefresh, false);

    const ref = await (await fetch(`${bridge.origin}/ios-signer/refresh`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ udid: 'UDID-TEST' }),
    })).json();
    assert.equal(ref.ok, false);
    assert.ok(ref.installHint);
  } finally {
    await bridge.stop();
    await cleanup();
  }
});

test('listDevices discovers Wi-Fi devices via idevice_id -n even when USB lookup fails', async () => {
  const { stateDir, cleanup } = await makeTempState();
  try {
    const mockExec = async (cmd, args) => {
      if (cmd === 'which') {
        if (args[0] === 'idevice_id') return { stdout: '/usr/bin/idevice_id\n', stderr: '' };
        if (args[0] === 'ideviceinfo') return { stdout: '/usr/bin/ideviceinfo\n', stderr: '' };
        throw Error('missing');
      }
      if (cmd.endsWith('idevice_id') && args[0] === '-l') {
        throw Error('ERROR: Unable to retrieve device list!');
      }
      if (cmd.endsWith('idevice_id') && args[0] === '-n') {
        return { stdout: '00008132-000E51C42E69001C\n', stderr: '' };
      }
      if (cmd.endsWith('ideviceinfo') && args[0] === '-n' && args.includes('DeviceName')) {
        return { stdout: 'iPad de Mateo\n', stderr: '' };
      }
      throw Error(`unexpected command: ${cmd} ${args.join(' ')}`);
    };

    const signer = createIosSigner({ stateDir, execFile: mockExec, platform: 'linux' });
    const devices = await signer.listDevices();
    assert.deepEqual(devices, [{ udid: '00008132-000E51C42E69001C', name: 'iPad de Mateo' }]);
  } finally {
    await cleanup();
  }
});

test('encrypts saved Apple credentials via secretStore, reuses without plaintext, and clears cleanly', async () => {
  const { stateDir, cleanup } = await makeTempState();
  try {
    const mockSecretStore = {
      isAvailable: () => true,
      encrypt: (str) => Buffer.from(`enc:${str}`, 'utf8'),
      decrypt: (buf) => String(buf).replace(/^enc:/, ''),
    };
    let lastAltArgs = null;
    const mockExec = async (cmd, args) => {
      if (cmd === 'which') {
        if (args[0] === 'altserver') return { stdout: '/usr/local/bin/altserver\n', stderr: '' };
        if (args[0] === 'idevice_id') return { stdout: '/usr/bin/idevice_id\n', stderr: '' };
        throw Error('missing');
      }
      if (cmd.endsWith('idevice_id')) return { stdout: 'UDID-1\n', stderr: '' };
      if (cmd.endsWith('altserver')) {
        lastAltArgs = args;
        return { stdout: 'ok\n', stderr: '' };
      }
      throw Error(`unexpected: ${cmd}`);
    };
    const mockFetch = async (url) => {
      if (String(url).includes('releases/latest')) {
        return {
          ok: true, status: 200,
          json: async () => ({ tag_name: 'v2.1.45', assets: [{ name: 'NoteComplete-iPad-v2.1.45.ipa', browser_download_url: 'https://example.invalid/app.ipa' }] }),
        };
      }
      if (String(url).includes('app.ipa')) {
        return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]).buffer };
      }
      return { ok: true, status: 200, text: async () => '{"X-Apple-I-MD":"ok"}' };
    };

    const signer = createIosSigner({ stateDir, execFile: mockExec, fetchImpl: mockFetch, secretStore: mockSecretStore, platform: 'linux' });
    await signer.fetchLatestIpa();
    const res1 = await signer.refreshDevice('UDID-1', { appleId: 'user@icloud.com', password: 'secret-pw', remember: true });
    assert.equal(res1.ok, true);

    const saved = await signer.getSavedCredentials();
    assert.deepEqual(saved, { saved: true, appleId: 'user@icloud.com', secure: true, scheme: 'keychain' });
    assert.equal('password' in saved, false);

    // Reuse saved credential without passing password
    lastAltArgs = null;
    const res2 = await signer.refreshDevice('UDID-1', { appleId: 'user@icloud.com', useSaved: true });
    assert.equal(res2.ok, true);
    assert.ok(lastAltArgs.includes('secret-pw'));

    await signer.clearSavedCredentials();
    const cleared = await signer.getSavedCredentials();
    assert.equal(cleared.saved, false);

    // Fallback AES-256-GCM vault when OS keychain is unavailable (e.g. Hyprland/Omarchy Linux)
    const fallbackSigner = createIosSigner({ stateDir, execFile: mockExec, fetchImpl: mockFetch, secretStore: { isAvailable: () => false }, platform: 'linux' });
    assert.equal(await fallbackSigner.saveCredentials('linux@icloud.com', 'vault-pw'), true);
    const savedFallback = await fallbackSigner.getSavedCredentials();
    assert.deepEqual(savedFallback, { saved: true, appleId: 'linux@icloud.com', secure: true, scheme: 'aes-256-gcm' });
    lastAltArgs = null;
    const res3 = await fallbackSigner.refreshDevice('UDID-1', { appleId: 'linux@icloud.com', useSaved: true });
    assert.equal(res3.ok, true);
    assert.ok(lastAltArgs.includes('vault-pw'));
  } finally {
    await cleanup();
  }
});

test('isTwoFactorPrompt ignores plumesign DEBUG JSON (gameCenter...resultCode) and matches real prompts', () => {
  assert.equal(isTwoFactorPrompt('[2026-12-07T01:18:52Z DEBUG plume_core::developer::session] {"gameCenter": Boolean(false), "resultCode": Integer(0)}'), false);
  assert.equal(isTwoFactorPrompt('{"gameCenter": false, "resultCode": 0}'), false);
  assert.equal(isTwoFactorPrompt('Enter the 6-digit verification code:'), true);
  assert.equal(isTwoFactorPrompt('Two-Factor Authentication required. Enter code:'), true);
  assert.equal(isTwoFactorPrompt('Enter 2FA code:'), true);
});

test('findDisableHeartbeatNetmuxdPids detects only netmuxd processes on the target socket with --disable-heartbeat', async () => {
  const { stateDir, cleanup } = await makeTempState();
  try {
    const sock = '/run/user/1001/notecomplete-netmuxd.sock';
    // Stale netmuxd with --disable-heartbeat on our socket
    await mkdir(path.join(stateDir, '11111'), { recursive: true });
    await writeFile(
      path.join(stateDir, '11111', 'cmdline'),
      ['/home/user/.local/bin/netmuxd', '--socket-path', sock, '--upstream-usbmuxd', '--disable-heartbeat', ''].join('\0'),
    );
    // Healthy netmuxd without --disable-heartbeat on our socket
    await mkdir(path.join(stateDir, '22222'), { recursive: true });
    await writeFile(
      path.join(stateDir, '22222', 'cmdline'),
      ['/home/user/.local/bin/netmuxd', '--socket-path', sock, '--upstream-usbmuxd', ''].join('\0'),
    );
    // Unrelated netmuxd on a different socket
    await mkdir(path.join(stateDir, '33333'), { recursive: true });
    await writeFile(
      path.join(stateDir, '33333', 'cmdline'),
      ['/home/user/.local/bin/netmuxd', '--socket-path', '/tmp/other.sock', '--disable-heartbeat', ''].join('\0'),
    );

    const pids = await findDisableHeartbeatNetmuxdPids(sock, stateDir);
    assert.deepEqual(pids, [11111]);
  } finally {
    await cleanup();
  }
});

test('isUnixSocketAlive distinguishes active sockets from dead/missing paths', async () => {
  const { stateDir, cleanup } = await makeTempState();
  const sockPath = path.join(stateDir, 'test.sock');
  let server = null;
  try {
    assert.equal(await isUnixSocketAlive(sockPath), false);

    server = net.createServer();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(sockPath, resolve);
    });
    assert.equal(await isUnixSocketAlive(sockPath), true);

    await new Promise((resolve) => server.close(resolve));
    server = null;
    // Create a stale non-listening file at sockPath
    await writeFile(sockPath, '');
    assert.equal(await isUnixSocketAlive(sockPath), false);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await cleanup();
  }
});

test('isTransientAppleGsaError and isExpiredAppleSessionError classify plumesign Apple errors', () => {
  assert.equal(
    isTransientAppleGsaError('Error: HTTP request error 503 attempting to connect to https://gsa.apple.com/grandslam/GsService2'),
    true,
  );
  assert.equal(isTransientAppleGsaError('Error: Invalid Apple ID or password'), false);
  assert.equal(
    isExpiredAppleSessionError('Error: Developer API error 1100 (HTTP Some(200)): Your session has expired. Please log in.'),
    true,
  );
  assert.equal(isExpiredAppleSessionError('No devices connected'), false);
});
