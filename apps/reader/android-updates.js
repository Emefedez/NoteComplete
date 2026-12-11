import { REPOSITORY, parseVersion, newer, latestRelease, releasesFromWeb } from './release-feed.js';

export { REPOSITORY, parseVersion, newer, latestRelease };
export const APK = 'NoteComplete-android.apk';

const KEY = 'notecomplete-android-updates';
let nextRequest = 0;
function queueNative(tag) {
  const id = ++nextRequest;
  return new Promise((resolve) => {
    const finish = (state) => {
      clearTimeout(timer);
      document.removeEventListener('message', receive);
      resolve(state);
    };
    const receive = (event) => {
      let reply;
      try { reply = JSON.parse(event.data); } catch { return; }
      if (reply?.type === 'notecomplete-update-result' && reply.id === id) finish(reply.state);
    };
    const timer = setTimeout(finish, 10000);
    document.addEventListener('message', receive);
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'notecomplete-update-queue', tag, id })); }
    catch { finish(); }
  });
}
export function androidUpdates({ app, fetch = globalThis.fetch, storage = globalThis.localStorage, queue = queueNative, open = (url) => location.assign(url) }) {
  const installed = String(app?.version || '').replace(/^v/i, '');
  const readerVersion = app?.bundledReader
    ? Promise.resolve().then(() => fetch('./precache.json', { cache: 'no-store' }))
      .then(response => response.ok ? response.json() : null)
      .then(manifest => newer(manifest?.version, installed) ? manifest.version : installed)
      .catch(() => installed)
    : Promise.resolve(installed);
  const read = () => { try { return { checkOnOpen: true, skipped: [], ...JSON.parse(storage.getItem(KEY) || '{}') }; } catch { return { checkOnOpen: true, skipped: [] }; } };
  const write = (change) => { try { storage.setItem(KEY, JSON.stringify({ ...read(), ...change })); } catch {   } };
  return {
    async settings() { return { current: await readerVersion, checkOnOpen: read().checkOnOpen }; },
    async setCheckOnOpen(on) { write({ checkOnOpen: on === true }); },
    async skip(version) { write({ skipped: [...new Set([...read().skipped, String(version)])] }); },
    async check(manual = false) {
      const current = await readerVersion;
      if (!manual && !read().checkOnOpen) return { current };
      if (!parseVersion(current)) return { current, error: 'this copy does not say its version' };
      let releases;
      try {
        const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/releases?per_page=10`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!response.ok) throw Error(`GitHub answered ${response.status}`);
        releases = await response.json();
      } catch (apiErr) {
        try {
          releases = await releasesFromWeb(fetch);
        } catch (error) { return { current, error: apiErr.message || error.message || 'no connection' }; }
      }
      const release = latestRelease(releases);
      const version = release?.tag_name?.replace(/^v/i, '');
      if (!release || !newer(version, current)) return { current };
      const apk = (release.assets || []).find((a) => a.name === APK)?.browser_download_url;
      const skipped = read().skipped.includes(version);
      const offer = { current, version, page: apk || release.html_url, install: apk ? 'apk' : 'page', skipped };
      const tag = release.tag_name;
      if (app.canQueueUpdate && (manual || !skipped) && apk === `https://github.com/${REPOSITORY}/releases/download/${tag}/${APK}`) {
        const state = await queue(tag).catch(() => undefined);
        if (state === 'queued' || state === 'ready') offer.downloadState = state;
      }
      return offer;
    },
    openDownloads() { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'notecomplete-update-downloads' })); },
    async openPage(url) { open(url); },
    async install() { throw new Error('Install from the downloaded APK'); },
    restart() {},
  };
}
