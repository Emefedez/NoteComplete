## What's new in 2.0.55

- **Ask AI (OpenCode) no longer loses files it makes.** A request that asked for a PDF ended with "returned no answer" and the file was deleted with the request's temporary folder. OpenCode may now write into `Documents/NoteComplete/AI files`, files made there are named in the answer, and a run that ends on a tool call still shows its last message instead of failing.

Detailed change history: [CHANGELOG.md](https://github.com/Emefedez/NoteComplete/blob/main/docs/CHANGELOG.md). Preview installers for Android, Linux (AppImage), macOS and Windows; `SHA256SUMS.txt` has the checksums. Not signed or notarized; see `docs/BUILDS.md`.
