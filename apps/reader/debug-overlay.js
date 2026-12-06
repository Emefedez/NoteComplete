const STORAGE_KEY = "notecomplete-debug-mode";
const MAX_SAMPLES = 120;
const LONG_FRAME_MS = 50;
const JANK_WINDOW_MS = 5000;
const LONG_TASK_WINDOW_MS = 2000;
const UI_INTERVAL_MS = 200;
const DOM_INTERVAL_MS = 1000;
const GAP_RESET_MS = 1000;

export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function classifyPressure({ avgMs = 0, p95Ms = 0, jankCount = 0, blockingRatio = 0, cpuState = null, heapRatio = null }) {
  // Frame time pressure: 16.7ms = 0, 33.3ms = ~40, 50ms+ = ~75-100
  const frameScore = Math.max(
    0,
    Math.min(100, ((Math.max(avgMs, p95Ms * 0.72) - 16.7) / 40) * 100),
  );
  // Jank bursts in last 5s
  const jankScore = Math.min(100, jankCount * 18);
  // Main-thread blocking from Long Tasks API (0..1 -> 0..100)
  const blockScore = Math.min(100, blockingRatio * 140);
  // Optional Compute Pressure API state
  const cpuMap = { nominal: 10, fair: 42, serious: 75, critical: 96 };
  const cpuScore = cpuState && cpuState in cpuMap ? cpuMap[cpuState] : 0;
  // Optional JS heap saturation (only contributes meaningfully above 60%)
  const heapScore = heapRatio != null && heapRatio > 0.6
    ? Math.min(100, ((heapRatio - 0.6) / 0.35) * 100)
    : 0;

  const score = Math.round(
    Math.max(
      frameScore * 0.65 + jankScore * 0.25 + blockScore * 0.35,
      frameScore,
      blockScore,
      cpuScore,
      heapScore * 0.85,
    ),
  );
  const clamped = Math.max(0, Math.min(100, score));
  let level = "low";
  let label = "Low";
  if (clamped >= 75) { level = "crit"; label = "Critical"; }
  else if (clamped >= 48) { level = "high"; label = "High"; }
  else if (clamped >= 22) { level = "mod"; label = "Moderate"; }

  return { score: clamped, level, label };
}

export function createPerfSampler(maxSamples = MAX_SAMPLES) {
  const frames = [];
  const janks = [];
  const longTasks = [];
  let lastTs = 0;

  return {
    reset() {
      frames.length = 0;
      janks.length = 0;
      longTasks.length = 0;
      lastTs = 0;
    },
    pause() {
      lastTs = 0;
    },
    recordFrame(ts) {
      if (!lastTs) {
        lastTs = ts;
        return null;
      }
      const dt = ts - lastTs;
      lastTs = ts;
      if (dt <= 0 || dt > GAP_RESET_MS) return null;
      frames.push(dt);
      if (frames.length > maxSamples) frames.shift();
      if (dt > LONG_FRAME_MS) janks.push(ts);
      return dt;
    },
    recordLongTask(ts, duration) {
      longTasks.push({ ts, duration });
    },
    snapshot(nowTs, { cpuState = null, heapUsedMB = null, heapLimitMB = null, nodes = null, canvases = null } = {}) {
      while (janks.length && nowTs - janks[0] > JANK_WINDOW_MS) janks.shift();
      while (longTasks.length && nowTs - longTasks[0].ts > LONG_TASK_WINDOW_MS) longTasks.shift();

      const count = frames.length;
      if (!count) {
        const pressure = classifyPressure({ cpuState });
        return {
          fps: 0,
          avgMs: 0,
          p95Ms: 0,
          maxMs: 0,
          jankCount: 0,
          blockingPct: 0,
          samples: [],
          pressure,
          cpuState,
          heapUsedMB,
          heapLimitMB,
          nodes,
          canvases,
        };
      }

      const recent = frames.slice(-30);
      const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
      const avgMs = frames.reduce((a, b) => a + b, 0) / count;
      const sorted = [...frames].sort((a, b) => a - b);
      const p95Ms = percentile(sorted, 95);
      const maxMs = sorted[sorted.length - 1];
      const fps = recentAvg > 0 ? Math.min(999, Math.round(1000 / recentAvg)) : 0;

      const blockedMs = longTasks.reduce((sum, t) => sum + Math.max(0, t.duration - 50), 0);
      const blockingRatio = Math.min(1, blockedMs / LONG_TASK_WINDOW_MS);
      const heapRatio = heapUsedMB != null && heapLimitMB > 0 ? heapUsedMB / heapLimitMB : null;
      const pressure = classifyPressure({
        avgMs,
        p95Ms,
        jankCount: janks.length,
        blockingRatio,
        cpuState,
        heapRatio,
      });

      return {
        fps,
        avgMs,
        p95Ms,
        maxMs,
        jankCount: janks.length,
        blockingPct: Math.round(blockingRatio * 100),
        samples: frames.slice(-60),
        pressure,
        cpuState,
        heapUsedMB,
        heapLimitMB,
        nodes,
        canvases,
      };
    },
  };
}

