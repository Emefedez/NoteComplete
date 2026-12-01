import { icon } from './icons.js';
import { openContextMenu } from './context-menu.js';
import { OFFICE_FORMATS } from './office-formats.js';
import { isRScriptName } from './text-types.js';
import { decideOpener, hasOpenWith, takeOpenOnce, openOnceWith, OPENER_LABELS, KIND_NAMES } from './open-with.js';
import { OFFICE_KINDS, R_KIND, setOpenWith, setROpenWith } from './open-with-pref.js';
import { officeModule } from './office-module.js';

const INSTALL_HINT = 'Install from Setup ▸ Modules…';
export const isMarkdownName = (name) => /\.(md|markdown|mdown)$/i.test(String(name || ''));

async function rStudioInstalledState() {
  try {
    const st = await globalThis.notecompleteRBridge?.status?.();
    return Boolean(st?.studioInstalled || st?.studioConnected);
  } catch { return false; }
}

let setupModules = () => { location.search = '?setup=modules'; };
export function setOpenSetupModules(fn) { if (typeof fn === 'function') setupModules = fn; }
export const openSetupModules = () => setupModules();

async function moduleState(module = officeModule) {
  try {
    const s = (await module.status()) || {};
    return { installed: s.installed === true, formats: s.installed && Array.isArray(s.formats) ? s.formats : OFFICE_FORMATS };
  } catch { return { installed: false, formats: OFFICE_FORMATS }; }
}

function describe(o, installed, isR = false) {
  if (o.id === 'text') return isR ? 'Edit in NoteComplete’s built-in code editor.' : 'Read it here as text and tables. Save keeps a Markdown copy; the file is not changed.';
  if (o.id === 'r-studio') return o.available ? 'Edit and run in R Commander Studio.' : 'Edit and run in R Commander Studio. Not installed yet.';
  if (!installed) return 'Edit it in the office suite. Not installed yet.';
  return { edit: 'Edit it in the office suite; saves to the same file.', 'lossy-edit': 'Edit it in the office suite; saves to the same file (some formatting may be lost).', convert: 'Edit it in the office suite as a new file beside it; this one is kept.', view: 'View it in the office suite.' }[o.mode] || '';
}

export function askOpener(name, decision, { installed = false, doc = globalThis.document } = {}) {
  return new Promise((resolve) => {
    const make = (tag, props = {}, ...kids) => { const el = Object.assign(doc.createElement(tag), props); el.append(...kids); return el; };
    const dialog = make('dialog', { className: 'ocr-dialog open-with-dialog' });
    dialog.setAttribute('aria-labelledby', 'openWithTitle');
    const remember = make('input', { type: 'checkbox' });
    const isR = decision.kind === R_KIND;
    const kindName = KIND_NAMES[decision.kind] || 'these files';
    let result = null;
    const choices = make('div', { className: 'open-with-choices' }, ...decision.openers.map((o, i) => {
      const b = make('button', { type: 'button', className: 'open-with-choice', disabled: !o.available },
        make('span', { className: 'open-with-choice-head' }, icon(o.id === 'text' ? 'text' : o.id === 'r-studio' ? 'rstudio' : 'office'), make('kbd', { textContent: String(i + 1) })),
        make('strong', { textContent: o.label }),
        make('span', { className: 'open-with-choice-about', textContent: describe(o, installed, isR) }));
      b.dataset.opener = o.id;
      b.title = `${o.label} (${i + 1})`;
      b.onclick = () => { result = { opener: o.id, remember: remember.checked }; dialog.close(); };
      return b;
    }));
    const missing = decision.openers.some((o) => !o.available);
    const install = make('button', { type: 'button', className: 'link', textContent: `${isR ? 'R Commander Studio' : 'Euro-Office'}: ${INSTALL_HINT} (I)` });
    install.onclick = () => { dialog.close(); setTimeout(openSetupModules, 0); };
    const cancel = make('button', { type: 'button', textContent: 'Cancel' });
    cancel.onclick = () => dialog.close();
    const rememberRow = make('label', { className: 'open-with-remember' }, remember, ` Remember for ${kindName} `, make('kbd', { textContent: 'R' }));
    rememberRow.hidden = !(OFFICE_KINDS.includes(decision.kind) || isR);
    dialog.append(
      make('h2', { id: 'openWithTitle', textContent: 'Open with' }),
      make('p', { className: 'muted open-with-name', textContent: name }),
      choices,
      ...(missing ? [make('p', { className: 'open-with-install' }, install)] : []),
      make('div', { className: 'ocr-actions' }, rememberRow, make('span', { className: 'spacer' }), cancel));
    dialog.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const buttons = [...choices.querySelectorAll('button')];
      const n = /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : -1;
      if (n >= 0) { e.preventDefault(); if (buttons[n] && !buttons[n].disabled) buttons[n].click(); return; }
      const key = e.key.toLowerCase();
      if (key === 'r' && !rememberRow.hidden) { e.preventDefault(); remember.checked = !remember.checked; return; }
      if (key === 'i' && missing) { e.preventDefault(); install.click(); return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const enabled = buttons.filter((b) => !b.disabled);
        const at = enabled.indexOf(doc.activeElement);
        const next = enabled[(at + (e.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length];
        if (next) { e.preventDefault(); next.focus(); }
      }
    });
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    doc.body.append(dialog);
    dialog.showModal();
    (choices.querySelector(`[data-opener="${decision.opener}"]:not(:disabled)`) || choices.querySelector('button:not(:disabled)'))?.focus();
  });
}

