## What's new in 2.2.48

- **Reload Scratchpad conversations from Ask AI clock menu:** Conversations saved to the current document's Scratchpad now appear in the Ask AI **clock (`🕒`)** history dropdown with a `Scratchpad` badge, so you can reload, continue, or delete them directly from Ask AI.

## What's new in 2.2.47

- **Reload current page:** Added a **Reload current page** button in the document page bar (and Command Palette) that invalidates and re-renders only the active page without restarting or reloading NoteComplete.
- **Ask AI conversation history & new chat:** Added a **clock (`🕒`)** history button next to **`+`** (New conversation) in the Ask AI top bar to browse, resume, delete, or clear previous AI conversations (auto-saved locally).

## What's new in 2.2.46

- **Automatic iCloud tile-seam healing (`healHorizontalTileSeams`):** Detects and smoothly interpolates 1–3 px horizontal blank tile seams that iCloud web leaves in `FallbackImage` rasters before upscaling or tracing.
- **Polished Apple Notes Vector Studio GUI with live preview:** Added a live filter preview canvas alongside **Upscale filter (`Pixelated ↔ Smooth`)** and **Stroke thickness (`0.60×–1.60×`)** sliders for all vector modes (`Vector` and `PDF + Vector`).

## What's new in 2.2.45

- **Smart page breaks toggle:** Added a **Smart page breaks (avoid cutting equations)** checkbox (enabled by default) in the Apple Notes import dialog so you can toggle whitespace-aware pagination on or off.

## What's new in 2.2.44

- **Smart whitespace-aware pagination for Apple Notes Hybrid PDFs:** Tall continuous drawings now split cleanly at horizontal whitespace gaps (`findSmartPageBreaks`) instead of cutting through equations or handwritten lines, and trailing empty canvas space is trimmed automatically.

## What's new in 2.2.43

- **3-tab Apple Notes import picker with visual previews (`PDF`, `Vector`, `PDF + Vector`):** Pick your container (`.nfedit`, `.pdf`, or `.md`) and choose between **PDF**, **⚠ Vector**, and **⚠ PDF + Vector** (Hybrid 100, default) with mini visual previews right in the import dialog.
- **Vector type selector & Hybrid 100 PDF export:** On **Vector** and **PDF + Vector**, choose **Default (v8 — sharpened)**, **Legacy: v7**, or **Legacy: v6 (overlay)** plus **Thin strokes**; **PDF + Vector** also exports Hybrid 100 directly to `.pdf` (crisp light-mode PDF base + traced vector strokes on top) for sharper PDFs than raster-only export.

## What's new in 2.2.42

- **Improved v8 default Apple Notes tracer + Legacy dropdown:** New default `v8` tracer applies a 3×3 sharpening pre-pass and loop-preserving neutral-ink threshold (`dist >= 112`) so small digits (`8`, `6`, `4`, `e`, `a`) and printed headings stay open and legible instead of fusing into blobs, plus a compact **Tracer** dropdown in the experimental vector panel to switch to **Legacy: v6** or **Legacy: v7** anytime.

## What's new in 2.2.41

- **Matched light-mode PDF colors & higher resolution:** `enhancePrintPixels` (`normalizeLight`) now maps dark-mode Apple Notes ink using the exact same non-inverted HSL light-mode palette as vector tracing, and `fitAttachmentPages` allows up to 4.5× high-resolution upscaling (25 MP cap) for crisp PDF pages.
- **Fuller default traced strokes + thin option:** Default vector tracing uses a 1.15× ink-body boost with tighter curve fidelity (`simplifyEps = 0.45`) to match PDF handwriting thickness, while keeping the finer `0.95×` stroke style available via the new **Thin traced strokes** checkbox under experimental Apple Notes vector import.

## What's new in 2.2.40

- **Full-res Apple Notes capture for PDF, `.nfedit`, and vector tracing:** Force `devicePixelRatio >= 2` and prefer higher-resolution `fallbackImage` / `previews` in `apple-notes-link.js` so iCloud serves Retina light-mode drawings even on 100%-DPI Windows screens.
- **Accurate vector stroke thickness:** Use exact Chamfer stroke diameter (`2 * dt - 1`) in `traceRasterToStrokes` so thin printed/handwritten strokes stay thin and bold strokes keep their true weight.

