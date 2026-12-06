import {
  BLE_SERVICE_UUID,
  BLE_BOOTSTRAP_CHAR_UUID,
  BLE_CONTROL_CHAR_UUID,
  PROTOCOL_VERSION,
  TRANSPORTS,
} from '../core/protocol.js';

export function buildBluetoothDescriptor({
  bridgeId,
  hostName = 'NoteComplete Host',
  runtimeLabel = 'Linux',
  endpoints = [],
  pairCode = null,
  wifiDirect = null,
  tailscale = null,
} = {}) {
  return {
    v: PROTOCOL_VERSION,
    serviceUuid: BLE_SERVICE_UUID,
    bootstrapCharUuid: BLE_BOOTSTRAP_CHAR_UUID,
    controlCharUuid: BLE_CONTROL_CHAR_UUID,
    bridgeId,
    hostName: String(hostName || 'NoteComplete Host').slice(0, 48),
    runtime: runtimeLabel,
    transports: [
      ...(wifiDirect ? [TRANSPORTS.WIFI_DIRECT] : []),
      ...(endpoints.length ? [TRANSPORTS.LAN] : []),
      ...(tailscale ? [TRANSPORTS.TAILSCALE] : []),
      TRANSPORTS.BLUETOOTH,
    ],
    endpoints: endpoints.slice(0, 4),
    wifiDirect: wifiDirect || null,
    tailscale: tailscale || null,
    pairCode: pairCode || null,
    note: 'Bluetooth discovers & negotiates connection (Wi-Fi Direct / LAN / Tailscale) or relays lightweight prompts when no shared Wi-Fi exists.',
  };
}

export function encodeBluetoothPayload(descriptor) {
  return Buffer.from(JSON.stringify(descriptor), 'utf8');
}

export function decodeBluetoothPayload(input) {
  const raw = Buffer.isBuffer(input)
    ? input.toString('utf8')
    : input instanceof Uint8Array
      ? Buffer.from(input).toString('utf8')
      : String(input || '');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || parsed.serviceUuid !== BLE_SERVICE_UUID) {
    throw Error('Invalid NoteComplete Bluetooth bootstrap payload.');
  }
  return parsed;
}

export function selectBestTransport(descriptor, { preferLocalhost = false } = {}) {
  if (!descriptor) return null;
  if (preferLocalhost && descriptor.localhost) return { transport: TRANSPORTS.LOCALHOST, url: descriptor.localhost };
  if (descriptor.wifiDirect?.url) return { transport: TRANSPORTS.WIFI_DIRECT, url: descriptor.wifiDirect.url };
  if (Array.isArray(descriptor.endpoints) && descriptor.endpoints.length) {
    return { transport: TRANSPORTS.LAN, url: descriptor.endpoints[0] };
  }
  if (descriptor.tailscale) return { transport: TRANSPORTS.TAILSCALE, url: descriptor.tailscale };
  return { transport: TRANSPORTS.BLUETOOTH, url: null };
}
