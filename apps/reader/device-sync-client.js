const SYNC_PREFS_KEY = 'notecomplete-device-sync-prefs';

const EXCLUDED_KEYS = new Set([
  'notecomplete-agent-bridge-v1',
  SYNC_PREFS_KEY,
  'notecomplete-last-session',
]);

const AUTH_KEY_RE = /(token|auth|oauth|session|secret|credential|api[-_]?key|drive-token|dropbox-token|moodle-token|moodle-session|ai-key)/i;
const NOTE_PREF_PREFIX_RE = /^(notecomplete-|nc-)/;

export function isAuthStorageKey(key) {
  return typeof key === 'string' && NOTE_PREF_PREFIX_RE.test(key) && !EXCLUDED_KEYS.has(key) && AUTH_KEY_RE.test(key);
}

export function isSettingsStorageKey(key) {
  return typeof key === 'string' && NOTE_PREF_PREFIX_RE.test(key) && !EXCLUDED_KEYS.has(key) && !AUTH_KEY_RE.test(key);
}

export function loadDeviceSyncPrefs(store = globalThis.localStorage) {
  try {
    const parsed = JSON.parse(store?.getItem?.(SYNC_PREFS_KEY) || '{}');
    return {
      includeAuth: parsed?.includeAuth === true,
      autoSync: parsed?.autoSync === true,
      lastSyncedAt: Number(parsed?.lastSyncedAt) || 0,
    };
  } catch {
    return { includeAuth: false, autoSync: false, lastSyncedAt: 0 };
  }
}

export function saveDeviceSyncPrefs(patch = {}, store = globalThis.localStorage) {
  const next = { ...loadDeviceSyncPrefs(store), ...(patch || {}) };
  try {
    store?.setItem?.(SYNC_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private mode errors
  }
  return next;
}

function listStorageKeys(store) {
  if (!store) return [];
  const keys = [];
  if (typeof store.length === 'number' && typeof store.key === 'function') {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (typeof k === 'string') keys.push(k);
    }
    return keys;
  }
  return Object.keys(store);
}

export function collectLocalBundle({ store = globalThis.localStorage, includeAuth = false } = {}) {
  const settings = {};
  const auth = {};
  for (const key of listStorageKeys(store)) {
    let val = null;
    try {
      val = store.getItem(key);
    } catch {
      continue;
    }
    if (val == null) continue;
    if (isSettingsStorageKey(key)) {
      settings[key] = val;
    } else if (includeAuth && isAuthStorageKey(key)) {
      auth[key] = val;
    }
  }
  const bundle = {
    updatedAt: Date.now(),
    settings,
  };
  if (includeAuth) bundle.auth = auth;
  return bundle;
}

export function applyRemoteBundle(bundle, { store = globalThis.localStorage, includeAuth = false } = {}) {
  let settingsApplied = 0;
  let authApplied = 0;
  if (!store || !bundle || typeof bundle !== 'object') {
    return { settingsApplied, authApplied };
  }
  if (bundle.settings && typeof bundle.settings === 'object') {
    for (const [key, val] of Object.entries(bundle.settings)) {
      if (!isSettingsStorageKey(key) || val == null) continue;
      try {
        store.setItem(key, typeof val === 'string' ? val : JSON.stringify(val));
        settingsApplied += 1;
      } catch {
        // Ignore individual write failure
      }
    }
  }
  if (includeAuth && bundle.auth && typeof bundle.auth === 'object') {
    for (const [key, val] of Object.entries(bundle.auth)) {
      if (!isAuthStorageKey(key) || val == null) continue;
      try {
        store.setItem(key, typeof val === 'string' ? val : JSON.stringify(val));
        authApplied += 1;
      } catch {
        // Ignore individual write failure
      }
    }
  }
  return { settingsApplied, authApplied };
}

async function bridgeFetchJson(bridgeClient, path, { method = 'GET', body = null, fetchImpl = globalThis.fetch } = {}) {
  const base = String(bridgeClient?.config?.url || bridgeClient?.url || '').replace(/\/+$/, '');
  if (!base) throw Error('Not connected to a paired Desktop or Companion bridge.');
  const token = bridgeClient?.config?.token || bridgeClient?.token || '';
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetchImpl(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || `Bridge HTTP ${res.status}`);
  return data;
}

export async function syncBundleWithBridge(
  bridgeClient,
  { includeAuth = false, store = globalThis.localStorage, fetchImpl = globalThis.fetch } = {},
) {
  if (!bridgeClient) throw Error('Bridge client is required for device sync.');
  const local = collectLocalBundle({ store, includeAuth });
  const payload = {
    updatedAt: local.updatedAt,
    settings: local.settings,
    ...(includeAuth ? { auth: local.auth } : {}),
    includeAuth: Boolean(includeAuth),
  };

  const merged = typeof bridgeClient.syncPutBundle === 'function'
    ? await bridgeClient.syncPutBundle(payload)
    : await bridgeFetchJson(bridgeClient, '/sync/bundle', { method: 'PUT', body: payload, fetchImpl });

  const applied = applyRemoteBundle(merged, { store, includeAuth });

  let noteCount = null;
  try {
    const manifest = typeof bridgeClient.syncManifest === 'function'
      ? await bridgeClient.syncManifest()
      : await bridgeFetchJson(bridgeClient, '/sync/manifest', { fetchImpl });
    if (Array.isArray(manifest?.notes)) noteCount = manifest.notes.length;
  } catch {
    noteCount = null;
  }

  const syncedAt = Date.now();
  saveDeviceSyncPrefs({ includeAuth: Boolean(includeAuth), lastSyncedAt: syncedAt }, store);
  return {
    ok: true,
    merged,
    applied,
    noteCount,
    syncedAt,
  };
}

export async function getIosSignerStatus(bridgeClient, { fetchImpl = globalThis.fetch } = {}) {
  if (!bridgeClient) throw Error('Bridge client is required.');
  if (typeof bridgeClient.iosSignerStatus === 'function') {
    return bridgeClient.iosSignerStatus();
  }
  return bridgeFetchJson(bridgeClient, '/ios-signer/status', { fetchImpl });
}

export async function triggerIosSignerRefresh(
  bridgeClient,
  udid = '',
  opts = {},
  { fetchImpl = globalThis.fetch } = {},
) {
  if (!bridgeClient) throw Error('Bridge client is required.');
  if (typeof bridgeClient.iosSignerRefresh === 'function') {
    return bridgeClient.iosSignerRefresh(udid, opts);
  }
  return bridgeFetchJson(bridgeClient, '/ios-signer/refresh', {
    method: 'POST',
    body: { udid: String(udid || ''), ...(opts || {}) },
    fetchImpl,
  });
}
