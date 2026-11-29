## What's new in 2.0.49

- **Much faster zooming.** Zoom steps no longer force a layout of every sheet, and keyboard/button zoom now uses the same lightweight scale-then-commit path as pinch/wheel. A burst of steps becomes one page render. A new **Re-render PDF pages on zoom** setting (View ▸ Display quality… and the Setup wizard) is off by default: the existing page image is scaled and only the visible part is sharpened. Turn it on for maximum sharpness at the cost of speed.
- **Markdown tables made easy.** Choosing **Table** from the Markdown editor's Insert prefab menu now offers a choice: insert the plain GFM Markdown table template as before, or open the full table editor and insert the table as an editable figure. Normal Markdown tables are unchanged.
- **A dropdown on Markdown prefabs.** Prefab pills in the Markdown editor now have a `⋯` button that opens the same Edit / Copy Markdown / Delete menu as right-click, without adding anything to the Markdown text or moving the caret.
- **`num` → `nº` in math adaptation.** *Adapt math* and *Adapt block* now turn loose `num`, `Num`, `núm` (and case variants) into `nº`, so you no longer need an `º` key. Whole words only: `numPages`, `num_i`, `número` and `\num{}` are left alone.
- **PDF maths fixed.** The styled Markdown PDF now embeds the KaTeX fonts and uses KaTeX's HTML layout, so constructs such as `\overset{\text{desde HEX}}{\Rightarrow}` keep the label above the arrow.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
