# Plan: Backlinks, Wikilinks, Knowledge Graph, Bases Prefab & FSRS-6 Study

**Status:** Active sprint plan (synthesized from InkStead audit).  
**Scope:** Unified `[[wikilinks]]` and ink-object links, Backlinks & Unlinked Mentions, auto-relinking on rename, deterministic Local Knowledge Graph, `prefabs/bases/` frontmatter views, and FSRS-6 spaced repetition.  
**Format Policy:** **No new file format.** Ink-object links and FSRS scheduling metadata are stored as optional, additive fields inside `.nfedit` (`manifest.json` / item `spec`); Markdown notes use standard `[[wikilinks]]` and YAML frontmatter.

---

## 1. Goal & Motivation

NoteComplete already has formula-aware in-note search (`apps/reader/search-index.js`), global Home search (`content-search.js`), and a UML cross-note index (`model-explorer.js`), but lacks **general note-to-note linking, backlinks, unlinked mentions, and a knowledge graph**. Bringing these over from InkStead connects Markdown notes, `.nfedit`/`.noteful` notebooks, and PDFs into a unified knowledge base while keeping everything local-first.

---

## 2. Workstreams & Concrete Design

### 2.1 Unified Link Parser & Auto-Relinker
- **`apps/reader/links/link-parser.js` (new):**
  - Parses `[[Target]]`, `[[Target|Alias]]`, `[[Target#Heading]]`, `[[Notebook.nfedit#page-5|Fig. 2]]`, `![[Embed]]`, relative `[text](path.md#anchor)`, and hierarchical `#tags/subtag` while skipping fenced code blocks and inline code spans.
- **`apps/reader/links/relink.js` (new):**
  - `rewriteLinksForRename(content, oldName, newName)`: rewrites affected links across the library on rename/move while preserving link style (wikilink vs. Markdown), aliases, `#page-N`/`#Heading` anchors, and code blocks.
- **Ink-Object Links in `.nfedit`:**
  - Additive optional `link?: string` field on `.nfedit` items/prefabs/sticky notes (stored in `manifest.json` item metadata, zero breaking change to older `.nfedit` readers). Clicking/tapping the link badge jumps directly to `#page-N` or the target note.

### 2.2 Backlinks & Unlinked Mentions Index (`apps/reader/links/link-index.js`)
- Stores extracted `{ sourceId, targetKey, rawTarget, anchor, alias, kind, page?, line? }` and `#tags` alongside NoteComplete's existing `notecomplete-library` IndexedDB search cache (`library.js`), updated incrementally on save/scan.
- **Backlinks Panel:** Lists all incoming links from both Markdown notes and `.nfedit` ink pages with context snippets / page numbers.
- **Unlinked Mentions:** Accent/case-folded scan over cached text for plain occurrences of the active note's title not already linked, with 1-click "Link" conversion.

### 2.3 Deterministic Local Knowledge Graph (`apps/reader/links/graph-layout.js`, `graph-panel.js`)
- Seeded deterministic force-directed layout (depth 1–3 from active note, capped at 300 nodes) so node positions stay stable across sessions.
- Filters: `.md`, `.nfedit`/`.noteful`, PDFs, `#tags`, and unresolved/ghost targets. Interactive pan, zoom, 1-hop neighbor highlight, and click-to-open.

### 2.4 Frontmatter Database Views as a Prefab (`prefabs/bases/`, Phase 2)
- Rather than adding a new `.base` format type, implement Obsidian-compatible **Table / Kanban / Card** views over Markdown YAML frontmatter as a **NoteComplete Prefab** (`prefabs/bases/`) embeddable in both Markdown notes (` ```base `) and `.nfedit` canvas pages.

### 2.5 FSRS-6 Spaced Repetition & Tape Occlusion (`apps/reader/study/fsrs.js`, `study.js`)
- Pure, dependency-free **FSRS-6** scheduler (`Again` / `Hard` / `Good` / `Easy`) computing optimal stability, difficulty, and retrievability intervals for NoteComplete's built-in flashcards (`study.js`), persisted cleanly in `.nfedit` study metadata.
- **Tape Occlusion Cards:** Convert existing tape strips on a handwritten page into interactive occlusion flashcards that reveal on tap.

---

## 3. Sprint Breakdown & Verification

| Sprint | Deliverables | Verification |
|---|---|---|
| **Sprint 3A** | `apps/reader/links/link-parser.js`, `relink.js`, `graph-layout.js`, and `apps/reader/study/fsrs.js` + full unit test suites (`*.test.mjs`) | `node --test apps/reader/links/*.test.mjs apps/reader/study/*.test.mjs` |
| **Sprint 3B** | `link-index.js` IndexedDB store; clickable `[[wikilinks]]` in `rich-text.js`/`text-view.js`; Backlinks & Unlinked Mentions panel; Local Graph modal | Unit tests + multi-note backlink & auto-relink smoke tests |
| **Sprint 3C** | Additive `.nfedit` item `link` badge UI; FSRS-6 wired into `study.js` + Tape Occlusion cards; `prefabs/bases/` | `.nfedit` round-trip tests + FSRS-6 scheduling tests |
