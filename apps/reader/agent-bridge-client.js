const STORE_KEY = 'notecomplete-agent-bridge-v1';
const BLE_SERVICE_UUID = '7c3e4a10-9f2b-4d61-a8e0-5b1f2c3d4e00';
const BLE_BOOTSTRAP_CHAR_UUID = '7c3e4a11-9f2b-4d61-a8e0-5b1f2c3d4e01';
const LOCAL_COMPANION_URL = 'http://127.0.0.1:41239';

function loadConfig(store = globalThis.localStorage) {
  try {
    const raw = JSON.parse(store?.getItem?.(STORE_KEY) || 'null');
    if (raw && typeof raw.url === 'string' && raw.url) return raw;
  } catch {   }
  return null;
}

function saveConfig(cfg, store = globalThis.localStorage) {
  try {
    if (cfg) store?.setItem?.(STORE_KEY, JSON.stringify(cfg));
    else store?.removeItem?.(STORE_KEY);
  } catch {   }
}

export class RemoteAgentRuntime {
  constructor({ store = globalThis.localStorage } = {}) {
    this.store = store;
    this.config = loadConfig(store);
    this.activeSessions = new Map();
    this.listeners = new Set();
    if (this.connected) installRemoteCapabilityBridges(this);
  }

  get connected() {
    return Boolean(this.config?.url);
  }

  get state() {
    return this.config ? { ...this.config, token: this.config.token ? '•••' : '' } : null;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  #notify() {
    for (const fn of this.listeners) {
      try { fn(this.state); } catch {   }
    }
  }

