import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { percentile, classifyPressure, createPerfSampler, createDebugOverlay } from "./debug-overlay.js";

describe("debug-overlay metrics", () => {
  it("computes percentiles accurately", () => {
    assert.equal(percentile([], 95), 0);
    assert.equal(percentile([10, 20, 30, 40, 50], 50), 30);
    assert.equal(percentile([10, 16, 16, 17, 17, 18, 20, 25, 45, 80], 95), 80);
  });

  it("classifies smooth 60fps as low pressure", () => {
    const p = classifyPressure({ avgMs: 16.6, p95Ms: 17.2, jankCount: 0, blockingRatio: 0 });
    assert.equal(p.level, "low");
    assert.equal(p.label, "Low");
    assert.ok(p.score < 22, `expected low score, got ${p.score}`);
  });

  it("escalates pressure with slow frames, jank, blocking, or CPU state", () => {
    const mod = classifyPressure({ avgMs: 28, p95Ms: 36, jankCount: 1, blockingRatio: 0.05 });
    assert.ok(["mod", "high"].includes(mod.level), `expected mod/high, got ${mod.level}`);

    const high = classifyPressure({ avgMs: 42, p95Ms: 65, jankCount: 3, blockingRatio: 0.25 });
    assert.ok(["high", "crit"].includes(high.level), `expected high/crit, got ${high.level}`);

    const critCpu = classifyPressure({ avgMs: 16.7, p95Ms: 16.7, cpuState: "critical" });
    assert.equal(critCpu.level, "crit");
    assert.equal(critCpu.label, "Critical");
  });

  it("samples frames, ignores large visibility gaps, and tracks jank + long tasks", () => {
    const sampler = createPerfSampler(60);
    let t = 1000;
    sampler.recordFrame(t);
    for (let i = 0; i < 30; i++) {
      t += 16.67;
      sampler.recordFrame(t);
    }
    // Simulate a background-tab gap (>1000ms) which must be ignored
    t += 4500;
    assert.equal(sampler.recordFrame(t), null);

    let snap = sampler.snapshot(t);
    assert.equal(snap.fps, 60);
    assert.ok(Math.abs(snap.avgMs - 16.67) < 0.2);
    assert.equal(snap.jankCount, 0);
    assert.equal(snap.pressure.level, "low");

    // Simulate a 120ms freeze frame + 150ms long task
    t += 120;
    sampler.recordFrame(t);
    sampler.recordLongTask(t, 150);
    snap = sampler.snapshot(t);
    assert.equal(snap.jankCount, 1);
    assert.equal(Math.round(snap.maxMs), 120);
    assert.ok(snap.blockingPct > 0);
  });

  it("toggles, persists state, updates aria-checked, and cleans up on disable", () => {
    const store = new Map();
    const attrs = new Map();
    const toggleListeners = new Map();
    const docListeners = new Map();
    let rafCalls = 0;
    let cancelled = 0;

    const makeEl = () => ({
      id: "",
      className: "",
      hidden: false,
      textContent: "",
      style: {},
      dataset: {},
      classList: { add() {}, remove() {} },
      setAttribute() {},
      addEventListener() {},
      remove() {},
      getContext: () => null,
      querySelector(sel) {
        if (!this._children) this._children = new Map();
        if (!this._children.has(sel)) this._children.set(sel, makeEl());
        return this._children.get(sel);
      },
    });

    const bodyAppended = [];
    const prev = {
      localStorage: globalThis.localStorage,
      document: globalThis.document,
      window: globalThis.window,
      requestAnimationFrame: globalThis.requestAnimationFrame,
      cancelAnimationFrame: globalThis.cancelAnimationFrame,
    };

    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    };
    globalThis.document = {
      visibilityState: "visible",
      body: { append: (el) => bodyAppended.push(el) },
      createElement: () => makeEl(),
      getElementsByTagName: () => [],
      addEventListener: (t, fn) => docListeners.set(t, fn),
      removeEventListener: (t) => docListeners.delete(t),
    };
    globalThis.window = { devicePixelRatio: 1, innerWidth: 1200, innerHeight: 800 };
    globalThis.requestAnimationFrame = () => ++rafCalls;
    globalThis.cancelAnimationFrame = () => { cancelled++; };

    try {
      const toggleEl = {
        setAttribute: (k, v) => attrs.set(k, v),
        addEventListener: (t, fn) => toggleListeners.set(t, fn),
      };
      const statuses = [];
      let menusClosed = 0;

      const overlay = createDebugOverlay({
        toggleEl,
        status: (msg) => statuses.push(msg),
        closeMenus: () => { menusClosed++; },
      });

      overlay.start();
      assert.equal(overlay.on, false);
      assert.equal(attrs.get("aria-checked"), "false");
      assert.equal(bodyAppended.length, 0);

      // Click Help -> Debug mode
      toggleListeners.get("click")();
      assert.equal(overlay.on, true);
      assert.equal(menusClosed, 1);
      assert.equal(attrs.get("aria-checked"), "true");
      assert.equal(store.get("notecomplete-debug-mode"), "1");
      assert.equal(bodyAppended.length, 1);
      assert.equal(bodyAppended[0].hidden, false);
      assert.equal(rafCalls, 1);
      assert.equal(statuses.at(-1), "Debug mode on.");

      // Toggle off
      toggleListeners.get("click")();
      assert.equal(overlay.on, false);
      assert.equal(attrs.get("aria-checked"), "false");
      assert.equal(store.get("notecomplete-debug-mode"), "0");
      assert.equal(bodyAppended[0].hidden, true);
      assert.equal(cancelled, 1);
      assert.equal(statuses.at(-1), "Debug mode off.");

      overlay.destroy();
    } finally {
      Object.assign(globalThis, prev);
    }
  });
});
