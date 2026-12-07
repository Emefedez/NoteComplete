import crypto from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import {
  DEFAULT_BRIDGE_PORT,
  PERMISSIONS,
  PROTOCOL_VERSION,
} from '../core/protocol.js';
import { PairingManager } from '../core/security.js';
import { buildBluetoothDescriptor } from '../bluetooth/bootstrap.js';

function loadWebSocketServer() {
  const req = createRequire(import.meta.url);
  for (const mod of ['ws', '../../apps/desktop/node_modules/ws']) {
    try { return req(mod).WebSocketServer; } catch {   }
  }
  return null;
}

function lanUrls(port) {
  const urls = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) urls.push(`http://${info.address}:${port}`);
    }
  }
  return urls;
}

function readJson(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) { reject(Error('Request body too large.')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Error('Invalid JSON body.')); }
    });
    req.on('error', reject);
  });
}

function readRawBody(req, maxBytes = 128 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) { reject(Error('Request body too large.')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-NoteComplete-Base-Sha256, X-NoteComplete-Mtime',
    'Access-Control-Expose-Headers': 'X-NoteComplete-Sha256, X-NoteComplete-Mtime',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(body);
}

export async function startAgentBridgeServer({
  runtime,
  host = '0.0.0.0',
  port = DEFAULT_BRIDGE_PORT,
  pairing = new PairingManager(),
  allowLocalhostWithoutToken = true,
  tailscaleUrl = null,
  wifiDirect = null,
  onCodeRun = null,
  onRStatus = null,
  onREval = null,
  onOfficeStatus = null,
  onOfficeTemplate = null,
  onOfficeConvert = null,
  deviceSync = null,
  iosSigner = null,
} = {}) {
  if (!runtime) throw Error('Agent bridge requires a runtime instance.');
  const bridgeId = `nc-bridge-${crypto.randomBytes(4).toString('hex')}`;
  const wsClients = new Set();

  const broadcast = (payload) => {
    const msg = JSON.stringify(payload);
    for (const client of wsClients) {
      if (client.readyState === 1) client.send(msg);
    }
  };

  const unsub = runtime.sessions?.subscribe?.((event) => broadcast(event));

  function isLocalReq(req) {
    const addr = req.socket?.remoteAddress || '';
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  }

  function auth(req, perm = PERMISSIONS.READ) {
    if (allowLocalhostWithoutToken && isLocalReq(req) && !req.headers.authorization) {
      return { device: { id: 'localhost', name: 'This device', permissions: [PERMISSIONS.ADMIN] }, forbidden: false };
    }
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    return pairing.authorize(token, perm);
  }

  let actualPort = port;
  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-NoteComplete-Base-Sha256, X-NoteComplete-Mtime',
        'Access-Control-Expose-Headers': 'X-NoteComplete-Sha256, X-NoteComplete-Mtime',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      });
      return res.end();
    }

    const url = new URL(req.url || '/', `http://127.0.0.1:${actualPort}`);
    const pathname = url.pathname.replace(/^\/api\/v1/, '');

    try {
      if (req.method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, {
          ok: true,
          protocol: PROTOCOL_VERSION,
          bridgeId,
          runtime: runtime.kind,
          capabilities: {
            agents: true,
            code: typeof onCodeRun === 'function',
            r: typeof onRStatus === 'function' || typeof onREval === 'function',
            office: typeof onOfficeStatus === 'function' || typeof onOfficeTemplate === 'function' || typeof onOfficeConvert === 'function',
            ...(deviceSync ? { sync: true } : {}),
            ...(iosSigner ? { iosSigner: true } : {}),
          },
        });
      }

      if (req.method === 'POST' && pathname === '/pair') {
        const body = await readJson(req);
        const paired = pairing.exchangeCode(body.code, {
          deviceName: body.deviceName || body.name,
          platform: body.platform,
          transport: body.transport || 'lan',
        });
        return sendJson(res, 200, { ok: true, bridgeId, ...paired });
      }

      if (req.method === 'GET' && pathname === '/bluetooth/descriptor') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        const env = await runtime.getEnvironment();
        const code = pairing.currentCode()?.code || pairing.createPairingCode().code;
        return sendJson(res, 200, buildBluetoothDescriptor({
          bridgeId,
          hostName: env.hostname || os.hostname(),
          runtimeLabel: env.label || runtime.kind,
          endpoints: lanUrls(actualPort),
          pairCode: code,
          wifiDirect,
          tailscale: tailscaleUrl,
        }));
      }

      if (req.method === 'GET' && pathname === '/environment') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        return sendJson(res, 200, await runtime.getEnvironment());
      }

      if (req.method === 'GET' && pathname === '/providers') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        return sendJson(res, 200, { providers: await runtime.listProviders() });
      }

      const modelsMatch = /^\/providers\/([^/]+)\/models$/.exec(pathname);
      if (req.method === 'GET' && modelsMatch) {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        const models = await runtime.listModels(decodeURIComponent(modelsMatch[1]), { fresh: url.searchParams.get('fresh') === '1' });
        return sendJson(res, 200, { models });
      }

      const installMatch = /^\/providers\/([^/]+)\/install$/.exec(pathname);
      if (req.method === 'POST' && installMatch) {
        const check = auth(req, PERMISSIONS.ADMIN);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (typeof runtime.installProvider !== 'function') return sendJson(res, 501, { error: 'Install not supported by this runtime.' });
        const out = await runtime.installProvider(decodeURIComponent(installMatch[1]));
        return sendJson(res, 200, out);
      }

      if (req.method === 'GET' && pathname === '/sessions') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        return sendJson(res, 200, {
          sessions: runtime.sessions.list({
            provider: url.searchParams.get('provider') || null,
            state: url.searchParams.get('state') || null,
            limit: Number(url.searchParams.get('limit')) || 50,
          }),
        });
      }

      if (req.method === 'POST' && pathname === '/sessions') {
        const check = auth(req, PERMISSIONS.EXEC);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJson(req);
        const result = await runtime.startSession(body, (ev) => broadcast(ev));
        return sendJson(res, 200, result);
      }

      const stopMatch = /^\/sessions\/([^/]+)\/stop$/.exec(pathname);
      if (req.method === 'POST' && stopMatch) {
        const check = auth(req, PERMISSIONS.EXEC);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        const ok = await runtime.stopSession(decodeURIComponent(stopMatch[1]));
        return sendJson(res, ok ? 200 : 404, { ok });
      }

      const sessMatch = /^\/sessions\/([^/]+)$/.exec(pathname);
      if (req.method === 'GET' && sessMatch) {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        const detail = runtime.sessions.detail(decodeURIComponent(sessMatch[1]));
        return sendJson(res, detail ? 200 : 404, detail || { error: 'Session not found' });
      }
      if (req.method === 'DELETE' && sessMatch) {
        const check = auth(req, PERMISSIONS.WRITE);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        const ok = runtime.sessions.remove(decodeURIComponent(sessMatch[1]));
        return sendJson(res, ok ? 200 : 404, { ok });
      }

      if (req.method === 'GET' && pathname === '/files') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        return sendJson(res, 200, { files: await runtime.listFiles(url.searchParams.get('path') || '.') });
      }

      if (req.method === 'GET' && pathname === '/files/content') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        const p = url.searchParams.get('path');
        if (!p) return sendJson(res, 400, { error: 'Missing path' });
        return sendJson(res, 200, { path: p, content: await runtime.readFile(p) });
      }

      if (req.method === 'PUT' && pathname === '/files/content') {
        const check = auth(req, PERMISSIONS.WRITE);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        const body = await readJson(req);
        if (!body.path) return sendJson(res, 400, { error: 'Missing path' });
        return sendJson(res, 200, await runtime.writeFile(body.path, body.content));
      }

      if (req.method === 'GET' && pathname === '/git/status') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        return sendJson(res, 200, await runtime.gitStatus(url.searchParams.get('path') || '.'));
      }

      if (req.method === 'GET' && pathname === '/devices') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        return sendJson(res, 200, { devices: pairing.listDevices() });
      }

      const devMatch = /^\/devices\/([^/]+)$/.exec(pathname);
      if (req.method === 'DELETE' && devMatch) {
        const check = auth(req, PERMISSIONS.ADMIN);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        return sendJson(res, 200, { ok: pairing.revoke(decodeURIComponent(devMatch[1])) });
      }

      if (req.method === 'POST' && pathname === '/code/run') {
        const check = auth(req, PERMISSIONS.EXEC);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (typeof onCodeRun !== 'function') return sendJson(res, 501, { error: 'Code Runner is not available on this bridge.' });
        const body = await readJson(req);
        const out = await onCodeRun(body);
        if (typeof out === 'string') return sendJson(res, 200, { ok: true, output: out });
        return sendJson(res, 200, out && typeof out === 'object' ? out : { ok: true, output: '' });
      }

      if (req.method === 'GET' && pathname === '/r/status') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (typeof onRStatus !== 'function') return sendJson(res, 501, { error: 'R Bridge is not available on this bridge.' });
        return sendJson(res, 200, await onRStatus());
      }

      if (req.method === 'POST' && pathname === '/r/eval') {
        const check = auth(req, PERMISSIONS.EXEC);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (typeof onREval !== 'function') return sendJson(res, 501, { error: 'R evaluation is not available on this bridge.' });
        const body = await readJson(req);
        return sendJson(res, 200, await onREval(body));
      }

      if (req.method === 'GET' && pathname === '/office/status') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (typeof onOfficeStatus !== 'function') return sendJson(res, 501, { error: 'Euro-Office is not available on this bridge.' });
        return sendJson(res, 200, await onOfficeStatus());
      }

      if (req.method === 'GET' && pathname === '/office/template') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (typeof onOfficeTemplate !== 'function') return sendJson(res, 501, { error: 'Euro-Office templates are not available on this bridge.' });
        const ext = url.searchParams.get('ext') || 'docx';
        const lang = url.searchParams.get('lang') || 'es-ES';
        const tpl = await onOfficeTemplate({ ext, lang });
        if (tpl && (tpl.bytes instanceof Uint8Array || Buffer.isBuffer(tpl.bytes))) {
          return sendJson(res, 200, {
            ok: true,
            name: tpl.name || `Untitled.${ext}`,
            ext: String(ext).toLowerCase(),
            bytesBase64: Buffer.from(tpl.bytes).toString('base64'),
          });
        }
        return sendJson(res, 200, tpl || {});
      }

      if (req.method === 'POST' && pathname === '/office/convert') {
        const check = auth(req, PERMISSIONS.EXEC);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (typeof onOfficeConvert !== 'function') return sendJson(res, 501, { error: 'Euro-Office conversion is not available on this bridge.' });
        const body = await readJson(req, 32 * 1024 * 1024);
        return sendJson(res, 200, await onOfficeConvert(body));
      }

      if (req.method === 'GET' && pathname === '/sync/manifest') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (!deviceSync) return sendJson(res, 501, { error: 'Device sync is not available on this bridge.' });
        return sendJson(res, 200, { notes: await deviceSync.listManifest() });
      }

      if (req.method === 'GET' && pathname === '/sync/note') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (!deviceSync) return sendJson(res, 501, { error: 'Device sync is not available on this bridge.' });
        const relPath = url.searchParams.get('path');
        if (!relPath) return sendJson(res, 400, { error: 'Missing path' });
        try {
          const note = await deviceSync.readNote(relPath);
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(note.bytes.length),
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Expose-Headers': 'X-NoteComplete-Sha256, X-NoteComplete-Mtime',
            'X-NoteComplete-Sha256': note.sha256,
            'X-NoteComplete-Mtime': String(note.mtimeMs),
          });
          return res.end(note.bytes);
        } catch (err) {
          if (err?.code === 'ENOENT') return sendJson(res, 404, { error: 'Note not found' });
          throw err;
        }
      }

      if (req.method === 'PUT' && pathname === '/sync/note') {
        const check = auth(req, PERMISSIONS.WRITE);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (!deviceSync) return sendJson(res, 501, { error: 'Device sync is not available on this bridge.' });
        const relPath = url.searchParams.get('path');
        if (!relPath) return sendJson(res, 400, { error: 'Missing path' });
        const raw = await readRawBody(req);
        const baseSha256 = req.headers['x-notecomplete-base-sha256'] ? String(req.headers['x-notecomplete-base-sha256']) : null;
        const mtimeHeader = req.headers['x-notecomplete-mtime'];
        const mtimeMs = mtimeHeader != null ? Number(mtimeHeader) : null;
        return sendJson(res, 200, await deviceSync.writeNote(relPath, raw, { baseSha256, mtimeMs }));
      }

      if (req.method === 'GET' && pathname === '/sync/bundle') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (!deviceSync) return sendJson(res, 501, { error: 'Device sync is not available on this bridge.' });
        const inc = url.searchParams.get('includeAuth');
        const includeAuth = inc === '1' || inc === 'true';
        return sendJson(res, 200, await deviceSync.getBundle({ includeAuth }));
      }

      if (req.method === 'PUT' && pathname === '/sync/bundle') {
        const check = auth(req, PERMISSIONS.WRITE);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (!deviceSync) return sendJson(res, 501, { error: 'Device sync is not available on this bridge.' });
        const body = await readJson(req);
        const includeAuth = body?.includeAuth === true;
        return sendJson(res, 200, await deviceSync.mergeBundle(body, { includeAuth }));
      }

      if (req.method === 'GET' && pathname === '/ios-signer/status') {
        const check = auth(req, PERMISSIONS.READ);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (!iosSigner) return sendJson(res, 501, { error: 'Desktop iOS Signer is not available on this bridge.' });
        return sendJson(res, 200, await iosSigner.status());
      }

      if (req.method === 'POST' && pathname === '/ios-signer/refresh') {
        const check = auth(req, PERMISSIONS.EXEC);
        if (!check) return sendJson(res, 401, { error: 'Unauthorized' });
        if (check.forbidden) return sendJson(res, 403, { error: 'Forbidden' });
        if (!iosSigner) return sendJson(res, 501, { error: 'Desktop iOS Signer is not available on this bridge.' });
        const body = await readJson(req);
        return sendJson(res, 200, await iosSigner.refreshDevice(body?.udid || '', {
          appleId: body?.appleId || '',
          password: body?.password || '',
          useSaved: !body?.password,
        }));
      }

      return sendJson(res, 404, { error: `Unknown endpoint: ${pathname}` });
    } catch (err) {
      return sendJson(res, 400, { error: err?.message || String(err) });
    }
  });

  const WebSocketServer = loadWebSocketServer();
  const wss = WebSocketServer ? new WebSocketServer({ noServer: true }) : null;
  server.on('upgrade', (req, socket, head) => {
    if (!wss) { socket.destroy(); return; }
    const url = new URL(req.url || '/', `http://127.0.0.1:${actualPort}`);
    if (url.pathname !== '/ws' && url.pathname !== '/api/v1/ws') {
      socket.destroy();
      return;
    }
    const token = url.searchParams.get('token') || '';
    const ok = (allowLocalhostWithoutToken && isLocalReq(req) && !token) || Boolean(pairing.authorize(token, PERMISSIONS.READ));
    if (!ok) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wsClients.add(ws);
      ws.send(JSON.stringify({ type: 'bridge.hello', protocol: PROTOCOL_VERSION, bridgeId, runtime: runtime.kind }));
      ws.on('message', async (raw) => {
        try {
          const msg = JSON.parse(String(raw));
          if (msg.type === 'session.stop' && msg.sessionId) {
            await runtime.stopSession(msg.sessionId);
          }
        } catch {   }
      });
      ws.on('close', () => wsClients.delete(ws));
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      actualPort = server.address().port;
      resolve();
    });
  });

  return {
    bridgeId,
    port: actualPort,
    origin: `http://127.0.0.1:${actualPort}`,
    lanUrls: () => lanUrls(actualPort),
    pairing,
    runtime,
    async bluetoothDescriptor() {
      const env = await runtime.getEnvironment();
      const code = pairing.currentCode()?.code || pairing.createPairingCode().code;
      return buildBluetoothDescriptor({
        bridgeId,
        hostName: env.hostname || os.hostname(),
        runtimeLabel: env.label || runtime.kind,
        endpoints: lanUrls(actualPort),
        pairCode: code,
        wifiDirect,
        tailscale: tailscaleUrl,
      });
    },
    async stop() {
      unsub?.();
      for (const ws of wsClients) ws.terminate();
      wsClients.clear();
      wss?.close();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