  async #fetchJson(path, { method = 'GET', body = null, timeoutMs = 15000, urlOverride = null, tokenOverride = null } = {}) {
    const base = (urlOverride || this.config?.url || '').replace(/\/+$/, '');
    if (!base) throw Error('Not connected to an AI Bridge or Companion.');
    const token = tokenOverride !== null ? tokenOverride : (this.config?.token || '');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(data.error || `Bridge HTTP ${res.status}`);
    return data;
  }

  async pair({ url, code, deviceName = 'NoteComplete Reader', platform = 'web', transport = 'lan' }) {
    const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(cleanUrl)) throw Error('Enter a valid http:// or https:// bridge URL.');
    const res = await this.#fetchJson('/pair', {
      method: 'POST',
      urlOverride: cleanUrl,
      tokenOverride: '',
      body: { code: String(code || '').trim(), deviceName, platform, transport },
    });
    this.config = {
      url: cleanUrl,
      token: res.token,
      deviceId: res.id,
      bridgeId: res.bridgeId || '',
      transport,
      pairedAt: new Date().toISOString(),
    };
    saveConfig(this.config, this.store);
    installRemoteCapabilityBridges(this);
    this.#notify();
    return this.environment();
  }

  async connectLocalCompanion(url = LOCAL_COMPANION_URL) {
    const cleanUrl = String(url || LOCAL_COMPANION_URL).replace(/\/+$/, '');
    const health = await this.#fetchJson('/health', { urlOverride: cleanUrl, tokenOverride: '', timeoutMs: 3000 });
    if (!health?.ok) throw Error('Local Companion service is not running.');
    this.config = {
      url: cleanUrl,
      token: '',
      deviceId: 'localhost',
      bridgeId: health.bridgeId || 'local-companion',
      transport: 'localhost',
      pairedAt: new Date().toISOString(),
    };
    saveConfig(this.config, this.store);
    installRemoteCapabilityBridges(this);
    this.#notify();
    return this.environment();
  }

  async discoverViaBluetooth({ deviceName = 'NoteComplete Mobile', platform = 'mobile' } = {}) {
    if (!globalThis.navigator?.bluetooth?.requestDevice) {
      throw Error('Web Bluetooth is not available in this browser. Use QR/LAN pairing, or open in Chrome/Edge/Android WebView with Bluetooth enabled.');
    }
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [BLE_SERVICE_UUID] }],
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(BLE_SERVICE_UUID);
    const char = await service.getCharacteristic(BLE_BOOTSTRAP_CHAR_UUID);
    const value = await char.readValue();
    const text = new TextDecoder().decode(value.buffer);
    const descriptor = JSON.parse(text);
    const targetUrl = descriptor.wifiDirect?.url || descriptor.endpoints?.[0] || descriptor.tailscale;
    if (!targetUrl) {
      throw Error(`Found Bluetooth host "${descriptor.hostName || 'NoteComplete'}", but no Wi-Fi Direct/LAN/Tailscale endpoint was advertised yet.`);
    }
    if (descriptor.pairCode) {
      return this.pair({ url: targetUrl, code: descriptor.pairCode, deviceName, platform, transport: 'bluetooth' });
    }
    return this.connectLocalCompanion(targetUrl);
  }

  disconnect() {
    this.config = null;
    saveConfig(null, this.store);
    uninstallRemoteCapabilityBridges();
    this.#notify();
  }

  async environment() {
    return this.#fetchJson('/environment', { timeoutMs: 5000 });
  }

  async providers() {
    if (!this.connected) return [];
    try {
      const data = await this.#fetchJson('/providers', { timeoutMs: 5000 });
      return (data.providers || [])
        .filter((p) => p.installed)
        .map((p) => ({ id: p.id, label: `${p.name} (Bridge)`, remote: true, capabilities: p.capabilities }));
    } catch {
      return [];
    }
  }

  async models(provider, { fresh = false } = {}) {
    if (!this.connected) return [];
    try {
      const data = await this.#fetchJson(`/providers/${encodeURIComponent(provider)}/models${fresh ? '?fresh=1' : ''}`, { timeoutMs: 8000 });
      return data.models || [];
    } catch {
      return [];
    }
  }

  async sessions() {
    if (!this.connected) return [];
    const data = await this.#fetchJson('/sessions', { timeoutMs: 5000 });
    return data.sessions || [];
  }

  async stopSession(id) {
    if (!this.connected) return false;
    const data = await this.#fetchJson(`/sessions/${encodeURIComponent(id)}/stop`, { method: 'POST', timeoutMs: 5000 });
    return Boolean(data.ok);
  }

  async run(request, onDelta = null, onActivity = null) {
    if (!this.connected) throw Error('Not connected to an AI Bridge.');
    const tag = request?.tag || 'default';
    let ws = null;
    try {
      if (typeof WebSocket === 'function') {
        const wsUrl = this.config.url.replace(/^http/, 'ws') + `/ws${this.config.token ? `?token=${encodeURIComponent(this.config.token)}` : ''}`;
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'delta' && typeof onDelta === 'function') onDelta(msg.text || '');
            else if (msg.type === 'activity' && typeof onActivity === 'function') onActivity(msg.text || '');
          } catch {   }
        };
      }
      const res = await this.#fetchJson('/sessions', {
        method: 'POST',
        timeoutMs: 10 * 60 * 1000,
        body: {
          provider: request.provider,
          model: request.model || '',
          prompt: request.prompt || '',
          images: request.images || [],
          tag,
        },
      });
      if (res.id) this.activeSessions.set(tag, res.id);
      const text = res.text ?? res.output ?? '';
      if (typeof onDelta === 'function' && text && (!ws || ws.readyState !== 1)) onDelta(text);
      return text;
    } finally {
      this.activeSessions.delete(tag);
      ws?.close?.();
    }
  }

  cancel(tag = '') {
    const id = this.activeSessions.get(tag || 'default');
    if (id) this.stopSession(id).catch(() => {});
  }

  async runCode(language, source) {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/code/run', {
      method: 'POST',
      timeoutMs: 60000,
      body: { language, source },
    });
  }

  async rStatus() {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/r/status', { timeoutMs: 8000 });
  }

  async rEval(req = {}) {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/r/eval', {
      method: 'POST',
      timeoutMs: 35000,
      body: req || {},
    });
  }

  async officeStatus() {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/office/status', { timeoutMs: 8000 });
  }

  async officeTemplate(ext = 'docx', lang = '') {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    const params = new URLSearchParams({ ext: String(ext || 'docx') });
    if (lang) params.set('lang', String(lang));
    return this.#fetchJson(`/office/template?${params.toString()}`, { timeoutMs: 15000 });
  }

  async officeConvert(req = {}) {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/office/convert', {
      method: 'POST',
      timeoutMs: 60000,
      body: req || {},
    });
  }

  async syncManifest() {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/sync/manifest', { timeoutMs: 15000 });
  }

  async syncGetBundle({ includeAuth = false } = {}) {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson(`/sync/bundle?includeAuth=${includeAuth ? '1' : '0'}`, { timeoutMs: 10000 });
  }

  async syncPutBundle(payload = {}) {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/sync/bundle', {
      method: 'PUT',
      timeoutMs: 15000,
      body: payload || {},
    });
  }

  async iosSignerStatus() {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/ios-signer/status', { timeoutMs: 10000 });
  }

  async iosSignerRefresh(udid = '', opts = {}) {
    if (!this.connected) throw Error('Not connected to an AI Bridge or Companion.');
    return this.#fetchJson('/ios-signer/refresh', {
      method: 'POST',
      timeoutMs: 300000,
      body: { udid: String(udid || ''), ...(opts || {}) },
    });
  }
}

