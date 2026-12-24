# Composition, Styles and editable components

This is a delivery plan. Tool names below are proposed contracts unless identified as existing. Ship one independently testable change at a time within each phase. Coordinate with the release queue so at most two features are active across the project. Each feature gets a separate implementation agent, review and refinement passes, verification, patch version and commit. Batch pushes with CI skipped during development. Reserve the named release for the completed program.

## Starting points

- Extend [the local MCP server](MCP.md) in `crates/noteful-cli/src/mcp.rs`. Preserve existing clients of `create_markdown`, `add_prefab`, `write_notes`, ink tools, design previews and `write_anki_deck`. Reuse `doc_prefabs.rs` for Office adapters.
- Preserve immutable input bytes and unknown fields. Put portable types and deterministic transforms in `noteful-core`, import adapters in `noteful-import`, file operations in the CLI and rendering in the reader through the existing WASM boundary.
- The reader already has Markdown rendering and printing, exam printing, Cheat Sheet generation, editable prefab modules, packs and a shared kit. Establish fixtures from those implementations before factoring out shared behavior. Keep the application theme and document Styles independent.
- Use the existing floating window and prefab kit for all editors. Match adjacent popups in spacing, icons, focus, keyboard dismissal and touch targets. Keep the outer size stable across tabs. Preserve user position and dimensions. Split dense controls across tabs and allow inner scrolling only where viewport size or content length requires it. Test desktop, narrow touch, keyboard, light and dark. No persistent agent workspace or background model calls.

## A. Small MCP requests and reusable assets

1. **Discovery** *(Done in 2.2.0 via `get_capabilities`)*. Add `get_capabilities` with protocol revision, supported formats, installed pack versions, style IDs, renderer availability, limits and optional filters. Return compact summaries by default. Fetch schema, examples or migration hints only for the requested item. Centralize repeated tool guidance and measure the serialized tool list before and after. Keep standalone tool descriptions usable for clients without discovery.
2. **Asset handles** *(Partial in 2.2.0: PNG/JPEG staging, resumable chunks, listing and portable Markdown reuse done; folder manifests, non-image formats, undo-pinned bundling and full diagnostics remain)*. Add `import_assets` for a file, folder manifest, bounded inline bytes or resumable chunks. Return stable document-scoped IDs, MIME, size and diagnostics. Deduplicate identical bytes, retain original source and attribution, and bundle referenced resources on save. Validate paths, symlinks, archive expansion, type and dimensions. Reject partial manifests atomically. Keep assets referenced by undo history. List metadata without returning payloads.
3. **Format adapters** *(Planned)*. First support images, sanitized SVG, fonts with embedding permissions, CSV/Excel/JSON and timed audio/video. Then add LaTeX/TikZ, Mermaid/Graphviz/PlantUML, Python/R plots with source, circuit schematics and 3D models. Preserve source, parameters and a printable fallback per object. Handle HTML/CSS and JavaScript only through the isolated component path in E. Report unavailable adapters explicitly.

**Acceptance.** A disconnected client resumes transfer and refers to one image from three figures. Save, move and reopen offline. Verify identical source bytes, a single stored asset and no host paths in public exports. Reject a traversal archive and an oversized chunk without writing a partial document. Existing MCP smoke tests still pass.

## B. A shared document model and selective editing

1. Define a versioned tree with stable IDs for sections, pages, paragraphs, runs, equations, code, figures, tables, prefabs, references, ink and positioned layers. Include reading order, source anchors (page and bounds, timestamp or source range), asset IDs, style references and opaque fallback nodes. Keep flow and fixed geometry distinct. Preserve originals when lossless reverse conversion is unavailable.
2. Introduce `compose_document` for validated batches and `patch_document` for insert, replace, move, remove and style operations with expected revision. Return changed IDs, warnings and revision only. Allow dry runs. Use one transaction and undo entry per accepted batch. Feed the shared session history for selective rejection, recovery and `compare_versions`. A stale revision must never overwrite user edits.
3. Add adapters in order of fidelity. Start with Markdown, Typst (`.typ` split editor with live SVG preview, diagnostics, bidirectional sync and PDF export done on desktop; optional offline WASM pack for Web/iPad and MCP backend planned) and native notebooks, then HTML and LaTeX, then PDF backgrounds with editable overlays, Goodnotes and Office documents and presentations. Publish a per-format fidelity matrix for reading, editing, flattening and export. Let PDF reconstruction supply editable replacements without discarding the original layer.

