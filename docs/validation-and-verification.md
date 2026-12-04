# PDF Creator validation and verification rules

## Validation

1. Before editing, list the affected `C-Fxx`, `C-Nxx`, and `QA-Nxx` IDs. Identify the inputs, action, observable result, and failure conditions. Check the scenarios against `tests/requirements-app.json` and `tests/requirements-common.json`.
2. Verify behavior through observable results. Download PDFs with Playwright and inspect them using Poppler, pdf-lib, or PDF.js. Compare pages, text, metadata, bytes, geometry, or raster output according to the requirement.
3. For a failure scenario, verify failure, absence of side effects, and a successful retry. Signal asynchronous completion from the test, then inspect the result after the handler finishes.
4. For HTML and asset changes, check keyboard access, narrow viewports, accessibility, network requests, and loading from the project prefix. Record versions and conditions for the browser and external file matrix.

| Change | Observable result |
|---|---|
| Templates and configuration | The starter invoice and independent YAML and JSON documents work. Drafts stay within one tab, reload clears them, and a retry succeeds after an invalid import. |
| Arithmetic | Verify totals independently in cents, VAT rates, and line ordering. Check overflow and the position of an invalid row separately. |
| Rendering and export | Check text, fonts, page count and size, coordinates, banners, and wrapped table rows in the downloaded PDF. Inspect output from `pdftotext`, `pdfinfo`, and `pdftoppm`. |
| Accessibility and privacy | Complete a download with the keyboard. Verify visible focus, a narrow viewport, and requests to documented static assets without form data. |

## Verification

The standard environment uses Node.js 24, dependencies from the lockfile, Chromium, Firefox, and WebKit from Playwright, Poppler, and k6 1.3.0. The local test URL is `http://127.0.0.1:4173/pdf-creator/`.

```sh
npm ci --omit=optional
npx playwright install --with-deps chromium firefox webkit
npm run lint
npm run build
PDF_BROWSER_MATRIX=1 PDF_CODE_COVERAGE=1 PDF_TEST_REPORT=reports/build-tests.json npm test
npm run perf
npm run verify:evidence
```

- For an intermediate check, start with the affected file or scenario through `npm test -- …`. Use a separate `--output` directory and `PDF_TEST_REPORT` to preserve evidence from the full run.
- `npm run verify:evidence -- --coverage` uses fresh results from instrumented Chromium. It requires 100% coverage of functions, lines, statements, and branches, matching source maps, and zero Istanbul exclusions. The full matrix provides evidence for behavior and requirements.
- For documentation-only changes, check links, file names, commands, and consistency with project rules. For changes to app code, tests, build configuration, dependencies, or CI, complete the full verification before declaring release readiness.
- `pending-pages` means verification against the published revision is pending. After deployment, CI runs the actual URL, verifies the SHA-256 manifest, saves control PDFs, and runs `npm run verify:evidence -- --pages`. A successful full Pages job confirms publication. [Test evidence guide](test-evidence.md)

## Evidence to hand off

Record the revision, requirement IDs, commands and exit codes, pass/fail/skip counts, retries, and all four coverage percentages. Include verifiable output or paths to `reports/build-tests.json`, `reports/istanbul-coverage.json`, and `reports/requirements-build.json`. For Pages, include the run link, `requirements-final.json`, and saved PDFs. For any skipped verification, give the reason and name the result that remains unverified.
