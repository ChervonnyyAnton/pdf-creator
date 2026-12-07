# Create a PDF template

Start with the [example invoice](config.yaml) or copy the example below. Save it as `attendance-certificate.yaml` and upload it through **Load template (YAML or JSON)**. JSON uses the same structure.

Quote reference numbers and other identifiers that must retain their exact digits. For example, use `"9007199254740993"` as the field default in YAML or JSON.

```yaml
name: Certificate of attendance
filename: Attendance-{{person}}
fields:
  - { id: person, label: Name, type: text, required: true }
  - { id: course, label: Course, type: text, required: true }
  - { id: date, label: Date, type: date, default: today }
toggles:
  showDate: { label: Show date, checked: true }
layout:
  header:
    - { text: Certificate of attendance, style: heading }
  body:
    - '{{person}} attended the course {{course}}.'
    - columns:
        - null
        - { text: '{{date}}', when: showDate, align: center }
        - null
  footer:
    - { text: Course administration, style: small }
```

## Template structure

| Setting | What it controls |
| --- | --- |
| `name` | Name in the template selector and the default download filename. |
| `filename` | Optional name for the downloaded file. Use `{{id}}` to include a field value. |
| `fields` | Form fields with unique IDs, labels and types. Use top-level `sections` to group fields in the form. |
| `toggles` | Checkboxes with initial states set by `checked`. |
| `layout.header`, `layout.body`, `layout.footer` | Lists of layout blocks. Use `[]` for an empty region. |
| `columns` | One to three columns ordered left to right. Use `null` to reserve an empty column. |
| `sections` inside a layout block | Stacks any number of blocks inside a column or another block. |
| `text`, `when` | Text can include field values with `{{id}}`. Use `when` to show a block only when its checkbox is checked or its field has a value. |
| `style`, `align`, `link` | Text styles are `heading`, `label`, `small` and `notice`. Alignment is `left`, `center` or `right`. Use `link` for a clickable HTTP(S) link in the PDF. |
| `singleLine` | `true` keeps every written line of the block and its child blocks on one line. Text that is wider than its column shrinks to fit instead of wrapping. The starter invoice enables it for the sender, recipient, invoice details and totals. |
| `table` | Editable columns and optional starting rows. Place the table with `{ table: true }`. |
| `table.columns[].heading` | Optional heading in the PDF. The form keeps the column's `label`. |
| `table.invoice` | Set to `true` for amounts, VAT and totals. Use columns `desc`, `qty`, `unit`, `price` and `vat`, and place totals with `{ totals: true }`. Unit prices can be negative for credit notes (*Gutschrift*), while quantities stay positive; uncheck **Calculate totals automatically** in the form to override `Subtotal`, `VAT`, or `Grand total`. Import rejects amounts that cannot retain their original decimal precision. |
| `locale` | Optional locale for dates and amounts, such as `en-US`. Defaults to `de-AT`. |
| `table.currency` | Optional ISO currency with two decimal places, such as `USD`, or `""` / `null` to omit currency symbols (`No currency`). Defaults to `EUR` and can also be switched in the form (`Currency`). Enter `0` explicitly for untaxed invoice rows. A VAT selector without a row rate or configured default starts blank and requires a choice. |
| `table.labels` | Optional invoice captions. Use `position` and `lineTotal` for the generated columns, and `subtotal`, `tax` and `total` for the summary. |
| `customFields` | Set `enabled: true` to allow extra name-value pairs. Place them with `{ customFields: true }`. |
| `page`, `margin` | Paper size, orientation and margins in millimeters. |

Field types include `text`, `textarea`, `number`, `date`, `select`, `email` and `tel`. A select field needs at least one option with a `label` and `value`. Fields also support settings such as `default`, `required`, `placeholder`, `min`, `max`, `step` and a regular expression in `validation`. For dates, set `default: today` for the local current date or supply a fixed date in `YYYY-MM-DD` format.

You can nest sections and columns. The header starts on the first page. Short footers sit at the bottom of the last page. Long footers flow onto subsequent pages. Tables can span pages and repeat their column headings.

Switch templates at any time using **Select PDF template**. **Reset form** resets the selected form. Reload the tab to return to the starter invoice. Use **Delivery note (Lieferschein)** -> **Add Lieferschein page** to append a delivery note page without prices, VAT, or bank details after the main document.

The [browser-agent example](agent/README.md) demonstrates template import, form entry, PDF preview and download.
