# NoteComplete Feature Requests & Implementation Status

`[!]` Verification pending on real app/device · `[ ]` Planned / In progress · `[D]` Completed

---

## 1. Active Implementation Priorities

### 1.1 Text Box Parity (`[ ]` Partly built)
- **Detailed Specification:** See [`docs/INK-WRITING.md` Section 8](INK-WRITING.md).
- **Built:** `TextBox` keeps font, size, bold, italic, colour, `align`, `underline`, `strikethrough` and `math` (`crates/noteful-core/src/imports.rs`); text boxes made here are edited in place (`Edit::Retext`, `edit_text`); the format bar `#textFormat` has font, size, bold, italic, math, swatches and a custom colour, and can dock in the tool bar; `write_on_page` takes `"type": "textbox"` with those styles and `page_layout` returns text boxes with bounds and text (`crates/noteful-core/src/ink/annotate.rs`, `layout.rs`).
- **Missing:**
  - Editing text that came from Noteful: `openTextEditor` in `apps/reader/app.js` still answers "Text from Noteful cannot be edited here yet", and the core has no edit that rewrites a native kind-2 object.
  - Several styles in one box: `TextBox` has one style; runs (`TextRun`) are only decoded.
  - Underline, strikethrough, alignment and a box background in the format bar, and `Ctrl+B` / `Ctrl+I` / `Ctrl+U`.
  - Side handles that change the wrap width: there is no `wrap_width` in the core and the editor does not wrap.
  - `noteful convert --mode typed` (typed text boxes instead of handwriting).

### 1.2 Shapes Fill (`[!]` Built 2026-11-01; native filled objects pending)
- **Built:** `Shape.fill` (rectangle, ellipse, triangle, star), validated and kept on resize; Fill picker `#shapeFill` (outline / tint 25% / solid) in the shape settings and the tablet dock, **F** cycles it; live filled preview; projects keep it; `.noteful` export writes the inside as highlighter bands under the outline.
- **Pending:** export as native Kind-3/Kind-6 filled objects ([`docs/INK-WRITING.md` Section 8.7](INK-WRITING.md)) and a custom fill swatch.

### 1.3 MCP Vector Ink Writing & Page Generation (`[!]` Implemented; `design_mockup` not yet run with a real key)
- **Detailed Specification:** See [`docs/INK-WRITING.md`](INK-WRITING.md) and [`docs/MCP.md`](MCP.md).
- **Done:** pressure and under-ink in the core, handwriting engine, classic and study looks, SVG → ink, paper, `create_notebook`, `add_pages`, `clean_copy`, `write_on_page` (including native text boxes), `page_layout`, `example_pages`, resources, prompts, design copy (`design_mockup`, `mockup_grid`, `design_page` with tracing), `noteful convert` with `--export pdf|png|svg`, the in-app converter (File → New from Markdown, Pages → Insert handwritten pages), and Help → Connect AI tools (the server ships with the desktop app).
- **Pending:** `design_mockup` with a real Gemini key.

### 1.4 Infinite Canvas (`[D]` First slice)
- **Done:** File → New document → *Canvas*: one page that grows right and down (800-unit steps) when ink, pictures or text boxes come within 300 units of its edge. Each growth is its own undo step, under the stroke that caused it, and the page keeps its place on screen. Kept as a flag in projects (version 7) and `.notecomp`/`.notepart` (`"canvas": true` in the manifest). The flag survives sharing and tablets, because every copy grows the same way from the same edits.
- **Never a `.noteful` file:** Noteful has no infinite page. The core refuses `export_noteful` for a canvas, so the app, the CLI and the MCP tools all refuse it. New document turns off Noteful for a canvas, and the NF and N+MD exports are off. A canvas takes no inserted pages.
- **Several canvases (2026-11-26):** a canvas note holds any number of canvases, turned like pages: *New canvas* below the last one, Pages → Insert canvas, right-click Insert canvas before/after, reordering; each grows on its own (`grow_canvas_for(slot, …)`). An Rnote infinite canvas opens as one canvas with everything where it was drawn (its PDF pages as one vector background). Checked in Node through the web engine; still to try in the app.
- **Pending:** growing to the left and up, an overview zoom, and a canvas from the MCP tools.

