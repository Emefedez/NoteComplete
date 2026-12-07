import { sharedRemoteRuntime } from './agent-bridge-client.js';
import {
  getIosSignerStatus,
  loadDeviceSyncPrefs,
  saveDeviceSyncPrefs,
  syncBundleWithBridge,
  triggerIosSignerRefresh,
} from './device-sync-client.js';
import { canScanQr, scanQr } from './qr-scan.js';

let qrLoader = null;
async function renderBridgeQr(container, payload) {
  try {
    const { default: qrcode } = await (qrLoader ||= import('./vendor/qrcode/qrcode.mjs'));
    const qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    container.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true });
    const svg = container.querySelector('svg');
    if (svg) {
      svg.setAttribute('aria-label', 'Bridge pairing QR code');
      svg.style.width = '120px';
      svg.style.height = '120px';
      svg.style.display = 'block';
    }
  } catch {
    container.textContent = '';
  }
}

export function parseBridgeQrPayload(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj.url === 'string' && obj.url.trim()) {
      return { url: obj.url.trim(), code: String(obj.code || '').trim() };
    }
  } catch {}
  try {
    const u = new URL(text);
    if (u.protocol === 'notecomplete-bridge:' || u.searchParams.has('code')) {
      const url = u.searchParams.get('url') || `${u.origin}`;
      const code = u.searchParams.get('code') || '';
      if (url) return { url: url.trim(), code: code.trim() };
    }
  } catch {}
  return null;
}

const COMPANION_APK_URL = 'https://github.com/Emefedez/NoteComplete-Companion/releases/latest';

const REMOTE_CAPABILITIES = [
  { id: 'agents', label: 'AI Agents' },
  { id: 'office', label: 'Euro-Office' },
  { id: 'code', label: 'Code Runner' },
  { id: 'r', label: 'R Bridge' },
  { id: 'sync', label: 'LAN Sync' },
];

const mk = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter(Boolean));
  return el;
};

const makeApkLink = () => mk('a', {
  href: COMPANION_APK_URL,
  target: '_blank',
  rel: 'noopener noreferrer',
  className: 'agent-apk-link',
  textContent: 'Download Android Companion APK',
  style: 'display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:6px;border:1px solid var(--accent);background:var(--accent-soft);color:var(--accent);font:600 12px/1.2 system-ui,sans-serif;text-decoration:none;',
});

const makeCapabilityChip = (label) => mk('span', {
  className: 'agent-cap-badge',
  textContent: `✓ ${label}`,
  style: 'display:inline-block;padding:2px 8px;border-radius:999px;font:600 11px/1.4 system-ui,sans-serif;background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent);',
});

