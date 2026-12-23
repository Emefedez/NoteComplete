import { icon } from './icons.js';
import { webpControl, presets, presetOf, presetZoomDetail, presetRasterOnZoom, presetFastLiveInk } from './quality.js';
import { LOCAL_ID, LOCAL_LABEL } from './local-ai.js';
import { moduleButton, registerBuiltInModules, showsSettings } from './setup-modules.js';
import { describe as describeAgentTool, AI_FORMAT_OPTIONS, readAiFormat, syncAiFormat, writeAiFormat } from './agents.js';
import { renderSuccessionEditor, renderT3StatusCard } from './ai-failover.js';
import { renderAgentBridgeCard } from './agent-connect-ui.js';
import { buildPackTree, renderPrefabsStep, hasPrefabChanges, applyPrefabDraft } from './setup-prefabs.js';
import { PRESETS } from './themes.js';
import { loadDeviceSyncPrefs, saveDeviceSyncPrefs } from './device-sync-client.js';

export const SETUP_KEY = 'notecomplete-setup';
export const SETUP_VERSION = 2;
export const KOFI_URL = 'https://ko-fi.com/emefedez';
export const GITHUB_URL = 'https://github.com/Emefedez';
const CLAIM_KEY = 'notecomplete-setup-claim';
const AI_KEY = 'notecomplete-ai-provider';


export function readSetup(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage?.getItem(SETUP_KEY) || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch { return null; }
}
export function saveSetup(patch, storage = globalThis.localStorage) {
  const next = { completed: false, skipped: false, version: SETUP_VERSION, step: '', ...readSetup(storage), ...patch };
  try { storage?.setItem(SETUP_KEY, JSON.stringify(next)); } catch {   }
  return next;
}
export function shouldOpen(state, { automated = false } = {}) {
  if (automated) return false;
  if (!state) return true;
  return !((state.completed || state.skipped) && (state.version || 0) >= SETUP_VERSION);
}
export function isPhoneOrTablet({ userAgent = '', maxTouchPoints = 0, coarse = false } = {}) {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return true;
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return true;
  return coarse;
}
export const suggestedPreset = (mobile) => (mobile ? 'performance' : 'balanced');

export function aiChoices(providers = []) {
  const list = (Array.isArray(providers) ? providers : []).map((p) => ({ id: p.id, label: p.label, available: p.available !== false, tag: p.available === false ? 'not found' : '' }));
  if (!list.some((p) => p.id === LOCAL_ID)) list.push({ id: LOCAL_ID, label: LOCAL_LABEL, available: false, tag: 'needs WebGPU' });
  for (const p of list) if (p.id === LOCAL_ID && p.available) p.tag = 'downloads a small model on first use';
  list.push({ id: 'none', label: 'No AI', available: true, tag: 'AI features stay in the menus' });
  return list;
}
export function currentAi(choices, saved, none = false) {
  if (saved && choices.some((c) => c.id === saved)) return saved;
  if (none) return 'none';
  return (choices.find((c) => c.available && c.id !== 'none') || { id: 'none' }).id;
}

export const DONE = {
  title: 'All done!',
  text: 'NoteComplete is ready. You can reopen this wizard anytime from Help ▸ Setup wizard.',
  ok: 'OK',
  github: 'More of my projects on GitHub',
  url: GITHUB_URL,
};


const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return el;
};
const optionalTag = () => make('span', { className: 'wizard-optional', textContent: '(Optional)' });

function section(parent, title, hint, optional = false) {
  const wrap = make('section', { className: 'wizard-section' },
    make('h3', { className: 'wizard-heading' }, title, optional ? ' ' : '', optional ? optionalTag() : null),
    hint ? make('p', { className: 'wizard-hint', textContent: hint }) : null);
  parent.append(wrap);
  return wrap;
}
const label = (text) => make('div', { className: 'wizard-label', textContent: text });

export function choiceGrid(options, current, pick, columns = options.length) {
  const grid = make('div', { className: 'wizard-choice-grid' });
  grid.style.setProperty('--cols', String(columns));
  grid.setAttribute('role', 'radiogroup');
  for (const opt of options) {
    const button = make('button', { type: 'button', className: 'wizard-choice', disabled: !!opt.disabled },
      opt.swatch || null,
      make('span', { className: 'wizard-choice-title' }, opt.title, opt.badge ? make('span', { className: 'wizard-badge', textContent: opt.badge }) : null),
      opt.sub ? make('span', { className: 'wizard-choice-sub', textContent: opt.sub }) : null);
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(opt.value === current));
    button.dataset.value = opt.value;
    button.onclick = () => {
      for (const b of grid.children) b.setAttribute('aria-checked', String(b === button));
      pick(opt.value);
    };
    grid.append(button);
  }
  return grid;
}
function segmented(name, options, current, pick) {
  const group = make('div', { className: 'wizard-segmented' });
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', name);
  for (const opt of options) {
    const b = make('button', { type: 'button', disabled: !!opt.disabled, title: opt.title || '' }, opt.icon ? icon(opt.icon) : null, opt.label);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(opt.value === current));
    b.onclick = () => { for (const x of group.children) x.setAttribute('aria-checked', String(x === b)); pick(opt.value); };
    group.append(b);
  }
  return group;
}
function toggle(setting, title, hint) {
  const box = make('input', { type: 'checkbox', checked: !!setting.get() });
  box.onchange = () => { setting.set(box.checked); box.checked = !!setting.get(); };
  return make('label', { className: 'wizard-check' }, box,
    make('span', {}, make('strong', { textContent: title }), hint ? make('span', { className: 'wizard-check-hint', textContent: hint }) : null));
}
const has = (settings, ...keys) => keys.some((k) => settings[k] && (settings[k].available?.() ?? true));

function themeSwatch(kind) {
  const preset = typeof kind === 'object' ? kind : null;
  const swatch = make('span', { className: `wizard-swatch ${preset ? 'preset' : kind}` });
  swatch.setAttribute('aria-hidden', 'true');
  swatch.innerHTML = '<span class="bar"></span><span class="page"><i></i><i></i><i></i></span>';
  if (preset) {
    const t = preset.tokens;
    for (const [k, v] of Object.entries({ bar: t.bgSidebar, line: t.border, page: preset.isLight ? t.bgActivity : t.bgChrome, text: t.fgMuted, accent: t.accent })) swatch.style.setProperty(`--sw-${k}`, v);
  }
  return swatch;
}
export const BASE_THEMES = [
  { value: 'light', title: 'Light', sub: 'Always light', kind: 'light' },
  { value: 'dark', title: 'Dark', sub: 'Always dark', kind: 'dark' },
  { value: 'system', title: 'Follow the system', sub: 'Light or dark as the system is', kind: 'system' },
];
export const themeOptions = (presets = PRESETS) => [
  ...BASE_THEMES.map((o) => ({ ...o, swatch: themeSwatch(o.kind) })),
  ...presets.map((p) => ({ value: p.id, title: p.name, sub: p.isLight ? 'Light colours' : 'Dark colours', swatch: themeSwatch(p) })),
];


