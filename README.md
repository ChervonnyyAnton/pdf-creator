# PDF Creator

PDF Creator generates PDFs in your browser from YAML or JSON templates. A template defines the form fields, document layout and optional tables. The starter shows an English form and generates an Austrian invoice with German captions.

1. Choose the starter or import your own through **Load template (YAML or JSON)**.
2. Select a template and fill in the form.
3. Choose **Open PDF preview** to inspect the actual PDF pages.
4. Save the document with **Download PDF**.

Templates and entered values stay in the current browser tab. Reloading clears them and restores the starter invoice. Save a copy of your template file so you can import it again.

[Austrian invoice in YAML](config.yaml) · [Austrian invoice in JSON](config.json) · [JSON schema](config-schema.json) · [Template guide](HOWTO.md)

Browser agents can follow the same workflow using the UI labels in the browser instructions or the runnable Playwright example. [Browser instructions](llms.txt) · [Agent example](agent/README.md)

## Same result everywhere

PDF Creator can be used in five ways: the web app on GitHub Pages, the offline single file, the local CLI, the MCP server for AI agents, and PDF Engine (local GUI, CLI, MCP and `pdf-engine.html`). Only the way you work with it differs. For the same template and values, every one of them produces the same PDF, byte for byte, and the tests check this on every change. One caveat: the browser app formats amounts and dates with the browser's own locale data, so a browser other than Chromium (which the CLI and MCP use) can word a rare locale differently.

## Offline single file

`pdf-creator.html` is the whole app in one file, with jsPDF, AutoTable, the YAML parser, PDF.js and the fonts embedded. Download it from the [latest PDF Creator release](https://github.com/ChervonnyyAnton/pdf-creator/releases) or from [GitHub Pages](https://chervonnyyanton.github.io/pdf-creator/pdf-creator.html), then open it from disk in any current browser. It makes no network requests. The combined creator and editor is also available as a single file, `pdf-engine.html`, from the PDF Engine releases.

## Local CLI and MCP

Create and validate PDFs from a terminal or a local MCP client. The package uses the same templates, form validation and rendering as the browser. After installing the package and Chromium, document generation works offline. [Installation, values files and OpenCode setup](local/README.md)

## Run the browser app locally

Install Node.js 24 and Python 3, then run these commands from the repository root.

```sh
npm ci --omit=optional
npm run serve
```

Open `http://127.0.0.1:4173/pdf-creator/`. To build the static site without starting a server, run `npm run build`. The output is in `.pages/pdf-creator/`.

Run `npm run lint` and `npm test` to check the browser app. Run `npm run test:package` to verify installation, the CLI and MCP over stdio. Run `npm run test:local` to compare local output with a browser export. The PDF comparison tests require Poppler. To run the three-browser matrix, install the Playwright browsers with `npx playwright install chromium firefox webkit`, then run `PDF_BROWSER_MATRIX=1 npm test`.

[Test evidence](docs/test-evidence.md) · [Specification](docs/specification.md)

## Contributing

People and AI agents are welcome to contribute. Open an issue for a bug or an idea, or send a pull request. The [contributing guide](CONTRIBUTING.md) explains the repository layout, setup, checks and review process. AI agents should also follow [AGENTS.md](AGENTS.md).
