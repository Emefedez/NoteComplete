export function tabStore() {
  const windows = new Map();
  const tabs = new Map();
  const win = id => windows.get(id) || windows.set(id, { order: [], active: null }).get(id);
  return {
    add(windowId, tabId, { activate = true } = {}) {
      const w = win(windowId);
      const at = w.active == null ? w.order.length : w.order.indexOf(w.active) + 1;
      w.order.splice(at, 0, tabId);
      tabs.set(tabId, { window: windowId, title: 'Home', dirty: false });
      if (activate || w.active == null) w.active = tabId;
    },
    remove(tabId) {
      const tab = tabs.get(tabId);
      if (!tab) return null;
      const w = windows.get(tab.window), i = w.order.indexOf(tabId);
      w.order.splice(i, 1);
      tabs.delete(tabId);
      if (w.active === tabId) w.active = w.order[Math.min(i, w.order.length - 1)] ?? null;
      if (!w.order.length) windows.delete(tab.window);
      return { window: tab.window, active: w.active, left: w.order.length };
    },
    transfer(tabId, windowId) {
      const tab = tabs.get(tabId);
      if (!tab || tab.window === windowId) return null;
      const { title, dirty } = tab, from = this.remove(tabId);
      this.add(windowId, tabId);
      Object.assign(tabs.get(tabId), { title, dirty });
      return from;
    },
    activate(tabId) {
      const tab = tabs.get(tabId);
      if (!tab) return false;
      windows.get(tab.window).active = tabId;
      return true;
    },
    move(tabId, index) {
      const tab = tabs.get(tabId);
      if (!tab || !Number.isInteger(index)) return false;
      const order = windows.get(tab.window).order;
      order.splice(order.indexOf(tabId), 1);
      order.splice(Math.max(0, Math.min(index, order.length)), 0, tabId);
      return true;
    },
    neighbour(windowId, step) {
      const w = windows.get(windowId);
      if (!w?.order.length) return null;
      const i = w.order.indexOf(w.active);
      return w.order[(i + step + w.order.length * 2) % w.order.length];
    },
    update(tabId, { title, dirty }) {
      const tab = tabs.get(tabId);
      if (!tab) return false;
      const previousTitle = tab.title, previousDirty = tab.dirty;
      if (typeof title === 'string') tab.title = title.trim().slice(0, 200) || 'Home';
      if (typeof dirty === 'boolean') tab.dirty = dirty;
      return tab.title !== previousTitle || tab.dirty !== previousDirty;
    },
    windowOf: tabId => tabs.get(tabId)?.window ?? null,
    active: windowId => windows.get(windowId)?.active ?? null,
    list(windowId) {
      const w = windows.get(windowId);
      return w ? w.order.map(id => ({ id, title: tabs.get(id).title, dirty: tabs.get(id).dirty, active: id === w.active })) : [];
    },
    all() {
      return [...windows.keys()].flatMap(windowId => this.list(windowId).map(t => ({ ...t, window: windowId })));
    },
  };
}

const isPoint = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);

function containsPoint(bounds, point) {
  if (!bounds || !point) return false;
  return point.x >= bounds.x
    && point.x < bounds.x + bounds.width
    && point.y >= bounds.y
    && point.y < bounds.y + bounds.height;
}

export function resolveDropPoints({ cursor = null, eventPoint = null, sourceContentBounds = null } = {}) {
  const points = [];
  const push = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!points.some(p => Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5)) points.push({ x, y });
  };
  const evScreen = eventPoint && Number.isFinite(eventPoint.screenX) && Number.isFinite(eventPoint.screenY)
    ? { x: eventPoint.screenX, y: eventPoint.screenY } : null;
  const evClient = eventPoint && sourceContentBounds
    && Number.isFinite(eventPoint.clientX) && Number.isFinite(eventPoint.clientY)
    && Number.isFinite(sourceContentBounds.x) && Number.isFinite(sourceContentBounds.y)
    ? { x: sourceContentBounds.x + eventPoint.clientX, y: sourceContentBounds.y + eventPoint.clientY } : null;
  const cursorZero = isPoint(cursor) && cursor.x === 0 && cursor.y === 0;
  const hasNonZeroEvent = (evScreen && (evScreen.x !== 0 || evScreen.y !== 0))
    || (evClient && (evClient.x !== 0 || evClient.y !== 0));
  if (isPoint(cursor) && !(cursorZero && hasNonZeroEvent)) push(cursor.x, cursor.y);
  if (evScreen) push(evScreen.x, evScreen.y);
  if (evClient) push(evClient.x, evClient.y);
  if (cursorZero && hasNonZeroEvent) push(cursor.x, cursor.y);
  return points;
}

export function findDropTarget(candidates, {
  sourceId = null,
  sourceBounds = null,
  sourceContentBounds = null,
  cursor = null,
  eventPoint = null,
  focusOrder = [],
} = {}) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  const eligible = candidates.filter((w) => (
    w && w.id !== sourceId && !w.destroyed && !w.closing && !w.minimized && w.visible !== false && w.bounds
  ));
  if (!eligible.length) return null;
  const rank = new Map(focusOrder.map((id, index) => [id, index]));
  const ordered = [...eligible].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b.id) ? rank.get(b.id) : Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });
  const points = resolveDropPoints({ cursor, eventPoint, sourceContentBounds });
  for (const point of points) {
    if (sourceBounds && containsPoint(sourceBounds, point)) continue;
    const hit = ordered.find((w) => containsPoint(w.bounds, point));
    if (hit) return hit;
  }
  return null;
}
