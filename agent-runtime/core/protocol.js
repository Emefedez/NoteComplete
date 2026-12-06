export const PROTOCOL_VERSION = '1.0.0';
export const DEFAULT_BRIDGE_PORT = 41239;

export const BLE_SERVICE_UUID = '7c3e4a10-9f2b-4d61-a8e0-5b1f2c3d4e00';
export const BLE_BOOTSTRAP_CHAR_UUID = '7c3e4a11-9f2b-4d61-a8e0-5b1f2c3d4e01';
export const BLE_CONTROL_CHAR_UUID = '7c3e4a12-9f2b-4d61-a8e0-5b1f2c3d4e02';

export const SESSION_STATES = Object.freeze({
  STARTING: 'starting',
  RUNNING: 'running',
  WAITING: 'waiting',
  COMPLETED: 'completed',
  FAILED: 'failed',
  STOPPED: 'stopped',
});

export const RUNTIME_KINDS = Object.freeze({
  NATIVE: 'native',
  WSL: 'wsl',
  COMPANION: 'companion',
  REMOTE: 'remote',
  MOCK: 'mock',
});

export const TRANSPORTS = Object.freeze({
  LOCALHOST: 'localhost',
  LAN: 'lan',
  WIFI_DIRECT: 'wifi-direct',
  TAILSCALE: 'tailscale',
  TUNNEL: 'tunnel',
  BLUETOOTH: 'bluetooth',
});

export const PERMISSIONS = Object.freeze({
  READ: 'read',
  WRITE: 'write',
  EXEC: 'exec',
  ADMIN: 'admin',
});

export function normalizePermissions(input) {
  if (!Array.isArray(input) || !input.length) return [PERMISSIONS.READ, PERMISSIONS.WRITE, PERMISSIONS.EXEC];
  const valid = new Set(Object.values(PERMISSIONS));
  const out = [...new Set(input.filter((p) => valid.has(p)))];
  return out.length ? out : [PERMISSIONS.READ];
}
