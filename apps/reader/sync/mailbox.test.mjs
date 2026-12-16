import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveMailboxKey,
  sealEnvelope,
  openEnvelope,
  planMailboxPull,
} from './mailbox.js';

test('Cloud Mailbox encrypts, authenticates header AAD, and decrypts delta envelopes', async () => {
  const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  const key = await deriveMailboxKey('solar-maple-ridge-velvet-orbit-cedar', salt);
  const header = { deviceId: 'ipad-1', seq: 42, noteId: 'lecture-3.nfedit', ts: 1700000000 };
  const payload = new TextEncoder().encode(JSON.stringify({ op: 'add-stroke', page: 2 }));

  const sealed = await sealEnvelope(key, header, payload);
  const opened = await openEnvelope(key, sealed);
  assert.deepEqual(opened.header, header);
  assert.deepEqual(opened.payload, payload);

  // Tampering with authenticated header must fail AES-GCM verification
  const tampered = new Uint8Array(sealed);
  tampered[25] ^= 0x01;
  await assert.rejects(() => openEnvelope(key, tampered));
});

test('planMailboxPull selects only unseen remote device envelopes in sequence order', () => {
  const remote = [
    { deviceId: 'mac', seq: 1, path: 'log/mac/1.bin' },
    { deviceId: 'ipad', seq: 3, path: 'log/ipad/3.bin' },
    { deviceId: 'ipad', seq: 1, path: 'log/ipad/1.bin' },
    { deviceId: 'ipad', seq: 2, path: 'log/ipad/2.bin' },
    { deviceId: 'linux', seq: 1, path: 'log/linux/1.bin' },
  ];
  const plan = planMailboxPull(remote, { ipad: 1 }, 'mac');
  assert.deepEqual(
    plan.map((e) => `${e.deviceId}:${e.seq}`),
    ['ipad:2', 'ipad:3', 'linux:1']
  );
});
