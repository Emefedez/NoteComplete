# Performance Concerns and Memory Audit

This document details the memory footprint, scaling characteristics, and identified memory leaks in **NoteComplete** across the desktop Electron shell, the browser reader, and the Rust WebAssembly core (`noteful-wasm` / `noteful-core`).

---

## 1. Executive Summary

| Layer | Component | Baseline Footprint | Peak / Large Document Footprint | Primary Concern |
| :--- | :--- | :--- | :--- | :--- |
| **Electron Main** | `apps/desktop/` | ~55 MB Anon RSS | ~350 MB Anon RSS (during large IPC transfers) | Orphaned child processes (`claude`, `agy`, `ffmpeg`) & `running` Map leaks on tab close |
| **Renderer / DOM** | `apps/reader/` | ~71 MB Anon RSS | ~180 MB Anon RSS | `$("pageList")` and `thumbQueue` uncleaned on `reset()` |
| **Web Worker / WASM**| `worker.js`, `pkg/` | ~62 MB RSS | **871 MB – 1,079 MB RSS** | WASM linear memory cannot shrink; `EditorSession` not freed on document close |
| **Rust Core** | `crates/noteful-core/` | In-memory archive | $2\times$ input size in WASM heap | Unbounded `Editor.history` edit undo stack; double byte buffering |

---

## Status