export function renderAgentBridgeCard(mount, { status = () => {}, onConnected = () => {} } = {}) {
  if (!mount) return;
  const hostBridge = globalThis.notecompleteBridge || null;
  const remote = sharedRemoteRuntime();

  async function renderDesktopHost() {
    mount.replaceChildren(mk('p', { className: 'wizard-hint', textContent: 'Checking agent environment…' }));
    try {
      const info = await hostBridge.status();
      const env = info.environment || {};
      const provs = (await hostBridge.providers().catch(() => [])) || [];
      const installed = provs.filter((p) => p.installed);

      const badge = mk('span', {
        className: 'agent-env-badge',
        textContent: env.label || env.kind || 'Native',
        style: 'display:inline-block;padding:2px 8px;border-radius:999px;font:700 11px/1.4 system-ui,sans-serif;background:var(--accent-soft);color:var(--accent);border:1px solid var(--accent);',
      });
      const head = mk('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;' },
        mk('strong', { textContent: 'Agent environment & AI Harness Bridge' }),
        badge,
        mk('span', { className: 'muted', textContent: env.ready ? 'Ready' : 'Needs setup' }),
      );

      const details = mk('p', {
        className: 'wizard-hint',
        textContent: env.kind === 'wsl'
          ? (env.wslInstalled
              ? `${env.distro?.name || 'WSL'} (WSL${env.distro?.version || 2}) · Git: ${env.git?.installed ? 'Installed' : 'Missing'} · Providers: ${installed.map((p) => p.name).join(', ') || 'None installed'}`
              : env.installGuide || 'Install WSL2 Ubuntu (`wsl --install -d Ubuntu`) to run Linux agents on Windows.')
          : `${env.label || 'Native'} (${env.os || ''}) · Git: ${env.git?.installed ? 'Installed' : 'Missing'} · Providers: ${installed.map((p) => p.name).join(', ') || 'None detected'}`,
      });

      const controls = mk('div', { className: 'wizard-inline-row', style: 'margin-top:6px;' });
      if (env.kind === 'wsl' && Array.isArray(env.distros) && env.distros.length > 1) {
        const sel = mk('select', { 'aria-label': 'WSL distribution' });
        for (const d of env.distros) {
          sel.append(mk('option', { value: d.name, textContent: `${d.name} (WSL${d.version})`, selected: d.name === env.distro?.name }));
        }
        sel.onchange = async () => {
          await hostBridge.setWslDistro(sel.value).catch(() => {});
          renderDesktopHost();
        };
        controls.append(sel);
      }

      if (!info.running) {
        const startBtn = mk('button', { type: 'button', className: 'primary', textContent: 'Start AI Harness Bridge' });
        startBtn.onclick = async () => {
          startBtn.disabled = true;
          try {
            await hostBridge.start();
            status('AI Harness Bridge started. Pair Android, iPad, or another device.');
            renderDesktopHost();
          } catch (e) { status(e.message, true); startBtn.disabled = false; }
        };
        controls.append(startBtn);
      } else {
        const newCodeBtn = mk('button', { type: 'button', textContent: 'New pairing code' });
        newCodeBtn.onclick = async () => { await hostBridge.pairCode(); renderDesktopHost(); };
        const stopBtn = mk('button', { type: 'button', textContent: 'Stop Bridge' });
        stopBtn.onclick = async () => { await hostBridge.stop(); status('AI Harness Bridge stopped.'); renderDesktopHost(); };
        controls.append(newCodeBtn, stopBtn);
      }

      const box = mk('div', {
        className: 'agent-bridge-card',
        style: 'border:1px solid var(--line);border-radius:8px;padding:10px 12px;display:grid;gap:6px;background:var(--surface);',
      }, head, details, controls);

      if (info.running) {
        const lan = (info.lanUrls || [])[0] || info.origin;
        const code = info.pairCode?.code || '—';
        let bridgePort = '41239';
        try { bridgePort = new URL(lan).port || '41239'; } catch {}
        const fwCmd = /win/i.test(env.os || '')
          ? `netsh advfirewall firewall add rule name="NoteComplete Bridge" dir=in action=allow protocol=TCP localport=${bridgePort}`
          : /darwin|mac/i.test(env.os || '')
          ? `sudo /usr/libexec/ApplicationFirewall/socketfilterfw --add /Applications/NoteComplete.app`
          : `sudo ufw allow ${bridgePort}/tcp && sudo ufw reload`;
        const fwCopyBtn = mk('button', { type: 'button', textContent: 'Copy firewall command', style: 'min-height:24px;padding:2px 8px;font-size:11.5px;' });
        fwCopyBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(fwCmd);
            fwCopyBtn.textContent = 'Copied!';
            setTimeout(() => { fwCopyBtn.textContent = 'Copy firewall command'; }, 1800);
          } catch { status(fwCmd); }
        };
        const qrBox = mk('div', { className: 'bridge-qr-wrap' });
        const qrHolder = mk('div', { className: 'bridge-qr-svg' });
        const qrMeta = mk('div', { className: 'bridge-qr-meta' },
          mk('div', { className: 'bridge-qr-pin', textContent: `PIN: ${code}` }),
          mk('div', { className: 'wizard-hint', textContent: `Bridge URL: ${lan}` }),
          mk('div', { className: 'wizard-hint', textContent: 'Scan this QR from NoteComplete on iPad, Android, or Web to pair instantly (shares AI Agents, LAN Sync, Euro-Office, Code Runner & R Bridge).' }),
          mk('div', { style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px;' },
            mk('code', { textContent: fwCmd, style: 'font-size:11px;padding:2px 6px;border-radius:4px;background:var(--surface);border:1px solid var(--line);user-select:all;' }),
            fwCopyBtn,
          ),
        );
        qrBox.append(qrHolder, qrMeta);
        box.append(qrBox);
        if (lan && code && code !== '—') {
          void renderBridgeQr(qrHolder, JSON.stringify({ t: 'nc-bridge', url: lan, code }));
        }
        if (info.devices?.length) {
          const devList = mk('div', { style: 'display:grid;gap:4px;' });
          for (const d of info.devices) {
            const rev = mk('button', { type: 'button', textContent: 'Revoke' });
            rev.onclick = async () => { await hostBridge.revoke(d.id); renderDesktopHost(); };
            devList.append(mk('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;' },
              mk('span', { textContent: `${d.name} (${d.platform} · ${d.transport})` }), rev));
          }
          box.append(devList);
        }
      }
      if (globalThis.notecompleteIosSigner) {
        const iosRow = mk('div', {
          className: 'ios-signer-row',
          style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--line);font-size:12px;',
        });
        const iosText = mk('span', { className: 'wizard-hint', textContent: 'iOS Signer: checking connected iPads…' });
        const iosRefreshBtn = mk('button', { type: 'button', textContent: 'Refresh iPad IPA' });
        iosRefreshBtn.onclick = async () => {
          iosRefreshBtn.disabled = true;
          iosText.textContent = 'iOS Signer: refreshing iPad IPA…';
          try {
            const res = await globalThis.notecompleteIosSigner.refreshDevice('');
            iosText.textContent = res?.message || (res?.ok ? 'iPad IPA refreshed.' : 'Refresh unavailable.');
            if (res?.installHint && !res?.ok) iosText.title = res.installHint;
          } catch (err) {
            iosText.textContent = `iOS Signer: ${err.message}`;
          } finally {
            iosRefreshBtn.disabled = false;
          }
        };
        iosRow.append(iosText, iosRefreshBtn);
        box.append(iosRow);
        void globalThis.notecompleteIosSigner.status().then((st) => {
          const count = st?.devices?.length || 0;
          const devNames = count ? st.devices.map((d) => d.name || d.udid).join(', ') : 'No iPad detected';
          const refreshNote = st?.needsRefresh ? ' · 7-day refresh due' : ' · 7-day cert OK';
          iosText.textContent = `iOS Signer: ${count ? `${count} iPad (${devNames})` : devNames}${st?.signingHistory?.length ? refreshNote : ''}`;
        }).catch(() => {
          iosText.textContent = 'iOS Signer: ready (connect iPad via USB or Wi-Fi).';
        });
      }
      mount.replaceChildren(box);
    } catch (e) {
      mount.replaceChildren(mk('p', { className: 'wizard-hint', textContent: `Bridge unavailable: ${e.message}` }));
    }
  }

  function renderRemoteClient() {
    const st = remote.state;
    const box = mk('div', {
      className: 'agent-bridge-card',
      style: 'border:1px solid var(--line);border-radius:8px;padding:10px 12px;display:grid;gap:8px;background:var(--surface);',
    });
    box.append(
      mk('strong', { textContent: 'Connect to AI Bridge / Android Companion' }),
      mk('p', {
        className: 'wizard-hint',
        textContent: 'Run Claude Code, Codex, OpenCode or Linux agents from your Android Companion (this device), or from your Desktop/WSL Bridge over LAN, Tailscale, or Bluetooth (works in libraries without shared Wi-Fi).',
      }),
    );

    if (st) {
      const disc = mk('button', { type: 'button', textContent: 'Disconnect' });
      disc.onclick = () => { remote.disconnect(); status('Disconnected from AI Bridge.'); renderRemoteClient(); onConnected(); };
      const capChips = new Map();
      const capRow = mk('div', {
        className: 'agent-cap-list',
        style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;',
      }, mk('span', { className: 'wizard-hint', textContent: 'Unlocked:' }));
      for (const cap of REMOTE_CAPABILITIES) {
        const chip = makeCapabilityChip(cap.label);
        capChips.set(cap.id, chip);
        capRow.append(chip);
      }
      box.append(
        mk('p', { className: 'wizard-hint', textContent: `Connected: ${st.url} (${st.transport || 'lan'})` }),
        capRow,
        mk('div', { className: 'wizard-inline-row' }, disc, makeApkLink()),
      );

      // Device Sync & iOS Signer section
      const prefs = loadDeviceSyncPrefs();
      const syncSection = mk('div', {
        className: 'device-sync-section',
        style: 'margin-top:4px;padding-top:8px;border-top:1px solid var(--line);display:grid;gap:6px;',
      });
      const syncTitle = mk('strong', { textContent: 'Device Sync & iOS Signer', style: 'font-size:13px;' });
      const syncStatus = mk('p', {
        className: 'wizard-hint',
        ariaLive: 'polite',
        textContent: prefs.lastSyncedAt
          ? `Last synced ${new Date(prefs.lastSyncedAt).toLocaleTimeString()}`
          : 'Free LAN sync for notes and preferences over your paired bridge.',
      });

      const includeAuthInput = mk('input', { type: 'checkbox', checked: prefs.includeAuth });
      const includeAuthLabel = mk('label', {
        style: 'display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;',
      }, includeAuthInput, mk('span', { textContent: 'Include cloud & AI auth tokens' }));

      const autoSyncInput = mk('input', { type: 'checkbox', checked: prefs.autoSync });
      const autoSyncLabel = mk('label', {
        style: 'display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;',
      }, autoSyncInput, mk('span', { textContent: 'Auto-sync on connect' }));

      includeAuthInput.onchange = () => saveDeviceSyncPrefs({ includeAuth: includeAuthInput.checked });
      autoSyncInput.onchange = () => saveDeviceSyncPrefs({ autoSync: autoSyncInput.checked });

      const syncBtn = mk('button', { type: 'button', className: 'primary', textContent: 'Sync Settings & Notes' });
      const runSync = async () => {
        syncBtn.disabled = true;
        syncStatus.textContent = 'Syncing settings & notes manifest…';
        try {
          const res = await syncBundleWithBridge(remote, { includeAuth: includeAuthInput.checked });
          const noteSummary = typeof res.noteCount === 'number' ? ` · ${res.noteCount} note(s) indexed on host` : '';
          const authSummary = includeAuthInput.checked ? `, ${res.applied.authApplied} auth key(s)` : '';
          syncStatus.textContent = `Synced ${res.applied.settingsApplied} setting(s)${authSummary}${noteSummary}.`;
          status('Device sync completed.');
        } catch (err) {
          syncStatus.textContent = `Sync failed: ${err.message}`;
        } finally {
          syncBtn.disabled = false;
        }
      };
      syncBtn.onclick = runSync;

      const iosRow = mk('div', {
        className: 'ios-signer-row',
        style: 'display:none;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:4px;font-size:12px;',
      });
      const iosLabel = mk('span', { className: 'wizard-hint', textContent: 'iOS Signer: checking…' });
      const iosRefreshBtn = mk('button', { type: 'button', textContent: 'Refresh iPad IPA' });
      let primaryUdid = '';
      iosRefreshBtn.onclick = async () => {
        iosRefreshBtn.disabled = true;
        iosLabel.textContent = 'iOS Signer: refreshing iPad IPA…';
        try {
          const res = await triggerIosSignerRefresh(remote, primaryUdid);
          iosLabel.textContent = res?.message || (res?.ok ? 'iPad IPA refreshed.' : 'Refresh needs setup.');
          if (res?.installHint && !res?.ok) iosLabel.title = res.installHint;
        } catch (err) {
          iosLabel.textContent = `iOS Signer: ${err.message}`;
        } finally {
          iosRefreshBtn.disabled = false;
        }
      };
      iosRow.append(iosLabel, iosRefreshBtn);

      syncSection.append(
        syncTitle,
        mk('div', { className: 'wizard-inline-row' }, syncBtn),
        mk('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;' }, includeAuthLabel, autoSyncLabel),
        syncStatus,
        iosRow,
      );
      box.append(syncSection);

      mount.replaceChildren(box);
      if (prefs.autoSync) {
        void runSync();
      }
      void Promise.all([
        remote.officeStatus().catch(() => null),
        remote.rStatus().catch(() => null),
        getIosSignerStatus(remote).catch(() => null),
      ]).then(([office, r, ios]) => {
        const officeChip = capChips.get('office');
        if (officeChip && office?.version) officeChip.title = `Euro-Office ${office.version}`;
        const rChip = capChips.get('r');
        if (rChip && r?.rVersion) rChip.title = `R ${r.rVersion}`;
        if (ios && typeof ios === 'object') {
          iosRow.style.display = 'flex';
          const count = ios.devices?.length || 0;
          primaryUdid = ios.devices?.[0]?.udid || '';
          const devLabel = count
            ? `${count} iPad connected (${ios.devices.map((d) => d.name || d.udid).join(', ')})`
            : 'No iPad connected';
          const certLabel = ios.needsRefresh
            ? ' · 7-day refresh due'
            : (ios.signingHistory?.length ? ' · 7-day cert active' : '');
          iosLabel.textContent = `iOS Signer: ${devLabel}${certLabel}`;
        }
      });
      return;
    }

    const urlInput = mk('input', { type: 'url', placeholder: 'http://192.168.1.x:41239', style: 'flex:1;min-width:170px;' });
    const codeInput = mk('input', { type: 'text', inputMode: 'numeric', placeholder: '6-digit PIN', maxLength: 6, style: 'width:110px;' });
    const pairBtn = mk('button', { type: 'button', className: 'primary', textContent: 'Pair' });
    const scanQrBtn = canScanQr() ? mk('button', { type: 'button', textContent: 'Scan Bridge QR' }) : null;
    const companionBtn = mk('button', { type: 'button', textContent: 'Local Android Companion' });
    const btBtn = mk('button', { type: 'button', textContent: 'Discover via Bluetooth' });
    const msg = mk('p', { className: 'wizard-hint', ariaLive: 'polite' });

    let pairingRun = 0;
    let pairingActive = false;
    const resetPairButton = () => {
      pairingActive = false;
      pairBtn.textContent = 'Pair';
      pairBtn.classList.add('primary');
      pairBtn.classList.remove('danger');
      pairBtn.disabled = false;
    };

    const startPairing = async () => {
      if (pairingActive) {
        pairingRun++;
        resetPairButton();
        msg.textContent = 'Pairing cancelled.';
        return;
      }
      const runId = ++pairingRun;
      pairingActive = true;
      pairBtn.textContent = 'Cancel pairing';
      pairBtn.classList.remove('primary');
      pairBtn.classList.add('danger');
      msg.textContent = 'Pairing… (click Cancel pairing to stop)';
      try {
        const env = await remote.pair({ url: urlInput.value, code: codeInput.value, deviceName: navigator.platform || 'Mobile', platform: /Android/i.test(navigator.userAgent) ? 'android' : 'ios' });
        if (runId !== pairingRun) return;
        resetPairButton();
        status(`Connected to ${env.label || 'AI Bridge'}.`);
        renderRemoteClient();
        onConnected();
      } catch (e) {
        if (runId !== pairingRun) return;
        msg.textContent = e.message;
        resetPairButton();
      }
    };
    pairBtn.onclick = startPairing;
    if (scanQrBtn) {
      scanQrBtn.onclick = async () => {
        scanQrBtn.disabled = true;
        msg.textContent = 'Point the camera at the Desktop Bridge QR code…';
        try {
          const raw = await scanQr(msg);
          const parsed = parseBridgeQrPayload(raw);
          if (!parsed) {
            msg.textContent = 'That QR code is not a NoteComplete Bridge pairing code.';
            return;
          }
          urlInput.value = parsed.url;
          codeInput.value = parsed.code;
          msg.textContent = `Scanned ${parsed.url} — pairing…`;
          await startPairing();
        } catch (e) {
          if (e?.name !== 'AbortError') msg.textContent = e?.message || 'Could not scan QR code.';
        } finally {
          scanQrBtn.disabled = false;
        }
      };
    }
    companionBtn.onclick = async () => {
      companionBtn.disabled = true;
      msg.textContent = 'Checking http://127.0.0.1:41239…';
      try {
        const env = await remote.connectLocalCompanion();
        status(`Connected to ${env.label || 'Android Companion'}.`);
        renderRemoteClient();
        onConnected();
      } catch (e) { msg.textContent = e.message; companionBtn.disabled = false; }
    };
    btBtn.onclick = async () => {
      btBtn.disabled = true;
      msg.textContent = 'Scanning for nearby NoteComplete Bluetooth Bridge…';
      try {
        const env = await remote.discoverViaBluetooth();
        status(`Paired via Bluetooth to ${env.label || 'AI Bridge'}.`);
        renderRemoteClient();
        onConnected();
      } catch (e) { msg.textContent = e.message; btBtn.disabled = false; }
    };

    box.append(
      mk('div', { className: 'wizard-inline-row' }, urlInput, codeInput, pairBtn),
      mk('div', { className: 'wizard-inline-row' }, scanQrBtn, companionBtn, btBtn, makeApkLink()),
      msg,
    );
    mount.replaceChildren(box);
  }

  if (hostBridge) renderDesktopHost();
  else renderRemoteClient();
}