**Acceptance.** Compose a chapter with a source-linked diagram, patch one caption and move the section. Check stable IDs, unchanged ink and recordings, correct anchors and a one-step undo. Exercise concurrent edits, an invalid final operation, a missing module and a newer unknown node.

## C. Styles

1. *(Done in 2.2.0 for Default and Cheat Sheet Markdown print styles; `exam-pdf.js` extraction remains)* Capture the current Default and Cheat Sheet output from `markdown-pdf.js`, `cheatsheet-html.js` and `exam-pdf.js`. Extract named style tokens for paper, margins, columns, density, typography, palette, headings, cards, code, captions and repeated headers/footers. Preserve the existing Cheat Sheet focus modes as generation options. Switching visual style must never regenerate or summarize text.
2. *(Partial in 2.2.0: Print preview → Styles combines Default and Cheat Sheet groups, saves named combinations on this device and supports undo for whole Markdown documents; section/block overrides, Details tab, pinned versions and MCP `define_theme` remain)* Add a **Styles** window with Presets, Combine and Details tabs and a local preview. Combine a base with chosen groups from another style, for example Default typography with Cheat Sheet cards and columns only in the revision section. Resolve base, selected groups, section overrides and explicit block edits in that order. Show inherited values and conflicts. Save named combinations with pinned versions, duplicate, reset or undo. Expose identical behavior via `define_theme` and style IDs on compose and patch.
3. *(Planned)* Add presets in small batches covering university exam, engineering handbook, textbook, scientific paper, technical documentation, minimalist guide, handwritten revision, lab report, formula sheet, editorial and architectural portfolio. Support master pages and per-course defaults.
4. *(Planned)* Implement `import_style` from reference PDFs. Sample repeated elements, estimate font metrics, spacing, hierarchy, palette and grid, flag uncertain matches and unavailable fonts. Preview on the user's own content before saving. Keep the reference text out of the style.
5. *(Planned)* Improve typography incrementally with measured font loading, kerning, ligatures, optical margins, language-aware hyphenation, baseline grids, widow/orphan rules, equation wrapping, balanced columns, floating captions, notes in footers or margins and scored page breaks. Bound repagination and report unsatisfiable constraints.

**Acceptance.** Compare legacy fixtures against pinned-font renders. Save and reopen a mixed style, change paper size and undo. Verify unchanged content IDs and plain text, isolated section styling, identical reader/MCP resolution and no changes to application chrome. Include Spanish hyphenation, long code, a large matrix and a missing font.

## D. Preview, validation and distribution

1. Implement `render_preview` through the same renderer as export. Return requested page thumbnails or cropped regions, page count and revision. Cache locally by content, fonts, assets, style and renderer revision. Invalidate affected pages and downstream flow until stable. Send images only on request.
2. Add `inspect_layout` with element IDs and page coordinates for clipping, overflow, collisions, sparse pages, detached captions and poor breaks. Add `validate_document` for dangling links, unsupported output, unresolved assets, missing alternative text and inconsistent numbering. Offer a bounded local repair preview with explicit patches and before/after differences. Stop when diagnostics repeat or worsen.
3. Add `export_document` for native, PDF, HTML and Markdown first, then Office, slides, Anki and paired exam/solution outputs. Save projection rules with source IDs so chapter edits can refresh linked derivatives. Preserve local overrides and surface conflicts. Offer static fallbacks and a loss report for unsupported interactivity. Strip private notes, solution data and hidden layers from student exports.
4. Add CLI render, validate, preview and export commands through the existing binary. Publish versioned Python and TypeScript bindings from the same schemas. Document automation, structured errors and renderer prerequisites.

