## What's new in 2.0.48

- **Tab works in the Markdown notes editor again.** The Chinese IME no longer swallows Tab when its candidate list is empty or still loading, so Tab indents and Shift+Tab outdents as expected even with Chinese input enabled.
- **Markdown and notes can be exported to a styled PDF.** A new *Markdown + notes (PDF)* entry in the Export dialog prints the document and its notes together with all the app's styling: coloured highlights, underlines and coloured text, headings, code, tables, KaTeX maths, prefab figures and Chinese pinyin. It works for notes and for text/Markdown documents (where the PDF button was previously disabled).
- **LaTeX in Euro-Office.** Formulas are rasterised to PNGs before the Markdown is handed to Euro-Office, so they appear as rendered maths in the converted document instead of raw TeX. (They are pictures, not editable Office equations.)
- **Saving to cloud.** The Export dialog has a *Saving to cloud…* option: choose a connected cloud (Google Drive or Nextcloud/WebDAV), browse or create a folder, name the file and upload it. The destination can be remembered, and a *Use browser* button opens the provider's website in NoteComplete's internal browser for anything the API cannot do.
- **Selection caret and menus.** The preview typing indicator blinks, line numbers no longer steal margin space, the selection popup has Underline, and long right-click menus scroll instead of dismissing on wheel.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
