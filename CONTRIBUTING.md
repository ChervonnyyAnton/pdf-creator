# Contributing to PDF Creator and PDF Engine

Contributions from people and AI agents are welcome: bug reports, ideas, templates, documentation and pull requests. This guide applies to both. AI agents should also read [AGENTS.md](AGENTS.md), and [engine/AGENTS.md](engine/AGENTS.md) for work in `engine/`.

## Ways to help

- **Report a bug.** Open an issue with the steps, the expected and actual result, the browser or command, and the template or values file if you can share it. For a layout problem, attach the PDF or a screenshot. Don't share confidential documents.
- **Suggest a feature.** Open an issue that describes the document you want to produce or the edit you want to make and why the current tools don't cover it.
- **Send a pull request.** Small, focused changes are easiest to review. For a larger change, open an issue first so the approach can be agreed.

## Repository map

This repository holds three products that share templates and rendering rules.

| Path | What it is |
|---|---|
| `index.html` | **PDF Creator**, the browser app published at `/pdf-creator/`. Code, styles and the built-in starter template (`DEFAULT_DOCUMENT`) are in this one file. |
| `build.mjs` | Builds the static site in `.pages/pdf-creator/` and the offline single file `pdf-creator.html`, which embeds every library and font. |
| `config.json`, `config.yaml`, `config-schema.json` | The starter invoice in JSON and YAML and the template JSON Schema. |
| `local/` | The `pdf-creator` CLI and MCP package. It drives `index.html` in headless Chromium, so its PDFs match the browser. |
| `engine/` | **PDF Engine**: one library (`engine/src/`) for template-based creation and PDF editing, used by its web UI (`engine/web/`, published at `/pdf-creator/engine/`), CLI (`engine/bin/pdf-engine.mjs`) and MCP server (`engine/bin/mcp.mjs`). `engine/api/` and `engine/supabase/` hold the optional hosted template catalog. |
| `tests/` | Playwright tests for the browser app, requirement registries and the evidence and coverage tools. `engine/tests/` holds the engine's Node tests. |
| `docs/` | Specification, function map, review and verification rules. |
| `HOWTO.md`, `llms.txt`, `agent/` | Template guide, browser-agent instructions and a Playwright example. |

`index.html` and `engine/src/` both implement template validation and layout. A template or layout change usually has to be made in both places, with tests on both sides.

## Set up

You need Node.js 24 (22 or later for the packages), Python 3 and Poppler (`pdftotext`, `pdftoppm`).

```sh
npm ci --omit=optional
npx playwright install chromium        # add firefox webkit for the full matrix
npm run serve                          # http://127.0.0.1:4173/pdf-creator/
(cd engine && npm ci)
```

## Make a change

1. Branch from `main`.
2. Find the requirement IDs your change affects (`C-Fxx`, `C-Nxx`, `QA-Nxx`) in the [specification](docs/specification.md) and the [common requirements](docs/common-requirements.md).
3. Write or update a test first. Browser behavior is tested through the real UI with Playwright; add the test title to `tests/requirements-app.json` under its requirement. Engine behavior is tested with `node --test` in `engine/tests/`.
4. Make the smallest change that fully solves the problem. Keep the browser app, the CLI and MCP, and the engine's three entry points consistent.
5. Update the documentation and contracts that describe the behavior: the specification, `HOWTO.md`, `engine/HOWTO.md`, `llms.txt`, the schemas and the starter templates, as relevant.
6. If you added, removed or moved functions in `index.html`, run `node tests/update-function-map.mjs`. It updates the coordinates in [docs/function-map.md](docs/function-map.md) and prints any definition that needs a new row.

## Checks

Browser app, run from the repository root:

```sh
npm run lint
PDF_CODE_COVERAGE=1 PDF_TEST_REPORT=reports/build-tests.json npm test
npm run verify:evidence -- --coverage
npm run test:local       # local CLI output matches a browser export
npm run test:package     # installed CLI and MCP over stdio
```

First-party browser code must keep 100% Istanbul coverage of functions, lines, statements and branches. Coverage exclusion comments are not allowed.

Engine, run from `engine/`:

```sh
npm test                 # library, CLI and MCP
npm run build && npm run test:web   # web UI, needs Playwright browsers
npm run test:parity
```

The [test evidence guide](docs/test-evidence.md) describes the full release verification, including the three-browser matrix and k6.

## Pull requests

- Describe what changed and why, the requirement IDs, and how you verified it.
- Keep generated files (`.pages/`, `engine/dist/`, `reports/`, `*.tgz`) out of commits.
- CI runs lint, the browser tests with coverage, k6, the installed package on Linux, macOS and Windows, and the engine checks. A merge to `main` deploys GitHub Pages and re-tests the public site.

## Releases

Maintainers bump the version, merge to `main`, then run the release workflows:

- **Local package** with **publish** enabled releases the `pdf-creator` CLI and MCP (`package.json` version) and `pdf-creator.html` under the tag `creator-v<version>`.
- **Publish unified PDF Engine** releases the engine package and the standalone `pdf-engine.html` (`engine/package.json` version) under the tag `v<version>`.

## Notes for AI agents

- Start with [AGENTS.md](AGENTS.md). Report the revision, the checked requirements, the observed results and open issues.
- Use the UI labels in [llms.txt](llms.txt) to drive the app, and the commands above to verify. All commands are non-interactive.
- If the Playwright Chromium build is missing, set `CHROMIUM_PATH` to an installed Chromium executable instead of downloading another build.
- Never weaken a test, skip a requirement or add a coverage exclusion to get a green run. Say what you could not verify.