export function buildSteps(env) {
  const s = env.settings || {};
  const storage = env.storage ?? globalThis.localStorage;
  return [
    {
      id: 'look', label: 'Look', optional: false,
      available: () => has(s, 'theme', 'darkPages', 'uiSize', 'motion'),
      render(sec) {
        const body = section(sec, 'How NoteComplete looks', 'Changes show at once. They are also in the View menu.');
        if (s.theme) {
          const grid = choiceGrid(themeOptions(), s.theme.get(), (v) => s.theme.set(v), 5);
          grid.classList.add('wizard-theme-grid');
          body.append(label('Theme'), grid);
        }
        if (s.darkPages) body.append(toggle(s.darkPages, 'Dark pages', 'Pages and their previews are shown inverted, for reading at night (exports keep their colours). D switches it.'));
        if (s.uiSize) {
          const value = make('output', { className: 'wizard-size-value' });
          const show = (z) => { value.textContent = Number.isFinite(z) ? `${Math.round(z * 100)}%` : ''; };
          const step = async (n) => show(await s.uiSize.step(n));
          show(s.uiSize.get());
          const smaller = make('button', { type: 'button', title: 'Smaller (Ctrl Shift −)' }, icon('minus'));
          const larger = make('button', { type: 'button', title: 'Larger (Ctrl Shift +)' }, icon('plus'));
          const reset = make('button', { type: 'button', textContent: '100%', title: 'Back to 100% (Ctrl Shift 0)' });
          smaller.setAttribute('aria-label', 'Interface smaller');
          larger.setAttribute('aria-label', 'Interface larger');
          smaller.onclick = () => step(-1); larger.onclick = () => step(1); reset.onclick = () => step(0);
          body.append(label('Interface size'), make('div', { className: 'wizard-inline-row' }, smaller, value, larger, reset,
            make('span', { className: 'wizard-hint', textContent: 'Menus, bars and dialogs; the pages zoom on their own.' })));
        }
        if (s.motion) {
          body.append(toggle(s.motion, 'Animations', 'Menus, dialogs, panels, cards and pages fade and slide in. The scales make them quicker (below 1×) or slower.'));
          if (s.motion.scales) body.append(s.motion.scales(make));
        }
      },
    },
    {
      id: 'performance', label: 'Performance', optional: false,
      available: () => has(s, 'quality'),
      render(sec) {
        const body = section(sec, 'Display quality', env.mobile
          ? 'Phones and tablets have less memory: Battery / Lite keeps pages quick and cool there.'
          : 'Higher PDF resolution and vector live ink use more RAM and battery. Display quality… in the View menu fine-tunes it.');
        const { quality } = s.quality.get();
        const suggested = suggestedPreset(env.mobile);
        const current = presetOf(quality);
        const fastInkToggle = toggle({
          get: () => s.quality.get().fastLiveInk !== false,
          set: (on) => {
            const cur = s.quality.get();
            s.quality.set(cur.quality, cur.detail, cur.rasterOnZoom, on);
          },
        }, 'Fast 2D canvas live ink (smooth on tablets, vs full vector preview)',
          'Draws active strokes on a lightweight 2D canvas overlay for 120Hz responsiveness. Off: full vector SVG preview while writing.');
        const detailToggle = toggle({
          get: () => s.quality.get().detail,
          set: (on) => {
            const cur = s.quality.get();
            s.quality.set(cur.quality, on, cur.rasterOnZoom, cur.fastLiveInk);
          },
        }, 'Fast zoom sharpening',
          'Zoomed PDF pages sharpen once scrolling pauses by drawing only what is on screen.');
        const rasterToggle = toggle({
          get: () => !!s.quality.get().rasterOnZoom,
          set: (on) => {
            const cur = s.quality.get();
            s.quality.set(cur.quality, cur.detail, on, cur.fastLiveInk);
          },
        }, 'Re-render PDF pages on zoom',
          'Sharper at high zoom, but much slower. Off: the existing page image is scaled and only the visible part is sharpened.');
        const multiCoreToggle = toggle({
          get: () => s.quality.get().multiCorePdf !== false,
          set: (on) => {
            const cur = s.quality.get();
            s.quality.set(cur.quality, cur.detail, cur.rasterOnZoom, cur.fastLiveInk, on);
          },
        }, 'Multi-core PDF rendering (parallel background workers)',
          'Renders PDF pages off the main thread across multiple CPU cores for faster scrolling. On by default; turn off to save worker RAM on low-memory devices.');
        body.append(choiceGrid([
          { value: 'performance', title: 'Battery / Lite', sub: '1× PDFs, lowest RAM & battery, fast 2D live ink, no zoom detail pass', badge: suggested === 'performance' ? 'Suggested' : '' },
          { value: 'balanced', title: 'Balanced', sub: '2× PDFs, idle zoom sharpening, fast 2D live ink', badge: suggested === 'balanced' ? 'Suggested' : '' },
          { value: 'sharp', title: 'Sharp', sub: '3× high-DPI PDFs, fast 2D live ink, keeps 1 nearby page ready' },
          { value: 'ultra', title: 'Ultra', sub: '4× PDFs, vector live ink, re-renders on zoom, highest RAM & battery' },
        ], current, (v) => {
          const detailOn = presetZoomDetail(v);
          const rasterOn = presetRasterOnZoom(v);
          const fastInkOn = presetFastLiveInk(v);
          const cur = s.quality.get();
          s.quality.set(presets[v], detailOn, rasterOn, fastInkOn, cur.multiCorePdf);
          const fastInkInput = fastInkToggle.querySelector('input');
          const detailInput = detailToggle.querySelector('input');
          const rasterInput = rasterToggle.querySelector('input');
          if (fastInkInput) fastInkInput.checked = fastInkOn;
          if (detailInput) detailInput.checked = detailOn;
          if (rasterInput) rasterInput.checked = rasterOn;
        }, 2));
        if (!current) body.append(make('p', { className: 'wizard-hint', textContent: 'Now: your own settings from Display quality…. Picking a preset replaces them.' }));
        body.append(multiCoreToggle, fastInkToggle, detailToggle, rasterToggle,
          webpControl(s.quality.get().webpPdf, s.quality.setWebp));
        if (s.batterySaver?.available()) {
          body.append(toggle(s.batterySaver, 'Battery saver when idle',
            'Reduces display updates on still screens while keeping editing, movement and playback responsive.'));
        }
      },
    },
    {
      id: 'pdf', label: 'PDFs', optional: false,
      available: () => !!s.quality?.pdfCompatibility,
      render(sec) {
        const setting = s.quality.pdfCompatibility;
        const body = section(sec, 'PDF compatibility', setting.required
          ? 'This device needs compatibility mode. NoteComplete enables it automatically, even with the switch off.'
          : 'Automatic detection keeps the standard PDF renderer on this device. If PDFs fail to open, turn this on and reopen the document.');
        body.append(toggle(setting, 'Always use PDF compatibility mode',
          'You can change this later in Display quality. Your resolution and multi-core settings stay the same.'));
      },
    },
    {
      id: 'markdown', label: 'Markdown', optional: true,
      available: () => has(s, 'markdownRate', 'markdownTurbo'),
      render(sec) {
        const body = section(sec, 'Markdown preview', 'Choose how soon the split preview updates after you pause typing.', true);
        if (s.markdownRate) body.append(choiceGrid(s.markdownRate.choices, s.markdownRate.get(), (rate) => s.markdownRate.set(rate)));
        if (s.markdownTurbo) body.append(toggle(s.markdownTurbo, 'Turbo preview', 'Use a separate Markdown worker. This uses more memory.'));
      },
    },
    {
      id: 'writing', label: 'Writing', optional: false,
      available: () => has(s, 'pressure', 'smoothing', 'toolNames', 'newFormat'),
      render(sec) {
        const body = section(sec, 'Writing and new notes', 'How the pen draws and what a new note is saved as.');
        if (s.pressure) body.append(toggle(s.pressure, 'Pen pressure', 'A stylus draws thicker when pressed harder. Off: an even line.'));
        if (s.smoothing) body.append(toggle(s.smoothing, 'Pen smoothing', 'Smooths strokes while you write. Off: the line follows the pen exactly.'));
        if (s.toolNames) body.append(toggle(s.toolNames, 'Tool names under the icons', 'Off: the tool bar shows icons only (names stay in the tooltips).'));
        if (s.newFormat) {
          body.append(label('New notes are saved as'), choiceGrid([
            { value: 'project', title: 'NoteComplete (.nfedit)', sub: 'Undo history, Markdown notes, quizzes and flashcards' },
            { value: 'noteful', title: 'Noteful (.noteful)', sub: 'Opens in Noteful on the iPad' },
          ], s.newFormat.get(), (v) => s.newFormat.set(v), 2));
        }
      },
    },
    {
      id: 'pencil', label: 'Apple Pencil', optional: true,
      available: () => !!(env.ios && env.pencilShortcut?.bind),
      render(sec) {
        const body = section(sec, 'Apple Pencil Pro squeeze & double-tap', 'Choose how you want Apple Pencil Pro squeeze/double-tap to open the Quick Menu on iPadOS.', true);

        const ipaCard = make('div', { className: 'wizard-card-recommended' });
        ipaCard.append(
          make('div', { className: 'wizard-card-head' },
            make('span', { textContent: 'Install standalone iPad app (.ipa)' }),
            make('span', { className: 'wizard-badge-rec', textContent: 'Recommended' }),
          ),
          make('p', { className: 'wizard-hint', textContent: 'Uses native iPadOS UIPencilInteraction for instant 0 ms Apple Pencil Pro squeeze & double-tap with the bundled offline reader — no Shortcut or relay needed. In the EU, install AltStore Classic via AltStore PAL (or use SideStore) and add the NoteComplete source feed for automatic updates.' }),
        );
        const altSourceUrl = 'https://emefedez.github.io/NoteComplete/altstore-source.json';
        const ipaReleaseUrl = 'https://github.com/Emefedez/NoteComplete/releases/latest';
        const ipaStatus = make('p', { className: 'wizard-hint' });
        const dlIpaBtn = make('button', { type: 'button', className: 'primary', textContent: 'Download iPad .ipa (Latest)' });
        dlIpaBtn.onclick = () => { window.open(ipaReleaseUrl, '_blank', 'noopener'); };
        const copyAltBtn = make('button', { type: 'button', textContent: 'Copy AltStore / SideStore Source' });
        copyAltBtn.onclick = async () => {
          try { await navigator.clipboard?.writeText(altSourceUrl); ipaStatus.textContent = `Copied AltStore source URL: ${altSourceUrl}`; }
          catch { ipaStatus.textContent = altSourceUrl; }
        };
        ipaCard.append(make('div', { className: 'wizard-inline-row' }, dlIpaBtn, copyAltBtn), ipaStatus);

        const scCard = make('div', { className: 'wizard-card-discouraged' });
        scCard.append(
          make('div', { className: 'wizard-card-head' },
            make('span', { textContent: 'Web app Apple Shortcut relay' }),
            make('span', { className: 'wizard-badge-warn', textContent: 'Discouraged' }),
          ),
          make('p', { className: 'wizard-hint', textContent: 'Limitations: Safari cannot read Apple Pencil squeeze natively. This workaround requires an external Cloudflare Worker relay or Desktop tablet link, iOS 15+ blocks unsigned .shortcut imports (manual 1-action setup required), and backgrounding may drop the live connection until you return.' }),
        );
        const list = make('ol', { className: 'wizard-hint' },
          make('li', { textContent: 'For the standalone web app / iPad PWA, paste your Cloudflare Worker Relay URL below (optional on Desktop tablet links).' }),
          make('li', { textContent: 'Tap Turn on quick menu, then tap Open Shortcuts app (copies your URL) and add one action: Get Contents of URL → paste URL → Show More → Method: POST, named “NoteComplete Quick Menu”.' }),
          make('li', { textContent: 'In iPad Settings → Apple Pencil → Squeeze → Shortcut, choose “NoteComplete Quick Menu”.' }),
        );
        const relayInput = make('input', { type: 'url', placeholder: 'https://notecomplete-pencil-relay.your-subdomain.workers.dev', autocomplete: 'off', spellcheck: false, style: 'width:100%;font-family:monospace;font-size:12px;' });
        const relayWrap = make('label', { style: 'display:grid;gap:4px;' }, make('span', { textContent: 'Relay URL (optional, for standalone web app)' }), relayInput);
        const address = make('input', { type: 'text', readOnly: true, autocomplete: 'off', spellcheck: false, style: 'width:100%;font-family:monospace;font-size:12px;' });
        const urlWrap = make('label', { hidden: true, style: 'display:grid;gap:4px;' }, make('span', { textContent: 'Shortcut URL' }), address);
        const statusEl = make('p', { className: 'wizard-hint', ariaLive: 'polite' });
        const toggleBtn = make('button', { type: 'button', textContent: 'Turn on quick menu' });
        const copyBtn = make('button', { type: 'button', textContent: 'Copy URL', hidden: true });
        const templateBtn = make('button', { type: 'button', textContent: 'Download shortcut', hidden: true });
        const shareBtn = make('button', { type: 'button', textContent: 'Import from iCloud', hidden: true });
        const openBtn = make('button', { type: 'button', textContent: 'Open Shortcuts app', hidden: true });
        const hintEl = make('p', { className: 'wizard-hint' });
        const row = make('div', { className: 'wizard-inline-row' }, toggleBtn, shareBtn, openBtn, copyBtn, templateBtn);
        scCard.append(list, relayWrap, urlWrap, statusEl, hintEl, row);
        body.append(ipaCard, scCard);
        env.pencilShortcut.bind({ toggle: toggleBtn, address, copy: copyBtn, template: templateBtn, status: statusEl, share: shareBtn, openApp: openBtn, hint: hintEl, relay: relayInput });
      },
    },
    {
      id: 'ios-signer', label: 'iPad & iOS Signer', optional: true,
      available: () => !!(typeof window !== 'undefined' && window.notecompleteIosSigner),
      render(sec) {
        const body = section(sec, 'iPad standalone app (.ipa) & Linux AltServer', 'Keep the standalone NoteComplete iPad app (with native Apple Pencil Pro squeeze) signed and updated over USB or Wi-Fi.', true);
        const altSourceUrl = 'https://emefedez.github.io/NoteComplete/altstore-source.json';
        const linuxCmd = 'curl -fsSL https://raw.githubusercontent.com/Emefedez/NoteComplete/main/tools/setup_altserver_linux.sh | bash';
        const statusEl = make('p', { className: 'wizard-hint', textContent: 'Works on standard Linux (Arch, Debian/Ubuntu, Fedora, openSUSE), WSL/WSL2 (with usbipd-win or non-systemd runner), and Omarchy Asahi (ARM64 / 16 KB pages, with automatic binary verification and SideStore fallback).' });
        const copyLinuxBtn = make('button', { type: 'button', className: 'primary', textContent: 'Copy Linux Setup Command' });
        copyLinuxBtn.onclick = async () => {
          try { await navigator.clipboard?.writeText(linuxCmd); statusEl.textContent = `Copied: ${linuxCmd}`; }
          catch { statusEl.textContent = linuxCmd; }
        };
        const copySourceBtn = make('button', { type: 'button', textContent: 'Copy AltStore / SideStore Source' });
        copySourceBtn.onclick = async () => {
          try { await navigator.clipboard?.writeText(altSourceUrl); statusEl.textContent = `Copied AltStore source URL: ${altSourceUrl}`; }
          catch { statusEl.textContent = altSourceUrl; }
        };
        const openDialogBtn = make('button', { type: 'button', textContent: 'Open iOS Signer…' });
        openDialogBtn.onclick = () => { document.getElementById('iosSignerOpen')?.click(); };
        body.append(statusEl, make('div', { className: 'wizard-inline-row' }, copyLinuxBtn, copySourceBtn, openDialogBtn));
      },
    },
    {
      id: 'sync', label: 'Device Sync', optional: true,
      available: () => true,
      render(sec) {
        const body = section(sec, 'Free Desktop ↔ Mobile Sync', 'Sync your notes, reader settings, and optional cloud/AI auth tokens over local Wi-Fi — 100% free, no account or paid cloud required.', true);
        const steps = make('ol', { className: 'wizard-hint' },
          make('li', { textContent: 'On Desktop, open Share & Collab → Device Sync… (or Ctrl+Shift+P → Device Sync) to start the local bridge and show your IP + 6-digit pairing PIN.' }),
          make('li', { textContent: 'On iPad, Android, or Web, open Share & Collab → Device Sync…, enter the IP + 6-digit PIN, and tap Sync Settings & Notes.' }),
          make('li', { textContent: 'Notes sync with conflict-safe copies; auth tokens are only shared if you opt in below.' }),
        );
        const prefs = loadDeviceSyncPrefs();
        const autoSyncCb = make('input', { type: 'checkbox', checked: Boolean(prefs.autoSync) });
        autoSyncCb.onchange = () => saveDeviceSyncPrefs({ autoSync: autoSyncCb.checked });
        const includeAuthCb = make('input', { type: 'checkbox', checked: Boolean(prefs.includeAuth) });
        includeAuthCb.onchange = () => saveDeviceSyncPrefs({ includeAuth: includeAuthCb.checked });
        const toggles = make('div', { style: 'display:flex;gap:14px;flex-wrap:wrap;font-size:13px;' },
          make('label', { style: 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;' }, autoSyncCb, make('span', { textContent: 'Auto-sync on connect' })),
          make('label', { style: 'display:inline-flex;align-items:center;gap:6px;cursor:pointer;' }, includeAuthCb, make('span', { textContent: 'Include cloud & AI auth tokens (opt-in)' })),
        );
        const openBtn = make('button', { type: 'button', className: 'primary', textContent: 'Open Device Sync & Pairing…' });
        openBtn.onclick = () => { document.getElementById('deviceSyncOpen')?.click(); };
        body.append(steps, toggles, make('div', { className: 'wizard-inline-row' }, openBtn));
      },
    },
    {
      id: 'ai', label: 'AI', optional: true,
      available: () => true,
      render(sec, draft, refresh) {
        const body = section(sec, 'AI assistant', 'Ask AI, flashcards, quizzes, exams and fact checks use an AI tool installed on this computer, or a small model that runs inside this app. Skip this if you do not want AI.', true);
        if (!draft.ai) {
          draft.ai = { state: 'loading', choices: [] };
          Promise.resolve(env.ai?.providers?.()).catch(() => []).then((list) => {
            draft.ai = { state: 'loaded', choices: aiChoices(list || []) };
            refresh('ai');
          });
        }
        if (draft.ai.state !== 'loaded') { body.append(make('p', { className: 'wizard-hint', textContent: 'Looking for AI tools…' })); return; }
        let saved = '';
        try { saved = storage?.getItem(AI_KEY) || ''; } catch {   }
        const current = currentAi(draft.ai.choices, saved, readSetup(storage)?.ai === 'none');
        const list = make('div', { className: 'wizard-provider-list' });
        for (const p of draft.ai.choices) {
          const radio = make('input', { type: 'radio', name: 'wizardAi', value: p.id, checked: p.id === current, disabled: !p.available });
          radio.onchange = () => {
            try { p.id === 'none' ? storage?.removeItem(AI_KEY) : storage?.setItem(AI_KEY, p.id); } catch {   }
            saveSetup({ ai: p.id === 'none' ? 'none' : '' }, storage);
          };
          list.append(make('label', { className: `wizard-provider${p.available ? '' : ' unavailable'}` }, radio,
            make('span', { className: 'wizard-provider-name', textContent: p.label }),
            p.tag ? make('span', { className: 'wizard-provider-tag', textContent: p.tag }) : null));
        }
        const agentsApi = env.agents ?? globalThis.notecompleteAgents;
        const aiFmtSelect = make('select', { className: 'wizard-select' },
          ...AI_FORMAT_OPTIONS.map((o) => make('option', { value: o.id, textContent: o.label })));
        aiFmtSelect.value = readAiFormat(storage);
        aiFmtSelect.onchange = () => { void writeAiFormat(aiFmtSelect.value, { api: agentsApi, store: storage }); };
        if (agentsApi?.settings) {
          syncAiFormat({ api: agentsApi, store: storage }).then((v) => { aiFmtSelect.value = v; }, () => {});
        }
        const aiFmtWrap = make('div', { className: 'wizard-check' },
          make('div', {},
            make('strong', { textContent: 'Format for AI-generated documents' }),
            make('div', { style: 'margin: 6px 0 4px;' }, aiFmtSelect),
            make('span', { className: 'wizard-check-hint', textContent: 'By default AI tools can use ink, Markdown, or combine both in the same note (always using prefabs for charts, R plots, and diagrams).' })));
        const t3Mount = make('div', { className: 'wizard-t3-mount' });
        renderT3StatusCard(t3Mount, {
          ai: env.ai,
          onInstalled: async () => {
            draft.ai = null;
            refresh('ai');
          },
        });
        const successionMount = make('div', { className: 'wizard-succession-mount' });
        renderSuccessionEditor(successionMount, {
          providers: draft.ai.choices.filter((c) => c.id !== 'none'),
          store: storage,
        });
        const bridgeMount = make('div', { className: 'wizard-bridge-mount', style: 'margin:6px 0;' });
        renderAgentBridgeCard(bridgeMount, {
          status: env.status,
          onConnected: () => { draft.ai = null; refresh('ai'); },
        });
        body.append(label('Default assistant'), list,
          label('Agent environment & device bridge (WSL / Linux / Companion / Bluetooth)'),
          bridgeMount,
          ...(t3Mount.childNodes.length ? [label('T3 Code for AI documents'), t3Mount] : []),
          label('Harness failover priority'),
          make('p', { className: 'wizard-hint', textContent: 'If a harness errors out or hits usage limits while generating AI documents, NoteComplete hands off the orchestrator and remaining subagents to the next harness in this order without losing completed work.' }),
          successionMount,
          label('AI-generated documents'), aiFmtWrap);

        if (agentsApi?.status) {
          if (!draft.agents) {
            draft.agents = { state: 'loading', result: null, note: '' };
            Promise.resolve(agentsApi.status()).then(
              (result) => { draft.agents = { state: 'loaded', result, note: '' }; refresh('ai'); },
              (err) => { draft.agents = { state: 'error', result: null, note: err?.message || 'Could not inspect AI tools.' }; refresh('ai'); },
            );
          }
          body.append(label('Connect AI harnesses & install skills'));
          if (draft.agents.state === 'loading') {
            body.append(make('p', { className: 'wizard-hint', textContent: 'Checking connected AI harnesses and bundled skills…' }));
          } else if (draft.agents.state === 'error' || !draft.agents.result?.server) {
            body.append(make('p', { className: 'wizard-hint', textContent: draft.agents.note || 'This build has no bundled MCP note server.' }));
          } else {
            const connList = make('div', { className: 'wizard-provider-list' });
            const reloadAgents = async (note) => {
              const result = await agentsApi.status().catch(() => draft.agents.result);
              draft.agents = { state: 'loaded', result, note };
              refresh('ai');
            };
            for (const tool of draft.agents.result.tools || []) {
              const info = describeAgentTool(tool);
              const actions = [];
              if (info.skillsAction && typeof agentsApi.installSkills === 'function') {
                const sb = make('button', { type: 'button', className: 'primary', textContent: info.skillsAction });
                sb.onclick = async () => {
                  sb.disabled = true;
                  try {
                    const res = await agentsApi.installSkills(tool.id);
                    await reloadAgents(`Installed ${res?.installed?.length || 0} NoteComplete skills for ${tool.label}.`);
                  } catch (e) {
                    await reloadAgents(e?.message || 'Could not install skills.');
                  }
                };
                actions.push(sb);
              }
              if (info.action) {
                const cb = make('button', { type: 'button', className: tool.connected ? '' : 'primary', textContent: info.action });
                cb.onclick = async () => {
                  cb.disabled = true;
                  try {
                    const res = await agentsApi.connect(tool.id);
                    const sk = res?.skills?.length ? ` + ${res.skills.length} skills` : '';
                    await reloadAgents(`Connected ${tool.label}${sk}. Restart it to load NoteComplete.`);
                  } catch (e) {
                    await reloadAgents(e?.message || 'Could not connect.');
                  }
                };
                actions.push(cb);
              }
              connList.append(make('div', { className: `wizard-provider${tool.installed || tool.id === 'opencode' ? '' : ' unavailable'}` },
                make('span', { className: 'wizard-provider-name', textContent: tool.label }),
                make('span', { className: 'wizard-provider-tag', textContent: info.text }),
                ...actions));
            }
            body.append(connList);
            if (draft.agents.note) body.append(make('p', { className: 'wizard-hint', textContent: draft.agents.note }));
          }
        }
        body.append(make('p', { className: 'wizard-hint', textContent: 'Connecting registers the NoteComplete MCP server and installs the bundled workflow skills (audio-synced notes, Markdown/Euro-Office prefabs, handwriting study).' }));
        const moodleApi = env.moodle ?? globalThis.notecompleteMoodle;
        if (moodleApi?.signIn) {
          body.append(label('Moodle (Moovi / University LMS)'));
          const mCard = make('div', { className: 'wizard-status-card' });
          const mRow = make('div', { className: 'wizard-inline-row' });
          const presetSel = make('select', { 'aria-label': 'Moodle server' });
          presetSel.setAttribute('data-native', '');
          presetSel.add(new Option('Moovi — Universidade de Vigo (UVIGO)', 'moovi-uvigo'));
          presetSel.add(new Option('Custom Moodle server…', 'custom'));
          const customUrl = make('input', { type: 'url', placeholder: 'https://moodle.example.edu', hidden: true });
          presetSel.onchange = () => { customUrl.hidden = presetSel.value !== 'custom'; };
          const signInBtn = make('button', { type: 'button', className: 'primary', textContent: 'Sign in with SSO' });
          const mNote = make('p', { className: 'wizard-hint', textContent: 'Browse courses, bulk-download PDFs/notes, view deadlines & grades, or open any course in your browser.' });
          moodleApi.session?.().then((s) => {
            if (s?.connected) {
              mCard.classList.add('ok');
              mNote.textContent = `Connected to ${s.label}${s.userName ? ` (${s.userName})` : ''}. Manage courses in Home ▸ Cloud ▸ Moodle.`;
              signInBtn.textContent = 'Reconnect';
            }
          }).catch(() => {});
          signInBtn.onclick = async () => {
            signInBtn.disabled = true;
            mNote.textContent = 'Opening Moodle SSO login…';
            try {
              const s = await moodleApi.signIn({
                presetId: presetSel.value,
                baseUrl: presetSel.value === 'custom' ? customUrl.value.trim() : '',
              });
              mCard.classList.add('ok');
              mNote.textContent = `Connected to ${s.label}${s.userName ? ` (${s.userName})` : ''}.`;
              signInBtn.textContent = 'Reconnect';
            } catch (e) {
              mNote.textContent = e?.message || 'Could not sign in to Moodle.';
            } finally {
              signInBtn.disabled = false;
            }
          };
          mRow.append(presetSel, customUrl, signInBtn);
          mCard.append(mRow, mNote);
          body.append(mCard);
        }
      },
    },
    {
      id: 'modules', label: 'Modules', optional: false,
      available: () => (env.modules || []).length > 0,
      render(sec, draft) {
        const body = section(sec, 'Modules', 'Optional features: turn on the ones you want, or install the ones that come separately. All of them can be changed later here (Help ▸ Setup wizard…).');
        draft.modules ||= {};
        const list = make('div', { className: 'wizard-modules' });
        for (const module of env.modules) list.append(moduleCard(module, draft.modules, env));
        body.append(list);
      },
    },
    {
      id: 'prefabs', label: 'Prefabs', optional: true,
      available: () => env.prefabs !== false && (env.prefabs?.packs ? env.prefabs.packs().length > 0 : buildPackTree().length > 0),
      render(sec, draft, refresh) {
        const body = section(sec, 'Prefab packs', 'Choose which prefab packs and figures are installed on this device. Essentials stay installed; anything else can be downloaded later from Insert prefab.', true);
        renderPrefabsStep(body, draft, { ...env, storage }, refresh);
      },
    },
    {
      id: 'prefs', label: 'Preferences', optional: false,
      available: () => has(s, 'menuBarAutoHide', 'dock', 'spread', 'updateChecks'),
      render(sec) {
        const body = section(sec, 'Preferences', 'Sensible defaults are already set. All of these are also in the menus.');
        if (s.dock) {
          body.append(label('Tool bar'), segmented('Tool bar position', [
            { value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' },
          ], s.dock.get(), (v) => s.dock.set(v)),
          make('p', { className: 'wizard-hint', textContent: 'Where the page row and the tools sit (a phone held upright keeps them at the bottom).' }));
        }
        if (s.menuBarAutoHide) body.append(toggle(s.menuBarAutoHide, 'Hide the menu bar', 'File, Edit, View… slide away and come back when the pointer reaches the top edge.'));
        if (s.spread) body.append(toggle(s.spread, 'Side-by-side pages', 'Two pages next to each other, like an open book.'));
        if (s.updateChecks && (s.updateChecks.available?.() ?? true)) body.append(toggle(s.updateChecks, 'Check for updates on open', 'Looks for a new version when NoteComplete opens; it always asks before installing.'));
      },
    },
  ];
}

const moduleUi = {
  toggle: (setting, title, hint) => toggle(setting, title, hint),
  segmented,
  hint: (text) => make('p', { className: 'wizard-hint', textContent: text }),
  row: (title, control, hint) => make('div', { className: 'wizard-office-row' },
    make('span', {}, make('strong', { textContent: title }), hint ? make('span', { className: 'wizard-check-hint', textContent: hint }) : null), control),
};

function moduleCard(module, memory, env, sub = false) {
  const card = make('div', { className: 'wizard-module' });
  card.dataset.module = module.id;
  const mem = (memory[module.id] ||= { status: null, busy: false, progress: null, error: '', note: '' });
  const check = async () => {
    mem.status = null; draw();
    mem.status = await module.status().catch((e) => ({ state: 'error', detail: e.message }));
    draw();
  };
  function draw() {
    const st = mem.status;
    const feature = module.kind === 'feature';
    const tone = mem.error ? 'err' : !st ? '' : st.state === 'installed' || st.state === 'on' ? 'ok' : st.state === 'missing' ? 'warn' : st.state === 'error' ? 'err' : 'idle';
    card.className = `wizard-module wizard-status-card${sub ? ' sub' : ''}${tone ? ` ${tone}` : ''}`;
    const picture = /\.(svg|png)$/.test(module.icon || '')
      ? make('img', { src: module.icon, alt: '', width: sub ? 28 : 36, height: sub ? 28 : 36 })
      : make('span', { className: 'wizard-module-glyph' }, icon(module.icon || 'note'));
    const stateText = mem.busy ? (mem.progress?.text || 'Working…')
      : !st ? 'Checking…'
      : st.state === 'on' ? 'On'
      : st.state === 'off' ? 'Off'
      : st.state === 'installed' ? `Installed${st.version ? ` · ${st.version}` : ''}`
      : st.state === 'missing' ? 'Not installed'
      : st.state === 'unavailable' ? 'Not available on this device'
      : st.state === 'desktop' ? 'Needs the desktop app'
      : st.state === 'soon' ? 'Not released yet'
      : 'Could not check';
    const stateIcon = !st || mem.busy || feature ? null : icon(st.state === 'installed' ? 'check' : st.state === 'error' ? 'warn' : st.state === 'missing' ? 'down' : 'clock');
    const detail = st?.detail && st.detail !== stateText ? st.detail : '';
    let action = null;
    if (feature && st) {
      const box = make('input', { type: 'checkbox', className: 'wizard-switch', checked: st.state === 'on' });
      box.setAttribute('role', 'switch');
      box.setAttribute('aria-label', module.name);
      box.onchange = async () => { await module.setEnabled(box.checked); await check(); };
      action = box;
    } else {
      const button = mem.busy ? null : moduleButton(st || {});
      const primary = button ? make('button', { type: 'button', className: button.recheck || button.disabled ? '' : 'primary', textContent: button.label, disabled: button.disabled }) : null;
      if (primary && !button.disabled) primary.onclick = () => (button.recheck ? check() : run());
      const remove = !mem.busy && st?.canRemove && typeof module.uninstall === 'function'
        ? make('button', { type: 'button', textContent: 'Remove', title: `Remove ${module.name}` })
        : null;
      if (remove) remove.onclick = () => removeModule();
      action = primary && remove ? make('span', { className: 'wizard-module-actions' }, primary, remove) : (primary || remove);
    }
    const inside = st && showsSettings(module, st) ? make('div', { className: 'wizard-module-settings' }) : null;
    if (inside) module.settings(inside, moduleUi, st);
    const children = st && (st.state === 'on' || st.state === 'installed') && module.children?.length
      ? make('div', { className: 'wizard-module-children' }, ...module.children.map((child) => moduleCard(child, memory, env, true)))
      : null;
    card.replaceChildren(...[
      make('div', { className: 'wizard-module-head' }, picture,
        make('div', { className: 'wizard-module-text' },
          make('strong', { className: 'wizard-module-name', textContent: module.name }),
          make('span', { className: 'wizard-module-summary', textContent: module.summary }),
          make('span', { className: 'wizard-status-line' }, stateIcon ? make('span', { className: 'ico' }, stateIcon) : null,
            make('span', { textContent: stateText + (detail ? ` · ${detail}` : '') }))),
        action),
      mem.busy ? progressBar(mem.progress?.fraction) : null,
      mem.note && !mem.busy && !mem.error ? make('div', { className: 'wizard-mono', textContent: mem.note }) : null,
      mem.error ? make('pre', { className: 'wizard-mono wizard-error', textContent: mem.error }) : null,
      inside, children].filter(Boolean));
  }
  async function run() {
    mem.busy = true; mem.error = ''; mem.note = ''; mem.progress = { text: mem.status?.action === 'Open' ? 'Opening…' : 'Starting…' }; draw();
    try {
      const res = await module.install((p) => { mem.progress = p; draw(); }, mem.status || {});
      mem.note = res?.text || '';
      env.status?.(`${module.name}: ${res?.text || 'done'}`);
    } catch (e) { mem.error = e.message || String(e); }
    mem.busy = false;
    await check();
  }
  async function removeModule() {
    mem.busy = true; mem.error = ''; mem.note = ''; mem.progress = { text: 'Removing…' }; draw();
    try {
      const res = await module.uninstall();
      mem.note = res?.text || 'Removed';
      env.status?.(`${module.name}: ${mem.note}`);
    } catch (e) { mem.error = e.message || String(e); }
    mem.busy = false;
    await check();
  }
  draw();
  if (!mem.status && !mem.busy) check();
  return card;
}
function progressBar(fraction) {
  const bar = make('div', { className: 'wizard-progress' }, make('span'));
  if (Number.isFinite(fraction)) { bar.classList.add('known'); bar.firstChild.style.width = `${Math.round(fraction * 100)}%`; }
  bar.setAttribute('role', 'progressbar');
  if (Number.isFinite(fraction)) bar.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
  return bar;
}


export function setupWizard(env = {}) {
  const storage = env.storage ?? globalThis.localStorage;
  const modules = env.modules || registerBuiltInModules();
  const all = buildSteps({ ...env, modules, storage });
  let steps = [], index = 0, done = false, draft = {}, dialog = null, claimTimer = 0;
  let els = {};

  function build() {
    dialog = make('dialog', { className: 'setup-wizard' });
    dialog.setAttribute('aria-labelledby', 'wizardTitle');
    els = {
      title: make('h2', { id: 'wizardTitle', className: 'wizard-title', textContent: 'Welcome to NoteComplete' }),
      sub: make('div', { className: 'wizard-sub', textContent: 'A quick setup to get you started. Everything can be changed later in the menus.' }),
      closeBtn: make('button', { type: 'button', className: 'dlg-close wizard-close', title: 'Close' }, icon('close')),
      steps: make('nav', { className: 'wizard-steps' }),
      body: make('div', { className: 'wizard-body' }),
      skip: make('button', { type: 'button', className: 'wizard-skip', textContent: 'Skip setup' }),
      counter: make('span', { className: 'wizard-counter' }),
      back: make('button', { type: 'button', textContent: 'Back' }),
      next: make('button', { type: 'button', className: 'primary', textContent: 'Next' }),
    };
    els.closeBtn.setAttribute('aria-label', 'Close');
    els.closeBtn.onclick = () => (done ? close() : skip());
    els.steps.setAttribute('aria-label', 'Setup steps');
    dialog.append(
      make('div', { className: 'wizard-head' }, els.closeBtn, els.title, els.sub, els.steps),
      els.body,
      make('div', { className: 'wizard-foot' }, els.skip, make('span', { className: 'spacer' }), els.counter, els.back, els.next));
    els.skip.onclick = () => skip();
    els.back.onclick = () => go(index - 1);
    els.next.onclick = () => (index >= steps.length - 1 ? finish() : go(index + 1));
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); done ? close() : skip(); });
    dialog.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    document.body.append(dialog);
  }

  function open(at = '') {
    if (!dialog) build();
    steps = all.filter((step) => step.available() || (at && step.id === at && step.id === 'pencil' && env.pencilShortcut?.bind));
    draft = {};
    done = false;
    const saved = at || readSetup(storage)?.step || '';
    index = Math.max(0, steps.findIndex((step) => step.id === saved));
    if (!dialog.open) dialog.showModal();
    claim();
    render();
    els.next.focus();
  }
  function close() {
    clearInterval(claimTimer);
    try { storage?.removeItem(CLAIM_KEY); } catch {   }
    dialog?.close();
  }
  function claim() {
    const mark = () => { try { storage?.setItem(CLAIM_KEY, String(Date.now())); } catch {   } };
    mark();
    clearInterval(claimTimer);
    claimTimer = setInterval(() => (dialog?.open ? mark() : clearInterval(claimTimer)), 20000);
  }
  function go(i) {
    if (done) return;
    index = Math.max(0, Math.min(steps.length - 1, i));
    saveSetup({ step: steps[index].id }, storage);
    render();
  }
  function skip() {
    saveSetup({ skipped: true, version: SETUP_VERSION, step: steps[index]?.id || '' }, storage);
    close();
    env.status?.('Setup skipped. Help ▸ Setup wizard… opens it again.');
  }
  async function finish() {
    if (hasPrefabChanges(draft)) {
      els.back.disabled = els.next.disabled = els.skip.disabled = true;
      els.next.textContent = 'Applying…';
      const statusLine = make('p', { className: 'wizard-hint', textContent: 'Applying prefab packs…' });
      const barWrap = make('div', { className: 'wizard-prefab-applying' }, statusLine, progressBar(0));
      els.body.append(barWrap);
      try {
        const errors = await applyPrefabDraft(draft, (p) => {
          statusLine.textContent = p?.text || 'Applying prefab packs…';
          barWrap.replaceChildren(statusLine, progressBar(p?.fraction));
        });
        if (errors.length) env.status?.(`Some prefab packs could not be updated: ${errors.join('; ')}`, true);
      } catch (e) {
        env.status?.(e.message || 'Could not apply prefab packs.', true);
      } finally {
        els.back.disabled = els.next.disabled = els.skip.disabled = false;
      }
    }
    saveSetup({ completed: true, skipped: false, version: SETUP_VERSION, step: '' }, storage);
    done = true;
    render();
  }
  function refresh(id) { if (dialog?.open && !done && steps[index]?.id === id) render(); }

  function render() {
    dialog.classList.toggle('is-pdf-step', !done && steps[index].id === 'pdf');
    dialog.classList.toggle('is-done', done);
    els.back.hidden = index === 0 || done;
    els.skip.hidden = els.counter.hidden = els.next.hidden = done;
    els.next.textContent = index >= steps.length - 1 ? 'Finish' : 'Next';
    els.counter.textContent = `Step ${index + 1} of ${steps.length}`;
    els.steps.replaceChildren(...steps.map((step, i) => {
      const passed = done || i < index, active = !done && i === index;
      const b = make('button', { type: 'button', className: `wizard-step${active ? ' active' : passed ? ' done' : ''}` },
        make('span', { className: 'wizard-step-num' }, passed ? icon('check') : String(i + 1)),
        make('span', { className: 'wizard-step-label' }, step.label, step.optional ? ' ' : '', step.optional ? optionalTag() : null));
      if (active) b.setAttribute('aria-current', 'step');
      b.onclick = () => go(i);
      return b;
    }));
    const active = els.steps.querySelector('.active');
    if (active) els.steps.scrollLeft = Math.max(0, active.offsetLeft - (els.steps.clientWidth - active.offsetWidth) / 2);
    els.body.replaceChildren();
    els.body.scrollTop = 0;
    if (done) { renderDone(); return; }
    els.body.dataset.step = steps[index].id;
    steps[index].render(els.body, draft, refresh);
  }
  function renderDone() {
    els.body.dataset.step = 'done';
    const ok = make('button', { type: 'button', className: 'wizard-ok', textContent: DONE.ok });
    const github = make('button', { type: 'button', className: 'wizard-github' }, icon('github'), make('span', { textContent: DONE.github }));
    ok.onclick = () => close();
    const donate = make('button', { type: 'button', className: 'wizard-github' }, icon('kofi'), make('span', { textContent: 'Buy me a coffee on Ko-fi' }));
    const open = url => env.openExternal ? env.openExternal(url) : window.open(url, '_blank', 'noopener,noreferrer');
    github.onclick = () => open(DONE.url);
    donate.onclick = () => open(KOFI_URL);
    const badge = make('div', { className: 'wizard-done-badge' }, icon('check'));
    els.body.append(make('section', { className: 'wizard-done' }, badge,
      make('h3', { className: 'wizard-done-title', textContent: DONE.title }),
      make('p', { className: 'wizard-hint wizard-done-text', textContent: DONE.text }),
      make('div', { className: 'wizard-done-actions' }, ok, github),
      make('p', { className: 'wizard-hint', textContent: 'If you’d like to support my work on NoteComplete, I’d appreciate it!' }),
      make('div', { className: 'wizard-done-actions' }, donate)));
    ok.focus();
  }

  return {
    open, close,
    get isOpen() { return !!dialog?.open; },
    get steps() { return all.filter((step) => step.available()).map((step) => step.id); },
  };
}

export function autoOpen(wizard, {
  storage = globalThis.localStorage,
  automated = !!globalThis.navigator?.webdriver,
  isFront = () => {
    if (document.hidden) return false;
    try { return !window.frameElement?.hidden; } catch { return true; }
  },
  busy = () => !!document.querySelector('dialog[open]'),
  delay = 1200, tries = 30,
} = {}) {
  if (!shouldOpen(readSetup(storage), { automated })) return;
  let left = tries;
  const attempt = () => {
    if (!shouldOpen(readSetup(storage), { automated }) || wizard.isOpen) return;
    let claimed = 0;
    try { claimed = Number(storage?.getItem(CLAIM_KEY)) || 0; } catch {   }
    const taken = Date.now() - claimed < 60000;
    if (!taken && isFront() && !busy()) { wizard.open(); return; }
    if (--left > 0) setTimeout(attempt, 2000);
  };
  setTimeout(attempt, delay);
}
