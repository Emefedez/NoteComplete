(() => {
  const search = location.search;
  history.replaceState(null, '', location.pathname);
  try {
    const channel = new BroadcastChannel('notecomplete-dropbox-auth');
    channel.postMessage({ type: 'notecomplete-dropbox-auth', search });
    channel.close();
  } catch {   }
  document.getElementById('message').textContent = new URLSearchParams(search).get('error')
    ? 'Dropbox sign-in was cancelled. You can close this window.'
    : 'Signed in. You can return to NoteComplete and close this window.';
  setTimeout(() => window.close(), 300);
})();
