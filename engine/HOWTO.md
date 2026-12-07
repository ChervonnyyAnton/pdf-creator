# Templates and edit plans

## Create a document

Start with the included Austrian invoice or the attendance certificate. In the browser, choose **Create**, select **Load template** and open the YAML or JSON file. Fill the fields under **Selected template**, choose **Update preview**, then **Download PDF**. [Starter invoice](src/templates/starter.json) · [Certificate](agent/certificate.yaml) · [Template schema](src/templates/schema.json)

```yaml
schemaVersion: 1
name: Certificate of attendance
filename: Attendance-{{person}}
fields:
  - { id: person, label: Name, type: text, required: true }
  - { id: date, label: Date, type: date, default: today }
toggles:
  showDate: { label: Show date, checked: true }
layout:
  header:
    - { text: Certificate of attendance, style: heading }
  body:
    - '{{person}} attended the course.'
    - columns:
        - null
        - { text: 'Date: {{date}}', when: showDate, align: center }
        - null
  footer:
    - { text: Course administration, style: small }
```

Use one or more blocks in each layout region, or `[]` for an empty region. Each `columns` block takes one to three columns ordered left to right. Use `null` to leave a slot empty, and a `sections` block to stack more content inside a column. Write conditions as `when: checkboxId` or `when: fieldId` to show content only when the checkbox is checked or the field has a value.

| Area | Available settings |
| --- | --- |
| Form | Top-level `fields` or grouped `sections`. Field types are `text`, `textarea`, `number`, `date`, `select`, `email`, `phone` and `tel`. |
| Fields | `id`, `label`, `type`, `default`, `required`, `placeholder`, `validation` and numeric `min`, `max`, `step`. Select options have a `label` and a unique `value`. |
| Text | Use `{{fieldId}}` in text and filenames. Set `style` to `heading`, `label`, `small` or `notice`. Use `align` and optional HTTP(S) `link`. Set `singleLine: true` on a block to keep each written line of it and its child blocks on one line; wide text shrinks to fit instead of wrapping. |
| Tables | Define editable `table.columns` and optional starting `table.rows`. Each starting row maps column IDs to strings, numbers, or `null` to use the column default. Use `heading` for a PDF column caption distinct from the form label. Place `{ table: true }` in the layout. |
| Invoices | Set `table.invoice: true`, define `desc`, `qty`, `unit`, `price` and `vat`, then place `{ totals: true }` where the summary should appear. Use `table.currency` for a two-decimal ISO currency. |
| Extra fields | Set `customFields.enabled: true`. Optionally restrict `sectionIds` or set `maxFields`, then place `{ customFields: true }` in the layout. |
| Page | Set `page.size`, `page.orientation`, `margin` in millimeters, and `locale` for dates and amounts. |

Set `locale` to a language, optional script and optional region such as `de-AT`, `en-US`, `fr-CH` or `az-Latn-AZ`. The engine uses pinned formatting data and a Gregorian calendar across browser, CLI and MCP. Unsupported regional variants fall back to their language. Use a locale tag without calendar or numbering extensions.

Use the template schema as a reference and `validate` to check a complete document, including its values, page layout and font coverage.

```sh
pdf-engine schema template > template-schema.json
pdf-engine example template --format yaml > invoice-template.yaml
pdf-engine validate --template agent/certificate.yaml --values agent/values.json
pdf-engine generate --template agent/certificate.yaml --values agent/values.json --output certificate.pdf
```

## Supply values through a file

Keys in `fields`, `toggles` and each row refer to IDs in the template. Omit a field or toggle to accept its default. For select controls, provide the option's `value`. Use `YYYY-MM-DD` dates, strings for amounts and identifiers, and booleans for toggles. Supply `null` to clear a field. Numeric literals that lose precision are rejected. Quote IDs such as `"0009007199254740993"` to preserve their digits.

```yaml
fields:
  invNumber: "2026-001"
  invDate: "2026-10-24"
toggles:
  disclaimer: false
rows:
  - desc: "Consulting"
    qty: "2"
    unit: "h"
    price: "90.50"
    vat: "20"
```

An explicit `rows` list replaces the template's starting rows. Add a `customFields` mapping keyed by a section ID when the template enables extra fields in that section. For example, `customFields: {details: [{name: "Project code", value: "A-10"}]}`.

## Edit a PDF

Choose **Edit** and **Choose PDF** in the browser. Use **Page tools** to place text, highlights, underlines, rectangles, ellipses or arrows. **Enter position by percentage** provides a keyboard path for placement. Choose **Rotate 90°**, **Undo**, or **Page disclaimer** as needed, then inspect the preview before downloading.

For a rectangle or ellipse, enable **Fill shape** and choose a **Fill color** before placing it. The **Color** control sets the outline.

A CLI edit plan is an ordered YAML or JSON list. Page numbers start at 1. Coordinates are fractions between 0 and 1 from the visible page's upper-left after previous rotations.

```yaml
- type: text
  page: 1
  at: [0.12, 0.85]
  text: Reviewed
  color: "#222a44"
- type: rectangle
  page: 1
  from: [0.10, 0.82]
  to: [0.32, 0.92]
  fillColor: "#e5ecff"
- type: rotate
  page: 1
  degrees: 90
```

In CLI and MCP edit plans, omit `fillColor` for an outline-only rectangle or ellipse.

```sh
pdf-engine inspect source.pdf
pdf-engine edit source.pdf edited.pdf --operations edits.yaml --disclaimer off
pdf-engine example editor --format yaml > editor-settings.yaml
pdf-engine schema editor > editor-settings.schema.json
```

Use **Load settings** in the browser or pass `--config` in the CLI for versioned editor settings. The example command emits `schemaVersion: 1`. The `undo` operation reverses the most recent staged change, including rotation. Use `--disclaimer on`, `off` or `default` to select the overlay behavior. If an edit would invalidate digital signatures, obtain the owner's consent before passing `--allow-remove-signatures`. The output is always a separate file.

For creation values (`--values` or MCP `values`), you can optionally pass negative `price` row values for credit notes (*Gutschrift*, keeping `qty` positive), set `currency: "USD"` or `currency: ""` / `null` (for no currency symbol), set `totals: { subtotal, tax, total }` to override automatically calculated invoice summary totals, and include `deliveryNote: { number, date, address, remark }` to append an Austrian **Lieferschein** page without prices, VAT, or payment details after the generated document.

[Agent workflows and tool schemas](agent/README.md)
