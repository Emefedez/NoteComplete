# NoteComplete rendering and touch responsiveness

Investigation on 8 December 2026, using the NoteComplete 2.1.61 Linux AppImage and the published 2.1.61 iPad IPA.

## Linux live ink artifacts

On the Asahi Linux desktop running Hyprland 0.57.2, the drawing artifact appeared while a stroke was in progress and disappeared on release. Drawing at the same zoom with **View → Display quality → Fast 2D canvas live ink** disabled also removed the artifact. That comparison isolates the live 2D canvas preview. Both preview modes use the same stroke data when the gesture is committed.

The installed AppImage already contains the 2.1.61 change that clips the live canvas to the viewport plus a margin, limits each side to 4,096 pixels, and caps the total area at 8 million pixels. The backing buffer is cleared when the stroke ends and released after an idle period. A test fixture shows why the cap matters. At high zoom on a 2× display, a full-page backing buffer can reach 12,000 × 16,800 pixels, or about **806 MB** for one RGBA buffer. The capped buffer is at most **32 MB**. These figures describe the raw pixel storage for one buffer. Actual process and graphics memory depend on copies, tiling, and compositor behavior. [Canvas layout and limits](../apps/reader/live-ink.js) · [Layout test](../apps/reader/live-ink.test.mjs) · [Stroke preview and commit](../apps/reader/app.js)

Keeping **Fast 2D canvas live ink** off uses the SVG preview and avoids the observed artifact. The remaining rendering fault could be in canvas rasterization or composition. The comparison does not locate it within Electron, Mesa, or Hyprland, and there is no device-level frame-time comparison for the two preview modes yet.

## iPad stalls and PDF loading

A 6 December Safari 27.2 lag log at 834 × 1,210 CSS pixels and 2× device scale recorded six stalls over 100 ms. The logger reported a median of 299 ms and a maximum of 547 ms. One freeze was marked as occurring during writing and lasted 133 ms. Near document opening, the engine logged 169 ms to open the document, 284 ms in its PDF operation, and 285 ms for the enclosing view operation. The PDF and view timings overlap. The freeze events reported zero tracked canvases. This short trace points to page-opening and PDF work as separate profiling targets from the desktop live canvas, and it gives no before-and-after measurement for 2.1.61. [Lag logger](../apps/reader/lag-log.js) · [Earlier performance measurements](PERFORMANCE.md)

The installed app also reported **Setting up fake worker failed: “Importing a module script failed.”** The released IPA contains PDF.js 6.3.289 and its matching worker. The worker from the update site matches the bundled bytes and was served with a JavaScript content type. WebKit uses that error text when loading a module resource fails. The iPad's local response was unavailable for inspection, so the exact failure inside the app is unresolved. A fresh launch retries PDF.js initialization. Comparing the same page in the IPA and the hosted reader helps isolate the app's local delivery path if the error recurs. [PDF loader](../apps/reader/pdf-background.js) · [iOS loopback server](../apps/mobile/modules/reader-server/ios/ReaderServerModule.swift) · [WebKit module loader](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/bindings/js/ScriptModuleLoader.cpp)

## Buttons that stay grey after a tap

Touch browsers can keep an element matched by `:hover` after the finger lifts. The native reader applied a late rule that forced hovered buttons and disclosure controls to have a transparent background and no shadow. That could hide the normal fill or selection indicator. Several component styles also applied mouse hover colors to touch input.

The fix removes the blanket reset and limits the affected hover effects to a fine pointer that supports hover. Touch controls return to their resting style after release. The styles for a selected tool, a pressed toggle, an open menu, a disabled control, and keyboard focus continue to come from their existing selectors. The change is in the reader stylesheets and applies to the bundled reader and the browser version. [Shared reader styles](../apps/reader/style.css)

With touch emulation, WebKit changed the old Apply button's fill to transparent after tapping. Chromium kept its hover tint. With the new stylesheet, both engines kept the expected fill after release for dialog actions, the selected quality preset, and a toolbar control. The disclosure menu still opened, disabled controls stayed dimmed, and desktop mouse hover and keyboard focus worked in both engines. These checks ran in desktop browser engines with input emulation.

## Measuring the next rendering change

Use the same notebook, page, zoom, display scale, and input device for paired runs with fast canvas ink on and off. Record a short sequence of identical strokes and note any artifacts during contact. Capture frame timing during the stroke and latency from release to the committed stroke. Measure page opening separately from drawing on a page that is already visible. The canvas size calculation above and the older lag log provide context for those runs. A measured speedup requires new paired device runs.

## Reader changes in 2.1.62

At fit width, the reader previously rendered a lower-resolution PDF page during scrolling and rendered visible detail again after scrolling settled. The six-page Universidad de Vigo operating systems exam reproduced this at 834 × 1,210 CSS pixels and 2× device scale. The reader now uses a consistent base raster size and retains more recent small rasters within a decoded pixel budget. In headless Chromium and WebKit, the supplied PDF needed six base rasters on the first pass and zero more when revisiting pages at fit width. Zoomed pages still rendered detail for the visible area. [Page rendering](../apps/reader/app.js) · [PDF raster cache](../apps/reader/pdf-background.js)

Overlapping page requests from preloading and the visible reader now share one worker read. An edit invalidates the pending read for the affected page. A failed PDF resource open also clears its cached request so a later request can retry. The iPad's module-load error and the Linux live-ink artifact still need verification on the affected devices. [Page view cache](../apps/reader/view-cache.js) · [PDF resource loading](../apps/reader/pdf-background.js)

Headless Chromium and WebKit both displayed and committed a stroke at 320% zoom with the canvas and SVG previews. At 2× device scale the live canvas measured 1,633 × 2,719 pixels during the stroke. Chromium used simulated pen input and WebKit used simulated mouse input.
