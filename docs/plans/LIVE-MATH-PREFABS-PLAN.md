# Plan: Live Math & Modular STEM Prefabs

**Status:** Active sprint plan (synthesized from InkStead and MobiXournal audits).  
**Scope:** Spreadsheet-like Live Math, interactive function-plot sliders & calculus overlays, new opt-in STEM prefabs, KaTeX/Mermaid render caching, and Phase 2 offline handwritten math OCR.  
**Format Policy:** **No new file format.** Every living STEM element is implemented as a **NoteComplete Prefab** (`apps/reader/prefabs/<id>/`) whose `spec` is stored natively inside `.nfedit` (and fenced blocks in `.md` / Euro-Office), staying 100% portable and backward-compatible.

---

## 1. Goal & Motivation

NoteComplete's prefab architecture (`apps/reader/prefab-registry.js`, `prefab-host.js`, `docs/PREFAB-MODULES.md`) is uniquely suited to absorb the best living STEM elements from InkStead and MobiXournal *without* inventing a new file format or bloating core `.noteful` parsing:
- **Live Math Sheets** → `prefabs/live-math/` (plus page-wide evaluation across Math Text Boxes and `live-math` Markdown blocks).
- **Interactive Function Plots with Parameter Sliders & Calculus Overlays** → upgrade existing `prefabs/graph/` + `apps/reader/graph.js`.
- **Circuit Schematics with Magnetic Pins** → opt-in prefab pack `prefabs/circuit/` (matching `prefabs/uml/` and `prefabs/r-math/`).
- **Parametric Geometry & Bézier Splines** → opt-in prefab `prefabs/geometry/` (live vertices, angle/length badges).

---

## 2. Workstreams & Concrete Design

### 2.1 Live Math Dependency-Graph Engine (`apps/reader/math/live-math.js`)
Builds on NoteComplete's existing AST CAS (`apps/reader/math/cas.js`):
- **Statement classification:**
  - `name = expr` → binds page/sheet variable (`S = 1600`, `\alpha = 0.05`).
  - `expr =` → evaluates in scope and formats result (+ clean exact fraction when applicable).
  - `name = expr =` → binds `name` AND displays evaluated value inline.
  - `lhs = rhs` (solve mode) → exact linear/quadratic solver (interpolation-based) with numeric bracket-and-bisect + Newton fallback for transcendental equations.
- **Topological Dependency Graph:**
  - Extracts free variables per line and evaluates in dependency order (definitions can appear anywhere on the page).
  - Clean non-throwing states: `ok`, `missing` (`?` + missing names), `cycle` (`Loop`), `undefined` (`Undefined`).
  - **Reactive Diffing (`diffLiveMath(prev, next)`):** Returns changed output IDs so UI flashes updated answers and shows *"S changed — 3 answers updated"*.
- **Storage in `.nfedit`:** Evaluated answers are recomputed deterministically and never baked into strokes.

### 2.2 Live Math Prefab & UI Integration
- **`prefabs/live-math/` (new prefab module):** Drop a reactive multi-line calculation sheet directly onto any `.nfedit` page or Markdown note; stores `{ kind: "live-math", lines: [...], angleMode: "rad"|"deg" }` in the prefab `spec` inside `.nfedit`.
- **Math Mode Bar (`apps/reader/math/math-bar.js`) & Page Math Text Boxes (`apps/reader/math-boxes.js`):** Evaluates Math Text Boxes on the active page in `(y, x)` reading order and renders subtle `= <result>` badges on boxes ending in `=`.
- **Markdown (`apps/reader/text-view.js`, `rich-text.js`):** Supports ` ```live-math ` fenced blocks.

### 2.3 Function Plot Parameter Sliders & Calculus Overlays
- **Target files:** `apps/reader/math/plot-analysis.js` (new), `apps/reader/math-eval.js`, `apps/reader/graph.js`, `apps/reader/prefabs/graph/`
- **Auto-Detected Parameters (`extractPlotParams`):** Free identifiers (excluding `x`/`t`/`theta`, built-ins, `pi`/`e`) automatically register as `{ name, value, min, max, step }` in the graph prefab `spec`.
- **Live Slider Strip:** Selecting a parameterized graph displays compact sliders that re-render the SVG curves live at 60 fps and coalesce into one undo step on release.
- **Calculus Overlays (`plot-analysis.js`):** Roots (bracket + bisect), local extrema (central-difference derivative), curve intersections, and shaded definite integrals (`[a, b]` with Adaptive Simpson area readout).

### 2.4 KaTeX & Mermaid Content-Hash Render Cache (`apps/reader/render-cache.js`)
- Bounded LRU memory + IndexedDB cache keyed by content hash (max 5,000 entries / 16 MB) so math-heavy Markdown, Live Math sheets, and Mermaid prefabs open instantaneously.

### 2.5 Opt-In STEM Prefab Packs (Phase 2)
- **`prefabs/circuit/`:** Resistors, capacitors, inductors, sources, diodes, transistors, op-amps, and logic gates with auto-rotated labels and magnetic pin snapping (`PinMagnet`), stored as a standard `.nfedit` prefab `spec`.
- **`prefabs/geometry/`:** Parametric polygons & conics with live draggable vertices and optional side-length / interior-angle badges.
- **Offline Handwritten Math OCR (`apps/reader/math/math-ocr.js`):** Opt-in downloadable `pix2text-mfr` 1.5 ONNX (~120 MB, MIT) running via `@huggingface/transformers` / `onnxruntime-web` worker (already in `apps/reader/package.json`), feeding Lasso/Grab directly into Math Text Boxes and Live Math.

---

## 3. Sprint Breakdown & Verification

| Sprint | Deliverables | Verification |
|---|---|---|
| **Sprint 1A (Now)** | `apps/reader/math/live-math.js` + `live-math.test.mjs`; `apps/reader/math/plot-analysis.js` + `plot-analysis.test.mjs`; `apps/reader/render-cache.js` + `render-cache.test.mjs` | `node --test apps/reader/math/*.test.mjs apps/reader/render-cache.test.mjs` |
| **Sprint 1B** | `prefabs/live-math/` prefab module; Live Math badges in `math-boxes.js` & `math-bar.js`; live parameter sliders & shaded integrals in `graph.js`; wire `render-cache.js` into `rich-text.js` | Unit tests + browser smoke check |
| **Sprint 1C (Phase 2)** | `prefabs/circuit/` & `prefabs/geometry/` packs; opt-in `pix2text-mfr` ONNX worker | Prefab render/spec round-trip tests + fixture math crop tests |