## What's new in 2.2.39

- **Apple Notes raster-to-vector stroke tracing:** `⚠ Editable strokes (.nfedit) — Experimental` now traces iCloud web PNG drawings into real editable, color-separated `.nfedit` strokes (2× sub-pixel centerline thinning, distance-transform widths, Chaikin smoothing, and clean single-pass yellow highlighter boxes) when PencilKit binary data isn't available.
- **Crisp light-mode Apple Notes PDFs:** Force `prefers-color-scheme: light` across all frames (including the `notes3` iframe) in `apple-notes-link.js`, and automatically normalize dark-mode Apple Notes drawings to crisp white paper with vivid ink and zero halos in `markdown-pdf.js`.

## What's new in 2.2.38

- **Single updater folder:** Windows/macOS installer downloads now always reuse `Downloads/NoteComplete-update/` (replacing the previous installer and cleaning up legacy `NoteComplete-update-XXXXXX` folders instead of creating duplicate copies).
- **Apple Notes `.nfedit` validation:** Validate `%PDF-` header and single-attachment guard before short-circuiting with `FallbackPDF`, plus added a real `noteful-core` Rust round-trip test verifying both PDF-backed and vector-stroke `.nfedit` archives.

## What's new in 2.2.37

- Fixed `UNITS_PER_POINT is not defined` error when importing Apple Notes as `.nfedit` (missing `UNITS_PER_POINT` import in `apps/reader/app.js`).

## What's new in 2.2.36

- Improved Windows R detection in `r-bridge.js` (`RSCRIPT_PATH`, `R_HOME`, `Program Files\R\R-*\bin\x64`, `%LOCALAPPDATA%\Programs\R`, and Scoop, sorted newest R version first).

## What's new in 2.2.35

- **Text box formatting controls:** Added line spacing (`Line: Auto` / `0.9×`–`2.0×`), truncate (`…`), fit-to-box (`Fit`), and apply-LaTeX-to-formulas (`TeX`, plus `\(...\)` / `\[...\]` support) to the text box format toolbar.
- **Side notes live Markdown preview:** Added a `Split` mode alongside `Preview` in the side Notes panel with live debounced Markdown rendering and saved view mode preference.

## What's new in 2.2.34

- **Apple Notes → `.nfedit` imports:** Added both standard `NoteComplete project (.nfedit)` (using light-mode drawings / `FallbackPDF`) and `⚠ Editable strokes (.nfedit) — Experimental` (PencilKit/PaperKit vector stroke reconstruction from iCloud & `NoteStore.sqlite`, styled with a warning icon and yellow tint when selected, with automatic clean-page fallback).
- **Desktop fast partial upgrades (Windows, macOS, Linux):** Added `boot.js` and `desktop-update.js` plus `desktop-update.json` publishing so desktop apps can fast-patch both `apps/reader/` and `apps/desktop/*.js` + `agent-runtime/` on reload without downloading a full reinstaller whenever the Electron/Rust native shell hasn't changed.

## What's new in 2.2.33

- Improved Apple Notes PDF import quality: force light-mode rendering (`prefers-color-scheme: light`) in the iCloud import window so iCloud serves untouched light-mode drawings instead of washed-out dark-mode conversions, and replaced the halo-prone unsharp mask in PDF image upscaling with overshoot-clamped luminance sharpening (up to 3× / 300 DPI) with chroma preservation.

## What's new in 2.2.32

- Automatically fall back to the first available Antigravity model (and cache it for the session) when Antigravity runs with "Tool default" and fails with `plan model not specified`.

## What's new in 2.2.31

- Fixed Antigravity Ask AI failing with "Antigravity returned no answer" on Windows (especially on follow-up questions) by allowing `mcp(notecomplete/*)` in headless session settings, offloading oversized prompts to `prompt.md` to avoid Windows command-line limits, falling back to streamed response deltas when `result.response` is empty, and surfacing permission/stderr diagnostics.