| # | Concern | Status |
| :--- | :--- | :--- |
| 1 | Worker session retained on reset | **Fixed**: new `close` op in `worker.js`, called from `reset()` via `engine.js` |
| 2 | WASM linear memory high-water mark | **Mitigated**: `engine.js` replaces the worker when a note of 32 MB or more closes (tested in `engine.test.mjs`) |
| 3 | `pageList` / `thumbQueue` retention | **Fixed** in `reset()` |
| 4 | Orphaned child processes, `running` Map | **Fixed**: tab destruction cancels AI and transcription work; empty owners are dropped (tested in `ai-runner.test.mjs`) |
| 5 | "Unbounded undo history" | **Not a bug, no change** (see below) |
| 6 | Buffer duplication on open | **Reduced**: the file picker transfers its freshly read buffer to the worker and the editor keeps the WebAssembly-side archive allocation. Electron file delivery and the input copy into WebAssembly still contribute to peak memory. See [measurements](docs/PERFORMANCE.md#erasing-long-edit-histories-and-notebook-opening). |
| 7 | Whole page re-rendered after every edit | **Fixed**: added-line SVG cached and history walked once (`view.rs`), and `draw` answers with the new item alone (`Editor::drawn`, `draw-patch.js`, `addDrawn` in `app.js`); see [docs/CLEANUP-PLAN.md](docs/CLEANUP-PLAN.md#p1-every-edit-re-renders-the-whole-page) |
| 8 | Auto-save serialises the note twice a minute | **Fixed**: `Editor::content_digest` hashes the export in the core without allocating or transferring the `.noteful` buffer, and `contentDigestCache` skips recomputing when the history mark has not moved; see [docs/CLEANUP-PLAN.md](docs/CLEANUP-PLAN.md#p3-auto-save-serialises-the-note-twice) |

When replacing a notebook, the old and new sessions coexist until the new one validates. The historical telemetry below predates the buffer ownership changes.

## 2. Live Runtime Telemetry

Telemetry collected on Linux (Wayland / Hyprland) with NoteComplete running an active document (`GUIA_COMANDOS.md`):

```
Process Hierarchy & Memory Usage:
├── PID 2604616 (Electron Main)     : RSS 242.6 MB (Anon:  55.6 MB, File: 172.2 MB, Shmem: 14.8 MB)
├── PID 2604740 (Reader Renderer)   : RSS 183.3 MB (Anon:  71.5 MB, File: 106.8 MB, Shmem:  4.9 MB)
├── PID 2604698 (GPU Process)       : RSS 148.1 MB (Anon:  48.6 MB, File:  98.5 MB, Shmem:  0.9 MB)
├── PID 2605255 (Secondary Utility) : RSS  92.6 MB (Anon:  22.3 MB, File:  69.8 MB, Shmem:  0.5 MB)
├── PID 2604704 (Network Service)   : RSS  81.6 MB (Anon:  15.0 MB, File:  66.3 MB, Shmem:  0.1 MB)
└── PID 2604621 (AppImage Wrapper)  : RSS  60.0 MB (Anon:  60.0 MB, File:   0.0 MB, Shmem:  0.0 MB)

Total Resident Memory (VmRSS)       : ~748 MB (across all processes)
Total Unshared Private RAM (Anon)   : ~211 MB (real active application memory)
```

> **Note on Virtual Memory (`VmSize`):** The ~1.5 TB `VmSize` per process is Chromium's standard 64-bit caged heap / pointer-compression reservation and does not represent physical memory consumption.

---

## 3. Empirical Scaling Benchmarks

Tests conducted using the production WASM build with representative user notebooks from `~/Documents/NoteComplete`:

| Notebook | File Size | Pages | Embedded Audio | WASM Heap / RSS | ArrayBuffers | Observations |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Baseline Runtime** | — | — | — | **62 MB** | 0 MB | Bare engine initialized |
| `ACII Examen.noteful` | 4.2 MB | 13 | 0 | **114 MB** | 4 MB | Fast decode, minimal footprint |
| `Tema 3.noteful` | 98.0 MB | 27 | 4 | **400 MB** | 98 MB | +175 MB WASM allocation; RSS does not drop after `session.free()` |
| `Memoria 1.noteful` | 247.0 MB | 206 | 6 | **871 MB** | 247 MB | File buffer + parsed SQLite/strokes drives peak allocation |
| **Sequential Load** (`Memoria 1` $\to$ `Temas1+2` 214 MB) | 461.0 MB | 300+ | 8 | **1,079 MB** | 451 MB | WASM linear memory expands monotonically to high-water mark |

---

## 4. Specific Issues and Potential Leaks

### 1. Worker Session Retained on Document Reset (High Severity)
- **Location:** `apps/reader/app.js:194` (`reset()`) and `apps/reader/worker.js:10-52`.
- **Cause:** When closing a document (returning to Home, switching tabs, or loading an HTML/Markdown file), `app.js` runs `reset()`. It never informs `worker.js` that the document is closed. In `worker.js`, `session?.free()` is only executed when `op === "open"` is called with another `.noteful` file.
- **Consequence:** After closing a 250 MB notebook to view a 2 KB Markdown file or Home cards, the previous 250 MB raw archive and its entire parsed `EditorSession` remain in WASM heap memory indefinitely.

### 2. WASM Linear Memory High-Water Mark (High Severity)
- **Location:** `apps/reader/app.js:70` (`const worker = new Worker("./worker.js", ...)`) and `apps/reader/worker.js`.
- **Cause:** WebAssembly linear memory (`WebAssembly.Memory`) is grow-only (`memory.grow`). Once expanded to 800+ MB during large note decoding, memory cannot be reclaimed by the OS while that worker thread exists. Unlike `find.js` (which recycles Tesseract workers every 12 pages) and `transcript.js` (which terminates Whisper workers when complete), the editor worker is never recycled.
- **Consequence:** Opening a large note permanently inflates the tab's memory footprint until the entire Electron tab is destroyed.

### 3. DOM & Closure Retention in `pageList` and `thumbQueue` (Medium Severity)
- **Location:** `apps/reader/app.js:194-231` (`reset()`) vs `apps/reader/app.js:467-508` (`buildPageList()`) & line 746 (`thumbQueue`).
- **Cause:** `reset()` empties the sheet container (`$("pages").replaceChildren()`), but fails to clear `$("pageList")` and does not call `thumbQueue.clear()`.
- **Consequence:** If a user closes a note or switches to a text document, all thumbnail DOM nodes (`<button class="page-link">`), PNG data URL images, and event closures remain attached to `pageList`. Unprocessed panels in `thumbQueue` retain references to the previous note's `panel` objects (`p = { index, size, el, view, ... }`).

### 4. Orphaned Background Subprocesses in Electron Main (Medium Severity)
- **Location:** `apps/desktop/main.js:146-158` (`closeTab`), lines 176-184 (`win.on('closed')`), `apps/desktop/ai-runner.js:114-142`, and `apps/desktop/transcriber.js:50-59`.
- **Cause:** `ai-runner` and `transcriber` index running child processes by `owner` (`event.sender.id`). When a tab or window is closed, `ai.cancel(id)` and `asr.cancel(id)` are not called, nor are the keys deleted from the `running` Maps.
- **Consequence:** If a tab is closed while generating quizzes/flashcards or transcribing audio, the spawned child processes (`claude`, `agy`, `codex`, `ffmpeg`, `voxtype`) keep running in the background for up to 10–15 minutes, leaking CPU and memory.

### 5. Edit History Growth (Not a bug; do not cap)
- **Location:** `crates/noteful-core/src/editor.rs` (`commit`).
- **Finding:** `Editor.history` is not only an undo stack. The archive is immutable and the document *is* the original plus the applied edits replayed over it (`.nfedit` saves the history and cursor; native export flattens `history[..cursor]`). Dropping old entries would silently revert those edits, so capping it would corrupt documents.
- **Consequence:** Memory grows with the amount of editing, which is inherent. Reducing it would need checkpointing (flattening old edits into a new base), a larger change that is not attempted here.

### 6. Multi-Copy Buffer Duplication over IPC (Low/Medium Severity)
- **Location:** `apps/desktop/main.js:253` (`files:open`), `apps/desktop/library-files.js:93`, `apps/reader/media-import.js:86-91`, and `crates/noteful-core/src/editor.rs:86`.
- **Cause:** Opening a 250 MB note reads the file into a Node.js `Buffer`, transfers it over IPC via V8 structured clone (temporarily allocating serialized copies in Main and Renderer), copies it into the WASM heap (`passArray8ToWasm0`), and clones it again in Rust (`self.source = data.to_vec()`).
- **Consequence:** Peak memory spikes by $3\times\text{--}4\times$ the file size during opening before settling.

---

## 5. Existing Mitigations and Good Practices

The codebase already employs several sound memory patterns that should be preserved:

- **Virtualized Sheet Rendering (`app.js:446-464`):** An `IntersectionObserver` with a 600px margin unmounts offscreen pages (`p.el.replaceChildren(span)` and sets `p.view = p.render = p.ink = null`).
- **Bounded PDF Raster Cache (`pdf-background.js:125`):** The raster image cache is explicitly capped at 3 entries (`if (this.images.size > 3) this.images.delete(...)`).
- **Canvas Dimension Zeroing (`pdf-background.js:130`, `find.js:330`):** Canvases are explicitly cleared with `canvas.width = canvas.height = 0` to release underlying GPU/backing store surfaces.
- **Worker Teardown for Speech (`transcript.js:306`):** Dedicated workers for Whisper transcription are terminated immediately in `.finally()`.
- **OCR Engine Recycling (`find.js:310`):** Tesseract engines are recycled every 12 pages (`const RECYCLE = 12`) to counter known engine-level heap growth.
- **Blob URL Lifecycle (`audio.js:40`, `drive-thumbs.js:110`):** Object URLs are explicitly tracked and revoked via `URL.revokeObjectURL()`.

---

## 6. Remediation

1. **Session close (done):** `worker.js` handles `op === "close"`; `reset()` in `app.js` calls `releaseSession()` unless a note is being opened.
2. **Worker recycling (done):** `Engine.release()` (`apps/reader/engine.js`) terminates and respawns the worker when the closed note was at least `RECYCLE_BYTES` (32 MB), returning its WebAssembly memory to the system.
3. **DOM teardown (done):** `reset()` clears `thumbQueue` and `#pageList`.
4. **Process teardown (done):** `main.js` calls `ai.cancel(id)` and `asr.cancel(id)` when a tab's page is destroyed (closing a tab or window); `ai-runner.js` removes an owner's entry when its last request ends.
5. **Remaining:** Electron IPC copies and the JavaScript-to-WebAssembly copy for large notes (item 6); history checkpointing (item 5) if long sessions prove a problem.

## Sharing and drawing tablets (2026-11-01)

- Nothing of it loads until a session starts (`collab.js`, `sync.js`, Yjs, the desktop server). Without a connected tablet, edits take the same path as before (`mutate()` calls the engine directly).
- With a tablet connected, each edit makes one loopback round trip on the computer before it is applied (milliseconds); live strokes send one message per animation frame with only the new points; others' edits redraw only the page they touch.
- A tablet joins from a snapshot of the whole project, source included: for a 250 MB note about 330 MB is sent and held while the tablet loads it, and the computer's worker serializes it once per joining tablet. Streaming the source separately (or from a cached copy on the device) would avoid this; not done.
- The history digest serializes the edit history (images included) every 100 edits, only while a tablet is connected.
- Remote notes edits re-set the TinyMDE content (one rebuild per remote change); fine for notes, not for very long ones typed by many people at once.

## Moving into pages with much ink or many prefabs (2026-11-23)

The [current page-loading report](docs/PERFORMANCE.md#loading-and-revisiting-dense-pdf-pages) covers mounted-page retention and the visible PDF queue. The numbers below are from the earlier ink-only improvement.

Measured with `tools/page_nav_bench.mjs` on a note from `tools/make_heavy_note.mjs` (30 A4 pages, 1,400 lines each, about 1.4 MB of SVG per page, the density of the densest page in the samples) at 4× CPU throttling, three runs each:

| | Time to ink after a jump | Jumping back | Worst frame, jumps | Worst frame, fling |
| :--- | ---: | ---: | ---: | ---: |
| Before | 370 ms | 324 ms | 461 ms | 634 ms |
| After | 285 ms | 277 ms | 378 ms | 405 ms |

- **Page views cached** (`view-cache.js`): a page coming back is drawn without asking the worker to build, serialize and copy its SVG again. Any operation the worker does not list as a read empties the cache before it is sent.
- **One page drawn at a time, nearest first** (`pumpRenders` in `app.js`): a page in the window is drawn at once; pages only near it queue, wait for scrolling to pause unless about to come in, and get a frame between them. Pages flown past are never asked for, so a fling no longer leaves the worker a backlog ahead of the page where it stopped.
- **Keep band**: a page leaving the preload band stays drawn until it is one more page further away, and far pages are taken down at idle time; scrolling back and forth over the band's edge no longer parses a page again.
- **Fewer scans of the whole page**: timed-ink indexing is skipped on pages without timings, and the status position and PDF detail lookups no longer use selectors that walk every ink element.

What remains is the browser parsing and laying out the page's SVG (about 65 ms parse and 45 ms layout per dense page at 4×), now once per page visit instead of more. Coordinate precision barely changes it (30 % fewer characters, same time); `cloneNode` of a parsed page is about 3× faster than parsing, so keeping a parsed copy of recently left pages would be the next step for jumping back.

## Opening Parcial_2_Nivel_Deposito.nfedit

The local example contains an 87,373-byte notebook and a 137,746-byte manifest with eight history entries. File size alone does not explain the interval between visible ink and visible paper.

On a PDF raster cache miss, the reader inserts the page SVG (including highlighter strokes) before requesting the PDF background. The background passes through the scroll-settle check, the serial raster queue, PDF.js page rendering and canvas or image preparation before insertion. A cache hit attaches the existing background alongside the ink.

Initial layout and actual scrolling both updated the timestamp used by the 150 ms scroll-settle check. The active page now uses the last viewport scroll for its first raster. On open, its supplied page view is rendered before audio and study-data setup, and sidebar thumbnail observation starts after the first page render attempt. Later scrolls still use the settle check.

Measured locally in headless Chromium using the actual notebook, the normal file picker, and a fresh browser context with service workers blocked for each run. Six opens per version, interleaved in before/after/after/before order. Times below are median milliseconds from the file input change to the animation frame observing the first page SVG or its PDF background canvas.

| First page | Before | After |
| --- | ---: | ---: |
| Ink layer | 49.5 ms | 37 ms |
| PDF background | 286 ms | 241.5 ms |
| Gap between layers, paired per run | 233 ms | 205 ms |

The canvas was 1,041 pixels wide in every run, and the sidebar thumbnail appeared in all twelve opens. The change uses the existing raster queue, PDF resolution, worker and cache limits. These timings describe cold reader contexts on this machine. They do not measure installed Electron performance or process memory.

## Linux ARM64 startup measurements (December 2026)

On an M1 Max with Electron 44.4.3, five paired launches of the 2.1.76
AppImage gave the following results in milliseconds.

| Build | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 1103 | 1113 | 1074 | 1128 | 1065 | 1103 |
| Local build with the spare tab enabled | 517 | 476 | 517 | 511 | 468 | 511 |

Each launch started a fresh process with a shared isolated profile on Xvfb
at 1280 × 800, using X11 and software rendering. Filesystem caches stayed
warm. Time starts before spawning the executable and ends when the reader's
Open control is enabled, sampled via DevTools every 3 ms. No documents were
restored. This measures readiness for input, not completion of a document
render. The installed build also passed a separate new-tab check. The spare
reader was visible and ready 19 ms after requesting a tab, and another spare
was present 1.75 seconds later.

A minimal unpackaged Electron process with one BaseWindow and one
WebContentsView reached app readiness in 85–86 ms and an empty data URL's
DOM readiness in 121–179 ms over six runs. A 100× reduction from 1103 ms
would require about 11 ms for the whole launch. Even the minimal process
exceeded that budget before creating its window. This comparison does not
establish an absolute minimum for NoteComplete.

The largest measured cost was decompressing scattered reads of Electron
through the AppImage mount. With the updated reader, 1 MiB zstd blocks gave
a 993 ms median, 128 KiB gave 625 ms, and 32 KiB gave 591 ms in three runs
per layout. Release builds use 32 KiB blocks. Local builds use 64 KiB blocks
and store the Electron executable uncompressed, increasing the local
AppImage from 148 MB to 293 MB. The unpacked build reached 381 ms median.

With the spare reader active, summed process PSS in development builds
remained around 416 MiB 2.4 seconds after readiness. The thumbnail and SVG
cleanup targets memory retained after closing documents. These idle runs
do not measure the amount released after editing.
