import { VelocityTracker } from './momentum.js';

const TAP_MS = 300, TAP_SLOP = 12, ZOOM_START = 0.08, HOLD_MS = 380;
const DEFAULT_TOUCH = { minGap: 20, maxGap: 260, slop: 18 };
const MAX_LANDING_DELAY = 400;
const TOUCH_KEY = 'notecomplete-touch-calibration';
let touchProfile = DEFAULT_TOUCH;
try {
  const saved = JSON.parse(localStorage.getItem(TOUCH_KEY));
  if (saved?.minGap >= 12 && saved.maxGap > saved.minGap && saved.maxGap <= 420 && saved.slop >= 18 && saved.slop <= 32) touchProfile = saved;
} catch {}

export function measure(touches) {
  const list = [...touches];
  const x = list.reduce((s, t) => s + t.clientX, 0) / list.length;
  const y = list.reduce((s, t) => s + t.clientY, 0) / list.length;
  const d = list.length > 1 ? Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY) : 0;
  return { x, y, d };
}

export class TouchGesture {
  constructor(settings = () => touchProfile) { this.settings = settings; this.reset(); }
  reset() { this.active = null; }
  hold(time) {
    const a = this.active;
    if (!a || a.held || a.mode || a.count !== 2 || a.remaining !== 2 || time - a.time < HOLD_MS) return [];
    const { minGap, maxGap, slop } = this.settings();
    if (a.last.d < minGap || a.last.d > maxGap || a.drift > slop) return [];
    a.held = true;
    return [{ type: 'menu', x: a.last.x, y: a.last.y }];
  }
  start(touches, time) {
    const n = touches.length, m = measure(touches);
    if (!this.active) this.active = { count: n, time, origin: m, last: m, drift: 0, moved: false, multi: n > 1, speed: new VelocityTracker() };
    else {
      if (n > this.active.count) {
        this.active.origin = m;
        this.active.drift = 0;
      }
      this.active.count = Math.max(this.active.count, n);
      this.active.multi ||= n > 1;
      this.active.last = m;
    }
    this.active.remaining = n;
    return n > 1 ? [{ type: 'cancel' }] : [];
  }
  move(touches, time = 0) {
    const a = this.active;
    if (!a || !touches.length || a.held) return [];
    const m = measure(touches), out = [];
    const travel = Math.hypot(m.x - a.origin.x, m.y - a.origin.y);
    const spread = a.origin.d && m.d ? Math.abs(m.d - a.origin.d) : 0;
    if (touches.length === a.count) {
      a.drift = Math.max(a.drift, travel, spread);
      if (a.drift > TAP_SLOP) a.moved = true;
    }
    if (touches.length === 2 && a.count === 2 && a.mode !== 'done') {
      const { slop } = this.settings();
      let from = a.last;
      if (!a.mode && a.origin.d && m.d) {
        if (spread > slop && spread / a.origin.d > ZOOM_START) { a.mode = 'zoom'; from = a.origin; }
        else if (travel > slop) { a.mode = 'pan'; from = a.origin; }
      }
      if (a.mode === 'zoom' && from.d && m.d && m.d !== from.d) out.push({ type: 'zoom', x: m.x, y: m.y, step: m.d / from.d });
      else if (a.mode === 'pan') {
        out.push({ type: 'pan', dx: m.x - from.x, dy: m.y - from.y });
        a.speed.add(m.x, m.y, time);
      }
    }
    a.last = m;
    return out;
  }
  end(remaining, time) {
    const a = this.active;
    if (!a) return [];
    const out = [];
    if (a.mode === 'pan' && remaining.length < 2) {
      const { vx, vy } = a.speed.velocity(time);
      a.mode = 'done';
      if (vx || vy) out.push({ type: 'fling', vx: -vx, vy: -vy });
    }
    if (remaining.length) { a.remaining = remaining.length; a.last = measure(remaining); return out; }
    this.active = null;
    if (a.held) return out;
    if (a.multi && !a.moved && !a.mode && time - a.time < TAP_MS) return [{ type: a.count >= 3 ? 'redo' : 'undo' }];
    return out;
  }
}

export const PALM_RADIUS = 55;
export const isPalm = (t) => Math.max(Number(t.radiusX) || 0, Number(t.radiusY) || 0) > PALM_RADIUS;
export const palmPointer = (e) => e.pointerType === 'touch' && Math.max(Number(e.width) || 0, Number(e.height) || 0) > PALM_RADIUS * 2;
export function deliberate(touches, gapMs) {
  if (gapMs > MAX_LANDING_DELAY) return false;
  return ![...touches].some(isPalm);
}

const fingers = (list) => [...list].filter((t) => t.touchType !== 'stylus');