---

## 2. Pending Verification on Real App / Device (`[!]`)

- [!] **Google Drive Writes:** Upload unsaved changes before removing a note; move note to Drive trash (tested against fake Drive server; needs physical sign-in test).
- [!] **Desktop Grab & Clipboard:** Copy text from Grab tool in desktop Electron app.
- [!] **Interface Scaling & Floating Windows:** Scaling with `Ctrl+Shift+-/+/0` across all windows; tray minimization (`_`), maximize (`□`), close (`×`) on floating Ask AI / Quiz / Audio windows.
- [!] **Drive Version Comparison:** Newer-version check on open and side-by-side comparison with study material migration.
- [!] **Desktop Audio Recording:** Real microphone recording in Electron desktop app; type filter on live Google Drive.
- [!] **Sharing and drawing tablets:** shared Markdown notes (Yjs) with guest names, presence, cursors and ending; a phone or tablet as the computer's drawing surface (QR or 6-digit code, tool dock left/right with pen, highlighter, shapes and fill, own zoom, live strokes with pen pressure, shared undo). Tested in Node and headless Chromium (`tools/collab_e2e.mjs`); still to try on real devices, a real stylus, a real Wi-Fi network and the packaged apps ([COLLABORATION.md](COLLABORATION.md#not-yet-verified)).
- [!] **Handwriting text and New note with AI:** handwriting written from Markdown keeps its words with their boxes (projects version 6, `ink-text.json` in `.notecomp`), so Find searches it at once without OCR; File → New note with AI… has the user's AI tool write the Markdown (streamed into the preview). Tested with a stand-in AI tool (`tools/ink_features_e2e.mjs`); still to try with the real CLIs. `.noteful` files do not carry the text.
- [!] **Round 2026-11-16 (v1.1.89):** Expand with AI keeps a finished answer (× hides the window, Stop ends the AI process, Continue reuses a complete saved answer) and refuses to report pages it did not insert; Live AI output shows "started / Thinking… / Reading x…" before the first token; Help → Keep a diagnostic log / Open the log (`apps/desktop/app-log.js`); exam PDFs split problems taller than a page, solutions without boxes (bold steps, indented parts, bold headings), process-state diagrams (`states`, one line per process) and stacked overlapping timeline bars; source-picker disk folders are a 15-folder history with ×; library copies are numbered "(2)" instead of id tags; the recovery offer is a corner card. Expand verified in the app by the owner; the log button, live activity and page splitting in the real app still to try.
- [!] **Round 2026-11-17 (v1.2.32):** PlantUML files in the UML editor (written back as PlantUML; first layout from the installed PlantUML through the desktop bridge `notecompleteDiagrams`), Visual / Code / Both views and the creation menu, shapeable lines (drag to bend, middle dots, end reconnect, snapping, rectilinear), hover connect handle, association class connector, reading direction, arrow-key nudging, the ? cheat sheet in the UML and chart editors, distinct activity node icons. Verified in headless Chromium with a fake bridge and real PlantUML output; the bridge itself is unit-tested. Still to try in the installed desktop app. Merge: the owner meant the 1.2.32 icons with lines attached to a corner; 1.2.33 goes back to plain nodes (diamond, bar) as in Visual Paradigm.
- [!] **New note with AI revamp (v1.2.37):** the prompt tab now matches Create exam with AI: documents to base the note on (shared source picker, "Only facts from these documents"), Length / Focus / Level / Language, diagrams on or off, extra instructions, Continue writing after a stop or failure (draft `notecomplete-note-draft`), Save to Recent or a folder, icons throughout. Tested headless with a stand-in AI tool (`tools/new_note_ai_e2e.mjs`, `tools/ink_features_e2e.mjs`); still to try with a real AI CLI, Drive sources and a scanned PDF (page images to a vision model) in the installed app.
- [!] **Chinese pronunciation on demand:** a 🔊 in the character panel (always there when online; `S`, Shift = slower), every pinyin syllable plays its own tone on click, a 🔊 per "Words with" row, **Listen to …** in the Chinese menus. Audio is streamed per click, nothing stored: syllable recordings from jsDelivr, the system Chinese voice for words when there is one, Google/Youdao TTS otherwise (`chinese/speech.js`, docs/CHINESE-INPUT.md §10). Tested with unit tests and headless Chromium with the audio hosts stubbed (fallback order, playing state, `S` key); the real hosts were not reachable from the test machine, so still to hear in the installed app.
- [!] **Narrow windows and phones:** the menubar, tools and page row scroll sideways with the mouse wheel and a faded edge instead of hiding buttons; dark pages and Fit stay in the phone page row; the page number box fits its digits; opened menus look as on the desktop. Checked in Chromium at 320–480 px, not yet on a phone.
- [!] **Polish of the 1.2.48–1.2.55 sprint (2026-11-19):** stroke-order meanings grouped by reading in the editor's side panel, each a toggle onto the page, wrapped page caption (no more cut-off definitions); prefab pictures stay one pill in the Markdown editors (escaped parentheses, typing goes to a new line, Backspace removes it); New note / Export / batch / Chinese settings dialogs fit without scrolling on a wide screen; prefab editor windows share the tray, Ctrl + right-drag, fill a phone, have no maximum size, may cover the top bar and shrink from the edge they are pushed against (as the floating windows now do too); truth-table formula preview; cloud Publish/Save, batch transcribe selection and "append to notes", pinyin toggle, Home File menu, cloud detection. Checked in headless Chromium (1400×900, 1280×720, iPhone 13, dark) with stand-in dictionary results; still to try in the desktop app with the real dictionaries, stroke data and a GitHub/WebDAV account.

