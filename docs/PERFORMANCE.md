# Performance and memory

How NoteComplete's page view keeps long notes light, and how to measure it.

## Measuring

`node tools/perf_bench.mjs` (after a web build, with Playwright's Chromium) opens a note in the web app and:

1. scrolls through every page, waiting at each step for the pages in view to be drawn with their PDF;
2. waits 3 s for work left over from scrolling;
3. draws 20 strokes on the first page.

It reports:

- **Time and main-thread work** (Chrome's `TaskDuration`) for each phase.
- **Page elements**: the number of DOM nodes.
- **Memory**: the proportional set size (PSS) of every Chromium process together, so the engine's worker, pdf.js and the compositor all count. It is measured three times:
  - at its peak while scrolling;
  - after scrolling;
  - after a simulated memory-pressure signal, which is what stays once the browser drops its caches.

Options:

- `--runs N`: medians of N runs (default 3).
- `--dpr 2`: a 2× screen, like tablets, phones and most laptops.
- `--json file`: also save the results.

The default notes are:

- `samples/Practice book (vol. 1).noteful`: 193 PDF pages.
- `samples/Examen wuolah.noteful`: 3 PDF pages with several hundred strokes each.
- `tests/fixtures/multi-audio-synthetic.noteful`.

### How quickly the interface answers

`node tools/ui_latency_bench.mjs` (after a web build) opens the same 193-page note at a slow tablet's speed (Chrome's CPU throttling, 4× by default), then taps menus, tool buttons, dialogs, the right-click menu and a colour, and times each from the moment the pointer goes down to the frame that shows the answer painted. Each tap is repeated (`--runs N`, default 3) and the median is reported, slowest first. `--only text` measures only the steps whose name contains it, and `--json file` saves the results.

### Erasing, long edit histories and notebook opening

`tools/reader_hotpaths_bench.mjs` compares a baseline build with the current reader. It builds deterministic fixtures and checks that both builds return the same erase counts, drawing patches, and text-heavy page view. The optional browser pass opens the fixture through the file picker, runs the same reader action the eraser uses on release, checks that a hit removes the expected SVG item, and verifies that undo restores it.

Build the baseline first and copy the four files below into a scratch directory. Rebuild the current checkout before running the benchmark. Pass `--browser` with Playwright available and set `CHROMIUM` to use an installed Chromium executable. Pass `--open` with a large native `.noteful` file to time session creation and the input copy, using fresh WebAssembly memory for each measurement.

```sh
mkdir -p /tmp/nc-perf-baseline
cp apps/reader/{app.js,worker.js,pkg/noteful_wasm.js,pkg/noteful_wasm_bg.wasm} /tmp/nc-perf-baseline/
# Run these from the current checkout.
python3 tools/build_web.py
node tools/reader_hotpaths_bench.mjs /tmp/nc-perf-baseline --browser --open /path/to/large.noteful
```

The eraser now rejects distant strokes and groups of gesture segments by their bounds before checking exact distances. A miss returns without creating a page view or replacing the existing SVG. Page-number lookup reuses the order of the pages across ink edits. Text bounds reuse the adjustments and items already gathered for the page. A native notebook passes its freshly read buffer to the worker by transfer, and Rust keeps the bytes received by WebAssembly as the archive's backing storage. [Eraser and session](../crates/noteful-core/src/editor.rs) · [Page order](../crates/noteful-core/src/pages.rs) · [Text bounds](../crates/noteful-core/src/view.rs) · [Reader](../apps/reader/app.js)

#### Results on 11 December 2026

Baseline `e72bfc4`, Apple M1 Max on Asahi Linux, Node 26.13.1 and headless Chromium 158. The ink fixture has 1,401 strokes and the sweep has 600 points. These are medians after warmup, with the builds alternating order. Erase and Chromium each used 15 samples, the text view used 9, and drawing used 101 consecutive edits. Opening used 5 fresh sessions per build with file reading outside the timer.

| Workload | Before | After | Speedup |
|---|---:|---:|---:|
| Eraser sweep into blank area, WebAssembly | 45.073 ms | 0.277 ms | 163× |
| Eraser sweep that removes one stroke, WebAssembly | 44.831 ms | 0.287 ms | 156× |
| Diagonal sweep through the ink, WebAssembly | 42.765 ms | 0.905 ms | 47× |
| Eraser tap, WebAssembly | 0.155 ms | 0.175 ms | 0.89× |
| Build a view with 3,000 text boxes, WebAssembly | 343.167 ms | 89.241 ms | 3.85× |
| Draw a line after 120,000 edits, WebAssembly | 0.537 ms | 0.011 ms | 50× |
| Draw a line in a short session, WebAssembly | 0.006 ms | 0.006 ms | ~1× |
| Open a 243.3 MiB native notebook, WebAssembly | 227.032 ms | 205.780 ms | 1.10× |
| Eraser miss to reply, Chromium reader | 58.045 ms | 0.540 ms | 107× |
| Eraser hit to frame, Chromium reader | 67.855 ms | 22.640 ms | 3.00× |

WebAssembly linear memory grew by **582.3 MiB before and 339.0 MiB after**, the minimum of five opens in each build. The difference equals the input file size. The benchmark also checked that the first page view had the same hash in both builds. Linear memory capacity and process RSS measure different things.

#### Measured lower limits

- **A visible erase on this renderer schedule.** Removing the same SVG node directly, bypassing input handling, history, the worker, and the page rebuild, reached the next animation frame in **16.66 ms** in the optimized run. The same control measured **12.91 ms** in the baseline run. A 100× improvement from 67.855 ms would need a frame in **0.68 ms**. With the gesture started at the frame phase used in the test, even the direct DOM update took about one frame. Presentation on a physical display was outside this headless measurement.
- **Replying to a miss.** An otherwise empty worker round trip took **0.190 ms**. The optimized eraser replied in **0.540 ms**, including geometry, message handling, and reader action cleanup. The browser case has no visible stroke change to wait for.
- **Opening this native file with the current WebAssembly interface.** Allocating and copying the 243.3 MiB input into fresh WebAssembly memory took **20.677 ms** by itself. A 100× improvement from 227.032 ms would allow **2.27 ms** for the entire open. Reaching that target for this file would require changing which bytes cross into WebAssembly before the notebook becomes usable. The open also validates the archive and builds the scene.

These runs cover the shared reader and the WebAssembly engine on one machine. CPU throttling, physical Pencil input, compositor presentation, and installed Electron or mobile memory were outside this run.

### Loading and revisiting dense PDF pages

The viewport now drives page loading. Visible pages request their view first. The reader warms one nearby page at a time when the viewport already has its page content, and drops obsolete requests before spending time parsing their SVG. PDF workers handle both bitmap pages and the encoded images used under heavy ink. Visible paper has priority over background preloading and zoom-detail tiles, and a stalled visible worker can still fall back to the main PDF renderer. The fallback keeps its source pixels until the image is encoded.

The reader keeps the existing SVG and paper nodes for nearby pages. **Balanced** now keeps up to two additional recently visited pages mounted by default. This extra retention honors saved settings, including **Off**, and is capped at 12 million SVG characters and 24 million raster pixels. The separate PDF raster cache still has its decoded-pixel budget. When only the PDF raster is cached, the reader can display that paper while it waits for the page's ink. If a valid raster is already on screen at a different resolution, it stays there until the replacement is ready. [Reader](../apps/reader/app.js) · [PDF queue and cache](../apps/reader/pdf-background.js) · [Raster worker](../apps/reader/pdf-render-worker.js)

To reproduce the dense-page benchmark, save the baseline's `app.js`, `pdf-background.js`, `pdf-render-worker.js`, `view-cache.js` and `quality.js` in a scratch directory. Build the reader, then create an 18-page PDF backing by concatenating six copies of `samples/Examen wuolah.pdf` with `pdfunite`. Use the same backing and WebAssembly build for each run.

```sh
node tools/make_heavy_note.mjs /tmp/dense.nfedit --pages 18 --strokes 1400 --pdf /tmp/backing.pdf
node tools/page_loading_bench.mjs /tmp/dense.nfedit --baseline /tmp/page-baseline --cpu 4 --runs 3
node tools/page_loading_bench.mjs /tmp/dense.nfedit --cpu 4 --stall-worker
```

The benchmark runs the file picker, moderate scrolling, page-number jumps, a recent-page revisit, and a synthetic fling. It waits for the ink SVG and an actual decoded PDF image or populated canvas. A separate cache check holds the ink response after simulating eviction of the live page while keeping its raster cached. The fault run suppresses one PDF worker response and waits for the visible page to recover.

On the M1 Max under Headless Chromium 158 with 4× CPU throttling and 2× device scale, the test used 1,400 strokes and roughly 1.25 million SVG characters per page. These are medians from three alternating baseline and candidate runs. The jump row combines five jumps per run.

| Workload | Before | After |
|---|---:|---:|
| File-picker open to first page ready | 1,217 ms | 1,130 ms |
| Jump to ink | 49 ms | 16 ms |
| Jump to ink and PDF paper | 1,335 ms | 566 ms |
| Revisit to ink and PDF paper | 645 ms | 5.3 ms |
| Fling landing to ink and PDF paper | 1,400 ms | 433 ms |
| Worst frame in the fling | 217 ms | 117 ms |

The revisit reused the same SVG node in all three candidate runs. With the ink response deliberately held, the cached PDF paper showed in a median of **15.3 ms**, compared with **16.7 ms** between idle animation frames in the same browser. Direct cache reuse is already within that frame interval. Both builds showed paper throughout the moderate scroll. The extreme fling still passed unrendered intermediate pages. The separate injected-stall run recovered through the fallback renderer in **1.37 s** from the jump. These are headless browser measurements. Physical iPad and installed-app behavior remain unverified.

#### Recovering a blank PDF page with a visible thumbnail

The running Linux app showed a white page 5 in *EsquemasAlgoritmicos_ProgramacionDinamica* while the thumbnails for pages 5 and 6 still showed the PDF. The original raster state could not be captured before the window closed. In a separate AppImage 2.1.69 session with that PDF, forcing the canvases for pages 5 and 6 to lose their backing size reproduced the symptom. Each page still had its SVG and remained blank after 1.5 seconds.

The reader now checks the actual mounted raster when it returns to view. It discards cached canvases whose dimensions no longer match their backing size. A canvas that loses its backing while mounted, or emits a context loss event, is replaced with an encoded PDF image. The other page layers stay mounted.

In Chromium at 2× device scale, forced size loss on page 5 recovered visible PDF pixels in **424 ms**. An injected context loss event on page 6 recovered in **332 ms**. The test samples the replacement pixels and requires an image with PDF content. These tests cover raster loss and recovery. The event that triggered the original blank page remains unknown. [Recovery test](../tools/pdf_raster_recovery_e2e.mjs)

The foreground PDF queue now takes the active page first, then other visible pages, then preloads and zoom details. Priority tracks the page number in the reader, and raster reuse still uses the PDF resource, its source page and placement, and the requested raster settings. If the reader has no usable raster, it can reuse the current thumbnail from the page list for that page. The thumbnail already contains ink, so the reader shows it as a single preview and removes it when the real raster is ready.

With the replacement raster held in the same Chromium test, the sidebar thumbnail appeared in **13 ms** for both pages. After the test released the raster, the total time from loss to the full PDF was **346 ms** on page 5 and **345 ms** on page 6. The test verifies that the preview uses the same image as the sidebar and disappears once the full PDF has rendered.

## What keeps it light

- **Far pages are placeholders.** Outside the nearby band and the bounded recent-page list, the page keeps its size and drops mounted ink, selectable text and search highlights. The PDF raster can still be reused from its cache. Before 1.1.12 the text and search layers stayed referenced, about 520 elements per PDF page. A 193-page PDF held more than 100,000 nodes and about 1 GB after one scroll through.
- **The PDF under the ink.** pdf.js draws the page into a canvas, which is then shown in one of two ways (`pdf-background.js`):
  - **Pages with little ink** show the canvas itself, as a still bitmap (`bitmaprenderer`). Its memory goes the moment the page leaves the view.
  - **Pages with more than 100 ink elements** show a PNG inside the page's SVG. A canvas is a compositing layer of its own, and while a stroke is drawn over it Chromium checks every ink element against that layer each frame: about 10 ms a frame with a few hundred strokes, against 2 ms for a picture. The PNG is encoded in a worker (`raster-encoder.js`); `toDataURL` on the main thread took 60–100 ms per page.

  - **Rasters larger than 4096 px a side (or 16 MP)**, as on a page zoomed in, are also a PNG, whatever the ink. A canvas reaches the screen as one GPU texture, and many Android tablets (Xiaomi Pad 5) take none that large: the canvas was not drawn at all. A picture is drawn in tiles.

  Either way, the raster cache favors pages near the active page and enforces the configured page limit and a 96 MiB decoded-pixel budget. One raster can occupy the cache by itself. When the page list is rebuilt, the old page elements release their display rasters and the new pages can use the cached ones.
- **Rasters as large as the screen needs.** The quality setting's scale is for a 2× screen. A 1× screen gets half as many pixels per side (Balanced 2× becomes 1×), never fewer than it shows. Moving the window to another screen, or changing the browser zoom, draws the PDF again.
- **Thumbnails** are drawn when they come into view in the pages panel, and again only when their own page changes, once the pen pauses. Before 1.1.12, every page scrolled past drew its thumbnail, and after any edit every page drew it again. The thumbnails' small PDF images are kept least-recently-used, so the page being written on keeps its own.
- **Search words** read while scrolling are saved once scrolling settles. They used to be written for every page shown, each write copying every page read so far.
- **Text layers** are reused when a stroke redraws a page, instead of hundreds of text elements made again for every stroke.
- **No identity filter**: at 100 % contrast and brightness, pages have no CSS filter (it made each page a filtered layer).

## Results

A 1× screen, on a 4-core cloud container running Chromium headless with software rendering. "Before" is 1.1.11 (medians of 3 runs), "after" is 1.1.12 (one run of the final code).

**Practice book (vol. 1).noteful** (193 pages)

| | Before | After | Change |
|---|---:|---:|---:|
| Memory, peak while scrolling every page | 1183 MB | 414 MB | -65 % |
| Memory after scrolling | 1050 MB | 309 MB | -71 % |
| Memory once the browser drops its caches | 584 MB | 268 MB | -54 % |
| Memory after drawing 20 strokes | 615 MB | 166 MB | -73 % |
| Time to scroll every page (PDF drawn) | 38.3 s | 13.0 s | -66 % |
| Main-thread work while scrolling | 32.5 s | 9.6 s | -71 % |
| Work left over after scrolling (3 s) | 2.2 s | 73 ms | -97 % |
| Main-thread work for 20 strokes | 5.6 s | 2.6 s | -53 % |

**Examen wuolah.noteful** (3 pages)

| | Before | After | Change |
|---|---:|---:|---:|
| Memory, peak while scrolling every page | 146 MB | 120 MB | -17 % |
| Memory after scrolling | 126 MB | 109 MB | -14 % |
| Memory once the browser drops its caches | 85 MB | 92 MB | +8 % |
| Memory after drawing 20 strokes | 100 MB | 103 MB | +3 % |
| Time to scroll every page (PDF drawn) | 324 ms | 250 ms | -23 % |
| Main-thread work while scrolling | 292 ms | 231 ms | -21 % |
| Work left over after scrolling (3 s) | 160 ms | 108 ms | -33 % |
| Main-thread work for 20 strokes | 2.5 s | 2.2 s | -12 % |

Long notes gain the most: memory and work there grew with the pages visited, and now stay flat. A short note was already small. On a 2× screen, the PDF raster sizes are as before, so the memory saved on a long PDF comes from the other changes.

### Menus, tools and dialogs (1.2.31)

Opening a dialog makes the rest of the window inert, and Chrome restyles every element under an inert one. Most of the window's elements were the page list's cards (about 19 per page; 3,700 for this note), so every dialog paid for every card. The cards out of sight now skip their styling and layout (`content-visibility: auto`), which also helps anything else that restyles the whole window. The root's `--modal-top` is set only when it changes, since setting it restyled everything too. The prefab picker draws its large preview after the frame that shows it, and the command palette (Go to page too) no longer measures the window to scroll a list that is already at its top.

`tools/ui_latency_bench.mjs`, 4× CPU throttling, medians of 5 runs, milliseconds from the tap to the painted answer:

| | 1.2.30 | 1.2.31 | Change |
|---|---:|---:|---:|
| Command palette | 224 | 94 | -58 % |
| Lag log | 219 | 91 | -58 % |
| Go to page | 211 | 105 | -50 % |
| Insert prefab | 208 | 124 | -40 % |
| Import, export and share | 202 | 116 | -43 % |
| Display quality | 165 | 90 | -45 % |
| Ask AI panel | 157 | 61 | -61 % |
| Find | 138 | 59 | -57 % |
| Home | 110 | 72 | -35 % |
| Tool buttons (9 tools, median of medians) | 78 | 58 | -26 % |
| Menus (File to Help) | 27 to 40 | 33 to 45 | noise |

At full CPU speed the times are about a quarter of these: dialogs go from 40 to 55 ms to 15 to 30 ms. Menus, a colour tap (25 ms) and the right-click menu (about 60 ms) were already within a few frames.

## Euro-Office editor frame rate (1.2.93)

Euro-Office's Word, Slides and Visio editors (sdkjs) draw from `AscCommon.PaintMessageLoop`. On desktop it runs on `requestAnimationFrame` but only paints when 40 ms have passed since the last paint (`isUseInterval`; the mobile editor turns it off), so scrolling, zoom and the caret ran at 20 frames a second on a 60 Hz screen and about 24 on 120 Hz, while the toolbar, being plain DOM, felt quick. The desktop preload (`officePaintHook` in `apps/desktop/preload.cjs`) runs in the DocumentServer's frames before the editor's scripts and makes `isUseInterval` false for one second after each wheel, key, pointer press, drag or touch move, then true again. `nodeIntegrationInSubFrames` lets the preload reach those frames; sub-frames get no bridge (`office-paint.test.mjs`). The editor's bundle keeps property names (sdkjs `build/webpack.sdk.factory.mjs`, `mangle: false`), so the hook finds them by name.

Measured with sdkjs 9.3.8's own `WorkEvents.js` in an iframe of an Electron 44 window (xvfb, 60 Hz): idle 20 paints a second before and after; while scrolling 20 before, 59 after. Spreadsheets paint synchronously on scroll and were not capped.

## Not measured here

- Safari (iPad, iPhone): not available in this container. WebKit renders, composites and caches pictures differently; the changes keep to standard APIs and fall back where one is missing (`OffscreenCanvas`, `createImageBitmap`, `bitmaprenderer`).
- GPU rendering: devices with a GPU composite and keep decoded pictures on the GPU, so absolute numbers differ.
- Switching tabs in the desktop app: each tab is its own web view, shown and hidden by Electron, which this container cannot run with a display.
