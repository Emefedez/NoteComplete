
export const PROFILE_KEY = 'notecomplete-pen-button';
const PEN_RECENT_MS = 1500;

export function loadPenProfile(storage = globalThis.localStorage, ua = globalThis.navigator?.userAgent || '') {
  try {
    const profile = JSON.parse(storage?.getItem(PROFILE_KEY) || 'null');
    if (!profile || profile.v !== 1) return null;
    if (profile.ua && profile.ua !== browserTag(ua)) return { off: profile.off, longPress: profile.longPress };
    return profile;
  } catch { return null; }
}
export function browserTag(ua) {
  const m = ua.match(/(Chrome|Firefox|Version)\/(\d+)/);
  return `${m ? `${m[1]}/${m[2]}` : 'unknown'} ${/Android/.test(ua) ? 'Android' : /Mac|iPhone|iPad/.test(ua) ? 'Apple' : 'desktop'}`;
}

export function penButtonDetector(getProfile = () => null) {
  let contact = false, hoverButtons = 0, penSeenAt = -Infinity;
  return {
    pointer(e) {
      if (e.pointerType !== 'pen') return null;
      const profile = getProfile();
      penSeenAt = e.time;
      if (e.type === 'pointerleave') { if (!contact) hoverButtons = 0; return null; }
      if (e.type === 'pointerover' && e.buttons & 1 && e.pressure > 0) { hoverButtons = e.buttons; return null; }
      if (e.type === 'pointerdown') {
        contact = true;
        hoverButtons = e.buttons;
        return !profile?.off && (e.button > 0 || (e.buttons & ~1)) ? 'menu' : null;
      }
      if (e.type === 'pointerup' || e.type === 'pointercancel') { contact = false; hoverButtons = 0; return null; }
      if (contact && e.buttons === 0) contact = false;
      if (contact) return null;
      const mask = profile?.hoverMask || ~0;
      const was = hoverButtons & mask, now = e.buttons & mask;
      hoverButtons = e.buttons;
      return !profile?.off && now && !was ? 'menu' : null;
    },
    contextmenu(e) {
      const profile = getProfile();
      if (profile?.off) return null;
      if (e.pointerType === 'pen') return 'menu';
      if (!e.pointerType && e.android && penSeenAt > -Infinity && e.last !== 'mouse' && !contact) return 'menu';
      if (!e.pointerType && !e.android && e.time - penSeenAt < PEN_RECENT_MS && e.last === 'pen' && !contact) return 'menu';
      return null;
    },
    key(e) {
      const key = getProfile()?.key;
      return key && e.code === key.code && e.key === key.key ? 'menu' : null;
    },
    reset() { hoverButtons = 0; },
    get recent() { return penSeenAt; },
  };
}

export function profileFrom({ hover = [], presses = null, taps = [], keys = [] }, ua = '') {
  const baseline = hover.find((m) => m.phase === 'baseline')?.buttons ?? 0;
  const pressed = presses ?? hover.filter((m) => m.phase === 'press' && m.buttons !== baseline);
  const hoverMask = pressed.reduce((mask, m) => mask | (m.buttons & ~baseline), 0);
  const tap = taps.find((t) => t.pointerType === '' || t.pointerType === 'pen');
  const key = keys.find((k) => k.key && !['Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(k.key));
  return {
    v: 1,
    ua: browserTag(ua),
    hoverMask: hoverMask || 0,
    hoverSeen: hover.length > 0,
    tapContextmenu: tap ? tap.pointerType : null,
    key: key ? { key: key.key, code: key.code } : null,
    longPress: false,
    off: false,
  };
}

export function describeProfile(p) {
  const ways = [];
  if (p.hoverMask) ways.push(`while the pen hovers (reported as buttons ${p.hoverMask})`);
  if (p.tapContextmenu != null) ways.push('when you tap with it held');
  if (p.key) ways.push(`as the key ${p.key.key}`);
  if (ways.length) return `Your pen button works ${ways.join(' and ')}.`;
  if (!p.hoverSeen) return 'This browser does not report the pen hovering, and no button press arrived. Use Shift + pen, Shift + S, two fingers held still, or the pen long-press below.';
  return 'No button press arrived. Samsung’s Air command may be taking it: turn off “Open Air command with pen button” in Settings → Advanced features → S Pen → Air command, then try again.';
}