function decodeBase64Bytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function capabilityTarget() {
  return typeof window !== 'undefined' ? window : globalThis;
}

function notifyBridgeCapabilities(target, connected) {
  try {
    if (typeof target?.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      target.dispatchEvent(new CustomEvent('notecomplete:bridge-capabilities', { detail: { connected: Boolean(connected) } }));
    }
  } catch { /* non-DOM test environment */ }
}

function uninstallRemoteCapabilityBridges(target = capabilityTarget()) {
  if (!target) return;
  let removed = false;
  for (const key of ['notecompleteCode', 'notecompleteRBridge', 'notecompleteOffice']) {
    if (target[key]?.__remoteBridge) {
      try { delete target[key]; } catch { target[key] = undefined; }
      removed = true;
    }
  }
  if (removed) notifyBridgeCapabilities(target, false);
}

export function installRemoteCapabilityBridges(runtime, target = capabilityTarget()) {
  if (!target || !runtime) return { installed: false, code: false, rBridge: false, office: false };
  if (!runtime.connected) {
    uninstallRemoteCapabilityBridges(target);
    return { installed: false, code: false, rBridge: false, office: false };
  }

  const installed = { installed: true, code: false, rBridge: false, office: false };

  if (!target.notecompleteCode || target.notecompleteCode.__remoteBridge) {
    target.notecompleteCode = {
      __remoteBridge: true,
      async run(language, source) {
        const res = await runtime.runCode(language, source);
        if (typeof res === 'string') return res;
        if (res == null) return null;
        return res.output ?? [res.stdout, res.stderr].filter(Boolean).join('\n');
      },
    };
    installed.code = true;
  }

  if (!target.notecompleteRBridge || target.notecompleteRBridge.__remoteBridge) {
    target.notecompleteRBridge = {
      __remoteBridge: true,
      status: () => runtime.rStatus(),
      evalFigure: (request = {}) => runtime.rEval({ ...(request || {}), mode: 'figure', figure: true }),
      evalCode: (request = {}) => runtime.rEval({ ...(request || {}), mode: 'code' }),
      openInStudio: async () => ({ ok: false, error: 'R Commander Studio opens on the host device.' }),
    };
    installed.rBridge = true;
  }

  if (!target.notecompleteOffice || target.notecompleteOffice.__remoteBridge) {
    target.notecompleteOffice = {
      __remoteBridge: true,
      status: () => runtime.officeStatus(),
      async blankTemplate(ext = 'docx', lang = 'es-ES') {
        const res = await runtime.officeTemplate(ext, lang);
        if (res?.bytes instanceof Uint8Array) return res;
        if (typeof res?.bytesBase64 === 'string') {
          return { bytes: decodeBase64Bytes(res.bytesBase64), name: res.name || `Untitled.${ext}` };
        }
        return res;
      },
      convert: (request = {}) => runtime.officeConvert(request),
    };
    installed.office = true;
  }

  notifyBridgeCapabilities(target, true);
  return installed;
}

let singleton = null;
export function sharedRemoteRuntime() {
  return (singleton ||= new RemoteAgentRuntime());
}
