# Reproduce tests and read the reports

The [application specification](specification.md) and [common requirements](common-requirements.md) define requirements and acceptance criteria. `tests/requirements-app.json` and `tests/requirements-common.json` match each ID to specific Playwright tests and, where needed, separate load or release evidence.

## Local verification

Use Node.js 24, Chromium, Firefox, and WebKit for Playwright, k6 1.3.0, and Poppler tools. Set up and run from the project root on Ubuntu:

```sh
npm ci --omit=optional
npx playwright install --with-deps chromium firefox webkit
sudo apt-get install -y poppler-utils
npm run lint
npm run build
PDF_BROWSER_MATRIX=1 PDF_CODE_COVERAGE=1 PDF_TEST_REPORT=reports/build-tests.json npm test
npm run perf
npm run verify:evidence
```

Playwright serves the static build under the project prefix. Istanbul instruments first-party code in responses to local Chromium. The GitHub Pages directory contains the original build code. The verifier creates a static list of functions with counters set to zero, then merges snapshots from passing tests.

- `reports/build-tests.json` records each scenario, browser engine, status, duration, and retry.
- `reports/function-coverage.json` records each definition's file, line, column, counter, and passing test names. `reports/istanbul-coverage.json` contains the source maps and Istanbul counters.
- `reports/requirements-build.json` records each requirement's status and linked checks. `pending-pages` means local verification passed and the published revision still needs verification.
- `reports/k6/result.json` and `reports/k6/performance.html` contain the 25-second HTML-serving profile and the threshold results.

Rerunning individual Playwright tests clears their output directory. For an independent run, use `--output` and pass the same directory to the verifier as `PDF_COVERAGE_DIR`. `npm run verify:evidence -- --coverage` checks the four code coverage metrics. It prints the coordinates of each uncovered statement, function, and branch outcome. Acceptance and deployment verification run separately.

## Published revision verification

GitHub Actions publishes the artifact after testing, k6 measurement, and verification of 100% function, line, statement, and branch coverage. After deployment, a separate job repeats the matrix against the deployed URL. Each browser project checks public HTML and asset integrity with SHA-256, then saves samples of downloaded and verified PDFs. The run makes the final artifacts available as `build-evidence`, `coverage-evidence`, and `public-pdf-samples`.

`reports/requirements-final.json` confirms local and release criteria. Verification fails if a declared requirement remains open or any of the four metrics is below 100%. The verifier checks the source maps and recalculates the result from the counters, including the public deployment stage. The browser matrix, accessibility rules, and control PDF corpus define the scope of the evidence.
