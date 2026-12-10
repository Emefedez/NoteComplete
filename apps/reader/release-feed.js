export const REPOSITORY = 'Emefedez/NoteComplete';

export function parseVersion(text) {
  const m = String(text || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?/);
  return m ? { parts: [+m[1], +m[2], +m[3]], pre: m[4] || '' } : null;
}
export function newer(candidate, current) {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a.parts[i] !== b.parts[i]) return a.parts[i] > b.parts[i];
  if (a.pre === b.pre) return false;
  if (!a.pre) return true;
  if (!b.pre) return false;
  return a.pre.localeCompare(b.pre, undefined, { numeric: true }) > 0;
}

export function latestRelease(releases) {
  return (releases || []).filter(r => !r.draft && parseVersion(r.tag_name)).sort((x, y) => (newer(x.tag_name, y.tag_name) ? -1 : newer(y.tag_name, x.tag_name) ? 1 : 0))[0] || null;
}

export async function releasesFromWeb(fetch, { atomHeaders, assetHeaders } = {}) {
  const atom = await fetch(`https://github.com/${REPOSITORY}/releases.atom`, atomHeaders ? { headers: atomHeaders } : undefined);
  if (!atom.ok) throw Error(`GitHub answered ${atom.status}`);
  const xml = await atom.text();
  const tags = [], seen = new Set();
  for (const m of xml.matchAll(/\/releases\/tag\/([^"<\s/&]+)/g)) {
    const tag = decodeURIComponent(m[1]);
    if (!seen.has(tag) && parseVersion(tag)) { seen.add(tag); tags.push({ tag_name: tag, html_url: `https://github.com/${REPOSITORY}/releases/tag/${encodeURIComponent(tag)}`, draft: false, assets: [] }); }
  }
  const top = latestRelease(tags);
  if (!top) return [];
  const page = await fetch(`https://github.com/${REPOSITORY}/releases/expanded_assets/${encodeURIComponent(top.tag_name)}`, assetHeaders ? { headers: assetHeaders } : undefined);
  if (page.ok) {
    const html = await page.text();
    const assets = [];
    for (const m of html.matchAll(/href="(\/[^"]+\/releases\/download\/[^"/]+\/([^"?#]+))"/g)) {
      assets.push({ name: decodeURIComponent(m[2]), browser_download_url: `https://github.com/${m[1].slice(1)}`, size: 0 });
    }
    top.assets = assets;
  }
  return [top];
}