**Acceptance.** Generate a 30-page mixed chapter, deliberately overflow a figure, identify its ID, repair only that figure and compare the affected pages. Check final PDF text and geometry against preview. Refresh a linked slide and deck after an edit. Verify a student export contains no answer text or hidden solution assets. Run the same fixture via MCP, CLI and both SDKs.

## E. Components and live documents

1. Build on `prefab-registry.js`, `prefab-packs.js` and `prefabs/kit`. Add `define_component` for reusable groups of existing blocks, then `create_prefab_type` for validated manifests, property schemas, editor controls, version migrations and a static renderer. Start declarative. Isolate active content with no ambient file, network, clipboard or host bridge access. Require explicit grants for additional capabilities, enforce time and memory limits and offer a safe static mode. Never execute embedded code on import.
2. Extend the pack browser with preview, provenance, permission review, pinned versions, rollback and opt-in community distribution. Validate packages before installation. Keep old documents readable after uninstall through embedded static output and preserved specs.
3. Add named quantities with units, typed expressions, data bindings and shared blocks. Track dependencies, reject cycles with a readable path, recompute affected nodes only and undo as a batch. Add automatic numbering, cross-references, conditional sections, contents, indexes and glossaries. Refresh imported datasets explicitly and preview differences.
4. Extend existing live math, R and algorithm modules into executable cells. Recognized ink becomes a proposed expression for confirmation. Run Python, R or JavaScript only in an explicitly enabled isolated runtime. Store source, environment version, inputs, output and stale status. Support interruption, static reopening, annotations and printable results.

**Acceptance.** Change a timer clock from 72 to 36 MHz with PSC 7199 and ARR 999. Check update frequency changes from 10 to 5 Hz in text, formula and waveform, then undo. Replace a CSV and verify only dependent plots refresh. Reject incompatible units and cycles. Test a stalled cell, forbidden host access, offline viewing and missing packs.

## F. Component delivery queue

Audit existing modules before starting each item. Extend an existing editor when it covers the same data. Ship each component with a schema, editable example, accessible controls, MCP round trip, static print fixture and a domain-specific correctness test.

| Family | Ordered increments | Example correctness check |
| --- | --- | --- |
| Digital systems | Gates and switches, timing waveforms, state machines, Karnaugh maps, register bits, memory maps | Exhaustive small truth tables and state traces |
| Embedded systems | MCU pinouts, breadboard wiring, timer widget, assembly stepping and register changes | Detect pin conflicts and replay a register trace |
| Signals | Oscilloscope, signal manipulation, control blocks, transfer functions and response plots | Compare sample frequency and step response to known values |
| Algorithms | Extend sorting, tree and graph traces with interactive stepping | Rewind and replay to identical state |
| Mathematics | Function sliders, derivations, matrices, vector fields, 3D surfaces, geometry, distributions, integration and unit conversion | Compare analytic examples and invalid domains |
| Study | Comparison cards, expandable explanations, quizzes, worked examples, definition boxes, drag-and-drop exercises | Record one attempt per submission and provide keyboard equivalents |
| Visual explanation | Timelines, decision trees, image hotspots, maps and before/after sliders | Preserve anchors after resizing and show labels in print |

## Integration demonstration

Use a lecture PDF, timestamped recording, handwritten page and timer source file. Create a chapter and a compact revision section with combined Styles. Embed a shared editable timer widget, update one input, validate the layout, and export a textbook, slides, deck and exam. Reopen offline, follow a source link, reject one agent change and recover the prior session. Record measured tool payload sizes, render time, layout diagnostics and pages requiring manual correction alongside the test artifacts.
