
export class TabList {
  constructor() { this.tabs = []; this.current = null; this.next = 1; }
  add({ title = 'Home', activate = true } = {}) {
    const tab = { id: this.next++, title, dirty: false };
    this.tabs.push(tab);
    if (activate || this.current == null) this.current = tab.id;
    return tab;
  }
  get(id) { return this.tabs.find((t) => t.id === id) || null; }
  activate(id) { if (this.get(id)) this.current = id; }
  remove(id) {
    const at = this.tabs.findIndex((t) => t.id === id);
    if (at < 0) return true;
    this.tabs.splice(at, 1);
    if (!this.tabs.length) { this.current = null; return false; }
    if (this.current === id) this.current = this.tabs[Math.min(at, this.tabs.length - 1)].id;
    return true;
  }
  move(id, index) {
    const at = this.tabs.findIndex((t) => t.id === id);
    if (at < 0) return;
    const [tab] = this.tabs.splice(at, 1);
    this.tabs.splice(Math.max(0, Math.min(index, this.tabs.length)), 0, tab);
  }
  update(id, { title, dirty }) {
    const tab = this.get(id);
    if (!tab) return;
    const previousTitle = tab.title, previousDirty = tab.dirty;
    if (typeof title === 'string' && title) tab.title = title.slice(0, 200);
    if (typeof dirty === 'boolean') tab.dirty = dirty;
    return tab.title !== previousTitle || tab.dirty !== previousDirty;
  }
  list() { return this.tabs.map((t) => ({ ...t, current: t.id === this.current })); }
}

