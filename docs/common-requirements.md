# Common requirements for PDF Creator and PDF Editor

The initial specification was recorded on November 26, 2026.

## Purpose and scope

Both projects are static browser applications for working with documents. Creator builds documents from a form and template. Editor opens a PDF and adds text and markup. Each application specification describes the inputs, processing, results, and errors for each component.

The test matrix covers Chromium, Firefox, and WebKit on Linux at desktop and narrow viewport widths measured in CSS pixels. Physical phones, browser controls embedded in specific operating systems, hardware printers, and PDF viewers outside the tested matrix require separate verification. PDF parsing and visual rendering qualify document output. Certification against an archive profile or validation of a digital signature requires separate testing.

## Common non-functional requirements

| ID | Property | Acceptance criterion | Evidence |
| --- | --- | --- | --- |
| QA-N01 | Isolated document processing | After a user enters or selects the control document, the browser produces output without uploading the document over HTTP. UI and library requests in the scenario use the same origin. Request bodies contain no control document data. | Intercept browser requests during creation and editing, including when opening an exported file. |
| QA-N02 | Static build portability | The page works from its project subdirectory over local HTTP and public HTTPS. The main file, executable code, fonts, and worker are part of the artifact and load from the correct relative paths. Tests and complete `node_modules` packages stay out of the artifact. | Verify artifact contents. Run Playwright against the local server and the published GitHub Pages site. |
| QA-N03 | Supported browsers and viewport sizes | The critical open or create, preview, and download flow passes in three browser engines. At 320 and 390 CSS pixels, controls are accessible without horizontal page scrolling. | Three Playwright projects and viewport size checks. |
| QA-N04 | Accessibility | The recorded states of the main form and open panels pass the selected axe WCAG A/AA rules in Chromium. Accessible names correspond to visible actions. The main flow works with the keyboard, including placement in Editor. Check contrast separately in Firefox if the scanner itself fails. | Axe and actual keyboard actions, including generation or download followed by result verification. |
| QA-N05 | Resilience to asset failures | When a required Creator font or the Editor worker is unavailable, the UI explains the failure. A retry after restoring the resource succeeds without losing current fields or selections. | Inject a reproducible request failure, then retry and verify the resulting PDF. |
| QA-N06 | Page loading | The local k6 scenario warms up, holds three concurrent users for 15 seconds, and returns HTTP 200. Response p95 stays below 1 s, response p99 below 2 s, error rate below 1%, and wait-time p95 below 1 s. | `npm run perf`, k6 thresholds, and saved results. These thresholds apply to the test profile. |
| QA-N07 | Release regression checks | GitHub Actions verifies the build before publishing. After publishing, critical scenarios use the deployed pages. Downloaded control PDFs are available as workflow artifacts. | Static YAML inspection, GitHub Actions results, and saved PDFs. |
| QA-N08 | Coverage traceability | Each requirement ID has a specific check. A passing test or automated check counts only when it verifies all the observable criteria for that ID. A skip or missing result leaves the requirement open. | A requirement report with scenarios and results, with reproducible programmatic calculation. |
| QA-N09 | First-party code coverage | List all first-party browser functions, method declarations, and anonymous callbacks by component and include them in the static denominator. Require 100% function, line, statement, and branch coverage. Each source counter must be nonzero. Third-party libraries and test code have separate provenance. | Istanbul counters derived from static analysis and collected from passing tests. A zero counter or map mismatch blocks release. |
| QA-N10 | Output integrity | Qualify the PDF by opening it after download. Check page number or count, text, and, where required, position, color, and preservation of original content. | Inspect with independent Poppler tools or reparse the PDF and compare rendered pixels. |

## How 100% is measured

1. Requirement coverage is the number of requirements whose criteria all pass, divided by the total number of requirements in the specification, including non-functional requirements.
2. Function coverage is the number of first-party functions with a nonzero counter, divided by the static count. Static counting includes functions the browser has yet to compile. It also includes all anonymous handlers and callbacks.
3. Istanbul measures lines, statements, and branches separately. Release requires 100% for each of the four metrics, with all entries included in the map. The verified matrix identifies browser engines, inputs, and reproduced failures.
