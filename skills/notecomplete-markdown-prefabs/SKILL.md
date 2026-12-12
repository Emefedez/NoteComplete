---
name: notecomplete-markdown-prefabs
description: Create and edit NoteComplete Markdown (.md), HTML, and Euro-Office (.docx, .pptx, .odt, .odp) documents with embedded editable NoteComplete prefabs (charts, timelines, process states, UML diagrams, plots, algorithms, truth tables, number lines, hanzi stroke order, sticky notes, textual analysis). Use when generating study documents, reports, or inserting prefabs into Markdown or Office files via the NoteComplete MCP.
---

# NoteComplete Markdown & Euro-Office Prefabs

Use this workflow when creating Markdown documents or inserting NoteComplete prefabs into Markdown, HTML, Euro-Office (`.docx`, `.pptx`, `.odt`, `.odp`), or notebook Markdown notes.

## Creating a new Markdown document with prefabs (`create_markdown`)

1. Draft clean Markdown with `<!-- PREFAB:key -->` placeholders where each visual figure belongs (e.g. `<!-- PREFAB:schedule -->`, `<!-- PREFAB:uml -->`).
2. Build the `prefabs` JSON object mapping each `key` to its NoteComplete prefab spec (see `add_prefab`'s tool schema for exact spec shapes: `states`, `timeline`, `histogram`, `bar`, `plot`, `uml` — including `diagram: "flowchart"` with `flowCard`, `flowDecision`, `flowTerminal` — `truthtable`, `numberline`, `algorithms`, `r-math`, `textual-analysis`, `hanzi`, `stickynote`). For `r_figure` (`r-math`), pre-run the R plot with `Rscript` and attach `cache.svg` so the figure renders immediately instead of showing a placeholder preview.
3. Call `create_markdown(title, markdown, prefabs)` once.
   - NoteComplete renders every prefab to an SVG data URI carrying `data-nc-prefab-spec`, so the user can **double-click any prefab in NoteComplete** (or right-click → **Edit prefab…** in Euro-Office) to edit it natively.
   - When adding prefabs to a notebook canvas (`target: "page"`), write to `.nfedit` (not `.noteful`, which flattens prefabs into static images).
4. Visually inspect the PNG previews returned by `create_markdown` and fix any cramped labels or clipped axes.

## Verify UML layout before delivery

Run `python3 scripts/check_layout.py /path/to/guide.md` from this skill directory after generating or changing UML. It also accepts standalone SVGs from the UML renderer. Requires Python 3, PyGObject and librsvg 2.46+ (Arch packages python-gobject and librsvg). If unavailable, inspect the rendered previews manually and disclose that the automated check was skipped.

- Exit 0 means no detected issues, 1 reports collisions with diagram numbers and SVG coordinates, 2 means no diagrams or invalid arguments. Check that the diagram count matches your document.
- Move labels and multiplicities away from borders and connectors, increase gaps between nodes, and route return flows through clear space with waypoints. Re-render and repeat. Keep shared segments under 4 SVG units by default. Review intentional junctions individually.
- Inspect again at reading width. The checker measures rendered text, straight connector crossings and shared runs, and text against lines and rectangular borders. It cannot assess semantics, tiny type, curves, raster images or arbitrary SVG transforms. Use a separate detail view when the overview is dense.

## Inserting prefabs into existing documents (`add_prefab`)

- **Markdown (`.md`, `.markdown`, `.txt`)**:
  - Use `replace_placeholder: "<!-- PREFAB:chart -->"` to replace a marker, OR `after_heading: "Results"` to insert under a heading, OR `position: "start" | "end"`.
  - Pass `in_place: true` to update the file in place (a `.bak` backup is kept automatically), or omit it to write a safe copy.
- **Notebook Markdown notes (`.notecomp`, `.nfedit`)**:
  - Pass `target: "notes"` (and optional `page: N` to tie it under `<!-- page N -->`).
- **Euro-Office (`.docx`, `.pptx`, `.odt`, `.odp`)**:
  - `.docx` / `.odt`: inserts a high-DPI PNG with `notecomplete-prefab:<spec>` preserved in the image description (so NoteComplete's Euro-Office right-click menu offers **Edit prefab…**). Supports `replace_placeholder` and `position`.
  - `.pptx` / `.odp`: pass `page: N` to target a specific slide (defaults to the last slide).
- **HTML (`.html`, `.htm`)**:
  - Embeds `<figure class="nc-prefab">` with the editable SVG data URI.

## Pagination & layout guidelines (PDF / print)

- **Do not split tables or sections across pages.** Keep every table and each cohesive section/exercise together on a single page whenever it fits:
  - Apply `break-inside: avoid; page-break-inside: avoid;` to `table`, figures, callouts, and logical section/exercise blocks, and `break-after: avoid; page-break-after: avoid;` to headings (`h1`–`h4`).
  - Start new major parts or long sections on a fresh page (`page-break-before: always`) rather than leaving a heading or the first two rows of a table stranded at the bottom of a page.
  - Only let a table span pages if it is taller than a full page (with `thead { display: table-header-group; }` and `tr { break-inside: avoid; }`).
- **Keep wide tables inside the page margins.** Set `width: 100%; max-width: 100%;` on `table` and `overflow-wrap: anywhere; word-break: break-word;` on `th code, td code` so long code expressions wrap cleanly and all four borders stay visible.