export async function chooseOpener(name, { module = officeModule, storage, ask = askOpener } = {}) {
  const isR = isRScriptName(name);
  const { installed, formats } = isR ? { installed: false, formats: OFFICE_FORMATS } : await moduleState(module);
  const rStudioInstalled = isR ? await rStudioInstalledState() : false;
  const forced = takeOpenOnce(name);
  if (forced === 'euro-office' && isMarkdownName(name) && installed) {
    return { opener: 'euro-office', mode: 'convert' };
  }
  if (!hasOpenWith(name, formats)) return { opener: 'native' };
  const decision = decideOpener(name, { installed, rStudioInstalled, formats, storage });
  const mode = (id) => decision.openers.find((o) => o.id === id)?.mode;
  const usable = (id) => decision.openers.some((o) => o.id === id && o.available);
  if (forced && usable(forced)) return { opener: forced, mode: mode(forced) };
  if (!decision.opener) return { opener: 'native' };
  if (!decision.ask) return { opener: decision.opener, mode: mode(decision.opener) };
  const picked = await ask(name, decision, { installed });
  if (!picked || !usable(picked.opener)) return { cancelled: true };
  if (picked.remember) {
    if (decision.kind === R_KIND) setROpenWith(picked.opener, storage);
    else if (OFFICE_KINDS.includes(decision.kind)) setOpenWith(decision.kind, picked.opener, storage);
  }
  return { opener: picked.opener, mode: mode(picked.opener) };
}

export function openWithEntries(name, { open, installed = false, rStudioInstalled = false, formats = OFFICE_FORMATS, storage } = {}) {
  if (!hasOpenWith(name, formats)) return [];
  const decision = decideOpener(name, { installed, rStudioInstalled, formats, storage });
  const items = decision.openers.map((o) => ({
    label: o.available ? o.label : `${o.label} (not installed)`,
    icon: o.id === 'text' ? 'text' : o.id === 'r-studio' ? 'rstudio' : 'office',
    disabled: !o.available,
    checked: !decision.ask && decision.opener === o.id,
    run: () => open(o.id),
  }));
  if (decision.openers.some((o) => !o.available)) items.push('-', { label: INSTALL_HINT, icon: 'settings', run: () => openSetupModules() });
  return [{ label: 'Open with', icon: 'open', submenu: items }];
}

export function attachOpenWithMenu(button, name, choose, { extra = [], fallback = null, alwaysMenu = false, module = officeModule } = {}) {
  const isMd = isMarkdownName(name);
  const isR = isRScriptName(name);
  const hasSpecial = hasOpenWith(name) || isMd;
  if (!hasSpecial && !alwaysMenu) { if (fallback) button.oncontextmenu = (e) => { e.preventDefault(); fallback(e); }; return; }
  button.oncontextmenu = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    let entries = [];
    if (hasSpecial) {
      const { installed, formats } = isR ? { installed: false, formats: OFFICE_FORMATS } : await moduleState(module);
      const rStudioInstalled = isR ? await rStudioInstalledState() : false;
      entries = isMd
        ? [
            {
              label: installed ? 'Turn into Euro-Office document (.docx)' : 'Turn into Euro-Office document (not installed)',
              icon: 'office',
              disabled: !installed,
              run: () => { openOnceWith(name, 'euro-office'); choose(); },
            },
            ...(!installed ? [{ label: INSTALL_HINT, icon: 'settings', run: () => openSetupModules() }] : []),
          ]
        : openWithEntries(name, { installed, rStudioInstalled, formats, open: (opener) => { openOnceWith(name, opener); choose(); } });
    }
    openContextMenu(event.clientX, event.clientY, [{ label: 'Open', icon: 'open', run: () => choose() }, ...entries, ...(extra.length ? ['-', ...extra] : [])], { title: name });
  };
}

let reopen = null;
export function setReopenWith(fn) { reopen = fn; }
export const reopenWith = (file, opener) => reopen?.(file, opener);

export function notInstalledMenu(anchor) {
  const r = anchor.getBoundingClientRect();
  openContextMenu(r.left, r.bottom + 4, [
    { label: 'Euro-Office is not installed', icon: 'office', disabled: true, run: () => {} },
    { label: INSTALL_HINT, icon: 'settings', run: () => openSetupModules() },
  ]);
}
export { moduleState, OPENER_LABELS };
