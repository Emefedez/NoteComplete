## What's new in 2.0.52

- **Large Markdown PDFs work again.** The desktop printer was loading the generated HTML as an oversized `data:` URL (Chromium's `ERR_INVALID_URL`). It now writes the HTML to a temporary local file and loads it with `file://`, so exporting `SOI_texto` and other big notes succeeds. The temp file is removed after printing.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
