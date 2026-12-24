# NoteComplete next

The first end-to-end example is a student turning lecture slides, handwritten work and a recording into a styled chapter with runnable examples, a printable test and an editable mastery map. The original sources stay intact. The same operations should work through the reader and through small MCP calls without streaming the UI to an agent.

## Delivery order

Each row is a queue. Ship each independently useful entry with a separate patch bump. Run at most two entries in parallel, and serialize changes to the same reader surface or file format. Detailed implementation and test plans are linked below.

| Wave | Reader and study | Documents and automation |
|---|---|---|
| 1 | Copy tabs, then manual and scored heatmap | After a slot opens, discoverable MCP capabilities, then style presets |
| 2 | PDF selections and actions, reversible margins, reading views | Style combinations, reusable assets, composition, preview, diagnostics, targeted edits |
| 3 | Source navigation, transcript clips, lecture chapters | Transaction history, rejection, undo, session transfer and recovery, per-notebook instructions |
| 4 | Exercise extraction, tutoring, timed tests, adaptive reading | Document references, calculations, templates and multiple outputs |
| 5 | PDF reconstruction, shared search, lecture replay | Component authoring, science and engineering packs, isolated execution |
| 6 | Remaining interaction refinements, cross-device continuity | Cross-format fidelity, SDK, CLI and component distribution |

- [Composition, Styles and components](PLAN-COMPOSE.md)
- [Study, audio and agent sessions](PLAN-STUDY.md)
- PDF and interaction acceptance cases follow below. Check existing behavior before adding another command. The reader remains the editing surface. No separate agent workspace or background polling.

## Progress as of 2.2.2

- **Done (Wave 1 + early Wave 2):** Copy tabs for Markdown, cheat sheets and print preview (`163166e`), manual and scored Mastery heatmap (`b7f8698`), discoverable MCP capabilities via `get_capabilities` (`923f0a6`), interactive MCP quizzes via `write_quiz` / `.ncstudy` (`e4e06bd`), actionable PDF & text selections (`020e402`), Engineering prefab pack with interactive Digital Circuit & Timing Diagram (`020e402`), and Desktop Typst split editor (`.typ`) with live SVG preview, font/syntax diagnostics, bidirectional source ↔ preview sync and PDF export.
- **Partial (Waves 2–3):** Combinable Default + Cheat Sheet Print Styles with saved combinations (`859bdc8` — whole-document Markdown only; extra presets, section-level overrides and `define_theme`/`import_style` remain), reusable PNG/JPEG asset staging and portable Markdown references (`fdfe4f8` — other formats and bundling remain), per-document Ask AI instructions and reusable personalities (`8f1555f` — external MCP resource remains), `edit_session` staging/preview/reject/apply/undo/redo/transfer for Markdown (`6ccfc9f` — reader history UI and full document-tree transactions remain), and Typst authoring (desktop `typst` CLI editor done; optional offline WASM pack for Web/iPad/Android and MCP Typst publishing backend remain).
- **Remaining:** PDF reversible margins, reading views, reconstruction, navigation, editing and finishing touches; shared document model (`compose_document`/`patch_document`), `render_preview`/`inspect_layout`/`validate_document`/`export_document`, live components/packs (`create_prefab_type`), documents as software (variables/units/live dependencies), targeted revision, exam analysis, timed practice, citations, knowledge search, living textbooks, ink tutor and lecture reconstruction.

## PDF and interaction queue

1. **Copy tab** *(Partial in 2.2.0: Markdown, cheat sheets and print preview done; flattened PDF overlay pending).* Test fenced code with and without a language, a long first line, horizontal scroll, narrow columns and touch. Position controls independently of text. Verify exact clipboard contents, focus, feedback and clean print output. For already flattened PDFs use a distinct reader overlay once a code region and reliable text are available. Never infer a live control from the word Copy in a PDF.
2. **Regions and actions.** Extend the reader selection toolbar with page-coordinate anchors and a compact action menu. Start with selectable text and explicitly marked code, copy or explain it, then edit a copy or open it in a configured IDE. Add equation to LaTeX, evaluate or plot, table to CSV, spreadsheet or chart, diagram to SVG or editable component, original image extraction and background removal, reference previews, exercise hints and variants, definition cards and related concepts. Only offer lossless extraction if the asset exists. Scans require a recognition preview. Test rotated and cropped pages, zoom, mixed scripts, lost text and cancellation.
3. **Writing room.** Store expandable margins, crop boxes and inserted vertical gaps as reversible page transforms over the immutable source. Map ink, links, highlights, search and eraser hits through the same transforms. Split at whitespace with a preview. Round-trip a marked page through undo, save, reopen and flattened export. Batch smart crop must preserve marginal ink.
4. **Reading views.** Virtualize a continuous view with optional repeated header/footer suppression. Group near-identical slide builds with an expand control. Pin long code actions within their region. Offer spacing, hyphenation and reading-order repair as a separate reviewable text layer. Test distinct slides with small changes, equations, two columns, page links and unchanged source bytes.
5. **Reconstruction.** Build on pdf-edit.js and PDF-EDITOR.md. Group text runs into paragraphs and recurring master elements. Capture figures, equations, tables, code and exercises as independent objects with source boxes and confidence. Compare against the original using a slider. Keep uncertain regions as crops. Test side-by-side rendering, searchable export and correction after reopening.
6. **Navigation.** Add hold or keyboard preview for links, pinned comparison, virtualized minimap, colored edge bookmarks, a temporary focus lens and Pencil spotlight. Restore the original position and zoom on dismissal. Persist reading anchors by document and revision, resolve competing devices explicitly. Test large files, rotated tablets and offline resume.
7. **Editing.** Extend snapping, semantic selection and direct source editing to generated objects. Add smart paste, paste as editable and screenshot conversion with plain fallback. Keep clipboard history optional, local and clearable. Test malformed clipboard formats, secrets excluded from automatic persistence, undo and multi-object alignment at several zooms.
8. **Finishing touches.** Reuse the command palette and contextual tools, remember recent colors by document, protect original content during annotation erasure and connect persistent undo to the session journal. Verify shortcuts, touch equivalents, recovery after restart and explicit history pruning.

## Completion check for every entry

- Record initial behavior, code owner paths, acceptance examples and what is deliberately deferred. A subagent implements and a separate review compares against the examples. Perform one to three improvement passes with a recorded finding, change and retest, or evidence that no further change was needed.
- Reuse existing dialogs and floating controllers. Group options into tabs with a stable footprint. No parent resizing on tab changes. Keep actions reachable without scrolling at normal sizes. Allow constrained overflow for phones, large text and long results. Test drag, clamp, tray, restore, collapse, close, keyboard, touch and theme contrast where applicable.
- Run targeted tests, neighboring regressions and actual reader flows. Inspect before and after screenshots for visible changes. Record untested hardware or external services in REQUESTS.md. Keep generated evidence outside git.
- Review scoped diff, bump desktop and mobile versions and locks together, update release notes, commit locally and batch pushes to the feature branch with CI skipped. Cancel superseded feature branch CI. Use targeted tests between bumps and reserve full builds for integration. Publish AltStore metadata only for real installer URLs. Main triggers release.yml. Reserve the named release for the integrated build after full regression and artifact checks.
