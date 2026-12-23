# Noteful RE Project (.nfedit), versions 1–14

Our non-destructive project format, not an official Noteful format. Since version 13 a `.nfedit` file is a tar archive (see [the version 13 archive](#version-13-archive)) whose `manifest.json` is the project JSON described here; versions 1–12 are the JSON alone, and every version keeps opening. The JSON form is also what automatic saves and shared sessions keep. Required fields; unknown keys are rejected:

```json
{
  "format": "noteful-re-project",
  "version": 1,
  "source_base64": "...",
  "history": [
    {"kind":"Add","page":0,"line":{"points":[[10,10],[100,10]],"width":2,"rgba":[0,0,1,1],"tool":0,"layer":0}},
    {"kind":"Erase","page":0,"ids":["new:0"]}
  ],
  "cursor": 1
}
```

`source_base64` contains the complete, unchanged original archive using padded RFC 4648 Base64. Only history `[0,cursor)` is applied; the rest can be redone. A new action after undo truncates the redo branch. Undo/redo are global across pages.

`Add`: zero-based source page, fixed diameter `width`, normalized sRGB RGBA, page-space points, tool 0 normal or 1 highlighter, layer ID. Missing tool/layer default to zero for older v1 projects. One point is a disc; multiple points form a rounded polyline. The UI's shapes are point paths in this same representation, without pressure.

`Erase`: unique existing IDs supported by the whole-stroke eraser or explicit selected-item removal. Imported IDs are `stroke:N` / `object:N` at original collection indices before z-sorting; `new:N` is the Add action's history index. IDs are page-local. Hidden/locked layers cannot be erased interactively. Images/text/filled shapes are not whole-stroke eraser targets, but selectable objects can be removed explicitly.

`Layer`: `{ "kind":"Layer", "layer":{"id":1,"name":"Highlights","visible":true,"locked":false,"opacity":1} }`. Replaces a matching layer or appends a new layer. Applied in history order before subsequent drawing. Layer edits persist and are undoable. Older clients do not understand this added action and should reject it rather than silently omit it; current clients retain compatibility with earlier projects.

Validation: existing page/layer; 1–8192 finite points per gesture with coordinate absolute value ≤1e6; width 0.1–100; finite RGBA/opacity within 0–1; supported tool; nonempty layer name; valid history cursor and IDs. No global action/point or MB ceiling. Loading validates the entire history including redo before returning a session.

Saving a project never reconstructs the original archive. Native export is a separate flattening operation over applied edits and does not retain redo history. See [native writer](#native-export). No script/HTML from a project is executed.

## Shape metadata and corner edits

A line may have optional `shape` metadata: `{ "kind":"rectangle", "start":[100,100], "end":[200,200] }`. Supported kinds: line, rectangle, ellipse, triangle and arrow. The core derives canonical outline points; projects retain the control corners for later resizing. Older ordinary lines omit this field.

`Replace` is an undoable resize of an existing newly added shape: page, `id` (`new:N`) and replacement line. Kind, color, width, tool and layer must remain unchanged. The latest applied replacement supplies geometry for drawing, hit testing and export. Erased or locked shapes cannot be resized. `.noteful` export emits the current outline as native ink, so project-specific corner metadata is retained only in `.nfedit`.

## Item adjustments

`Adjust` extends v1 history for newly added lines/shapes and supported imported ink, native shapes, images and text placement:

```json
{"kind":"Adjust","page":0,"id":"stroke:0","adjustment":{"translation":[20,30],"scale":[1.5,1],"rotation":30,"width":4,"rgba":[0.2,0.4,0.8,1]}}
```

Translation, scale and rotation are required. `width` and `rgba` may be omitted or null to retain the original style; they apply only to ink and shapes. Translation is in page units, scale is along the original object's local axes, and rotation is in degrees relative to its original orientation. Scale and rotation use the original bounds center as pivot; translation follows. The latest applied adjustment replaces earlier adjustment parameters for that item, rather than accumulating rounded geometry. A previous `Replace` supplies the base geometry for legacy added shapes.

Validation requires finite translation within ±1e6, scale in 0.001–1000, rotation within ±36000, optional width in 0.1–100 and RGBA in 0–1. Target IDs must exist and remain visible, unlocked and undeleted at that point in history. Identity/repeated adjustments do not add an action. Each completed gesture or inspector change is one undo step. Current readers load older v1 histories; older readers must reject the unfamiliar `Adjust` action rather than silently omit it.

`locked` (optional boolean) locks the item in place (the Lock tool): a locked item cannot be picked, adjusted, resized, removed or erased. Omitted, it keeps the previous adjustment's value, else the item's own state (Noteful payload tag 21 for imported objects, unlocked otherwise). A change of `locked` is its own edit and must not change any other parameter. On native export an image's lock is written as payload tag 21 (type 0x801, clocked u8), as are objects that already carry that field; other object kinds use tag 21 for other values, and ink has no lock field, so their lock stays in the project only.

Native export transforms current geometry while retaining original imported IDs, audio timing and auxiliary stroke data. `.nfedit` keeps the unchanged source and complete edit history.

## Inserted pages (project version 3)

`InsertPages` adds pages before display position `at` (the page count appends), optionally with a PDF resource in the same undo step:

```json
{"kind":"InsertPages","at":2,"pages":[{"size":[2640,990],"pdf":{"resource":"pdf-1a2b","page_index":0,"rect":[0,0,1320,990]}}],"pdf":{"id":"pdf-1a2b","base64":"JVBERi0..."}}
```

Pages are addressed by stable **slots**: original pages keep `0..n`, inserted pages take `n, n+1, …` in history order (redo entries included), and every `page` field in the history is a slot. The display order is the original order with the applied insertions replayed, so ink drawn on a page stays on it when pages are inserted before it, and undo removes the inserted slots from the order without renumbering others. Without insertions slot and display position coincide, so v1/v2 projects are unchanged. Hosts convert display positions with `Editor::slot`; the WASM adapter does this for every page argument, and `view` reports both `page` (display) and `slot`.

`size` is in page units; `pdf.resource` names an existing PDF of the note or the edit's own `pdf.id`; `rect` places the PDF page (background tag 9) and defaults to the whole page. Validation: finite sizes of at least 10 units, at most 2000 pages per edit, PDF bytes starting with `%PDF-`, alphanumeric/hyphen IDs not already used. Projects containing `InsertPages` are written as version 3.

Native export writes inserted pages into the page collection (`d:/2`) with an editable-set ID when they have ink, background tag 0 = 1 plus tag 9 for PDF pages (blank pages reuse matching native white paper templates or share an embedded white PDF with one page per distinct size unless PDFs are explicitly stripped), and a tag-5 order key strictly between the display neighbours' keys, so sorting by that string reproduces the display order without changing existing page records. Added PDFs become ordinary resources. Official Noteful acceptance of these records is unverified.

## Text boxes (project version 4)

A typed text box is an `Image` edit whose image has empty `base64` and `mime` and a `text` object: `{"text":"Hola\nmundo","font_size":20,"rgba":[0.8,0,0,1],"bold":true}`. Its `bounds` are the box in page units (the reader measures the text: 5 units of left padding, first baseline at 8 + size, line advance size + max(8, size / 5 + 8)). It is drawn, picked, adjusted, locked and removed like an added image, with id `image:<history index>`.

```json
{"kind":"Retext","page":0,"id":"image:3","image":{"base64":"","mime":"","bounds":[100,100,120,40],"layer":0,"text":{"text":"Adiós","font_size":20,"rgba":[0,0,0,1],"bold":false}}}
```

`Retext` replaces a text box's content, style and size (its top-left corner stays). The target must be a live, unlocked text box on a visible, unlocked layer; text must not be blank (removing the box is an `Erase`), at most 20 000 bytes, font size 2–400. Projects using either are version 4.

Native export writes each text box as a kind-2 object with the field layout and wire types of `samples/texto.noteful`: rect `2/1` (float64 ×5), size pair `6/2`, and attributed text in `6/4` with fragments `[text, U+200B]`, counts `[5, 1]`, keys `[13, 10, 6, 2, 9, 10]` and pools 5 (family "Helvetica"), 6 (bold), 7 (color), 9 (paragraph) and 10 (sizes). Reopened, the core decodes the same text, size, color, weight and position.

## Page sizes (project version 4)

```json
{"kind":"ResizePage","page":0,"size":[1637,1543.46],"pdf_rect":[0,0,1091.34,1543.46]}
```

`ResizePage` sets a page slot's size. Ink, objects and text keep their page coordinates (the page grows or shrinks from its top-left corner). The PDF background keeps its rectangle unless `pdf_rect` (optional, only for PDF pages) gives a new one. Sizes must be finite, at least 10 units and within ±1e6; identical sizes add no action. Views report the current `size` and the page's `base_size` before resizes. Native export writes the size in background tag 1 and the PDF rectangle in background tag 9 (type 0x23, as on widened Noteful pages), so the PDF stays in place; inserted pages are written at their final size.

`ResizePage` may carry `"joined": true`: it is undone and redone with the edit before it, so `resize_pages` (every page resized at once) is one undo step. Absent means false.

## Markdown notes (project version 5)

A project may carry the note's Markdown notes in a top-level `markdown` string (omitted when empty; at most 8 MiB). They are not part of the edit history. A line consisting of `<!-- page N -->` ties the text after it to display page N (1-based).

## Text of handwriting written from Markdown (project version 6)

Handwriting the core writes from Markdown (New from Markdown, Insert handwritten pages, the MCP ink tools) keeps its words, so hosts can search it without recognizing the ink. A word is `{"text": "…", "bounds": [x, y, width, height]}` in page units, plus `"link"` for a word written from a Markdown link `[label](url)` (an `http(s)://` address or a `notecomplete:` action such as `notecomplete:install`; hosts open it on click) (at most 5000 per page, 200 bytes per word).

- Inserted pages carry theirs in the `InsertPages` edit: `pages[i].words` (omitted when empty), so undo and redo keep them with their page.
- Original pages (a notebook made from Markdown) carry theirs in a top-level `ink_text` object: page slot → words (omitted when empty).
- Projects with either are version 6. `view(page)` returns them as `ink_text`.

The words describe the ink as written; erasing or moving that ink later does not change them (like recognized text).

## Recognized text (project version 8)

A project may have `recognized_text`: page slot → words (`{"text", "bounds"}`, as in version 6), the text a host recognized in the handwriting (OCR). It is not part of the edit history; hosts set it with `set_recognized_words(slot, words)`, and an empty list clears it. `view(page)` returns it as `recognized_text`. In `.notecomp` files it is `ocr-text.json` (`{"pages": [[word, …], …]}` in display order, `"ocr_text":"ocr-text.json"` in the manifest).

## Compacted history (project version 9)

A project may have `floor`: the edits before it were compacted and cannot be undone (`undo` stops at `floor`; `view(page)` reports `can_undo` against it and returns it as `history_floor`). `0 ≤ floor ≤ cursor`; projects with a floor above 0 are version 9.

`Editor::compact_history(upto)` (`upto` between `floor` and `cursor`) rewrites `history[0, upto)` so it holds only what shapes the note now, then sets `floor` to its new length:

- `Add`/`Image` edits whose item an `Erase` in that range erased go, with every `Adjust`, `Replace` and `Retext` of the item; the item leaves those `Erase` lists, and an `Erase` left empty goes.
- Of an item's `Adjust` edits, one goes when the next one of the same item has the same `locked` value as it and as the one kept before it (each adjustment is absolute; a lock change stays its own edit, as `adjust_item` requires). Only an item's last `Replace` and last `Retext` stay. Kept edits lose `joined`.
- `upto == cursor` also drops the redo branch; an earlier `upto` keeps every later edit (and the redo branch) as it was.
- Added items are named by edit position (`new:N`, `image:N`), so every id in `Erase`, `Adjust`, `Replace` and `Retext` is renumbered.
- The result is reopened from its JSON and every page's SVG (without `data-item` names) and text boxes (without ids) compared with the note before; any difference leaves the note unchanged and fails.

`Editor::history_mark()` returns `(cursor, digest of history[0, cursor))` and `prefix_digest(n)` the digest of the first `n` edits (MD5 of their JSON), so a host can tell whether an automatic save is a point of the current history.

## Infinite canvas (project version 7)

A project may have `"canvas": true`. Such a note has exactly one page, which grows through ordinary `ResizePage` edits: before ink, a picture or a text box is added, a host asks `canvas_growth(bounds)`, which says whether the page needs to grow. The page grows when the new content comes within 300 units of the right or bottom edge, in 800-unit steps. `grow_canvas_for` applies that growth. Because the growth is an edit of its own, made before the content, undo removes the content first. `view` returns `"canvas"`. A canvas refuses `InsertPages` and `export_noteful` (there is no Noteful form). It travels in `.notecomp`/`.notepart` with `"canvas": true` in the manifest. Its `note.noteful` holds the one large page, and readers that do not know the flag open it as an ordinary one-page note.

## Study sets (project version 10)

A project may include `"study": { "decks": […], "quizzes": […], "scratch": […] }`, keeping this note's flashcard decks, generated quizzes, and scratchpad notes/conversations alongside the source archive, edit history, Markdown notes, and recognized handwriting text (`STUDY_LIMIT` 8 MiB; omitted when empty so earlier versions remain valid). Opening an `.nfedit` merges incoming `decks`, `quizzes`, and `scratch` by `id` into local library storage. Cards inside `decks` may carry an optional additive `"fsrs"` object (`due`, `stability`, `difficulty`, `reps`, `lapses`, `lastReview`, `state`) for FSRS-6 spaced repetition scheduling; cards without it remain valid and upgrade lazily on first review. Added audio recordings stay on-device and travel in `.notecomp` rather than `.nfedit`.

## Added audio recordings (project version 11)

A project may include `"added_audio": [ { "id": "…", "name": "…", "mime": "…", "created": …, "bytes_base64": "…" }, … ]` carrying audio recordings created or imported in NoteComplete alongside the note.

## Embedded exam HTML (project version 12)

A project may include `"exam": { "html": "…", "source": { … } }` keeping an AI-generated or solved exam's self-contained interactive HTML source (and optional structured exam JSON used when expanding or editing the exam) directly inside `.nfedit` (`EXAM_LIMIT` 16 MiB; omitted when empty so earlier versions remain valid). Opening the `.nfedit` shows its paginated PDF and tape pages as usual, while **View → Interactive exam HTML** lets users view, manually edit, export, or expand the embedded HTML alongside the note.

## Chinese mode settings (project version 14)

A project may include `"chinese": {"mode", "script", "ruby", "rubyMinLevel", "readings"}` (docs/CHINESE-INPUT.md §9), every key optional and the field omitted when empty, so earlier versions remain valid: `mode` the input mode the note was last typed in (`off`, `hanzi`, `pinyin`), `script` (`simplified`, `traditional`), `ruby` pinyin over characters for this note (`on`, `off`; absent: the reader's global setting), `rubyMinLevel` 0–9 (words of a lower HSK level get no pinyin; 0 all), `readings` up to 100 000 readings chosen for one place: `{"item": "<item id>", "index", "pinyin"}` for a text box (`index` in its text) or `{"md": <offset>, "index", "pinyin"}` for the Markdown notes, exactly one of `item` and `md`, `pinyin` 1–64 bytes. Unknown keys and values are rejected. It is not part of the edit history. A project with it is version 14, also as an archive (`"version":14` in its manifest, otherwise the same as version 13), so a reader that cannot keep it refuses the file instead of losing it. `.notecomp` files carry the same object as `"chinese"` in their manifest (ignored when invalid).

## Version 13 archive

A version 13 `.nfedit` is a ustar archive, the same container as `.notecomp`, told apart by its first member:

- `manifest.json` (first): the project JSON with `"format":"notecomplete-project"`, `"version":13`, and the bytes left out of it: no `source_base64`, `origin.base64` or `added_audio[].bytes_base64`.
- `note.noteful`: the original note (what `source_base64` holds in the JSON form).
- `origin`: the file the note was imported from, when there is one (below).
- `audio/0`, `audio/1`, …: the added recordings, in `added_audio` order.

Readers check members by name, not order, after the first. A project's JSON form with `"format":"notecomplete-project"` and `"version":13` keeps the bytes as Base64 in the fields above, as earlier versions did; a reader takes either. Writers write the archive to files and the JSON form for automatic saves and collaboration snapshots. Versions 1–12 are read by the same reader and saved again as version 13.

### Imported notebooks (`origin`)

External notebooks open as Noteful notes via crate `noteful-import`: **Goodnotes** (`.goodnotes`), **Notability** (`.ntb`), **Rnote** (`.rnote`), **Samsung Notes** (`.sdocx`), **Xournal++** (`.xopp` — gzipped XML, ZIP-packaged `.xopp`, or raw XML, including `<!-- mobix:meta {...} -->` detection), **MobiXournal** (`.mobix` / `.pmobix` — safety-capped ZIP with `manifest.json` and `pages/page-N.json`), and **InkStead** (`.inkj` — strokes, shapes, text, graphs, and object links). The notebook is rebuilt as an ordinary Noteful note, which is the project's `note.noteful`, so every feature and every edit works on it as on any note:

- ink as strokes (with pressure-width modulation where provided); typed text as native text boxes; PNG and JPEG pictures as images; unrotated rectangles, ellipses and triangles as shapes (fills kept); other shapes and arrows as their outlines;
- the notebook's own PDF pages as vector page backgrounds, at the place the notebook shows them;
- paper templates, sticky notes, filled drawings and shape fills, which Noteful cannot hold as items, drawn into a vector PDF behind the page (`notebook-paper`) when the page has no PDF of its own; on a PDF page sticky notes become filled rectangles and other fills are left out;
- anything else (connectors not attached to a path, pictures in other formats) left out, each kind counted in the warnings the importer returns.

Notability coordinates are PDF points and are scaled by 11/6 to page units; Goodnotes pages are already in page units. Notability's pagination is inferred (oblyx slices by height). The notebook itself is kept unchanged as `"origin": {"format": "goodnotes"|"notability"|"rnote"|"sdocx"|"xopp"|"mobix"|"inkstead", "name": "<file name>"}` in the manifest and the `origin` member (`origin.base64` in the JSON form), so nothing of it is lost even where the conversion is incomplete. Saving never writes the external notebook format; it saves as `.nfedit` (or a Noteful note on export).

## Compound objects and their notes

A line or picture added through `Add` may carry `part: {"id", "kind", "spec"?}` (omitted when unset): `id` is 1–64 characters of `A–Z a–z 0–9 - _ :`, the same on every item of one object; `kind` is `graph`, `table` or `prefab`; `spec` (at most 256 KiB) is JSON written by the reader, on one item of the object (its frame). Readers that ignore parts see ordinary items, and Noteful export writes the items as they look.

- A `graph` spec stores `functions`, `x`/`y` ranges, `grid`/`numbers`, and optional additive fields `params` (tunable slider parameter map), `showRoots`, `showExtrema`, and `integral` (`{ fn, a, b }` for shaded definite integrals).
- A `prefab` spec is an exam/STEM figure (`"type"`: `histogram`, `bar`, `states`, `timeline`, `plot`, `truthtable`, `numberline`, `live-math`, `r_figure`, …) or a diagram (`"type":"uml"`). Either may have `"notes"`: Markdown written in the figure's editor (headings, lists, tables, `$…$` maths), kept with the figure and never drawn; omitted when empty. The notes travel wherever the spec does (the project, a copy of the figure, its JSON, a diagram exported as NoteComplete JSON) and are not part of the note's own `markdown` notes.

## Filled shapes

A shape (`line.shape`) may have `fill`: an RGBA (0–1) inside colour, for rectangles, ellipses and triangles only. Resizing a shape keeps its fill. The app draws the inside under the outline. Native export writes the inside as highlighter bands under the outline (Noteful files have no filled shape for drawn ink); native filled-shape objects are not written yet.

## .notecomp archives

A `.notecomp` file (readers also accept the longer `.notecomplete`; `.notepart` is currently written the same way) is a POSIX ustar archive with:

- `manifest.json`: `{"format":"notecomplete","version":1,"title":…,"note":"note.noteful","notes":"notes.md"}`, plus `"audio":[…]` and `"ink_text":"ink-text.json"` when present, `"canvas":true` for an infinite canvas, and `"chinese":{…}` (as in the project) when the note has Chinese mode settings;
- `note.noteful`: the native export of the note (inserted pages flattened into place);
- `notes.md`: the Markdown notes, page markers kept;
- `audio/N.ext`: recordings added in NoteComplete, listed in the manifest with `id`, `name`, `mime` and `created`;
- `ink-text.json`: `{"pages": [[word, …], …]}`, the words of handwriting written from Markdown by page in display order.

Readers require the manifest's format and the note entry; other entries are ignored.

## Native export

`Editor::export_noteful()` and `EditorSession.export_noteful()` flatten the applied `.nfedit` history into a native `.noteful` archive. CLI: `noteful export project.nfedit > edited.noteful`. The source is never changed. With cursor zero, export returns the exact original bytes.

The writer retains unknown fields and every original resource. PDF, image and audio blocks remain byte-exact. Unadjusted surviving F101 records are copied without requantization, with their effective F102 style emitted explicitly. Removed imported ink is excluded from the stroke blob; deletion IDs/times are appended to the observed tombstone arrays. Removed selected objects leave the live object collection and update collection flags/clocks.

New pen/highlighter/shape-outline strokes use fixed width, normalized RGBA, tool 0/1, a collision-checked stroke ID, the selected layer and increasing z-order. Up to four points use direct float32 coordinates; longer strokes use per-axis float32 bounds and uint16 quantization. Maximum observed round-trip tolerance in the tests is 0.002 page units. New timestamps follow original clocks and all recordings, so new untimed strokes are not attached to old audio.

A page without an editable block receives one and its page/index references are updated. Layer metadata is updated with visibility, lock, opacity, name and order. All block offsets, lengths, index and trailer are rebuilt. The output is parsed again before being returned.

Regression coverage includes empty-note creation, imported stroke removal, straight-line object removal, new highlighter ink, five outline shapes, multiple layers, undo/redo cursor handling, preservation of every media resource, and reopening the output through Rust/WASM and the Python oracle.

**Writer limits.** Native CRDT merge behavior, tombstone semantics, layer flags and thumbnail invalidation require controlled native round-trip samples. The existing thumbnail is preserved and may remain stale until another app regenerates it. Newly drawn shapes export as stroke outlines. Adjusted imported shapes remain native parametric objects. No unsupported field is intentionally discarded, but byte preservation alone does not prove every application-specific invariant.

## Adjusted items

Color-only imported ink edits retain exact original F101 bytes and change the effective style. Geometry/thickness edits re-encode positions/radii while preserving the stroke ID, layer, z-order, start/end timestamps, flags and auxiliary data; thickness changes retain relative per-point radii. Existing recordings therefore keep their stroke associations. Imported shapes, images and text placement update their native geometry fields; supported shape stroke style updates in place. New items export their adjusted outline. Tests reopen these exports through the core and WASM and verify original audio/media bytes remain exact.
