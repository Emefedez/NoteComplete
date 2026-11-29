## What's new in 2.0.51

- **Large Markdown PDFs work again.** The desktop printer was loading the generated HTML as a `data:` URL, which Chromium rejects once a note carries inlined fonts, a big SVG prefab and the embedded source. It now uses `setContent` instead, so exporting `SOI_texto` and other large notes no longer fails with `ERR_INVALID_URL`.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
