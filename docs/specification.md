# PDF Creator

PDF Creator builds PDFs from local YAML and JSON configurations. The static application is available under `/pdf-creator/`. The Austrian invoice is the only template available at startup. Configurations and form data stay in the memory of the current tab.

[YAML example](../config.yaml) · [JSON example](../config.json) · [Schema](../config-schema.json) · [Function map](function-map.md)

## Functional requirements

| ID | Observable result | Verification |
|---|---|---|
| C-F01 | One Austrian invoice is available at startup. The form and draft remain available if the PDF library fails. | Open a fresh tab, verify the template list, then repeat with jsPDF unavailable. |
| C-F02 | Importing YAML or JSON adds a template to the list. Duplicate names receive a numeric suffix. The most recently selected upload remains active when reads complete out of order. | Add several files, including duplicate names. Delay the first read until the second completes. |
| C-F03 | An invalid configuration shows a message and leaves the previously selected template usable. Reloading clears uploaded templates and form values. | Exercise failure and recovery, reload after entering data, and repeat with the Storage API unavailable. |
| C-F04 | The schema defines a name, fields, conditions, and three areas in `layout`. Invalid declarations are detected before they take effect. A column group contains one to three cells. | Check an empty name, duplicate IDs, an unknown field and condition, four columns, an unsupported type, and non-finite YAML numbers. |
| C-F05 | Configuration determines field types and group order. Required fields appear immediately, and optional fields can be expanded. Table rows and custom name/value pairs are supported. | Create templates with different field types and verify independent states and labels. |
| C-F06 | Each template retains its draft, toggle states, and rows within the tab. Reset restores the selected template's defaults. | Enter different data in two templates, switch between them, and reset one. |
| C-F07 | Conditions show blocks when a toggle is on or a field is filled. A hidden table allows export without rows. A visible table or totals block validates rows. | Hide the table and download, show it and verify the empty-row message, then enter a row and retry. |
| C-F08 | A table can contain arbitrary fields or calculate an invoice. Quantities use the configured precision. Unit prices use two decimal places. Import and export reject quantities or prices whose precision cannot be preserved. VAT is explicit and rounded per line. A selector without a row rate or configured default starts blank. Document dates and invoice amounts can use the configured locale and currency. | Export a general table and invoices with a quantity of 0.001, an explicit zero VAT rate and a US dollar total. Verify precision on import and manual entry, arithmetic limits and rejection of fractional-cent prices or blank VAT. |
| C-F09 | The starter invoice places the sender in the right half, the recipient and details in the left half, services and the note across the full width, and totals in the right half. Quantity, unit price and line total columns are right-aligned in the draft and the PDF. The top disclaimer and author block have independent toggles. Blocks marked `singleLine` keep each written line, including long invoice numbers, on one line in the draft and the PDF and shrink text to fit its column instead of wrapping or overflowing. | Inspect coordinates in the PDF, turn off both toggles, and verify bank details and the PDF link annotation URI. Enter a long invoice number and verify that it stays on one line. |
| C-F10 | The draft updates after edits. A rejected download focuses the first invalid field or row control and marks a field `aria-invalid` until it is edited. Errors stay visible for 8 s. Reset form asks for confirmation. The exact preview and a download requested while the preview is building use the same PDF bytes. Editing the draft cancels an outdated preview and any queued download from that preview. | Navigate between pages and compare raster output. Download during a delayed build and compare bytes. Make an edit while rendering or after a rendering failure. |
| C-F11 | Document areas contain nested sections and columns. `null` reserves an empty cell. A short footer sits at the bottom of the last page. A long footer flows after the body. | Check independent x/y coordinates, section and row breaks, columns of different lengths, and physical footer placement. |
| C-F12 | Download produces a readable PDF with a safe file name, Unicode text in an embedded font, and a configurable link. Missing fonts and physically narrow layouts show clear errors. | Use an independent tool to extract text, margins, coordinates, and URI. Simulate a resource failure and verify a successful retry. |
| C-F13 | Users and agents can upload, select, enter data, open the PDF, navigate pages, and download through named controls and the keyboard. The app announces success, errors, and page numbers. | Complete the flow using the roles and names in `llms.txt`. Check the accessibility tree at phone width. |

## Non-functional requirements

| ID | Observable result | Verification |
|---|---|---|
| C-N01 | Processing stays local. Configurations and data stay off the network and out of browser storage. | Observe requests, replace the Storage API, and reload. |
| C-N02 | HTML escapes user and configuration text. The HTML draft opens in an iframe with scripting disabled. | Enter tags, quotes, and brace substitutions, then compare the draft and extracted PDF. |
| C-N03 | The form, page layout, and controls support keyboard use and narrow viewports. Zoom has its own scrolling area. | Check widths of 320 and 390 CSS pixels, Tab order, labels, and axe results. |
| C-N04 | The same scenarios pass in Chromium, Firefox, and WebKit. | Run the browser matrix and inspect the exports with Poppler. |
| C-N05 | Users can retry after a font or worker fails. Delayed errors preserve the current draft. | Inject the failure, remove it, and retry. |
| C-N06 | The static build includes the page, schema, both examples, agent guide, and required local dependencies. It also includes `pdf-creator.html`, a single file that embeds every script, font and example and works from disk without network access. | Verify the file manifest and SHA-256 digests over HTTP. Open the single file from disk with all HTTP requests blocked, import a YAML template, open the PDF preview and download. |
| C-N07 | Serving the main page meets the existing k6 scenario thresholds. | Run the local check with three concurrent users. |
| C-N08 | The published files match the verified artifact. | Run smoke checks against GitHub Pages after deployment. |
| C-N09 | The way a document is made never changes the result. The browser app on GitHub Pages, the offline single file, the local CLI and the MCP server run the same code, and PDF Engine (GUI, CLI, MCP and `pdf-engine.html`) reproduces it. For the same template and values they produce byte-identical PDFs: the file ID is the SHA-256 of the resolved layout and the creation date is fixed at 2000-01-01. | Download the same input from the served app and the single file and compare bytes. `tests/local.test.mjs` compares CLI output with `engine/tests/fixtures/v3.0.0/invoice.pdf`, and `engine/tests/parity.mjs` requires the engine to reproduce that file byte for byte. |

[Scenario matrix](../tests/requirements-app.json) · [Common requirements](common-requirements.md) · [Release verification](validation-and-verification.md)
