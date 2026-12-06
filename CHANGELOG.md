# Changelog

PDF Creator releases use tags `creator-v<version>`. PDF Engine releases use tags `v<version>` and are described in [engine/README.md](engine/README.md).

## PDF Creator 3.0.0

### New

- **Single-line blocks.** A layout block with `singleLine: true` keeps each written line on one line and shrinks it to fit its column, in the draft and in the PDF. The starter invoice uses it for the sender, recipient, invoice details and totals.
- **Offline single file.** `pdf-creator.html` contains the whole app, with jsPDF, AutoTable, the YAML parser, PDF.js and the fonts embedded. Open it from disk; it makes no network requests. It is published on GitHub Pages and attached to each release.
- **Footer** with a copyright notice, a link to the repository and an invitation to contribute.

### Improved

- The starter invoice gives the recipient, details and note the full page width and the sender and totals half, so long names stay readable.
- Number columns and their headings are right-aligned in the draft and the PDF. The PDF title is the file name. Amounts and headings in the draft no longer break in the middle of a word.
- A rejected download moves focus to the first invalid field or row (opening optional fields when needed) and marks it invalid until it is edited. Removing a row and paging the PDF preview keep keyboard focus. Errors stay on screen for 8 seconds.
- **Reset form** asks for confirmation.
- The draft frame is named "Draft preview" for screen readers, and new notifications are announced one at a time.

### Engine 3.2.0

- Bounded work for hostile PDFs (stream size, nested appearance forms) and a configurable MCP task timeout (`PDF_ENGINE_TASK_TIMEOUT_MS`).
- The starter template and single-line layout match PDF Creator. The engine invoice reference is produced by the PDF Creator app.

### For contributors

- [CONTRIBUTING.md](CONTRIBUTING.md) covers the app, the local package and the engine for people and AI agents.
- `node tests/update-function-map.mjs` keeps the function map in step with the source.
- Engine checks also run when the PDF Creator app or its templates change.
