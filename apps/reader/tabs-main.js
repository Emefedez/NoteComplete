import { tabHost } from './tab-host.js';
const reader = document.querySelector('meta[name="notecomplete-reader"]').content;
const tabsEl = document.getElementById('tabs');
const host = tabHost({ container: tabsEl, reader });
window.notecompleteTabHost = host;
if (window.visualViewport && tabsEl) {
  const syncViewport = () => {
    const vv = window.visualViewport;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    if (kb > 80) {
      tabsEl.style.top = `${Math.max(0, Math.round(vv.offsetTop))}px`;
      tabsEl.style.height = `${Math.max(180, Math.round(vv.height))}px`;
    } else {
      tabsEl.style.top = '';
      tabsEl.style.height = '';
    }
  };
  window.visualViewport.addEventListener('resize', syncViewport);
  window.visualViewport.addEventListener('scroll', syncViewport);
  window.addEventListener('orientationchange', () => setTimeout(syncViewport, 120));
}
let deferred = null;
addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); deferred = event; });
host.install = async () => {
  if (!deferred) return null;
  const event = deferred; deferred = null;
  await event.prompt();
  return (await event.userChoice).outcome;
};
const native = window.notecompleteApp?.bundledReader;
if (!native || !host.restoreReload()) host.open();
if (!native && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {   });
