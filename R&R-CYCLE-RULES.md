# PDF Creator review, remediation, validation, and verification

- Cycle ID RR-PDF-CREATOR-001
- Source `index.html`
- Examples `config.yaml` and `config.json`
- Configuration contract `config-schema.json`
- Build artifact `.pages/pdf-creator/`

[Requirements](docs/specification.md) · [Review and remediation](docs/review-and-remediation.md) · [Validation and verification](docs/validation-and-verification.md)

## 1. Verification gates

### VG-01. Static GitHub Pages build

| Check | Expected | Verification |
|---|---|---|
| Static output | The page, pinned browser assets, schema, examples, and agent guide are in the artifact. | Run `npm run build` and compare the release manifest. |
| HTML | A document type, head, and body are present. | Run `npm run lint`. |
| CSS | The page includes its styles. | Inspect the local HTML artifact. |
| Asset paths | Browser assets use project-relative URLs. | Run Playwright against the build under `/pdf-creator/`. |

### VG-02. Configuration-driven architecture

| Check | Expected | Verification |
|---|---|---|
| Starter | The application embeds the Austrian invoice. | Compare the built-in configuration with the example files. |
| Import | The file chooser accepts YAML and JSON. | Upload both formats and check that each appears in the selector. |
| Session lifetime | Configurations and draft values stay in tab memory. | Check for Storage API access and reload. |
| Validation | Invalid files leave the selected template usable. | Upload an invalid file, then correct it and retry. |
| Dynamic UI | Layout, fields, toggles, and rows come from configuration. | Compare forms and PDFs generated from different configurations. |

### VG-03. Starter and imported templates

| Check | Expected | Verification |
|---|---|---|
| Startup list | Only the Austrian invoice appears at startup. | Open a fresh tab. |
| Imported report | A YAML file can define a report. | Import a report and inspect its fields and PDF. |
| Imported general document | A JSON file can define a different layout. | Import a general document and inspect its fields and PDF. |
| Independent drafts | Switching templates restores each template's state. | Edit two templates and alternate between them. |

### VG-04. Required, optional, and custom fields

| Check | Expected | Verification |
|---|---|---|
| Required fields | Fields marked with `required: true` are enforced. | Attempt export with a missing required value. |
| Optional fields | Optional fields expand and collapse. | Use the disclosure button and check field state after switching templates. |
| Custom pairs | A configured section can add and remove name/value pairs. | Add a pair, verify its export, and remove it. |
| Field types | Text, textarea, number, date, select, email, and telephone fields are rendered as configured. | Exercise fields and their native constraints. |
| Field validation | Configured regular expressions apply. | Verify an invalid input and a successful correction. |

### VG-05. Conditional content

| Check | Expected | Verification |
|---|---|---|
| Disclaimer toggle | The starter disclaimer can be switched independently of the author block. | Exercise both toggles in draft and PDF. |
| Conditional presentation | Fields and toggles control which blocks are visible. | Inspect independently configured conditions. |
| Conditional tables | A hidden table allows export without rows. A visible table requires valid rows. | Exercise both states and retry with a valid row. |

### VG-06. Preview

| Check | Expected | Verification |
|---|---|---|
| Live draft | The draft updates on edit. | Change a field and verify the corresponding content. |
| Exact preview | The exact preview uses the same bytes as the download. | Render the downloaded PDF independently and compare pixels. |
| Page geometry | The selected paper size and orientation are used. | Check page dimensions with `pdfinfo`. |

### VG-07. PDF generation

| Check | Expected | Verification |
|---|---|---|
| Local libraries | jsPDF, AutoTable, and preview dependencies are available as local assets. | Check browser requests. |
| PDF creation | The exporter uses current document data. | Compare fields, table rows, and totals with the downloaded document. |
| Download | The browser downloads a readable PDF with a safe file name. | Open the result with an independent PDF parser. |
| Layout | Page size, margins, columns, and the footer follow the configuration. | Inspect extracted text and PDF geometry. |

### VG-08. Error handling

| Check | Expected | Verification |
|---|---|---|
| Handler protection | The `safe()` wrapper catches errors from synchronous and asynchronous actions. | Simulate handler errors. |
| Global errors | The application handles window errors and unhandled rejections. | Check the registered listeners and observable output. |
| Notifications | A clear toast appears for a user-facing error. | Exercise failed import and export. |
| Recovery | Users can retry after a transient resource failure. | Block a required asset, restore it, and verify a valid download. |

### VG-09. Debug mode

| Check | Expected | Verification |
|---|---|---|
| Debug toggle | The header button opens the panel. | Activate it and inspect `#debugPanel`. |
| URL parameter | `?debug=true` enables diagnostics on load. | Open the URL and inspect the panel. |
| Diagnostics | `logDebug()` writes to the panel and console when enabled. | Perform an action and inspect both outputs. |

### VG-10. Accessibility

| Check | Expected | Verification |
|---|---|---|
| Accessible names | Interactive controls have labels that describe their actions. | Check the accessibility tree. |
| Skip link | The skip link moves focus to the main area. | Activate it with the keyboard. |
| Visible focus | Keyboard focus has a visible indicator. | Tab through the controls. |
| Roles and status | The form and preview regions are identifiable, and the app announces page and error status. | Inspect roles and live regions. |
| Narrow viewport | Controls remain reachable at small widths. | Check 320 and 390 CSS pixels. |

## 2. Manual validation scenarios

Record the result of each scenario against the tested revision. Use the same documents to compare the live draft, exact preview, and downloaded PDF.

| ID | Scenario | Expected result |
|---|---|---|
| VS-01 | Open the starter invoice, enter required and optional details, add services, then download. | The preview and PDF show the invoice details, service rows, VAT, total, and configured disclaimer. |
| VS-02 | Import a YAML report, fill its title and body, then generate a PDF. | The selector lists the report, its form matches the configuration, and the PDF shows the entered content. |
| VS-03 | Import a JSON document with its own layout, then preview and download. | The layout, fields, and page geometry match the configuration. |
| VS-04 | Add a configured custom field, fill it, export, and remove it. | A filled pair appears in the PDF, then disappears after removal. |
| VS-05 | Import two files, including a duplicate name, then reload. | Each entry has a distinct selectable name. Reload restores the starter-only list. |
| VS-06 | Toggle the invoice disclaimer and author block separately. | Each toggle changes its own block in the draft and PDF. |
| VS-07 | Try an invalid import, leave a required field empty, and simulate missing jsPDF or a font. | Errors are announced, and a valid retry succeeds after correction or recovery. |
| VS-08 | Use the Debug button and open a URL with `?debug=true`. | The panel shows log entries, and the corresponding messages appear in the console. |
| VS-09 | Edit two templates and reset one. | Reset restores the active template's defaults and preserves the other template's draft. |
| VS-10 | Reach the file chooser, form, preview, paging, and download with the keyboard on desktop and a narrow viewport. | Tab order is logical, focus is visible, accessible names identify actions, and the download succeeds. |

## 3. Release evidence

Follow the acceptance and evidence checks in the [validation and verification rules](docs/validation-and-verification.md). Record the baseline, checked requirements, commands, results, open issues, and artifact paths in the cycle report. The [test evidence guide](docs/test-evidence.md) explains how to reproduce the reports.

## 4. Cycle log

| Cycle | Date | Checks | Issues | Status |
|---|---|---|---|---|
| 001 | Pending | Pending | Pending | Pending |
