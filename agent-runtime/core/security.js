import crypto from 'node:crypto';
import path from 'node:path';
import { PERMISSIONS, normalizePermissions } from './protocol.js';

const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bghp_[A-Za-z0-9]{20,}\b/g,
  /(ANTHROPIC_API_KEY|OPENAI_API_KEY|GEMINI_API_KEY|Authorization:\s*Bearer)\s*[=:]?\s*[^\s"']+/gi,
];

export function redactSecrets(text) {
  let out = String(text ?? '');
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, (m, k) => (k ? `${k}=[REDACTED]` : '[REDACTED]'));
  }
  return out;
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function resolveSandboxedPath(workspaceRoot, targetPath = '.') {
  const root = path.resolve(workspaceRoot);
  const resolved = path.resolve(root, String(targetPath || '.'));
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw Error('Path escapes allowed agent workspace.');
  }
  return resolved;
}

export class PairingManager {
  constructor({ codeTtlMs = 10 * 60 * 1000, maxFailures = 8 } = {}) {
    this.codeTtlMs = codeTtlMs;
    this.maxFailures = maxFailures;
    this.pending = null;
    this.devices = new Map();
    this.failures = 0;
  }

  createPairingCode({ permissions = [PERMISSIONS.READ, PERMISSIONS.WRITE, PERMISSIONS.EXEC] } = {}) {
    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = Date.now() + this.codeTtlMs;
    this.pending = { code, expiresAt, permissions: normalizePermissions(permissions) };
    this.failures = 0;
    return { code, expiresAt };
  }

  currentCode() {
    if (!this.pending || Date.now() > this.pending.expiresAt) return null;
    return { code: this.pending.code, expiresAt: this.pending.expiresAt };
  }

  exchangeCode(code, { deviceName = 'Remote device', platform = 'unknown', transport = 'lan' } = {}) {
    if (!this.pending || Date.now() > this.pending.expiresAt) {
      throw Error('No active pairing code. Generate a fresh code on the host.');
    }
    if (this.failures >= this.maxFailures) {
      this.pending = null;
      throw Error('Too many failed pairing attempts. Generate a new code.');
    }
    if (!safeEqual(String(code || '').trim(), this.pending.code)) {
      this.failures++;
      throw Error('Invalid pairing code.');
    }
    const id = `dev_${crypto.randomBytes(6).toString('hex')}`;
    const token = crypto.randomBytes(32).toString('base64url');
    const device = {
      id,
      token,
      name: String(deviceName || 'Remote device').slice(0, 80),
      platform: String(platform || 'unknown').slice(0, 40),
      transport: String(transport || 'lan').slice(0, 30),
      permissions: [...this.pending.permissions],
      pairedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    };
    this.devices.set(id, device);
    this.pending = null;
    this.failures = 0;
    return { id: device.id, token: device.token, name: device.name, permissions: device.permissions };
  }

  authorize(token, requiredPermission = PERMISSIONS.READ) {
    if (!token) return null;
    for (const dev of this.devices.values()) {
      if (safeEqual(dev.token, token)) {
        dev.lastSeenAt = new Date().toISOString();
        if (requiredPermission && !dev.permissions.includes(requiredPermission) && !dev.permissions.includes(PERMISSIONS.ADMIN)) {
          return { device: dev, forbidden: true };
        }
        return { device: dev, forbidden: false };
      }
    }
    return null;
  }

  listDevices() {
    return [...this.devices.values()].map(({ token, ...pub }) => pub);
  }

  revoke(deviceId) {
    return this.devices.delete(deviceId);
  }

  exportState() {
    return [...this.devices.values()];
  }

  importState(list = []) {
    this.devices.clear();
    for (const dev of list || []) {
      if (dev?.id && dev?.token) this.devices.set(dev.id, { ...dev, permissions: normalizePermissions(dev.permissions) });
    }
  }
}