export function tabHost({ container, reader = './index.html', documentTitle = 'NoteComplete', prewarm = true }) {
  const list = new TabList(), frames = new Map(), listeners = new Map(), closers = new Map();
  const idleStates = new Map(), reloadStates = new Map();
  const nativeReaders = new Map();
  let pendingImport = null, nativeReady = false;
  function deliverImport() {
    const receive = nativeReaders.get(list.current);
    if (!pendingImport || !receive) return;
    const message = pendingImport;
    pendingImport = null;
    void receive({ data: message });
  }
  function receiveImport(event) {
    if (!globalThis.ReactNativeWebView || event.source) return;
    let message;
    try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; }
    catch { return; }
    if (message?.type !== 'noteful-import' || !Number.isSafeInteger(message.id)) return;
    pendingImport = message;
    deliverImport();
  }
  function readyForImports() {
    if (!nativeReaders.has(list.current)) return;
    if (!nativeReady && globalThis.ReactNativeWebView) {
      nativeReady = true;
      globalThis.ReactNativeWebView.postMessage(JSON.stringify({ type: 'noteful-ready' }));
    }
    deliverImport();
  }
  let lastIdle = false;
  function publishIdle() {
    const native = globalThis.ReactNativeWebView;
    if (!native || !globalThis.notecompleteApp?.canIdleDisplayLink) return;
    const idle = idleStates.get(list.current)?.idle === true
      && ![...frames.keys()].some(id => idleStates.get(id)?.playing);
    if (idle === lastIdle) return;
    lastIdle = idle;
    native.postMessage(JSON.stringify({ type: "notecomplete-reader-idle", idle }));
  }
  let spare = null, spareTimer = 0;
  const broadcast = () => {
    const tabs = list.list();
    for (const [id, callback] of listeners) if (frames.has(id)) callback(tabs.map((t) => ({ ...t, active: t.current, current: t.id === id })));
    const current = list.get(list.current);
    document.title = current && current.title !== 'Home' ? `${current.title} — ${documentTitle}` : documentTitle;
  };
  const show = () => {
    for (const [id, frame] of frames) {
      const on = id === list.current;
      frame.hidden = !on;
      if (on) frame.contentWindow?.focus();
    }
    broadcast();
    publishIdle();
    readyForImports();
  };
  function makeFrame(id, title, params = {}) {
    const frame = document.createElement('iframe');
    const query = new URLSearchParams({ tab: String(id) });
    for (const [k, v] of Object.entries(params)) if (k !== 'title' && v != null) query.set(k, String(v));
    frame.src = `${reader}?${query}`;
    frame.title = title;
    frame.allow = 'clipboard-read; clipboard-write; fullscreen; microphone; camera';
    frame.hidden = true;
    container.append(frame);
    return frame;
  }
  function scheduleSpare() {
    if (!prewarm || spare || spareTimer) return;
    spareTimer = setTimeout(() => {
      spareTimer = 0;
      if (spare || !frames.size) return;
      const reservedId = list.next++;
      spare = { id: reservedId, frame: makeFrame(reservedId, 'Home') };
    }, 1200);
    spareTimer?.unref?.();
  }
  function open(params = {}, { activate = true } = {}) {
    const hasExtra = Object.keys(params).some((k) => k !== 'title' && params[k] != null);
    let tab, frame;
    if (!hasExtra && spare) {
      const taken = spare;
      spare = null;
      tab = { id: taken.id, title: params.title || 'Home', dirty: false };
      list.tabs.push(tab);
      if (activate || list.current == null) list.current = tab.id;
      frame = taken.frame;
      frame.title = tab.title;
    } else {
      tab = list.add({ title: params.title || 'Home', activate });
      frame = makeFrame(tab.id, tab.title, params);
    }
    frames.set(tab.id, frame);
    show();
    scheduleSpare();
    return tab.id;
  }
  function close(id) {
    frames.get(id)?.remove();
    frames.delete(id); listeners.delete(id); closers.delete(id); idleStates.delete(id);
    nativeReaders.delete(id);
    if (!list.remove(id)) open();
    show();
  }
  function bridge(id) {
    id = Number(id);
    return {
      takeReloadState: async () => {
        const state = reloadStates.get(id) ?? null;
        reloadStates.delete(id);
        return state;
      },
      list: async () => list.list().map((t) => ({ ...t, active: t.current, current: t.id === id })),
      open: async () => { open(); },
      activate: async (tab) => { list.activate(Number(tab)); show(); },
      close: async (tab) => { const ask = closers.get(Number(tab)); if (ask) ask(); else close(Number(tab)); },
      closeSelf: async () => close(id),
      move: async (tab, index) => { list.move(Number(tab), Number(index)); broadcast(); },
      detach: async () => false,
      update: async (state) => {
        if (!list.update(id, state || {})) return;
        const frame = frames.get(id);
        if (frame) frame.title = list.get(id).title;
        broadcast();
      },
      onList: (callback) => { listeners.set(id, callback); },
      onCloseRequest: (callback) => { closers.set(id, callback); },
      busy: async () => {},
      readerIdle: (state) => { idleStates.set(id, state); publishIdle(); },
      nativeReaderReady: (receive) => { nativeReaders.set(id, receive); readyForImports(); },
    };
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('message', receiveImport);
    document.addEventListener('message', receiveImport);
    window.addEventListener('notecomplete:pencil-action', (event) => {
      const activeFrame = frames.get(list.current);
      try {
        activeFrame?.contentWindow?.dispatchEvent(new CustomEvent('notecomplete:pencil-action', { detail: event?.detail || {} }));
      } catch {}
    });
  }
  async function saveForReload() {
    const saved = await Promise.all(list.list().map(async tab => {
      const readerWindow = frames.get(tab.id)?.contentWindow;
      const state = await readerWindow?.notecompleteSession?.();
      if (tab.dirty && !state?.slot) throw Error(`Save “${tab.title}” before reloading.`);
      return { active: tab.current, state };
    }));
    localStorage.setItem('notecomplete-native-reload', JSON.stringify(saved));
  }
  function restoreReload() {
    const key = 'notecomplete-native-reload';
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    localStorage.removeItem(key);
    if (!saved?.length) return false;
    for (const { active, state } of saved) {
      const id = open({ title: state?.title || 'Home' }, { activate: active });
      if (state) reloadStates.set(id, state);
    }
    return true;
  }
  return { open, close, bridge, list, saveForReload, restoreReload };
}
