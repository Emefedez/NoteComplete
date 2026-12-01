import { tabHost } from './tab-host.js';
const reader = document.querySelector('meta[name="notecomplete-reader"]').content;
const host = tabHost({ container: document.getElementById('tabs'), reader });
window.notecompleteTabHost = host;
let deferred = null;
addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); deferred = event; });
host.install = async () => {
  if (!deferred) return null;
  const event = deferred; deferred = null;
  await event.prompt();
  return (await event.userChoice).outcome;
};
host.open();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {   });
