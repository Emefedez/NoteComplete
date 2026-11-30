import { clock } from './recorder.js';

const PREFIX = '#notecomplete-audio-';

export function audioTimestamp(id, seconds) {
  return `[${clock(seconds)}](${PREFIX}${id}:${Math.round(seconds * 1000)})`;
}

export function parseAudioTimestamp(href) {
  if (!href.startsWith(PREFIX)) return null;
  const match = /^([a-z0-9-]+):(\d+)$/i.exec(href.slice(PREFIX.length));
  if (!match || !Number.isSafeInteger(Number(match[2]))) return null;
  return { id: match[1], time: Number(match[2]) / 1000 };
}

// Index the rendered links once per preview rebuild. Playback only looks up the
// current recording and walks its timestamps when the transport updates.
export function markdownAudioFollow() {
  let groups = new Map(), current = null;
  function update(id, time, follow = false) {
    let active = null;
    for (const marker of groups.get(id) || []) {
      if (marker.time > time + 0.001) break;
      active = marker.link;
    }
    if (active === current) return;
    current?.removeAttribute('aria-current');
    current = active;
    current?.setAttribute('aria-current', 'time');
    if (follow && current?.isConnected) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function render(body) {
    update(null, 0);
    groups = new Map();
    for (const link of body?.querySelectorAll(`a[href^="${PREFIX}"]`) || []) {
      const marker = parseAudioTimestamp(link.getAttribute('href'));
      if (!marker) continue;
      if (!groups.has(marker.id)) groups.set(marker.id, []);
      groups.get(marker.id).push({ time: marker.time, link });
    }
    for (const markers of groups.values()) markers.sort((a, b) => a.time - b.time);
  }
  return { update, render };
}