export function touchGestures({ viewport, pinchBy, cancelGesture, undo, redo, fling = () => {}, stop = () => {}, menu = () => {}, penBusy = () => false, blockSinglePan = () => false, enabled = () => true, settings }) {
  const g = new TouchGesture(settings);
  let holdTimer = 0, firstAt = 0;
  let panDx = 0, panDy = 0, panRaf = 0;
  const flushPan = () => {
    if (panRaf) {
      globalThis.cancelAnimationFrame?.(panRaf);
      panRaf = 0;
    }
    if (panDx || panDy) {
      viewport.scrollLeft -= panDx;
      viewport.scrollTop -= panDy;
      panDx = 0;
      panDy = 0;
    }
  };
  const cancelPan = () => {
    if (panRaf) {
      globalThis.cancelAnimationFrame?.(panRaf);
      panRaf = 0;
    }
    panDx = 0;
    panDy = 0;
  };
  const queuePan = (dx, dy) => {
    panDx += dx;
    panDy += dy;
    if (typeof globalThis.requestAnimationFrame !== 'function') {
      flushPan();
      return;
    }
    if (!panRaf) {
      panRaf = globalThis.requestAnimationFrame(() => {
        panRaf = 0;
        flushPan();
      });
    }
  };
  const apply = (actions) => {
    for (const a of actions) {
      if (a.type === 'cancel') cancelGesture();
      else if (a.type === 'zoom') pinchBy(a.x, a.y, a.step);
      else if (a.type === 'pan') queuePan(a.dx, a.dy);
      else if (a.type === 'undo') undo();
      else if (a.type === 'redo') redo();
      else if (a.type === 'fling') { flushPan(); fling(a.vx, a.vy); }
      else if (a.type === 'menu') menu(a.x, a.y);
    }
  };
  const on = (type, handler) => viewport.addEventListener(type, handler, { passive: false });
  on('touchstart', (e) => {
    stop();
    const touches = fingers(e.touches);
    const changed = fingers(e.changedTouches);
    if (!enabled(e)) { cancel(); return; }
    if (!touches.length || !changed.length) return;
    if (touches.length > 1 || blockSinglePan() || touches.some(isPalm)) e.preventDefault();
    if (penBusy() || !deliberate(touches, 0)) { cancel(); return; }
    if (touches.length === changed.length) {
      cancelPan();
      g.reset();
      firstAt = e.timeStamp;
    }
    const gap = e.timeStamp - firstAt;
    if ((!g.active || gap > MAX_LANDING_DELAY) && touches.length > changed.length) { cancel(); return; }
    apply(g.start(touches, e.timeStamp));
    clearTimeout(holdTimer);
    if (touches.length === 2) {
      const at = e.timeStamp;
      holdTimer = setTimeout(() => { if (!penBusy()) apply(g.hold(at + HOLD_MS + 10)); }, HOLD_MS + 10);
    }
  });
  const move = (e) => {
    const touches = fingers(e.touches);
    if (touches.length > 1 || (touches.length && blockSinglePan()) || touches.some(isPalm)) e.preventDefault();
    if (penBusy() || touches.some(isPalm)) { cancel(); return; }
    if (g.active) apply(g.move(touches, e.timeStamp));
  };
  const end = (e) => {
    clearTimeout(holdTimer);
    flushPan();
    if (penBusy()) g.reset();
    if (g.active) apply(g.end(fingers(e.touches), e.timeStamp));
  };
  const cancel = () => { clearTimeout(holdTimer); cancelPan(); g.reset(); };
  const heard = new WeakSet(), handled = new WeakSet();
  const once = (fn) => (e) => { if (handled.has(e)) return; handled.add(e); fn(e); };
  const onMove = once(move), onEnd = once(end), onCancel = once(cancel);
  const follow = (target) => {
    if (!target?.addEventListener || heard.has(target)) return;
    heard.add(target);
    target.addEventListener('touchmove', onMove, { passive: false });
    target.addEventListener('touchend', onEnd, { passive: true });
    target.addEventListener('touchcancel', onCancel, { passive: true });
  };
  follow(viewport);
  viewport.addEventListener('pointerdown', (e) => { if (e.pointerType === 'pen') cancel(); }, { capture: true, passive: true });
  viewport.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) follow(t.target); }, { capture: true, passive: true });
  on('gesturestart', (e) => e.preventDefault());
  return g;
}

export function setupTouchCalibration({ dialog, pad, result, reset, close }) {
  const save = (next) => {
    touchProfile = next;
    try {
      if (next === DEFAULT_TOUCH) localStorage.removeItem(TOUCH_KEY);
      else localStorage.setItem(TOUCH_KEY, JSON.stringify(next));
    } catch {}
  };
  const report = () => {
    result.textContent = touchProfile === DEFAULT_TOUCH ? "Using default sensitivity." :
      `Calibrated for fingers ${touchProfile.minGap}–${touchProfile.maxGap} px apart.`;
  };
  const g = touchGestures({
    viewport: pad,
    settings: () => ({ minGap: 20, maxGap: 340, slop: 32 }),
    blockSinglePan: () => true,
    pinchBy() {}, cancelGesture() {}, undo() {}, redo() {},
    menu() {
      const { last: { d }, drift } = g.active;
      const margin = Math.max(30, d * 0.45);
      save({
        minGap: Math.max(12, Math.round(d - margin)),
        maxGap: Math.min(420, Math.round(d + margin)),
        slop: Math.min(32, Math.max(18, Math.ceil(drift + 6))),
      });
      report();
    },
  });
  reset.onclick = () => { g.reset(); save(DEFAULT_TOUCH); report(); };
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => g.reset());
  return () => { report(); dialog.showModal(); };
}
