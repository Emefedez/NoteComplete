## What's new in 2.0.53

- **Markdown → Word/ODT with LaTeX no longer breaks.** Formulas that start with a digit (`$1\;bit$`, `$1$`) were skipped by the formula finder, which shifted the pairing of every later `$` and made the text between two formulas become a picture; the converted document then showed pages of raw base64. Formulas now follow Pandoc's rule (so `$5 and $6` is still money). Also, `==highlights==` (including `=={green}$1$==`) no longer leave literal `==` in the Office document, and formula pictures are drawn at 3× for sharper output.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