## What's new in 2.2.30

- Unified page resize & writing room right-click menu item with Size…/Writing room… bar controls and upgraded customizable page menu window with drag-to-reorder & page actions

## What's new in 2.2.29

- **Typst Recent previews & Draw Over polish:** Compile only page 1 (`--pages 1`) without cancelling concurrent Recent covers, debounce & deduplicate live Typst cover updates, and fix in-place PDF background recompile (`doc.pages` count, `action()` dispatch, re-entrancy guard, and `.nfedit` path isolation)

## What's new in 2.2.28

- **Typst Recent previews & Draw Over:** `.typ` files now show compiled page-1 preview thumbnails in Recent (via `--pages 1` + debounced cover updates), keep **Export PDF** available everywhere, and add **Draw over** to render `.typ` as a PDF inside an editable `.nfedit` with embedded Typst source so you can jump back via **Typst** in the top bar, re-edit, and update the PDF background in-place without losing ink
- **Compact fullscreen window headers:** Fullscreened floating windows shrink their title bar to a slim `26px` strip
- **WebR CSP fix:** Allow `https://webr.r-wasm.org` in `script-src` and `worker-src` so in-browser WebR loads cleanly
- **Docs & README cleanup:** Streamlined `README.md` with radial Quick Menu (`Shift+S`) screenshot and Ko-fi badge, and removed stale planning docs

## What's new in 2.2.27

- Keep the top tab and command bar (`#commandBar`) visible and clickable when a floating window is fullscreened so you can switch between workspaces and documents without resizing

## What's new in 2.2.26

- Make the floating window two-arrow fullscreen button expand edge-to-edge over the entire viewport (including UML/prefab dialogs and window resize) with restore back to prior size
- Retry transient Apple GSA HTTP 503 errors and auto-relogin expired `plumesign` sessions (`Developer API error 1100`) during wireless iPad sync

## What's new in 2.2.25

- Move floating window fill-viewport icon to the left of other window controls and publish updated installers

## What's new in 2.2.24

- Add Repeat loop & Play-in-doc looping animation toggles for Algorithm/Tree & Chinese Stroke Order prefabs, live viewport-aware looping playback in Markdown preview, and lazy WebR (WebAssembly) in-browser R execution backup for Web & Mobile

## What's new in 2.2.23

- Add diagonal fill-viewport toggle button to every floating window header (fills workspace between global menu and bottom controls) and increase default workspace dialog sizes for Process states, Charts, R Math, and Prefab picker

## What's new in 2.2.22

- Fix oversized header SVG icon in Insert Prefab floating dialog, stop inset:0 from stretching compact floating dialogs like Page size, and include centered default floating dialog spawn in installers

## What's new in 2.2.21

- Fix compact floating dialog heights (fit-content) & rounded corners + comfortable workspace defaults, restore all-8-edges page resize handles (top/left expand margins), fix zoom-skewed panel-resize/collapse-tab bars & CPU timeline/chart cursor alignment, dark prefab preview backgrounds, drag-and-drop prefab card reordering, vertically resizable R code box + preset parameter suggestions, and Repeat toggle in stepPlayer

## What's new in 2.2.20

- Fix multi-choice .ncstudy quiz checkbox alignment (uniform 16px CSS checkboxes instead of mismatched emoji/square) and add collapsible dropdown arrows + drag/up-down reordering to the Insert Prefab category list

## What's new in 2.2.19

- R Plot & Boxplot Comparison UI overhaul (arbitrary N groups with per-group color pickers, R Commander Studio-inspired Setup/Sliders/R Code tabs, live R syntax highlighting), README update, and centered <p><code> Markdown badge rendering fix

## What's new in 2.2.18

- Wave 3 Navigation & Reading Anchors: colored edge bookmarks, O(1) virtualized minimap, hold/keyboard link preview with pinned comparison, Focus lens & Pencil spotlight with exact viewport restore, and revisioned multi-device reading anchors

## What's new in 2.2.17

- Strip embedded prefab JSON/base64/data-URI noise from file content search (preserving readable prefab titles) and support Fast Search OCR entries in cross-file search
