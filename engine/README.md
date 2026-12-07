# PDF Engine

PDF Engine creates documents from YAML or JSON templates and edits existing PDFs. It provides a browser workspace, a Node.js library, a command line and a standard MCP server over stdio.

- **Create** opens with an Austrian invoice. Import your own template, fill in its fields and download the result.
- **Edit** opens a source PDF so you can add text or marks, rotate pages and control the page disclaimer.
- **PDF preview** renders the PDF bytes the workspace downloads for the current form or edits.

For the same template and values, the engine's GUI, CLI, MCP server and `pdf-engine.html` produce the same PDF as the PDF Creator web app, its offline single file and its CLI, byte for byte. `tests/parity.mjs` checks this against a reference made by the PDF Creator app.

[Template and editing guide](HOWTO.md) · [Automation and MCP](agent/README.md) · [Hosting guide](docs/hosting.md)

## Browser workspace

Run `pdf-engine gui` after installing the npm package, or open the release file `pdf-engine.html` directly in your browser. The file includes the application, fonts and PDF viewer. It works offline and can be copied to another device. Use `pdf-engine gui --path` to locate the packaged HTML on a headless machine. [Releases](https://github.com/ChervonnyyAnton/pdf-creator/releases)

To build the workspace from a checkout, use Node.js 22 or later.

```sh
npm ci
npm run build -- offline
```

Open `dist/offline/index.html` in a browser. Choose **Load template** in **Create** or **Choose PDF** in **Edit**.

PDFs, entered values and edits stay on your device. Imported templates and form drafts stay in the current page session. The same HTML detects a compatible same-origin catalog backend when served over HTTP or HTTPS. If available, it offers **Private templates** through Supabase. Signing in lets you explicitly save template configurations, including their defaults, and load them in another session. [Vercel and Supabase setup](docs/hosting.md)

## Command line

Build and install an npm archive from this checkout.

```sh
npm ci
npm pack
npm install --global ./local-pdf-engine-3.4.0.tgz
pdf-engine --version
pdf-engine gui
```

Each PDF Engine release (tag `v<version>`) also provides `local-pdf-engine-<version>.tgz`. Install it with `npm install --global` and the release download URL or a local path. After installation, the CLI runs offline with Node.js. [Releases](https://github.com/ChervonnyyAnton/pdf-creator/releases)

```sh
pdf-engine generate --output invoice.pdf
pdf-engine inspect invoice.pdf
pdf-engine edit invoice.pdf invoice-copy.pdf --disclaimer off
pdf-engine example template > template.yaml
pdf-engine schema template > template-schema.json
pdf-engine validate --template template.yaml
```

Write generated and edited PDFs to a fresh `.pdf` path in an existing directory. Work commands print JSON. The example command emits YAML by default and supports `--format json`. Run `pdf-engine --help` for options.

## Node.js library and MCP

Use `generatePdf({ template, values })`, `inspectPdf(bytes)`, and `editPdf({ input, operations, config, disclaimer })` from `local-pdf-engine`. Generation returns a suggested `filename` and PDF `bytes`. Editing returns PDF bytes and metadata including page count and whether signatures were removed.

```js
import { readFile, writeFile } from 'node:fs/promises';
import { generatePdf, parseTemplate, parseValues } from 'local-pdf-engine';

const template = parseTemplate(await readFile('agent/certificate.yaml', 'utf8'), 'yaml');
const values = parseValues(await readFile('agent/values.json', 'utf8'), 'json');
const { bytes } = generatePdf({ template, values });
await writeFile('attendance.pdf', bytes, { flag: 'wx' });
```

Generation gives the same PDF bytes for the same engine version and effective document inputs. If a date field defaults to `today`, provide an explicit date value to reproduce the result later. When editing, reuse the same original PDF bytes, ordered operation list and settings to reproduce a result.

Run `pdf-engine mcp` to connect a stdio-capable client. The tools expose generation, validation, inspection, editing, schemas and examples. [Example MCP configuration and tool inputs](agent/README.md)

The CLI and MCP server run each PDF task in a worker that stops after 120 seconds and 2 GiB of heap. Set `PDF_ENGINE_TASK_TIMEOUT_MS` for a different time limit. Text inputs (templates, values, plans and settings) are limited to 8 MiB, and PDFs to 50 MiB.

## Verify a checkout

```sh
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:web
```

With Poppler installed, run the extended local release checks.

```sh
npm run test:parity
node --test tests/creator-e2e.mjs tests/transport-e2e.mjs
```

The transport check can use a separately installed package and a specific HTML file via
`PDF_E2E_CLI` and `PDF_E2E_HTML`. Use a fresh directory for `PDF_E2E_OUTPUT` to retain the PDFs and checksum evidence.
