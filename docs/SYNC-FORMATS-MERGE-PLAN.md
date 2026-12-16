# Plan: Zero-Server Sync, `.nfedit` 3-Way Merge & Full Format Interop

**Status:** Active sprint plan (synthesized from InkStead and MobiXournal audits).  
**Scope:** Zero-server Cloud Mailbox delta sync over existing cloud providers, lazy per-page SHA-256 3-way merge for `.nfedit`, and native importers for **all** note formats used by MobiXournal and InkStead.  
**Format Policy:** **`.nfedit` remains NoteComplete's single native project format.** External formats are imported cleanly into `.nfedit` (mapping living elements to NoteComplete prefabs where applicable) and exported with digest-verified round-trip metadata where helpful.

---

## 1. Goal & Motivation

NoteComplete already leads in format breadth (`.noteful`, `.goodnotes`, `.ntb`, `.rnote`, `.sdocx`, Apple Notes, PDF, Office/ODF, Markdown) and already ships OAuth/WebDAV clients for Google Drive, Dropbox, and Nextcloud/WebDAV (`drive-client.js`, `dropbox-client.js`, `chunked-note.js`). This plan completes the loop:
1. **Import all remaining formats** used by MobiXournal and InkStead (`.mobix`/`.pmobix`, `.xopp`, InkStead `.ink`/`.inkj`, OneNote `.one`/`.onepkg`, Evernote `.enex`).
2. **Eliminate sync conflicts** via lazy per-page SHA-256 3-way merge for `.nfedit` and append-only encrypted Cloud Mailbox sync over existing cloud storage — with zero server to host and zero accounts to create.

---

## 2. Workstreams & Concrete Design

### 2.1 Full Format Interop (`crates/noteful-import/` & `apps/reader/`)
All imported notebooks open directly as standard NoteComplete projects (saving losslessly to `.nfedit`):

| Format | Source App | Container & Structure | Import Mapping into NoteComplete / `.nfedit` |
|---|---|---|---|
| **`.mobix` / `.pmobix`** | MobiXournal | ZIP: `manifest.json`, `canvas.json`, `pages/page-N.json`, content-addressed `assets/` (PDFs, images, Opus/WAV) | Pages, strokes (pressure + `dtMs` audio timing), layers, PDF backgrounds, audio, bookmarks → native `.nfedit` items; living plots/tables/math/circuits → NoteComplete prefabs (`prefabs/graph`, tables, Math Text Boxes, `prefabs/circuit`). Enforce safety caps (entry count, zip-bomb ratio, JSON depth). |
| **`.xopp`** | Xournal++ / MobiXournal | Gzipped XML (`ORIGINAL`) or self-contained ZIP (`ZIPPED`) + optional `<!-- mobix:meta {...} -->` | Strokes, highlighters, text, LaTeX, layers, PDF/image backgrounds, audio → `.nfedit`. Verify `mobix:meta` SHA-256 digests to revive living plots/tables/math when unedited. |
| **`.ink/` & `.inkj`** | InkStead | Directory/ZIP: `book.json`, `p-<ULID>.inkj` JSON pages, `assets/`, `audio/`, plus `*.pdf.ink/` sidecars | Strokes, shapes, text, `type: "graph"` → `prefabs/graph`, object `link` fields → `.nfedit` item `link`, audio recordings → `.nfedit` audio, sidecar PDF ink overlaid onto matching PDF. |
| **`.one` / `.onepkg`** | OneNote (via InkStead) | MS-ONE binary / CAB archive | Sections, pages, ink strokes, text blocks, embedded images → `.nfedit` / Markdown. |
| **`.enex`** | Evernote (via InkStead) | XML export with ENML content & base64 `<resource>` attachments | Notes → Markdown + extracted attachments (images/PDFs/audio) with preserved `#tags` and timestamps. |

- **Digest-Verified Export Bridge (from MobiXournal):** When flattening NoteComplete prefabs to `.xopp` or `.noteful`, optionally embed a SHA-256-verified metadata claim so re-importing revives editable prefabs *only* if the strokes were not modified externally.

### 2.2 Lazy Per-Page SHA-256 3-Way Merge for `.nfedit` (`crates/noteful-core/src/merge.rs`)
- **Additive `.nfedit` manifest field:** Optional `page_digests: BTreeMap<String, String>` (SHA-256 per stable page slot) in `manifest.json` — fully backward-compatible with existing `.nfedit` archives.
- **3-Way Merge (`merge_nfedit(base, local, remote)`):**
  - Pages whose digest changed on only one side are adopted verbatim without inflating or re-parsing.
  - Pages edited concurrently on both sides merge at the **edit/item ID** level: non-conflicting additions (strokes, shapes, prefabs, text boxes) from both devices are unioned; concurrent edits to the same item use deterministic timestamp/LWW resolution with a conflict report.
  - Markdown side notes merge via line-level 3-way merge.
- Immediately protects users syncing `.nfedit` files via Syncthing, Nextcloud, iCloud Drive, or Google Drive from losing edits to "conflicted copy" files.

### 2.3 Zero-Server Cloud Mailbox Sync (`apps/reader/sync/mailbox.js`)
- Reuses NoteComplete's existing `drive-client.js`, `dropbox-client.js`, and `WebDavCloudClient` (`chunked-note.js`).
- **Append-Only Encrypted Delta Logs:**
  - Each device writes only to its own sequence stream: `<NoteComplete-Sync>/log/<device-id>/<seq>.bin`.
  - Envelope format: `NCM1` magic + header (device ID, seq, note ID, timestamp) + WebCrypto **AES-GCM-256** encrypted delta payload (key derived from shared library secret paired via QR or 6-word passphrase).
  - Because no two devices ever overwrite the same remote file, **cloud sync conflicts are impossible**.
  - Periodic compacted snapshots keep cold-start fast; optional LAN mDNS/WebSocket peer sync reuses the exact same envelope format.

---

## 3. Sprint Breakdown & Verification

| Sprint | Deliverables | Verification |
|---|---|---|
| **Sprint 4A** | `crates/noteful-import` `.xopp` + `.mobix` + `.inkj` parsers & fixtures + Rust unit tests; `crates/noteful-core/src/merge.rs` (3-way page-digest + item-level merge) + Rust tests | `cargo test -p noteful-core -p noteful-import` |
| **Sprint 4B** | Wire `.xopp`, `.mobix`/`.pmobix`, `.inkj`, and `.enex` importers into `noteful-import-wasm` & `apps/reader/`; `apps/reader/sync/mailbox.js` (WebCrypto envelope codec + append-only sync state machine) + tests | `cargo test`, `node --test apps/reader/sync/*.test.mjs`, fixture open/save round-trip |
| **Sprint 4C** | OneNote `.one`/`.onepkg` importer (`onenote_parser` / `cab` in `noteful-import`); Cloud Mailbox UI wired to Drive/Dropbox/WebDAV + QR/6-word pairing | End-to-end 2-device simulated mailbox sync tests + `.one`/`.enex` fixture tests |
