if (window.notecompleteDesktop || /Electron/i.test(navigator.userAgent)) {
  document.getElementById('bootSplash')?.remove();
  document.getElementById('bootSplashStyle')?.remove();
}
