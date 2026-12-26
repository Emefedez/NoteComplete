# Changelog

Every version's changes before the latest one, newest first. The latest release's own notes are
in [RELEASE_NOTES.md](RELEASE_NOTES.md), which is the text of the GitHub release: when a new
version comes out, move that file's version section here and write the new one in its place.

## 2.2.8

- Writing Room reversible page margins, crop boxes, split-at-whitespace vertical gaps, and marginal-ink-preserving batch smart crop

## 2.2.7

- Compact 10-stave musical staff paper template (Staff Compact) with SVG preview and vector PDF generation

## 2.2.6

- Toggleable lightweight Fast Search OCR (low-DPI, single-pass, idle-yielding, activity-pausing) in Find bar and OCR dialog

## 2.2.5

- Reworked Grab Copy Text workbench with editable preview, selection-aware copy, on-demand preprocessed region OCR, and CJK-aware line joining

## 2.2.4

- Grabbing Pinyin and detecting associated Hanzi/Kanji styled text with multi-script OCR, spatial pairing, candidate pills, and ruby/HTML copy

## 2.2.3

- Mobile & touch PDF text selection parity with draggable handles, Copy/Select-all toolbar actions, and actionable PDF selections (fixes #138)

## 2.2.2

- Typst split editor (`.typ`): open and edit Typst documents with live compiled SVG page preview (preserving sibling images/assets), clickable compiler error and font-warning diagnostics, bidirectional source ↔ preview jump, and 1-click PDF export.
- Engineering prefabs now include upgraded interactive Digital Circuit and Timing Diagram editors alongside the wide Cheat Sheet dialog.

## 2.2.1

- Actionable PDF & text selections: highlighting code, equations, tables, exercises, definitions, or citations shows compact contextual actions (Copy code/LaTeX/CSV, safe local math evaluation, Plot, Open as Table, Flashcard, Hint/Solve/Similar, and citation links).
- Engineering prefab pack (`Shift+X`): added interactive **Digital Circuit** (gates, switches, live HIGH/LOW wire propagation, cycle detection) and **Timing Diagram** (WaveDrom-style clocks, buses, hatched unknowns, and cycle markers) prefabs with tabbed editors and crisp static SVG print output.
- Markdown viewer now renders raw HTML `<img>` tags (including centered `<p align="center"><img ...></p>` and local `.svg`/`.png` files) safely through Markdown image resolution.
- Apple iPad Sync now auto-starts local `anisette-v3-server` on demand (avoiding public Anisette 503s from Apple `GsService2`), stops it cleanly on idle/exit, and restores the **Start / Stop AltServer** button in the dialog.

## 2.2.0

- PDF compatibility mode now polyfills `Promise.withResolvers` and other older-WebView APIs in both the main thread and PDF workers (loaded only on affected devices, with zero overhead on modern browsers).
- Ask for a quiz to get an interactive .ncstudy file with feedback and saved progress. The original notebook stays unchanged.
- MCP edit sessions let you preview, reject, apply, undo, redo and transfer proposed Markdown edits for one document at a time.
- Choose Study → Ask AI instructions to reuse a personality, add notebook preferences or preview what accompanies your question.
- MCP can stage PNG and JPEG files, resume chunked uploads, list image IDs and reuse a single embedded copy across Markdown sections.
- Combine Default and Cheat Sheet typography, spacing, headings and columns in Print preview → Styles. Save named combinations on this device for Markdown PDF export.
- MCP clients can discover tool guides, formats, prefab modules and renderer support on demand with get_capabilities. The default tool list is smaller.
- Open Mastery in saved study resources to set notebook and quiz ratings, or use scores from answered quizzes and entered paper-test totals.
- Code copy tabs sit outside Markdown, cheat sheet and print preview blocks. PDF output keeps the code and omits the controls.

## 2.1.95

- PDFs now open in compatibility mode automatically on devices missing JavaScript Iterator support. You can also enable it in setup or Display quality.
- Noteful exports reuse matching blank paper templates and preserve the order of inserted pages. Re-exporting older NoteComplete files also restores missing white paper backgrounds on inserted pages.

## 2.1.94

- Windows starts Euro-Office faster by sharing WSL checks and starting local services in parallel. Office still starts only when requested.
- The loading panel shows elapsed time and what is happening. When you open Markdown in Euro-Office, it explains why you see an ODT file and how the Word copy is saved.

## 2.1.93

- Windows detects localized WSL distributions and reports failed checks. Euro-Office imports now preserve WSL's shared memory mount and reuse verified downloads after failed imports.
- Windows setup detects native harness executables, including those installed through npm, and recognizes Codex's Windows MCP paths.

## 2.1.91

- Saving an untitled Markdown, text, HTML, diagram, or note file now binds the open document to the saved file immediately—updating the title bar, tab name, Recent entry, and allowing subsequent Ctrl+S saves to overwrite in place.

## 2.1.90

- Fixed the toolbar Text hover flyout so Font/Size submenus stay open while hovering and formatting toggles update default text style even when no text box is open.
- Collapsed Chinese character right-click actions on pages and images into a compact `Chinese` submenu instead of expanding the entire context menu.
- Bundled the 20 missing Noto Sans SC radical glyphs and fixed CJK font fallback so radicals in "Compose from radicals" no longer render as squares, and added instant pinyin + meaning hover previews on composed characters.

## 2.1.89

- Live Math page-wide evaluation in Math Text Boxes, `live-math` prefab sheets, parameterized function graph sliders with roots/extrema/shaded definite integrals, and cached KaTeX rendering.
- Hover-Flick Quick Menu support, karaoke active-stroke highlighting during audio playback, centralized `BitmapBudget` PDF raster caching, and FSRS-6 spaced repetition scheduling for flashcards.
- Clickable `[[wikilinks]]` in Markdown, backlinks/local graph modules, and native importers for Xournal++ (`.xopp`), MobiXournal (`.mobix`/`.pmobix`), and InkStead (`.inkj`).
- Fixed web/staged reader bundling for `links/`, `study/`, and `sync/` ES modules in `precache.json`.

## 2.1.88

- View and Display quality use two columns on wider screens.
- The reading preview follows the current theme, and page arrows stay visible on narrow panels.

## 2.1.87

- Optional WebP mode in the setup wizard and Display quality may improve stability under memory pressure. It is off by default because pages can open more slowly.
- Selecting Sharp now enables fast 2D ink. Ultra keeps vector ink.

## 2.1.86

- Recents opens the saved page directly and preserves your place when the window changes size.
- Large PDF pages appear faster on high-resolution desktop displays.
- The Pages panel shows actions with each visible thumbnail without waiting for a hover.

## 2.1.85

- Desktop opens local notes faster by reusing a ready tab and avoiding redundant file copies.
- Search ignores accents and tolerates a typo in longer words by default. Use the ≈ button to turn fuzzy search off or back on.
- Exporting a Markdown document to PDF uses the original filename, including from print preview.

## 2.1.84

- Hover over a file in Recents or cloud storage to see its full name. Clipped titles scroll in both grid and list views.

## 2.1.83

- Ctrl+R (Cmd+R on Mac) reloads the active document in its tab, keeps your reading position and asks before discarding unsaved edits. Ctrl+Shift+R still force reloads the desktop app.

## 2.1.82

- In a Markdown table, open Highlight to colour a cell, row or column. Bold colour names like **Azul**, **red** and **VERDE** tint cells automatically. Choose Reset to automatic to remove a manual tint.
- Shift+T frees the whole tool row. In short landscape windows, use the page button in the menu bar to bring back navigation. Choose View → Focus mode for a full-page view and tap the floating menu button to return.
- View → Workspace presets switches between reading, handwriting, study notes and split Markdown editing where available.
- Select a passage to translate it or draft an AI request for a summary, flashcards or a diagram. Review the draft before sending.
- High-quality OCR retries uncertain words with contrast and skew correction. Open Recognize text → Review page to check words against the page and correct searchable text.
- The last setup screen and Help menu now include an optional Ko-fi link.

## 2.1.81

- Grab opens Chinese characters below the toolbar by default. Shift-click the brush to open them above.
- Save AI-generated Chinese answer templates on this device and reuse them without another AI request.
- Edit or paste text in Translate, then press Enter to translate it. Shift+Enter adds a new line.

## 2.1.80

- Drag the Cómo responder window beside a Chinese exercise and keep using the page. Resize it or put it away without losing the answer you are practising.

## 2.1.79

- Choose Cómo responder to practise Chinese questions with 25 workbook examples and editable answers. Unmatched questions can generate a new pattern using your AI provider.
- The Grab toolbar stays in place. Open its Chinese panel above or below the selection, with tone-coloured pinyin and shortcuts for lookup, translation and stroke order.
- Highlight Chinese text or right-click characters for study tools. Copy the original, the translation or a selected passage from the translation window.

## 2.1.78

- Open Samsung Notes (.sdocx) files with strokes, highlighter marks and tables.
- Press G and drag over Chinese text in a scanned PDF to see pinyin. Select characters to look up meanings, play stroke order or listen. Use Pages → Pick Chinese text & pinyin to scan the current page.
- Draw a character or combine radicals to build words in text boxes and Markdown. Search for radicals in English or Spanish.

## 2.1.77

- The reader retries interrupted startup downloads on iPad reload. Desktop opens faster and still keeps a blank tab ready.
- Notes open at fit width even after zooming another document. Closing a note releases thumbnail and image caches.
- Textual Analysis uses the editor theme for its color picker. Large VPP diagrams can be edited from preview and applied without losing changes.

## 2.1.76

- Add a linked candidate table or class summary from the context menu of a textual analysis in Markdown. Saving the analysis updates the linked rows while retaining handwritten notes in the table.
- Android now uses an adaptive launcher icon with extra room for circular masks and a monochrome layer for themed icons.
- Desktop packages now include the runtime needed to open and start the local Wi-Fi sync bridge.

## 2.1.75

- UML package tabs expand for long titles. Parallel activity branches connect directly to fork and join bars when the actions are aligned.
- The Markdown prefab skill includes a layout checker for overlapping labels, lines through text and connector crossings in UML diagrams.

## 2.1.74

- Battery saver now defaults to on for supported iPads. It pauses high-refresh display updates on still screens and wakes on touch. Existing preferences are respected.
- Paused audio controls stop redrawing. Background tabs, Office menus, live AI output and collaboration sessions also do less work when idle.

## 2.1.73

- Returning to a tab or recovering a lost canvas can restore the full-resolution PDF page directly from a lossless snapshot. Each tab keeps at most one compressed snapshot up to 4 MiB.

## 2.1.72

- Fixed missing handwriting on Noteful pages containing strokes with pixel-eraser outlines.
- Visible PDF pages retry interrupted renders when you switch documents.
- Tap or hold a Chinese character in a Markdown preview to select nearby characters for lookup or stroke order.

## 2.1.71

- The active PDF page renders first. If its full-resolution background is unavailable, the reader shows its cached sidebar thumbnail while it loads.
- PDF pages recover automatically after a canvas loses its backing pixels or rendering context.
- On Android, open Noteful notebooks from the in-app file picker or through **Open with** in another app. Incoming files wait for the active tab to load.

## 2.1.70

- On Android, open Noteful notebooks from the in-app file picker or through **Open with** in another app. Incoming files wait for the active tab to load.
- PDF pages recover automatically when their canvas loses its backing pixels or rendering context.

## 2.1.69

- Windows, macOS, and Linux can download compatible reader changes and apply them with **Reload** in the update prompt.
- iOS and Android use the packaged reader update feed and reopen tabs after **Reload**. Changes to the native app still use the platform installer.

## 2.1.68

- Dense PDF pages load faster and nearby pages stay ready when revisited. A cached PDF background can appear while its ink is loading.
- Long eraser sweeps and text-heavy page rendering are faster. Opening large notebooks uses less WebAssembly memory.
- Staff paper previews match the generated sheets. Markdown previews offer smaller zoom stops and scale textual analysis diagrams with the document.
- iPad refresh improves installation feedback. Windows uses the NoteComplete icon and groups its windows under the app's taskbar identity.

## 2.1.67

- The new logo has softly rounded corners and appears in Linux launchers and windows and on the Android and iOS startup screens. Installed web apps and the AltStore source use updated icon URLs.
- The iPad and iOS installer ships alongside the desktop and Android installers.

## 2.1.66

- Noteful exports update the notebook’s content-size metadata after edits. Re-exporting older files corrects stale metadata.
- Public Google Drive folders find filename matches across pages. Newly loaded cards show available thumbnails or a file-type cover.
- The new NoteComplete logo replaces the old icon on web, desktop, and mobile.

## 2.1.65

- On iOS, **Battery saver when idle** pauses the app’s high-refresh display link on still screens. Editing, movement and playback keep their usual cadence.
- Page, Moovi and prefab buttons clear their hover tint after touch input.
- A visible PDF page retries through the fallback renderer after its worker stalls for 500 ms.

## 2.1.64

- PDF zoom sharpens the visible region first. A sideways pan can expand it to a reusable full-page image when it fits the raster budget.
- The PDF raster cache keeps nearby pages ahead of distant ones under the same memory budget for every document.
- Display quality includes a separate limit for how many PDF page images the reader keeps.

## 2.1.63

- Zoomed PDFs reuse a full-page detail image while panning when the page fits the raster budget.
- Files opened from Moovi appear in Recent and can be reopened even when the desktop download folder rejects the original write.

## 2.1.62

- PDF pages render at a consistent resolution while scrolling. Smaller page images stay cached for return visits, and preloading shares page requests with the visible reader.
- The reader can retry a PDF resource after an opening error.
- Buttons keep their expected styles after a tap on touch screens. The Sharp preset keeps its selected state and intended contrast.
- Hovering over a Moovi course or document shows its full name, including while a long title is scrolling.

## 2.1.61

- **Fixed Zoomed-In Drawing Lag & Magenta Artifacting**:
  - Viewport-clipped and GPU-bounded the live ink `<canvas>` (`max 4096 px` per side, `8 MP` max area) with margin-based reuse across strokes, preventing oversized full-page canvas allocations that caused magenta GPU tile artifacts and severe lag when zoomed in or drawing on large infinite canvases.
  - Added incremental 2D canvas rendering for pressure-sensitive stylus strokes (`drawPressureInkOnCanvas`) so long strokes draw in O(1) per frame without rebuilding full-page SVG paths while zooming.
  - Released stale live canvases on zoom (`resize()`), cleared the full viewport-clipped live canvas on lift to prevent stray artifacts, and fixed single-dot tap flicker on pen lift.

## 2.1.60

- **Import Google Document Links as Local Documents**:
  - Added **Import Google link…** (plus automatic **Download locally** action when pasting a Google Docs, Sheets, Slides, Drawings, or Drive file link into Link dialogs or directly onto Home) to download and install Google documents as local files (`.docx`, `.xlsx`, `.pptx`, `.pdf`, `.md`, or original Drive files) in your local NoteComplete library.
- **Fixed Prefab Picker Crash & Graph/Algorithm Prefabs**:
  - Fixed an infinite microtask loop in `choosePrefab()` when displaying already-loaded spec-less window cards (`Function graph` and `Table`), which froze and crashed the app on opening Insert prefab.
  - Restored lazy module hydration and thumbnail previews for `uml` (*Tree or node graph*, UML diagrams) and `algorithms` prefabs in the picker, in page-menu / *Recently used* shortcuts (`insertPrefab`), and when opening module editors (`openModuleEditor`).
- **Infinite Canvas & Staff Paper**:
  - Fixed infinite canvas drawing offset on growth, enabled page backgrounds on canvas, optimized dot PDF, and updated Staff paper to standard 12-stave A4 proportions.

## 2.1.59

- **Fixed iOS OTA Update Cache Invalidation**:
  - `ReaderServerModule.swift` now serves `.html`, `.js`, `.mjs`, `.css`, and `.json` with `Cache-Control: no-store` (instead of `immutable`) and clears `WKWebsiteDataStore` disk & memory caches right after an OTA delta update finishes, so tapping **Reload** immediately loads updated JS/CSS (including the new **Staff / Pentagrama** template and prefab fixes).

## 2.1.58

- **Fixed Prefab Insertion on iOS `.ipa` (WKWebView)**:
  - `prefabPng()` in `prefabs.js` now guarantees `xmlns="http://www.w3.org/2000/svg"` on rasterized SVGs and loads via `Blob` URL (with `data:` fallback), eliminating iOS WebKit's `Image` load failures when inserting prefabs.
  - `placePrefab()` in `figures.js` now calls `ensureModuleLoaded(spec)` before checking `missingPackMessage(spec)` so lazy-loaded prefab modules never fail on insert.
- **Music Staff (Pentagrama) Paper Template**:
  - Added the **Staff** (`staff`) 5-line musical stave template with live CSS preview and vector PDF generation across **New Notebook**, **Insert page…**, and **Change page background…**.
- **Android Delta OTA Reader Auto-Updater**:
  - Added `checkOtaUpdate()` and OTA-aware `ReaderServer` (with `tabs.html` support) to `ReaderServerModule.kt` and enabled background OTA updates on both iOS and Android in `App.js`.

## 2.1.57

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

## 2.1.56

- **Fixed iPad Setup Wizard & Settings Resetting on Every Launch**:
  - `ReaderServerModule.swift` now binds the iOS loopback server to fixed port `8768` (with `allowLocalEndpointReuse` and ephemeral fallback), giving WKWebView a stable `http://127.0.0.1:8768/` origin so `localStorage`, Setup Wizard completion, AI Bridge pairing, themes, and preferences persist across restarts.
- **Help → Connect AI bridge… on iPad, Android & Web**:
  - Added `bridgeConnector()` in `agents.js` so platforms without local desktop MCP still display **Help → Connect AI bridge…** to pair with NoteComplete Desktop.
- **Bridge-Connected Euro-Office, R & Code Capabilities**:
  - Hydrates `sharedRemoteRuntime()` at app startup so saved bridge credentials immediately install `window.notecompleteOffice`, `window.notecompleteRBridge`, and `window.notecompleteCode`.
  - Updated `euroOfficeModule()` and `rStudioModule()` in `setup-modules.js` to resolve bridge globals dynamically instead of capturing `undefined` at boot, and dispatched `notecomplete:bridge-capabilities` to refresh UI buttons immediately on connect/disconnect.
- **Reliable Wi-Fi iPad IPA Refresh**:
  - Increased `/ios-signer/refresh` client timeout (`120s` → `300s`) and `ios-signer.js` process timeout (`120s` → `240s`), and passed `useSaved: true` from `bridge-server.js` so Wi-Fi IPA signing + upload + install doesn't time out mid-install (~62%).

## 2.1.55

- **Reworked New Notebook Popup (Noteful-inspired, NoteComplete styling)**:
  - Fixed non-resizing dialog geometry so switching between Portrait, Landscape, Custom size, or ∞ Infinite Canvas never causes the popup to jump or resize.
  - Added live paper preview card, visual paper templates (`Blank`, `Grid`, `Dotted`, `Ruled`), circular background color swatches (light, dark, and pastel paper), paper size presets with Portrait/Landscape toggle, and vector PDF paper generation (`paper-template.js`).
- **True Edge-to-Edge iPad Fullscreen & 120Hz WKWebView ProMotion**:
  - Removed the iOS top/bottom `SafeAreaView` inset borders and bottom toolbar safe-area padding (`viewport-fit=cover`), and hid the iOS status bar (`StatusBar hidden` + `UIStatusBarHidden: true`) to maximize writing area on iPad.
  - Disabled WebKit's `WebKitPreferPageRenderingUpdatesNear60FPS` default on module startup in `ReaderServerModule.swift` so `requestAnimationFrame` and the performance overlay can reach 120 FPS on ProMotion iPads.
- **iOS Signer `netmuxd` Guardrail**:
  - Automatically replaces stale/dead sockets or orphaned `netmuxd --disable-heartbeat` processes before Wi-Fi AFC installs via `pymobiledevice3`.

## 2.1.54

- **iPad Keyboard-Adaptive Menus, Dialogs & Tabs**:
  - `tabs-main.js` now tracks `window.visualViewport` so the multi-tab host (`#tabs`) shrinks cleanly above the iPad software keyboard instead of hiding the lower half of tab frames.
  - `modal-dialogs.js` and `style.css` track `--vv-top`, `--vv-h`, `--kb-inset`, and `body.kb-open` so every modal dialog (`New document`, `New note`, `Command palette`, `Open link`, `Export`, etc.) and dropdown menu (`.tab-menu`, `.bar-menu`, `.home-file-menu`, `.select-menu`) centers/fits above the iPad keyboard, scrolls smoothly, and keeps focused inputs visible.
  - Prevented unsolicited iPad software keyboard popups when opening dialogs (`New document`, `Open link`, `New hyperlink`, `Tool width`, `Color picker`) by guarding programmatic `.focus()`/`.select()` on touch hosts and restoring iOS default `keyboardDisplayRequiresUserAction` in `App.js`.

## 2.1.53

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

## 2.1.13

- **Unified Agent Runtime, Desktop AI Harness Bridge & Bluetooth Bootstrap**:
  - Added the cross-platform `agent-runtime/` abstraction (`NativeRuntime` for macOS/Linux, `WSLRuntime` with `WSL` badge and distro selector for Windows WSL2, `MockAgentRuntime`, plus `wsl/daemon/agent_daemon.py` & `wsl/bootstrap/bootstrap.sh`).
  - Added Desktop AI Harness Bridge HTTP/WebSocket server (`:41239`) with explicit 6-digit pairing, revocable Bearer tokens, read/write/exec permissions, workspace path sandboxing, secret redaction, and Bluetooth BLE GATT bootstrap descriptors for connecting devices without shared Wi-Fi (e.g., in a library).
  - Added Android Companion backend (`companion/backend/server.py`), Linux userspace bootstrap (`companion/linux-bootstrap/setup-alpine-proot.sh`), and KivyMD Control Panel (`companion/kivymd-ui/main.py`).
  - Integrated **Agent Environment & Device Bridge** into the Setup Wizard and **Help → Connect AI tools…**, wired `RemoteAgentRuntime` into `sharedAI()` so Android/iPad/Web can use paired Desktop/WSL/Companion harnesses seamlessly.
- **Mobile (`apps/mobile/`) parity upgrades**: added microphone & Bluetooth runtime permissions, Android `BackHandler` & `AppState` lifecycle hooks, Google Drive write scope support, and local Android Companion auto-probe (`127.0.0.1:41239`).
- **UML, VPP & Textual Analysis rendering fixes**: fixed collapsed VP class hiding (`showAttributeType=0`), empty-compartment collapse, `DiagramOverview` connector bounding boxes, package top-border ray clipping, connector label/multiplicity collision avoidance, Textual Analysis Markdown unescaping, `<tspan>` pill alignment, and long-word wrapping. Fixed the **Edit diagram** button styling and click wiring.
- **Printing defaults & iOS clarity**: enabled **Reduced color (ink-saver)** by default for prints, and on iOS labeled Print as **Save / Print PDF** routing directly to PDF export (which opens the iOS Share & Print sheet).

## 2.1.12

- **Study → Create cheatsheet (AI)…**: generate ultra-compact, A4 print-optimized cheatsheets (chuletas) from your notes, PDFs, folders, or topics with a configurable maximum A4 page limit, topic priority instructions, live 1-column / 2-column toggle without regenerating, low-ink print-friendly pattern mode (distinct header patterns, single color dot, and color-coded syntax on white), live A4 page-budget meter with 1-click auto-fit, and interactive inline block editing (reorder, full-width span, hide from print, add/delete blocks and sections, copy code, and save standalone `.html`).

## 2.1.11

- Eliminated PDF flashing when writing, erasing, or undoing on PDF pages by reusing the page host, PDF raster, and zoomed detail tile in place while swapping only the ink SVG.
- Improved scrolling, drawing, and memory efficiency on large PDF notebooks (live 2D canvas ink preview during strokes, deferred off-screen text-layer extraction, single-page view cache invalidation, WebP sidebar thumbnails, and periodic PDF.js cache cleanup).
- Visual Paradigm (`.vpp`) viewer: moved Model Explorer into a collapsible, resizable left side panel; rendered `DiagramOverview` package contents (including nested diagrams); filtered orphaned `Anchor` connectors; respected per-shape hidden attributes/operations and fitted class text scale to prevent overlap; added a 1-click **Edit diagram** button and `.vpp`/diagram Home thumbnails.
- Fixed pressing **Esc** getting stuck in UML and prefab modal dialogs.
- Added the Apple Pencil Pro squeeze shortcut setup step to the Setup Wizard when opened on iOS/iPadOS.
- Reorganized the Import, Export, and Share dialog into three balanced tabs (**Open & Import**, **Export**, **Share & Collab**), reduced repetition in right-click context menus, and converted verbose toolbar buttons (such as Turbo → rocket icon) to compact icons.

## 2.1.10

- Apple Pencil Pro squeeze can open the quick menu on a paired tablet tab through Apple Shortcuts. Set it up from the tablet dock or under **View → Apple Pencil Shortcut…**.

## 2.1.9

- Change the colour and thickness of ink selected with Grab from the selection toolbar or the item menu. Use − and + to adjust mixed widths while keeping each stroke's relative weight.
- Click or tap outside the command palette to dismiss it.
- The first three quick-menu colour slots follow your most-used colours for each tool. Hold or right-click a swatch to assign a colour or return it to automatic. Use **Alt** and the swatch’s number while the menu is open.

## 2.1.8

- Corner handles preserve the selected object's proportions by default. Hold **Shift** to resize freely from a corner, or use an edge handle to resize one axis.

## 2.1.7

- Notebook zoom now reaches 1200% through the toolbar, keyboard, and pinch.
- Straight lines resize and rotate from either endpoint. Selection settings show length, angle, stroke width, and colour.
- Hold two fingers to open the quick menu with more room for natural movement. Use **Touch gestures…** to calibrate the hold. Single-finger drags need more travel in Pan, and writing tools use two fingers to navigate after pen input.
- The notebook's custom colour dialog accepts hex and RGB values, including on Linux Wayland.
- Drag an existing Grab region to select and move its contents in one gesture.
- Use touch-friendly − and + buttons to adjust stroke width in the toolbar, the quick menu, and selection settings. The eraser adds Precision and Wide sizes.

## 2.1.6

- PDF-backed notes prioritize the first page before sidebar thumbnails. Markdown's brightness button switches between light and dark paper in either app theme, including split preview.
- The reader starts loading earlier and loads the R creation dialog on demand.

## 2.1.5

- Open Visual Paradigm projects in NoteComplete Desktop. Browse the Model Explorer, drag entries to reorder or move them, and right-click to rename or associate them. Save the diagrams, textual analyses and edited tree together as a Markdown copy.

## 2.1.4

- Use the import button on a page thumbnail to insert a document after that page. Right-click a page or its thumbnail and choose **Delete page** to remove it. Undo restores the page.

## 2.1.3

- Import another document into the current notebook from the File menu or beside New page at the end of the notebook.

## 2.1.2

- Text boxes keep their width and text scale while typing. Toggle **Wrap** in the text toolbar or drag the side handle while editing to change the box width. Reopening a box preserves its width, wrap setting and paragraph breaks.

## 2.1.1

- Fixed a startup error that prevented the reader from opening in 2.1.0.

## 2.1.0

- Extend open notebooks at the beginning or end with PDFs, Markdown (segmented to PDF), `.nfedit`, `.noteful`, `.goodnotes`, `.ntb`, `.rnote`, Office documents, or images.
- Text boxes now wrap lines automatically at the page edge and handle very large text without stack overflows or losing content.
- Selection resize handles now appear on edges as well as corners, with free scaling by default (hold `Shift` to keep proportions).
- Added portable `notecomplete:open?...` document links (`Edit → Link to note…`) resolved through NoteComplete's library without hardcoded paths, plus system clipboard **Paste here** in the page right-click menu.

## 2.0.99

- Upscaled Apple Notes images in PDF exports use edge sharpening to improve the readability of handwriting.

## 2.0.98

- Image-only Apple Notes now export to PDF with one sheet sized for each image, narrow margins and high-quality resampling.

## 2.0.97

- Shared Apple Notes with drawings and photos now wait for their images and embed them in document order in Markdown and PDF imports.

## 2.0.96

- Choose Markdown with embedded images or PDF when importing Apple Notes. Shared links now recognize the iCloud Notes 3 editor.

## 2.0.95

- The Apple Notes importer waits for the note editor after an iCloud invitation, so the invitation page no longer becomes the imported note.

## 2.0.94

- Fixed the Apple Notes import dialog opening from the Import menu and from shared iCloud links. The dialog now uses the standard import controls and adapts to narrow windows.
- Saved hyperlinks display a generic SVG thumbnail in the library, including links saved before this update.

## 2.0.93

- **Import Apple Notes directly from pasted iCloud hyperlinks (`https://www.icloud.com/notes/…`).**
  - Paste any Apple Notes "Share Note → Copy Link" URL right inside **Import Apple Notes…**, inside **Open a link** / **New hyperlink** (shows an **Import as native note** button), or simply press **`Ctrl+V` / `Cmd+V`** on the Home screen to import it straight into an editable native NoteComplete Markdown note.
  - Uses a persistent iCloud desktop session (`persist:icloud-notes`) so you sign into iCloud at most once, captures CloudKit protobufs or rendered iCloud Notes content (headings, checklists, formatting, links, tables, and inline images), and opens the native Markdown note automatically.

## 2.0.92

- **Fixed cut-off Sections sidebar in Print Preview.** Removed the inherited `.deck-picker` `max-height: 32dvh` cap so the left sidebar fills the full height of the dialog, with cleaner alignment, accent checkboxes, and non-wrapping line-range badges.
- **Two-click range trimming (multi-pass).** In **Trim blocks** mode, click a start line/block (paragraph, heading, list item, table row, code block, figure) and then an end line/block to take out everything between them (inclusive), with live hover range preview so you can quickly do multiple passes. Click the same block twice to toggle a single block, or press `Esc` to cancel an active start anchor.
- **Unified Print Preview for normal notebooks & no bare helper window.** Printing page-based notebooks now opens the full **Print Preview** dialog (with per-page checkboxes, click-to-exclude sheets, **Save PDF…**, and **Print…**), and the Electron native print helper window is now frameless and zero-opacity (`opacity: 0`, `skipTaskbar: true`) so clicking **Print…** opens only the OS print dialog without flashing a bare preview window behind it.

## 2.0.91

- **Reworked Print Preview GUI & fixed right-side scrollbar.**
  - Added NoteComplete SVG icons (`data-icon`) across the entire Print Preview dialog: header (`print`, `close`), toolbar (`invertPage` Reduced color, `scissors` Trim blocks, `hash` Up to line, `doubleCheck` Include all, `eyeOff` Exclude all), sections sidebar (`pages`), preview bar (`select`), and footer actions (`close` Cancel, `export` Save PDF…, `print` Print…).
  - Fixed the broken right-side scrollbar by wrapping `<iframe id="printFrame">` in an absolute-inset flex container inside a bordered preview pane (`grid-template-rows: minmax(0, 1fr)`), constraining the A4 sheet width cleanly (`min(210mm, calc(100% - 32px))`), removing negative horizontal overflow, and styling a clean thin scrollbar.
  - Added heading-level indentation and line-range badges (`L1–42`) in the Sections sidebar, live `~N pages` badge in the header, dynamic mode hint bar (`A4 · 210 × 297 mm`), and live sidebar refresh when filtering with **Up to line**.

## 2.0.90

- **Complete Print Preview menu.** Added **Trim blocks** mode (click individual paragraphs, tables, code blocks, lists, or figures in the preview to cross them out without removing the whole section), **Up to line** live trimming right inside the preview toolbar, **Exclude all**, **Save PDF…** directly from the preview (exporting the exact trimmed/ink-saver view), live `~N pages` page-break recalculation, and direct printing for page-based documents.

## 2.0.89\n\n- **Print preview looks like the printed page.** The document now renders as a centered A4 sheet with the same paper size, margins and type size as the printout, plus dashed page-break guides showing where each A4 page ends. Titles and Markdown headings match between preview and print, so nothing is surprised by a dark exam-style bar that never prints.\n- **Preview no longer clips its scrollbar.** The iframe sits full-height with no border radius or gap, so the right scrollbar runs the whole edge of the pane.\n\n## What's new in 2.0.88

- **Print preview now matches the printed page.** Print sends the document you see in the preview — with the excluded sections removed and preview-only styling dropped — so titles no longer show a dark exam-style bar in the preview that the printout doesn't have. Markdown headings are plain in both.
- **A cleaner, larger print window.** The preview uses nearly the whole screen, the section sidebar is wider with plain section names, the document scrollbar is no longer clipped, and the line-limit field and the meaningless Markdown/pages choice are gone. Pick exactly the segments you want; pages-as-shown printing stays under PDF/Print options.

## 2.0.87

- **Fixed the print preview panel showing on every screen.** An unconditional `display:flex` rule kept the closed print `<dialog>` visible over Home and the document view, and its Close button could not hide it. The panel is now shown only while open, so every window closes normally again.

## 2.0.86

- **Print now opens a real preview window.** File → Print… / Ctrl+P opens a large, scrollable **Print preview** with a section list beside the rendered document. Uncheck a section in the list — or click a section in the preview — to gray it out and leave it out of the print. **Reduced color** re-renders the preview immediately, and the **Print…** button lives in the preview window, styled like the flashcard and quiz dialogs.

## 2.0.85

- **Print now has its own options dialog.** File → Print… / Ctrl+P opens a **Print** dialog first, so you can print the pages as shown or the Markdown and notes styled, set **Print up to line**, choose which Markdown sections to include with **Choose parts to print…**, and turn on **Reduced color (ink-saver)** before the system print dialog opens.
- **Canceling the system print dialog no longer shows an error.** Electron reports a dismissed dialog as “Print job canceled”; that is now treated as a normal outcome instead of an `Error invoking remote method 'files:print-html'`.

## 2.0.84

- **Fixed a crash when opening the native Print dialog (Linux/Wayland).** Printing from a hidden BrowserWindow trips a GTK/Electron CHECK and kills the app; on older builds the dialog closed as soon as it opened. `printHtmlToPrinter` now opens a mapped, visible print window parented to the window that requested printing, waits for the compositor, and keeps the window alive until the system print dialog finishes.
- **Full prefab coverage for Reduced color (ink-saver) mode.** Added chromatic color detection (so dark slate arrowheads stay crisp), inline `style="fill:..."` support (R plots & Mermaid), and tailored ink-saving rules across all prefabs: Flowchart/UML/Graph boxes & nodes (white + corner color dot), Bar/Histogram/States/Timeline/R-math regions (distinct hatch/dot patterns at full opacity), Sticky notes (white body + colored corner fold), Textual analysis (underlines), and Truth tables.

## 2.0.83

- **Fixed native Print menu (`File → Print…` / `Ctrl+P`).** `printHtmlToPrinter` now properly awaits Electron's `webContents.print(options, callback)` callback instead of destroying the print window immediately before the OS print dialog appears.
- **Choose parts to print (trimmed Markdown).** Added **Choose parts to print…** under PDF/Print options so you can uncheck/cross out individual Markdown sections before printing or exporting Styled PDF (in addition to *Print up to line*).
- **Reduced color (ink-saver) mode.** Added a **Reduced color (ink-saver)** checkbox for Print styled & Styled PDF: keeps raster photos/screenshots in full color, converts solid highlight bars to colored underlines, removes heavy table/code/quote background fills, replaces colored flowchart/diagram box fills with white cards + a small colored dot in the corner, and replaces filled chart/plot regions with distinct hatching/dot patterns.

## 2.0.82

- **Fixed Markdown → ODT export (Euro-Office / LibreOffice).** Tables now declare explicit table width (`17cm`), per-column widths (`style:column-width` + `style:rel-column-width`), `table:name`, `<table:table-header-rows>`, and `TableRow` keep-together so Euro-Office/ONLYOFFICE no longer collapses tables into hundreds of blank vertical pages. Also rasterizes local/blob SVGs to PNG and clamps formula frame heights.

## 2.0.81

- **Reload from disk.** Added **File → Reload from disk** (also in the command palette) to re-read the active file from disk in both the Markdown/text editor and the normal document/notebook editor, preserving page or scroll position.
- **Command palette shortcut.** Changed the command palette shortcut from `Ctrl/Cmd+K` to **`Ctrl/Cmd+Shift+P`**.

## 2.0.80

- **Larger default PDF text size.** Markdown PDF exports now use a larger default body font size (`11.5pt`, `line-height: 1.52`) and scaled headings (`20pt` / `15.5pt` / `13pt` / `11.5pt`) for more comfortable reading and printing.

## 2.0.79

- **Ultra PDF display quality.** Added an **Ultra** quality mode (4× resolution, 48 MP budget, full re-render on zoom) in **View → Display quality…** and **Setup wizard → Performance**, and fixed zoom sharpening when re-rendering on zoom or enlarging pages from narrower widths.
- **Flowchart prefab.** Added an editable **Flowchart** diagram built on the visual UML editor with colored step cards (multi-line body), decisions, and start/end pills.
- **Tables, plots, and R figures.** Wide Markdown tables wrap inline code cleanly without clipping their right border, Exam plot legends sit clear of the y-axis, and long R figure titles wrap instead of clipping.
- **Generation guide.** Added PDF/print pagination guidance to keep tables and cohesive sections intact on one page whenever they fit.

## 2.0.78

- **R code blocks.** A final assignment now shows its value, and explicit output prints once.
- **Display math.** Pasted plain-language sentences in display formulas render as text instead of failing.
- **Markdown tables.** Tables placed right after a callout render as tables again.
- Home search keeps a single-column layout with a compact icon.

## 2.0.77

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

- **Custom highlight colors stay put while writing.** After TinyMDE's deferred formatting pass replaces the editor's highlight spans, `decorateTinyMdeLines` runs again to reapply each tag's color (verified `.red` and `_blue` stay colored before, during and after typing). The split preview also builds its map from the exact text it rendered, so the caret mirror cannot point at an earlier spot.
- **A space after a highlight tag is kept.** `=={_pink} hueco…==` now renders in the preview and editor like the core's ink dialect, instead of being left as text.
- **Highlight menu:** Normal highlight and Underline reveal their colour palettes on hover; Underline and Text colour are a side-by-side pair, each with its own palette.

## 2.0.68

- **Portable core builds again.** Applied `cargo fmt` to `page_pdf.rs` so the Rust formatting check in CI passes.

## 2.0.67

- **No caret jump or yellow highlight flash while writing.** The split preview's caret mirror waits for a source map built from the current text, and the deferred TinyMDE formatting pass accumulates dirty lines across keystrokes instead of losing them at the next edit. Verified: `=={.red}…==`, `=={_blue}…==` and a newly inserted `=={green}…==` keep their tag colors before and after the deferred pass.

## 2.0.66

- **Export submenus match the dialog.** The PDF kinds became a Pages item with an **Accompanying .md** checkbox (saves the Markdown and notes beside the PDF in one run), and the image formats are now three compact one-line buttons with SVG icons and no hint text. Both use the export items' icon layout; the styled Markdown PDF remains available for documents without pages.

## 2.0.65

- **Preview clicks still jump to the right source after a table or formula.** `alignStreams` compared the skip costs backwards and advanced the wrong stream, desynchronising source and preview from the first table onward; later DOM nodes then mapped to nothing. Undo/redo also restore the editor correctly: `setContent` runs the formatting pass synchronously (typing and deleting stay deferred).

## 2.0.64

- **Release builds work again.** `apps/desktop/html-pdf.test.mjs` still asserted a `data:text/html` print URL after the printer switched to a temporary file; updated to check the temp file and its cleanup. This test had blocked every installer workflow since 2.0.50.

## 2.0.63

- **Deleting is as fast as typing in long Markdown notes.** The formatting pass is deferred for every edit, not just character insertion; the caret is read before the deferred re-render and restored afterwards, so neither speed nor caret coherence is sacrificed (measured ~9 ms per Backspace and ~15 ms per typed character on a 940-line note).

## 2.0.62

- **Backspace and other edits keep the caret in place.** The rich editor's formatting pass is deferred only for plain `insertText`. Backspace, Delete, Enter, paste and IME run it synchronously: TinyMDE restores the caret from its line model then, and a stale model used to drop the caret at the start of the line after backspacing inside a formatted word. The `content-visibility` experiment on editor lines was removed as well.

## 2.0.61

- **The plain-editor fallback is gone.** With formatting deferred, the rich editor types at ~5 ms per key even on a 940-line note, so long Markdown files use TinyMDE again with no **Rich / Fast** toggle.

## 2.0.60

- **Long Markdown notes type fast in the rich editor.** TinyMDE's whole-document formatting pass ran on every keystroke (~180 ms per key on a 300 KB note, 940 lines). It is now deferred until typing pauses: editing runs at ~3 ms per key and syntax colours return as soon as you stop. Editor lines off screen use `content-visibility: auto`, and the preview's caret mirror no longer forces a full layout per key.

## 2.0.59

- **Spinner for long parses.** Find's whole-note indexing and big Markdown renders show a small spinner in the command bar only after three seconds of work, shared across overlapping parses and removed as soon as the last one ends (parse-spinner.js).

## 2.0.58

- **HEIC pictures in exported PDFs.** iPhone photos in notes from an iPad are decoded for PDF export, thumbnails and recognition as well as on screen. Offscreen renders embed a JPEG data URL, since a browser will not fetch a blob: URL from inside an SVG drawn as an image.
- **HTML pages that use Tailwind render fully.** The pinned Tailwind Play CDN script is vendored at build time and inlined into HTML documents that ask for it; the offline viewer's sandbox has no network (e.g. the SOI Studio study page).
- **New → Hyperlink…** keeps a website in Recent and opens it in the included browser. Its cache and sign-ins stay in the webview's persistent session; the browser toolbar's Clear cache for this site button removes just that site's data and reloads.
- **More Recent notes.** All entries are listed, a page at a time, with page numbers and ‹ › arrows under the cards (the old list stopped at 24).
- **Markdown split editor.** The mirrored caret comes back after the preview redraws while typing, selection is painted on each change, `=={*tag}…==` underlines keep their offsets, and mirror layout work is coalesced into one frame. Big notes rebuild their preview only after typing settles, so the editor stays responsive.
- **Hide tables in the preview.** A ▾ arrow in a table's bar collapses it to a short "rows hidden" line; ▴ brings it back. Independent of Put on page and filtering; the file is not changed.

## 2.0.57

- **One Select button for Recent.** The separate Batch transcribe and Batch OCR buttons are replaced by a single **Select** mode. Tick any notes, PDFs, Markdown and other files and act on all of them at once: **Export…** (a dialog picks PDF, NoteComplete project, Noteful, Noteful + Markdown or the original file per type), **Transcribe…** (audio recordings) or **Recognize…** (OCR). Transcribe and Recognize hand the chosen notes straight to their own dialogs; web links and archive members are skipped.
- **Global search hits open their files again.** A match in the "Search everywhere" bar called `.click()` on a child button the cards do not have, so nothing opened. It now clicks the card itself, which opens the Recent note or cloud file.

## 2.0.56

- **File paths in Ask AI answers are clickable.** A path written as plain text (`/home/you/Documents/NoteComplete/AI files/plantilla.pdf`, spaces included) now becomes a link that opens the file, like the links the AI already made itself. Files OpenCode saves are listed as links.

## 2.0.55

- **Ask AI (OpenCode) no longer loses files it makes.** A request that asked for a PDF ended with "returned no answer" and the file was deleted with the request's temporary folder. OpenCode may now write into `Documents/NoteComplete/AI files`, files made there are named in the answer, and a run that ends on a tool call still shows its last message instead of failing.

## 2.0.54

- **One PDF export entry.** The Export menu's separate "PDF" and "Markdown + notes (PDF)" buttons are now a single **PDF** item. It opens a small menu (Pages as shown / Markdown + notes, styled), or simply runs when only one of them applies.
- **Ctrl J opens Ask AI in Markdown and text documents** too, not only in notes with pages.

## 2.0.53

- **Markdown → Word/ODT with LaTeX no longer breaks.** Formulas that start with a digit (`$1\;bit$`, `$1$`) were skipped by the formula finder, which shifted the pairing of every later `$` and made the text between two formulas become a picture; the converted document then showed pages of raw base64. Formulas now follow Pandoc's rule (so `$5 and $6` is still money). Also, `==highlights==` (including `=={green}$1$==`) no longer leave literal `==` in the Office document, and formula pictures are drawn at 3× for sharper output.

## 2.0.52

- **Large Markdown PDFs work again.** The desktop printer was loading the generated HTML as an oversized `data:` URL (Chromium's `ERR_INVALID_URL`). It now writes the HTML to a temporary local file and loads it with `file://`, so exporting `SOI_texto` and other big notes succeeds. The temp file is removed after printing.

## 2.0.50

- Fixes: Tab in the document Markdown editor, LaTeX underlining, `*mint`, flat prefab handle, styled multi-page Markdown PDF with recoverable source, Mermaid prefab, SVG import/pills and zoom viewer.

## 2.0.49

- Faster zoom (coalesced commits, no layout read per sheet), an off-by-default setting to re-render PDF pages on zoom, Table prefab choice, prefab ⋯ handle, `num` → `nº` in math adaptation, and PDF maths with embedded KaTeX fonts.

## 2.0.48

- **Notes Tab, styled Markdown PDF, Euro-Office LaTeX and cloud saving**: Tab again indents in the Markdown notes editor even with Chinese input on (the IME no longer swallows Tab with an empty candidate list). The Export dialog's *Markdown + notes (PDF)* prints the document and its notes with all marks, colours, maths, figures and pinyin through the Chromium print path. Euro-Office receives maths as PNG pictures. *Saving to cloud…* uploads the exported file to a connected cloud with a browser fallback.
- **Selection popup and menus**: blinking preview caret, line numbers that do not steal margin space, Underline in the selection bar, and scrollable context menus.

## 2.0.47

- **Underline in the selection bar.** The popup that appears over selected text in the Markdown editor now has *Underline* in its **Format** row, next to Bold, Italic, Highlight and Inline code. On a formula, it wraps the whole `$…$` expression, so the LaTeX still renders.
- **Scrollable menus.** A context menu taller than the window now scrolls inside itself; wheeling over it scrolls instead of closing it (wheeling outside still dismisses it).

## 2.0.46

- **Polish for the Markdown split editor.** The preview's typing indicator is now a 1-pixel line that blinks like a text caret (and stays still when reduced motion is preferred). Line numbers now sit inside each pane's existing margin, so turning them on no longer narrows the text.
- **Underlining LaTeX works.** Highlighting visible formula text wraps the whole `$…$` expression instead of putting `==` inside the math, so KaTeX keeps rendering it. Underline and Normal highlight are also in the editor's right-click menu, next to Insert prefab and Paste.

## 2.0.45

- **Markdown split editor: the two sides follow each other.** Selecting text in the editor marks the same words in the preview; selecting or clicking in the preview moves the editor's caret to the matching place. A thin caret appears in the preview while you type and fades 20 seconds after the last keystroke.
- **Line numbers in both panes.** The `#` button in the document bar shows source line numbers beside the editor and beside the rendered preview. The choice is remembered on this device.
- **Underline from the highlight menu.** The highlight dropdown now has a direct *Normal highlight* and *Underline* entry (`=={_}text==`), alongside the colour fills, coloured underlines and text colours.

## 2.0.44

- **Tab indents in the Markdown notes editor.** Pressing Tab in the notes editor now inserts two spaces at the caret instead of moving focus to the Home button. With a selection, Tab indents every selected line by two spaces and Shift+Tab outdents them.

## 2.0.43

- **Reorder notebook pages from AI/MCP (`move_page`).** The NoteComplete MCP can now move any page to a new display position (`move_page(path, from_page, to_page)`), keeping a backup when editing in place and returning a preview of the page in its new place. AI study workflows can restructure or rebalance crowded notes instead of rebuilding them from scratch.
- **Stricter layout rules for AI-generated handwritten notes.** The bundled skills now require a `page_layout` check before placing prefabs or text boxes, with 24–32 page units of clearance from every existing box, and document how to reorder pages, use pre-run editable R prefabs, and keep KaTeX math boxes pure LaTeX at size 20–22 with prose labels in ink.

## 2.0.42

- **Clickable local file links in Ask AI and on notebook pages.** Local `file://` links, bare absolute paths, paths with spaces or parentheses, and `#page=N` jumps now survive Markdown rendering in Ask AI and Scratchpad and open directly at the target page; `file://...#page=N` links on notebook pages open the linked file too.
- **Open notes reload after AI expansion.** Expanding an already-open notebook via AI/MCP now reloads the updated file cleanly from disk when there are no unsaved edits.
- **3-way AI document format setting (`Both` by default).** Reworked *Prefer Markdown* into *Both ink & Markdown (AI chooses)*, *Markdown only (+ prefabs)*, and *Handwritten ink only (+ prefabs)* across Setup, AI tools, MCP instructions, and bundled skills.
- **Noteful ↔ `.nfedit` text box conversion & `.nfedit` default for MCP.** Editing a Noteful-imported text box now converts it in place into an editable `.nfedit` text box (supporting KaTeX math `∑`) in one undo step, and MCP notebooks default to `.nfedit` so interactive prefabs and KaTeX math are preserved.

## 2.0.41

- **Edit or resend any question in Ask AI.** Hover over a question you asked and click its pen button (also visible on touch devices) to put the question and its attached pictures back into the input box. Edit it, or switch to another AI tool or model, and send to ask again from there (dropping that turn and everything after it); press *Esc* or click *Cancel* to keep the conversation as it is.

## 2.0.40

- **Ctrl+click opens a tab behind the one you are in.** Ctrl+click (or middle click) on a note in Home or a Moodle file opens it in a new tab and leaves you where you were, as a browser does. The new tab loads in the background; click it in the tab strip when you want it.
- **Animations.** Menus, dialogs, side panels, Home's cards, pages and scratchpad conversations now fade and slide in as they appear. Turn them on or off in *View → Animations* or in *Setup → Look*. *View → Animation speed…* (also in Setup) has two scale bars, one for menus and dialogs and one for lists, pages and panels, from 0.25× (quicker) to 3× (slower). Animations start off when the system asks for reduced motion.
- **Chinese look-ups no longer push the menu around.** When the page menu finds Chinese in a picture after it has opened, the *Look up* entries are added at the bottom, so what is under the pointer stays put. A menu that grows past the window's edge scrolls instead of moving.
- **Scratchpad conversations fold.** Each conversation has an arrow in its header (down: open, right: folded); clicking it or the title folds the conversation to its header. *Collapse all* / *Expand all* sits at the bottom of the window. Folded conversations stay folded the next time.

## 2.0.39

- **Long titles in Saved resources slide to their end.** Hovering a scratchpad conversation whose title is cut short now slides the whole title into view, ending on its last word, and slides it back when you move away (before, it slid an empty box and the end stayed hidden).
- **Scratchpad is in the Study menu again.** *Study → Scratchpad…* opens the AI conversations kept with the note. Its window no longer carries an explanation paragraph, and its list fills the window and scrolls to the end at any size.
- **Image… | Text side by side in the page menu.** Right-click a page: *Image…* and *Text* share a line like *Prefab* | *Shape* (the full names show on hover).
- **Arrows point where submenus open.** A submenu that opens to the left (*Prefab*, or any one flipped at the screen edge) has its arrow on the left, pointing left; the arrow keys follow the same direction.

## 2.0.38

- **Page menu: Insert image before Insert text.** Right-click a page: *Insert image…* comes before the text entry, now called *Insert text here* (was *Type text here*). A menu order you saved yourself stays as it is.
- **Side-by-side entries open their submenus on their own side.** *Prefab*'s list opens to the left of the menu and *Shape*'s to the right, so neither covers the other half (each flips only when the screen has no room on its side).

## 2.0.37

- **Right click → Cut, Copy, Paste in every text field (desktop).** Any editor or field — Markdown documents, Notes, HTML and code, Ask AI, dialogs — has the usual menu with Undo, Redo, Cut, Copy, Paste, *Paste as plain text* and Select all; on selected text elsewhere, Copy. The app's own menus (pages, prefabs, diagrams) still come first where they exist.
- **Paste pictures into every editor.** Besides pages, Markdown documents and Notes: figure notes take pasted or dropped pictures as Markdown, and the HTML source editor takes them as `<img>` tags with the picture inside.
- **Shorter page menu.** Right-click a page: *Page before* | *Page after* share one line, *Page size…* | *Drag borders* the next, and *Prefab* | *Shape* sit side by side (when they are next to each other in your menu order).

## 2.0.36

- **Recent's Type filter has NoteComplete (.nfedit).** NoteComplete's own notebooks can be shown on their own, like PDF or Noteful.
- **Send to which notebook? shows its labels in full.** *Open here*, *Open* and *Recent* beside each notebook were cut short (2.0.35's dialog wrapping squeezed them); dialogs still keep long titles inside, now without shrinking small labels. The cloud guide no longer grows past its window with a long title.

## 2.0.35

- **Dialogs keep their text inside.** Long words with nothing to break at (note titles such as `Manual_Completo_Estadistica_…`, paths, addresses) wrap inside every dialog instead of running out of it: the automatic-save card, the cloud guide and the rest.
- **Any text cut short slides on hover.** Every name or title that ends in "…" because it does not fit (scratchpad titles, dialog headings, list rows, as tabs and Recent already did) slides to show its end while the pointer is on it, and slides back after. Nothing moves with reduced motion turned on.
- **NoteComplete Send lists the open notebook once.** The open notebook now carries its file, so it no longer shows up again under Recent in the extension's menu.

## 2.0.34

- **NoteComplete Send, a browser extension (Chromium, Chrome, Brave, Edge, Vivaldi).** Right click a picture, link, selection or page → *Send to NoteComplete*: it goes to the notebook open in NoteComplete's front window by default, or to any other open notebook, a Recent one (opened for it), or *Choose in NoteComplete…*. The extension button opens a send window you can drag files into. Pictures go onto the current page (GIFs stay animated), PDFs become pages at the end, text/HTML/Office files go into the notebook's Markdown notes. Set it up in **Help → Setup wizard → Modules → Browser extension** (it registers a helper with your browsers and downloads the extension from [NoteComplete-send](https://github.com/Emefedez/NoteComplete-send)); NoteComplete starts if it is closed.
- **Ask AI with Antigravity can use the NoteComplete tools again.** Answers said "server notecomplete is not allowed in this context": the model tried to browse the server's resources, which Antigravity refuses there, and gave up. Every AI tool is now told to call the tools directly, and Antigravity no longer gets the server twice when its own settings already have it.
- **Ask AI's head no longer breaks into uneven rows.** The tool and model lists have their own row (the lists shrink first), and the *Send* row is one line that drags sideways when the window is narrow.

## 2.0.33

- **Animated GIFs stay animated.** A GIF opened as a document, imported onto a page (Insert, paste, drop) or saved in a Noteful note keeps its own bytes instead of becoming a still PNG; WebP and animated PNG (APNG) are kept as they are too.
- **HEIC/HEIF photos open and import.** iPhone photos (`.heic`, `.heif`) open as documents and go onto pages, decoded to JPEG; `.jfif` and `.apng` are recognized as well, and every image format is listed in Open with, the file pickers, Drive, Dropbox and the Android/web share targets.
- **Pictures in Markdown documents and Notes.** Paste or drop a picture file into a Markdown document being edited or the Notes (`N`) panel, or use the new picture button in its bar: it goes in as an embedded `![name](data:…)` picture, so the file keeps it wherever it is opened (GIFs still move).

## 2.0.32

- **Single-row draggable Notes (`N`) sidebar header & toolbar with edge fades.** Reorganized the Notes sidebar actions (`+ Page`, `Preview`, `Follow`, `中`/`笔`, `?`) into a clean single-row click-and-drag scrollable strip with dynamic left/right fade masks (and `×` always pinned at the rightmost edge), plus made the Markdown command bar below it a single-row draggable fading strip too so neither ever wraps into two rows.

## 2.0.31

- **Attach files directly in Ask AI (`+` button):** Attach multiple notes, PDFs, Markdown, Office files, or images with automatic MCP & directory access.

## 2.0.30

- **One-click paste AI-generated tables as Table prefabs** directly from Ask AI chat onto the current page (or into Markdown).

## 2.0.29

- **Apple Notes import (`Import, export and share…` → `Import Apple Notes…`):** Direct `NoteStore.sqlite` reader (protobuf + CRDT tables, headings, checklists, highlights, hashtags, nested folders) and `.zip`/HTML/Markdown export importer.

## 2.0.28

- **Fixed `Ctrl+Click` / middle-click opening a blank Home tab instead of the clicked document.** `tabs:new` now passes the actual file path string instead of the boolean return of `openablePath()`.

## 2.0.27

- **Word-by-word (`Ctrl + ←/→`) and line-start/end (`Alt + ←/→`) navigation & selection** in editable fields (with `Shift` to select).

## 2.0.26

- **Fixed Moodle Grades (`moodle:grades` `TypeError: fetch failed`)** via `gradereport_overview_get_course_grades` REST API + graceful HTML fallback.
- **Interactive Moodle MCP tab** (live connection status, **Test Moodle API**, **Copy live Moodle context (MD)**, and MCP JSON + Docs cards).
- **Optional Cloud Providers card in the Setup Wizard** (Google Drive, Dropbox, Moodle, GitHub, Nextcloud/WebDAV).

## 2.0.25

- **Fixed Moodle toolbar buttons** (`Open in browser`, `Moodle tools`, `Queue`, `Back`, `Sign in again`, `Refresh`, `Disconnect`, search).
- **Fixed nested `$...$` in Math Adaptation** and added **`Shift + Right-click`** instant Math Adaptation for non-Chinese selections.
- **Fixed dialog action button wrapping** (`.ocr-actions`, `.quality-actions`).

## 2.0.24

- **Fixed horizontal toolbar expanding when popping the tool settings panel (e.g. pressing `P` twice).** Inline styles for `#toolOptionsMirror` now match its `data-mirror-id` descendants so the toolbar stays at its compact single-row height.

## 2.0.23

- **Expanded Math Adaptation shorthands & cheat sheet.** Added sets & logic (`forall`/`paratodo`, `exists`/`existe`, `isin`/`pert`/`in RR`, `notin`, `emptyset`/`vacio`, `union`/`cup`, `inter`/`cap`, `subset`/`subseteq`, `RR`/`NN`/`ZZ`/`QQ`/`CC`), `abs()`/`floor()`/`ceil()`, upright math functions (`ln`, `log`, `sin`, `cos`, `tan`, `exp`), `partial`/`nabla`, and operators (`===`, `=/=`, `<>`, `-+`, `<<`, `>>`, `...`, `propto`) — all searchable in the bilingual cheat sheet.
- **Removed the website welcome note.** The web app now opens directly on Home.
- **Refreshed README & modern screenshots** and fixed the CI regex test for the multi-row selection bar.

## 2.0.22

- **On-demand Math Adaptation (shorthand → LaTeX) & thematic selection hover bar.** Highlight math shorthand in any editable field (Notes, Markdown editor, Math Bar, text boxes) and click **Adapt math** / **Adapt block** in the new multi-row thematic hover bar or right-click menu to convert it to coherent LaTeX.
- **Searchable bilingual Math Notation & LaTeX Cheat Sheet.** Open `?` from the selection bar or Math Bar to search in English or Spanish and see custom notation, equivalent LaTeX syntax, and live KaTeX previews side by side.
- **Moodle polish: course images fixed (on by default), hide/restore courses with an eye icon, and fixed SSO password caching.**
- **Ask AI prompt escalation.** Ask AI focuses on the current page first, then proactively checks nearby pages, the rest of the note via MCP, and related files/web knowledge when needed.

## 2.0.21

- **Official Moodle Mobile API login (`admin/tool/mobile/launch.php`) & Sign in again button.** Moodle SSO sign-in now captures the long-lived Moodle Mobile Web Service token via `moodlemobile://token=…` (stored encrypted on device, with automatic fallback to SSO cookies) and no longer mistakes logged-out guest pages for a completed sign-in. Added a **Sign in again** button in the Moodle bar to clear stale cookies and force a fresh login.
- **Richer Moodle tools (submission status, REST announcements & `.ics` calendar feed).** Upcoming deadlines now check whether assignments and quizzes are already submitted or completed (`mod_assign_get_submission_status` / `mod_quiz_get_user_attempts`), show countdowns and status badges, fetch full forum announcement discussions (`mod_forum_get_forums_by_courses` + `mod_forum_get_forum_discussions`) with course, author, date, and preview snippets, feed all of this into Moodle Ask AI, and optionally merge/cache a private Moodle `.ics` calendar export URL (with Galician/Spanish/English event classification).
- **One-click Euro-Office prerequisite setup in the Setup Wizard.** Automatically install `pasta` (`passt` + `uidmap` / `subuid` / AppArmor fix) on Linux, enable **WSL2** on Windows, or install & start **Podman** via Homebrew on macOS directly from the Euro-Office module card.
- **Cloud back buttons on the left, matching Recent folders.** Moved Back (and folder-up) buttons to the left beside the heading across Google Drive, Dropbox, Moodle, GitHub, Nextcloud/WebDAV, and Internet Archive, showing them only when inside a folder/course/repository.
- **Fixed:** rotating a Moodle `sesskey` no longer caused courses to disappear as "No enrolled courses found"; download tokens are strictly restricted to same-origin `https:` Moodle URLs.

## 2.0.20

- **Collapsible folder sidebar.** The folder/group sidebar now has a collapse/expand arrow in its heading: collapse the folder list vertically inside the Pages panel or tuck the left sidebar into a slim rail beside HTML, text, and web documents, remembered across sessions.

## 2.0.19

- **Sent images stay visible in AI chats.** Images attached or pasted into Ask AI, Quiz explanations, and Flashcard Ask AI now remain shown inside your sent message bubbles until you start a new conversation, click to enlarge in the image viewer, and are preserved when saving to or reopening from the Scratchpad.
- **Home type filter simplified.** Removed the legacy `NotePart` and `NoteComp` entries from the Home file-type filter; legacy `.notepart` and `.notecomp` files still appear and open normally alongside other files.

## 2.0.18

- **Find (Ctrl F) finds formulas.** A search such as `B(n,p)` used to split into the letters b, n and p, each also matching any word that starts with it, so nearly every page came up. A term written without spaces with signs inside (`B(n,p)`, `P(X≤3)`, `x-ray`) is now searched as one, also where the PDF or the handwriting recognition broke it into pieces; a single letter matches only that letter.
- **Match case, whole word and regular expressions, as in VS Code.** The Find field has **Aa**, **ab** and **.\*** toggles on its right (Alt C, Alt W, Alt R), remembered between searches; an invalid regular expression is marked on the field. Accents are still ignored.
- **Fixed:** with Chinese input on, its 中 button sat over the Find field and covered the text; it is now in the field's own row of buttons.

## 2.0.17

- **Several infinite canvases in one note, turned like pages.** A canvas note can now hold any number of canvases: **New canvas** below the last one, **Pages → Insert canvas**, or right-click **Insert canvas before/after**; drag them to reorder. Each canvas grows on its own as you write near its edge.
- **Rnote infinite canvases open whole.** An infinite Rnote note is no longer cut into format-sized pages (which split handwriting crossing a page edge and scattered notes over mostly empty pages): it opens as one canvas with everything where it was drawn, as in Rnote, and keeps growing in NoteComplete. All the PDF pages Rnote imported are kept, as one vector background (before, only one per page survived). Fixed-size Rnote notes still open as pages.

## 2.0.16

- **Rnote covers.** Rnote notes get a cover on Home right away: their ink drawn small on the canvas colour, with PDF pages as white sheets (a generic Rnote cover when the note is empty or too large); the real first page replaces it once the note has been opened.
- **Model Explorer names fit the panel.** Long names (such as "Textual Analysis: Sistema de Reservas (p. 1)") were cut off at the panel's edge; they now end in … and slide to show the rest on hover, like folder names on Home.
- **README brought up to date** with Rnote, `.notecomp`/`.notepart`, R formats, Moodle, Home search, folder browsing, One of each, ODT export, T3 Code failover and the MCP's Drive tools.

## 2.0.15

- **Rnote notes open in NoteComplete.** `.rnote` files open as editable notes like Goodnotes and Notability notebooks: pen strokes stay ink, shapes, text and pictures come along, PDF pages Rnote imported become page backgrounds, and the canvas colour is kept. An infinite canvas is cut into pages, each PDF page together with the notes written beside it.
- **Folders show their subfolders and every file.** A folder opened from disk is browsed on Home one level at a time (subfolder cards, the path in the heading, Back goes up). Files NoteComplete can't open are listed too, marked as such; clicking one opens your system's **Open with** app chooser.
- **One of each for Drive and Dropbox.** A new Home filter chip (on by default) shows same-named items, such as the copies Noteful backups leave, as one card with a ×N count; opening it lists every copy, newest first, to choose from.
- **Google Drive tools for AI agents.** The bundled MCP server can search, list, download, upload, move, rename and trash Drive files, find duplicates and merge folders (a dry run first; nothing is deleted, only trashed). Sign in once with `drive_connect` or `noteful drive-login`.
- **Fixed:** imported notebook pages with a coloured background drew a broken background PDF.

## 2.0.14

- **Moodle file-type organization, filter pills & icons.** Moodle course sections and folders now group resources into vertically listed file-type subcategories with grid content underneath — **PDF (`.pdf`)** first, then **R (`.R` / `.Rmd`)**, **Office**, **Code & Notes**, **Images & Media**, **Archives**, **Folders**, **Files**, and **Activities & Links** — each with its corresponding icon and color badge plus dynamic filter pills.
- **Moodle polish & SSO autofill.** Added encrypted remember-login/autofill in the Moodle SSO window, full Moodle 4.x `core_courseformat_get_state` + sub-section loading so every Tema and document appears, redesigned Moodle cards with **Show images** persistence, SVG browser icon in the Moodle sidebar, and hover marquee scrolling for overflowing folder titles.
- **Convert directly to OpenOffice / OpenDocument (`.odt`).** Added **File → Export → OpenOffice (.odt)…** in the normal editor, supporting both **PDF Move Tool** extraction (editable text frames placed at their exact coordinates on each page, with optional page background) and **Direct visual pages**, with 1-click **Save .odt** or **Convert & open**.

## 2.0.13

- **T3 Code integration & automatic AI harness failover for document generation.** Added **T3 Code** as a selectable AI harness (with 1-click cross-platform installer and automatic on-demand start / idle auto-close matching R Commander Studio). AI document generation now routes through T3 Code and automatically hands off the orchestrator chat and regenerates remaining subagents on the next harness in your **Harness failover priority** list (configurable in **Setup wizard → AI** and **Help → Connect AI tools…**) whenever a harness errors out or hits usage limits, without losing completed work.
- **Moodle Cloud section, UVIGO Moovi SAML2 SSO & Student Assistant sidebar.** Added **Moodle** to Home → Cloud and the Setup Wizard with a built-in **Moovi — Universidade de Vigo (UVIGO)** SAML2 SSO preset (plus custom Moodle servers & tokens), course/section/folder navigation, single & bulk download, external browser launch, and the **Moodle tools** sidebar (deadlines, grades, forums, Ask AI, MCP configs).
- **Global Home search bar.** Added a unified search bar at the top of the Home screen that searches across **Recent**, all currently enabled **Cloud** providers, and the currently chosen **Moodle** course at once.

## 2.0.12

- **Open with for R scripts (`.R`, `.Rmd`, `.qmd`), matching Euro-Office.** Creating or opening an R script no longer forces R Commander Studio every time. You can now choose **Text view (code editor)**, **R Commander Studio**, or **Ask each time** (with the same **Open with** picker popup, `1`/`2` shortcuts, and *Remember for R scripts* checkbox) in **Setup wizard → Modules → Math & R → R Commander Studio**, **Math Mode & R Bridge settings**, and right-click **Open with ▸** menus.

## 2.0.11

- **Bundled skills in desktop installers & Modules card.** Fixed `apps/desktop/package.json` so `skills/notecomplete-*` and `noteful` share a single `extraResources` array in every desktop installer, and added one-click **Install skills** support to the Setup Wizard → Modules **AI tools connection** card when harnesses are already connected.
- **Math Mode hidden on Home & error-safe.** Math Mode no longer opens or toggles on the Home screen, hides automatically when returning to Home, and safely guards plot/insert actions against missing pages.
- **New R Script or Workspace dialog polish.** Fixed the oversized header SVG icon (now neatly aligned at 18×18 px) and removed the non-functional "zero-bloat embedded" selector from the New R dialog and R Bridge settings.

## 2.0.10

- **Edit prefab… in Euro-Office right-click menu.** Right-clicking a NoteComplete prefab image inside Euro-Office (whether inserted via MCP or converted from Markdown) now offers **Edit prefab…**, opens NoteComplete's native prefab editor, and updates the image in place inside Euro-Office.
- **Audio-to-ink timestamp exposure in MCP.** Added `page_audio_timeline` (and `audio_windows` + `needs_page_image` on `page_text`) so AI agents can correlate ink writing bursts with audio recording timestamps and automatically fall back to `page_image` when OCR text is absent.
- **Bundled agent skills & Connect AI harnesses in Setup Wizard.** NoteComplete now bundles three agent workflow skills (`notecomplete-audio-notes`, `notecomplete-markdown-prefabs`, `notecomplete-handwriting-study`) and installs them automatically when connecting Claude Code, Codex, Antigravity, or OpenCode. The **Setup wizard → AI** step now includes the Connect AI harnesses & skills controls directly alongside the default assistant and Markdown preference.

## 2.0.9

- **MCP prefabs for Markdown, HTML & Euro-Office.** `add_prefab` now inserts NoteComplete prefabs into Markdown (`.md`/`.markdown`/`.txt`), HTML (`.html`/`.htm`), notebook Markdown notes (`target: "notes"`), and Euro-Office documents (`.docx`, `.pptx`, `.odt`, `.odp`), with support for `position`, `after_heading`, and `replace_placeholder`. Markdown and HTML prefabs embed `data-nc-prefab-spec` so they remain double-click editable in NoteComplete.
- **New `create_markdown` MCP tool.** AI agents can create standalone Markdown documents with inline editable prefabs in one step using `<!-- PREFAB:key -->` or `{{prefab:key}}` placeholders.
- **Prefer Markdown (.md) for AI-generated documents setting.** Added a toggle in **Help → Connect AI tools…** and **Help → Setup wizard…** (AI & Modules steps) backed by `mcp-settings.json` so connected MCP agents default to Markdown documents with embedded prefabs instead of handwritten notebooks.

## 2.0.8

- **Type math the way it looks.** The Math Mode bar now reads x³, x⁻¹, x₁, ×, ÷, −, √, ∛, π and ½ as typed or pasted, so *x³ + 6* works instead of failing with "Unsupported symbol ³". Graphs read them too, and log₂ 8 (or log_2(8)) now works without the backslash.
- **The Math badge lines up.** The "∑ Math" label at the left of the Math Mode bar is now as tall as the formula box and buttons next to it, instead of a short strip.

## 2.0.7

- **Theme editor.** **View ▸ More themes…** now has **Edit colours**, as in R Commander Studio: each colour of the interface (panels, bars, menus, behind the pages, buttons, text, accent, lines…) with a colour picker and its hex code. Changes show at once and are kept with the chosen theme; **Reset colours** goes back to the theme's own. **Copy JSON** and **Paste JSON…** keep or share a theme, and a theme copied from R Commander Studio pastes in too.
- **A larger Setup wizard.** The window is bigger and the theme cards sit five to a row, so the Look step shows every theme without scrolling.

## 2.0.6

- **Back from Euro-Office to your Markdown.** After opening a Markdown file (such as *backlog.md*) in Euro-Office, **Open as text** at the far right of the bar takes you back to it: the same file, where it is saved, with its prefabs still editable and any edits you had not saved yet. Before, there was no way back.
- **Ctrl shortcuts work inside Euro-Office.** The editor took every key, so Ctrl S did not save and Ctrl O, Ctrl N and Ctrl 1–9 did nothing while you were typing in a document. They now work as everywhere else in NoteComplete (Ctrl S saves the document). The editor's own shortcuts (undo, copy, paste, bold, links, find…) are unchanged.

## 2.0.5

- **The ? button lets go when the cheat sheet closes.** Closing an editor's cheat sheet with its × or Escape left the ? button looking pressed until it was clicked again. It now shows pressed only while the cheat sheet is open, in the UML, chart and prefab editors, the text documents and the notes.

## 2.0.4

- **Search the tools in the chart editor too.** The brushes of state and timeline charts have the same search box as the UML editor's tools: type to show only the matching ones, Enter takes the first, Escape clears it. (The algorithm editor's list already had its own search.)

## 2.0.3

- **Typing in a UML diagram no longer opens the notes.** Pressing N (or ?, or a tool's number) while typing a name, an attribute, the PlantUML text or the diagram's notes now just types the letter.
- **Click a relation to write on it.** A click on the middle of a relation starts renaming it. A click near either end lets you type the text at that end, such as a multiplicity like `1..n`, which is saved and drawn by that end. Right-click also offers **Multiplicity at the start / end**.
- **Edit a class right on the diagram.** Double-click a class's name to rename it, or an attribute or operation line to edit just that line (as `- name: String`). Enter keeps it and starts a new line below, an emptied line is removed, and a double-click under the last line adds one.
- **Relations are easier to catch.** Clicking or right-clicking a few pixels from a line inside a system boundary or package now takes the line, not the box behind it.
- **One Path choice instead of Straighten and Make rectilinear.** Right-click a relation, then **Path**: a straight line, right angles, or **Around other boxes and lines**, which finds a right-angled way that goes around the other elements and crosses as few other lines as it can.
- **Cleaner bends.** A bend dragged onto the point next to it, or onto the straight line between its neighbours, goes away. Bends also snap to 45°, as well as to level and upright.
- **Move lines without bending them.** Drag a level or upright stretch between two bends to slide it sideways while its corners stay square. Hold Shift and drag a line to move all of its bends together.
- **A search box for the tools.** Type in the left sidebar to show only the tools whose name matches, and press Enter to take the first one.
- **The connect arrow sits at the top right corner**, just outside the element, as in Visual Paradigm.

## 2.0.2

- **More themes.** Dracula, VS Code Dark+, One Dark Pro, Nord, Tokyo Night, VS Code Light+ and Solarized Light, the themes of R Commander Studio, join Light, Dark and Follow the system. Pick one in the Setup wizard's Look step or in **View ▸ More themes…**; each card shows the theme in its own colours, and the change shows at once, code blocks included.

## 2.0.1

- **Open in Euro-Office from the Markdown editor works.** The button did nothing for Markdown files, because the file's name was read without its `.md`. It also works for a new Markdown note that was never saved (it goes as *Untitled.md*), and it no longer asks to discard unsaved edits, since they go along to Euro-Office. A message says it is opening, as Euro-Office can take a while to start.
- **One prefab icon everywhere.** Insert prefab in the Markdown editor's toolbar and right-click menu now uses the same graph icon as Insert prefab on pages and in menus.
- **Clearer table headers.** A table's header had a small blue ▲/▼ and a grey ▾ that both looked like arrows. Now the only arrow is the sort one: ↑ or ↓ in the accent colour on the sorted column, ↕ when you point at another column. Filtering by values is a funnel icon of the same size.
- **Number keys in the New note menu.** Its choices are numbered 1–9 like Import, export and share: press the number to choose, or use the arrows.

## 2.0.0

- **Every prefab in Markdown.** UML and Visual Paradigm diagrams, charts, algorithms, number lines, truth tables, sticky notes, R figures and the rest now go into Markdown the way stroke order already did: from the new **Insert prefab** button at the end of the Markdown editor's toolbar, or by right-clicking in the text and choosing **Insert prefab…**. It works in the document editor and in the Notes panel. Each one shows as a pill in the editor and as the figure in the preview; double-click it or right-click it to edit it again in its own editor. The Table card puts in a Markdown table.
- **Prefabs show in Euro-Office.** When a Markdown file is opened in (turned into) Euro-Office, its prefabs go in as pictures, so the Word document shows them. They are read-only there; edit them in NoteComplete. Pictures saved beside the Markdown file come along too.
- **Euro-Office from the Markdown editor.** The editor's toolbar, and its right-click menu, have **Open in Euro-Office**.

## 1.2.99

- **R Commander Studio aesthetic for Math Mode & R Bridge.** Restyled the Math Mode & R Bridge settings dialog and formula bar with crisp squarer corners (3–4 px), flat underline IDE tabs, uniform 28 px buttons with inline icons, and monospace package badges.
- **Click Math output to copy.** Clicking the Math Mode formula output box copies the generated formula/LaTeX directly to the clipboard.

## 1.2.98

- **Textual Analysis polish.** New Textual Analysis prefabs now start blank instead of prefilled with an example; Extracted Text and Description cells expand vertically on click to show their full text cleanly; highlight colours now use a rounded pill swatch with 12 pastel presets plus a custom picker.
- **Grab from Textual Analysis in UML & bidirectional linking.** The UML editor now includes a scrollable, collapsible **Textual Analysis** sidebar to relate any analysis prefab in the note or a `.json` analysis file, sync missing classes/attributes/operations, group parameters/attributes (including promoting multi-valued attributes like `numeroTelefono` to `NumeroTelefono` with `- numeroTelefono`), and create a linked Textual Analysis or UML diagram directly from the other.
- **Collapsible prefab sidebars.** Left and right sidebars in the UML editor and prefab editors now have arrow edge tabs (like the Pages panel) to collapse and expand them.
- **Help → Check for updates (branch)…** Renamed from *Update from a branch (beta)…* to match *Check for updates…*.

## 1.2.97

- **Cancel resizing by dragging.** Resizing a page by dragging its borders now has a × next to Done. It puts the page back to the size it had before you started dragging, however many drags you made; Done and Esc still keep the new size.
- **Euro-Office first-launch hint.** Only show "(first launch builds fonts, ~45 s)" when Euro-Office has not yet generated its fonts, instead of on every slow cold start.

## 1.2.96

- **Show in folder (desktop).** Right-click or open the `⋯` menu on any file in Recents to reveal it in your system file manager, or choose **File → Show in folder** while a file is open.

## 1.2.95

- **UML editor: workspace tabs.** Several diagrams open at once in tabs above the editor; "+" starts a new diagram of any kind and the list button opens the note's other UML diagrams. Each tab keeps its own undo, selection and zoom, Ctrl+Page Up/Down switches, and open tabs are remembered per note.
- **Study → Generate quiz (AI).** The former *Quiz me* is renamed to match Create exam (AI) and Solve exam (AI).

## 1.2.94

- **Beta updates from a branch (Linux AppImage).** **Help → Update from a branch (beta)…** builds any branch of the repository on this computer (git, Rust, Node.js, Python and squashfs-tools needed) and installs it in place of this copy, to try changes before they are released. Nothing is replaced unless the build succeeds, the previous copy is kept as `NoteComplete.AppImage.previous`, the top bar shows the build's progress, and **Back to the latest release** returns to normal releases. Normal release updates are unchanged.
- **UML editor: softer "not recommended" hint.** The warning box in the full editor is now a faint yellow tint on the palette.

## 1.2.93

- **Smooth Euro-Office scrolling and typing.** Euro-Office's Word, Slides and Visio editors repaint from a loop that waits at least 40 ms between frames on desktop, so scrolling and the caret moved at 20 to 25 frames a second whatever the screen. NoteComplete now lifts that wait while you scroll, type, click or drag (and for a second after), so the editor follows the screen's refresh rate; idle, it keeps its old pace, so an open document costs no more CPU or memory than before. Measured against Euro-Office 9.3.8's own paint loop in Electron: 20 → 59 frames a second while scrolling on a 60 Hz screen, idle unchanged. Spreadsheets already painted on every scroll.

## 1.2.92

- **Fix Euro-Office background memory leaks.** `stop.sh` now forcefully terminates the `unshare` namespace and `pasta` after a short grace period so Euro-Office never lingers after NoteComplete closes, stale PIDs from crashed runs are cleaned up on startup and before launch, and idle shutdown is shortened to 3 minutes.

## 1.2.91

- **Remember last reading position.** Notes, PDFs, and text/Markdown documents now remember their last page and scroll position on this device and restore it when reopened from Recents.

## 1.2.90

- **Euro-Office Start menu launcher.** Launching **Euro-Office (NoteComplete)** from the Linux app menu now opens a quick launcher to create a new `.docx`, `.xlsx`, or `.pptx` (from Euro-Office's built-in templates) or open an existing Office file directly.
- **Compact, faster Euro-Office layout.** Euro-Office keeps its English GUI, defaults new documents to Spanish (`es-ES`) with live spellcheck underlining off (toggleable), uses the compact single-row ribbon (`compactToolbar`), hides the right panel and top brand bar, trims the NoteComplete header bar, and raises converter concurrency (`maxprocesscount: 0.5`).

## 1.2.89

- **Fix Euro-Office Linux rootless startup race.** `run.sh` now waits for `inner.sh` to finish entering its user/network namespaces before attaching `pasta`, retries transient `pasta` attachment races, and cleans up the `unshare` parent on failure.

## 1.2.88

- **Fix desktop startup crash.** Moved the Euro-Office Start menu check after `officeBridge` initialization in `main.js`.

## 1.2.87

- **Fix Euro-Office full-window layout.** Opening a document in Euro-Office now hides the handwriting editor immediately so the Euro-Office editor fills the full window instead of splitting with the note toolbar below it.
- **Euro-Office Start menu entry & responsiveness.** On Linux, installing Euro-Office now adds a **Euro-Office (NoteComplete)** entry to the system app launcher (removed on uninstall), and converter worker concurrency is tuned for smoother editing.

## 1.2.86

- **Fix reader startup error.** Removed a duplicate `isMarkdownName` import in `app.js` that prevented the reader from loading, and added a syntax-check test covering every reader JS module.

## 1.2.85

- **Euro-Office editor loads reliably in the desktop app.** Local Euro-Office loopback responses now send the cross-origin headers required by Electron's `COEP: credentialless` isolation, fixing the blank white screen after startup, and the editor tab now appears immediately with a first-launch font-building hint.
- **Turn Markdown into Euro-Office documents (`.docx`).** Open any `.md` file as a Euro-Office document directly from the Markdown editor bar or the Recents right-click menu.
- **Real previews for Word and ODF documents.** Home cards for `.docx`, `.doc`, `.odt`, and `.rtf` files now render a page preview of their opening text instead of a static icon.
- **Editor & dialog polish.** Added a top-right `×` close button to the Setup wizard, made the Prefabs "Hide not installed" toggle icon-only, gave the rich table editor a collapsible **On the page** preview bar (like process timelines), clipped Custom R figure code previews inside their card, fixed `Ctrl+A` in graph prefab and dialog text boxes, and fixed `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` undo/redo while typing in Textual Analysis.

## 1.2.84

- **Euro-Office installs from packaged builds.** The Euro-Office runner scripts are now unpacked outside `app.asar` so installing and launching the module works from the Linux AppImage, macOS app, and Windows installer.

## 1.2.83

- **Richer page tables and table editor.** Cells can now span multiple rows and columns (Merge / Split, range selection), rows grow to fit their text, and cells support per-cell bold, italic, alignment, fill colour, header column, border styles, and text size. The editor adds a format bar, paste from spreadsheets (HTML/TSV/CSV), draggable column widths and row heights, undo/redo, live preview, row sorting, and tables up to 50 × 20.
- **Tables in Markdown and Office documents.** Imported Word, Excel, PowerPoint, and ODF documents keep merged cells; tables with 4+ rows get a filter and sort bar in the text view, right-click table actions, and **Put on page as table**.
- **Open with NoteComplete or Euro-Office.** Office files can open in the native text view or in the optional **Euro-Office** desktop module (installed separately from Setup ▸ Modules, with local DocsAPI editing, save-back, and **Open as text** switching). Right-click menus add **Open with ▸**, and the chooser supports number keys (`1`/`2`), `R` to remember, and `I` to install.
- **Setup wizard and Prefab packs.** A first-run setup wizard (also under Help ▸ Setup wizard…) walks through Look, Performance, Writing, AI, Modules, Prefabs, and Preferences. Prefab groups can now be downloaded on demand (cloud icon), hidden when not installed (eye toggle), or removed, with a tri-state tree in the wizard.
- **Textual Analysis prefab and Markdown highlighting.** Extended Markdown highlighting (`==text==`, `=={colour}text==`, `=={_colour}text==`, `=={.colour}text==`) and a Visual Paradigm-style **Textual Analysis** prefab with automatic occurrence highlighting, candidate table, and **Create UML diagrams**.
- **Model Explorer and cross-diagram connectivity.** A **Model Explorer** panel (View ▸ Model Explorer) indexes UML elements and Textual Analysis candidates across the note, with right-click **Show in…** jumping and **Rename everywhere…** propagation across linked diagrams.
- **UML text styles and association details.** Bold, italic, and underline work on any UML text, plus reading-direction triangles (`▶`) and start/end association labels.
- **Pictures over text and stacking order.** Clicking a photo placed over handwriting or text now selects the photo instead of what is underneath, and the right-click / Grab menus add **Bring to front**, **Bring forward**, **Send backward**, and **Send to back** (`Ctrl ]` / `Ctrl [` and `Ctrl Shift ]` / `Ctrl Shift [`).
- **Desktop CI targets.** Intel Mac builds are now on-request only in CI so default releases build faster.

## 1.2.82

- **A moved iPhone photo stays shown.** In the desktop app and in Chrome, moving, resizing or turning a HEIC photo put the labelled box back where the photo was until the page was drawn again. The photo is now shown again as soon as you let go.
- **iPhone photos are lighter on iPad.** Safari shows HEIC photos itself, but a page with one still downloaded the photo decoder and decoded it a second time, which could stall the scrolling. NoteComplete now checks whether the browser shows HEIC and converts photos only where it does not (Chrome, the desktop app).

## 1.2.81

- **No tail when the pen lifts.** As an Apple Pencil comes away from the glass it still sends a few samples with almost no pressure while its tip slides; those drew a little hook at the end of letters. They are no longer drawn.
- **Pen width follows your pressure, not the stroke's length.** Pressure was measured against a fixed middle value, so a pen that writes lightly (the Apple Pencil) started at the pen's width and got thinner as a stroke grew. NoteComplete now learns the pressure you usually write with (kept on the device) and draws it at the pen's width: press harder for wider, lighter for thinner.
- **Tape shows its stripes on iPad.** Safari on iPad painted the tape's stripes as a solid white box, and the tape vanished from the page thumbnails. The stripes are now drawn as plain shapes, the same in every browser, and they show while you lay the tape too.
- **Smoother scrolling past prefabs.** Pictures on a page (prefabs, photos) are decoded before the page comes into view, so Safari no longer stops the scrolling to decode them. The Lag log (View) now also names the page that just came in, with its items and pictures, next to each freeze.

- **Smoother pen ink, above all on iPad.** A stroke drawn with pressure is now one shape instead of hundreds of small circles and pieces, so its edge is drawn once: no seams, no beaded or jagged outline, and pages of handwriting are much lighter. The line you see while writing is the same shape as the finished one, so nothing changes when the pen lifts. Smoothing now follows time rather than the number of samples, so an Apple Pencil (240 samples a second) is no longer smoothed twice as hard as other pens, and a stroke no longer starts or ends as a thin needle when the pen reports no pressure yet.
- **Test pen and stylus shows each stroke's input** (Help): samples per second, how many positions came in whole pixels, repeated points and the pressure at the first touch, to tell what a pen and browser send.
- **Downloads keep going in a tab you leave.** In the desktop app, opening another tab no longer stalls the downloads of the one behind it. Only a tab that is downloading keeps running at full speed; others in the background stay as light as before.
- **Page size from the right-click menu.** Right-click a page (or its thumbnail in Pages) for Page size… and Resize by dragging the borders, for that page.
- **The tool bar stays on one row.** After opening a note the tools could keep their names and push undo, search and the panel buttons onto a second line. The tools now give way to icons, and when even those do not fit they scroll sideways.
- **Ask AI folds like Commands** in the compact bar (scrolled down) and on narrow windows, instead of staying a wide pill.
- **The bar fits its room at any interface size** on the web: labels fold by the space the bar really has when the interface is made larger or smaller.

- **iPhone photos (HEIC) show on the computer too.** In the desktop app and in Chrome, a HEIC photo in a note is now decoded on your device (libheif) and shown, instead of the labelled box. The decoder is downloaded only the first time a note has such a photo.
- **Chinese 中 button no longer covers the scroll bar** in a long Ask AI question (and other fields with the small 中 button).
- **Notes with iPhone photos open again.** A note holding a HEIC picture (the iPhone camera's format) stopped with “Unsupported image at 0x0”. HEIC, AVIF, WebP and GIF pictures are now read: WebP and GIF show everywhere, HEIC and AVIF on iPad and iPhone; on a computer a labelled box shows where the photo is (Chrome and Electron cannot read HEIC yet). A picture in an unknown format is a labelled box instead of an error.
- **Table backgrounds.** The table editor has a Background choice (none, header, striped rows, whole table) and five colours; the cells show it before you insert. Tables made before keep their blue header.
- **R graph prefabs preview their own plot.** Until Run in R draws the exact figure, each R prefab shows a small version of its plot from its own numbers: the normal, t and chi-squared curves with the shaded region, the binomial bars, the histogram with its density line, the boxplots and the scatter with its fitted line. The prefab menu shows them too. An emptied data field now uses the preset's data instead of a single 0.
- **Pages no longer stay blank after switching documents.** A PDF page whose drawing was skipped because its page left the screen for a moment (as the zoom settles after a note opens, or in a quick scroll) is now drawn as soon as the page is back, instead of staying blank until it was scrolled far away and back. The new page queue also keeps going when another document is opened while it is still drawing the previous one.
- **Smoother moving into pages with much ink or many prefabs.** The page you jump to is drawn first, before its neighbours; pages flown past in a fast scroll are no longer asked for; a page just left stays drawn a little longer and is taken down when the app is idle; and page views are reused while the note is unchanged. On a note of 30 dense pages at tablet-like speed the worst frame while scrolling went from 461 ms to 328 ms, and on a fling from 634 ms to 405 ms.
- **Recent pages kept ready** (Display quality, off by default). Keeps a parsed copy of up to 12 pages you just left, so going back to one skips parsing its ink again, for a few MB of memory each. In our measurements the gain was small, so it is off unless you turn it on.
- **Ctrl A selects the document's text.** In a text document (a Word file opened as Markdown, a .md or .txt), Ctrl A selected the whole window, toolbars and tabs included. It now selects only the text, or everything in the editor while editing.
- **Word documents no longer break after “Synced … from disk”.** A .docx, .doc, .odt, .pptx or other document opened as Markdown turned into garbage when you came back to the NoteComplete window: the check for a file changed by another program read the binary original as text and put it in place of the converted document, and a Save then wrote that garbage to the .md copy. Converted documents are no longer reloaded this way (the original file was never changed), and the reload of plain text files ignores binary content and reads accented text as it does on open.
- **Chinese: stroke order window as an extended look-up.** Pinyin with tones, listen, favourite and HSK level under the player; collapsible Meanings, Structure, Words with it and On the page; a still copy beside the animation. Right-click a Chinese character inside a scanned PDF or a picture to look it up, hear it or see its stroke order.
- **Web app on phones.** The global bar fits the screen again (labels no longer spill out of icon buttons) and the app can no longer be panned sideways as a page.
- **Smoother hand panning on high-refresh and HiDPI screens.** Dragging with the Pan tool, its glide after a flick, and middle-mouse panning moved the pages in whole CSS pixels (the browser rounds a scroll position set from script): on a 2× screen that is 2 device pixels, and at 120 or 144 Hz a slow pan moved on some frames and stood still on others (1, 1, 1, 2). The pages now follow by fractions of a pixel, every frame, as native scrolling does.
- **Sticky notes see-through on tap or right-click.** With the Pan tool, tap a sticky note to make it, and the ink and typed text written on it, see-through so the page underneath shows (as tape lifts); tap again to show it. Right-click (or hold) a sticky note, or ink or text on it, for **See through this sticky note** / **Show this sticky note**. Ink and text added after the page was drawn fade with the note too. The top strip toggle still works.
- **Sticky note titles no longer cut off.** The title's first line sat partly under the darker adhesive strip; it now clears it. Titles wrap by the width of their letters (wide letters such as W and M no longer run off the card, and other titles use the space they have), and a title longer than two lines ends in “…” instead of losing words.
- **More of `app.js` split out.** PDF zoom sharpening (`pdf-detail.js`), page list thumbnails (`page-thumbnails.js`), the Layers panel (`layer-panel.js`) and tool width presets (`tool-widths.js`) moved into their own modules: `app.js` is now 7,744 lines (from 10,074 two releases ago). No behaviour change.
- **Leaner reader code: `app.js` split into feature modules.** The reader's main script went from 10,074 to 8,269 lines: media opening (`media-open.js`), the Insert pages and Change PDF background dialogs (`page-dialogs.js`), pen button setup and pen test (`pen-setup.js`), pen hover preview and touch tooltips (`pen-hover.js`), graphs/tables/prefabs/UML and their editors (`figures.js`), item copy/cut/paste (`item-clipboard.js`), the item and page context menus (`item-menus.js`), and study material import (`study-import.js`) now live in their own modules. No behaviour change: the code moved verbatim and the app runs the same before and after.
- **Movable Math toolbar button, dedicated Math / R icons & Home filter bar spacing.** Fixed the Math toolbar button (`#mathModePill`) not being drag-reorderable with the rest of the toolbar tools, gave Math Mode its own distinct `∑` sigma icon instead of sharing the Prefabs graph icon, replaced the Math Mode bar's `+ Box`, `R Plot`, and `R Studio` buttons with dedicated icons (`mathBox`, `rplot`, `rstudio`), updated R Commander Studio menu/toolbar entries to use the R Studio circle-R icon, and removed the excess top gap above the Home filter bar (`Type`, `Modified`, `Source`, `Size`, `Favourites`, `Audio`) so it sits cleanly both unscrolled and when sticky.
- **Math Mode (`∑ Math` / `Ctrl+Shift+M`), R Statistics Prefabs & R Commander Studio Integration.** Added a toggleable Math Mode toolbar (top-bar `∑ Math` pill, `View → Math Mode`, `Ctrl+Shift+M`, and `View → Math Mode & R Bridge…`) featuring live KaTeX preview, built-in CSP-safe numeric & symbolic CAS (`=` evaluate with exact fractions & deg/rad, `d/dx` symbolic derivative, `∫` definite integral, `Solve` root finder), one-click **Plot** to Function Graph, **`+ Box`** Math Text Box insertion, and direct **R Commander Studio** launch. Added a new **Statistics & R** prefab module (`Shift+X`: Normal, Student *t*, Chi-squared, Binomial, Histogram + Density, Boxplot, Scatterplot + Fit, and Custom R) backed by the desktop R Bridge (`127.0.0.1` token-authenticated **R Commander Studio** connection with isolated local `Rscript` fallback); figures are strictly SVG-sanitized (inlining Cairo glyph references) and cached inside `.nfedit` with zero auto-execution on note open. NoteComplete can also automatically download and install **R Commander Studio** for supported platforms (Linux x64/ARM64 AppImage, Windows x64, macOS ARM64), create single `.R` / `.Rmd` files or full R Workspace folders from **File → New note…**, open `.R`, `.Rmd`, `.qmd`, and `.RData`/`.rds` files with live disk sync, and highlight `.Rmd`/`.qmd` `{r}` code chunks natively.
- **Goodnotes import visual quality & Sticky Note peek/hide.** Fixed Goodnotes highlighters rendering over black text (translucent strokes now import as multiply-blended highlighters sorted beneath opaque pen ink), restored Goodnotes 6 translucent shape fills (`0.18` alpha) on editable shapes, added quadratic midpoint stroke smoothing for crisp handwriting curves, upgraded Sticky Note rendering to 2×2 supersampled anti-aliased PNGs that properly cover background page strokes while keeping parented sticky strokes and repositioned author text on top, and added interactive **top-strip click-to-peek** on sticky notes that fades both the card and all ink/text owned by it to pseudo-transparent (`Show note` restores it).
- **Audio & video files added to Recent + Move to Trash from Home/Folders.** Fixed opened audio (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.aac`, `.opus`) and video (`.mp4`, `.m4v`, `.webm`, `.mkv`, `.mov`, `.avi`, `.ogv`) files not being added to **Recent** and enabled moving local audio, video, and note files on disk to the system Trash directly from Home's `⋯` menu (both in Recent and inside opened Folders).
- **Zero-flicker PDF backgrounds & configurable PDF page preloading.** Cached PDF page rasters now attach synchronously on the same frame without waiting for `scrollPause` (eliminating white flash/flicker when scrolling), and **View → Display quality…** now includes a **Preloaded PDF pages** slider (`0–20`, default `2`, scaling both preload margin and LRU raster cache size) alongside a **Reset to default** button.

## 1.2.67

- **Expanded document, presentation, spreadsheet, e-book & media support (converted to Markdown).** Added built-in Markdown converters for legacy Word (`.doc` via OLE2 piece tables plus RTF/HTML fallback), Rich Text (`.rtf`), PowerPoint (`.pptx`, `.pptm`, `.ppt`), OpenDocument Presentation (`.odp`), Flat OpenDocument (`.fodt`, `.fods`), legacy/macro/binary Excel (`.xls`, `.xlsm`, `.xlsb` via SheetJS core), EPUB e-books (`.epub`), Jupyter notebooks (`.ipynb`), and a built-in pure-JS OOXML `.docx`/`.docm`/`.dotx` fallback so Word documents open reliably even without mammoth. Also expanded image (`.gif`, `.bmp`, `.avif`, `.ico`), audio (`.mp3`, `.m4a`, `.wav`, `.ogg`, `.flac`, `.aac`, `.opus`), video (`.mp4`, `.mkv`, `.mov`, `.webm`, `.avi`, `.m4v`), and academic text (`.rst`, `.adoc`, `.org`, `.rmd`, `.qmd`) support across Home, folders, archives, cloud providers, and OS "Open with" handlers.
- **Crisp color-coded icons for audio, video, Office, EPUB & notebook cards.** `.mp3`, `.mp4`, other audio/video files, Word/ODT/RTF documents, spreadsheets, presentations, e-books, and Jupyter notebooks now display clean color-coded SVG icon covers (and `Audio` / `Video` badges and filters) on Home, Folders, Drive, Dropbox, GitHub, WebDAV, and Archives — generated instantaneously without reading large media files from disk.
- **Fixed middle-click (click wheel) creating spurious text boxes on Linux.** Pressing the mouse wheel to pan now blocks Linux primary-selection `mouseup`/`auxclick` `paste` events both on `#viewport` and globally on non-editable surfaces so wheel clicks never accidentally spawn a text box with previously typed/selected text.
- **Fixed stray `"false"` text in the Chinese selection toolbar.** Filtered falsy buttons before calling `replaceChildren` in `chinese/zh-select.js` so selecting a non-lookupable Chinese phrase no longer renders literal `"false"` between the Translate and Stroke order icons.
- **Sticky Note prefab & Goodnotes import overhaul.** Added an editable **Sticky note** prefab (`Shift+X` → Notes → Sticky note: colour swatches, custom colour picker, title, wrapped body text, footer/author, optional ruled lines and folded corner, drawn underneath handwriting so ink stays visible on top). Goodnotes `.goodnotes` and Notability `.ntb` imports now keep shapes as real editable/resizable NoteComplete shapes (instead of flattening them into highlighter-band groups), recognise rotated shapes and Goodnotes polygon rectangles over PDF pages without dropping fills or emitting warnings, fix Goodnotes 6 unfilled shapes being misread as opaque fills, import Goodnotes sticky notes as editable Sticky Note prefabs under handwriting, and show non-fatal import notices as normal status messages rather than red error toasts.

## 1.2.66

- **Simplified Chinese IME: removed standalone Pinyin-typing mode (`ā`) & keep-marked-Pinyin Enter modes.** The `中` toggle and `Ctrl+Shift+Space` now switch directly between **Off ↔ Hanzi**, since Pinyin over characters is already handled cleanly by **View → Pinyin over characters (`拼`)**. Removed all dead `pinyin`-mode, `Enter = Auto / Convert to tone-marked Pinyin`, `lineBefore`, `hasMarkedPinyin`, and `.zh-ime-py` code paths while migrating any legacy stored preferences cleanly.

## 1.2.65

- **Styled Home sort dropdown (`A – Z`, `Last opened`, …, `Smallest`).** Replaced the raw native HTML `<select>` inside the Home sort pill with a custom button & styled radio menu matching `Type`, `Modified`, `Source`, and `Size`—clicking anywhere on the pill (including the arrow caret) now opens and closes the dropdown cleanly, with animated caret rotation and keyboard navigation (`↑`/`↓`/`Esc`).
- **Fixed mid-syllable Chinese tone splitting (e.g. `qi1n`, `q1in`, `qin1g`, `qi1an`).** Tone digits typed anywhere inside a syllable (before vowels, `-n`, `-ng`, or compound finals like `ian`/`uan`/`iang`) now stay attached to the full syllable instead of breaking into two space-separated fragments (`qī n`, `qīn g`, `qī an`), while preserving real multi-syllable boundaries (`ni3hao`, `ma1ne`, `xi1nan`, `qi2ngan`).

## 1.2.64

- **Editor note audio docks to the global bar on close.** Closing the floating Audio window while a note recording is active now docks playback straight onto the top global audio bar (keeping playback and timed ink sync running; click the title on the top bar to re-open the full Audio window). To stop and close completely, click `×` on the top audio bar or press `Shift + click ×` / `Shift + X` inside the Audio window.
- **Refreshed README, badges & screenshots.** Added platform, release, and GitHub stars badges plus a supported-formats bar directly under the banner, removed outdated Open TODOs, simplified the Get it section, and captured fresh screenshots covering the moon Dark pages toggle, global MP3 player, open Cloud provider dropdown, Prefabs menu, UML & Process states editors, and Markdown + Chinese Look up.

## 1.2.63

- **Built-in global-bar MP3 player & external MP4 handoff.** Opening an `.mp3` file (from an opened folder, `File → Open…`, drag-and-drop, archive, or cloud storage) now reveals a compact, accent-colored audio player right on the global bar without closing your current note—complete with headset icon (click to mute), track title, backwards (−10s), primary accent Play/Pause, forwards (+10s), scrubbable progress bar, time readout, speed toggle (`0.5×`–`2×`), and `×` close button. `.mp4` videos in folders or file dialogs redirect straight to your computer's default media player.
- **Smoothly stacked Ask AI & Commands buttons when bar space is tight.** When the global MP3 player (or a background job/update chip) appears on the command bar, **Ask AI** and **Commands** smoothly squash into two compact icon buttons stacked one above the other, expanding back seamlessly when the bar closes.
- **Help → My Github & UI polish.** Added a **My Github** entry in the Help menu with a tiny gray `Emefedez` subtitle (without increasing row height) linking directly to `https://github.com/Emefedez`, restored the **moon** icon for Dark pages (`D`), fixed Markdown split toolbar overflow, and refreshed `README.md`, `docs/site/welcome.md`, and `docs/REVERSE_ENGINEERING.md`.

## 1.2.62

- **View → Pinyin over characters (拼) restored.** Added the Pinyin overlay toggle back to the **View** menu (`#viewRubyToggle`), synced live with the Text format bar and Markdown Pinyin controls.
- **Fixed moving text boxes from the `⋮⋮` grab handle (including with Pinyin overlay) & direct move in Text mode.** Moving a text box from its `⋮⋮` grab handle no longer passes an item patch through `edited()` (which previously threw `Cannot read properties of undefined (reading '0')` and broke the page/box) and now accumulates existing translation/scale/rotation cleanly across repeated moves without re-querying Pinyin on every drag pixel. You can also move text boxes directly without switching to Select: **hold left-click (or drag)** on an existing box in Text mode to move it instead of entering edit mode, or while editing, **drag outside the box without selecting text** to reposition it.

## 1.2.61

- **Enter commits Chinese characters by default.** Pressing **Enter** while composing in Hanzi mode now picks and inserts the highlighted Chinese candidate (matching **Space**), while **Shift + Enter** writes the raw Latin letters. You can still customize the Enter key behavior in **Settings → Chinese → Enter key in Pinyin buffer**.

## 1.2.60

- **Universal right-click translation, favorites, language search & Replace.** Right-clicking any highlighted text (in Markdown editor/preview, notes, PDF/OCR text layer, cards, chat, or text fields) now offers **Translate** with a favorite-languages submenu (**Español**, **English**, and **中文 (简体)** by default) plus **More languages…** to search 33+ languages and ★ star/unstar favorites. Inside the Translator, a **Replace** button replaces the selected editable text with the active translation. The Chinese Look up panel remains untouched for quick lookup and adds a **Translate** icon button plus default **radical & component meanings** in **Structure**.
- **Smarter, safer Chinese IME & synced Stroke order repeat.** Holding **Space** in both Hanzi and Pinyin modes no longer spams spaces; dead-key accents (`´` + `e` → `xué`) stay inside Chinese composition without dropping the pinyin buffer; **↑ / ↓ / ← / →** navigate the candidate popup with coherent 2D row/column wrapping; **Shift + 1–9** picks candidates 1–9 while composing without ever leaking `!`, `"`, `@` or toggling Latin mode; and typing `.` stays standard ASCII punctuation by default (full-width Chinese punctuation remains opt-in in Settings → Chinese). Stroke order loop toggles now only toggle the repeat state without restarting in-progress animations and stay 100% synchronized with Play/Pause (`paused` always stays paused).
- **Markdown split resize, independent Editor/Preview zoom, left Chinese controls & medallion double-click.** Added a draggable split divider between the Markdown editor and preview (double-click resets 50/50), independent zoom controls (`Edit` and `View` plus `Ctrl/⌘ + Wheel` over each pane), moved the Chinese controls (`中`, `拼`, `笔 Trace`) into the left dark-toggle slot in Markdown edit mode, enabled right-click Stroke order & Translate on Chinese characters/selections in Markdown, and made double-clicking Markdown prefab medallions open the Stroke order / prefab editor directly instead of a context menu.
- **Mobile web CSS-zoom drag & clamping fix.** Floating windows, toolbars, context menus, selection bars, and `#toolOptions` now divide viewport bounds and pointer deltas by the active CSS `zoom` factor so dragging works all the way to the bottom edge on mobile web.

## 1.2.59

- **Markdown editor & viewer side spacing and 3-way snap alignment.** Added a content-width / side-spacing selector (**Compact**, **Narrow**, **Normal**, **Wide**, **Extra wide**, **Full width**) and the same 3-way snap alignment control (**Left**, **Center**, **Right**) as the main page editor directly to the Markdown toolbar. Uses container-query sizing (`100cqi`) so both the Markdown viewer, single-pane editor, plain text editor, toolbar, and split preview respect your chosen width and side alignment cleanly (and remember them across sessions).

## 1.2.58

- **Mobile layout, dropdowns & Stroke order prefab fixes.** Eliminated double top safe-area padding inside the Android APK (`nc-native-app`), fixed lost bottom space when zooming out on mobile web (`calc(100dvh / var(--ui-zoom, 1))`), reparented and zoom-clamped mobile dropdowns (`File`, `Google Drive / Services`, Home filters, top bar menus, selects, and context menus) with automatic above/below flipping, and anchored phone prefab windows cleanly below `#commandBar` with compact mobile stroke squares so `Cancel / Insert` and `Show this step on the page` are always reachable.
- **Per-character stroke loop animations & Trace SVG language toggle.** Added a circular dotted repeat toggle in the top-right corner of every stroke square (lighting up in the accent color when active to loop that character independently) plus a toggle-all loop button in the player bar. Toggling `ES | EN` in the Stroke order prefab now immediately updates the Trace SVG preview and stores the chosen definition language in the inserted figure.
- **Smarter Chinese input (IME) & dictionary downloads.** Mid-syllable tone digits and accented vowels (`zho1ngwén`, `zhongwe2n`, `zh1ongwen`, `zhongwen`) now resolve directly to `中文` (including dead-key accents on Spanish/European keyboards), typos like `zhonwen`, `zhomgwen`, `nihoa`, and `xiexei` offer fuzzy similar-word matches (`≈`), holding **Space** in Hanzi mode no longer spams spaces (inserts one space on release if no digit/letter was pressed), digits typed before a complete syllable wait cleanly for the next letter, and the candidate popup stays above the font/format bar (`z-index: 200` + overlap avoidance). Added a **Dictionaries** download button in both Look up and Stroke order with HSK packs plus local dictionary import (CC-CEDICT `.u8`/`.txt`, JSON, TSV, CSV).
- **Accessible "Kept for exercises", Markdown toolbar order, US Favorites & Multi-OS Dropbox setup.** Added a floating **Kept for exercises** viewer reachable from **Study → Kept for exercises…**, a live **★ Kept (N)** top-bar pill, and a jump button inside the Chart editor. Reordered TinyMDE and Markdown toolbar icons into logical groups, standardized UI labels to **Favorites**, and expanded the **Dropbox setup guide** with step-by-step instructions, copyable commands, Device Setup Codes, and downloadable auto-setup scripts for Windows, macOS, Linux, Android, and iOS/iPadOS.

## 1.2.57

- **Complete Chinese dictionary definitions.** Rebuilt the bundled Chinese dictionary packs to preserve multiple clean English senses per entry without mid-word truncation or classifier noise (for example, `妈` now shows `mom; mother; ma` instead of just `ma`, and `他` shows `he; him; his`), with clean sense splitting and Spanish translation deduplication.
- **Chinese favorites (stars) & Stroke order shortcut in Look up.** Replaced **+ My words** with ★ star toggles in the Look up header and compound-word rows plus a **Favorites** list (with listening, one-click lookup, unstarring, and batch export to flashcards). Renamed **Stroke figure** to **Stroke order** with a pencil icon that opens the Stroke order editor directly.
- **Non-editable scrollable definitions in Stroke order.** Replaced the stray editable text box under Meanings in the Stroke order editor with a clean, read-only scrollable definitions box.
- **Web & mobile layout fixes.** Fixed desktop-site / narrow-desktop global bar overflow (tabs, `+`, Ask AI, and Commands stay visible without clipping), dynamic viewport (`100dvh`) and safe-area insets on mobile web, compact mobile navigation/toolbars, wrapped prefab picker tabs, and mobile Stroke order header/canvas sizing.

## 1.2.56

- **Hear Chinese.** A 🔊 in the look-up panel (key **S**, **Shift S** for slow) plays the word or character; each pinyin syllable plays its own tone, and Chinese right-click menus have **Listen to …**. Uses the system Chinese voice when there is one, otherwise a short online clip.
- **Translate Chinese selections.** Selecting Chinese, or written pinyin like `ni3 hao3`, shows a small bar with Translate, Look up, Stroke order and Listen (also in PDFs, text boxes and the Grab tool's **中**). Translations to Spanish or English can colour each word to match its translation, and one **ES | EN** switch sets the language everywhere. Typing "Ni" at the start of a text box is now read as pinyin.
- **Batch OCR and search inside notes.** **Home → Recent → Batch OCR** recognizes handwriting and scanned pages of many notes, PDFs and pictures in the background. A second magnifier beside the Recent search box searches the text inside every document and opens the note with Find on the match.
- **Share several notes at once.** **Home → Recent → Share** selects notes and sends them with the system share sheet, as one .zip by Wi-Fi link or QR, or saves that .zip.
- **Classroom noise in transcripts.** **Revise with AI** can flag side conversations and fragments, underlined in red, to remove or keep one by one or all at once.
- **Stroke order and Markdown.** Every dictionary meaning can be put on or taken off the page, captions wrap instead of being cut, and prefab pictures stay one pill in the Markdown editors.
- **Windows and dialogs.** Floating windows share one tray, can go over the top bar, have no maximum size and shrink from a screen edge; New note, Export, Batch transcribe, Chinese settings and File formats fit without scrolling.
- **Menus: one way and one name for each thing.** Ctrl Y redoes, the theme is one choice, duplicate Receive, Expand with AI and Insert UML entries are gone, and confusing names are clearer.
- **Fixes.** SVG export of pages with a PDF background, the first PNG/PDF export of Chinese text, **View → Pinyin over characters**, and the compare dialog when the AI rewrites a note you are editing. Also includes the fixes from 1.2.49–1.2.55 (Chinese input Space handling, Compare accents, submenu timers, prefab insert dropdown and window controls).

## 1.2.47

- **Improved page text input and visible math.** Text boxes now open with clearer bounds and contrast-aware paper backdrops (including light inks and Dark pages), a `⋮⋮` drag handle to reposition while typing, `Tab` indentation without closing focus, live Pinyin-on-top preview, and text formatting controls right when choosing the Text tool. Math formulas await KaTeX CSS loading before sizing, set explicit MathLive ink variables, and keep crisp light/dark paper contrast in both OS dark mode and Dark pages.
- **Chinese input & Pinyin-on-top polish.** Moved the Pinyin-over-characters toggle (**拼**) directly into the Text format bar alongside **中** and the standalone Markdown editor (`ruby` updates reliably even before Han text is entered and after edits). Fixed Chinese IME stalls after partial selection + Backspace, sticky `Space` release state, single-letter partial matching (`n`/`m`/`r`), and immediate punctuation commits on `,` and `.`.
- **Chinese Markdown editor & create prefabs first.** Start a new Markdown / Chinese note directly from **Home → New Markdown** or **File → New Markdown note…** with `中`, **拼**, and a live split preview—no existing file needed. Create prefabs (**Home → Create prefab…**, **Edit → Insert prefab… / table / UML diagram…**) directly before opening a document, and edit `tree`, `graph_nodes`, and `custom_svg` charts in the visual chart editor instead of raw JSON.
- **Web full screen & updater reliability.** Added **View → Full screen** (`F11`) targeting the web host cleanly, hid un-wired updater menu rows properly on Web (`display: contents` vs `[hidden]`), and added a GitHub Releases Atom/asset fallback when `api.github.com` is rate-limited. Also documented an R math/statistics prefabs bridge plan in [R-PREFABS-PLAN.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/R-PREFABS-PLAN.md).

## 1.2.46

- **Dropbox on Home.** Connect Dropbox read-only alongside Google Drive and Internet Archive under **Home → Cloud** (or **File → Import, export and share… → Dropbox**): browse folders, open a folder directly by path or `dropbox.com/home/…` address, search names (with **All Dropbox** to search everywhere), preview embedded `.noteful` covers via byte ranges and Dropbox thumbnails for PDFs and images, queue batch downloads, export from a card's **⋯** menu, filter **Recent** by Dropbox source, and check for newer revisions when reopening from **Recent** or **⋯ → Check Dropbox for updates**.
- **Web and desktop sign-in.** Uses OAuth 2 PKCE in a same-origin popup (`dropbox-callback.html`) in the web reader and a system-browser loopback callback (`127.0.0.1:53691`) on desktop with encrypted refresh-token persistence shared across tabs. Setup details are in [DROPBOX.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/DROPBOX.md).

## 1.2.45

- **Chinese input (pinyin and hanzi).** Type Chinese in text boxes, Notes, Ask AI, flashcard editors, quiz checks and Find without an OS keyboard (**Ctrl Shift Space** or **中** cycles Off → Hanzi → Pinyin → Off). **Pinyin** turns tone numbers (`ni3hao3`) into tone marks with no dictionary. **Hanzi** shows a candidate menu at the caret with tone-coloured pinyin and HSK levels (**Space** commits, hold **Space + 1–9** chooses, digits filter tones, **Shift** switches to Latin, full-width punctuation, phone candidate strip). Common words and HSK 1–3 come bundled offline; **HSK 4, 5, 6 and 7–9** can be downloaded and deleted in **View → Chinese input…** (or **Settings → Chinese**), alongside your own words.
- **Pinyin over characters, fonts and Find.** **View → Pinyin over characters** shows tone-coloured pinyin over Chinese in pages, Notes, documents, flashcards and AI answers (saved per note and globally), and `{汉字|hàn zì}` writes custom ruby in Markdown. Bundled Noto Sans SC keeps Chinese consistent everywhere and is embedded in PDF, PNG and SVG exports (with optional pinyin in the Export dialog). **Find** matches Chinese by pinyin as well (`nihao` or `ni hao` finds 你好).
- **Look-up, simplified/traditional conversion, vocabulary cards.** Right-click (or long-press on touch) any Chinese word or character to open the look-up panel: readings, meanings, radical and parts, related words, audio pronunciation, per-instance reading override (**Use here**), **Flashcard**, and **My words**. Convert a text box or selection between simplified and traditional with ambiguity choices. **Make vocabulary cards…** turns text into flashcards with HSK filters; Chinese decks support **Export to Anki…** (ruby, furigana, or three fields) and **Writing practice**.
- **Stroke order.** **Insert prefab → Languages → Stroke order** places animated stroke-order characters with pinyin and grids (米字格 / 田字格) on pages; play, step, show step numbers or classic 1, 1–2, 1–3 sequences, and **Practise** writing each stroke with the pen, finger or mouse. Top 3 000 characters come bundled offline; ≈ 6 500 more fetch and cache on first use.

## 1.2.44

- **Animated algorithms.** **Insert prefab → Algorithms**: 69 algorithms, step by step, grouped by topic and named like "Greedy: Dijkstra" (recursion, trees and AVL, general trees, heaps, maps and hashing, graphs, greedy, backtracking, divide and conquer, dynamic programming, sorting), including every algorithm of the AED II activities. The player shows the structures as they change (graph, heap as tree and array, queue, priority queue, hash table with its buckets, map, set, tables, boards), the Java code with the current line, the variables, the call stack and what changed in each step; play, step, drag the timeline, change the speed. Give your own input (arrays, edge lists or a graph you draw, presets, random), and put any step on the page: its menu has Play…, Edit input… and Edit code….
- **Your own Java.** **New from Java…** runs a class you write, with the course's structures (Graph, Vertex, Map, Set, List, Queue, Stack, BinaryTree, Tree, BinaryMaxHeap) and java.util, step by step in the same player; errors show with their line when you press Run. Many built-in algorithms can also run their Java version, or open as Java code to change.

## 1.2.43

- **Colours by number.** With the Pen, Highlighter, Shapes or Tape, keys **1–9** pick the colour with that number (written inside each colour circle); with a text box selected they pick its colour. Digits still type in text boxes and fields, and they do nothing while a quiz or flashcards are in front.
- **Import, export and share by keyboard.** Export opens on **Notes**; **Tab** and **Shift Tab** move between Open & Import, Export: Notes and Export: Resources; **1–9** choose an item (its number is shown), arrows and Enter work too, Esc closes.
- **Coloured code.** Code blocks in Markdown (notes, documents, chat answers, study) are coloured by their language, with its name and a copy button; code files (.java, .c, .py, .sh, .js…) open coloured, and editing them indents for you (Tab, Shift Tab, Enter, closing brackets). About 35 languages, offline. The figure editors' JSON and the UML editor's PlantUML text are coloured too.
- **Goodnotes notebooks.** Ink is drawn over pictures, as in Goodnotes (handwriting over a pasted photo shows again), and strokes keep the order they were written in. Goodnotes and Notability notebooks get a cover in Recent: the notebook's own picture at once, then its first page.

## 1.2.42

- **Prefab modules.** Every prefab now comes from a module (a folder with `module.json`, a drawing and, if it wants, its own editor). On the desktop, **Insert prefab → Modules…** copies the app's modules to a folder of yours, uses a folder, or reloads it: add or change prefabs without a new version. They run with the app's rights, so add only modules you trust. How to write one: [PREFAB-MODULES-GUIDE.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/PREFAB-MODULES-GUIDE.md).
- **New prefabs: number line and truth table** (group Maths). Points, intervals with open or closed ends; truth tables from an expression (and, or, not, xor, →, ↔), with the result, a blank column to fill in, or none.
- **Graphs and tables in a movable window.** Their editors no longer cover the page: drag them by the title, resize them, and keep scrolling the note behind. They open where you left them.
- **Copy to other apps without losing anything.** Copying items also puts a picture of them on the clipboard for any app; the picture carries the items, so pasting, dropping or inserting it back into NoteComplete gives them back editable (on the desktop; in a browser, the picture only).
- **Open zip and tar files.** Open a .zip, .tar, .tar.gz or .gz to see what is inside, with each file checked (intact, damaged, encrypted), and open notes, PDFs, pictures and documents from it, or save one. A zipped Goodnotes notebook opens as the notebook; a zip with several notebooks opens as a group.
- **Copying PDF text.** Two columns copy one after the other, not mixed line by line; text a PDF draws twice (a fake bold) copies once; words split around ligatures, and spaced-out titles, copy as words.
- **Diagram editor by touch.** Two fingers zoom and move the view, never the selected element; one finger moves an element or the view.
- **Side lists.** The page list resizes from its edge and keeps its width; rows show the real format (PDF, PNG, Goodnotes…), use the space for the name, and a long name slides to its end when you point at it.
- **Fixes.** Copying a UML diagram fills the diagram editor's clipboard again.

## 1.2.41

- **Updates keep your documents open.** After **Restart now** for an update, the same windows and tabs open again, each on its document and page. Unsaved changes come back as they were (still unsaved), and so does a new note you never saved. Any other launch starts as before. This takes effect from the next update on.
- **Paste from other apps.** **Ctrl V** with a picture in the clipboard puts it on the page where the pointer is, selected so you can move it, with any tool, Edit PDF included. Plain text from another app becomes a text box there.
- **Edit PDF, easier to reach and to use.** **E** turns it on (the eraser moved to **B**), and its button sits next to the page list and dark pages. The text format bar never covers the text you are editing: it goes above the box, or below it, or into the tool bar when neither fits. Letter-spaced PDF text keeps its real spaces.
- **Text in front of ink.** A text box or picture you add after drawing is drawn over that ink, and ink drawn later goes over it. In Noteful too, with no extra size in the file.
- **Text size, typed.** The size in the text format bar is a field: type any number, or use the arrows inside it (or ↑ ↓).
- **Side panels from the keyboard.** **Ctrl B** hides or shows the notes, **Ctrl Alt B** the page list, and a small tab on the window's edge brings back a hidden one.
- **Full UML editor.** Every element and connector of every UML diagram in one editor, for a drawing that fits none of them. It is marked not recommended, since such a diagram exports only as a picture or a NoteComplete diagram.
- **Fixes.** Shortcuts and **Ctrl Z** work again after choosing a pen colour. For a selected image, Crop and Done are now icons and Done sits before Delete. The selection's ⋯ circle is the size of the corner handles, and the UML editor's delete icon is tidier.

## 1.2.40

- **Bold words stay bold in Edit PDF.** When you double-click a paragraph of a PDF, its bold, italic and coloured words keep their style, each in the PDF's own font (a bold word in the PDF's bold font). Before, the whole paragraph took one style.
- **Text boxes with styled parts.** A text box can have parts in another style (bold, italic, font, colour), and `.noteful` files keep them as Noteful's own styled text. Typing keeps them: new letters take the style of the letter before them. While you type, the box shows in one style, and the parts come back when you finish. Changing bold, italic, the font or the colour from the format bar applies it to the whole box.

## 1.2.39

- **Edit PDF.** A new **Edit PDF** tool, next to Text. On any page from a PDF (a PDF you opened, or PDF pages in a note), the PDF's text shows as outlined blocks. **Double-click** a block and it becomes a text box in the same place, size, colour and line spacing, ready to type in: in the PDF's own font when the PDF includes it with every letter, else the nearest of Sans, Serif or Mono. The PDF's copy of that text is removed from the page, so nothing shows through, and one undo puts it back. It also works after saving and reopening. Scans and PDFs whose letters are drawn as shapes have no text to edit, and it says so. For now a text box has one style, so bold or italic words inside a paragraph take the paragraph's style.
- **Move a PDF's images, drawings and fields.** In **Edit PDF**, images, drawings (lines and shapes that touch, such as a diagram or a table's rules), form fields and annotations are outlined in green. Double-click one and it becomes a picture in the same place, selected, so you can drag, resize or delete it; undo puts it back in the PDF. Drawings become pictures at high resolution, not editable lines.
- **Import fonts.** The text format bar's font menu ends with **Import font…**: choose a TTF, OTF, WOFF or WOFF2 file and it joins the menu on this device.
- **Comic Sans and Handwriting text always look the part.** Where those fonts are not installed (Linux, Android) the text fell back to a plain or random cursive face. NoteComplete now includes Comic Neue for them.
- **Text highlights cover the words.** Highlighting the text of a PDF placed each word by counting letters, so in most fonts the band started and ended a few letters off. Words are now measured in their own font.
- **Prefab editors take less room.** Lower toolbars, smaller buttons, panel headers on one line, and side panels you can drag wider or narrower (double-click the edge for the usual width). The **Insert prefab** list shows its cards as compact rows, and the process states and CPU timeline editors keep their long help in the **?** sheet instead of the side panel.
- **Ctrl + 1–9 switch tabs** (Cmd on a Mac): 1 to 8 by position, 9 the last one.
- **Messages.** The message at the bottom has rounded corners like the rest of the app, and clicking it copies its text.

## 1.2.38

- **PlantUML files use the whole window.** A `.puml` file open in the UML editor had a dark margin on both sides and at the bottom, and two toolbars stacked: the document's bar and the editor's. The editor's tools now sit in the document bar after the file name, in one row (on a narrow window it scrolls sideways). The editor's own zoom replaces the document's, and its messages float over the drawing instead of keeping an empty strip under it.
- **Middle-button drag moves the diagram.** Holding the mouse wheel and dragging pans a use case, class or package diagram in a `.puml` file, also over its elements. The document view caught the middle button first and tried to scroll itself, so nothing moved.

## 1.2.37

- **New note with AI, rebuilt like Create exam with AI.** **File → New note with AI…** now has **Documents to base it on**: the same picker as the exam (Recents, folders, Drive, local files, or the open note with a page range), so the note is written from your notes, PDFs or Office files instead of only a typed topic. Leave the request empty to write about the documents, and tick **Only facts from these documents** to keep the AI to them.
- **Choose the kind of note.** **Length** (one page, 1–2 pages, 3–5 pages or as long as needed), **Focus** (overview, exam prep, worked examples, formulas and methods, compare and contrast), **Level**, **Language**, whether to draw diagrams, and **Extra instructions**. The choices are remembered.
- **Continue writing.** If you stop the AI tool, it fails or you close the dialog half-way, what it wrote is kept: **Continue writing** picks up from there, as the exam generator does.
- **Save to a folder.** **Save to** (next to Create note) keeps the new note in Recent or one of your folders and opens it; **Not yet** opens it unsaved as before.
- **Tidier dialog.** Icons on the tabs, options and buttons, a close button, the look settings folded under **Page look**, and one main button at a time.

## 1.2.36

- **Package diagrams and PlantUML rendering toggle.** Package diagrams are now a diagram kind of their own in **Insert prefab**, the UML editor and `.puml` files (alongside class and use case diagrams). Inside the UML editor and opened `.puml` files, a new **PlantUML drawing** toggle switches between NoteComplete's editable visual diagram and PlantUML's own styled rendering (`!include` / `skinparam`).
- **PlantUML positioning kept everywhere.** The PlantUML code pane now keeps the `' notecomplete-layout` positioning comment, SVG arc paths on PlantUML packages and `GMN` notes are laid out at their real coordinates, and importing `.puml` inside the UML editor uses PlantUML's layout automatically.
- **Insert `.puml` into notes and cross-editor UML copy-paste.** Opened `.puml` files have **Insert into note…** to place them into your open, recent, or new notes (editable for class, package and use case diagrams; rendered picture for activity/sequence/state), **Insert prefab** has **Import .puml / diagram…**, and `Ctrl C` / `Ctrl V` shares UML selections and whole diagrams (with positioning) across `.puml` files, UML editors and note pages.

## 1.2.35

- **The editor choice in Insert prefab is readable.** The step after Insert on a class or use case diagram showed its icons at full size, which pushed the two editors out of view. Each editor now shows its icon small, with the drawing or the PlantUML code and its description underneath, as 1.2.34 intended.

## 1.2.34

- **Choosing the UML editor is a step of Insert prefab.** After you press Insert on a class or use case diagram, the dialog shows the two editors side by side, each with its description and a picture: the drawing for the visual editor, the code for PlantUML. **Back** returns to the list, and **Don't ask again** skips the step. If you turn it off, a chip next to the preview brings the step back. This replaces the pop-up menu.
- **PlantUML files open from the Open dialog.** The desktop Open dialog and the reader's file picker accept `.puml`, `.plantuml`, `.pu`, `.iuml` and `.wsd`.
- **Open with… for PlantUML.** The installers list NoteComplete as an option for PlantUML files, without making it the default.

## 1.2.33

- **Activity nodes look as in Visual Paradigm again.** In the palette, decision and merge are a plain diamond and fork and join a plain bar, without lines attached to a corner. As on the canvas, they are nodes you bring the flows to. The initial node keeps its larger dot.
- **Any arrow from a line.** Right-click a connector to change its type, the head at each end (none, open or filled arrow, triangle, hollow or filled diamond, each with its icon) and whether the line is solid or dashed. **Default heads** goes back to the type's own. Swap direction swaps the heads too, and PlantUML files keep the choice.

## 1.2.32

- **PlantUML files open in the UML editor.** A class, package or use case diagram (`.puml`, `.plantuml`, `.pu`, `.iuml`, `.wsd`) opens in the same editor as the UML prefabs, with its palette, menus and keys. Every change is written back as PlantUML (Ctrl S saves it), and where each box sits is kept in one comment line that PlantUML ignores. The desktop app places the boxes where PlantUML draws them the first time. Activity, sequence and other diagrams show as PlantUML's own drawing. **UML** in the bar switches to the source.
- **Drawn with the PlantUML on your computer.** The desktop app uses the PlantUML you have installed (it needs Java) and sends nothing anywhere. `!include` reads only from the file's folder. Without PlantUML, the file shows its source and says what to install.
- **Visual, code or both.** The UML editor has a PlantUML view beside the drawing: typing redraws it and drawing rewrites it. A new class or use case diagram asks which one you want, with **Ask every time** in the same menu. Import and Export also read and write PlantUML, besides Visual Paradigm XML and XMI.
- **Lines you can shape.** Drag a line to bend it, drag the hollow dot in a stretch for another bend, and drag a selected line's end onto another element to reconnect it. A bend lines up with its neighbour when it is nearly level or upright. **Make rectilinear** gives a line right angles.
- **Connect by pointing.** Point at an element and its arrow handle appears, without selecting it first.
- **Association classes and reading direction.** The **Association class** connector draws a dashed line from a class to the middle of its association. An association's name can show which way it reads (▸ or ◂).
- **Keys as in drawing programs.** The arrow keys move the selection (Shift: ten times as far). Enter renames. Ctrl + / − / 0 zoom and show the whole diagram. Shift F10 or the menu key opens the selection's menu.
- **Cheat sheets.** A round **?** in the UML and chart editors opens a floating sheet of what the mouse and the keys do. You can move it, resize it or put it away like Ask AI.
- **Clearer activity icons.** Decision and merge, and fork and join, showed the flows going in and out of each (replaced in 1.2.33).

## 1.2.31

- **Dialogs open about twice as fast.** On a slow tablet, Import and export, Insert prefab, Find, Go to page, the command palette (Ctrl K) and the Ask AI panel used to take 140 to 220 ms to appear, and now take 60 to 125 ms. Opening one used to restyle every card in the page list, about 3,700 elements in a 193-page note. Cards out of sight now skip that work, which also makes zooming and scrolling a little smoother. Tool buttons answer about a quarter sooner, and menus were already quick.
- **Insert prefab shows at once.** The large preview is drawn just after the picker appears, instead of holding it back.
- **The welcome note and the README** now cover Goodnotes and Notability import and the prefab editors (process states, CPU timelines, trees and UML).
- **A new benchmark**, `tools/ui_latency_bench.mjs`, times menus, tools and dialogs from the tap to the painted answer ([performance](docs/PERFORMANCE.md)).

## 1.2.30

- **Length per tap on a phone held upright.** The 1, 5 and 10 buttons in the process states and CPU timeline editors (how much one tap paints) were pushed off the edge of the screen in portrait, and a phone has no wheel to switch them. They now sit on their own row under the brushes. With the phone on its side they come first in the brush column.
- **Chart editors fit a phone better.** The toolbar is a single row of icons, and Insert keeps its name when there is room. The figure takes the height it needs, so the fields below it are no longer cut off under an empty band. The empty strip above plots and histograms is gone, and the name for a new process shares the lengths' row.

## 1.2.29

- **Android updates install again.** Every APK so far carried the same internal build number, so some phones (Samsung among them) refused a newer one with "App not installed". Each release now has a higher build number (1.2.29 is 10229), so it installs over the one you have.

## 1.2.28

- **Open Goodnotes and Notability notebooks.** Open a .goodnotes or Notability .ntb file and it becomes a note you can edit like any other. Ink, typed text, pictures and shapes come over as editable items. The notebook's PDF pages stay sharp behind the page. Paper templates and fills are drawn into a PDF behind the page. Anything that can't come over is listed when the notebook opens. Save keeps it as a .nfedit with the original notebook inside, so nothing is lost. The MCP tools read notebooks too.
- **A new .nfedit format (version 13).** A .nfedit is now an archive like .notecomp, holding the note as it is instead of as Base64 text, so projects are about a quarter smaller. Older .nfedit files still open, and are saved in the new format.
- **Fixed: a new note's first save could overwrite the note opened before it.** After opening a note and then making a new one, the first save now creates the new note's own file.
- **Duplicate notes are found among new .nfedit files too.**

## 1.2.27

- **Figure notes can be read rendered.** The notes beside a chart now have Write and Read tabs. Read shows the Markdown as the notes panel does, with headings, lists, tables and maths. Double-click it to write again.
- **Diagrams have notes too.** The diagram editor (UML, trees, node graphs) has a Notes button, or press N. The notes are saved inside the diagram on the page, in the .nfedit and in an exported NoteComplete diagram. They are never drawn. The .nfedit spec now describes compound objects and their notes.
- **To look at: zoom and move.** A picture, PDF or note under To look at zooms with Ctrl + wheel or a pinch, around the pointer. Drag with the mouse, the middle button, the pen or one finger to move it. Double-click to fit the width again.

## 1.2.26

- **Audio speed arrows together.** The faster (up) and slower (down) arrows now sit side by side at the right of the speed box, up first.

## 1.2.25

- **Process states: service time before the letter.** The CPU + blocked number now sits to the left of each process letter.
- **Middle-click drag in the chart editors.** Hold the middle button and drag to scroll the process states, CPU timeline and chart canvas sideways or up and down, as on the note's pages. It works anywhere on the canvas, also around and under the grid.
- **Ctrl + wheel zooms anywhere on the canvas**, not only with the pointer over the timeline. The menus and the side and bottom bars are left alone.

## 1.2.24

- **Lag log (View → Lag log…).** Turn it on and write as usual. Every moment the app freezes for more than 0.1 s is written down with what was going on: a stroke in progress, engine calls and how long they took, auto-save, PDF pages being drawn, network requests, the number of elements on screen. It also notes when the browser reloaded the page without it being closed, which on iPad usually means it ran out of memory. Copy or save the report to send it. It is off by default and stays on the device.
- **PDF pages that left the screen are not drawn.** A page scrolled away while waiting for its turn is skipped, so the pages you are looking at, and text you just typed on a PDF page, show sooner.
- **Process states: service time.** The number beside each process is its CPU burst time plus its blocked time, now named that way in the help (it was called TRI).

## 1.2.23

- **Smoother scrolling and zooming on tablets.** PDF pages are drawn once scrolling or zooming pauses, and one at a time, so pages flying past are no longer drawn for nothing. Measured at tablet speed on a 193-page note: zooming does about 4× less work and its longest stall is 20–30% shorter, and the longest stall while scrolling is about 20% shorter. A new benchmark (tools/jank_bench.mjs) measures this.
- **Process states by touch.** Rows are taller for a finger or the Pencil. Two fingers scroll and pinch the time axis. Once a pen has been used on the device, one finger scrolls instead of painting.
- **JSON errors show where they are.** The JSON view of the chart editors now has line numbers, marks the line with the error, and "Line 3, column 12" takes you there. This also works in Safari, whose own messages don't say where.
- **Diagrams: Clear all.** Every diagram editor has a Clear all button (trash icon); one undo brings the diagram back. Removing one item now uses the delete icon.
- **Diagrams: middle-click pans**, over elements too, as on the note's pages.
- **Trees and node graphs:** a line without arrows no longer offers Swap direction.
- **Sequence diagrams:** the starter has activation bars. A selected bar has handles at both ends to make it longer or shorter, and messages stop at its edge.

## 1.2.22

- **Stylus Pan on iPad.** The hand tool moves the page with the Apple Pencil again; before, only a finger worked.
- **Prefabs on iPad.** A short "Opening the editor…" note shows while an editor loads the first time, only one picker or editor opens at a time (taps during a slow load no longer stack several), and the picker draws its thumbnails bit by bit so it opens at once.
- **Process states: end of a process.** With Arrival, a second dot on the same row marks where that process ends: nothing can be painted past it until you move or remove it. Click a dot to remove it. A row with one dot works as before.
- **TRI per process.** Beside each process letter, the sum of CPU and blocked time as a whole number.
- **"To look at" shows PDFs and notes.** PDFs are shown as page pictures (they were blank on iPad), and you can open a note file or pick one from the new "A recent note…" list to see its pages.
- **Moving a prefab between pages.** Dragging an item to another page and back onto its first one no longer leaves it invisible.
- **Fewer sudden lag spikes.** Auto-save waits for a pause in your writing before copying the note, so it no longer stalls a stroke.

## 1.2.21

- **Notes in the chart editors.** In the process states, CPU timeline and chart editors, press N (or click Notes at the bottom) to open a Markdown notes pane. It sits beside "On the page", the two share the bottom area, and its top edge can be dragged to resize it. Notes are saved with the figure.

## 1.2.20

- **Reference pictures while drawing.** The process states, timeline and chart editors now have a "To look at" section in Editor mode too, not only when filling in an exercise. Open a picture or PDF, or paste a snippet with Ctrl V.
- **Cleaner mode switch.** Editor, Fill in and JSON at the top of the chart editor are now one segmented control, with no overlapping edges.

## 1.2.19

- **Tool settings stay in the tool bar.** Clicking the selected tool again opens the full settings panel, and the strip in the tool bar now stays visible under it. Both work.
- **Zoom the time axis.** In the process states and CPU timeline editors, Ctrl + scroll (or a trackpad pinch) zooms the timeline in and out around the pointer. Scrolling still changes the painted length.

## 1.2.18

- **Painting follows you both ways.** In the process states and CPU timeline editors, dragging back (before letting go) shortens the stretch you're painting, and the cells you pass over go back to how they were.
- **Slide a row in process states.** The new Shift brush moves everything from the cell you press onwards left or right as you drag, so a skipped time unit no longer means redrawing. Hold Shift to slide every row. New process-state diagrams start with three processes.
- **Insert a blank page before or after.** Right-click a page, or a page in the Pages sidebar.
- **Moving things to another page.** What you drag stays visible over the next page until you let go.
- **Double-click a text box to edit it.** It opens where the box is now (not where it was first typed), and you're back in Select when you finish.
- **Tool settings on every screen.** The settings strip shows under the tools when they don't fit beside them, on phones too, without pushing the page down. Clicking the selected tool again still opens the full panel.
- **Comic Sans** is a text box font.

## 1.2.17

- **Tool settings panel is back on wide screens.** With the settings shown inline in the tool bar, press the selected tool again to open its full panel underneath. Press anywhere else to close it.
- **The menu bar works while a chart or diagram editor is open.** File, Edit, View and the rest stay usable above the editor, and their menus open over it. If another note is opened in the meantime, the editor's result is not put on it.
- **Diagram connectors.** «extend» now points from the extension to the base use case by default, and its icon points that way too. Hold Shift when letting go of a new connection to pick its type and direction. Right-click a connector to change its type, or swap its direction.
- **Diagram text size and colour.** Right-click an element or connector and choose **Text size** or **Colour**.
- **More diagram elements.** Decision, merge and choice nodes can have a name (shown above them). New: activation bars for sequence diagrams, plus input and output pins and interruptible regions for activity diagrams.
- **Copy, cut and paste in the diagram editor**, with Ctrl C, Ctrl X and Ctrl V, from the right-click menu, or with **Paste here**. On the page, Ctrl C and Ctrl X now work with whatever tool is active.
- **Process states editor.** Every time cell now has its own line, with stronger lines and labels at each "Ticks every" interval and a little more room per process.
- **JSON tab.** The JSON text now fills the editor's width instead of a narrow strip.

## 1.2.16

- **Snappier writing.** The line you draw is updated once per screen refresh and only gets its new points, instead of being rebuilt with every pen sample, so long strokes stay smooth (most noticeable in Safari on iPad).
- **Smoother page list.** Page previews are encoded in the background, so finishing a stroke no longer causes a short pause.
- **Prefabs work on iPad.** Tapping a figure in the prefab picker now picks it the first time (Safari treated the tap as a hover), and prefabs are drawn in a way Safari accepts.
- **Process states editor.** Right-click a cell to erase it, or hold the right button and drag to erase a stretch. Scroll over the grid (or use the new Length buttons) to paint 1, 5 or 10 units per click; an outline shows what a click will paint. On the page, processes are now drawn in the same top-to-bottom order as in the editor.
- **Histogram editor squares.** The editor shows each bar's column, so the grid matches the page.
- **Clearer while an editor is open.** The menu bar above a full-window editor is greyed out, since it can't be used until the editor closes (the tabs still work).
- **Two-finger scrolling is reliable again.** Scrolling or pinching while a page redrew under your fingers could leave the gesture stuck, so the pages stopped gliding on after you lifted.

## 1.2.15

- **Copy, cut and paste.** With Select, use **Ctrl C**, **Ctrl X** and **Ctrl V** (⌘ on a Mac), or **Cut** and **Copy** in an item's right-click menu. To paste on any page, right-click and choose **Paste here**, or press Ctrl V. Strokes, shapes, pictures, text boxes and prefabs are copied as they are drawn now. A copied prefab can still be edited.
- **Drag items onto another page.** With Select, let go of an item over another page and it moves there. One undo moves it back.
- **Clearer diagram labels.** A connector's label sits beside its line, can be dragged anywhere, and is always drawn over the lines on its own background. Right-click → **Label back beside the line** resets it. The «include», «extend» and «create» tools now show their letter.
- **Move the tool settings anywhere.** Drag them by their grip and they stay there. Double-click the grip, or use **View → Reset tool settings position**, to put them back.

## 1.2.14

- **One view in the chart editor.** The figure "as on the page" is now a panel under the canvas. Fold it away with its arrow, or drag its top edge to resize it. Both choices are remembered on this device.
- **JSON is back, inside the editor.** An **Editor | Fill in | JSON** switch lets you edit the figure's data directly. A valid change shows straight away, and invalid JSON can't be applied. **Edit its data as JSON…** opens this view too.
- **Solve any premade chart.** Process states, CPU timelines and bar charts offer **Solve…** in their right-click menu. The figure becomes the solution and you fill in your answer.
- **Look at the exercise while you fill it in.** In Fill in mode, the side panel shows the page the exercise is on. You can also open a picture or a PDF there, paste a snippet, or keep regions with the Grab tool's new **Keep for exercises** button.
- **The editors follow the app's theme**, including dark mode, and their buttons have icons. Process rows can be moved down as well as up.

## 1.2.13

- **Long notes open fast again.** Opening a note with a long edit history replayed it in quadratic time. A note with 30,000 edits took 5 seconds to open and now takes a quarter of a second.
- **Trimming history works with tape.** **Cut history** no longer fails with "Compacting would change a page" on notes that have strips of tape, such as taped exams.
- **Lighter pen hover.** The hover ring moves once per screen frame instead of on every pen report (up to 240 a second on an iPad), and it only updates what changed.
- **The pen clicks tool bar buttons.** A long press with the pen used to turn into a drag or a tooltip. Now a pen tap of any length is a click, and a pen drags tools only after it clearly moves.
- **Palm rejection.** A resting palm, recognized by its large contact area, no longer scrolls or draws on the page. After you use the pen, fingers keep panning for 10 minutes (up from 30 seconds).
- **Pen smoothing in the tool bar.** The pen's tool settings now include a smoothing toggle next to pressure.
- **Open & Import and Export.** Import, export and share are now organised into these two tabs, with Notes and Resources subtabs (1.2.12).

## 1.2.0

1.2.0 gathers everything since 1.1.75 into one release.

- **Chart editor for process states, CPU timelines and charts.** Exam prefabs that used to be JSON-only now open in an editor, over the note or in their own window (**Tools → Charts**). You paint the grid, drag the bars or fill in a plot form, with a live preview. Each prefab can also be imported or exported as SVG, PNG or JSON.
- **Exercises to fill in.** Any timeline or chart can be turned into an exercise with **Fill in …**. The student paints the answer, then uses **Check** or **Show solution**. The **Editor** tab keeps the author's answer. There is also a new *Scheduling exercise* prefab.
- **Number keys and a Shift S ring in the editors.** In the chart and diagram editors, 1–9 pick the palette's brushes and tools, and the numbers follow the order you give them by dragging. Shift S opens a ring at the pointer where you can point and let go.
- **Dialogs no longer lock the app.** While a dialog or editor is open, the tabs stay clickable and the window isn't greyed out.
- **Prefabs and UML diagrams.** You can now place prefabs from a picker, edit UML diagrams in a diagram editor, open VP 16 projects and arrange the page menu. A menu also opens at the pointer.
- **Tools and layout.** The tool bar can sit at the bottom, and tool settings show as compact cards. Columns can be reordered, the menu bar can hide itself, and a shape's fill can be changed from its right-click menu.
- **Speed.** PDF pages sharpen quickly when zoomed (on by default), and desktop zoom no longer lays out the note once per page.
- **Recent and welcome note.** Saved notes stay in Recent on every device, and the welcome note can be turned off.
- **Pen.** The hover ring goes away when the pen leaves, and fingers pan while the pen hovers. Android pen hover and floating-drag bugs are also fixed.
- **AI and exams.** This release adds AI batch note-taking, a taped exam generator that draws on several sources, parallel exam creation and solving, and interactive exam HTML inside `.nfedit`. Expand with AI is now reliable, and there are exam visuals, solutions and state diagrams, KaTeX MathML, a live AI inspector, JSON repair and a duplicate finder.
- **Sharing and files.** You can share notes peer to peer with WebRTC QR, and the QR stream no longer deadlocks. Google Drive stays signed in, formats are unified on `.nfedit` with selective resource export, and Ctrl+S overwrites the file in place. Other additions are a spread view, an HTML viewer and auto-covers.

## 1.1.75

- **Android QR note sharing & camera scanning.** Added a LAN note-sharing HTTP server (`ShareHttpServer`) and WebView/camera-permission bridge on Android so **Export and share → Share note via QR…** and progressive `NCQR1` camera scanning work natively on Android as well as desktop.
- **Automatic `.ncstudy` detection from WhatsApp and Android intents.** Declared `.ncstudy`, `application/x-ncstudy`, and `application/json` Android intent filters (`VIEW`, `SEND`, `SEND_MULTIPLE`), fixed byte/filename detection so `.ncstudy`, JSON decks, and Quiz Toolkit Markdown don't get misclassified as `.nfedit`, and routed native opens/drops through the unified importer.
- **Pick a note or keep as General when importing quizzes and flashcards.** Added the import destination picker (`#importTargetDialog`) so imported `.ncstudy` packs, JSON flashcard decks, and Quiz Toolkit Markdown can be attached to any note on the device or kept as General quizzes/decks.
- **Fixed unclickable General & standalone quizzes.** Standalone and imported quizzes/decks in **Study → All quizzes and decks…** are now always clickable, open directly, and save progress to their own storage keys.
- **Rust CI fixes.** Fixed `rustfmt` and `clippy::collapsible_match` warnings in `noteful-core`.

## 1.1.74

- **`.nfedit` v10 persists quizzes, flashcards, and scratchpad notes.** `.nfedit` projects now save and restore each note's flashcard decks, quizzes, and scratchpad conversations alongside the source archive, undo history, Markdown notes, and recognized handwriting text (while preserving versions `1..=9` when empty and keeping audio recordings on-device / in `.notecomp`), and every menu item, export row, new-note format picker, and File Formats help dialog documents what `.nfedit` keeps.
- **Share note via QR in exports.** Added **Export and share → Share note via QR…** to host `.nfedit`, `.notecomp`, or `.noteful` files with tokenized LAN/Cloudflare links and QR codes on desktop, plus direct system share/save and study QR actions on browsers and mobile.
- **Offline progressive QR transfer for quizzes and flashcards.** Added animated multi-frame `NCQR1` QR code streaming (`deflate-raw` + CRC-32) with play/pause/speed/progress controls and camera stream scanning (`BarcodeDetector`) across **Share study material**, **Export → Share quizzes & decks via QR…**, individual flashcards decks, and saved quizzes.
- **Android stylus hover detection & finger-panning while hovering.** Added a native Android `Window.Callback` stylus hover forwarder and DOM `PointerEvent` bridge (`__notecompleteNativeHover`), enabled pen hover preview by default on Android alongside iOS, allowed finger panning while hovering, and labeled hover vs contact events explicitly in **Help → Test pen and stylus**.

## 1.1.73

- **Fixed: AI study dialogs (Fact check, Generate flashcards, Quiz me) layout.** Removed the outer `.ocr-scope` grid from `.ai-fieldset`, wrapped `#studyModel`, its magnifier/manage buttons, `Small model`, `Text only`, and `#studyModelOther` inside `.model-controls`, aligned `Language` and the AI fields to the dialog's label column on desktop, and stacked rows full-width on narrow mobile viewports (`<= 540px`).
- **Fixed: Mobile bottom navigation bar and Ask AI header sizing.** Tightened mobile `.navigation` spacing and button sizes (`<= 520px`) so all action icons (including Find, Layers, and Toolbar toggle) and `Fit` stay visible without horizontal clipping, and gave `.chat-head` selects a readable minimum flex basis alongside the model magnifier controls.

## 1.1.72

- **One-tap Find button on mobile and desktop.** Added a search icon (`#findToggle`) to the toolbar actions (which moves into the mobile navigation strip) and a search toggle (`#textFindToggle`) to the text viewer bar so `Ctrl+F` find is one tap away without opening Home or menus.
- **Undoable page reordering.** Pages can now be reordered by dragging page cards or clicking Up/Down arrows in the Pages sidebar, or from `Move page up` / `Move page down` in the Pages menu, with full undo/redo, `.nfedit` project persistence, and `.noteful` export support.
- **Icons in the Share / Export dialog.** Every option in the Share / Export dialog now displays a matching icon alongside its title and description.
- **Study export actions in the File menu.** Added `Share or export study material…` and `Export study to Anki` directly to the File menu and Command Palette.

## 1.1.71

- **Redesigned Layers sidebar with clear lock/visibility icons and reordering.** Clicking anywhere on a layer card selects it with the accent color; Lock and Visibility use clear padlock and eye icons with an amber `"Locked"` badge and toolbar indicator when a layer is locked; locking or hiding the active layer automatically switches tools to an editable layer so drawing and text tools never silently stall; and layers can be reordered by dragging or with Up/Down arrow buttons.
- **Fixed: Tap on stroke to jump to audio/transcript time across layers.** Tapping a timed stroke with `Audio tap` (or `Pan` / `Select`) now jumps to its recording timestamp even when the timed stroke's layer is locked, when an item is locked, or when another layer or shape sits above it.
- **Hold Forward or Back in audio to skip faster.** Pressing and holding the Forward (`+10s`) or Back (`-10s`) transport buttons (or holding `L` / `J`) continuously repeats and accelerates skipping through recordings.
- **Random order (Shuffle) toggle for Anki flashcards and quizzes.** Both the Quiz window and the Flashcards study dialog now have a Shuffle toggle button in their header to ask questions and cards in random order or in note/deck order.

## 1.1.70

- **Audio volume slider and mute button.** The audio window now has a volume slider (`0%` to `100%`) and a mute/unmute button below the position bar, remembered across recordings and sessions.
- **Faster auto-save hashing on large notes.** Auto-save now computes content digests directly in the Rust/WASM core (sampling large embedded PDFs and audio while hashing all structured and stroke blocks in full) and reuses the digest when the edit history mark has not moved, avoiding a second `.noteful` export and 250 MB buffer transfer on every auto-save tick.
- **Reader cleanup.** Split auto-save, the download queue window, page/note export wiring and the text box editor out of `app.js` into dedicated tested modules, and audited promise rejection handling across the reader.

## 1.1.69

- **Mouse Back and Forward buttons.** Mouse buttons 4 and 5 (plus `BrowserBack` / `BrowserForward` and `Alt+←` / `Alt+→`) navigate back and forward across page jumps, between an open document and Home, across grouped documents, inside Home, Google Drive and Internet Archive folders, and in web links (which also gain a Forward button in their bar).
- **Fixed: Home and the current tab on desktop.** Opening Home while a document is open highlights the Home button and unselects the tab; clicking the tab, clicking Home again, switching back from another tab, or clicking the open document's card in Recent returns to the open document without reloading it, and keyboard scrolling works on Home while a note is loaded.
- **Consistent `h:mm:ss` audio times and cut-audio transcripts.** Audio times are shown as hours, minutes and seconds (`0:00:00`) in both the position bar and the segment cutter, and text transcribed from a cut audio segment is also placed into the Transcript dropdown (`#transcriptPanel`) with click-to-seek.

## 1.1.68

- **Fast drawing on pages with many strokes.** Added lines keep their formatted SVG in the engine, the edit history is read in a single pass, and drawing a stroke sends and inserts only the new element into the page on screen instead of rebuilding the whole page SVG after every stroke.
- **Audio playback speed, smoother seeking and lighter ink sync.** A speed control in the audio bar (0.5× to 3×, `[` and `]` step it, remembered across launches, pitch preserved), dragging the position bar seeks at most once a frame, timed ink is dimmed only on pages in view (and not at all while sync is off), and the transcript panel names its backend.
- **Smaller builds and fixes from the November audit.** Release builds use fat LTO and minified `pdf.js` (about 1.7 MB smaller in the app shell); automatic saves made from text show their size instead of `NaN MB`; recognized text on valid pages is kept if one page is refused; desktop Internet Archive downloads can be cancelled and enforce a 2 GiB limit; and the reader pages carry a Content-Security-Policy.

## 1.1.67

- **Fixed: Restart now reopens the app after an update** on Linux. The app closed and stayed closed; it now comes back on the new version. (The restart is run by the version you update *from*, so this takes effect on the update after this one.)
- **Home polish.** The File, Folder and Back to document buttons are no longer cut off by the filter bar; section titles line up with their content; Sort is a chip like the filters (A – Z); filters, Favourites, With audio, Back to document and Change folder… have icons.

## 1.1.66

- **Fixed: `.notecomp` and `.notepart` files get their cover in Recent.** Opened with File… (or from Drive), these packages showed a blank card; the cover is now read from the note inside the package, without loading the whole file.
- **Fixed: large files from WhatsApp open on Android** (from 1.1.65, which was not published). Shared files are copied to the app's cache a piece at a time instead of being read whole into memory, so big ones no longer fail with *OutOfMemoryError*.

## 1.1.65

- **Fixed: large files from WhatsApp open on Android.** 1.1.64 read a shared file whole into memory, so big ones (a long PDF, a note with audio) failed with *OutOfMemoryError*. The file is now copied to the app's cache a piece at a time and the reader loads it from there, whatever its size; the copy is deleted once the file is open.

## 1.1.64

- **Fixed: files from WhatsApp open on Android.** Opening a `.notecomplete` (or any note, PDF or image) that WhatsApp, Gmail or Drive hands over failed with *Unsupported scheme*; the app now reads those files through Android's own content provider, for both Open with and Share.

## 1.1.63

- **Open with and Share, fixed.** On Linux the app now registers its file types and menu entry on launch, so `.noteful`, `.nfedit`, `.notecomp`, `.notecomplete` and `.notepart` open in NoteComplete by double-click.
- **Android lists NoteComplete in Share and Open with** for the generic types WhatsApp and file managers attach to files (octet-stream, zip, gzip).
- **`.tar` files open too**, since `.notecomplete` packages are tar archives: from the file picker, Open with, and Share.

## 1.1.62

- **Releases are published as the latest release.** Since 1.1.43 they were published as pre-releases, and the links on the website and in the README (`releases/latest`) skip those, so they still led to 1.1.42. The apps' own update check already looked at pre-releases too, and keeps working.
- **Recording says what it is waiting for.** *Record* shows *Waiting for the microphone* at once, explains after a few seconds how to allow it when no question appears (Safari on an iPad, a home screen app), and names the problem when it fails (blocked, no https, no microphone, in use by another app). A browser that rejects the raw-audio settings or the recorder's format is asked again without them, which Safari needed.
- **Shapes from the pen, **On lift**, made clearer and easier to trigger.** Holding the pen still now works in **On lift** as well (in that mode it did nothing, which made the setting look broken), so a stroke the lift test passes over can still be snapped by holding. The message after a lift says what happened (*Rectangle made from your stroke. Undo removes it*) instead of asking you to lift a pen that already has. The test on lift is a little less strict (tolerance 0.026 → 0.03, lines from 120 units instead of 150). Large, clean strokes only: a big O is still an ellipse. The choices say what they do: **Hold**, **On lift** (holding still works too) and **No shapes**.

## 1.1.60

- **Fixed: File → Export no longer crowds its row.** With NFE added the four formats did not fit the menu's 250 px, so the row was squeezed against the label; the File menu is wider on computers (300 px), and the Export, Pages as and Study as chips share one size and end at the same edge.

## 1.1.59

- **The same + in every ring.** Colours show the first three, **Any colour** and the **+** in the Pen, Highlighter, Shapes, Tape and Text rings; the shape kinds start with Rectangle, Ellipse and Triangle; the Pen's modes with pressure and shapes from the pen. The **+** is always last, and what unfolds comes after what is already there, in the same places, so nothing jumps when it opens. The Pen's and Text's rings stay at the base size, the Highlighter's and Shapes' shrink (112 → 101 px of radius). Dragging colours into a new order no longer drops the ones folded behind the **+**.
- **Tools centred in the compact tool bar on phones.** In a phone's tool bar the tools sit in the middle of their bar instead of from one end; if they do not all fit they still scroll from the start.

## 1.1.58

- **New default pen widths: 2, 4, 7 and 11 px** (they were 1, 2, 4 and 8). 4 px is the width that looks right beside Noteful's, so it is the second one and the pen starts at it; the finest is a little thicker and the two above rise gently. Widths you set yourself are kept; a pen still on the old defaults moves to the new ones.

## 1.1.57

- **A **+** in the quick menu opens the other choices.** The Shapes ring shows Rectangle, Ellipse and Triangle, and a tinted **+** (a control, not a choice) unfolds Line, Arrow, Star, **Graph** and **Table** in place; **−** folds them back, and the chosen shape always shows. The Highlighter's colours show three and a **+** for the rest, and the Pen's modes have **Pen smoothing** and **Pen hover preview** behind a **+**. The rings are smaller, and more can be added the same way.

## 1.1.56

- **Pen smoothing on or off.** **View → Pen smoothing**: off, the Pen and the free highlighter follow the pen exactly as it moves. Remembered on this device.
- **What a button does, on a phone or tablet too.** Press and hold an icon for a moment (or hold a pen over it) and its name appears, as the tooltip does with a mouse; that press does not also press the button. The quick menu keeps its own hold.
- **A fuller welcome notebook on the website.** New pages for drawing, calculation (math text boxes, graphs, tables), reading and finding, listening, and study, a corrected explanation of Online sharing (a temporary Cloudflare link, from the desktop app) and of the files, and more keys. Its notes follow each page.

## 1.1.55

- **Pen hover preview.** **View → Pen hover preview** shows a ring at the pen's tip, as wide and as coloured as the stroke it would draw (the eraser's size, dashed, for the eraser), while the pen hovers over a page with the Pen, Highlighter, Eraser or Tape. It is on by default on iPad and Mac with touch (an Apple Pencil shows nothing of its own) and off elsewhere: Samsung and other Android devices already draw a system-wide hover pointer. The choice is remembered per device.
- **Automatic saves are compared by content.** Each automatic save keeps a digest of what the note holds (its .noteful export), and a note opened from a .noteful is compared with it by content, not by undo history, so an automatic save that is the same note is no longer offered. Automatic saves made before this are compared as before.

## 1.1.54

- **Export from the ⋯ menu.** On a Recent note, ⋯ has an **Export** row (NF, N+MD, NFE, NC, PDF) that opens the note and exports it; Google Drive and Internet Archive cards have a ⋯ too, which downloads, opens and exports. The File menu's Export row gains **NFE**, the project (.nfedit) with its whole edit history.
- **Fixed: scrolling a menu with the wheel.** In a narrow window the menu bar scrolled sideways instead of the open menu scrolling down.
- **Fixed: "Delete history up to now".** The size it frees is at the right edge of the row.
- **Fewer recovery questions.** When the automatic save is byte for byte the note just opened, it is not offered.
- The File menu's export rows sit on the same centre line.

## 1.1.53

- **Ask AI and the card practice's AI bar, tidied.** Ask AI's title has the AI spark, New conversation and Close are icons, and what is sent with the question (page, selection, notes) is labelled **Send**. In card practice, the AI tool and model sit in a tinted bar with an AI tag, and the material chips (Page, Source PDF, Notes, Whole note) are on their own row under **Send**; Ask AI has the spark.

## 1.1.52

- **Fixed: the audio window's buttons now stay at the right edge.** Download, minimize, restore and close followed the title and left empty space beside them when the window was made wider; the title now takes the free room.

## 1.1.51

- **Arrow buttons look like the folders' Back.** The text arrows (transcript sections ← →, Find ↑ ↓ in notes and text documents, the web page's Back, Internet Archive's Back to repositories and Up) are round icon buttons on a light fill, with tooltips.
- **Transcript tools are icons.** Edit, Revise with AI, Undo revision and Export sit beside Transcribe as icons (the names show on hover). The audio window's right-hand icons sit as close together as the left-hand ones.
- **AI is set apart in quizzes and dialogs.** In a quiz, Explain (was Clarify), the saved Explanation and Double check form one tinted AI group, apart from Hint and Dispute; Export to Anki is an icon next to Next. In Generate flashcards, the AI tool and model sit in their own AI box.

## 1.1.50

- **Voxtype transcripts keep time with the audio.** Voxtype returns text for each 30-second piece without word times, and the words were spread evenly over the whole piece, so the highlight ran ahead or behind wherever the speaker paused or a piece began or ended in silence. The silent stretches are now found with ffmpeg and the words are placed only on the spoken parts, by length. Transcripts made before need **Shift-click on Transcribe** to be made again with this timing.
- **Audio window.** The transcript heading no longer shows as a lighter box, and the section arrows are proper buttons level with the range and the Follow audio switch.

## 1.1.49

- **Fixed: Restart after an update closed the app without reopening it.** The old window still held the app's single-instance lock, so the new one quit at once; the lock is now released first.
- **Fixed: the filter bar's background.** It is drawn in the page's own colour, with a thin line below, and sits flush at the top of the scroll area.

## 1.1.48

- **Smoother page dragging.** Moving the pages with the wheel button, a finger or the Pan tool writes the scroll position once per frame instead of for every pointer event, working out the current page takes two checks instead of a search through all pages, and changing page no longer walks the whole page list.

## 1.1.47

- **Recent's filters now work on Internet Archive too, and stay in view.** Type, Modified, Size and the sort apply to Internet Archive listings as well as Drive and Recent, and the filter bar stays at the top while you scroll down to the Cloud section.

## 1.1.46

- **Search all of Drive from inside a folder.** In the Google Drive browser, an **All Drive** button next to Search appears once you open a folder. Turn it on and the box finds folders and notes by name anywhere in your Drive, so you no longer have to find the folder first; Back returns to the folder you were in. Off, the box filters the open folder as before.

## 1.1.45

- **Tool bar on the left or right.** **View → Tool bar** puts the page row and the tools at the top (as before) or as two slim columns on the left or right, like the drawing tablet's dock, on computers, tablets and phones held sideways; a phone held sideways gets the pages' full height. The page row has a button for it too: it shows where the bar is and moves it on (top, left, right). Remembered on this device.

## 1.1.44

- **The quick menu has the tool bar's options.** The pen's ring has **Shapes from the pen** (tap it for Hold, On lift, Off), every tool with colours has **Any colour…** after its palette, the Shapes ring has its widths beside undo and redo (2 and 4 px shown, the others hidden at first), and **Lock in place** is among the tools (hidden at first: hold any tool to show it). On phones, where the tool bar's settings do not show, the quick menu was the only way to reach some of them.

## 1.1.43

- **Fixed: phones held sideways.** In landscape on a phone the menubar, tool bar and page row took almost half the screen, the page list stayed open beside the pages and the tool bar pushed the window wider, so the whole page was zoomed out. Now the page row and the tools share one row (tools as icons, scrolling sideways), the page list opens as a drawer, and the pages get the full width and about three quarters of the height.

## 1.1.42

- **Fixed: Ask AI's head in a narrow panel.** On phones (and in the panel's usual width) the AI tool and model lists had shrunk to their arrows beside the search and Small model; they now get a row of their own under the title and the window's buttons.

## 1.1.41

- **Fixed: the layout on phones and in the web app.** In 1.1.40 a broken tag in the shape picker put the page row and the pages inside the tool bar, so phones zoomed the whole page out. A test now checks that rows of buttons close every tag.
- **Updates on Android.** **Help → Check for updates…** now works in the Android app: it compares the app with the newest release, can look by itself when the app opens, and **Download** opens the new APK in the browser to install it over the app. Versions before 1.1.41 cannot check: install this one by hand once.

## 1.1.40

- **Choose what the quick menu shows.** Hold any item of the quick menu (or right-click it) for its settings: change a colour or width, **Hide from this menu**, or tap an item hidden from the same place to show it again. Remembered on this device.
- **A smaller Shapes menu.** Graph and Table start hidden in the quick menu (show them again from any shape's settings), and a crowded ring makes its items a little smaller instead of growing.
- **Tool bar without names:** **View → Tool names in the tool bar** off shows the tools as icons only.
- **Star before Graph and Table** among the shapes.

## 1.1.39

- **Tables.** **Edit → Insert table** (**Shift Y**) or the Shapes tool's **Table** (drag its box): type in a grid of cells, Tab and the arrows move, Tab in the last cell adds a row, and buttons add or delete rows and columns where the cursor is; a bold header row on a tinted band; `$…$` in a cell is math. Select the table to move or resize it, **Edit table…** to change it.
- **Graphs you can edit.** The graph editor has several functions in their own colours, the x range, y fitted to the curves or set by hand, grid and numbers on or off, and a live preview. Select any part of a graph to move the whole graph, **Edit graph…** to change it (one undo brings the old one back), Delete to remove it. Graph and Table are in the Shapes tool and the quick menu too.
- **Edit formulas in place.** A text box that is one formula is edited as a formula: tap a numerator or an exponent to change it, arrows move through it, Backspace removes whole pieces. The math keypad has ← → ↑ ↓; in boxes with words and `$…$` the arrows step over whole commands.
- **Less memory.** The dictation speech model is released two minutes after the last take, and the OCR word lists three minutes after recognition.

## 1.1.38

- **Shapes from the pen.** Draw a line, arrow, rectangle or square, ellipse or circle, triangle or star with the Pen and keep the pen still for a moment: it becomes a clean shape in the pen's colour and width, with all the usual handles (corners, turning, fill). Move before lifting to resize it. Shapes drawn at an angle keep their angle, and one undo removes them. The Pen's settings choose **hold** (default), **on lift** or **off**; **View → Shapes from the pen** turns it on or off.
- **Star** in the Shapes tool, with fill like rectangles, ellipses and triangles.
- **Math in text boxes.** The **∑** button in the format bar makes a text box LaTeX, typeset on the page (`\frac{a}{b}`, or `$…$` parts among words), with a live preview. A **math keypad** at the bottom of the window writes fractions, powers, roots, functions, Greek letters and calculus with the cursor in the right place (Tab goes to the next empty place); on phones and tablets it replaces the system keyboard. AI tools connected through the note server can write math text boxes too.
- **Graphs.** **Edit → Insert graph** (**Shift X**) puts axes and a grid to draw on; the keypad's graph key plots a function of x (`y = \sin x`, `\frac{1}{x}`…) on them. Every part is an ordinary item and one undo removes the graph.
- **Text from part of a recording.** The scissors in the audio panel (**Shift K**) choose a segment by dragging two handles, typing times or marking the playing position, and give only its text: at once from the transcript if there is one, otherwise by transcribing just that part. Copy it, add it to the notes or put it in a text box.
- **AI without installing anything.** The web version gets quizzes, flashcards, Ask AI and explanations from a model that runs in the browser on the graphics card (WebLLM, WebGPU); the desktop app offers it beside your AI tools. Models download once. Pages are read with the app's own handwriting recognition. A **Small model** checkbox beside every model list splits the work page by page (on by default for this model).
- **Text format bar in the tool bar:** **View → Text format bar in the tool bar** puts the font, size, style and colour controls in the tool bar's settings row instead of a bar over the box. The floating bar now stays inside narrow windows.
- **More keys:** Shift P page list, Shift G go to page, Shift I insert image, Shift B blank page, Shift O recognize text, Shift E export to Anki, Shift U lift or cover all tape, Shift X graph, Shift K text from part of a recording.
- **Model search everywhere:** the magnifier for long model lists is in the flashcards, quiz, explain and handwriting dialogs too.
- **Fixes:** the audio window keeps its buttons on one row as it is resized; tape stripes are drawn in a way Safari on iPhone and iPad handles.

## 1.1.37

- **One place for study material.** **Study → Share study material…** replaces the separate Send, Receive and Import items: its **Send** tab sends the note's flashcards, quizzes and notes (or saves a file), and its **Receive** tab shows the QR code and PIN for another NoteComplete to send you some (the desktop app), with **Import a file…**. In the web version, Receive offers the file, and explains that receiving live needs the desktop app.
- **The Online tab's links are set apart:** Guests, Tablets and Study material each have their own block and QR code, with a divider between them.
- **Sending from the web app** says why a plain network address cannot be used from an https page (the browser blocks it) and what to use instead: the other NoteComplete's online link, the desktop app, or a file.

## 1.1.36

- **QR code and PIN for receiving study material.** **Study → Receive study material…** shows a QR code and link (and the address and PIN) for another NoteComplete to send you flashcards, quizzes and notes; with online access on, a second link works from any network. Scan the code with a phone's camera and NoteComplete opens ready to send the newest note's material to that computer, or in **Send study material…** use **Scan its QR code** (browsers that can read QR codes) or type the address and PIN. The link only lets a device send: it cannot join the session as a guest or a tablet.
- **Notes beside text documents, and for guests.** A text or Markdown document now has a **Notes** button in its bar and **N** opens the Markdown notes beside it, as for HTML pages. In a shared session, guests can close and open the notes panel (button and **N**) instead of having it fixed open, and a guest viewing the host's shared text document gets the shared notes beside it.

## 1.1.35

- **Icons in the top menus.** File, Edit, View, Pages, Study and Help have an icon on each action, related actions grouped between rules, toggles and tools marked with a ✓ at the right edge, and shortcut keys in one column.
- **Joining a big note shows how far it is.** The tablet or guest sees the stages (the computer preparing the note, receiving it with megabytes, speed and time left, opening it) on a bar that fills, and the computer's bar shows who is receiving the note and how far ("Tablet · 43 %"). The note is sent in parts, compressed as it goes (above 32 MB with a fast setting that is four times quicker and 1% larger), so it no longer waits for the whole compression before the first byte.
- **Sharing keeps copies in step.** Every 10 seconds, if there were edits, every copy checks that it matches the computer's; one that drifted is reloaded and the computer says which. A connection that went quiet (Wi-Fi power saving, a link that dropped without telling anyone) is noticed within 30 seconds and resumed with only the missed edits.
- **Tildes, accents and dots keep their shape.** A small mark is followed more closely by the line and not rounded when the pen lifts (a tilde lost a third of its height before), and a stylus' pressure changes the width of a small mark less, so accents no longer turn into needles. Long strokes are smoothed and pressure-drawn as before.
- **Sharing a text or Markdown document shows its content.** Guests of a session see the host's open `.txt`, Markdown or converted file as text (read-only), and it follows the host's typing. Until now they saw nothing.
- **A new Sharing dialog.** **Local**, **Online** and **Fixes** tabs. Local has the address and a 6-digit PIN (with Copy, the time left, and New PIN) that now works for **guests as well as tablets**, plus copyable links with QR codes for the tablet and for notes guests. Online keeps the internet links. Fixes lists what to try when a device does not connect, with the firewall command and the choice of network address. **Join as drawing tablet** and **Join shared notes** both accept an address and PIN.
- **The highlighter looks final as you draw it.** It blends with what is under it (multiply) while it is drawn, as the page's render does, so the colour and the text under it no longer change when the render arrives (a live line differed from the final one on 1.7% of the pixels in a test; now none).
- **Folders:** the Back button is an icon at the right end of the folder's heading, and headings (Folders, Recent, Cloud) are centred on their arrow.
- **The Sharing dialog explains Tablets and Guests.** One address and PIN, then a section for each kind of device saying what it gets.
- **Highlight PDF text by dragging across it.** The highlighter has a new **Text** mode (in the tool bar's highlighter settings and in the hover menu): drag from one word to another and the words in between are highlighted, one band per line, as in a PDF reader; a click highlights a word. A multi-line selection is one undo step. The bands are the highlighter's own lines, so they can be moved, recoloured and erased like any other. On a page with no text (a scan) it draws a straight highlight and says so.
- **Send study material to another NoteComplete.** **Study → Send study material…** sends the open note's flashcard decks, quizzes and Markdown notes (your choice) to another NoteComplete that is sharing: type its address and PIN (same network) or paste its online link (any network, from the app or a browser). The other side is asked first; the material is added to the same note when it has it, else kept as a note of its own in **All quizzes and decks**. It can also be saved as a `.ncstudy` file and opened with **Study → Import study material…**.

## 1.1.34

- **Google Drive stays connected in new tabs.** The Drive sign-in is shared by every tab and window, so opening a tab no longer unlinks Drive; Disconnect applies to all of them.
- **Check Drive for a newer version.** The **⋯** menu of a Drive note in Recent can check Drive on demand. It always answers (up to date, not found, or not connected) and compares file contents, not only dates.
- **Fewer "which save?" questions.** Opening a note no longer asks between the automatic and manual save when they are the same, and a manual save no longer leads to an identical automatic copy.
- **Automatic save pills** in File have one size.
- **The ⋯ menu of a note** has an icon on each action, shorter labels, a darker outline and rules between groups; Drive's **Back**, **Refresh** and **Disconnect** are icons.
- **Filters are dropdowns.** On Home, Type, Modified, Source, Size and Tags are one dropdown each, with checkboxes (Modified takes one value), showing what is picked; Favourites and With audio stay as toggles.
- **Cut history.** The ⋯ menu of a project (.nfedit) in Recent has **Cut history…**, which opens it and deletes its whole undo history. Hovering ✂ in File → automatic saves says how much space the cut frees, and the confirmation says it too.
- **Text and Markdown documents stay in the page.** Long words and links break, code wraps, wide tables scroll in their own box and pictures shrink to fit. The folder ⋯ menu wraps long names and paths.
- **Edit Word, OpenDocument, Excel and CSV files as Markdown.** They open as Markdown as before, now with an **Edit** button. **Save** writes a copy (`Name.md`, or `Name (2).md`) beside the original and never changes it; saving again updates that copy.
- **Pictures.** Pictures in `.docx` and `.odt` files now show, kept in a `<name>_files` folder that the saved copy links to (a browser download is a `.zip` of both). Markdown files show pictures linked from beside them in the desktop app, and a missing picture shows its description.
- **Search models.** In Ask AI, a magnifier beside the model list opens a search box over the tool's models, for long lists such as OpenCode's.
- **Resize windows with Ctrl + right button.** Holding **Ctrl** and dragging with the right mouse button resizes Ask AI, quiz, flashcard and audio windows from the nearest corner (it was Shift + drag). Ctrl + drag still moves them.
- **New folder** is now a folder-with-plus icon, and the arrow beside **Recent** is centered with its title.

## 1.1.33

- **Resize all pages.** The **Page size** dialog has **Resize all pages** next to **Resize this page**: every page takes the chosen size in one step (space added and Original follow each page's own size), and one Undo restores them all.

## 1.1.32

- **AI fact check.** **Study → Fact check…** (**Shift+F**) has your AI tool check the current page, some pages or the whole note for errors, inconsistencies (also between pages), unclear and missing points. The findings, each with a correction, are added to your Markdown notes under each page's badge, with the pages that need nothing listed too.

## 1.1.31

- **Delete the edit history.** Projects (`.nfedit`) keep every edit for undo and grew without end. In **File**, ✂ beside an automatic save deletes the history up to that save, and **Delete history up to now** deletes all of it: strokes, pictures and text drawn and later erased go with all their edits, as do moves replaced by later ones and what was undone. The note stays exactly as it is (every page is checked to draw the same before anything changes), the file is smaller once saved, and undo stops at that point; later edits still undo.

## 1.1.30

- **High-quality recognition settles on real words.** Readings that are words count double in the vote between passes, and each word is then corrected as a spelling checker would: the reading, what other passes read there and words one or two changes away are weighed by how common they are and how likely the change (*ce* → *se*, *Lempo* → *tiempo*, *trabjndo* → *trabajando*). In our handwriting tests this reads 79 % of the words right instead of 72 % in a messy hand, and 56 % instead of 45 % in a harder one.
- **Every chosen language counts.** Word lists now cover English, French, German, Italian, Portuguese and Catalan too (all but Chinese), and a word of any chosen language is kept: English terms in Spanish notes are no longer "corrected".
- **Quick result first.** With high quality, a new option (on by default) reads every page as Normal first, so Find has the words at once, then runs the remaining passes and votes them together with that first reading instead of starting over.

## 1.1.29

- **Chinese text recognition.** Simplified and traditional Chinese are among the languages of **Pages → Recognize text**, and Find matches Chinese character by character (学习 is found wherever recognition split the line).
- **High-quality recognition.** A new **Quality → High** option reads each page more ways (larger, with thicker strokes, line by line and as scattered text) and lets the readings vote; in our tests with messy handwriting it reads three words in four right instead of half (normal quality improved too, to two in three), at about one and a half times the time.
- **Fewer misread Spanish words.** With Spanish chosen, misread words are corrected to the likeliest Spanish word a look-alike letter away (*procecador* → *procesador*), and missing accents come back (*direccion* → *dirección*). Real words, rare ones too, are never changed, and Find still finds what was read.
- Recognition no longer merges two different words of one reading, and words come out line by line in reading order.

## 1.1.28

- **Move and resize windows from anywhere.** As in a tiling window manager: hold **Ctrl** (**⌘** on a Mac) and drag anywhere on the Ask AI, quiz, flashcard or audio window to move it, or hold **Shift** and drag to resize it from the corner nearest the pointer. The new place and size are remembered.

## 1.1.27

- **Erase in the Grab menu.** Grab a region and choose the eraser icon to remove all the ink in it at once; one Undo brings it back.
- **The eraser removes shapes.** Rectangles, ellipses, triangles and arrows made in Noteful (such as highlighter circles and Δ marks) used to be skipped by the eraser; it removes them now, like strokes.
- **Resizing a group lands where the preview shows.** Resizing several items at once (for example boxes with highlighter behind them) moved each one away from where it was shown while dragging. They now stay as previewed, the ink keeps its look (thicker when enlarged, so a highlighter still covers what it covered), and the selection box stays around them.

## 1.1.26

- **A smaller Grab menu.** The buttons under a grabbed region are icons now (Select, Copy text, Ask AI, Add to chat, Cancel), with their names on hover, so the menu covers less of the page.

## 1.1.25

- **Open with, on every system.** NoteComplete appears in "Open with" menus on Windows, macOS, Linux, Android and the installed web app (Chrome, Edge, ChromeOS). It is the default for its own files (`.noteful`, `.nfedit`, `.notecomp`, `.notepart`); for PDFs, images, Markdown, text, HTML, Word, OpenDocument and spreadsheets it is only offered, and your default app stays as it is.
- On the desktop, files opened from the system open in a new tab of the open window and join Recent, so Save and Rename work as usual.
- On Android, files keep their own names instead of being renamed to `.noteful`, and NoteComplete accepts files shared from other apps. The installed web app accepts shared files too.

## 1.1.24

- **S Pen button closes the quick menu too**: pressed again while the pen hovers, it closes the menu it opened (holding it does not open it again).

## 1.1.23

- **Strokes no longer disappear while you write.** A finished stroke stays on screen until the page's new drawing shows it, whatever redraws the page in the meantime (someone else's edit, a zoom, the PDF image arriving).
- **Sharing: no more skipped strokes.** Someone else's stroke stays visible from its live line until it is drawn into the page, instead of vanishing for a moment, and their strokes that were still on the way are no longer dropped.

## 1.1.22

- **Hold the quick menu's ×** to show or hide the tool bar, like View → Tool bar (Shift + T). The menu stays open; a tap on the × still closes it.

## 1.1.21

- **Joining a shared note is several times faster.** In tests on a 5 Mbit/s link, a tablet's first join of a 3-page PDF note went from 15.9 s to 4.6 s and from 60 MB to 2.8 MB; joining again takes about 2 s.
  - The computer now compresses what it sends (the app and the note) and lets the device keep the app between sessions instead of downloading it again every time.
  - A device joining over the internet no longer downloads the speech and text-recognition engines (52 MB) while it joins; they come on first use.
  - The sharing address keeps the same port between sessions when it can.
  - A tablet or guest that loses the connection for a moment gets only the edits it missed, not the whole note again.

## 1.1.20

- **PDF pages stay visible when zoomed in.** Past a size many tablets cannot show (4096 px a side or 16 MP; the Xiaomi Pad 5, for example), a page's PDF was drawn on a canvas the browser left blank. Pages that large now show the PDF as a picture, which is shown in tiles.
- **Adding pages to a PDF note keeps the PDF on its pages.** Rebuilding the pages could let the old ones, still drawing, take a PDF picture away from the new ones.

## 1.1.19

- **The website shows its real version on Home.** The badge said v1.0.1 on the web; the version is now written in when the app is built, so the website, the desktop app and the pages a computer shares with guests and tablets all show the right one.

## 1.1.18

- **Open Word, OpenDocument, Excel and CSV files**:
  - Formats: `.docx`, `.odt`, `.xlsx`, `.ods`, `.csv` and `.tsv` open as Markdown, read-only, to read, search and study.
  - What comes through: headings, lists, tables, links, bold, italic and footnotes; pictures show as a placeholder.
  - Spreadsheets: each sheet becomes a table, the first 1000 rows and 50 columns.
  - Saving: *Save* downloads the Markdown and never touches the original. *File → New from Markdown…* turns it into a note.
  - The readers load only when such a file is opened.

## 1.1.17

- **Text no longer disappears when you finish it.** The typed text stays where it is, as typed, until the page's new drawing shows it. On PDF pages this used to leave a visible gap. It also holds for everyone in a sharing session, and an edited box no longer flashes its old text.
- **Sharing:** someone else's stroke on the same page no longer closes the text box you are typing in.

## 1.1.16

- **Drawing tablet: new page, tape and text.**
  - The tablet's dock gains **New page** (a blank page after the current one, the same size), **Tape** (with its colours, widths and strip or rectangle) and **Text**.
  - Tapping tape on the tablet lifts it there.
  - Each edit reaches the computer.
- **Text with a finger or pen** opens the box when you lift, and on phones and tablets the keyboard opens with it. The box scrolls above the keyboard while you type. Dragging with the Text tool moves the page.

## 1.1.15

- **Grab in the quick menu**, last on the ring (key 9). With Grab on, opening the menu (Shift + S, Shift + right-click, Shift + pen, the pen button, two fingers or a pen held still) never starts a grab, and a grabbed region and its menu stay as they were. **Select** from the menu turns a grabbed region into a selection, as the tool bar's Select does.
- **Choosing a tool in the quick menu no longer opens its settings in the tool bar**: the menu shows them itself.
- **iPad: two fingers held open the quick menu again.** Safari reports fingertips in sizes the app took for palms; fingers landing together, a lost touch end, and a Pencil hovering nearby also stopped it. Safari's own pinch is kept off the pages.

## 1.1.14

- **Guests: notes first, then the note, with each step shown.**
  - A guest's notes now stay the shared ones while the note loads (they were briefly replaced by the note's own).
  - The pages appear as soon as they are made, instead of after the first page's PDF is drawn.
  - A small bar shows *Connecting…* and *Loading the note…*.
- **The notes stay visible for guests** all session long, also when they can only read them.
- **View-only sessions**: a guest who tries to draw is told the note is shared view-only.

## 1.1.13

- **Guests can draw**: someone who joins a shared note now sees its pages and the tool bar, and draws on it (in sessions that allow editing). The pages and tools were hidden, leaving only the notes panel.
- **The ? beside Export and Save as** is a small blue circle right after the label, instead of a grey button below it.

## 1.1.12

- **Long notes are much lighter and faster.** On a 193-page PDF, scrolling through every page:
  - peaks at 414 MB instead of 1.2 GB;
  - is three times faster;
  - leaves 309 MB in use instead of 1 GB.

  Drawing on it takes half the work. Pages away from the screen let go of everything (their selectable text used to stay). A thumbnail is drawn when it comes into view and again only when its own page changes. PDF pages are drawn at the size the screen needs. Details and measurements: [PERFORMANCE.md](PERFORMANCE.md).
- **Writing on PDF pages with lots of ink** stays smooth: such pages show the PDF as a picture instead of a canvas.

## 1.1.11

- **Quick menu, the same everywhere**:
  - Every tool's settings sit in the same places: colours across the top, from 12 o'clock and left to right; sizes along the bottom, from small on the left to large on the right; modes on the left; undo and redo on the right.
  - Hold a colour (or right-click it) to change it with the colour picker. Hold any colour or setting and drag it to reorder.
  - **Shift + right-click** opens the menu too.
- **Widths in px, your own**: each tool's widths (pen, highlighter, tape, shapes) are presets in the tool bar and in the quick menu. Hold one (or right-click it) to set it to any width from 0.5 to 100 px, with a slider and a preview; **Default widths** puts them back.
- **Tools remember their settings**: each tool comes back with the colour and width it was last used with, and the highlighter, tape and shape kinds are kept too.
- **Text boxes**: **Esc** now keeps what you typed. **Shift + Esc**, or the **×** at the box's corner, discards it.
- **View → Tool bar** (**Shift + T**) hides the row of tools for more room; the quick menu has them.
- **Two formats to save in**: a new note is a NoteComplete project (`.nfedit`, the default, also for canvases) or a Noteful file. `.notecomp` and Noteful + Markdown are exports, and a **?** beside *Save as* and *Export* explains each format. `.notecomp` and `.notepart` files keep opening.
- **S Pen**:
  - Holding the button and tapping never erases; it opens the menu every time a pen is in use on Android.
  - On iPad, the menu no longer opens by accident: a long press never opens it, and the two-finger hold ignores palms and the moment right after the Pencil.
  - Pen calibration shows live what the pen sends.

## 1.1.10

- **Auto-save** (File menu, on by default): every minute while a note has changed, and when you leave the app, a copy goes into automatic slots on this device, never over your file. Each note keeps its last five, listed in File; **All automatic saves…** opens or deletes any of them. Opening a note with a newer automatic save asks whether to open the **automatic** or the **manual** save.
- **Auto-save when sharing**: the host's switch applies to everyone. A guest or tablet that is disconnected, or whose session ends, keeps an automatic save of the note and is offered to open it.
- **S Pen in Brave and Chrome**: these browsers drop the button press while the pen hovers, so it is now also caught when the pen comes back into hover range with the button held (lift the pen a little and bring it back). The pen test logs the pen entering and leaving hover range.

## 1.1.9

- **S Pen button in the browser** (Chrome, Brave and other Chromium browsers on Android): the quick menu now opens when you press the button while the pen **hovers**, or when you **hold it and tap** the page. Chromium reports the button only in those two ways, never while the pen touches the screen ([why](S-PEN-BUTTON.md)).
- **View → Pen button…**: press the button over a box once and NoteComplete learns what your pen sends in this browser. You can also let a pen held still open the menu, or turn the pen button off.
- On Samsung devices, turn off *Open Air command with pen button* (Settings → Advanced features → S Pen → Air command) so the button reaches the page.

## 1.1.8

- **Quick menu**: hovered and selected items no longer overlap their neighbours. The highlight stays inside each item, and a ring with many settings (Shapes) grows a little so its items keep a gap.

## 1.1.7

- **Quick menu**: smaller, and only as large as it needs to be. Tools without settings (Pan, Select…) get a small menu with no outer ring. It opens with **Shift + S** (instead of Z), opens and lifts much faster, and holding a tool to move it, or two fingers to open it, takes less time. The S Pen button opens it however Android reports it: pressed while hovering, while touching, or in the middle of a stroke, every time.
- **Help → Test pen and stylus**: shows what your pen reports (its type, buttons and pressure), to check its button and pressure.

## 1.1.6

- **Quick menu**: a ring of tools around your pen. Tap a tool to choose it, and its settings appear around it (colours, widths, pressure, modes, sizes, shapes and fill). Hold a tool to move it on the ring. Hold **Shift + S** and point, **Shift + pen**, press a pen's side button (S Pen, Wacom), or hold two fingers still on the page (iPad and touch screens). Safari does not give web pages the Apple Pencil Pro squeeze.
- **Keys and gestures page** in the welcome notebook, and two-finger hold, two- and three-finger taps listed in Help → Keyboard shortcuts.
- **Two-finger scrolling starts at once**: the movement made while it tells a scroll from a zoom now counts, so the pages move with the fingers from the start, as they do with Pan.
- **Rearranging the tools with a finger**: hold a tool until it lifts, then drag it along the bar; the bar scrolls when you reach its edge. A quick swipe still scrolls the bar. (Before, the bar's own scrolling took over the drag and stopped it.) Tabs work the same way.

Since 1.1.5: no waiting between Pencil strokes on iPad, the drawing tablet's loading screen, its dock along the long edge of the screen, and the pressure switch in the dock.
