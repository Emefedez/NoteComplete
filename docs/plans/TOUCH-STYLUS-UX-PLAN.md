# Plan: Touch, Stylus, PDF/Audio Ergonomics & Canvas Performance

**Status:** Active sprint plan (synthesized from InkStead and MobiXournal audits).  
**Scope:** Tablet/stylus ergonomics, PDF & audio UX, and the canvas/memory performance pipeline that keeps writing fluid at 60/120 Hz.  
**Format Policy:** **No new file format.** All optional metadata (e.g. per-point `dtMs` karaoke timing, highlighter magnetic-snap bounds) lives as additive, backward-compatible fields inside `.nfedit`.

---

## 1. Goal & Motivation

Touch/stylus feel and rendering performance are two sides of the same coin. Auditing InkStead and MobiXournal surfaced concrete upgrades for NoteComplete's existing `apps/reader/touch.js`, `quick-menu.js`, `live-ink.js`, `pdf-background.js`, `ink-timeline.js`, and `crates/noteful-core/src/stroke.rs`.

---

## 2. Workstreams & Concrete Design

### 2.1 Held-Finger Modifier ("Shift Key for Tablets" — Opt-In & Stylus-Gated)
- **Target files:** `apps/reader/held-modifier.js` (new), `apps/reader/touch.js`, `apps/reader/app.js`
- **Conflict-Free Design:** Strictly **opt-in** and activates **only while a stylus is actively in contact or hovering** (`penInContact() || penHovering()`). A solo finger hold without the stylus *always* preserves NoteComplete's existing right-click / context-menu hold, and a second finger *always* hands off cleanly to 2-finger pinch/pan or 2-finger Quick Menu hold.
- **Behavior:** Holding one stationary finger (below `PALM_RADIUS`, drift < 12 px) while drawing with the stylus activates a per-tool modifier:
  - **Pen / Highlighter:** Straight line with 15° angle snapping.
  - **Eraser:** Temporarily flips partial vs. whole-stroke eraser.
  - **Lasso:** Toggles add-to / remove-from selection.
  - **Shapes:** Constrains aspect ratio (square / circle / 45°).

### 2.2 Hover-Flick Radial Quick Menu & Barrel-Button Hardening
- **Target files:** `apps/reader/quick-menu.js`, `apps/reader/quick-menu.css`, `apps/reader/pen-button.js`
- **Hover-Flick Mode:** Holding the stylus side button opens the radial menu centered on the pointer; moving past the center dead-zone (`28 px`) highlights a slice (optional `navigator.vibrate(8)` tick); releasing commits immediately, while releasing in the dead-zone or outside cancels.
- **Bluetooth HID Latching:** Track key-sourced vendor stylus button presses separately from `PointerEvent.buttons` so third-party Bluetooth pencils don't drop mid-hold.

### 2.3 Hold-to-Snap (Non-Destructive Preview + Post-Snap Drag)
- **Target files:** `apps/reader/hold-snap.js` (new), `apps/reader/live-ink.js`, `apps/reader/app.js`
- Dwelling within `3.5 pt / zoom` for `300 ms` previews a snapped line/polygon/circle/ellipse/arrow without mutating raw stroke samples (moving before lock restores raw ink).
- Dragging *after* snap adjusts endpoints or scales/rotates closed shapes live before lift.
- Polygon recognition verifies fit against actual ink distance (mean ≤ 3%, p90 ≤ 6% diagonal) with RDP corner fallback so squat rectangles never snap to triangles.

### 2.4 3-Favorite-Color Quick Dots, Fixed-Viewport Focus Mode & Pen Diagnostics HUD
- **3-Favorite-Color Dots (`apps/reader/app.js`, `style.css`):** Separate 3-color favorite dot clusters for Pen and Highlighter on the rail (tap switches color; long-press reassigns).
- **Focus Mode (`apps/reader/chrome-state.js`):** Slide chrome off-screen without resizing the canvas viewport (avoiding expensive SVG/PDF relayouts), leaving a draggable mini pill.
- **Pen Diagnostics HUD (`apps/reader/pen-diagnostics.js`, new):** Toggleable overlay displaying live `pointerType`, `buttons`, `pressure`, `tiltX/Y`, coalesced sample count, and rolling frame time (ms).

### 2.5 Magnetic PDF Highlighter, Broken-PDF Font Repair & Karaoke Audio Replay
- **Magnetic PDF Highlighter (`apps/reader/magnetic-highlight.js`, new):** Horizontal highlighter drags over born-digital PDFs snap to word boxes per line (splitting columns via horizontal gutter gaps) and commit as standard flush-capped strokes.
- **Broken-PDF Font Repair (`apps/reader/pdf-font-repair.js`, new):** Fast byte scan on PDF open for dangling/truncated `/FontFile2` references, warning and applying fallback metrics so corrupted lecture slides stay readable.
- **Karaoke Audio Replay (`apps/reader/ink-timeline.js`, `audio.js`, `style.css`):** Opt-in "Karaoke ink" toggle dims future strokes (`opacity: 0.24`) and softly highlights the active stroke in sync with audio playback (pure CSS/DOM overlay, zero mutation of `.nfedit`).

### 2.6 Canvas & Memory Performance Pipeline
- **Centralized Two-Phase `BitmapBudget` (`apps/reader/bitmap-budget.js`, new):** Single byte budget unifying `pdf-background.js`, `pdf-detail.js`, and cached dry-ink rasters. Phase 1 evicts unpinned/off-screen & `softSpared` stand-ins; Phase 2 evicts pinned entries by `priority`. Exposes `beginInteractiveZoom()` / `endInteractiveZoom()` to defer high-res allocations during active pinch.
- **Corner-Preserving RDP Stroke Simplification (`crates/noteful-core/src/stroke.rs`):** Scale-aware post-commit RDP preserving pressure and hard corners (≥ 35°), cutting point count 40–70% on dense pages to reduce SVG parse/layout cost.
- **Piecewise Live Ink (`apps/reader/live-ink.js`):** Freeze settled stroke chunks every 32 points so long strokes stay $O(1)$ per pointer event.
- **Spatial Index (`crates/noteful-core/src/spatial.rs`):** Flat BVH / R-tree (`forbid(unsafe_code)`) for $O(\log N)$ eraser/lasso hit-testing and viewport culling on dense pages.
- **Zoom Writing Window (Phase 2):** Magnified bottom writing strip with auto-advance box.

---

## 3. Sprint Breakdown & Verification

| Sprint | Deliverables | Verification |
|---|---|---|
| **Sprint 2A** | `held-modifier.js` + tests; `pen-diagnostics.js` + tests; Hover-Flick mode in `quick-menu.js`; Karaoke ink replay in `ink-timeline.js` + `audio.js`; `bitmap-budget.js` + tests; RDP simplification in `crates/noteful-core/src/stroke.rs` + Rust tests | `cargo test -p noteful-core` + `node --test apps/reader/*.test.mjs` |
| **Sprint 2B** | `hold-snap.js` + tests; wire `BitmapBudget` into `pdf-background.js`/`pdf-detail.js`; piecewise live ink in `live-ink.js`; 3-favorite-color dots + Focus Mode | Unit tests + dense-page scroll/zoom smoke test |
| **Sprint 2C** | `magnetic-highlight.js`; `pdf-font-repair.js`; spatial index in `noteful-core`; Zoom Writing Window | Multi-column PDF snap tests + synthetic truncated PDF tests + `cargo test` |