- [!] **Translating Chinese selections (2026-11-19):** a bar beside selected Chinese or pinyin (Translate, Look up, Stroke order, Listen) in PDFs, text boxes, documents and notes, and 中 on the grab tool; Translate to Spanish or English with Google's free endpoint (MyMemory as fallback) and Colours that match each word to its part of the translation; an ES | EN switch in the look-up, translation and stroke-order windows; right-click inside a text box being typed opens the character's panel instead of removing the box, and Shift + right-click does that on Chinese printed in a PDF; exports follow the pinyin shown (SVG export of PDF pages and the View menu's pinyin toggle fixed, first PNG/PDF export no longer loses Chinese text). Checked in headless Chromium with stand-in translation services (`tools/chinese_translate_e2e.mjs`); still to try with the real services in the desktop app.
- [!] **Ask AI button in the compact bar (2026-11-24):** scrolled down (small global bar), Ask AI folds to its icon like Commands instead of staying a 76-px pill with its label and border, and on narrow screens it is 30 px wide like Commands (`apps/reader/style.css`, `.bar-end-actions .bar-ai`). Checked headless at 400–1280 px and interface sizes 0.7–1.6 with and without the audio bar; to try in the real app.
- [!] **Drive tools in `noteful mcp` (2026-11-26)**: `drive_*` tools (search, list, download, upload, move, trash, duplicates, merge folders), own sign-in (`drive_connect` / `noteful drive-login`, token in `mcp-drive-token.json`). Unit-tested; real-Drive run pending the owner's sign-in.
- [!] **Folders on Home show nested subfolders and every file type (2026-11-26)**: a folder opened from disk is shown one level at a time (subfolder cards, path in the heading, Back goes up). Files NoteComplete can't open (Rnote, Xournal++, Krita, .pps…) are listed as "Can't open here", and clicking one opens the system's Open with chooser (xdg-desktop-portal on Linux, shell32 on Windows, default app elsewhere). Owner to try on `Universidad/2_1 School`.
- [!] **Rnote notes (2026-11-26)**: `.rnote` opens as a Noteful note everywhere Goodnotes/Notability do (app, web reader, MCP, CLI `export`), via `crates/noteful-import/src/rnote.rs`: pen strokes as ink (width from median pressure), shapes, text, bitmaps (JPEG/PNG), SVG pictures as a vector PDF background (svg2pdf), canvas colour as page colour. Fixed-size/vertical layouts cut into format pages; an infinite canvas opens as one canvas page (nothing cut, everything where it was drawn). Checked by rendering `EST/Examen 2/T3/Exercises.rnote` and `EST/Exercises_Test.rnote`; still to open in the installed app. Also fixed: imported pages with a coloured paper had a broken paper PDF (`f0 0 0 rg`).
- [!] **One of each for web providers (2026-11-26)**: Home filter chip "One of each" (on by default) collapses same-named items in the Drive and Dropbox lists into one card with ×N; choosing it lists every copy (newest first, date, size, place) to pick. Internet Archive paths are unique; Moodle is not covered yet.
- [!] **Fixes, Mermaid prefab, SVG pictures and PDF source (2026-11-29)**: Tab now works in the document Markdown editor as well as Notes; selection-bar underlining wraps whole formulas; `*mint` is an underline tag and KaTeX underlines are visible; the prefab ⋯ is a flat, unclipped handle. Markdown PDFs flow across pages instead of clipping and carry the original Markdown as a PDF attachment by default (checkbox to strip). New Mermaid prefab module with a double-click editor, registered in the diagrams pack; imported SVG stays vector, PNG/SVG lines become pills, and a zoom/pan viewer with a local-viewer button opens on click. `SOI_texto.md` was updated with the Mermaid flowchart (backup `SOI_texto.md.bak`). Checked with unit tests, Rust tests, headless Chromium and `pdfdetach`.
- [!] **Faster zoom, table choice, prefab dropdown and `num → nº` (2026-11-29)**: zoom commits are coalesced and no longer read every sheet's layout; the new *Re-render PDF pages on zoom* setting (Display quality… + Setup wizard) is off by default. The Markdown prefab picker's Table card offers a plain GFM table or an editable table figure. Prefab pills have a `⋯` handle that opens their menu without touching the Markdown text. Math adaptation converts whole-word `num`/`núm` to `nº` (the owner's keyboard has no `º` key). The styled Markdown PDF embeds KaTeX fonts and uses HTML output so `\overset` stays stacked. Measured zoom improvements came from the subagent's headless bench; the rest was checked with unit tests and headless Chromium.
- [!] **Notes Tab, styled Markdown PDF, Euro-Office LaTeX and cloud saving (2026-11-29)**: Tab again indents in the Markdown notes editor even with Chinese input on (the IME no longer swallows Tab with an empty candidate list). The Export dialog's *Markdown + notes (PDF)* prints the document and its notes with all marks, colours, maths, figures and pinyin through the Chromium print path (`apps/reader/markdown-pdf.js`); no Rust change (the core has no CSS engine). Euro-Office receives maths as PNG pictures (`markdownMathForOffice` in markdown-prefab.js), not editable Office equations. *Saving to cloud…* uploads the exported file to a connected cloud (Drive create/createFolder, WebDAV PUT/MKCOL) with a browser fallback. Checked in headless Chromium and unit tests; to try in the installed app with real accounts.
- [!] **Markdown split editor follows both sides (2026-11-28)**: selecting in the editor marks the matching text in the preview (CSS Custom Highlight); selecting or clicking in the preview puts the editor's caret at the equivalent source position. A source↔preview character map (`apps/reader/md-source-map.js`) drives this and the preview's line numbers. The `#` button shows line numbers in both panes (remembered in `notecomplete-text-lines`), and a blinking 1-pixel caret is mirrored into the preview for 20 s after typing. The highlight dropdown, the editor's right-click menu and the selection bar's Format row gained direct Normal highlight and Underline (`=={_}text==`) entries; highlighting visible LaTeX wraps the whole `$…$` expression. Context menus taller than the window scroll inside themselves. Checked in headless Chromium with a stubbed renderer; to try in the installed app with real PDF-derived Markdown, maths, prefabs and Chinese ruby.
---

## 3. Planned Future Roadmap (`[ ]`)

- [ ] **Reorder Pages in Any Note:** Drag thumbnails in Pages panel, keyboard commands (*Move page up/down*), automatic reference renumbering (flashcards, quizzes, page markers, audio). Not started: the core has `InsertPages` and `ResizePage` but no edit that moves or removes a page.
- [ ] **Collaborative Notes, remaining:** linked documents (download, changed copies, per-page merge, proposing versions) and resuming sessions ([COLLABORATION.md](COLLABORATION.md), Phases 1, 4–8).
- [ ] **Document Format Tiers:** Three distinct formats (`.noteful` for iPad parity, `.notepart` for partial patches, `.notecomp` for complete bundles). Today `.notecomp` holds the note, notes, added recordings and the text of written handwriting ([layout](../spec/nfedit-v1.md#notecomp-archives)); `.notepart` is still written the same way; study material is not packed yet.
- [ ] **Multi-Page Export Selector:** SVG, PDF, and image export with page range picker (single, range, list, or all). Today PDF is every page, image and SVG the current page (`apps/reader/page-export.js`).
- [ ] **Library Sources:** GitHub Repositories (with Git LFS support) on Home. Recent, Google Drive and Internet Archive are there; GitHub is not started.
- [ ] **Ask AI on HTML Pages:** Extract text and run study/quiz generation on opened HTML documents. Text and Markdown documents have it (`apps/reader/text-study.js`); HTML pages do not.

---

## 4. Completed Delivery Summary (Rounds 1–13 Archive)

| Topic | Completed Highlights (`[D]`) |
|---|---|
| **Study & Quizzes** | Background generation with progress bar chip, floating minimizable quiz window, dispute (X), double check (V), hint clipping from page region, Anki export. |
| **AI Chat & Flashcards** | Streaming responses, KaTeX math typesetting, Ask AI on cards with tool/model selector, scratchpad per note, follow-up retention; Claude Code, Antigravity, Codex and OpenCode. |
| **Audio & Transcription** | Floating audio panel, timed ink dimming, background Whisper/Voxtype/Gemini transcription, word-level timestamps, SRT/WebVTT export. |
| **Tools & Canvas** | Pan, Pen, Highlighter (straight/freehand/rectangle), Eraser (4 sizes), Tape (strips & rectangles with washi pattern), Lock/unlock tool (`O`), Crop tool for images. |
| **Reader & Files** | Single-instance app, tabs strip with drag reorder, Dark pages (D) with Dark Reader engine, zoom to fit/percent, recent notes management, folders on Home. |
| **Notes & Markdown** | TinyMDE docked Notes panel (`N`), LaTeX preview, `<!-- page N -->` markers, `.notecomp` archive export, HTML/plain text editing. |

## Development builds

- [!] 2.1.96 — Code copy tabs sit outside Markdown, cheat sheet and print preview blocks. PDF output keeps the code and omits the controls. Verified with 28 focused tests and Chromium clipboard and narrow preview checks. Physical touch testing pending.

- [!] 2.1.97 — Open Mastery in saved study resources to set notebook and quiz ratings, or use scores from answered quizzes and entered paper-test totals. 21 targeted tests and desktop and mobile Chromium checks passed. Physical device verification pending.

- [!] 2.1.98 — MCP clients can discover tool guides, formats, prefab modules and renderer support on demand with get_capabilities. The default tool list is smaller. 10 CLI tests passed and all 34 original tool definitions matched on lookup. External client refresh untested.

- [!] 2.1.99 — Combine Default and Cheat Sheet typography, spacing, headings and columns in Print preview → Styles. Save named combinations on this device for Markdown PDF export. 35 focused reader tests passed with Chromium preview, phone layout and raster checks. Native print bridge tested with a stub.

- [!] 2.2.0 — MCP can stage PNG and JPEG files, resume chunked uploads, list image IDs and reuse a single embedded copy across Markdown sections. 25 MCP tests and a Chromium round trip passed after removing the staging store. PDF checks reached print HTML.

- [!] 2.2.0 — Choose Study → Ask AI instructions to reuse a personality, add notebook preferences or preview what accompanies your question. Browser checks used stub providers and verified notebook switching, late replies and phone layout.

- [!] 2.2.0 — MCP edit sessions let you preview, reject, apply, undo, redo and transfer proposed Markdown edits for one document at a time. 29 MCP tests, nine core tests and cross-process transfer checks passed. Concurrent external writes remain possible.

- [!] 2.2.0 — Ask for a quiz to get an interactive .ncstudy file with feedback and saved progress. The original notebook stays unchanged. 100 focused Node tests, 31 MCP tests and Chromium quiz flows passed. Native OS associations require an installer check.

- [!] 2.2.1 — Actionable PDF selections (4.46× Bedrock speedup), Engineering prefabs (Digital Circuit 13.35×/20.34× & Timing Diagram 5.78× Bedrock speedups), Markdown HTML `<img>`/`.svg` viewer fix, Apple iPad Sync on-demand Anisette + AltServer toggle, and README screenshot refresh. 118/118 focused Node tests passed.

- [!] 2.2.2 — Typst split editor (`.typ`) with live SVG preview, sibling asset support, clickable diagnostics (including font warnings), bidirectional source ↔ preview sync, 1-click stdout PDF export, and Bedrock 2× optimization (2.38× sync pipeline, 5.91× preview match, superseded compile cancellation). 45/45 focused desktop & reader tests passed, including live compile of `/home/m1-max/Documents/CV/main.typ`.

- [!] 2.2.3 — Mobile & touch PDF text selection parity with draggable handles, Copy/Select-all toolbar actions, and actionable PDF selections (fixes #138) (bedrock: 155x controller drag, 230x selection hot path)

- [!] 2.2.4 — Grabbing Pinyin and detecting associated Hanzi/Kanji styled text with multi-script OCR, spatial pairing, candidate pills, and ruby/HTML copy (bedrock: 16.6x pinyin-grab pipeline)

- [!] 2.2.5 — Reworked Grab Copy Text workbench with editable preview, selection-aware copy, on-demand preprocessed region OCR, and CJK-aware line joining (bedrock: 4.4-5.5x preprocessGrabCrop, 6.1-6.4x joinWordsSmart)

- [!] 2.2.6 — Toggleable lightweight Fast Search OCR (low-DPI, single-pass, idle-yielding, activity-pausing) in Find bar and OCR dialog (bedrock: 8.84x downscaleGrayscale, 15.2x blank-page skip)

- [!] 2.2.7 — Compact 10-stave musical staff paper template (Staff Compact) with SVG preview and vector PDF generation (static template, 8/8 tests)

- [!] 2.2.8 — Writing Room reversible page margins, crop boxes, split-at-whitespace vertical gaps, and marginal-ink-preserving batch smart crop (bedrock: 13.0x detectContentBounds, 5.2x detectWhitespaceGaps, 14.7x mapStrokePoints)

- [!] 2.2.9 — Reading Views: continuous stream, repeated header/footer suppression, cumulative slide-build grouping, pinned long-code actions, and reviewable reading-order/spacing/hyphenation repair (bedrock: 5.47x bands+builds & 5.47x 2-col repair+code)

- [!] 2.2.10 — Extended Print Styles: 6 built-in presets, Markdown section-level style overrides, PDF export style preservation, and validated defineTheme/importStyle/exportStyle JSON themes (29/29 tests passing)

- [!] 2.2.11 — UX overhaul: Writing Room Auto/Expand/Fit scaling + border-drag resize bar button, compact single-line Study dropdown selection bar (240ms delay), movable floatingWindow controls for Writing Room/Reading Views/Page Size/OCR/Chinese Compose & Draw, and full CHANGELOG.md sync (53/53 targeted tests passing)

- [!] 2.2.12 — Typst (.typ) syntax highlighting in the split editor, source view, and Markdown fenced code blocks (typ / typst) (21/21 tests passing)

- [!] 2.2.13 — App-wide uniform movable floatingWindow upgrade for all static and dynamic dialogs (Expand with AI, settings, export, study, etc.) plus File -> Open folder and Browse folder (no Recent) (48/48 tests passing)

- [!] 2.2.14 — Prefab animation toggle + v2 PNG iTXt/SVG interpreter metadata + migration tool + static .noteful/PDF export fidelity, prefab dark mode, cleaner Markdown Open-in-editor pill, UML arrowhead angle fix, and Markdown diagram box-shape parity (69/69 tests passing)

- [!] 2.2.15 — GitHub Flavored Markdown alerts ([!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION] + aliases) with inline icons, light/dark styling, and PDF print rules (alerts + rich-text + print tests passing)

- [!] 2.2.16 — Interactive prefab parameters (sliders & fields for Graph, Chart, Live-Math, and R prefabs with Suggest-from-code & static export) and fix inline math pipes inside Markdown tables (49+ prefab-params & rich-text tests passing)

- [!] 2.2.17 — Strip embedded prefab JSON/base64/data-URI noise from file content search (preserving readable prefab titles) and support Fast Search OCR entries in cross-file search (29/29 search tests passing)

- [!] 2.2.18 — Wave 3 Navigation & Reading Anchors: colored edge bookmarks, O(1) virtualized minimap, hold/keyboard link preview with pinned comparison, Focus lens & Pencil spotlight with exact viewport restore, and revisioned multi-device reading anchors (34/34 tests passing)

- [!] 2.2.19 — R Plot & Boxplot Comparison UI overhaul (arbitrary N groups with per-group color pickers, R Commander Studio-inspired Setup/Sliders/R Code tabs, live R syntax highlighting), README update, and centered <p><code> Markdown badge rendering fix (r-preview + rich-text tests passing)

- [!] 2.2.20 — Fix multi-choice .ncstudy quiz checkbox alignment (uniform 16px CSS checkboxes instead of mismatched emoji/square) and add collapsible dropdown arrows + drag/up-down reordering to the Insert Prefab category list (prefab-picker + quiz + ui-features tests passing)

- [!] 2.2.21 — Fix compact floating dialog heights (fit-content) & rounded corners + comfortable workspace defaults, restore all-8-edges page resize handles (top/left expand margins), fix zoom-skewed panel-resize/collapse-tab bars & CPU timeline/chart cursor alignment, dark prefab preview backgrounds, drag-and-drop prefab card reordering, vertically resizable R code box + preset parameter suggestions, and Repeat toggle in stepPlayer (all targeted tests passing)

- [!] 2.2.22 — Fix oversized header SVG icon in Insert Prefab floating dialog, stop inset:0 from stretching compact floating dialogs like Page size, and include centered default floating dialog spawn in installers (12/12 floating & prefab-picker tests passing)

- [!] 2.2.23 — Add diagonal fill-viewport toggle button to every floating window header (fills workspace between global menu and bottom controls) and increase default workspace dialog sizes for Process states, Charts, R Math, and Prefab picker (all floating & ui tests passing)

- [!] 2.2.24 — Add Repeat loop & Play-in-doc looping animation toggles for Algorithm/Tree & Chinese Stroke Order prefabs, live viewport-aware looping playback in Markdown preview, and lazy WebR (WebAssembly) in-browser R execution backup for Web & Mobile (all prefab, algorithm, hanzi & R tests passing)

- [!] 2.2.25 — Move floating window fill-viewport icon to the left of other window controls and publish updated installers (verified live GitHub Pages web app + floating tests)

- [!] 2.2.28 — Typst preview draw-over (.nfedit ink overlay with in-place PDF recompile, compiled Typst covers, compact fullscreen header, WebR CSP & doc polish) (15/15 typst JS tests + 6/6 Rust project_v13 tests + noteful-wasm check passing)

- [!] 2.2.30 — Unified page resize & writing room right-click menu item with Size…/Writing room… bar controls and upgraded customizable page menu window with drag-to-reorder & page actions (menu-config, item-menus, app.js)
