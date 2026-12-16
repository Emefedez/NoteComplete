/**
 * Lightweight live Pen & Frame Diagnostics tracker (inspired by MobiXournal's PenDiagnosticsPanel).
 * Safe to import in Node tests and browsers; creates DOM only when `mount()` is called.
 */
export function createPenDiagnostics({ maxFrames = 60 } = {}) {
  const frames = [];
  let lastFrameTs = null;
  let lastEvent = null;
  let el = null;

  function recordEvent(ev) {
    const coalesced = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents().length : 1;
    lastEvent = {
      type: ev.type || 'pointer',
      pointerType: ev.pointerType || 'unknown',
      pointerId: ev.pointerId ?? 0,
      buttons: ev.buttons ?? 0,
      pressure: Number((ev.pressure ?? 0).toFixed(3)),
      tiltX: ev.tiltX ?? 0,
      tiltY: ev.tiltY ?? 0,
      width: Math.round(ev.width ?? 0),
      height: Math.round(ev.height ?? 0),
      coalesced,
    };
    render();
  }

  function recordFrame(nowMs) {
    if (lastFrameTs != null) {
      const dt = nowMs - lastFrameTs;
      if (dt > 0 && dt < 2000) {
        frames.push(dt);
        if (frames.length > maxFrames) frames.shift();
      }
    }
    lastFrameTs = nowMs;
    render();
  }

  function summary() {
    const avgMs = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0;
    const p95Ms = frames.length
      ? [...frames].sort((a, b) => a - b)[Math.min(frames.length - 1, Math.floor(frames.length * 0.95))]
      : 0;
    return {
      event: lastEvent,
      avgFrameMs: Number(avgMs.toFixed(1)),
      p95FrameMs: Number(p95Ms.toFixed(1)),
      samples: frames.length,
    };
  }

  function formatText() {
    const s = summary();
    const e = s.event;
    const ptr = e
      ? `${e.pointerType}#${e.pointerId} btn=${e.buttons} p=${e.pressure} tilt=(${e.tiltX},${e.tiltY}) sz=${e.width}x${e.height} coal=${e.coalesced}`
      : 'waiting for pointer…';
    return `PEN ${ptr}\nFRAME avg=${s.avgFrameMs}ms p95=${s.p95FrameMs}ms (n=${s.samples})`;
  }

  function render() {
    if (el) el.textContent = formatText();
  }

  function mount(parent = typeof document !== 'undefined' ? document.body : null) {
    if (!parent || el) return el;
    el = document.createElement('pre');
    el.className = 'nc-pen-diagnostics';
    el.style.cssText =
      'position:fixed;bottom:10px;left:10px;z-index:9999;margin:0;padding:6px 10px;' +
      'font:11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:#e2e8f0;' +
      'background:rgba(15,23,42,0.84);border-radius:8px;pointer-events:none;white-space:pre;';
    parent.append(el);
    render();
    return el;
  }

  function unmount() {
    el?.remove();
    el = null;
  }

  return { recordEvent, recordFrame, summary, formatText, mount, unmount };
}
