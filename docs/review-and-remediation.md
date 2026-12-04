# PDF Creator review and remediation rules

## Review

1. Establish the scope and baseline revision. Inspect the diff, callers, inputs, and observable results. Find the requirement IDs in the specification and their scenarios in the test registries. [Function map](function-map.md) · [Specification](specification.md)
2. Prioritize incorrect results, data loss, network disclosure, loading failures, and export regressions. Exercise the normal path, boundaries, dependency failures, and retries.
3. For each finding, include `file:line`, the requirement ID, reproduction conditions, expected and actual results, impact, and evidence. Mark findings as hypotheses while reproduction is pending.
4. Prioritize by impact. P0 covers data loss, document disclosure, or app unavailability for most users. P1 covers a broken main flow or an inaccurate PDF. P2 covers a reproducible defect in a limited flow. P3 covers a concrete maintenance improvement. Sort findings by priority. For review-only requests, return the findings and evidence.

## Review checks for PDF Creator

- Check the starter invoice and import two different YAML and JSON documents. Follow the template selection and the state of fields, rows, toggles, and pairs in tab memory. Compare preview and export.
- Check cent rounding, VAT grouping, zero rates, quantity and unit-price validation, overflow, and the position of the first invalid row.
- Inspect page format and margins, disclaimer placement, columns and footer, text and table row wrapping, column labels, and Unicode legibility in the downloaded PDF.
- Exercise failure of jsPDF, font loading, or FileReader, an unavailable Storage API, and an incomplete browser event. After a failure, verify a clear message and a working retry.
- Trace configuration changes through validation, form generation, field collection, preview, and PDF output. Recheck defaults when optional settings are absent.

## Remediation

1. Capture each reproducible defect in a test through a normal entry point or reachable dependency boundary. Save the baseline outcome and confirm the test fails for the expected reason.
2. Fix the cause at the boundary that serves existing callers. Preserve compatibility with existing configurations and files. Reproduce relevant partial failures, retries, or concurrent actions.
3. For an unreachable branch, first verify the invariant through callers, the validator, or the pinned dependency contract. When removing a redundant branch, explain the reason and the change to the Istanbul denominator. Test failures at the boundary that accepts the input.
4. Inject failures by replacing the network, clock, File API, or library call in the test. Exercise the full handler. Use an explicit signal or promise to observe asynchronous completion, then verify the app state and the PDF.
5. Update the specification, function map, and requirement registry when a contract or definition location changes. Keep meaningful test assertions. Coverage exclusion comments and changes to raw counters are prohibited.

After remediation, verify the scenario, run the related regressions, and follow the [Validation & Verification Rules](validation-and-verification.md). Link each fix to a check and list remaining findings.
