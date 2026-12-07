# PDF Creator CLI and MCP

PDF Creator accepts the same YAML and JSON templates in the terminal, through MCP and in the browser. The local package starts a private headless Chromium session for each document. Its temporary server binds to loopback and serves the bundled browser app. Template files and form values stay on your machine, and only the requested PDF is written to your output path.

## Install

Use Node.js 22 or later on a [platform supported by Playwright Chromium](https://playwright.dev/docs/intro#system-requirements). The initial Linux verification used Chromium on x64. Installing the npm package and browser requires network access. Rendering and validation then work offline.

```sh
npm install -g https://github.com/ChervonnyyAnton/pdf-creator/releases/download/creator-v3.3.0/pdf-creator-local-3.3.0.tgz
pdf-creator install-browser
```

[Release download](https://github.com/ChervonnyyAnton/pdf-creator/releases/tag/creator-v3.3.0)

If you are working from a source checkout, build the release archive and install it from the repository root.

```sh
npm ci --omit=optional
npm pack
npm install -g ./pdf-creator-local-3.3.0.tgz
pdf-creator install-browser
```

On Linux, run `pdf-creator install-browser --with-deps` if Chromium needs system libraries. This calls the package’s pinned Playwright installer and can require administrator privileges. To use an existing compatible Chromium installation, set `CHROMIUM_PATH` to its executable. If you use `PLAYWRIGHT_BROWSERS_PATH` for installation, pass the same variable to your CLI or MCP process. [Playwright browser dependencies](https://playwright.dev/docs/browsers#install-system-dependencies)

## Generate a PDF

```sh
pdf-creator create --output invoice.pdf
pdf-creator example > template.yaml
pdf-creator schema > template-schema.json
pdf-creator validate --template template.yaml --values values.yaml
pdf-creator create --template template.yaml --values values.yaml --output document.pdf
```

The starter invoice is used when you omit `--template`. Use `pdf-creator example --format json` for JSON. If the output path already exists, choose another filename. `validate` renders the PDF to check the template and all active values and reports the suggested filename. `create` writes to the path you supply and prints its absolute path on success. Add `--json` to either command for a single JSON result with `filename` and, for `create`, `outputPath`. Errors use stderr and a nonzero exit code.

[Template guide](../HOWTO.md) · [Certificate template](../agent/certificate.yaml) · [Certificate values](../agent/values.json)

## Provide form values

Use an optional YAML or JSON file to supply the same values you would enter in the browser. The keys under `fields`, `toggles` and each row are IDs from the template. The keys under `customFields` are the IDs of form sections that accept extra fields.

```yaml
fields:
  invNumber: "2026-001"
  reference: "00152020260240000001"
  note: null
toggles:
  disclaimer: false
  copyright: false
rows:
  - desc: "Consulting"
    qty: "2"
    unit: "h"
    price: "90.50"
    vat: "20"
```

- Omitted form fields and toggles retain their template defaults. Use an empty string or `null` to clear text.
- Use ISO dates such as `"2026-09-10"` and the option’s `value` for select fields.
- Quote numbers and identifiers to retain leading zeroes and exact decimal digits. The values file rejects numeric tokens that cannot be represented precisely. Inline MCP values require strings or `null`.
- Supplying `rows` replaces starting table rows. Omit it to keep those rows. Use `rows: []` to remove them when permitted by the template. Negative unit prices (`price`) are allowed on invoice templates for credit notes (*Gutschrift*), while `qty` must stay positive.
- In a template with invoice totals, supplying `totals: {subtotal: "-100.00", tax: "-20.00", total: "-120.00"}` turns off **Calculate totals automatically** and overrides the specified summary totals (omitted properties fall back to the calculated values).
- In an invoice template, supplying `currency: "USD"` overrides the invoice currency, while `currency: ""` or `currency: null` formats amounts without a currency symbol.
- In a template that accepts custom fields for a section called `details`, add them with `customFields: {details: [{name: "Project code", value: "A-10"}]}`.
- `testSignature: {signer: "Max Mustermann", signedAt: "2026-12-07T10:15:00Z", style: "sample"}` appends a **fake, invalid** signature page: a block in the layout of the Austrian PDF-AS signature block and a PAdES signature made with a published test key. It is for test data only and has no legal effect; see [Test signature](../README.md#test-signature-fake-invalid). Without `signedAt` the signature uses the current time. `style` is `sample` (MUSTER banner, the default) or `realistic` (the neutral layout for classifier tests, still marked as a test without legal effect). The same values give the same bytes as the browser.
- `deliveryNote: {number: "LS-2026-001", date: "2026-12-08", address: "Lieferstraße 3, 4020 Linz", remark: "Teillieferung"}` appends an Austrian-style **Lieferschein** page after the main document (and before any `testSignature` page), omitting prices, VAT, totals, and bank details. Omitted `number` defaults to `LS-<invNumber>` (or `LS-001`), and omitted `date` defaults to the invoice date or today.

## Connect an MCP client

The command `pdf-creator mcp` starts a standard local MCP server over stdio. Configure any stdio-capable MCP client to launch `pdf-creator` with the argument `mcp`. For clients that use an `mcpServers` configuration, specify `"command": "pdf-creator"` and `"args": ["mcp"]`. Use absolute paths in tool requests to avoid dependency on the client's working directory. The server reads and writes local files with the permissions of the process that launches it.

For example, OpenCode uses this entry in `opencode.json`.

```json
{
  "mcp": {
    "pdf-creator": {
      "type": "local",
      "command": ["pdf-creator", "mcp"],
      "enabled": true
    }
  }
}
```

| Tool | Purpose |
| --- | --- |
| `pdf_creator_example` | Read the starter template. Set `format` to `"json"` or `"yaml"`. |
| `pdf_creator_schema` | Read the template schema. |
| `pdf_creator_validate` | Check the selected template and supplied form values by rendering a PDF. |
| `pdf_creator_create` | Render to a new local file at `outputPath`. |

For validation and creation, pass an optional `templatePath` and either `valuesPath` or inline `values`. Both values inputs can be omitted to use the template’s defaults.
