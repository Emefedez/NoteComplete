## What's new in 2.2.10

- Extended Print Styles: 6 built-in presets, Markdown section-level style overrides, PDF export style preservation, and validated defineTheme/importStyle/exportStyle JSON themes

## What's new in 2.2.9

- Reading Views: continuous stream, repeated header/footer suppression, cumulative slide-build grouping, pinned long-code actions, and reviewable reading-order/spacing/hyphenation repair

## What's new in 2.2.8

- Writing Room reversible page margins, crop boxes, split-at-whitespace vertical gaps, and marginal-ink-preserving batch smart crop

## What's new in 2.2.7

- Compact 10-stave musical staff paper template (Staff Compact) with SVG preview and vector PDF generation

## What's new in 2.2.6

- Toggleable lightweight Fast Search OCR (low-DPI, single-pass, idle-yielding, activity-pausing) in Find bar and OCR dialog

## What's new in 2.2.5

- Reworked Grab Copy Text workbench with editable preview, selection-aware copy, on-demand preprocessed region OCR, and CJK-aware line joining

## What's new in 2.2.4

- Grabbing Pinyin and detecting associated Hanzi/Kanji styled text with multi-script OCR, spatial pairing, candidate pills, and ruby/HTML copy

## What's new in 2.2.3

- Mobile & touch PDF text selection parity with draggable handles, Copy/Select-all toolbar actions, and actionable PDF selections (fixes #138)

## What's new in 2.2.2

- Typst split editor (`.typ`): open and edit Typst documents with live compiled SVG page preview (preserving sibling images/assets), clickable compiler error and font-warning diagnostics, bidirectional source ↔ preview jump, and 1-click PDF export.
- Engineering prefabs now include upgraded interactive Digital Circuit and Timing Diagram editors alongside the wide Cheat Sheet dialog.

## What's new in 2.2.1

- Actionable PDF & text selections: highlighting code, equations, tables, exercises, definitions, or citations shows compact contextual actions (Copy code/LaTeX/CSV, safe local math evaluation, Plot, Open as Table, Flashcard, Hint/Solve/Similar, and citation links).
- Engineering prefab pack (`Shift+X`): added interactive **Digital Circuit** (gates, switches, live HIGH/LOW wire propagation, cycle detection) and **Timing Diagram** (WaveDrom-style clocks, buses, hatched unknowns, and cycle markers) prefabs with tabbed editors and crisp static SVG print output.
- Markdown viewer now renders raw HTML `<img>` tags (including centered `<p align="center"><img ...></p>` and local `.svg`/`.png` files) safely through Markdown image resolution.
- Apple iPad Sync now auto-starts local `anisette-v3-server` on demand (avoiding public Anisette 503s from Apple `GsService2`), stops it cleanly on idle/exit, and restores the **Start / Stop AltServer** button in the dialog.

## What's new in 2.2.0

- PDF compatibility mode now polyfills `Promise.withResolvers` and other older-WebView APIs in both the main thread and PDF workers (loaded only on affected devices, with zero overhead on modern browsers).
- Ask for a quiz to get an interactive .ncstudy file with feedback and saved progress. The original notebook stays unchanged.
- MCP edit sessions let you preview, reject, apply, undo, redo and transfer proposed Markdown edits for one document at a time.
- Choose Study → Ask AI instructions to reuse a personality, add notebook preferences or preview what accompanies your question.
- MCP can stage PNG and JPEG files, resume chunked uploads, list image IDs and reuse a single embedded copy across Markdown sections.
- Combine Default and Cheat Sheet typography, spacing, headings and columns in Print preview → Styles. Save named combinations on this device for Markdown PDF export.
- MCP clients can discover tool guides, formats, prefab modules and renderer support on demand with get_capabilities. The default tool list is smaller.
- Open Mastery in saved study resources to set notebook and quiz ratings, or use scores from answered quizzes and entered paper-test totals.
- Code copy tabs sit outside Markdown, cheat sheet and print preview blocks. PDF output keeps the code and omits the controls.

## What's new in 2.1.95

- PDFs now open in compatibility mode automatically on devices missing JavaScript Iterator support. You can also enable it in setup or Display quality.
- Noteful exports reuse matching blank paper templates and preserve the order of inserted pages. Re-exporting older NoteComplete files also restores missing white paper backgrounds on inserted pages.

## What's new in 2.1.94

- Windows starts Euro-Office faster by sharing WSL checks and starting local services in parallel. Office still starts only when requested.
- The loading panel shows elapsed time and what is happening. When you open Markdown in Euro-Office, it explains why you see an ODT file and how the Word copy is saved.

## What's new in 2.1.93

- Windows detects localized WSL distributions and reports failed checks. Euro-Office imports now preserve WSL's shared memory mount and reuse verified downloads after failed imports.
- Windows setup detects native harness executables, including those installed through npm, and recognizes Codex's Windows MCP paths.

## What's new in 2.1.91

- Saving an untitled Markdown, text, HTML, diagram, or note file now binds the open document to the saved file immediately—updating the title bar, tab name, Recent entry, and allowing subsequent Ctrl+S saves to overwrite in place.

## What's new in 2.1.90

- Fixed the toolbar Text hover flyout so Font/Size submenus stay open while hovering and formatting toggles update default text style even when no text box is open.
- Collapsed Chinese character right-click actions on pages and images into a compact `Chinese` submenu instead of expanding the entire context menu.
- Bundled the 20 missing Noto Sans SC radical glyphs and fixed CJK font fallback so radicals in "Compose from radicals" no longer render as squares, and added instant pinyin + meaning hover previews on composed characters.

## What's new in 2.1.89

- Live Math page-wide evaluation in Math Text Boxes, `live-math` prefab sheets, parameterized function graph sliders with roots/extrema/shaded definite integrals, and cached KaTeX rendering.
- Hover-Flick Quick Menu support, karaoke active-stroke highlighting during audio playback, centralized `BitmapBudget` PDF raster caching, and FSRS-6 spaced repetition scheduling for flashcards.
- Clickable `[[wikilinks]]` in Markdown, backlinks/local graph modules, and native importers for Xournal++ (`.xopp`), MobiXournal (`.mobix`/`.pmobix`), and InkStead (`.inkj`).
- Fixed web/staged reader bundling for `links/`, `study/`, and `sync/` ES modules in `precache.json`.

## What's new in 2.1.88

- View and Display quality use two columns on wider screens.
- The reading preview follows the current theme, and page arrows stay visible on narrow panels.

## What's new in 2.1.87

- Optional WebP mode in the setup wizard and Display quality may improve stability under memory pressure. It is off by default because pages can open more slowly.
- Selecting Sharp now enables fast 2D ink. Ultra keeps vector ink.

## What's new in 2.1.86

- Recents opens the saved page directly and preserves your place when the window changes size.
- Large PDF pages appear faster on high-resolution desktop displays.
- The Pages panel shows actions with each visible thumbnail without waiting for a hover.

## What's new in 2.1.85

- Desktop opens local notes faster by reusing a ready tab and avoiding redundant file copies.
- Search ignores accents and tolerates a typo in longer words by default. Use the ≈ button to turn fuzzy search off or back on.
- Exporting a Markdown document to PDF uses the original filename, including from print preview.

## What's new in 2.1.84

- Hover over a file in Recents or cloud storage to see its full name. Clipped titles scroll in both grid and list views.

## What's new in 2.1.83

- Ctrl+R (Cmd+R on Mac) reloads the active document in its tab, keeps your reading position and asks before discarding unsaved edits. Ctrl+Shift+R still force reloads the desktop app.

## What's new in 2.1.82

- In a Markdown table, open Highlight to colour a cell, row or column. Bold colour names like **Azul**, **red** and **VERDE** tint cells automatically. Choose Reset to automatic to remove a manual tint.
- Shift+T frees the whole tool row. In short landscape windows, use the page button in the menu bar to bring back navigation. Choose View → Focus mode for a full-page view and tap the floating menu button to return.
- View → Workspace presets switches between reading, handwriting, study notes and split Markdown editing where available.
- Select a passage to translate it or draft an AI request for a summary, flashcards or a diagram. Review the draft before sending.
- High-quality OCR retries uncertain words with contrast and skew correction. Open Recognize text → Review page to check words against the page and correct searchable text.
- The last setup screen and Help menu now include an optional Ko-fi link.

## What's new in 2.1.81

- Grab opens Chinese characters below the toolbar by default. Shift-click the brush to open them above.
- Save AI-generated Chinese answer templates on this device and reuse them without another AI request.
- Edit or paste text in Translate, then press Enter to translate it. Shift+Enter adds a new line.

## What's new in 2.1.80

- Drag the Cómo responder window beside a Chinese exercise and keep using the page. Resize it or put it away without losing the answer you are practising.

## What's new in 2.1.79

- Choose Cómo responder to practise Chinese questions with 25 workbook examples and editable answers. Unmatched questions can generate a new pattern using your AI provider.
- The Grab toolbar stays in place. Open its Chinese panel above or below the selection, with tone-coloured pinyin and shortcuts for lookup, translation and stroke order.
- Highlight Chinese text or right-click characters for study tools. Copy the original, the translation or a selected passage from the translation window.

## What's new in 2.1.78

- Open Samsung Notes (.sdocx) files with strokes, highlighter marks and tables.
- Press G and drag over Chinese text in a scanned PDF to see pinyin. Select characters to look up meanings, play stroke order or listen. Use Pages → Pick Chinese text & pinyin to scan the current page.
- Draw a character or combine radicals to build words in text boxes and Markdown. Search for radicals in English or Spanish.

## What's new in 2.1.77

- The reader retries interrupted startup downloads on iPad reload. Desktop opens faster and still keeps a blank tab ready.
- Notes open at fit width even after zooming another document. Closing a note releases thumbnail and image caches.
- Textual Analysis uses the editor theme for its color picker. Large VPP diagrams can be edited from preview and applied without losing changes.

## What's new in 2.1.76

- Add a linked candidate table or class summary from the context menu of a textual analysis in Markdown. Saving the analysis updates the linked rows while retaining handwritten notes in the table.
- Android now uses an adaptive launcher icon with extra room for circular masks and a monochrome layer for themed icons.
- Desktop packages now include the runtime needed to open and start the local Wi-Fi sync bridge.

## What's new in 2.1.75

- UML package tabs expand for long titles. Parallel activity branches connect directly to fork and join bars when the actions are aligned.
- The Markdown prefab skill includes a layout checker for overlapping labels, lines through text and connector crossings in UML diagrams.

## What's new in 2.1.74

- Battery saver now defaults to on for supported iPads. It pauses high-refresh display updates on still screens and wakes on touch. Existing preferences are respected.
- Paused audio controls stop redrawing. Background tabs, Office menus, live AI output and collaboration sessions also do less work when idle.

## What's new in 2.1.73

- Returning to a tab or recovering a lost canvas can restore the full-resolution PDF page directly from a lossless snapshot. Each tab keeps at most one compressed snapshot up to 4 MiB.

## What's new in 2.1.72

- Fixed missing handwriting on Noteful pages containing strokes with pixel-eraser outlines.
- Visible PDF pages retry interrupted renders when you switch documents.
- Tap or hold a Chinese character in a Markdown preview to select nearby characters for lookup or stroke order.

## What's new in 2.1.71

- The active PDF page renders first. If its full-resolution background is unavailable, the reader shows its cached sidebar thumbnail while it loads.
- PDF pages recover automatically after a canvas loses its backing pixels or rendering context.
- On Android, open Noteful notebooks from the in-app file picker or through **Open with** in another app. Incoming files wait for the active tab to load.

## What's new in 2.1.70

- On Android, open Noteful notebooks from the in-app file picker or through **Open with** in another app. Incoming files wait for the active tab to load.
- PDF pages recover automatically when their canvas loses its backing pixels or rendering context.

## What's new in 2.1.69

- Windows, macOS, and Linux can download compatible reader changes and apply them with **Reload** in the update prompt.
- iOS and Android use the packaged reader update feed and reopen tabs after **Reload**. Changes to the native app still use the platform installer.

## What's new in 2.1.68

- Dense PDF pages load faster and nearby pages stay ready when revisited. A cached PDF background can appear while its ink is loading.
- Long eraser sweeps and text-heavy page rendering are faster. Opening large notebooks uses less WebAssembly memory.
- Staff paper previews match the generated sheets. Markdown previews offer smaller zoom stops and scale textual analysis diagrams with the document.
- iPad refresh improves installation feedback. Windows uses the NoteComplete icon and groups its windows under the app's taskbar identity.

## What's new in 2.1.67

- The new logo has softly rounded corners and appears in Linux launchers and windows and on the Android and iOS startup screens. Installed web apps and the AltStore source use updated icon URLs.
- The iPad and iOS installer ships alongside the desktop and Android installers.

## What's new in 2.1.66

- Noteful exports update the notebook’s content-size metadata after edits. Re-exporting older files corrects stale metadata.
- Public Google Drive folders find filename matches across pages. Newly loaded cards show available thumbnails or a file-type cover.
- The new NoteComplete logo replaces the old icon on web, desktop, and mobile.

## What's new in 2.1.65

- On iOS, **Battery saver when idle** pauses the app’s high-refresh display link on still screens. Editing, movement and playback keep their usual cadence.
- Page, Moovi and prefab buttons clear their hover tint after touch input.
- A visible PDF page retries through the fallback renderer after its worker stalls for 500 ms.

## What's new in 2.1.64

- PDF zoom sharpens the visible region first. A sideways pan can expand it to a reusable full-page image when it fits the raster budget.
- The PDF raster cache keeps nearby pages ahead of distant ones under the same memory budget for every document.
- Display quality includes a separate limit for how many PDF page images the reader keeps.

## What's new in 2.1.63

- Zoomed PDFs reuse a full-page detail image while panning when the page fits the raster budget.
- Files opened from Moovi appear in Recent and can be reopened even when the desktop download folder rejects the original write.

## What's new in 2.1.62

- PDF pages render at a consistent resolution while scrolling. Smaller page images stay cached for return visits, and preloading shares page requests with the visible reader.
- The reader can retry a PDF resource after an opening error.
- Buttons keep their expected styles after a tap on touch screens. The Sharp preset keeps its selected state and intended contrast.
- Hovering over a Moovi course or document shows its full name, including while a long title is scrolling.

## What's new in 2.1.61

- **Fixed Zoomed-In Drawing Lag & Magenta Artifacting**:
  - Viewport-clipped and GPU-bounded the live ink `<canvas>` (`max 4096 px` per side, `8 MP` max area) with margin-based reuse across strokes, preventing oversized full-page canvas allocations that caused magenta GPU tile artifacts and severe lag when zoomed in or drawing on large infinite canvases.
  - Added incremental 2D canvas rendering for pressure-sensitive stylus strokes (`drawPressureInkOnCanvas`) so long strokes draw in O(1) per frame without rebuilding full-page SVG paths while zooming.
  - Released stale live canvases on zoom (`resize()`), cleared the full viewport-clipped live canvas on lift to prevent stray artifacts, and fixed single-dot tap flicker on pen lift.

## What's new in 2.1.60

- **Import Google Document Links as Local Documents**:
  - Added **Import Google link…** (plus automatic **Download locally** action when pasting a Google Docs, Sheets, Slides, Drawings, or Drive file link into Link dialogs or directly onto Home) to download and install Google documents as local files (`.docx`, `.xlsx`, `.pptx`, `.pdf`, `.md`, or original Drive files) in your local NoteComplete library.
- **Fixed Prefab Picker Crash & Graph/Algorithm Prefabs**:
  - Fixed an infinite microtask loop in `choosePrefab()` when displaying already-loaded spec-less window cards (`Function graph` and `Table`), which froze and crashed the app on opening Insert prefab.
  - Restored lazy module hydration and thumbnail previews for `uml` (*Tree or node graph*, UML diagrams) and `algorithms` prefabs in the picker, in page-menu / *Recently used* shortcuts (`insertPrefab`), and when opening module editors (`openModuleEditor`).
- **Infinite Canvas & Staff Paper**:
  - Fixed infinite canvas drawing offset on growth, enabled page backgrounds on canvas, optimized dot PDF, and updated Staff paper to standard 12-stave A4 proportions.

## What's new in 2.1.59

- **Fixed iOS OTA Update Cache Invalidation**:
  - `ReaderServerModule.swift` now serves `.html`, `.js`, `.mjs`, `.css`, and `.json` with `Cache-Control: no-store` (instead of `immutable`) and clears `WKWebsiteDataStore` disk & memory caches right after an OTA delta update finishes, so tapping **Reload** immediately loads updated JS/CSS (including the new **Staff / Pentagrama** template and prefab fixes).

## What's new in 2.1.58

- **Fixed Prefab Insertion on iOS `.ipa` (WKWebView)**:
  - `prefabPng()` in `prefabs.js` now guarantees `xmlns="http://www.w3.org/2000/svg"` on rasterized SVGs and loads via `Blob` URL (with `data:` fallback), eliminating iOS WebKit's `Image` load failures when inserting prefabs.
  - `placePrefab()` in `figures.js` now calls `ensureModuleLoaded(spec)` before checking `missingPackMessage(spec)` so lazy-loaded prefab modules never fail on insert.
- **Music Staff (Pentagrama) Paper Template**:
  - Added the **Staff** (`staff`) 5-line musical stave template with live CSS preview and vector PDF generation across **New Notebook**, **Insert page…**, and **Change page background…**.
- **Android Delta OTA Reader Auto-Updater**:
  - Added `checkOtaUpdate()` and OTA-aware `ReaderServer` (with `tabs.html` support) to `ReaderServerModule.kt` and enabled background OTA updates on both iOS and Android in `App.js`.

## What's new in 2.1.57

- **Cohesive Elevated UI Polish & Icons**:
  - **New Notebook dialog**: enlarged (`660×624`, larger preview, paper cards, swatches, inputs & buttons) with a slightly deeper, richer accent (`--nc-rich-accent`), plus an **Import styled PDF…** button right in the Paper header and spec-compliant `/Resources << >>` in `paper-template.js`.
  - **AI Panel & AI Tools**, **Performance (`Display quality`, `Lag log`, `Motion`, `Debug overlay`)**, **Apple iPad Sync**, and **Device Sync**: unified in the same spacious elevated-card style with the richer accent, a crisp **Apple SVG** icon (`apple`), and a **2-mixing-arrows Sync SVG** (`syncArrows`).
- **Paper Predesigns Everywhere + Change Page Background Button & Right-Click**:
  - Added the **Paper predesign** picker (Blank / Grid / Dotted / Ruled + Background color swatches) to **Insert page…** (`#insertDialog`) and **Change page background…** (`#pageBgDialog`).
  - Added **Change page background…** directly to the **page right-click menu** (canvas & thumbnails) and a 1-tap `#navPageBg` button in the page bar.
- **Bridge Pairing QR, Scanner, Cancel Pairing, Firewall Command & iOS Bluetooth**:
  - Desktop AI/Sync Bridge now displays a scannable **Pairing QR code** alongside the PIN, URL, and a **1-click Copy firewall command** (`ufw` / `netsh` / macOS).
  - Mobile/Web clients get a **Scan Bridge QR** button, and clicking **Pair** while pairing toggles to **Cancel pairing** so you can abort immediately.
  - Added `NSBluetoothAlwaysUsageDescription` & `NSBluetoothPeripheralUsageDescription` to the iOS `.ipa` (`apps/mobile/app.json`).
- **Dropdown Z-Index & 120 Hz WebKit ProMotion**:
  - Raised `header.chrome.command-bar` `z-index` to `70` so View / Pages / Study / File / Help dropdowns always appear above the floating pen menu (`#toolOptions`).
  - Registered `WebKitPreferPageRenderingUpdatesNear60FPS: false` in `UserDefaults` defaults and on `WKWebView` preferences in `ReaderServerModule.swift` for 120 Hz ProMotion.

## What's new in 2.1.56

- **Fixed iPad Setup Wizard & Settings Resetting on Every Launch**:
  - `ReaderServerModule.swift` now binds the iOS loopback server to fixed port `8768` (with `allowLocalEndpointReuse` and ephemeral fallback), giving WKWebView a stable `http://127.0.0.1:8768/` origin so `localStorage`, Setup Wizard completion, AI Bridge pairing, themes, and preferences persist across restarts.
- **Help → Connect AI bridge… on iPad, Android & Web**:
  - Added `bridgeConnector()` in `agents.js` so platforms without local desktop MCP still display **Help → Connect AI bridge…** to pair with NoteComplete Desktop.
- **Bridge-Connected Euro-Office, R & Code Capabilities**:
  - Hydrates `sharedRemoteRuntime()` at app startup so saved bridge credentials immediately install `window.notecompleteOffice`, `window.notecompleteRBridge`, and `window.notecompleteCode`.
  - Updated `euroOfficeModule()` and `rStudioModule()` in `setup-modules.js` to resolve bridge globals dynamically instead of capturing `undefined` at boot, and dispatched `notecomplete:bridge-capabilities` to refresh UI buttons immediately on connect/disconnect.
- **Reliable Wi-Fi iPad IPA Refresh**:
  - Increased `/ios-signer/refresh` client timeout (`120s` → `300s`) and `ios-signer.js` process timeout (`120s` → `240s`), and passed `useSaved: true` from `bridge-server.js` so Wi-Fi IPA signing + upload + install doesn't time out mid-install (~62%).

## What's new in 2.1.55

- **Reworked New Notebook Popup (Noteful-inspired, NoteComplete styling)**:
  - Fixed non-resizing dialog geometry so switching between Portrait, Landscape, Custom size, or ∞ Infinite Canvas never causes the popup to jump or resize.
  - Added live paper preview card, visual paper templates (`Blank`, `Grid`, `Dotted`, `Ruled`), circular background color swatches (light, dark, and pastel paper), paper size presets with Portrait/Landscape toggle, and vector PDF paper generation (`paper-template.js`).
- **True Edge-to-Edge iPad Fullscreen & 120Hz WKWebView ProMotion**:
  - Removed the iOS top/bottom `SafeAreaView` inset borders and bottom toolbar safe-area padding (`viewport-fit=cover`), and hid the iOS status bar (`StatusBar hidden` + `UIStatusBarHidden: true`) to maximize writing area on iPad.
  - Disabled WebKit's `WebKitPreferPageRenderingUpdatesNear60FPS` default on module startup in `ReaderServerModule.swift` so `requestAnimationFrame` and the performance overlay can reach 120 FPS on ProMotion iPads.
- **iOS Signer `netmuxd` Guardrail**:
  - Automatically replaces stale/dead sockets or orphaned `netmuxd --disable-heartbeat` processes before Wi-Fi AFC installs via `pymobiledevice3`.

## What's new in 2.1.54

- **iPad Keyboard-Adaptive Menus, Dialogs & Tabs**:
  - `tabs-main.js` now tracks `window.visualViewport` so the multi-tab host (`#tabs`) shrinks cleanly above the iPad software keyboard instead of hiding the lower half of tab frames.
  - `modal-dialogs.js` and `style.css` track `--vv-top`, `--vv-h`, `--kb-inset`, and `body.kb-open` so every modal dialog (`New document`, `New note`, `Command palette`, `Open link`, `Export`, etc.) and dropdown menu (`.tab-menu`, `.bar-menu`, `.home-file-menu`, `.select-menu`) centers/fits above the iPad keyboard, scrolls smoothly, and keeps focused inputs visible.
  - Prevented unsolicited iPad software keyboard popups when opening dialogs (`New document`, `Open link`, `New hyperlink`, `Tool width`, `Color picker`) by guarding programmatic `.focus()`/`.select()` on touch hosts and restoring iOS default `keyboardDisplayRequiresUserAction` in `App.js`.

## What's new in 2.1.53

- **Fixed Sorting Algorithms, Trees & Graphs prefabs**: hydrated lazy-loaded code prefab modules (`ensureModuleLoaded`) before previewing, inserting, or rasterizing so all 60+ algorithm prefabs (sorting, binary trees, heaps, graphs, backtracking, DP) load and insert reliably again.
- **iOS `.ipa` Multi-Tab Support & Over-The-Air (OTA) Auto-Updates**:
  - `ReaderServerModule.swift` now serves `tabs.html` at `/` (with `notecompleteApp`, `nc-native-app`, and `notecomplete:pencil-action` bridged into active tab iframes), unlocking full multi-tab support on iPadOS.
  - Added a background **Delta OTA Reader Auto-Updater** (`checkOtaUpdate`) in `ReaderServerModule.swift` + `App.js` that compares `precache.json` hashes against `https://emefedez.github.io/NoteComplete/precache.json`, downloads only changed files into `<ApplicationSupport>/reader-ota/`, and offers a 1-tap **Reload** banner — keeping the iPad reader up to date automatically without rebuilding or reinstalling the `.ipa`.

- **iPad / iOS `.ipa` Full-Screen Layout, 120 Hz ProMotion, Apple Pencil Toggle & Zero-Lag Touch**:
  - Switched iOS `SafeAreaView` to top-only inset (`edges={['top']}`) and hid the wasted iOS keyboard accessory bar (`hideKeyboardAccessoryView={true}`) so the canvas fills edge-to-edge down to the bottom just like the web app.
  - Unlocked **120 Hz ProMotion** (`CADisableMinimumFrameDurationOnPhone` + active-only `CADisplayLink` at 80–120 Hz), disabled outer `WKWebView` scroll bounce & 150 ms `delaysContentTouches` for instant Apple Pencil ink start, and upgraded `ReaderServerModule.swift` to zero-copy `mappedIfSafe` file reads + immutable static asset caching.
  - Fixed Apple Pencil squeeze/double-tap to **toggle** (both open and close) the quick menu instead of only opening it.
  - Fixed sticky iOS button highlight/shadow lingering after taps (`-webkit-tap-highlight-color: transparent` + gating `:hover` to fine-pointer devices).
  - Restored **View → Tool names in the tool bar** (`#toolNames`) directly in the View menu.

- **1-Click Install / Renew SideStore & AltStore in iOS Signer**:
  - Added **Install / Renew SideStore** and **Install / Renew AltStore** buttons directly inside **Help → iOS Signer / AltServer…** (downloads the latest SideStore or AltStore `.ipa`, signs with `plumesign`, and pushes over Wi-Fi/USB via `pymobiledevice3` + `netmuxd`), replacing the broken legacy 2022 `AltServer-Linux` server button.

- **Verified end-to-end Wi-Fi iPad install (`plumesign` + `pymobiledevice3` + `netmuxd` heartbeat)**:
  - Removed `--disable-heartbeat` from `netmuxd` (iPadOS requires an active lockdown heartbeat for Wi-Fi AFC / `installation_proxy` uploads — fixes `Connection was terminated abruptly`).
  - `ios-signer.js` now exposes `plumesignLoggedIn` so once signed in, clicking **Install / Refresh on iPad** is a 1-click refresh over Wi-Fi or USB with no password or 2FA re-prompt.

- **Rootless Wi-Fi/USB iPad IPA install via `plumesign` + `pymobiledevice3`**:
  - Added `pymobiledevice3` support so `ios-signer.js` registers the iPad UDID and signs the `.ipa` offline with `plumesign` (avoiding `plumesign`'s hardcoded `/var/run/usbmuxd` `Connection refused` error), then pushes the signed `.ipa` over the rootless `netmuxd` socket via `pymobiledevice3 apps install`.
  - Added `https://mac-ani.jkcoxson.com` as the top-priority live Anisette server and updated `tools/setup_altserver_linux.sh` to install `pymobiledevice3`.

- **Modern Linux/Cross-Platform iOS Signer (`plumesign`) + On-Demand Local iPad Web Portal**:
  - Replaced legacy 2022 `AltServer-Linux` as the primary signer with **`plumesign`** (Impactor CLI v2.7.3 — native ARM64/x64 Rust binary with modern Apple GSA + Anisette v3 and built-in Apple Developer session login), eliminating Apple's HTTP 503 auth rejections.
  - **Save & Sign In** in **Help → iOS Signer / AltServer…** now signs into `plumesign` (with interactive 6-digit 2FA support) and encrypts credentials with OS keychain or AES-256-GCM vault fallback.
  - Added an on-demand **Start iPad Web Portal** button serving a local LAN Safari portal with 1-tap SideStore (`sidestore://`), 1-tap AltStore (`altstore://`), direct `.ipa` download, and Web App links — automatically stopping when closed.

- **AES-256-GCM encrypted vault fallback for iOS Signer saved login**:
  - When Electron's OS keychain (`safeStorage`) is unavailable (e.g. Hyprland/Omarchy Linux without `gnome-keyring-daemon`), **Save login** now encrypts credentials locally with AES-256-GCM and a per-user `0600` vault key instead of failing.

- **Dedicated "Save login" button & clean AltServer Bonjour shutdown**:
  - Added an explicit **Save login** button in **Help → iOS Signer / AltServer…** to encrypt and save your Apple ID & password to the OS keychain immediately (without needing to run a refresh first).
  - Spawned on-demand `AltServer` in its own process group (`detached: true`) and terminated the entire process group on stop so its child Bonjour `_altserver._tcp` advertiser never gets orphaned and causes `kDNSServiceErr_NameConflict (-65548)`.

- **Fixed AltServer / AltStore login (live Anisette auto-selection), OS keychain credential encryption & 2FA**:
  - `ios-signer.js` now probes live Anisette servers (`http://127.0.0.1:6969`, `https://ani.846969.xyz`, `https://ani.sidestore.io`) and verifies `X-Apple-I-MD` JSON before starting AltServer or signing — fixing login failures caused by `ani.sidestore.io` returning HTTP 502.
  - Added opt-in **Remember securely in OS keychain** (encrypted via Electron `safeStorage`, never stored in plaintext, with a **Forget saved login** button).
  - Added interactive **6-digit Apple 2FA** handling in **Help → iOS Signer / AltServer…** so Apple verification prompts appear directly in the dialog instead of timing out silently.

- **Fixed Bridge packaging error & moved Device Sync to Share & Collab**:
  - Bundled `agent-runtime/` into Desktop builds (`stage.mjs` + `package.json` `build.files`) and resolved `./agent-runtime/...` first in `main.js`, fixing `ERR_MODULE_NOT_FOUND` for `agent-runtime/runtimes/index.js` in packaged AppImages/installers.
  - Added a dedicated **Device Sync…** entry in **Share & Collab** (and Command Palette `Ctrl+Shift+P` → Device Sync) with its own `#deviceSyncDialog` that works on Desktop, iPad, Android, and Web — instead of burying sync inside the AI menu.

- **iOS Signer / AltServer Apple ID login & on-demand AltStore sync**:
  - Added an **Apple ID + Password** login form directly in **Help → iOS Signer / AltServer…** (sent only to local AltServer to sign with Apple, never saved to disk) that auto-downloads the latest available iPad `.ipa` and installs/refreshes it on your connected iPad.
  - Added an on-demand **Start AltServer (AltStore sync)** / **Stop AltServer** toggle in the dialog so AltStore Classic on your iPad can sync the NoteComplete AltStore Source over Wi-Fi/USB without leaving AltServer running permanently (automatically stops when the dialog closes or NoteComplete quits).
  - Updated `fetchLatestIpa()` to fall back to the newest GitHub Release that includes a built `NoteComplete-iPad-*.ipa` if the latest tag's macOS build is still in progress.

- **Fixed PDF Edit unloading page previews**:
  - Kept the existing PDF background raster visible while `replacePdfText` renders the updated page background (preventing blank white flashes or permanently unloaded pages when moving extracted PDF content).
  - Scoped undo/redo thumbnail refreshes to already-rendered or nearby pages instead of queueing every page in the document (which overflowed the 40-thumbnail LRU and evicted sidebar page previews), protected adjacent pages (`±1`) from being unmounted during edits, and refreshed the edited page's thumbnail after moving an item.

- **On-demand iOS Signer / AltServer & Wi-Fi iPad detection**:
  - `ios-signer.js` now starts `netmuxd` **on demand** only when checking or refreshing an iPad (and automatically stops it after 45 s of inactivity or on app exit), rather than leaving `AltServer` or `netmuxd` running continuously in the background.
  - `tools/setup_altserver_linux.sh` now keeps `notecomplete-altserver.service` and `notecomplete-netmuxd.service` disabled at boot by default (opt-in passive background mode remains available).
  - `ios-signer.js` queries both USB (`idevice_id -l`) and Wi-Fi (`idevice_id -n` + `ideviceinfo -n`), adds `~/.local/bin` to the tool search `PATH` for GUI launches, and falls back to `ALTSERVER_ANISETTE_SERVER=https://ani.sidestore.io` when no local Anisette server is installed.

- **Debug mode overlay (Help → Debug mode)**: added a toggle alongside **Lag log…** in the Help menu (and Command Palette) that displays a draggable live HUD with FPS, average/P95/max frame times, a 60-frame sparkline, and a performance pressure meter (combining frame budget, jank bursts, Long Tasks main-thread blocking, optional Compute Pressure API, JS heap, and DOM/canvas counts).

- **Fixed repeated page refreshes on long PDFs** (e.g. pages 120+ of 195-page books): removed `content-visibility: auto` layout jitter on `.sheet` elements, protected the active page and its immediate neighbors from being unmounted or aborted by transient `IntersectionObserver` flickers, and widened the `resize()` re-raster deadband so scrollbar changes don't trigger unnecessary redraws.

- **Standalone iPadOS / iOS `.ipa`, Native Apple Pencil Pro & AltStore / SideStore Feed**:
  - Added native iOS support in `apps/mobile` (`ReaderServerModule.swift`) with a local loopback reader server and native **`UIPencilInteraction`** for instant 0 ms Apple Pencil Pro squeeze & double-tap quick menu (no Shortcut relay needed).
  - Added automated `macos-26` (Swift 6.2) GitHub Actions `.ipa` builds (`NoteComplete-iPad-v*.ipa`) and an official AltStore / SideStore feed at `https://emefedez.github.io/NoteComplete/altstore-source.json`.
  - Updated the Setup Wizard's Apple Pencil step to recommend the standalone `.ipa` and clearly mark the Web App Shortcut workaround as discouraged (red tint) with its limitations, plus a turnkey Cloudflare Worker relay (`tools/pencil-relay-worker`) and 3-step manual Shortcuts tutorial.
- **Free LAN Device Sync (Notes, Settings & Opt-in Auth) + Desktop iOS Signer / AltServer**:
  - Added 100%-free local Wi-Fi sync over the paired Desktop/Companion bridge (`GET/PUT /sync/manifest`, `/sync/note`, `/sync/bundle`) with conflict-safe note copies, reader preferences sync, and explicit opt-in cloud/AI auth token sync.
  - Added **Help → iOS Signer / AltServer…** on Desktop (and an **iPad & iOS Signer** Setup Wizard step) to detect connected iPads (`idevice_id`/`usbmuxd`), track 7-day signing expiry, download/refresh the latest `.ipa`, and copy a 1-command Linux/WSL/Omarchy Asahi setup script (`tools/setup_altserver_linux.sh`).
- **Performance, Memory & Large Prefab / Image Optimization**:
  - **Multi-Core OffscreenCanvas PDF Render Worker Pool** (default ON, toggleable in Display Quality & Setup Wizard) with LIFO stale-drop queueing and idle worker scale-down.
  - **Heavy Prefab & SVG Image Compression**: automatically externalizes large inline base64 `<image>` entries (>16 KB) into cached `blob:` URLs, compresses heavy prefabs/pictures (>250 KB) into persistent IndexedDB-backed WebP blobs, and caps new prefab rasters at 1600 px WebP — eliminating 300–550 ms iPad Safari freezes on prefab-heavy pages.
  - **Off-thread HEIC → WebP transcoding** with persistent IndexedDB LRU cache.
  - **Multi-tab memory & speed**: 5-second background tab hibernation, instant pre-warmed spare `Ctrl+T` tabs on Desktop and Web/Mobile, lazy-loaded prefab packs, shared Chinese `SharedWorker`, and pooled `OffscreenCanvas` GPU cleanup.
- **HTML Viewer, Navigation & Reader UX**:
  - Clicking relative local links inside `.html` documents (such as `book.pdf#page=122` or `../file.pdf#page=1`) now opens the linked document in NoteComplete and jumps straight to `#page=N` instead of navigating to a blank iframe.
  - Added **Back (`←`) / Forward (`→`)** navigation buttons to the HTML, Page, and Text toolbars, fixed mouse side buttons (`button 3`/`4`) inside HTML frames and across async document loads, and enabled **`Ctrl + Scroll` zoom** inside HTML view.
  - Tightened `Fit` side margins with a gentle `1.03×` zoom boost; scoped `Ctrl+A` to `#pages` on open documents; added `+`/`-` page-number arithmetic; added Desktop tab drag-to-window merge; defaulted print to full-page A4; fixed mobile `#toolOptions` blocking `#pagesToggle`, mobile `.prefab-picker` clipping under the top notification bar, and decluttered the **View** menu (hiding UML Model Explorer and rare toolbar resets behind `Ctrl+Shift+P`).

## What's new in 2.1.13

- **Unified Agent Runtime, Desktop AI Harness Bridge & Bluetooth Bootstrap**:
  - Added the cross-platform `agent-runtime/` abstraction (`NativeRuntime` for macOS/Linux, `WSLRuntime` with `WSL` badge and distro selector for Windows WSL2, `MockAgentRuntime`, plus `wsl/daemon/agent_daemon.py` & `wsl/bootstrap/bootstrap.sh`).
  - Added Desktop AI Harness Bridge HTTP/WebSocket server (`:41239`) with explicit 6-digit pairing, revocable Bearer tokens, read/write/exec permissions, workspace path sandboxing, secret redaction, and Bluetooth BLE GATT bootstrap descriptors for connecting devices without shared Wi-Fi (e.g., in a library).
  - Added Android Companion backend (`companion/backend/server.py`), Linux userspace bootstrap (`companion/linux-bootstrap/setup-alpine-proot.sh`), and KivyMD Control Panel (`companion/kivymd-ui/main.py`).
  - Integrated **Agent Environment & Device Bridge** into the Setup Wizard and **Help → Connect AI tools…**, wired `RemoteAgentRuntime` into `sharedAI()` so Android/iPad/Web can use paired Desktop/WSL/Companion harnesses seamlessly.
- **Mobile (`apps/mobile/`) parity upgrades**: added microphone & Bluetooth runtime permissions, Android `BackHandler` & `AppState` lifecycle hooks, Google Drive write scope support, and local Android Companion auto-probe (`127.0.0.1:41239`).
- **UML, VPP & Textual Analysis rendering fixes**: fixed collapsed VP class hiding (`showAttributeType=0`), empty-compartment collapse, `DiagramOverview` connector bounding boxes, package top-border ray clipping, connector label/multiplicity collision avoidance, Textual Analysis Markdown unescaping, `<tspan>` pill alignment, and long-word wrapping. Fixed the **Edit diagram** button styling and click wiring.
- **Printing defaults & iOS clarity**: enabled **Reduced color (ink-saver)** by default for prints, and on iOS labeled Print as **Save / Print PDF** routing directly to PDF export (which opens the iOS Share & Print sheet).

## What's new in 2.1.12

- **Study → Create cheatsheet (AI)…**: generate ultra-compact, A4 print-optimized cheatsheets (chuletas) from your notes, PDFs, folders, or topics with a configurable maximum A4 page limit, topic priority instructions, live 1-column / 2-column toggle without regenerating, low-ink print-friendly pattern mode (distinct header patterns, single color dot, and color-coded syntax on white), live A4 page-budget meter with 1-click auto-fit, and interactive inline block editing (reorder, full-width span, hide from print, add/delete blocks and sections, copy code, and save standalone `.html`).

## What's new in 2.1.11

- Eliminated PDF flashing when writing, erasing, or undoing on PDF pages by reusing the page host, PDF raster, and zoomed detail tile in place while swapping only the ink SVG.
- Improved scrolling, drawing, and memory efficiency on large PDF notebooks (live 2D canvas ink preview during strokes, deferred off-screen text-layer extraction, single-page view cache invalidation, WebP sidebar thumbnails, and periodic PDF.js cache cleanup).
- Visual Paradigm (`.vpp`) viewer: moved Model Explorer into a collapsible, resizable left side panel; rendered `DiagramOverview` package contents (including nested diagrams); filtered orphaned `Anchor` connectors; respected per-shape hidden attributes/operations and fitted class text scale to prevent overlap; added a 1-click **Edit diagram** button and `.vpp`/diagram Home thumbnails.
- Fixed pressing **Esc** getting stuck in UML and prefab modal dialogs.
- Added the Apple Pencil Pro squeeze shortcut setup step to the Setup Wizard when opened on iOS/iPadOS.
- Reorganized the Import, Export, and Share dialog into three balanced tabs (**Open & Import**, **Export**, **Share & Collab**), reduced repetition in right-click context menus, and converted verbose toolbar buttons (such as Turbo → rocket icon) to compact icons.

## What's new in 2.1.10

- Apple Pencil Pro squeeze can open the quick menu on a paired tablet tab through Apple Shortcuts. Set it up from the tablet dock or under **View → Apple Pencil Shortcut…**.

## What's new in 2.1.9

- Change the colour and thickness of ink selected with Grab from the selection toolbar or the item menu. Use − and + to adjust mixed widths while keeping each stroke's relative weight.
- Click or tap outside the command palette to dismiss it.
- The first three quick-menu colour slots follow your most-used colours for each tool. Hold or right-click a swatch to assign a colour or return it to automatic. Use **Alt** and the swatch’s number while the menu is open.

## What's new in 2.1.8

- Corner handles preserve the selected object's proportions by default. Hold **Shift** to resize freely from a corner, or use an edge handle to resize one axis.

## What's new in 2.1.7

- Notebook zoom now reaches 1200% through the toolbar, keyboard, and pinch.
- Straight lines resize and rotate from either endpoint. Selection settings show length, angle, stroke width, and colour.
- Hold two fingers to open the quick menu with more room for natural movement. Use **Touch gestures…** to calibrate the hold. Single-finger drags need more travel in Pan, and writing tools use two fingers to navigate after pen input.
- The notebook's custom colour dialog accepts hex and RGB values, including on Linux Wayland.
- Drag an existing Grab region to select and move its contents in one gesture.
- Use touch-friendly − and + buttons to adjust stroke width in the toolbar, the quick menu, and selection settings. The eraser adds Precision and Wide sizes.

## What's new in 2.1.6

- PDF-backed notes prioritize the first page before sidebar thumbnails. Markdown's brightness button switches between light and dark paper in either app theme, including split preview.
- The reader starts loading earlier and loads the R creation dialog on demand.

## What's new in 2.1.5

- Open Visual Paradigm projects in NoteComplete Desktop. Browse the Model Explorer, drag entries to reorder or move them, and right-click to rename or associate them. Save the diagrams, textual analyses and edited tree together as a Markdown copy.

## What's new in 2.1.4

- Use the import button on a page thumbnail to insert a document after that page. Right-click a page or its thumbnail and choose **Delete page** to remove it. Undo restores the page.

## What's new in 2.1.3

- Import another document into the current notebook from the File menu or beside New page at the end of the notebook.

## What's new in 2.1.2

- Text boxes keep their width and text scale while typing. Toggle **Wrap** in the text toolbar or drag the side handle while editing to change the box width. Reopening a box preserves its width, wrap setting and paragraph breaks.

## What's new in 2.1.1

- Fixed a startup error that prevented the reader from opening in 2.1.0.

## What's new in 2.1.0

- Extend open notebooks at the beginning or end with PDFs, Markdown (segmented to PDF), `.nfedit`, `.noteful`, `.goodnotes`, `.ntb`, `.rnote`, Office documents, or images.
- Text boxes now wrap lines automatically at the page edge and handle very large text without stack overflows or losing content.
- Selection resize handles now appear on edges as well as corners, with free scaling by default (hold `Shift` to keep proportions).
- Added portable `notecomplete:open?...` document links (`Edit → Link to note…`) resolved through NoteComplete's library without hardcoded paths, plus system clipboard **Paste here** in the page right-click menu.

## What's new in 2.0.99

- Upscaled Apple Notes images in PDF exports use edge sharpening to improve the readability of handwriting.

## What's new in 2.0.98

- Image-only Apple Notes now export to PDF with one sheet sized for each image, narrow margins and high-quality resampling.

## What's new in 2.0.97

- Shared Apple Notes with drawings and photos now wait for their images and embed them in document order in Markdown and PDF imports.

## What's new in 2.0.96

- Choose Markdown with embedded images or PDF when importing Apple Notes. Shared links now recognize the iCloud Notes 3 editor.

## What's new in 2.0.95

- The Apple Notes importer waits for the note editor after an iCloud invitation, so the invitation page no longer becomes the imported note.

## What's new in 2.0.94

- Fixed the Apple Notes import dialog opening from the Import menu and from shared iCloud links. The dialog now uses the standard import controls and adapts to narrow windows.
- Saved hyperlinks display a generic SVG thumbnail in the library, including links saved before this update.

## What's new in 2.0.93

- **Import Apple Notes directly from pasted iCloud hyperlinks (`https://www.icloud.com/notes/…`).**
  - Paste any Apple Notes "Share Note → Copy Link" URL right inside **Import Apple Notes…**, inside **Open a link** / **New hyperlink** (shows an **Import as native note** button), or simply press **`Ctrl+V` / `Cmd+V`** on the Home screen to import it straight into an editable native NoteComplete Markdown note.
  - Uses a persistent iCloud desktop session (`persist:icloud-notes`) so you sign into iCloud at most once, captures CloudKit protobufs or rendered iCloud Notes content (headings, checklists, formatting, links, tables, and inline images), and opens the native Markdown note automatically.

## What's new in 2.0.92

- **Fixed cut-off Sections sidebar in Print Preview.** Removed the inherited `.deck-picker` `max-height: 32dvh` cap so the left sidebar fills the full height of the dialog, with cleaner alignment, accent checkboxes, and non-wrapping line-range badges.
- **Two-click range trimming (multi-pass).** In **Trim blocks** mode, click a start line/block (paragraph, heading, list item, table row, code block, figure) and then an end line/block to take out everything between them (inclusive), with live hover range preview so you can quickly do multiple passes. Click the same block twice to toggle a single block, or press `Esc` to cancel an active start anchor.
- **Unified Print Preview for normal notebooks & no bare helper window.** Printing page-based notebooks now opens the full **Print Preview** dialog (with per-page checkboxes, click-to-exclude sheets, **Save PDF…**, and **Print…**), and the Electron native print helper window is now frameless and zero-opacity (`opacity: 0`, `skipTaskbar: true`) so clicking **Print…** opens only the OS print dialog without flashing a bare preview window behind it.

## What's new in 2.0.91

- **Reworked Print Preview GUI & fixed right-side scrollbar.**
  - Added NoteComplete SVG icons (`data-icon`) across the entire Print Preview dialog: header (`print`, `close`), toolbar (`invertPage` Reduced color, `scissors` Trim blocks, `hash` Up to line, `doubleCheck` Include all, `eyeOff` Exclude all), sections sidebar (`pages`), preview bar (`select`), and footer actions (`close` Cancel, `export` Save PDF…, `print` Print…).
  - Fixed the broken right-side scrollbar by wrapping `<iframe id="printFrame">` in an absolute-inset flex container inside a bordered preview pane (`grid-template-rows: minmax(0, 1fr)`), constraining the A4 sheet width cleanly (`min(210mm, calc(100% - 32px))`), removing negative horizontal overflow, and styling a clean thin scrollbar.
  - Added heading-level indentation and line-range badges (`L1–42`) in the Sections sidebar, live `~N pages` badge in the header, dynamic mode hint bar (`A4 · 210 × 297 mm`), and live sidebar refresh when filtering with **Up to line**.

## What's new in 2.0.90

- **Complete Print Preview menu.** Added **Trim blocks** mode (click individual paragraphs, tables, code blocks, lists, or figures in the preview to cross them out without removing the whole section), **Up to line** live trimming right inside the preview toolbar, **Exclude all**, **Save PDF…** directly from the preview (exporting the exact trimmed/ink-saver view), live `~N pages` page-break recalculation, and direct printing for page-based documents.

## What's new in 2.0.89\n\n- **Print preview looks like the printed page.** The document now renders as a centered A4 sheet with the same paper size, margins and type size as the printout, plus dashed page-break guides showing where each A4 page ends. Titles and Markdown headings match between preview and print, so nothing is surprised by a dark exam-style bar that never prints.\n- **Preview no longer clips its scrollbar.** The iframe sits full-height with no border radius or gap, so the right scrollbar runs the whole edge of the pane.\n\n## What's new in 2.0.88

- **Print preview now matches the printed page.** Print sends the document you see in the preview — with the excluded sections removed and preview-only styling dropped — so titles no longer show a dark exam-style bar in the preview that the printout doesn't have. Markdown headings are plain in both.
- **A cleaner, larger print window.** The preview uses nearly the whole screen, the section sidebar is wider with plain section names, the document scrollbar is no longer clipped, and the line-limit field and the meaningless Markdown/pages choice are gone. Pick exactly the segments you want; pages-as-shown printing stays under PDF/Print options.

## What's new in 2.0.87

- **Fixed the print preview panel showing on every screen.** An unconditional `display:flex` rule kept the closed print `<dialog>` visible over Home and the document view, and its Close button could not hide it. The panel is now shown only while open, so every window closes normally again.

## What's new in 2.0.86

- **Print now opens a real preview window.** File → Print… / Ctrl+P opens a large, scrollable **Print preview** with a section list beside the rendered document. Uncheck a section in the list — or click a section in the preview — to gray it out and leave it out of the print. **Reduced color** re-renders the preview immediately, and the **Print…** button lives in the preview window, styled like the flashcard and quiz dialogs.

## What's new in 2.0.85

- **Print now has its own options dialog.** File → Print… / Ctrl+P opens a **Print** dialog first, so you can print the pages as shown or the Markdown and notes styled, set **Print up to line**, choose which Markdown sections to include with **Choose parts to print…**, and turn on **Reduced color (ink-saver)** before the system print dialog opens.
- **Canceling the system print dialog no longer shows an error.** Electron reports a dismissed dialog as “Print job canceled”; that is now treated as a normal outcome instead of an `Error invoking remote method 'files:print-html'`.

## What's new in 2.0.84

- **Fixed a crash when opening the native Print dialog (Linux/Wayland).** Printing from a hidden BrowserWindow trips a GTK/Electron CHECK and kills the app; on older builds the dialog closed as soon as it opened. `printHtmlToPrinter` now opens a mapped, visible print window parented to the window that requested printing, waits for the compositor, and keeps the window alive until the system print dialog finishes.
- **Full prefab coverage for Reduced color (ink-saver) mode.** Added chromatic color detection (so dark slate arrowheads stay crisp), inline `style="fill:..."` support (R plots & Mermaid), and tailored ink-saving rules across all prefabs: Flowchart/UML/Graph boxes & nodes (white + corner color dot), Bar/Histogram/States/Timeline/R-math regions (distinct hatch/dot patterns at full opacity), Sticky notes (white body + colored corner fold), Textual analysis (underlines), and Truth tables.

## What's new in 2.0.83

- **Fixed native Print menu (`File → Print…` / `Ctrl+P`).** `printHtmlToPrinter` now properly awaits Electron's `webContents.print(options, callback)` callback instead of destroying the print window immediately before the OS print dialog appears.
- **Choose parts to print (trimmed Markdown).** Added **Choose parts to print…** under PDF/Print options so you can uncheck/cross out individual Markdown sections before printing or exporting Styled PDF (in addition to *Print up to line*).
- **Reduced color (ink-saver) mode.** Added a **Reduced color (ink-saver)** checkbox for Print styled & Styled PDF: keeps raster photos/screenshots in full color, converts solid highlight bars to colored underlines, removes heavy table/code/quote background fills, replaces colored flowchart/diagram box fills with white cards + a small colored dot in the corner, and replaces filled chart/plot regions with distinct hatching/dot patterns.

## What's new in 2.0.82

- **Fixed Markdown → ODT export (Euro-Office / LibreOffice).** Tables now declare explicit table width (`17cm`), per-column widths (`style:column-width` + `style:rel-column-width`), `table:name`, `<table:table-header-rows>`, and `TableRow` keep-together so Euro-Office/ONLYOFFICE no longer collapses tables into hundreds of blank vertical pages. Also rasterizes local/blob SVGs to PNG and clamps formula frame heights.

## What's new in 2.0.81

- **Reload from disk.** Added **File → Reload from disk** (also in the command palette) to re-read the active file from disk in both the Markdown/text editor and the normal document/notebook editor, preserving page or scroll position.
- **Command palette shortcut.** Changed the command palette shortcut from `Ctrl/Cmd+K` to **`Ctrl/Cmd+Shift+P`**.

## What's new in 2.0.80

- **Larger default PDF text size.** Markdown PDF exports now use a larger default body font size (`11.5pt`, `line-height: 1.52`) and scaled headings (`20pt` / `15.5pt` / `13pt` / `11.5pt`) for more comfortable reading and printing.

## What's new in 2.0.79

- **Ultra PDF display quality.** Added an **Ultra** quality mode (4× resolution, 48 MP budget, full re-render on zoom) in **View → Display quality…** and **Setup wizard → Performance**, and fixed zoom sharpening when re-rendering on zoom or enlarging pages from narrower widths.
- **Flowchart prefab.** Added an editable **Flowchart** diagram built on the visual UML editor with colored step cards (multi-line body), decisions, and start/end pills.
- **Tables, plots, and R figures.** Wide Markdown tables wrap inline code cleanly without clipping their right border, Exam plot legends sit clear of the y-axis, and long R figure titles wrap instead of clipping.
- **Generation guide.** Added PDF/print pagination guidance to keep tables and cohesive sections intact on one page whenever they fit.

## What's new in 2.0.78

- **R code blocks.** A final assignment now shows its value, and explicit output prints once.
- **Display math.** Pasted plain-language sentences in display formulas render as text instead of failing.
- **Markdown tables.** Tables placed right after a callout render as tables again.
- Home search keeps a single-column layout with a compact icon.

## What's new in 2.0.77

- **Native printing.** File → Print (Ctrl/Cmd+P), the tab menu, and the export dialog now open the system print dialog directly, in both modes: every page as shown for handwritten notes, or the Markdown and notes styled. The export dialog also accepts **Print up to line**, which trims the Markdown before the styled PDF or print is generated: the document stops at that line, and the notes print only when the whole document fits — leave it empty to print everything.
- Markdown code blocks can run R, Python, C, C++, and Java using tools installed on the desktop. Results appear below the block.
- The Markdown preview handles pasted piecewise formulas and inequalities. Ctrl/Cmd+F searches the side notes. Grab copies the selection as a high-resolution PNG together with its text when there is any, and says the size; pasting a screenshot into the note now also works when the clipboard only carries image items.
- The AI can inspect pages and insert prefabs without an interactive approval prompt when it works through the built-in providers.
- **Public Drive folder links while signed in.** Home → Google Drive now has its own **Use a public folder link** option: paste a shared folder link and open it without signing out. The signed-in session stays connected, and **Back** returns to the previous listing.
- Mobile content fits within the safe area.
- Windows and macOS download the matching installer to Downloads and verify it against the release checksum. Open the installer to finish the update.
- On Android 10 and newer, the installed app can queue the release APK in Downloads. Open the APK to confirm installation.
- Apple Notes imports use less memory. Ink and rich text render with fewer allocations, mobile exports avoid parsing file contents twice, and toolbar dragging and pen hover do less work.

## 2.0.75

- **Restore last session.** NoteComplete remembers the documents that were open when you closed it, and the Home screen offers a **Restore last session** button with how many there are. One tap reopens them where you left them, including unsaved changes kept in autosave. Opening another document first dismisses the offer; the automatic update restore is unaffected.

## 2.0.74

- **Markdown writer.** Line numbers use a slimmer shaded gutter with the active line highlighted. Secondary view controls move into a compact menu on narrower windows.
- **Split preview and Find.** Preview refreshes keep the scroll position across table updates. Searching and mapping selections are faster in long documents, and wide tables fade where columns continue offscreen.
- **Math calculator.** The calculator and LaTeX adapter share superscript parsing, including mixed forms such as `x⁽13)`.
- **Markdown audio and images.** Timestamps at the end of recordings highlight correctly. Repeated local pictures share a file read, and late image loads stay scoped to the document that requested them.

## 2.0.73

- **ODT equations in Markdown.** Reopening an OpenDocument restores inline and display formulas, reusing original LaTeX where available.
- **ODT text formatting.** Markdown exports and reimports highlight, underline, and text colors. Prefab descriptions supply a readable image caption in Markdown.
- **Markdown preview controls.** Choose the refresh rate in View or the Markdown step of Setup. Turbo preview uses a dedicated worker.
- **Selection formatting.** Hover over Highlight, Underline, or Text colour for the same presets as the Markdown toolbar. The math reference window can be dragged by its title.

## 2.0.72

- **Branch updates.** The updater shows Git download progress, reports connection failures, and stops stalled requests. The existing AppImage stays available until the replacement is fully prepared.

## 2.0.71

- **Editable OpenDocument export.** Markdown exports as flowing text with headings, lists, and tables. LaTeX formulas become editable equations at text size, and multilingual text keeps its original characters.
- **Faster ODT export.** The exporter measures just the equations and skips syntax highlighting and pinyin decoration used by the on-screen preview.

## 2.0.70

- **Markdown editing and split preview.** Typing defers whole-document formatting and preview work until a pause. The preview keeps the reader's scroll position when it updates.
- **Audio in Markdown.** Record or import audio, insert clickable timestamps while recording or playing, and follow the active timestamp during playback. Recordings are kept in the local NoteComplete library.
- **Muse Code.** Connect NoteComplete's MCP server and skills through setup, or select Muse in the desktop AI picker.
- **Pages panel.** The desktop sidebar expands and collapses, and the compact drawer slides over the page. Both respect reduced motion.
- **PDF export.** The disclosure opens consistently and shows the formats and options the current document supports. Styled PDF export uses the document's title and saves the PDF directly.

## 2.0.69

- **Highlights behave in the editor and preview.** Colors no longer fall back to yellow while typing (spans are repainted after the deferred pass), `=={_pink} hueco…==` with a space after the tag renders in both preview and editor like the core's ink dialect, and the preview's caret mirror waits for a map built from exactly the text it renders.
- **Highlight menu:** hovering Normal highlight or Underline opens its palette; Underline and Text colour sit side by side, each with its own colors on hover.

## 2.0.68

- **CI unblocked again.** `cargo fmt --check` had drifted in `page_pdf.rs`, which failed the Portable core workflow; formatting applied.

## 2.0.67

- **Stable Markdown mirrors and highlight colors while typing.** The preview's caret mirror is only drawn from a map built for the current text (no jump back to an earlier spot), and TinyMDE keeps the dirty-line flags that arrive while its formatting pass is deferred, so `=={.red}…==` and `=={_blue}…==` keep their own colors instead of flashing yellow when a new highlight is inserted.

## 2.0.66

- **Export dropdowns tidied.** The PDF menu offers Pages plus an **Accompanying .md** checkbox to save the Markdown and notes beside the PDF in one run; its items use the same SVG icons and layout as the rest of the Export dialog. The image formats expand into three compact buttons in one row (JPEG, WebP, PNG), icon and name only.

## 2.0.65

- **Click-to-jump works after tables and formulas.** The source↔preview aligner was advancing the wrong stream when characters existed on only one side, so one table was enough to break every later mapping. It now skips the side whose match is nearer, and undo restores the editor fully (formatting runs synchronously only inside `setContent`, which undo/redo use).

## 2.0.64

- **Installer releases are unblocked.** The desktop PDF test still expected the old oversized `data:` URL; it now checks the temporary print file (and its removal) used since 2.0.53. The release workflow had been failing on that test since 2.0.50.

## 2.0.63

- **Deleting in a long Markdown note is fast too.** The deferred formatting pass now covers Backspace/Delete as well as typing; the caret is saved and restored across the deferred re-render, so editing stays quick without jumping to the start of the line.

## 2.0.62

- **Backspace is coherent again in the rich Markdown editor.** The deferred formatting pass now applies only to plain typing; deletions, Enter, paste and IME keep it synchronous, so the caret stays where you are writing (verified backspacing inside bold/highlighted words). Long notes still type fast.

## 2.0.61

- **The rich Markdown editor is fast on long notes** — TinyMDE's whole-document formatting pass is deferred until typing pauses, so a 300 KB / 940-line note types at ~5 ms per key instead of ~180 ms. The plain-editor fallback and its toggle are gone; syntax colours return as soon as you stop writing.

## 2.0.60

- **Writing long Markdown notes is fast again.** TinyMDE re-parsed and reformatted every source line on each keystroke (~180 ms per key on a 300 KB note). That pass now waits until typing pauses, so the rich editor types in ~3 ms per key even with 940 lines; colours come back as soon as you stop. Off-screen editor lines no longer take part in layout.

## 2.0.59

- **A spinner for slow parses.** Find's first indexing pass and rendering a big Markdown note now show a small spinner in the command bar if they take more than three seconds, and it disappears when the work is done. Quick parses stay completely quiet.

## 2.0.58

- **iPhone photos in exported PDFs.** HEIC pictures from iPad notes are decoded for PDF export, thumbnails and recognition too, not just on screen; offscreen renders use an embedded JPEG because an SVG drawn as an image cannot fetch a blob: URL.
- **HTML pages that use Tailwind look right.** The pinned Tailwind Play CDN script is vendored and inlined into pages that ask for it, so the offline HTML viewer renders them fully (e.g. the SOI Studio study page).
- **New → Hyperlink…** keeps a website in Recent and opens it in the included browser. The browser's toolbar has a Clear cache for this site button; the persistent web session keeps each site's cache and sign-ins until then.
- **Live Markdown mirroring, without the lag.** The preview's blinking caret is restored after a redraw, the mirrored selection is painted on each change, and `=={*tag}…==` underlines map to the right characters. Layout-reading mirror work is coalesced into one frame and a big note's preview is rebuilt only after typing settles, so writing on the left no longer feels sticky.
- **Hide a table in the preview.** Each table's bar now has a ▾ arrow to collapse it (with a "rows hidden" note) and ▴ to show it again, separate from Put on page.
- **More Recent notes.** Every note is listed now, with page numbers and ‹ › arrows under the cards instead of a fixed 24.

## 2.0.57

- **One Select button for Recent.** Batch transcribe and Batch OCR are now one plain **Select** mode: tick any notes, PDFs, Markdown and other files, then **Export…** (notes, PDFs, text and files together, each in the formats that fit it), **Transcribe…** or **Recognize…** (OCR) in one run. The old two buttons are gone.
- **Global search hits open their files again.** Clicking a match in the "Search everywhere" bar now opens the note or cloud file; the old handler looked for a child button the cards do not have.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
