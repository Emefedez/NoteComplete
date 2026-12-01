import { VelocityTracker } from './momentum.js';

const TAP_MS = 300, TAP_SLOP = 12, PAN_START = 8, ZOOM_START = 0.08, HOLD_MS = 380;

export function measure(touches) {
  const list = [...touches];
  const x = list.reduce((s, t) => s + t.clientX, 0) / list.length;
  const y = list.reduce((s, t) => s + t.clientY, 0) / list.length;
  const d = list.length > 1 ? Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY) : 0;
  return { x, y, d };
}

export class TouchGesture {
  constructor() { this.reset(); }
  reset() { this.active = null; }
  hold(time) {
    const a = this.active;
    if (!a || a.held || a.moved || a.mode || a.count !== 2 || time - a.time < HOLD_MS) return [];
    a.held = true;
    return [{ type: 'menu', x: a.last.x, y: a.last.y }];
  }
  start(touches, time) {
    const n = touches.length, m = measure(touches);
    if (!this.active) this.active = { count: n, time, origin: m, last: m, moved: false, multi: n > 1, speed: new VelocityTracker() };
    else {
      if (n > this.active.count) { this.active.origin = m; this.active.mode = null; }
      this.active.count = Math.max(this.active.count, n);
      this.active.multi ||= n > 1;
      this.active.last = m;
    }
    return n > 1 ? [{ type: 'cancel' }] : [];
  }
  move(touches, time = 0) {
    const a = this.active;
    if (!a) return [];
    const m = measure(touches), out = [];
    if (Math.hypot(m.x - a.origin.x, m.y - a.origin.y) > TAP_SLOP || (a.origin.d && Math.abs(m.d - a.origin.d) > TAP_SLOP)) a.moved = true;
    if (touches.length >= 2) {
      let from = a.last;
      if (!a.mode && a.origin.d && m.d) {
        if (Math.abs(m.d / a.origin.d - 1) > ZOOM_START && Math.abs(m.d - a.origin.d) > PAN_START) { a.mode = 'zoom'; from = a.origin; }
        else if (Math.hypot(m.x - a.origin.x, m.y - a.origin.y) > PAN_START) { a.mode = 'pan'; from = a.origin; }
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
    if (remaining.length) { a.last = measure(remaining); return out; }
    this.active = null;
    if (a.held) return out;
    if (a.multi && !a.moved && time - a.time < TAP_MS) return [{ type: a.count >= 3 ? 'redo' : 'undo' }];
    return out;
  }
}

export const PALM_RADIUS = 55;
export const isPalm = (t) => Math.max(Number(t.radiusX) || 0, Number(t.radiusY) || 0) > PALM_RADIUS;
export const palmPointer = (e) => e.pointerType === 'touch' && Math.max(Number(e.width) || 0, Number(e.height) || 0) > PALM_RADIUS * 2;
export function deliberate(touches, gapMs) {
  if (gapMs > 250) return false;
  const radius = (t) => Math.max(Number(t.radiusX) || 0, Number(t.radiusY) || 0);
  return [...touches].every((t) => radius(t) <= PALM_RADIUS);
}

const fingers = (list) => [...list].filter((t) => t.touchType !== 'stylus');

export function touchGestures({ viewport, pinchBy, cancelGesture, undo, redo, fling = () => {}, stop = () => {}, menu = () => {}, penBusy = () => false, enabled = () => true }) {
  const g = new TouchGesture();
  let holdTimer = 0, firstAt = 0;
  const apply = (actions) => {
    for (const a of actions) {
      if (a.type === 'cancel') cancelGesture();
      else if (a.type === 'zoom') pinchBy(a.x, a.y, a.step);
      else if (a.type === 'pan') { viewport.scrollLeft -= a.dx; viewport.scrollTop -= a.dy; }
      else if (a.type === 'undo') undo();
      else if (a.type === 'redo') redo();
      else if (a.type === 'fling') fling(a.vx, a.vy);
      else if (a.type === 'menu') menu(a.x, a.y);
    }
  };
  const on = (type, handler) => viewport.addEventListener(type, handler, { passive: false });
  on('touchstart', (e) => {
    stop();
    const touches = fingers(e.touches);
    if (!enabled()) { g.reset(); return; }
    if (!touches.length) return;
    if ([...fingers(e.changedTouches)].some(isPalm)) { e.preventDefault(); return; }
    if (touches.length > 1) e.preventDefault();
    if (touches.length === fingers(e.changedTouches).length) {
      g.reset();
      firstAt = e.timeStamp;
    }
    apply(g.start(touches, e.timeStamp));
    clearTimeout(holdTimer);
    if (touches.length === 2 && deliberate(touches, e.timeStamp - firstAt) && !penBusy()) {
      const at = e.timeStamp;
      holdTimer = setTimeout(() => apply(g.hold(at + HOLD_MS + 10)), HOLD_MS + 10);
    }
  });
  const move = (e) => {
    if (!g.active) return;
    const touches = fingers(e.touches);
    if (touches.length > 1) e.preventDefault();
    apply(g.move(touches, e.timeStamp));
  };
  const end = (e) => { clearTimeout(holdTimer); if (g.active) apply(g.end(fingers(e.touches), e.timeStamp)); };
  const cancel = () => { clearTimeout(holdTimer); g.reset(); };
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
  viewport.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) follow(t.target); }, { capture: true, passive: true });
  on('gesturestart', (e) => e.preventDefault());
  return g;
}
