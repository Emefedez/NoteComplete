# NoteComplete for AI agents (MCP)

`noteful mcp` is a local [Model Context Protocol](https://modelcontextprotocol.io) server. It lets an agent you already pay for, such as Claude Code, Antigravity, Codex, OpenCode or Muse Code, read your notes, turn them into study material, and write real, editable Noteful handwriting: new notebooks, added pages, clean copies and marks on existing pages. The MCP server runs on your computer. When the agent edits a note, the previous file is kept as `<name>.bak`.

The design, wire-format notes and remaining phases are in [INK-WRITING.md](INK-WRITING.md).

## Set up

**With the desktop app (nothing to install):** NoteComplete ships the note server. Open **Help → Connect AI tools…** and press **Connect** next to each tool; the app copies the server to a stable place in its settings folder (so updates and AppImage launches don't move it) and registers it the way each tool expects. It offers this once by itself when it finds an installed tool that is not connected. Restart the tool, then ask it about your notes. *Run it yourself* in the same dialog shows the exact command if you prefer to type it.

Inside the app, Ask AI, Study and transcript revision pass the server to your chosen tool (Claude Code, Antigravity, Codex, OpenCode or Muse Code) for the open note. Muse Code uses its existing sign-in.

**From source:** build the CLI (`cargo build --release -p noteful-cli`), then register it:

```sh
claude mcp add -s user notecomplete -- ~/path/to/noteful-re/target/release/noteful mcp
antigravity mcp add notecomplete -- ~/path/to/noteful-re/target/release/noteful mcp
codex mcp add notecomplete -- ~/path/to/noteful-re/target/release/noteful mcp
muse mcp add notecomplete --user -- ~/path/to/noteful-re/target/release/noteful mcp
```

For OpenCode, add to `~/.config/opencode/opencode.json`: `"mcp": { "notecomplete": { "type": "local", "command": ["~/path/to/noteful-re/target/release/noteful", "mcp"], "enabled": true } }`.

Page images use librsvg (`rsvg-convert`), and imported PDFs need poppler (`pdftoppm`, `pdftotext`); on Arch: `pacman -S poppler librsvg`. Without them the text tools still work and image tools explain what is missing. Generated paper is drawn without poppler. By default the agent looks for notes in NoteComplete's downloads folder (`~/Documents/NoteComplete`); set `NOTECOMPLETE_LIBRARY` to use another folder, or give any path.

## Discovering capabilities

Use `get_capabilities` when you need the exact syntax of a complex tool or want to check what the local server supports. It returns compact JSON in a text result. Existing tools keep their names and input schemas. The long ink, layout and prefab guides are available on request.

| Arguments | Result |
|---|---|
| `{}` | Summary of the protocol, tools, formats, packs, styles, renderers and limits |
| `{"section":"formats"}` | Formats by operation and migration notes for legacy projects |
| `{"section":"packs"}` | Local reader pack IDs mapped to module IDs and their individual versions |
| `{"module":"charts"}` | Chart types, example specs from the manifest and the module guide when available |
| `{"tool":"write_on_page"}` | The full tool description, item examples and exact JSON input schema |
| `{"tool":"create_notebook"}` | The handwriting Markdown dialect and input schema |

Use at most one filter. Valid sections are `protocol`, `tools`, `formats`, `packs`, `styles`, `renderers` and `limits`. Unknown names return a tool error. Pass a module ID from inside a pack, such as `uml` from `diagrams`. For the complete set of prefab guides, request `{"tool":"add_prefab"}`.

The CLI inventories installed manifests. Modules with `output` set to `items` are reader tools. Modules that construct examples in code may return an empty `examples` array and include instructions in `guide`. The CLI reads manifests alongside the reader's `prefabs.js`. Set `NOTEFUL_READER_DIR` to the reader directory when it is installed separately. A browser's enabled packs are private to that browser. Renderer flags indicate a file or executable found locally. A renderer may still need additional dependencies to run a specific job. The `styles` section distinguishes the notebook `look` values from reader-only layouts. The `protocol` section gives the discovery revision, supported MCP versions and the version selected during initialization.

## Reading and study tools

Use [`write_quiz`](INTERACTIVE-QUIZZES.md) for a playable `.ncstudy` quiz with feedback. It leaves the source notebook intact.

| Tool | What it returns |
|---|---|
| `list_notes` | Notes in a folder with title, page count and size (read from the index, without loading the note). |
| `note_outline` | Title, every page's size, PDF background, ink/object count and typed-text snippet, and the recordings. |
| `page_text` | A page's typed text, PDF text, handwriting text (when written from Markdown or recognized in NoteComplete), `audio_windows` (ink-to-audio timestamp bursts), and `needs_page_image`. |
| `page_audio_timeline` | Correlates audio recordings with handwritten ink timestamps on a page (or across all timed pages), returning writing bursts (`start_s`, `end_s`, `MM:SS`) and whether `page_image` is needed for OCR-less handwriting. |
| `page_image` | A PNG of the page as the reader draws it: PDF, handwriting, highlights, images and typed text. This is how the agent reads handwriting. |
| `search_note` | Pages whose typed or PDF text contains every query word, ignoring case and accents. |
| `extract_resource` | Lists or writes the note's embedded PDFs, recordings or cover image. |
| `read_notes` | The Markdown notes kept with a `.notecomp`, `.notepart` or `.nfedit` note, and which pages they are tied to. |
| `write_notes` | Appends to (or replaces) those Markdown notes. With `page`, the text goes under a `<!-- page N -->` marker so it follows that page. Pages, ink and recordings are untouched, the file is replaced atomically and the previous version is kept as `<name>.bak`. A plain `.noteful` file has no notes; save it as `.notecomp` first. |
| `create_markdown` | Creates a new standalone Markdown (`.md`) document in the NoteComplete folder (or `out`), optionally rendering and embedding editable NoteComplete prefabs for any `<!-- PREFAB:key -->` or `{{prefab:key}}` placeholders supplied in `prefabs`. Enable **Prefer Markdown (.md) for AI-generated documents** in **Help → Connect AI tools…** or **Setup wizard → AI / Modules** to tell connected agents to default to Markdown documents. |
| `add_prefab` | Inserts a NoteComplete prefab (charts, timelines, process states, UML, math, truth tables, algorithms, hanzi, sticky notes, …) into a notebook page (`.noteful`/`.notecomp`/`.nfedit`), a notebook's Markdown notes (`target: "notes"`), a Markdown file (`.md`/`.markdown`/`.txt`), an HTML page (`.html`/`.htm`), or a Euro-Office document (`.docx`, `.pptx`, `.odt`, `.odp`). Supports `position`, `after_heading`, and `replace_placeholder`. |
| `write_anki_deck` | Saves flashcards as an Anki text file with `#separator`, `#deck` and `#tags` headers (Anki → File → Import). It does not overwrite a file unless asked to. |

## Reviewing and moving edits

`create_markdown` and `write_notes` write immediately by default. To stage a proposal, include a `session` and a unique `operation_id`. Use 1–64 ASCII letters, digits, underscores or hyphens for identifiers and the optional `actor` label. Keep one document per session. In `create_markdown`, set `out` explicitly and use `overwrite: true` to propose replacing existing Markdown. In `write_notes`, use the existing `path`, `mode` and `page` options.

```json
{"session":"timers","operation_id":"a1","actor":"Codex","path":"Lab.notecomp","page":2,"text":"Verify the prescaler."}
```

Retry the identical request with the same operation ID after a disconnect. Subsequent notebook appends use the staged Markdown. Each Markdown replacement supplies the entire proposed text. Staging leaves the document intact.

Use `edit_session` for the following operations. Review the change before applying it. A later proposal can change the revision, so pass the exact revision returned by preview.

| Arguments | Result |
|---|---|
| `{"action":"list"}` | Local sessions with targets, operation IDs and states |
| `{"action":"status","session":"timers"}` | Check for conflicts and reconcile interrupted writes against file checksums |
| `{"action":"preview","session":"timers"}` | First 2,048 characters of each side of the changed range. Set `offset` in characters to read more |
| `{"action":"reject","session":"timers","revision":"<reviewed revision>"}` | Close the staged proposal without changing the target |
| `{"action":"apply","session":"timers","revision":"<reviewed revision>"}` | Publish the reviewed session as one change |
| `{"action":"undo","session":"timers","revision":"<reviewed revision>"}` | Restore the original bytes. Undo of a newly created file removes it from its destination |
| `{"action":"redo","session":"timers","revision":"<reviewed revision>"}` | Restore the exact applied checkpoint |
| `{"action":"export","session":"timers","bundle":"lab.ncsession"}` | Write a new portable JSON change bundle, preserving any existing destination |
| `{"action":"import","session":"review2","bundle":"lab.ncsession","path":"MyLab.notecomp"}` | Validate the bundle, bind it to a matching local original and stage for review under an unused session ID |

**Moving a session.** Transfer the `.ncsession` file and supply the byte-identical original on the other device. A creation proposal needs an absent destination. The importer takes the destination from the caller and never applies changes automatically. The checksum detects corruption, without proving who made the bundle. You can upload the exported file separately with `drive_upload` when you intend to share it.

**Privacy.** The portable file contains the Markdown replacement range, a format version and revision checksums. That range can include unchanged text between edits, embedded images or sensitive document content. Inspect it before sharing. The exporter omits local target paths, agent labels, notebook binaries and chat history. Local journals and original/applied checkpoints persist in `mcp-sessions` under the same configuration directory as staged images, including after rejection. Use a private configuration folder.

**Recovery and limits.** Sessions cover standalone Markdown and Markdown inside `.notecomp`, `.notepart` or `.nfedit` notebooks. They support up to 64 operations, 8 MiB of Markdown, 16 MiB per portable bundle and 128 MiB per local document. Paths must avoid symlinks and parent traversal. New destinations require hard-link support. Existing permission bits are copied on replacement. Session writes preserve an existing sibling `.bak`. On conflict, preview or export the proposal and restore it against a separate copy of the original. The server serializes session operations and checks the target immediately before committing. Avoid simultaneous saves from external applications because those writers do not share the session lock.

## Reusing images in portable Markdown

Give a document a stable `scope` such as `timers-lecture-04`. Use 1–64 ASCII letters, digits, underscores or hyphens for scopes and placeholder keys. A scope groups staged files across MCP restarts. Anyone with local access to that store can use the same scope.

1. Call `import_assets` with an explicit list of PNG or JPEG files. For a folder manifest use relative paths with forward slashes.

   ```json
   {"scope":"timers-lecture-04","folder":"/home/me/figures","files":[{"path":"clock.png","credit":"Lecture 4"},{"path":"chip/pins.jpg"}]}
   ```

   Without `folder`, each `path` can be a local file path. For inline uploads, use `{"data":"<base64>","name":"clock.png"}` in place of a file entry. A failed batch publishes no entries. Archives, symlinks and parent traversal are rejected. The result lists assets in input order. Each `id` is the lowercase SHA-256 digest of the original bytes. Identical images share one stored blob within a scope.

2. Call `create_markdown` using those IDs. Each key supplies the image's alt text. The same key can appear repeatedly.

   ```json
   {
     "title": "Timer notes",
     "markdown": "# Setup\n\n{{asset:clock}}\n\n# Exercise\n\n{{asset:clock}}",
     "assets": {"scope":"timers-lecture-04","refs":{"clock":"<first returned ID>"}}
   }
   ```

   Use placeholders in Markdown prose, outside code fences. The file contains a single standard Markdown data URI definition per referenced asset. You can move the file and reopen it offline. Image bytes, including any embedded metadata, are preserved. Local paths and staging credits are kept out of the generated references. Include any desired public credit in the caption.

3. To retrieve IDs, dimensions, sizes and source credits later, call `list_assets` with `{"scope":"timers-lecture-04"}`. Staging files persist under `mcp-assets` in the local configuration directory. Set `NOTECOMPLETE_CONFIG` to choose that directory.

**Resumable transfers.** Instead of `files`, pass `upload` to `import_assets` with the full file's `sha256`, total byte `size`, decoded byte `offset` starting at zero and base64 `data`. Include optional `name` and `credit` in the first chunk. On reconnect, repeat the same scope, hash and size without data to receive the next offset or the completed asset. A digest mismatch resets the transfer to zero.

**Limits.** Use up to 32 files per batch, 5 MiB per file, 16 MiB per batch and 256 KiB of decoded data per inline item or chunk. Images can span up to 8,192 pixels per side and 16 megapixels. Asset-backed Markdown must fit within 8 MiB including definitions and 32 MiB of expanded image base64 across all placements. Check `get_capabilities` with `{"section":"limits"}` for current values.

## Handwriting tools

Text becomes real pen strokes (a fineliner, or a ballpoint with per-point pressure), highlighter is written *under* the page's ink, tape is native Noteful tape, and SVG diagrams become pen outlines with pastel highlighter fills. The result stays editable on the iPad: erase it, recolour it, lasso it.

| Tool | What it does |
|---|---|
| `create_notebook` | A new A4 notebook from Markdown (`title`, `markdown`), on generated paper. |
| `add_pages` | Handwritten pages added to a note, at the end or after page N (`after_page`, 0 = at the start). Paper follows the page before them when it is generated paper. |
| `clean_copy` | A neat rewrite inserted right after `page` (defaults: ruled paper, neat hand). The agent reads the messy page first with `page_image`. |
| `write_on_page` | Marks on an existing page: `text` (handwriting), `markdown`, `textbox` (a native typed Noteful text box, with font, size, colour, bold, italic, underline, strikethrough, alignment; `"math": true` makes its text LaTeX, typeset by NoteComplete with KaTeX: `$…$`/`$$…$$` parts among words, or the whole text one formula when it has no `$`. Math is never drawn as ink; Noteful itself shows the LaTeX source), `line`, `arrow`, `rect`, `ellipse`, `underline`, `check`, `cross`, `star`, `highlight`, `highlight_line`, `tape` and `drawing` (SVG). Coordinates are page units, origin top-left; A4 is 1091 × 1543. |
| `page_layout` | Where things are on a page, to aim marks: the handwriting grouped into numbered items (words and phrases on one line) in reading order, highlighted regions, text boxes (with their text), images, shapes and tape, each with a bbox `[x0, y0, x1, y1]`, and the page with each item outlined and numbered. |
| `example_pages` | The example pages and drawings to imitate, with their source and a preview; without a name, the list and the style guide. |

### Copying a page design

An image model is good at the look of a study page and bad at its words. These tools take the look from a picture and write the right words in ink:

| Tool | What it does |
|---|---|
| `design_mockup` | Asks an image model for a picture of the page (`content`, `look` calm or rich, `theme`, an example or the previous page's mockup as `reference`), on your own Google account: set `GEMINI_API_KEY` (or `NOTEFUL_VERTEX_PROJECT` with `gcloud auth application-default login`) in the server's environment; `NOTEFUL_IMAGE_MODEL` picks the model. Saves it under `ink/mockups/` and returns it with a grid. Needs `curl`; the key is passed on its standard input. Any picture of a page works instead. |
| `mockup_grid` | The picture with a labelled pixel grid, to read coordinates; `region` [x, y, w, h] zooms in. |
| `design_page` | Draws one spec per page, in the picture's own pixels: `text` and `lines` (handwriting at the same place, size and line length), `rect` cards, `band` zones, `hl` highlighter, `sticky` notes, `line` arrows, `circle` numbers, `hook` marks, and `trace`, which copies a drawing straight out of the picture as pen outlines and highlighter colouring. Colours can be `auto` (sampled from the picture). Text that runs into the text below pushes it down; what cannot be fixed is reported. Writes a new notebook (`title`) or pages in a note (`path`, `after_page`), with the same safety rules. |

Shared options for the Markdown tools: `paper` (`dot`, `grid`, `ruled`, `blank`, or `dark-…`), `theme` (`light` ivory page with pastel washes, `dark` black page with neon ink), `look` (`study` composed study notes, or `classic` plain notebook), `accent` (`coral`, `amber`, `sky`, `purple`, `teal`, `pink`), `ink`, `font` (`patrick`, `caveat`, `readability`, `felix`, `allure`, `elfin`, `nixish`), `hand` (`neat`, `natural`, `messy`), `pen` (`fineliner`, `ballpoint`), `size` (body x-height, default 11) and `seed` (same seed, same strokes).

### Where written notes go

- Without `out`, a copy is written to the NoteComplete folder's `ink/` subfolder, under a free name (`Title.noteful`, `Title (2).noteful`, …). The source note is never touched.
- `out` names the file (`.noteful`, `.notecomp` or `.nfedit`); an existing file is replaced only with `overwrite: true`, and `out` cannot be the source note.
- `in_place: true` changes the source note itself and keeps the previous file as `<name>.bak`.
- A `.notecomp` keeps its Markdown notes and recordings; an `.nfedit` keeps its edit history.
- Goodnotes (`.goodnotes`), Notability (`.ntb`) and Rnote (`.rnote`) notebooks are read as the Noteful notes they import to (every reading tool takes them). Written to without `out`, they become a `.nfedit` in the ink folder that keeps the notebook inside; `in_place` is refused, so the notebook file is never changed. `.nfedit` files are written as version 13 archives; older JSON projects still open.
- Every write returns what was written (path, new pages, warnings such as unknown colours or skipped SVG features, and a note when the content spilled onto more pages) and a picture of the first written page, so the agent can check its work.

### Handwriting Markdown

One block per line.

| Markdown | On the page |
|---|---|
| `# THE **CARDIAC** CYCLE` | Title in thick capitals with a soft shadow; the `**word**` in the accent. End with `:heart:` (sun, star, atom, drop, bolt, cloud, leaf) for a doodle. |
| `# TOP // BOTTOM` | Two-line title, the second line big on a marker band. |
| `_subtitle_` | Subtitle line and a thin rule. |
| `## Section`, `### Label` | Coloured capitals on a rule to the margin; a small label. Each section takes the next accent. |
| `**term**`, `==phrase==`, `=={pink}phrase==`, `[[tag]]`, `((detail))` | Accent colour, highlighter under the words, pill, grey detail. |
| `- item`, `* item`, `-> item`, `1. item`, `[ ] item`, `[x] item` | Dot, star, hook arrow, circled number, open/ticked box. |
| `> [sky] TITLE: text` | Card with a pastel fill and sketched outline. |
| `>> A: text \|\| B: text` | Cards side by side. |
| `!columns 55` … `!col` … `!end` | Columns (the first 55 % wide). |
| `!zone [mint]` … `!end` | A pale full-width band behind a topic. |
| `!sticky [yellow] TITLE: text` | A taped sticky note, slightly turned. |
| `!stat 42 label` | A big number with its meaning. |
| `!map TOPIC \| question?` then `- BRANCH` / `  - leaf` | A tree diagram (best on dark pages). |
| `!draw 480` `<svg …>…</svg>` `!end` | A diagram drawn in ink. |
| `!tape [mint]`, `---`, `\pagebreak` | Washi tape, a thin rule, a new page. |

Science: Greek letters, `T^4`, `m^{-2}`, `CO_2`, `λ_{max}`, `→ ⇄ ≈ ± ° √ ∞ ≤ ≥` are drawn by hand. Accented letters (á é í ó ú ñ ü ç …) and `¿ ¡` keep their accents even where the handwriting font lacks them.

Drawings: plain SVG with a viewBox 400–650 wide. Outlines become pen strokes, fills become pastel highlighter under the ink (later shapes cover earlier ones), and `<text>` becomes handwriting. Gradients, patterns, masks, clip paths, images and `<use>` are skipped with a warning.

### In the app and from the terminal

The same engine writes notebooks without an agent. In the desktop app: **File → New from Markdown…** and **Pages → Insert handwritten pages…**, with a live preview. From a terminal:

```sh
noteful convert lecture.md -o lecture.noteful --paper ruled --look classic
noteful convert summary.md -o summary.notecomp --theme dark --accent pink
noteful convert lecture.md --export pdf -o lecture.pdf
noteful convert lecture.md --export png -o pages/ --width 1654
noteful convert lecture.md --export svg -o pages/lecture.svg
```

`--export pdf` writes vector A4 pages (rsvg-convert); `png` and `svg` write one file per page (`name-1.png`, …).

## Google Drive tools

The server can work on your Google Drive directly: find the notes Noteful backs up, tidy folders, and merge the duplicate folders and same-name copies that backups leave behind. It signs in on its own, with the same Google client the desktop app uses (`google-desktop-client.json` in NoteComplete's settings folder, saved when you first connect Drive in the app; or set `NOTECOMPLETE_GOOGLE_CLIENT` to a Desktop-app OAuth JSON). Sign in once with the `drive_connect` tool, or run `noteful drive-login` in a terminal; only the refresh token is kept, in `mcp-drive-token.json` (readable only by you) in the same settings folder. Tokens and secrets go to `curl` on its standard input, never on its command line.

Nothing is deleted: removing means Drive's trash, which you can undo for 30 days. Merging is a dry run unless the agent passes `apply: true`, so it can show you the plan first.

| Tool | What it does |
|---|---|
| `drive_connect` / `drive_status` | Sign in (opens Google's page in the browser), or show the account and storage. |
| `drive_search` | Files and folders by exact name, part of a name, folders only, inside a folder, or a raw Drive query, with paths. |
| `drive_list` / `drive_info` | A folder's contents (optionally recursive, with paths), or one item's metadata and path. |
| `drive_download` / `drive_upload` | A file to the NoteComplete folder (or a path), or a local file to a folder, or as new content of an existing file (`replace`, keeping its id and history). |
| `drive_create_folder` / `drive_move` / `drive_trash` | Make a folder, move or rename an item, trash or restore items. |
| `drive_duplicates` | Identical files (same MD5) anywhere under a folder, and paths holding different versions under the same name. |
| `drive_merge_folders` | Moves everything in `sources` into `target`. Same-named subfolders merge recursively, identical files keep one copy (one already in the target, else the newest), same-name files with different content are all kept and reported, and emptied sources go to the trash. |

## Resources and prompts

- `noteful://style`: the style guide and the Markdown dialect.
- `noteful://examples`, `noteful://examples/{name}`, `noteful://examples/{name}/preview`: the example index, each example's source, and how it looks (PNG). Examples: `cell-biology`, `radiation`, `clean-copy`, `quiz`, `answers-tree` (pages) and `heart`, `cell`, `graph`, `diagram`, `probability-tree` (drawings).
- Prompts (`/mcp__notecomplete__<name>` in Claude Code):
  - `flashcards`: Anki flashcards (and a short quiz) from a note's pages.
  - `summary_page`: a one-page handwritten study summary of a topic or a note.
  - `clean_copy`: a neat step-by-step rewrite inserted after a messy page.
  - `grade_quiz`: ticks, circles, corrections and a score on a quiz answered by hand.
  - `quiz` creates a playable [interactive quiz](INTERACTIVE-QUIZZES.md) with `write_quiz`. Request `format=handwritten` for a paper worksheet.
  - `tree_page`: a topic classified as a tree diagram on black paper.

**Handwriting text.** `page_text` returns `handwriting_text`, the page's handwriting in reading order, when the note knows it:
- written from Markdown, by NoteComplete or by these tools;
- recognized with **Recognize text (OCR)** in NoteComplete, then saved as `.notecomp`, `.notepart` or a project (`.nfedit`).

`handwriting_source` says which. `search_note` searches it as `handwriting`, and `note_outline` shows its start. For other pages, and for `.noteful` files (which have no place for the text), the agent reads handwriting from `page_image`. The writing tools say in `handwriting_text` whether the file they wrote keeps the text: `.notecomp` and `.nfedit` do, `.noteful` doesn't.

Transcripts made in the reader still stay in its browser storage.

## Not yet

- Text boxes keep the layout confirmed from Noteful's own files, and alignment, underline and strikethrough use attribute keys read from the decompiled app.
- `trace` follows outlines a few pixels wide; hair-thin anti-aliased lines in a small picture may be missed (zoom or use a larger mockup).
