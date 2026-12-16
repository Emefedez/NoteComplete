/**
 * Zero-server Cloud Mailbox Sync codec & watermark state machine (inspired by InkStead).
 *
 * Works over any existing cloud folder provider NoteComplete already supports
 * (Google Drive, Dropbox, Nextcloud/WebDAV) with zero server to host:
 * each device appends only to `<sync-root>/log/<device-id>/<seq>.bin`, making
 * cloud file overwrites and conflicts structurally impossible.
 *
 * Envelope binary format ("NCM1"):
 *   [0..4]   ASCII "NCM1"
 *   [4..16]  12-byte random AES-GCM IV
 *   [16..20] uint32 big-endian header JSON byte length
 *   [20..20+H] UTF-8 JSON header (authenticated as AES-GCM AAD)
 *   [20+H..] AES-GCM-256 ciphertext + 16-byte auth tag
 */

const MAGIC = new Uint8Array([0x4e, 0x43, 0x4d, 0x31]); // "NCM1"

function getSubtle() {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('WebCrypto SubtleCrypto is unavailable.');
  return subtle;
}

export async function deriveMailboxKey(passphrase, saltBytes) {
  const subtle = getSubtle();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 120_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function sealEnvelope(key, header, payloadBytes) {
  const subtle = getSubtle();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const ciphertext = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: headerBytes }, key, payloadBytes)
  );

  const out = new Uint8Array(4 + 12 + 4 + headerBytes.length + ciphertext.length);
  out.set(MAGIC, 0);
  out.set(iv, 4);
  new DataView(out.buffer).setUint32(16, headerBytes.length, false);
  out.set(headerBytes, 20);
  out.set(ciphertext, 20 + headerBytes.length);
  return out;
}

export async function openEnvelope(key, bytes) {
  if (!bytes || bytes.length < 36) throw new Error('Truncated mailbox envelope.');
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC[i]) throw new Error('Invalid mailbox envelope magic.');
  }
  const iv = bytes.subarray(4, 16);
  const headerLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16, false);
  if (20 + headerLen >= bytes.length) throw new Error('Corrupt mailbox header length.');
  const headerBytes = bytes.subarray(20, 20 + headerLen);
  const ciphertext = bytes.subarray(20 + headerLen);

  const subtle = getSubtle();
  const plaintext = new Uint8Array(
    await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: headerBytes }, key, ciphertext)
  );
  const header = JSON.parse(new TextDecoder().decode(headerBytes));
  return { header, payload: plaintext };
}

/**
 * Given remote log entries [{ deviceId, seq, path }] and local watermarks
 * { [deviceId]: lastAppliedSeq }, return the ordered list of unseen envelopes to fetch.
 */
export function planMailboxPull(remoteEntries, localWatermarks, selfDeviceId) {
  return remoteEntries
    .filter((e) => e.deviceId !== selfDeviceId && e.seq > (localWatermarks[e.deviceId] ?? 0))
    .sort((a, b) => a.deviceId.localeCompare(b.deviceId) || a.seq - b.seq);
}
