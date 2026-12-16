# `.nfedit` and `.notecomp`: why both

NoteComplete saves a note in two formats of its own. This page records why both exist, what each loses, and the decision taken (November 2026, version 1.1.6).

## What each holds

| | `.nfedit` (project) | `.notecomp` (package) |
| --- | --- | --- |
| Layout | A tar archive since version 13 (one JSON file before; [spec](../spec/nfedit-v1.md)) | A tar archive ([layout](../spec/nfedit-v1.md#notecomp-archives)) |
| The note | The **original file, untouched** (Base64), plus every edit as a list | The note **flattened** into one Noteful file by the native writer |
| Undo and redo | Kept, including redo after reopening | Not kept: the note reopens as it was saved |
| Drawn shapes | Keep their corners, so they resize as shapes later | Become outlines (filled ones become highlighter bands) |
| Locks on ink | Kept | Locked ink is unlocked (Noteful ink has no lock field) |
| Markdown notes | Kept (`markdown`) | Kept (`notes.md`) |
| Text of handwriting (written or recognized) | Kept | Kept |
| Recordings added in NoteComplete | **Not kept** (they stay on the device) | Kept (`audio/`) |
| Opens elsewhere | NoteComplete only | Any tar tool; `note.noteful` opens in Noteful |
| Size | Original × 1.33 (Base64) plus the edits (File → Delete history compacts them) | About the size of the note, plus audio |

## The assessment

- `.nfedit` is the only format that never re-encodes the original. Every other save goes through the native Noteful writer ([its limits](../spec/nfedit-v1.md#native-export)).
- `.notecomp` is the one to share and keep everyday notes in: one file, with notes, recordings and handwriting text, readable by other tools.
- Neither replaces the other today. A user who wants their undo history, or wants a copy that cannot be harmed by a writer bug, needs `.nfedit`; a user who wants one file with everything needs `.notecomp`.

### Merging them was considered

Carrying the edit history inside `.notecomp` (the original note plus `edits.json` next to the flattened `note.noteful`) would make one file both lossless and shareable. It would also roughly double the size of notes with large PDFs, because the original and the flattened note would both be stored, unless the archive layout changed to keep only one of them.

## Decision

**Update (1.1.11):** new notes are created as `.nfedit` (or `.noteful`); `.notecomp` and Noteful + Markdown are exports, and `.notepart` is no longer offered (it was written like `.notecomp`). Both keep opening. The New document dialog and File → Export have a **?** that explains the formats.

`.nfedit` stays as it is: offered by **File → Save project**, opened everywhere, and unchanged in format. `.notecomp` remains the everyday format. This page should be revisited if the native writer is verified against Noteful, since that removes the main reason a lossless copy is needed.

## Other files NoteComplete opens

These are read, never written back over.

| File | Opens as |
| --- | --- |
| `.goodnotes`, `.ntb`, `.rnote`, `.sdocx`, `.xopp`, `.mobix`, `.pmobix`, `.inkj` | An editable NoteComplete note (saved as `.nfedit` with the original file kept untouched as `origin`) |
| PDF, PNG, JPEG, WebP, GIF, BMP, AVIF, ICO | A new note with the file as its pages, to write on |
| `.html`, `.htm` | The page itself, in its own view |
| `.md`, `.txt` and other text (source code, `.json`, `.log`, `.rst`, `.adoc`, `.org`, `.rmd`, `.qmd`…) | A text document: Markdown formatted, other text as written; **Edit** saves it back |
| `.docx`, `.docm`, `.dotx`, `.doc` (Word), `.odt`, `.fodt` (OpenDocument text), `.rtf` (Rich Text) | Markdown: headings, paragraphs, lists, tables, links, bold, italic, footnotes and pictures (kept as files in a `<name>_files` folder beside the saved copy, and linked from it; pictures a browser cannot show, such as EMF, are named only). `.docx` uses mammoth with a built-in pure-JS OOXML fallback; legacy `.doc` reads OLE2 WordDocument piece tables directly (as well as RTF/HTML-disguised `.doc`) |
| `.xlsx`, `.xlsm`, `.xlsb`, `.xls` (Excel), `.ods`, `.fods` (OpenDocument spreadsheet) | Markdown: a `##` heading per sheet and its cells as a table, as formatted in the file (dates, decimals). Formulas show their last result. Up to 1000 rows and 50 columns a sheet, with a note when a sheet is cut |
| `.pptx`, `.pptm`, `.ppt` (PowerPoint), `.odp` (OpenDocument presentation) | Markdown: one `## Slide N` section per slide with titles, bullet/numbered lists, tables, embedded pictures (`<name>_files`) and speaker notes |
| `.epub` (EPUB e-book) | Markdown: title, author, chapters in reading order and embedded pictures (`<name>_files`) |
| `.ipynb` (Jupyter notebook) | Markdown: Markdown cells, fenced code cells with kernel language, text outputs and embedded plot images (`<name>_files`) |
| `.csv`, `.tsv` | Markdown: one table, the first row as its header. Quoted fields may hold commas, quotes and line breaks; `;` is used when the first line has more of them than commas |
| `.mp3`, `.m4a`, `.wav`, `.ogg`, `.oga`, `.opus`, `.flac`, `.aac`, `.weba` | Plays in the top global audio bar without closing your current note |
| `.mp4`, `.m4v`, `.webm`, `.mkv`, `.mov`, `.avi`, `.ogv` | Opens in your computer's default media player (or a browser tab on the web) |

The converted files behave like an opened `.md` file (Find, study tools, MD on or off, **File → New from Markdown…** starts from them), and can be edited as Markdown (**Edit**). **Save** never writes over the original: it writes a `.md` copy beside it (a taken name becomes `Name (2).md`; a document kept from Drive goes to the downloads folder), with the pictures in `<name>_files` (never over different files there: a taken folder becomes `<name> (2)_files`, and the links follow). The next Save in the same session updates that copy. In a browser, **Save** downloads the `.md`, or a `.zip` of the `.md` and its pictures folder when there are pictures. `.odt` and CSV are read by the app itself; `.docx` goes through [mammoth](https://github.com/mwilliamson/mammoth.js) (BSD-2-Clause) and `.xlsx`/`.ods` through [SheetJS](https://sheetjs.com) Community Edition (Apache-2.0). Both are fetched the first time such a file is opened, then kept for offline use.


## Pictures in Markdown and text documents

**Pictures inside notes.** An iPad note's pictures may be JPEG, PNG, HEIC/HEIF (an iPhone's camera), AVIF, WebP or GIF. JPEG, PNG, WebP, GIF and AVIF show as they are. HEIC shows as it is in Safari (iPad, iPhone); in Chrome, Edge and the desktop app, which cannot read it, it is decoded on the device by [libheif](https://github.com/strukturag/libheif) ([libheif-js](https://github.com/catdad-experiments/libheif-js), LGPL-3.0), fetched the first time a note has such a photo, then kept for offline use. Until then, or if it cannot be decoded, a labelled box shows where the photo is. A picture in any other format is a labelled box instead of an error.

`![alt](Tema_files/image1.png)` in a `.md` file shows the picture. In the desktop app it is read from beside the file (the document's folder and subfolders, or any subfolder of an opened folder; PNG, JPEG, GIF, WebP, BMP and SVG up to 25 MB; a link that leaves that folder, or follows a symbolic link out of it, is refused). `https://` and `data:image/` pictures show anywhere; a picture that cannot be found shows its description in a dashed box. In the browser, pictures beside a file cannot be read, so open a converted `.docx`/`.odt` (their pictures come with them) or use the desktop app.

**Update (1.2.28):** `.nfedit` version 13 is a tar archive like `.notecomp` (`manifest.json` first, then `note.noteful`, the recordings and, for an imported notebook such as `.goodnotes`, `.ntb`, `.rnote`, `.sdocx`, `.xopp`, `.mobix`/`.pmobix`, or `.inkj`, the original file as `origin`). It stores the note as bytes instead of Base64 (a quarter smaller), and older JSON projects keep opening. See [the version 13 archive](../spec/nfedit-v1.md#version-13-archive).
