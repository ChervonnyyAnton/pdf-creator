# Changelog

PDF Creator releases use tags `creator-v<version>`. PDF Engine releases use tags `v<version>` and are described in [engine/README.md](engine/README.md).

## PDF Creator 3.4.0

### New

- **Negative unit prices for credit notes (*Gutschrift*).** Net unit prices (`price`) accept negative values while quantities (`qty`) stay positive, with symmetric half-cent rounding, `-0` normalization, and validation of fractional cents and safe limits.
- **Manual invoice totals override.** Optional “Calculate totals automatically” checkbox exposes editable `Subtotal`, `VAT`, and `Grand total` fields pre-filled with the calculated amounts (clearing a field falls back to automatic calculation), plus `values.totals` in CLI and MCP.
- **Invoice currency selection and currency-free mode.** Added a **Currency** selector (`#invoiceCurrency` / `#field-invoice-currency`) listing two-decimal ISO currencies (with common currencies first) and a **No currency** option to omit currency symbols, alongside `table.currency: ""` / `null` in templates and `values.currency` in CLI and MCP.

### Engine 3.4.0

- Adds credit note negative unit prices, manual invoice totals (`values.totals`), and currency / no-currency (`values.currency` and `table.currency: ""` / `null`) support in the Node.js library, CLI, MCP, and `pdf-engine.html`, matching PDF Creator byte for byte.
- Reserves `#invoiceCurrency` alongside the manual total control IDs in `creatorPageIds`.

## PDF Creator 3.3.0

### New

- **Delivery note (Lieferschein) second page.** Optional toggle (“Add a delivery note (Lieferschein)”) appends a separate Austrian-style *Lieferschein* page listing positions and quantities while omitting prices, VAT, totals, and bank details, plus optional delivery-note number, delivery date, order reference, and handover note, and a recipient signature/stamp line. Supported identically (byte for byte) in the browser app, offline single file, CLI, MCP (`values.deliveryNote`), and PDF Engine.
- **Wider, resizable sidebar.** The desktop sidebar defaults to `460px` and can be resized between `300px` and `min(720px, 65vw)` via drag, keyboard (`ArrowLeft`/`ArrowRight`, `Shift`, `Home`/`End`), or double-click reset without storing preferences in `localStorage`.

### Engine 3.3.0

- Adds Austrian *Lieferschein* (`values.deliveryNote`) support in the Node.js library, offline/hosted web GUI (`pdf-engine.html`), CLI, and MCP (`pdf_generate` / `pdf_validate`), matching PDF Creator byte for byte.
- Reserves the new delivery-note control IDs and `#sidebarResizer` ID so template validation stays aligned with PDF Creator.

## PDF Creator 3.2.0

### New

- **Test signature style.** “Style” chooses *Clearly fake* (MUSTER banner and TEST mark, the default) or *Close to real*: the neutral PDF-AS layout without banner, logo or trust claim, for testing how document management systems and LLM classifiers handle signature blocks. Both use the same invalid test certificate and state that the signature has no legal effect. Values files and MCP accept `testSignature.style` (`sample` or `realistic`).

### Engine 3.2.2

- Reserves the ID of the new test signature style control.

## PDF Creator 3.1.0

### New

- **Test signature (fake, invalid).** “Add an invalid test signature” appends a signature page for test data. The visible block follows the Austrian PDF-AS signature block used by A-Trust PDF Sign and ID Austria (formerly Handy-Signatur). The PDF carries a PAdES `ETSI.CAdES.detached` signature made with a published test key and a self-signed `MUSTER Testsignatur – UNGÜLTIG` certificate, so validators report it as untrusted. The block states in German and English that the signature is fake, invalid and only for test data and testing. Values files and MCP accept `testSignature`. With the same signing time the browser app, the single file, the CLI and MCP produce the same bytes. PDF Engine does not add test signatures.
- The app now also loads pdf-lib and fontkit, the same versions as PDF Editor, to sign the PDF.

### Engine 3.2.1

- Reserves the IDs of the new test signature controls, so the engine and PDF Creator keep accepting and rejecting the same templates. The engine does not add test signatures.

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
- Downloads work on plain http as well: the file ID no longer needs `crypto.subtle`.
- Creator and PDF Engine agree everywhere: dates use the Gregorian calendar in every locale (Thai, Persian and others printed local calendar years before), file names avoid Windows device names, trailing dots and the 255-byte limit, and both reject duplicate choice values, unknown columns in starting rows and field IDs the page reserves.
- The draft frame is named "Draft preview" for screen readers, and new notifications are announced one at a time.

### Engine 3.2.0

- Bounded work for hostile PDFs (stream size, nested appearance forms) and a configurable MCP task timeout (`PDF_ENGINE_TASK_TIMEOUT_MS`).
- The starter template and single-line layout match PDF Creator. The engine invoice reference is produced by the PDF Creator app.
- `fillColor: "same"` fills a rectangle or ellipse with its outline color, as in PDF Editor.
- CI also checks that the PDF Creator CLI reproduces the engine invoice reference byte for byte.

### For contributors

- [CONTRIBUTING.md](CONTRIBUTING.md) covers the app, the local package and the engine for people and AI agents.
- `node tests/update-function-map.mjs` keeps the function map in step with the source.
- Engine checks also run when the PDF Creator app or its templates change.
