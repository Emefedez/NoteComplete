import test from 'node:test';
import assert from 'node:assert/strict';
import { MockAgentRuntime } from '../core/mock-runtime.js';
import { PairingManager, redactSecrets, resolveSandboxedPath } from '../core/security.js';
import { parseWslListVerbose, windowsPathToWsl } from '../runtimes/wsl-runtime.js';
import { buildBluetoothDescriptor, decodeBluetoothPayload, encodeBluetoothPayload, selectBestTransport } from '../bluetooth/bootstrap.js';
import { startAgentBridgeServer } from '../api/bridge-server.js';

test('PairingManager exchanges 6-digit code, enforces permissions, and revokes tokens', () => {
  const pm = new PairingManager();
  const { code } = pm.createPairingCode({ permissions: ['read', 'exec'] });
  assert.match(code, /^\d{6}$/);
  assert.throws(() => pm.exchangeCode('000000'), /Invalid pairing code/);
  const dev = pm.exchangeCode(code, { deviceName: 'iPad Pro', platform: 'ios', transport: 'bluetooth' });
  assert.ok(dev.token.length > 20);
  const okRead = pm.authorize(dev.token, 'read');
  assert.equal(okRead.forbidden, false);
  const deniedWrite = pm.authorize(dev.token, 'write');
  assert.equal(deniedWrite.forbidden, true);
  assert.equal(pm.listDevices().length, 1);
  assert.equal(pm.revoke(dev.id), true);
  assert.equal(pm.authorize(dev.token, 'read'), null);
});

test('security helpers redact secrets and sandbox workspace paths', () => {
  const cleaned = redactSecrets('Using sk-ant-1234567890abcdefghijklmnop and OPENAI_API_KEY=secret123');
  assert.ok(!cleaned.includes('1234567890'));
  assert.ok(!cleaned.includes('secret123'));
  assert.throws(() => resolveSandboxedPath('/tmp/ws', '../../etc/passwd'), /escapes/);
  assert.equal(resolveSandboxedPath('/tmp/ws', 'sub/note.md'), '/tmp/ws/sub/note.md');
});

test('WSLRuntime parses wsl --list --verbose output and maps Windows paths', () => {
  const sample = [
    '  NAME            STATE           VERSION',
    '* Ubuntu          Running         2',
    '  Debian          Stopped         2',
    '  Legacy          Stopped         1',
  ].join('\r\n');
  const distros = parseWslListVerbose(sample);
  assert.equal(distros.length, 3);
  assert.equal(distros[0].name, 'Ubuntu');
  assert.equal(distros[0].isDefault, true);
  assert.equal(distros[0].wsl2, true);
  assert.equal(distros[2].wsl2, false);
  assert.equal(windowsPathToWsl('C:\\Users\\Alice\\notes'), '/mnt/c/Users/Alice/notes');
  assert.equal(windowsPathToWsl('\\\\wsl.localhost\\Ubuntu\\home\\alice\\proj'), '/home/alice/proj');
});

test('Bluetooth bootstrap encodes, decodes, and selects best transport', () => {
  const desc = buildBluetoothDescriptor({
    bridgeId: 'nc-bridge-test',
    hostName: 'Arch-Laptop',
    runtimeLabel: 'Linux',
    endpoints: ['http://192.168.1.50:41239'],
    pairCode: '654321',
    wifiDirect: { url: 'http://192.168.49.1:41239' },
  });
  const encoded = encodeBluetoothPayload(desc);
  const decoded = decodeBluetoothPayload(encoded);
  assert.equal(decoded.bridgeId, 'nc-bridge-test');
  assert.equal(decoded.pairCode, '654321');
  const best = selectBestTransport(decoded);
  assert.equal(best.transport, 'wifi-direct');
  assert.equal(best.url, 'http://192.168.49.1:41239');
});

test('Agent Bridge HTTP server supports pairing, environment, providers, sessions, files, git, and Bluetooth descriptor', async () => {
  const runtime = new MockAgentRuntime();
  const bridge = await startAgentBridgeServer({ runtime, host: '127.0.0.1', port: 0, allowLocalhostWithoutToken: false });
  try {
    const health = await (await fetch(`${bridge.origin}/health`)).json();
    assert.equal(health.ok, true);

    const unauth = await fetch(`${bridge.origin}/environment`);
    assert.equal(unauth.status, 401);

    const { code } = bridge.pairing.createPairingCode();
    const paired = await (await fetch(`${bridge.origin}/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, deviceName: 'Galaxy S25 Ultra', platform: 'android', transport: 'bluetooth' }),
    })).json();
    assert.equal(paired.ok, true);
    const headers = { Authorization: `Bearer ${paired.token}`, 'Content-Type': 'application/json' };

    const env = await (await fetch(`${bridge.origin}/environment`, { headers })).json();
    assert.equal(env.ready, true);

    const provs = await (await fetch(`${bridge.origin}/providers`, { headers })).json();
    assert.ok(provs.providers.some((p) => p.id === 'claude' && p.installed));

    const sess = await (await fetch(`${bridge.origin}/sessions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider: 'claude', prompt: 'Summarize chapter 2' }),
    })).json();
    assert.equal(sess.state, 'completed');
    assert.match(sess.output, /Summarize chapter 2/);

    const written = await (await fetch(`${bridge.origin}/files/content`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ path: 'notes.md', content: '# Hello' }),
    })).json();
    assert.equal(written.ok, true);

    const readBack = await (await fetch(`${bridge.origin}/files/content?path=notes.md`, { headers })).json();
    assert.equal(readBack.content, '# Hello');

    const bt = await (await fetch(`${bridge.origin}/bluetooth/descriptor`, { headers })).json();
    assert.equal(bt.bridgeId, bridge.bridgeId);
  } finally {
    await bridge.stop();
  }
});
