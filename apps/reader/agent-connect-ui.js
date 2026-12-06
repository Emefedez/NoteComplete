import { sharedRemoteRuntime } from './agent-bridge-client.js';

const mk = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter(Boolean));
  return el;
};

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
        box.append(mk('p', {
          className: 'wizard-hint',
          textContent: `Bridge URL: ${lan}  ·  Pairing PIN: ${code}  ·  Bluetooth bootstrap ready (use on iPad / Android without shared Wi-Fi).`,
        }));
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
      box.append(
        mk('p', { className: 'wizard-hint', textContent: `Connected: ${st.url} (${st.transport || 'lan'})` }),
        mk('div', { className: 'wizard-inline-row' }, disc),
      );
      mount.replaceChildren(box);
      return;
    }

    const urlInput = mk('input', { type: 'url', placeholder: 'http://192.168.1.x:41239', style: 'flex:1;min-width:170px;' });
    const codeInput = mk('input', { type: 'text', inputMode: 'numeric', placeholder: '6-digit PIN', maxLength: 6, style: 'width:110px;' });
    const pairBtn = mk('button', { type: 'button', className: 'primary', textContent: 'Pair' });
    const companionBtn = mk('button', { type: 'button', textContent: 'Local Android Companion' });
    const btBtn = mk('button', { type: 'button', textContent: 'Discover via Bluetooth' });
    const msg = mk('p', { className: 'wizard-hint', ariaLive: 'polite' });

    pairBtn.onclick = async () => {
      pairBtn.disabled = true;
      msg.textContent = 'Pairing…';
      try {
        const env = await remote.pair({ url: urlInput.value, code: codeInput.value, deviceName: navigator.platform || 'Mobile', platform: /Android/i.test(navigator.userAgent) ? 'android' : 'ios' });
        status(`Connected to ${env.label || 'AI Bridge'}.`);
        renderRemoteClient();
        onConnected();
      } catch (e) { msg.textContent = e.message; pairBtn.disabled = false; }
    };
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
      mk('div', { className: 'wizard-inline-row' }, companionBtn, btBtn),
      msg,
    );
    mount.replaceChildren(box);
  }

  if (hostBridge) renderDesktopHost();
  else renderRemoteClient();
}
