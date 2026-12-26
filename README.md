<p align="center"><img src="docs/images/banner.svg" alt="NoteComplete: handwritten notes, PDFs, Markdown and study, on every screen" width="100%"></p>

<p align="center">
  <a href="https://github.com/Emefedez/NoteComplete/stargazers"><img src="https://img.shields.io/github/stars/Emefedez/NoteComplete?style=flat-square&logo=github" alt="GitHub Stars"></a>
  <a href="https://github.com/Emefedez/NoteComplete/releases"><img src="https://img.shields.io/github/v/release/Emefedez/NoteComplete?include_prereleases&style=flat-square&color=245dc4" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Linux-x64%20%7C%20ARM64-2b7a78?style=flat-square&logo=linux&logoColor=white" alt="Linux">
  <img src="https://img.shields.io/badge/Windows-x64-0078d4?style=flat-square&logo=windows&logoColor=white" alt="Windows">
  <img src="https://img.shields.io/badge/macOS-Apple%20Silicon-333333?style=flat-square&logo=apple&logoColor=white" alt="macOS">
  <a href="https://github.com/Emefedez/NoteComplete/releases/latest"><img src="https://img.shields.io/badge/iOS%20%2F%20iPadOS-IPA%20%C2%B7%20AltStore%20%C2%B7%20SideStore-0a84ff?style=flat-square&logo=ios&logoColor=white" alt="iOS and iPadOS"></a>
  <img src="https://img.shields.io/badge/Android-APK%20%7C%20PWA-3ddc84?style=flat-square&logo=android&logoColor=white" alt="Android">
  <a href="https://emefedez.github.io/NoteComplete/"><img src="https://img.shields.io/badge/Web%20%2F%20iOS%20%2F%20iPadOS-Offline%20PWA-245dc4?style=flat-square&logo=safari&logoColor=white" alt="Web and iOS/iPadOS"></a>
  <a href="https://github.com/Emefedez/NoteComplete-Companion"><img src="https://img.shields.io/badge/Companion-Android%20APK-087bff?style=flat-square&logo=android&logoColor=white" alt="NoteComplete Companion"></a>
</p>

<p align="center">
  <code>.nfedit</code> · <code>.notecomp / .notepart</code> · <code>.ncstudy</code> · <code>.noteful</code> · <code>.goodnotes</code> · <code>.ntb</code> · <code>.rnote</code> · <code>.xopp</code> · <code>.mobix</code> · <code>.inkj</code> · <code>Samsung Notes (.sdocx)</code> · <code>Apple Notes</code> · <code>PDF</code> · <code>Markdown</code> · <code>Typst (.typ)</code> · <code>HTML</code> · <code>LaTeX (.tex)</code> · <code>Word / Excel / PowerPoint / ODF / RTF</code> · <code>EPUB / IPYNB</code> · <code>CSV / TSV / Code</code> · <code>Visual Paradigm (.vpp)</code> · <code>PlantUML (.puml)</code> · <code>R / Rmd / qmd / RData</code> · <code>Images (PNG/JPG/WebP/HEIC/AVIF/SVG)</code> · <code>Archives (ZIP/TAR/GZ/7z/RAR)</code> · <code>Audio / Video</code>
</p>

# NoteComplete

**Handwritten notes, PDFs, Markdown, Chinese tools, and AI study — local-first, on every screen.**

