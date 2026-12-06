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

    const noCode = await fetch(`${bridge.origin}/code/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ language: 'python', source: 'print(1)' }),
    });
    assert.equal(noCode.status, 501);
  } finally {
    await bridge.stop();
  }
});

test('Agent Bridge capability routes and RemoteAgentRuntime capability bridges work end-to-end without clobbering native Electron preload', async () => {
  const { RemoteAgentRuntime, installRemoteCapabilityBridges } = await import('../../apps/reader/agent-bridge-client.js');
  const runtime = new MockAgentRuntime();
  const bridge = await startAgentBridgeServer({
    runtime,
    host: '127.0.0.1',
    port: 0,
    allowLocalhostWithoutToken: true,
    onCodeRun: async ({ language, source }) => ({ ok: true, output: `[${language}] ${source.trim()}` }),
    onRStatus: async () => ({ rAvailable: true, rVersion: '4.4.2' }),
    onREval: async (req) => ({ ok: true, mode: req.mode || 'code', stdout: `eval:${req.rCode}`, svg: req.figure ? '<svg/>' : undefined }),
    onOfficeStatus: async () => ({ installed: true, state: 'installed', version: '9.3.8' }),
    onOfficeTemplate: async ({ ext }) => ({ bytes: new Uint8Array([80, 75, 3, 4]), name: `Untitled.${ext}` }),
    onOfficeConvert: async (req) => ({ ok: true, target: req.to || 'pdf', bytesBase64: 'JVBERi0=' }),
  });
  const mem = new Map();
  const store = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  try {
    const health = await (await fetch(`${bridge.origin}/health`)).json();
    assert.deepEqual(health.capabilities, { agents: true, code: true, r: true, office: true });

    const remote = new RemoteAgentRuntime({ store });
    await remote.connectLocalCompanion(bridge.origin);

    const codeRes = await remote.runCode('python', 'print(42)');
    assert.equal(codeRes.output, '[python] print(42)');
    assert.equal((await remote.rStatus()).rVersion, '4.4.2');
    assert.equal((await remote.rEval({ rCode: '1+1' })).stdout, 'eval:1+1');
    assert.equal((await remote.officeStatus()).version, '9.3.8');
    const tplRaw = await remote.officeTemplate('docx');
    assert.equal(tplRaw.name, 'Untitled.docx');
    assert.equal((await remote.officeConvert({ to: 'pdf' })).target, 'pdf');

    // Native preload protection: notecompleteCode is pre-populated as native Electron preload
    const nativeCode = { run: async () => 'native-electron' };
    const fakeWin = { notecompleteCode: nativeCode };
    const res = installRemoteCapabilityBridges(remote, fakeWin);
    assert.deepEqual(res, { installed: true, code: false, rBridge: true, office: true });
    assert.equal(fakeWin.notecompleteCode, nativeCode);
    assert.equal(await fakeWin.notecompleteCode.run('python', 'x'), 'native-electron');

    // Remote shims installed for R and Euro-Office
    assert.equal((await fakeWin.notecompleteRBridge.status()).rVersion, '4.4.2');
    assert.equal((await fakeWin.notecompleteRBridge.evalFigure({ rCode: 'plot(1)' })).svg, '<svg/>');
    assert.equal((await fakeWin.notecompleteOffice.status()).installed, true);
    const tpl = await fakeWin.notecompleteOffice.blankTemplate('pptx');
    assert.equal(tpl.name, 'Untitled.pptx');
    assert.deepEqual([...tpl.bytes], [80, 75, 3, 4]);
    assert.equal((await fakeWin.notecompleteOffice.convert({ to: 'pdf' })).ok, true);

    // Clean target gets all three shims
    const cleanWin = {};
    const resAll = installRemoteCapabilityBridges(remote, cleanWin);
    assert.deepEqual(resAll, { installed: true, code: true, rBridge: true, office: true });
    assert.equal(await cleanWin.notecompleteCode.run('python', 'print(7)'), '[python] print(7)');

    // Disconnect removes remote shims cleanly without touching native globals
    remote.disconnect();
    installRemoteCapabilityBridges(remote, fakeWin);
    assert.equal(fakeWin.notecompleteCode, nativeCode);
    assert.equal(fakeWin.notecompleteRBridge, undefined);
    assert.equal(fakeWin.notecompleteOffice, undefined);
  } finally {
    await bridge.stop();
  }
});