function drawSparkline(canvas, samples) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 196;
  const h = canvas.clientHeight || 34;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const ceiling = 60;
  // 16.7ms (60fps) and 33.3ms (30fps) guide lines
  ctx.strokeStyle = "rgba(128, 138, 152, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const y60 = Math.round(h - (16.7 / ceiling) * h) + 0.5;
  const y30 = Math.round(h - (33.3 / ceiling) * h) + 0.5;
  ctx.moveTo(0, y60); ctx.lineTo(w, y60);
  ctx.moveTo(0, y30); ctx.lineTo(w, y30);
  ctx.stroke();

  if (!samples.length) return;
  const slots = 60;
  const barW = w / slots;
  const offset = slots - samples.length;
  for (let i = 0; i < samples.length; i++) {
    const ms = samples[i];
    const barH = Math.max(2, Math.min(h, (ms / ceiling) * h));
    ctx.fillStyle = ms > 50 ? "#e05246" : ms > 24 ? "#d99226" : "#2fa366";
    ctx.fillRect((offset + i) * barW, h - barH, Math.max(1.5, barW - 0.8), barH);
  }
}

export function createDebugOverlay({ toggleEl, status, closeMenus } = {}) {
  const sampler = createPerfSampler();
  let on = false;
  let rafId = 0;
  let lastUiAt = 0;
  let lastDomAt = 0;
  let longTaskObserver = null;
  let pressureObserver = null;
  let cpuState = null;
  let cachedNodes = 0;
  let cachedCanvases = 0;
  let root = null;
  let els = null;

  function ensureDom() {
    if (root) return root;
    root = document.createElement("aside");
    root.id = "debugOverlay";
    root.className = "debug-overlay";
    root.setAttribute("role", "status");
    root.setAttribute("aria-live", "off");
    root.setAttribute("aria-label", "Performance debug overlay");
    root.hidden = true;
    root.innerHTML = `
      <div class="debug-overlay-head" data-drag-handle>
        <span class="debug-overlay-title"><span class="debug-dot" data-field="dot"></span>Debug</span>
        <span class="debug-badge" data-field="badge">Low</span>
        <button type="button" class="debug-overlay-close" aria-label="Close debug mode" title="Close debug mode">×</button>
      </div>
      <div class="debug-overlay-primary">
        <div class="debug-fps"><strong data-field="fps">--</strong><span>FPS</span></div>
        <div class="debug-frame-times">
          <div><span>Avg</span><b data-field="avg">-- ms</b></div>
          <div><span>P95</span><b data-field="p95">-- ms</b></div>
          <div><span>Max</span><b data-field="max">-- ms</b></div>
        </div>
      </div>
      <canvas class="debug-sparkline" width="196" height="34" aria-hidden="true"></canvas>
      <div class="debug-pressure">
        <div class="debug-pressure-row">
          <span>Pressure</span>
          <b data-field="pressureText">Low · 0%</b>
        </div>
        <div class="debug-pressure-track"><div class="debug-pressure-fill" data-field="pressureFill"></div></div>
      </div>
      <div class="debug-meta" data-field="meta"></div>
    `;
    document.body.append(root);

    const field = (name) => root.querySelector(`[data-field="${name}"]`);
    els = {
      dot: field("dot"),
      badge: field("badge"),
      fps: field("fps"),
      avg: field("avg"),
      p95: field("p95"),
      max: field("max"),
      spark: root.querySelector(".debug-sparkline"),
      pressureText: field("pressureText"),
      pressureFill: field("pressureFill"),
      meta: field("meta"),
      close: root.querySelector(".debug-overlay-close"),
      head: root.querySelector("[data-drag-handle]"),
    };

    els.close.addEventListener("click", () => set(false, { announce: true }));

    // Draggable header so the HUD never gets in the way
    let drag = null;
    els.head.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const rect = root.getBoundingClientRect();
      drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      els.head.setPointerCapture(e.pointerId);
      root.classList.add("dragging");
    });
    els.head.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const maxX = Math.max(8, window.innerWidth - root.offsetWidth - 8);
      const maxY = Math.max(8, window.innerHeight - root.offsetHeight - 8);
      const left = Math.max(8, Math.min(maxX, e.clientX - drag.dx));
      const top = Math.max(8, Math.min(maxY, e.clientY - drag.dy));
      root.style.left = `${left}px`;
      root.style.top = `${top}px`;
      root.style.right = "auto";
      root.style.bottom = "auto";
    });
    const endDrag = () => { drag = null; root.classList.remove("dragging"); };
    els.head.addEventListener("pointerup", endDrag);
    els.head.addEventListener("pointercancel", endDrag);

    return root;
  }

  function render(nowTs) {
    if (!els) return;
    if (!lastDomAt || nowTs - lastDomAt >= DOM_INTERVAL_MS) {
      lastDomAt = nowTs;
      cachedNodes = document.getElementsByTagName("*").length;
      cachedCanvases = document.getElementsByTagName("canvas").length;
    }
    const mem = performance.memory;
    const heapUsedMB = mem ? Math.round(mem.usedJSHeapSize / 1048576) : null;
    const heapLimitMB = mem ? Math.round(mem.jsHeapSizeLimit / 1048576) : null;
    const snap = sampler.snapshot(nowTs, {
      cpuState,
      heapUsedMB,
      heapLimitMB,
      nodes: cachedNodes,
      canvases: cachedCanvases,
    });

    root.dataset.pressure = snap.pressure.level;
    els.badge.textContent = snap.pressure.label;
    els.fps.textContent = snap.samples.length ? String(snap.fps) : "--";
    els.avg.textContent = snap.samples.length ? `${snap.avgMs.toFixed(1)} ms` : "-- ms";
    els.p95.textContent = snap.samples.length ? `${snap.p95Ms.toFixed(1)} ms` : "-- ms";
    els.max.textContent = snap.samples.length ? `${snap.maxMs.toFixed(1)} ms` : "-- ms";
    els.pressureText.textContent = `${snap.pressure.label} · ${snap.pressure.score}%`;
    els.pressureFill.style.width = `${Math.max(4, snap.pressure.score)}%`;
    drawSparkline(els.spark, snap.samples);

    const parts = [];
    if (snap.jankCount) parts.push(`${snap.jankCount} jank`);
    if (snap.blockingPct) parts.push(`${snap.blockingPct}% blocked`);
    if (snap.cpuState) parts.push(`CPU ${snap.cpuState}`);
    if (snap.heapUsedMB != null) parts.push(`${snap.heapUsedMB} MB`);
    parts.push(`${snap.nodes} DOM · ${snap.canvases} cv`);
    els.meta.textContent = parts.join(" · ");
  }

  function tick(ts) {
    if (!on) return;
    if (document.visibilityState === "visible") {
      sampler.recordFrame(ts);
      if (!lastUiAt || ts - lastUiAt >= UI_INTERVAL_MS) {
        lastUiAt = ts;
        render(ts);
      }
    } else {
      sampler.pause();
    }
    rafId = requestAnimationFrame(tick);
  }

  function startObservers() {
    if (typeof PerformanceObserver === "function") {
      try {
        longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            sampler.recordLongTask(performance.now(), entry.duration);
          }
        });
        longTaskObserver.observe({ entryTypes: ["longtask"] });
      } catch {
        longTaskObserver = null;
      }
    }
    if (typeof PressureObserver === "function") {
      try {
        pressureObserver = new PressureObserver((records) => {
          const last = records[records.length - 1];
          if (last?.state) cpuState = last.state;
        });
        pressureObserver.observe("cpu", { sampleInterval: 1000 }).catch?.(() => {});
      } catch {
        pressureObserver = null;
      }
    }
  }

  function stopObservers() {
    try { longTaskObserver?.disconnect(); } catch {}
    longTaskObserver = null;
    try { pressureObserver?.disconnect(); } catch {}
    pressureObserver = null;
    cpuState = null;
  }

  function syncToggle() {
    toggleEl?.setAttribute("aria-checked", String(on));
  }

  function set(next, { persist = true, announce = false } = {}) {
    const enabled = !!next;
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0"); } catch {}
    }
    if (enabled === on) {
      syncToggle();
      return;
    }
    on = enabled;
    syncToggle();
    if (on) {
      ensureDom();
      sampler.reset();
      lastUiAt = 0;
      lastDomAt = 0;
      root.hidden = false;
      startObservers();
      render(performance.now());
      rafId = requestAnimationFrame(tick);
      if (announce) status?.("Debug mode on.");
    } else {
      cancelAnimationFrame(rafId);
      rafId = 0;
      stopObservers();
      if (root) root.hidden = true;
      if (announce) status?.("Debug mode off.");
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState !== "visible") sampler.pause();
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  if (toggleEl) {
    toggleEl.addEventListener("click", () => {
      closeMenus?.();
      set(!on, { announce: true });
    });
  }

  return {
    get on() { return on; },
    set,
    start() {
      let saved = false;
      try { saved = localStorage.getItem(STORAGE_KEY) === "1"; } catch {}
      set(saved, { persist: false, announce: false });
    },
    destroy() {
      set(false, { persist: false, announce: false });
      document.removeEventListener("visibilitychange", onVisibilityChange);
      root?.remove();
      root = null;
      els = null;
    },
  };
}
