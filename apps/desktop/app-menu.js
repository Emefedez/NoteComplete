export function menuTemplate(platform = process.platform, { openPage = () => {}, openSetup = () => {}, reloadDocument = () => {} } = {}) {
  return [
    ...(platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ label: 'Reload document', accelerator: 'CmdOrCtrl+R', click: reloadDocument }, { role: 'forceReload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { label: 'Tools', submenu: [{ label: 'UML diagram editor', click: () => openPage(PAGES.uml) }, { label: 'Chart and timeline editor', click: () => openPage(PAGES.charts) }] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [{ label: 'Setup wizard…', click: () => openSetup() }] },
  ];
}

export const PAGES = { uml: 'uml.html', charts: 'charts.html' };
export function ownPage(url, home) {
  if (!String(url || '').startsWith(home)) return null;
  const rest = String(url).slice(home.length).replace(/[?#].*$/, '');
  return Object.values(PAGES).includes(rest) ? rest : null;
}

export function uiZoomStep(input) {
  if (!(input.control || input.meta) || !input.shift || input.alt) return null;
  if (input.key === '_' || input.key === '-' || input.code === 'Minus' || input.code === 'NumpadSubtract') return -1;
  if (input.key === '+' || input.key === '*' || (input.key === '=' && input.code !== 'Digit0') || input.code === 'Equal' || input.code === 'NumpadAdd') return 1;
  if (input.key === '0' || input.key === ')' || input.code === 'Digit0' || input.code === 'Numpad0') return 0;
  return null;
}
