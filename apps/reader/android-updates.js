import { REPOSITORY, parseVersion, newer, latestRelease, releasesFromWeb } from './release-feed.js';

export { REPOSITORY, parseVersion, newer, latestRelease };
export const APK = 'NoteComplete-android.apk';

const KEY = 'notecomplete-android-updates';
export function androidUpdates({ app, fetch = globalThis.fetch, storage = globalThis.localStorage, open = (url) => location.assign(url) }) {
  const current = String(app?.version || '').replace(/^v/i, '');
  const read = () => { try { return { checkOnOpen: true, skipped: [], ...JSON.parse(storage.getItem(KEY) || '{}') }; } catch { return { checkOnOpen: true, skipped: [] }; } };
  const write = (change) => { try { storage.setItem(KEY, JSON.stringify({ ...read(), ...change })); } catch {   } };
  return {
    async settings() { return { current, checkOnOpen: read().checkOnOpen }; },
    async setCheckOnOpen(on) { write({ checkOnOpen: on === true }); },
    async skip(version) { write({ skipped: [...new Set([...read().skipped, String(version)])] }); },
    async check(manual = false) {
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
      return { current, version, page: apk || release.html_url, install: apk ? 'apk' : 'page', skipped: read().skipped.includes(version) };
    },
    async openPage(url) { open(url); },
    async install() { throw new Error('Install from the downloaded APK'); },
    restart() {},
  };
}
