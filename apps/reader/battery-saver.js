const STORAGE_KEY = "notecomplete-battery-saver";
const QUIET_MS = 1000;

export function batterySaver({ publish, foreground, playing, busy }) {
  const pointers = new Set();
  const events = ["pointerdown", "pointermove", "pointerup", "pointercancel", "keydown", "input", "focusin",
    "wheel", "scroll", "resize", "visibilitychange", "animationstart", "animationend", "animationcancel",
    "transitionrun", "transitionend", "transitioncancel", "play", "playing",
    "pause", "ended", "seeking", "seeked"];
  const supported = Boolean(publish);
  let enabled = false, idle = false, timer = 0, lastActivity = 0, last;
  const read = () => { try { return localStorage.getItem(STORAGE_KEY) !== "0"; } catch { return false; } };
  function report() {
    if (!supported) return;
    const state = { idle, playing: playing() };
    if (last?.idle === state.idle && last.playing === state.playing) return;
    last = state;
    publish(state);
  }
  function activity(event) {
    if (!enabled && event) return;
    if (event?.type === "pointerdown") pointers.add(event.pointerId);
    if (event?.type === "pointerup" || event?.type === "pointercancel") pointers.delete(event.pointerId);
    const wasIdle = idle;
    idle = false;
    if (wasIdle || !event || (event.type !== "pointermove" && event.type !== "scroll")) report();
    if (enabled && foreground()) {
      lastActivity = performance.now();
      if (!timer) timer = setTimeout(checkIdle, QUIET_MS);
    } else {
      clearTimeout(timer);
      timer = 0;
    }
  }
  function checkIdle() {
    timer = 0;
    if (!enabled || !foreground()) return;
    const remaining = QUIET_MS - (performance.now() - lastActivity);
    if (remaining > 0) {
      timer = setTimeout(checkIdle, remaining);
      return;
    }
    idle = !pointers.size && !playing() && !busy();
    report();
  }
  const mutations = supported ? new MutationObserver(() => {
    if (!foreground()) return;
    if (idle) activity();
    else {
      lastActivity = performance.now();
      if (!timer) timer = setTimeout(checkIdle, QUIET_MS);
    }
  }) : null;
  function set(value, { persist = true } = {}) {
    if (!supported) return;
    enabled = supported && value === true;
    if (persist) { try { localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0"); } catch { /* Optional preference. */ } }
    if (enabled) {
      mutations.observe(document.body, {
        subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ["hidden", "open", "class", "style", "aria-busy"],
      });
    } else mutations?.disconnect();
    activity();
  }
  if (supported) {
    for (const type of events) window.addEventListener(type, activity, { capture: true, passive: true });
    window.addEventListener("blur", () => { pointers.clear(); activity(); });
    window.addEventListener("focus", activity);
    window.addEventListener("pagehide", () => {
      pointers.clear();
      clearTimeout(timer);
      timer = 0;
      idle = false;
      report();
    });
    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY) set(read(), { persist: false });
    });
    set(read(), { persist: false });
  }
  return { supported, get enabled() { return enabled; }, set, activity };
}
