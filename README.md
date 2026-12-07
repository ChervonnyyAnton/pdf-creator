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

PDF Creator can be used in five ways: the web app on GitHub Pages, the offline single file, the local CLI, the MCP server for AI agents, and PDF Engine (local GUI, CLI, MCP and `pdf-engine.html`; it has no [test signature](#test-signature-fake-invalid)). Only the way you work with it differs. For the same template and values, every one of them produces the same PDF, byte for byte, and the tests check this on every change. One caveat: the browser app formats amounts and dates with the browser's own locale data, so a browser other than Chromium (which the CLI and MCP use) can word a rare locale differently.

## Test signature (fake, invalid)

For test data, PDF Creator can append a signature page with a **fake signature**. It looks like the Austrian PDF-AS signature block produced by [A-Trust PDF Sign](https://www.a-trust.at/pdfsign) with ID Austria (formerly Handy-Signatur): signer, UTC signing time, issuer, serial number, verification note and notice. The PDF also carries a real PAdES signature structure (`ETSI.CAdES.detached`), so signature panels and tools such as `pdfsig` can read it.

**The signature is invalid and has no legal effect.** It is made with a test key that is published in this repository, so anyone can produce it. Its certificate is self-signed and named `MUSTER Testsignatur – UNGÜLTIG`, so validators report it as untrusted. The block says so in German and English and uses a TEST mark instead of any official logo. It is not an electronic signature under eIDAS. Use it only to test software and workflows with test data. For a real signature, use [A-Trust PDF Sign](https://www.a-trust.at/pdfsign) or the [signature services of oesterreich.gv.at](https://www.oesterreich.gv.at/de/landingpages/pdf_signatur_services), and verify signatures at [signaturpruefung.gv.at](https://www.signaturpruefung.gv.at).

Choose the **Style**. *Clearly fake* draws a MUSTER banner and a TEST mark. *Close to real* draws the neutral PDF-AS layout, without a banner, logo or trust claim, to test how document management systems and LLM classifiers handle signature blocks. Both styles use the same invalid test certificate and say that the signature has no legal effect (“Testsignatur ohne Rechtswirkung”). Never use either style to deceive anyone.

Turn on “Add an invalid test signature”, enter a signer and, optionally, a signing time such as `2026-12-07T10:15:00Z`; empty means now. In a values file, use `testSignature: { signer: "Max Mustermann", signedAt: "2026-12-07T10:15:00Z", style: "realistic" }`; `style` defaults to `sample`. The browser app, the single file, the CLI and MCP produce the same bytes for the same signing time. PDF Engine does not add test signatures.

## Delivery note (Lieferschein)

PDF Creator can append an Austrian-style delivery note (*Lieferschein*) as a second page without prices, VAT, totals, or bank details, showing positions, quantities, and a recipient signature/stamp line.

Turn on **Add a delivery note (Lieferschein)** and fill in any optional fields (**Delivery note no.**, **Delivery date**, **Order reference**, **Handover note**). In YAML/JSON values files and MCP, use `deliveryNote` with `number`, `date`, `orderRef`, and `note` (for example, `deliveryNote: { number: "LS-2026-001", date: "2026-03-17", orderRef: "Bestellung 4711" }`). The browser app, the offline single file, the CLI, MCP, and PDF Engine produce the same PDF bytes.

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
