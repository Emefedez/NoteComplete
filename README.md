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
  <a href="https://ko-fi.com/emefedez"><img src="https://img.shields.io/badge/Ko--fi-Support%20NoteComplete-ff5e5b?style=flat-square&logo=ko-fi&logoColor=white" alt="Support on Ko-fi"></a>
</p>

# NoteComplete

**Handwritten notes, PDFs, Markdown, Typst, diagrams, Chinese tools, and AI study — local-first, on every screen.**

No account required. Try it in your browser at **[emefedez.github.io/NoteComplete](https://emefedez.github.io/NoteComplete/)** or read the [User Guide](docs/USER_GUIDE.md).

<p align="center"><img src="docs/images/reader.png" alt="NoteComplete page editor with handwriting, Dark pages toggle, and audio player" width="100%"></p>

---

## Highlights

### Ink, PDFs & Quick Menu
- **Handwriting & annotation:** Pressure-sensitive Pen, Highlighter, Eraser, auto-snap Shapes, Tape, Grab (with region OCR), Lock, Writing Room margins, Reading Views, and infinite canvases.
- **Radial Quick Menu (`Shift+S`):** Fast hover-flick wheel at the cursor, pen side-button, or two-finger hold for switching tools, colors, widths, and modes without touching the toolbar.
- **Broad notebook & file support:** Non-destructive `.nfedit` projects plus direct import for Noteful, Goodnotes, Notability, Rnote, Xournal++, MobiXournal, InkStead, Samsung Notes, Apple Notes, PDF, Office, EPUB, and media ([all formats](docs/FILE-FORMATS.md)).

<p align="center"><img src="docs/images/quick-menu.png" alt="NoteComplete radial Quick Menu (Shift+S) over handwritten notes" width="100%"></p>

### Markdown, Typst & Math
- **Split Markdown & Side Notes (`N`):** Live KaTeX math, GFM alerts, `[[wikilinks]]`, PlantUML, clickable prefab pills, and combinable Print Styles.
- **Math Adaptation & Live Math:** Instant shorthand-to-LaTeX (`Shift+Right-click`), built-in CAS (`∑ Math`), interactive plots, R Commander Studio, and WebR in-browser fallback.
- **Typst & Native Office:** Live `.typ` split editor with SVG preview & PDF export, plus optional **Euro-Office** for editing Word, Excel, PowerPoint, and ODF files in a tab.

<p align="center">
  <img src="docs/images/math-adapt.png" alt="Split Markdown editor with Math Mode bar and bilingual LaTeX cheat sheet" width="49%">
  <img src="docs/images/print-styles.png" alt="Print preview with combinable Styles" width="49%">
</p>

### Prefabs, Diagrams & Chinese Tools
- **Editable STEM & UML prefabs (`Shift+X`):** Graphs, charts, CPU timelines, UML diagrams (Visual Paradigm XML/XMI + Model Explorer), R statistics plots, Digital Circuits, Timing Diagrams, and rich tables (`Shift+Y`) ([guide](docs/PREFAB-MODULES-GUIDE.md)).
- **Chinese & Translation:** Built-in Chinese IME (`中`), tone-colored Pinyin over characters (`拼`), Grab Pinyin→Hanzi, stroke order, dictionary lookup, and right-click translation across 33+ languages ([guide](docs/CHINESE-INPUT.md)).

<p align="center">
  <img src="docs/images/prefab-digital-circuit.png" alt="Interactive Digital Circuit prefab" width="49%">
  <img src="docs/images/prefab-timing-diagram.png" alt="SPI Timing Diagram prefab" width="49%">
</p>
<p align="center"><img src="docs/images/markdown-chinese.png" alt="Markdown split editor with Pinyin over characters, LaTeX math, and Chinese lookup" width="100%"></p>

### Study, Audio & AI
- **Synced audio & transcription:** Tap-ink-to-seek playback, active-stroke highlighting, and local Whisper/Voxtype transcription.
- **Study suite:** Playable interactive quizzes (`.ncstudy`, [docs](docs/INTERACTIVE-QUIZZES.md)), Mastery heatmap, FSRS-6 flashcards with Anki export, and handwriting synthesis.
- **Bring-your-own AI & MCP:** Ask AI (`Ctrl+J`) with custom personalities and pasted images via Claude Code, Codex, Antigravity, OpenCode, or local WebLLM, plus a bundled MCP server ([docs](docs/MCP.md)).

<p align="center">
  <img src="docs/images/interactive-quiz.png" alt="Interactive .ncstudy quiz player" width="49%">
  <img src="docs/images/ai-chat-images.png" alt="Ask AI panel with image context and KaTeX answer" width="49%">
</p>

### Library, Cloud, Live Sharing & Companion
- **Unified library & search:** Local folders, Google Drive, Dropbox, Nextcloud/WebDAV, Internet Archive, GitHub, and Moodle — searchable with formula-aware Find & OCR (`Ctrl+F`).
- **Live sharing & Companion:** Real-time Wi-Fi/Cloudflare sharing, QR drawing-tablet mode, and [NoteComplete Companion](https://github.com/Emefedez/NoteComplete-Companion) (Android APK) to bridge AI agents, Euro-Office, and R to mobile, iPad, and Web.

<p align="center"><img src="docs/images/home.png" alt="NoteComplete Home screen with local library and Cloud providers" width="100%"></p>

---

## Get it

- **Installers:** [GitHub Releases](https://github.com/Emefedez/NoteComplete/releases) — Linux AppImage, macOS DMG/ZIP, Windows installer, Android APK, and iPad/iOS IPA (AltStore / SideStore source: `https://emefedez.github.io/NoteComplete/altstore-source.json`) · [build notes](docs/BUILDS.md).
- **Android Companion:** [NoteComplete Companion Releases](https://github.com/Emefedez/NoteComplete-Companion/releases/latest).
- **Build from source:**

```sh
# Requirements: Rust 1.93+, Node 22.13+, Python 3.11+
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.128 --locked --root work/wasm-tools
python3 tools/build_web.py
node tools/serve_web.mjs 8767          # http://127.0.0.1:8767/
```

Desktop: `cd apps/desktop && npm ci && npm run stage && npm start` · Mobile: `cd apps/mobile && npm ci && npm start`.

## Documentation

[User Guide](docs/USER_GUIDE.md) · [File Formats](docs/FILE-FORMATS.md) · [`.nfedit` Spec](spec/nfedit-v1.md) · [MCP & AI](docs/MCP.md) · [Interactive Quizzes](docs/INTERACTIVE-QUIZZES.md) · [Prefabs](docs/PREFAB-MODULES-GUIDE.md) · [Chinese Input](docs/CHINESE-INPUT.md) · [Cloud & Drive](docs/GOOGLE_DRIVE.md) · [Performance](docs/PERFORMANCE.md) · [Roadmap](docs/NOTE-COMPLETE-NEXT.md) · [Changelog](docs/CHANGELOG.md) · [Development](DEVELOPMENT.md)

## Support

If NoteComplete helps with your notes or studies, you can support development on [Ko-fi](https://ko-fi.com/emefedez):

[![Support NoteComplete on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/emefedez)