Everything runs on your device with no account required. Try it in the browser at **[emefedez.github.io/NoteComplete](https://emefedez.github.io/NoteComplete/)**. See [docs/USER_GUIDE.md](docs/USER_GUIDE.md) for the full feature reference and [docs/REVERSE_ENGINEERING.md](docs/REVERSE_ENGINEERING.md) for notebook format notes.

<p align="center"><img src="docs/images/reader.png" alt="NoteComplete page editor with handwriting, Dark pages toggle, and global-bar audio player" width="100%"></p>

## Features

### Read & Annotate

<details open>
<summary><b>Drawing, Pages &amp; Notebook Compatibility</b></summary>

- **Ink & annotation tools:** Pressure-sensitive Pen, smart Highlighter, Eraser, auto-snap Shapes, Tape, Grab (with an editable **Grab OCR Copy Workbench** and on-demand region OCR), Lock, and z-order stacking.
- **Flexible pages, Writing Room & Reading Views:** Mix fixed pages, infinite canvases, and **Compact 10-Stave Musical Staff** paper; add reversible **Writing Room** margins (with Auto/Expand/Fit scaling and border-drag resize bar access), marginal-ink-preserving Smart Crop, and split-at-whitespace vertical gaps; switch to **Reading Views** (continuous stream, repeated header/footer suppression, cumulative slide-build grouping, pinned long-code actions, and reviewable reading-order/hyphenation repair).
- **Mobile PDF selection & Navigation:** Full touch PDF text selection with draggable handles and compact single-line `Study ▾` bar on mobile/tablets, plus **Navigation tools** (colored edge bookmarks, O(1) virtualized minimap, hold/keyboard link preview with pinned comparison, Focus lens & Pencil spotlight with exact viewport restore, and revisioned multi-device reading anchors).
- **Other apps' notebooks:** Open **Noteful**, **Goodnotes** (`.goodnotes`), **Notability** (`.ntb`), **Rnote** (`.rnote`), **Xournal++** (`.xopp`, gzip or ZIP with `mobix:meta`), **MobiXournal** (`.mobix` / `.pmobix`), **InkStead** (`.inkj`), and **Samsung Notes** (`.sdocx`) notebooks as editable notes. Samsung Notes imports include strokes, highlighter marks, and tables. You can also import **Apple Notes** directly from `NoteStore.sqlite` (protobuf + CRDT tables, headings, checklists, highlights, hashtags, folders) and iCloud/Markdown/HTML `.zip` exports.
- **Quick menu & export:** Pen side-button / `Shift+S` radial menu (with tap-to-pick and Hover-Flick release-to-commit), dockable toolbar, automatic recovery, and export to PDF, SVG, images, `.odt`, or Anki.

</details>

<details open>
<summary><b>Text, Markdown &amp; Math Adaptation</b></summary>

- **Split Markdown editor & Side Notes (`N`):** Live KaTeX math (including pipe-safe inline math in GFM tables), **GitHub Flavored Markdown alerts** (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), clickable `[[wikilinks]]`, PlantUML, `==highlighting==`, clickable prefab pills, independent Edit/View zoom, and page-linked side notes.
- **Math Adaptation & bilingual cheat sheet:** Highlight math shorthand anywhere — or press **`Shift+Right-click`** for instant conversion — to turn it into LaTeX (`-^x` → `\bar{x}`, `(8 sobre 5)` → `\binom{8}{5}`, annotated `=(como y=7)=`), with a searchable EN/ES cheat sheet (`?`) showing notation, LaTeX, and live KaTeX previews.
- **Math Mode (`∑ Math`), Live Math & R Commander Studio:** Live formula bar with built-in CAS (`=`, `d/dx`, `∫`, `Solve`), reactive page-wide Live Math evaluation in Math Text Boxes and `live-math` prefabs with cached KaTeX rendering, parameterized function plotting (with roots, extrema, and shaded definite integrals), one-click R Commander Studio install, and live `.R` / `.Rmd` / `.qmd` workspaces.
- **Typst split editor (`.typ`):** Live syntax-highlighted `.typ` editor (plus fenced `typ`/`typst` blocks in Markdown), compiled SVG page preview with sibling asset/font support, clickable compiler error & font-warning diagnostics, bidirectional source ↔ preview jump, and 1-click PDF export.
- **Extended Print Styles & edge code tabs:** 6 built-in presets (`Default`, `Cheat Sheet`, `Academic`, `Lecture Notes`, `Slides Handout`, `Minimal Ink`), Markdown `<!-- style: ... -->` section-level overrides, validated JSON theme import/export (`defineTheme`/`importStyle`), and edge code copy tabs omitted in PDF export.
- **Documents, slides, spreadsheets & e-books:** Open Word, Excel, PowerPoint, ODF, RTF, CSV, EPUB, and Jupyter notebooks as editable Markdown — or edit Office files natively with **Euro-Office**.

<p align="center">
  <img src="docs/images/math-adapt.png" alt="Split Markdown editor with Math Mode bar and searchable bilingual Math Notation and LaTeX cheat sheet" width="49%">
  <img src="docs/images/print-styles.png" alt="Print preview with combinable Styles and edge code copy tab" width="49%">
</p>

</details>

<details open>
<summary><b>Chinese &amp; Translation</b></summary>

- **Built-in Chinese IME (`中`):** Tone-digit and accent input with fuzzy suggestions and keyboard candidate navigation.
- **Pinyin over characters (`拼`), Grab Pinyin→Hanzi, Look up & Stroke order:** Tone-colored ruby annotations, Grab detection for Pinyin & paired Hanzi/Kanji with candidate pills and ruby/HTML copy, right-click ES/EN dictionary with character decomposition, audio, and animated stroke practice.
- **Universal right-click Translate:** Translate highlighted text anywhere across 33+ languages with ★ favorites and one-click Replace.

<p align="center"><img src="docs/images/markdown-chinese.png" alt="Markdown split editor with Pinyin over characters, LaTeX math, and Chinese Look up panel" width="100%"></p>

</details>

<details open>
<summary><b>Prefabs &amp; Diagrams</b></summary>

- **Editable, interactive & dark-mode-ready figures (`Shift+X`):** Sticky notes, rich tables (`Shift+Y`), graphs, charts, CPU timelines, UML diagrams (Visual Paradigm XML/XMI), Textual Analysis, R statistics plots (with multi-group Boxplot comparison colors, syntax-highlighted R code, and R Commander-inspired sections), **Engineering** prefabs (Digital Circuits & Timing Diagrams), live **interactive sliders & fields** (`params`) on Graph/Chart/Live-Math/R prefabs, optional per-prefab **animation metadata** (`iTXt`/SVG) with a migration tool, and static fallback frames for crisp `.noteful`/PDF export.
- **Model Explorer (`View → Model Explorer`):** Cross-note index of UML elements and candidates with **Show in…** jumping and global rename.
- **On-demand packs & Kept snippets:** Download optional prefab packs as needed and pin Grab snippets to `★ Kept` while solving exercises.

<p align="center">
  <img src="docs/images/prefab-digital-circuit.png" alt="Interactive Digital Circuit Half Adder prefab with live HIGH/LOW wire propagation" width="49%">
  <img src="docs/images/prefab-timing-diagram.png" alt="SPI Transfer Timing Diagram prefab with clocks, buses, hatched unknowns and cycle markers" width="49%">
</p>
<p align="center"><img src="docs/images/prefabs-menu.png" alt="Prefabs picker menu with on-demand packs and Hide not installed toggle" width="100%"></p>
<p align="center">
  <img src="docs/images/model-explorer.png" alt="UML diagram editor with Model Explorer" width="49%">
  <img src="docs/images/setup-wizard.png" alt="Setup wizard with Prefab packs tree" width="49%">
</p>

</details>

<details open>
<summary><b>Audio, Media &amp; Native Office Suite</b></summary>

- **Synced note audio & global player:** Record or import audio with tap-ink-to-seek and karaoke active-stroke playback, or play standalone audio files from a compact top-bar player; videos hand off to your system player.
- **Optional Euro-Office module:** Edit Word, Excel, PowerPoint, and ODF files directly in a NoteComplete tab with one-click prerequisite setup (`pasta` on Linux, WSL2 on Windows, Podman on macOS).

<p align="center"><img src="docs/images/euro-office.png" alt="Euro-Office document editor running inside a NoteComplete tab" width="100%"></p>

</details>

---

### Library, Cloud, Moodle & Search

- **Local folders & Recent:** Open disk folders as collapsible sidebar groups (or **Browse folder without adding to Recent** from the File menu), browse folder-by-folder on Home, star/tag/filter files, and switch between cover cards and list view.
- **Cloud & Moodle:** Connect **Google Drive**, **Dropbox**, **Nextcloud / WebDAV**, **Internet Archive**, **GitHub**, and **Moodle** courses (deadlines, grades, announcements, interactive MCP tools, batch downloads) — configurable from Home or the Setup wizard and searchable from one box on Home.
- **Formula Find, Fast Search OCR & Batch OCR (`Ctrl+F`):** Formula-aware search with **Aa** (case), **ab** (whole word), and **.\*** (regex) toggles across typed text, PDFs, transcripts, and on-device OCR (filtering out embedded prefab payloads), plus an opt-in low-DPI idle-yielding **Fast Search OCR** toggle that pauses immediately while drawing or panning.

<p align="center"><img src="docs/images/home.png" alt="NoteComplete Home screen with Cloud provider dropdown" width="100%"></p>
<p align="center"><img src="docs/images/find-formulas.png" alt="Find bar with Aa, ab, and regex toggles and active matches highlighted on page" width="100%"></p>

---

### Study & AI

All AI features run through **your own AI subscription** on desktop (Claude Code, Codex, Antigravity, OpenCode, Muse Code, or T3 Code, with automatic failover) or local **WebLLM** in the browser — sending only the page or snippet you choose.

<details open>
<summary><b>Ask AI, Flashcards, Quizzes, Handwriting Synthesis &amp; MCP</b></summary>

- **Ask AI (`Ctrl+J`), Personalities & Actionable PDFs:** Chat about the current page, Grab regions, or pasted images (`Ctrl+V`) with per-document **Ask AI instructions** and reusable personalities, plus one-click contextual actions on selected code, equations, tables, exercises, definitions, and citations.
- **Interactive Quizzes (`.ncstudy`), Mastery Heatmap & Flashcards:** Playable single/multi-choice quizzes with feedback and saved progress ([docs/INTERACTIVE-QUIZZES.md](docs/INTERACTIVE-QUIZZES.md)), manual or quiz/test-scored **Mastery heatmap**, **FSRS-6** flashcards with Anki export, and page Fact Check (`Shift+F`).
- **Handwriting synthesis & Transcription:** Convert Markdown + math into editable, searchable handwriting ink, and transcribe recordings locally with Whisper/Voxtype + word-level timestamps.
- **Bundled MCP Server:** One-click *Help → Connect AI tools…* with on-demand capability discovery (`get_capabilities`), staged image assets, recoverable `edit_session` reviews, interactive quizzes (`write_quiz`), prefabs, handwriting, and Drive backups ([docs/MCP.md](docs/MCP.md)).

<p align="center">
  <img src="docs/images/interactive-quiz.png" alt="Interactive .ncstudy quiz player with multi-choice feedback and saved progress" width="49%">
  <img src="docs/images/ai-instructions.png" alt="Ask AI instructions dialog with reusable Personality, Notebook override, and Preview tabs" width="49%">
</p>
<p align="center"><img src="docs/images/ai-chat-images.png" alt="Ask AI panel with persistent sent image in user bubble and KaTeX-rendered answer" width="100%"></p>

</details>

---

### Live Sharing, Desktop, Web & Mobile

- **Live sessions & Drawing Tablet:** Share notes live over local Wi-Fi or an encrypted Cloudflare link, or scan a QR code to turn any phone/tablet into a low-latency pen tablet.
- **Cross-platform workspace:** Multi-tab/multi-window desktop app with uniform movable/trayed floating dialogs across the entire UI, first-run Setup wizard, custom themes, command palette (`Ctrl+K`), automatic updates, and an adaptive offline PWA for mobile/tablets.
- **[NoteComplete Companion](https://github.com/Emefedez/NoteComplete-Companion) (Android APK):** Standalone Android Linux runtime & dark-mode KivyMD control panel (with sticky Foreground Service, autoplay, and in-app update checks) that unlocks **AI agents** (Claude Code, Codex, OpenCode, Gemini CLI), **Euro-Office**, **Code Runner**, and **R** on Android, iPad, and Web — over localhost, LAN, Wi-Fi Direct, Tailscale, or **Bluetooth pairing** without needing shared Wi-Fi. Desktop NoteComplete can also act as a bridge for mobile/iPad devices.

---

## The `.nfedit` format

NoteComplete saves natively as **`.nfedit`** — a non-destructive archive ([spec](spec/nfedit-v1.md)) bundling your original source file (`.noteful`, `.pdf`, `.goodnotes`, `.ntb`, `.rnote`, `.sdocx`, `.xopp`, `.mobix`/`.pmobix`, `.inkj`, or images) alongside strokes, undo history, side Markdown notes (with `[[wikilinks]]`), OCR text, audio/transcripts, FSRS-6 study decks, Chinese overrides, and editable prefabs (including `live-math` and parameterized `graph` specs). Lighter siblings: **`.notecomp`** and **`.notepart`**.

---

## Get it

- **Installers:** [GitHub Releases](https://github.com/Emefedez/NoteComplete/releases) (Linux AppImage, macOS DMG/ZIP, Windows installer, Android APK, iPad/iOS IPA for AltStore / SideStore (source: `https://emefedez.github.io/NoteComplete/altstore-source.json`) · [build notes](docs/BUILDS.md))
- **Android Companion (AI Agents, Euro-Office & Linux Bridge):** [NoteComplete Companion Releases](https://github.com/Emefedez/NoteComplete-Companion/releases/latest) ([repository](https://github.com/Emefedez/NoteComplete-Companion))
- **Build from source:**

```sh
# Requirements: Rust 1.93+, Node 22.13+, Python 3.11+
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.128 --locked --root work/wasm-tools
python3 tools/build_web.py
node tools/serve_web.mjs 8767          # http://127.0.0.1:8767/
```

Desktop: `cd apps/desktop && npm ci && npm run stage && npm start` (or `python3 tools/update_appimage.py` on Linux). Mobile: `cd apps/mobile && npm ci && npm start`.

More docs: [User Guide](docs/USER_GUIDE.md) · [MCP & AI Agents](docs/MCP.md) · [Interactive Quizzes](docs/INTERACTIVE-QUIZZES.md) · [Roadmap](docs/NOTE-COMPLETE-NEXT.md) · [Google Drive & Dropbox](docs/GOOGLE_DRIVE.md) · [Performance](docs/PERFORMANCE.md) · [Changelog](docs/CHANGELOG.md) · [Development](DEVELOPMENT.md).

Active sprint plans: [Touch, Stylus & Performance](docs/TOUCH-STYLUS-UX-PLAN.md) · [Live Math & STEM Prefabs](docs/LIVE-MATH-PREFABS-PLAN.md) · [Backlinks, Graph & FSRS-6](docs/BACKLINKS-KNOWLEDGE-GRAPH-PLAN.md) · [Sync, Merge & Format Interop](docs/SYNC-FORMATS-MERGE-PLAN.md).
