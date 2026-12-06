# Browser function map

Istanbul identifies 197 functions in `index.html`. This table records their source coordinates. The [specification](specification.md) describes the user-visible contract. The evidence command creates `reports/function-coverage.json` with execution witnesses.

| Coordinate | Definition | Responsibility | Requirements |
| --- | --- | --- | --- |
| 619:13 | Callback in `browser events` | `const esc = function(s) {` | C-F01, C-F10 |
| 624:18 | Callback in `browser events` | `const fmtMoney = function(n, { source, lineItems }) {` | C-F01, C-F10 |
| 630:17 | Callback in `browser events` | `const fmtDate = function(dateStr, locale) {` | C-F01, C-F10 |
| 637:21 | Callback in `browser events` | `const getTodayISO = function() {` | C-F01, C-F10 |
| 645:10 | logDebug | Appends a timestamped event and bounds the normal log. | C-F10 |
| 659:10 | logError | Logs exception context and shows an error message. | C-F10 |
| 679:10 | showToast | Creates a notification of the requested type in the live region. | C-F10, C-N03 |
| 685:27 | Callback in `showToast` | `requestAnimationFrame(function() { el.classList.add('show'); });` | C-F10, C-N03 |
| 686:16 | Callback in `showToast` | `setTimeout(function() {` | C-F10, C-N03 |
| 688:20 | Callback in `showToast` | `setTimeout(function() { el.remove(); }, 300);` | C-F10, C-N03 |
| 695:10 | safe | Wraps a handler to catch synchronous and asynchronous failures. | C-F10 |
| 696:12 | Callback in `safe` | `return function() {` | C-F10 |
| 699:64 | Callback in `safe` | `if (result instanceof Promise) return result.catch(err => logError(err, nam…` | C-F10 |
| 709:34 | Callback in `browser events` | `window.addEventListener('error', function(e) {` | C-F01, C-F10 |
| 714:47 | Callback in `browser events` | `window.addEventListener('unhandledrejection', function(e) {` | C-F01, C-F10 |
| 722:10 | parseConfig | Parses JSON and passes original decimal literals to VAT validation. | C-F03, C-F04, C-F13 |
| 731:9 | Callback in `parseConfig` | `token => {` | C-F03, C-F04, C-F13 |
| 744:10 | validateForm | Checks field definitions, reserved IDs, page settings, and table input. | C-F04, C-F05, C-F08 |
| 745:21 | Callback in `validateForm` | `const validId = id => typeof id === 'string' && /^[a-zA-Z][\w-]*$/.test(id);` | C-F04, C-F05, C-F08 |
| 746:26 | Callback in `validateForm` | `const validOptions = options => Array.isArray(options) && options.length > …` | C-F04, C-F05, C-F08 |
| 746:99 | Callback in `validateForm` | `const validOptions = options => Array.isArray(options) && options.length > …` | C-F04, C-F05, C-F08 |
| 748:24 | Callback in `validateForm` | `const validField = field => {` | C-F04, C-F05, C-F08 |
| 752:70 | Callback in `validateForm` | Rejects duplicate choice values, as PDF Engine does. | C-F04, C-F05, C-F08, C-N09 |
| 756:33 | Callback in `validateForm` | `!field.options.some(option => String(option.value) === String(field.default…` | C-F04, C-F05, C-F08 |
| 769:71 | Callback in `validateForm` | `if (!Array.isArray(template.sections) &#124;&#124; !template.sections.every…` | C-F04, C-F05, C-F08 |
| 784:80 | Callback in `validateForm` | `Array.isArray(template.margin) &#124;&#124; Object.entries(template.margin)…` | C-F04, C-F05, C-F08 |
| 788:44 | Callback in `validateForm` | `const sections = template.sections.map(section => section.id);` | C-F04, C-F05, C-F08 |
| 789:43 | Callback in `validateForm` | `const ids = template.sections.flatMap(section => section.fields.map(field =…` | C-F04, C-F05, C-F08 |
| 789:73 | Callback in `validateForm` | `const ids = template.sections.flatMap(section => section.fields.map(field =…` | C-F04, C-F05, C-F08 |
| 791:18 | Callback in `validateForm` | `ids.some(key => /^(?:item&#124;card&#124;opt&#124;custom)-/.test(key) &#124…` | C-F04, C-F05, C-F08 |
| 802:35 | Callback in `validateForm` | `new Set(table.columns.map(column => column.id)).size !== table.columns.leng…` | C-F04, C-F05, C-F08 |
| 803:73 | Callback in `validateForm` | `table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => tabl…` | C-F04, C-F05, C-F08 |
| 803:99 | Callback in `validateForm` | `table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => tabl…` | C-F04, C-F05, C-F08 |
| 805:39 | Callback in `validateForm` | `!table.defaultItems.every(item => item && typeof item === 'object' && !Arra…` | C-F04, C-F05, C-F08 |
| 809:73 | Callback in `validateForm` | `Array.isArray(table.labels) &#124;&#124; Object.values(table.labels).some(l…` | C-F04, C-F05, C-F08 |
| 814:51 | Callback in `validateForm` | Indexes table columns by ID to check starting rows as PDF Engine does. | C-F04, C-F05, C-F08, C-N09 |
| 823:70 | Callback in `validateForm` | Checks that a starting-row choice is one of the column's options. | C-F04, C-F05, C-F08, C-N09 |
| 831:55 | Callback in `validateForm` | `const column = originalTable.columns.find(column => column.id === id);` | C-F04, C-F05, C-F08 |
| 832:75 | Callback in `validateForm` | `const values = [column.default, ...(column.options ?? []).map(option => opt…` | C-F04, C-F05, C-F08 |
| 833:51 | Callback in `validateForm` | `...(originalTable.rows ?? []).map(row => row[id])];` | C-F04, C-F05, C-F08 |
| 834:29 | Callback in `validateForm` | `if (values.some(value => value != null && !Number.isFinite(exactDecimalNumb…` | C-F04, C-F05, C-F08 |
| 844:10 | registerConfiguration | Registers validated templates for the current tab and disambiguates duplicate names. | C-F01, C-F02, C-F03, C-F04, C-F05, C-F06 |
| 845:68 | Callback in `registerConfiguration` | `const usedLabels = new Set(Array.from(loadedPatterns.values(), entry => ent…` | C-F01, C-F02, C-F03, C-F04, C-F05, C-F06 |
| 851:10 | activeTemplate | Gets the selected in-memory template. | C-F02, C-F06 |
| 855:10 | generateForm | Builds the form and restores compatible values, visibility, and rows. | C-F05, C-F06, C-F07 |
| 863:19 | Callback in `generateForm` | `sections.sort(function(a, b) { return (a.order &#124;&#124; 0) - (b.order &…` | C-F05, C-F06, C-F07 |
| 865:22 | Callback in `generateForm` | `sections.forEach(function(section) {` | C-F05, C-F06, C-F07 |
| 871:31 | Callback in `generateForm` | `section.fields.filter(function(f) { return f.required; }).forEach(function(…` | C-F05, C-F06, C-F07 |
| 871:75 | Callback in `generateForm` | `section.fields.filter(function(f) { return f.required; }).forEach(function(…` | C-F05, C-F06, C-F07 |
| 876:52 | Callback in `generateForm` | `var optionalFields = section.fields.filter(function(f) { return !f.required…` | C-F05, C-F06, C-F07 |
| 880:36 | Callback in `generateForm` | `optionalFields.forEach(function(field) {` | C-F05, C-F06, C-F07 |
| 893:46 | Callback in `generateForm` | `addBtn.addEventListener('click', () => addCustomField(customContainer.id));` | C-F05, C-F06, C-F07 |
| 910:25 | Callback in `generateForm` | `columns.forEach(function(col) {` | C-F05, C-F06, C-F07 |
| 925:26 | Callback in `generateForm` | `defaults.forEach(item => addLineItem(item));` | C-F05, C-F06, C-F07 |
| 929:33 | Callback in `generateForm` | `draft.items.forEach(item => addLineItem(item));` | C-F05, C-F06, C-F07 |
| 953:10 | createCard | Creates a section card with its configured heading. | C-F05 |
| 966:10 | createField | Creates a correctly typed field with its label, value, and constraints. | C-F07, C-F09 |
| 982:41 | Callback in `createField` | `fieldConfig.options.forEach(function(opt) {` | C-F07, C-F09 |
| 1022:10 | createOptionalToggle | Creates a disclosure button with an accessible panel association. | C-F07, C-N03 |
| 1025:40 | Callback in `createOptionalToggle` | `btn.addEventListener('click', safe(() => toggleOptional(btn), 'toggleOption…` | C-F07, C-N03 |
| 1044:10 | focusInvalid | Opens a collapsed optional panel, marks the control invalid and focuses it. | C-F10, C-N03 |
| 1051:10 | toggleOptional | Updates panel visibility, label, and `aria-expanded`. | C-F07, C-N03 |
| 1067:10 | addLineItem | Builds a row from configuration with initial values or inherited VAT. | C-F08, C-F09 |
| 1085:49 | Callback in `addLineItem` | `if (!Array.from(input.options).some(option => option.value === '')) {` | C-F08, C-F09 |
| 1101:38 | Callback in `addLineItem` | `remove.addEventListener('click', () => removeItem(remove));` | C-F08, C-F09 |
| 1107:10 | removeItem | Removes a row and updates the preview. | C-F08, C-F11 |
| 1112:65 | Callback in `removeItem` | `Array.from(document.querySelectorAll('.line-item')).forEach((row, index) => {` | C-F08, C-F11 |
| 1122:10 | addCustomField | Adds a name/value pair to an allowed section after checking its limit. | C-F10 |
| 1153:46 | Callback in `addCustomField` | `removeBtn.addEventListener('click', safe(() => removeCustomField(removeBtn)…` | C-F10 |
| 1169:10 | removeCustomField | Removes a pair and updates the preview. | C-F10, C-F11 |
| 1175:10 | getCustomFields | Collects the filled pairs in the selected section. | C-F10 |
| 1178:18 | Callback in `getCustomFields` | `rows.forEach(function(row) {` | C-F10 |
| 1192:10 | collectFormData | Collects a normalized snapshot of the active template for preview or export. | C-F09, C-F11, C-F07 |
| 1197:52 | Callback in `collectFormData` | `const customFields = template.sections.flatMap(section => getCustomFields('…` | C-F09, C-F11, C-F07 |
| 1199:62 | Callback in `collectFormData` | `const items = template.lineItems.invoice ? inputRows.map(item => ({` | C-F09, C-F11, C-F07 |
| 1212:10 | readLineItems | Reads the current DOM table rows in form order. | C-F08, C-F09 |
| 1213:64 | Callback in `readLineItems` | `return Array.from(document.querySelectorAll('.line-item'), row => Object.fr…` | C-F08, C-F09 |
| 1214:59 | Callback in `readLineItems` | `Array.from(row.querySelectorAll('[data-column]'), input => [input.dataset.c…` | C-F08, C-F09 |
| 1217:10 | rememberDraft | Saves edited fields, rows, pairs, and expanded sections for the current template. | C-F05, C-F06 |
| 1221:17 | Callback in `rememberDraft` | `.filter(input => input.value !== input.dataset.initial)` | C-F05, C-F06 |
| 1222:14 | Callback in `rememberDraft` | `.map(input => [input.id, input.value]));` | C-F05, C-F06 |
| 1223:73 | Callback in `rememberDraft` | `const custom = Array.from(form.querySelectorAll('[id^="custom-"]'), contain…` | C-F05, C-F06 |
| 1224:54 | Callback in `rememberDraft` | `container.id, Array.from(container.children, row => Array.from(row.querySel…` | C-F05, C-F06 |
| 1224:103 | Callback in `rememberDraft` | `container.id, Array.from(container.children, row => Array.from(row.querySel…` | C-F05, C-F06 |
| 1226:88 | Callback in `rememberDraft` | `const openSections = Array.from(form.querySelectorAll('.optional-fields.vis…` | C-F05, C-F06 |
| 1236:10 | onPatternChange | Saves the old draft, opens the selected draft, and updates the preview. | C-F05, C-F11 |
| 1251:10 | populatePatternSelector | Populates the selector and chooses a valid initial template. | C-F01, C-F05 |
| 1266:10 | showPreview | Refreshes the preview immediately and focuses it on a narrow screen. | C-F11, C-N03 |
| 1273:10 | schedulePreview | Coalesces repeated preview updates for the next frame. | C-F11, C-N05 |
| 1278:10 | updatePreview | Prepares the sandboxed iframe and renders current data, style, and dimensions. | C-F11, C-F09 |
| 1329:10 | numeric | Marks numeric draft table columns for right alignment. | C-F08, C-F11 |
| 1333:10 | invoiceTable | Builds ordered columns, rows, and a total column shared by HTML and PDF. | C-F08, C-F09, C-F13, C-F11 |
| 1334:63 | Callback in `invoiceTable` | `const headers = [labels.position ?? 'No.', ...columns.map(column => column.…` | C-F08, C-F09, C-F13, C-F11 |
| 1335:28 | Callback in `invoiceTable` | `const rows = items.map((item, index) => {` | C-F08, C-F09, C-F13, C-F11 |
| 1337:35 | Callback in `invoiceTable` | `const cells = columns.map(column => {` | C-F08, C-F09, C-F13, C-F11 |
| 1345:42 | Callback in `invoiceTable` | `const right = [0, ...columns.flatMap((column, index) => ['qty', 'price'].in…` | C-F08, C-F09, C-F13, C-F11 |
| 1349:10 | decimalRateKey | Normalizes a decimal spelling to significant digits and a power of ten for exact comparison. | C-F13 |
| 1358:10 | exactDecimalNumber | `function exactDecimalNumber(value) {` | C-F01, C-F10 |
| 1363:10 | roundDecimalProduct | Multiplies decimal values exactly and rounds at the requested scale. | C-F08 |
| 1375:10 | hasCentPrecision | Checks whether a price can be represented in cents. | C-F08 |
| 1380:10 | calcTotals | Rounds rows to cents, validates the range, and computes the total. | C-F13, C-F07 |
| 1385:29 | Callback in `calcTotals` | `const lines = items.map((item, index) => {` | C-F13, C-F07 |
| 1406:34 | Callback in `calcTotals` | `taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a],…` | C-F13, C-F07 |
| 1406:79 | Callback in `calcTotals` | `taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a],…` | C-F13, C-F07 |
| 1412:10 | loadPDFFonts | Loads both fonts and reuses their shared result. | C-F12, C-N01, C-N05 |
| 1413:76 | Callback in `loadPDFFonts` | `pdfFonts &#124;&#124;= Promise.all(['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'…` | C-F12, C-N01, C-N05 |
| 1417:28 | Callback in `loadPDFFonts` | `return new Promise((resolve, reject) => {` | C-F12, C-N01, C-N05 |
| 1419:29 | Callback in `loadPDFFonts` | `reader.onload = () => resolve(reader.result.split(',')[1]);` | C-F12, C-N01, C-N05 |
| 1420:30 | Callback in `loadPDFFonts` | `reader.onerror = () => reject(reader.error);` | C-F12, C-N01, C-N05 |
| 1423:15 | Callback in `loadPDFFonts` | `})).catch(err => {` | C-F12, C-N01, C-N05 |
| 1432:10 | downloadName | Makes the download name and PDF title with the PDF Engine rules: reserved characters, 100 characters, 250 bytes, trailing dots and spaces, Windows device names. | C-F10, C-N09 |
| 1442:10 | sha256 | Computes SHA-256 in plain JavaScript for the file ID, so downloads also work where `crypto.subtle` is missing. | C-F10, C-N01, C-N09 |
| 1445:26 | Callback in `sha256` | Keeps a number that no smaller prime divides. | C-F10, C-N01, C-N09 |
| 1448:26 | Callback in `sha256` | Derives a round constant from the cube root of a prime. | C-F10, C-N01, C-N09 |
| 1449:36 | Callback in `sha256` | Derives an initial hash word from the square root of a prime. | C-F10, C-N01, C-N09 |
| 1455:20 | Callback in `sha256` | Rotates a 32-bit word right. | C-F10, C-N01, C-N09 |
| 1468:45 | Callback in `sha256` | Adds a block's result to the running hash. | C-F10, C-N01, C-N09 |
| 1470:18 | Callback in `sha256` | Formats a hash word as eight hex digits. | C-F10, C-N01, C-N09 |
| 1473:16 | buildPDF | Validates the form and builds the PDF pages, table, and disclaimer for preview or download. | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1482:51 | Callback in `buildPDF` | `for (const field of template.sections.flatMap(section => section.fields)) {` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1501:46 | Callback in `buildPDF` | `const invalid = data.items.findIndex((item, index) => inputs[index].querySe…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1502:51 | Callback in `buildPDF` | `(!table.invoice && table.columns.some(col => col.required && !item[col.id])…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1505:32 | Callback in `buildPDF` | `table.columns.some(col => col.validation && item[col.id] && !new RegExp(col…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1536:14 | pdfText | Normalizes PDF text, checks supported characters, and reports missing glyphs. | C-F12 |
| 1558:88 | Callback in `buildPDF` | Serializes the resolved layout with sorted keys for the deterministic file ID. | C-F10, C-N01 |
| 1560:65 | Callback in `buildPDF` | `return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[k…` | C-F10, C-N01 |
| 1574:10 | compileDocument | Builds the form and table model from a portable document configuration. | C-F04, C-F05, C-F11 |
| 1592:10 | validateDocument | Validates field references, conditions, blocks, and layout bounds. | C-F04, C-F11 |
| 1593:54 | Callback in `validateDocument` | `const fields = new Set(template.sections.flatMap(section => section.fields.…` | C-F04, C-F11 |
| 1593:84 | Callback in `validateDocument` | `const fields = new Set(template.sections.flatMap(section => section.fields.…` | C-F04, C-F11 |
| 1602:14 | checkNodes | Visits nested sections and validates each position by its path. | C-F04, C-F11 |
| 1604:23 | Callback in `checkNodes` | `nodes.forEach((value, index) => {` | C-F04, C-F11 |
| 1609:42 | Callback in `checkNodes` | `const type = variants.filter(key => node && Object.hasOwn(node, key));` | C-F04, C-F11 |
| 1658:16 | importConfig | Reads the selected file, validates YAML or JSON, and selects the imported template. | C-F02, C-F03, C-N01 |
| 1672:36 | Callback in `importConfig` | `yaml.visit(document, { Scalar(_, scalar) {` | C-F02, C-F03, C-N01 |
| 1702:10 | buildDocumentToggles | Builds named checkboxes and restores the active draft. | C-F06, C-F07 |
| 1727:10 | readDocumentToggles | Collects the current states of document switches. | C-F06, C-F07 |
| 1729:9 | Callback in `readDocumentToggles` | `input => [input.dataset.documentToggle, input.checked]));` | C-F06, C-F07 |
| 1732:10 | documentValues | Formats configured values for placement in the document. | C-F05, C-F11 |
| 1737:33 | Callback in `documentValues` | `field.options?.find(option => String(option.value) === value)?.label ?? val…` | C-F05, C-F11 |
| 1742:10 | interpolate | Resolves field placeholders against the active form values. | C-F04, C-F11 |
| 1743:52 | Callback in `interpolate` | `return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, id) => values[id] ?? '');` | C-F04, C-F11 |
| 1746:10 | resolveDocumentLayout | Substitutes field values and resolves visible conditions, tables, and text into a document model. | C-F09, C-F11 |
| 1753:14 | resolve | Resolves a layout node, omits hidden blocks, and passes `singleLine` to child blocks. | C-F09, C-F11 |
| 1759:44 | Callback in `resolve` | `const cells = node.columns.map(cell => resolve(cell, singleLine));` | C-F09, C-F11 |
| 1763:48 | Callback in `resolve` | `const sections = node.sections.map(section => resolve(section, singleLine)).filter(Boolean);` | C-F09, C-F11 |
| 1768:38 | Callback in `resolve` | `headers: columns.map(column => column.heading ?? column.label),` | C-F11 |
| 1769:33 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 1769:53 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 1769:84 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 1776:33 | Callback in `resolve` | `...totals.taxes.map(([rate, amount]) => ({ text: (labels.tax ?? 'VAT') + ' …` | C-F11 |
| 1779:100 | Callback in `resolve` | `if (node.customFields) return data.customFields.length ? { sections: data.c…` | C-F11 |
| 1785:51 | Callback in `resolveDocumentLayout` | `return Object.fromEntries(documentRegions.map(region => [region, resolve({ …` | C-F09, C-F11 |
| 1788:10 | usesDocumentItems | Checks whether visible layout blocks depend on editable rows. | C-F07 |
| 1789:14 | contains | Looks for a table or totals in nested sections and columns. | C-F07, C-F11 |
| 1795:10 | renderDocumentDraft | Builds responsive HTML from the data used for the PDF. | C-F11, C-N02 |
| 1796:14 | render | Escapes content and renders a draft block. | C-F11, C-N02 |
| 1802:36 | Callback in `render` | `node.table.headers.map((label, index) => '<th' + numeric(node.table, index)…` | C-F11, C-N02 |
| 1803:33 | Callback in `render` | `node.table.rows.map(row => '<tr>' + row.map((value, index) => '<td' + numer…` | C-F11, C-N02 |
| 1803:57 | Callback in `render` | `node.table.rows.map(row => '<tr>' + row.map((value, index) => '<td' + numer…` | C-F11, C-N02 |
| 1813:10 | drawDocumentLayout | Paginates document blocks and places the footer. | C-F11, C-F12 |
| 1820:46 | Callback in `drawDocumentLayout` | `doc.internal.events.subscribe('putPage', ({ pageNumber }) => {` | C-F11, C-F12 |
| 1822:75 | Callback in `drawDocumentLayout` | `if (bounds) doc.internal.write('/PDFCreatorBanner [' + bounds.map(value => …` | C-F11, C-F12 |
| 1824:14 | selectPage | Selects an existing page or adds the next page. | C-F11 |
| 1828:14 | tableOptions | Provides consistent table styles and geometry for measuring and drawing. | C-F08, C-F11 |
| 1834:37 | Callback in `tableOptions` | `head: [grid.headers.map(label => pdfText(label, 'bold'))],` | C-F08, C-F11 |
| 1835:33 | Callback in `tableOptions` | `body: grid.rows.map(row => row.map(value => pdfText(value))),` | C-F08, C-F11 |
| 1835:48 | Callback in `tableOptions` | `body: grid.rows.map(row => row.map(value => pdfText(value))),` | C-F08, C-F11 |
| 1840:27 | Callback in `tableOptions` | Right-aligns numeric PDF table cells and their headings. | C-F08, C-F11 |
| 1845:14 | measure | Measures the nested footer blocks. | C-F11 |
| 1848:56 | Callback in `measure` | `if (node.sections) return node.sections.reduce((sum, child) => sum + measur…` | C-F11 |
| 1851:49 | Callback in `measure` | `return Math.max(...node.columns.map((child, index) => measure(child, x + in…` | C-F11 |
| 1858:43 | Callback in `measure` | `return table.allRows().reduce((sum, row) => sum + row.height, 0);` | C-F11 |
| 1863:14 | textLines | Wraps text, or shrinks a `singleLine` block to fit, and checks that glyphs fit the available width. | C-F09, C-F11, C-F12 |
| 1875:67 | Callback in `textLines` | `size *= Math.min(1, available / Math.max(...lines.map(line => doc.getTextWi…` | C-F09, C-F11 |
| 1878:24 | Callback in `textLines` | `if (lines.some(line => doc.getTextWidth(line) > available + 0.0001)) {` | C-F11, C-F12 |
| 1883:14 | draw | Draws a block and returns the next position and page number. | C-F11 |
| 1895:37 | Callback in `draw` | `return node.columns.map((child, index) => draw(child, x + index * (cell + c…` | C-F11 |
| 1896:25 | Callback in `draw` | `.reduce((latest, end) => end.page > latest.page &#124;&#124; (end.page === …` | C-F11 |
| 1911:44 | Callback in `draw` | `body: options.body.map(row => row.slice(first, first + groupSize))` | C-F11 |
| 1967:10 | closePDFPreview | Cancels rendering, releases the document, and returns to the draft. | C-F11 |
| 1973:38 | Callback in `closePDFPreview` | `void state.task?.destroy().catch(error => logDebug('PREVIEW', error.message));` | C-F11 |
| 1982:16 | preparePDFRenderer | Loads PDF.js on demand and prepares the local worker. | C-F11, C-N01 |
| 1985:61 | Callback in `preparePDFRenderer` | `pdfWorker ??= fetch('./assets/pdf.worker.min.mjs').then(async response => {` | C-F11, C-N01 |
| 1988:14 | Callback in `preparePDFRenderer` | `}).catch(error => {` | C-F11, C-N01 |
| 1996:16 | renderExportPage | Renders the selected PDF page and updates the paging controls. | C-F11 |
| 2021:69 | Callback in `renderExportPage` | Returns keyboard focus to an enabled page button after paging. | C-F10, C-N03 |
| 2029:16 | togglePDFPreview | Builds a PDF from the form or returns to the draft. | C-F11, C-F07 |
| 2064:16 | generatePDF | Downloads the open preview bytes or builds a PDF from the current form. | C-F11, C-F12 |
| 2074:16 | Callback in `generatePDF` | `setTimeout(() => URL.revokeObjectURL(url), 30000);` | C-F11, C-F12 |
| 2082:10 | resetForm | Clears old drafts and restores the active defaults. | C-F06 |
| 2093:10 | toggleDebug | Synchronizes the debug toggle and log visibility. | C-F10 |
| 2109:11 | init | Initializes settings, document, preview, and UI handlers. | C-F01, C-F11, C-F10 |
| 2111:51 | Callback in `init` | `pdfPreviewPrev.addEventListener('click', safe(() => renderExportPage(previe…` | C-F01, C-F11, C-F10 |
| 2112:51 | Callback in `init` | `pdfPreviewNext.addEventListener('click', safe(() => renderExportPage(previe…` | C-F01, C-F11, C-F10 |
| 2117:68 | Callback in `init` | `document.getElementById(id).addEventListener('click', safe(() => action(), …` | C-F01, C-F11, C-F10 |
| 2122:40 | Callback in `init` | `document.addEventListener('input', event => event.target.removeAttribute('a…` | C-F01, C-F11, C-F10 |
