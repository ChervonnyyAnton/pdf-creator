# Browser function map

Istanbul identifies 179 functions in `index.html`. This table records their source coordinates. The [specification](specification.md) describes the user-visible contract. The evidence command creates `reports/function-coverage.json` with execution witnesses.

| Coordinate | Definition | Responsibility | Requirements |
| --- | --- | --- | --- |
| 599:13 | Callback in `browser events` | `const esc = function(s) {` | C-F01, C-F10 |
| 604:18 | Callback in `browser events` | `const fmtMoney = function(n, { source, lineItems }) {` | C-F01, C-F10 |
| 610:17 | Callback in `browser events` | `const fmtDate = function(dateStr, locale) {` | C-F01, C-F10 |
| 616:21 | Callback in `browser events` | `const getTodayISO = function() {` | C-F01, C-F10 |
| 624:10 | logDebug | Appends a timestamped event and bounds the normal log. | C-F10 |
| 638:10 | logError | Logs exception context and shows an error message. | C-F10 |
| 658:10 | showToast | Creates a notification of the requested type in the live region. | C-F10, C-N03 |
| 664:27 | Callback in `showToast` | `requestAnimationFrame(function() { el.classList.add('show'); });` | C-F10, C-N03 |
| 665:16 | Callback in `showToast` | `setTimeout(function() {` | C-F10, C-N03 |
| 667:20 | Callback in `showToast` | `setTimeout(function() { el.remove(); }, 300);` | C-F10, C-N03 |
| 674:10 | safe | Wraps a handler to catch synchronous and asynchronous failures. | C-F10 |
| 675:12 | Callback in `safe` | `return function() {` | C-F10 |
| 678:64 | Callback in `safe` | `if (result instanceof Promise) return result.catch(err => logError(err, nam…` | C-F10 |
| 688:34 | Callback in `browser events` | `window.addEventListener('error', function(e) {` | C-F01, C-F10 |
| 693:47 | Callback in `browser events` | `window.addEventListener('unhandledrejection', function(e) {` | C-F01, C-F10 |
| 701:10 | parseConfig | Parses JSON and passes original decimal literals to VAT validation. | C-F03, C-F04, C-F13 |
| 710:9 | Callback in `parseConfig` | `token => {` | C-F03, C-F04, C-F13 |
| 723:10 | validateForm | Checks field definitions, reserved IDs, page settings, and table input. | C-F04, C-F05, C-F08 |
| 724:21 | Callback in `validateForm` | `const validId = id => typeof id === 'string' && /^[a-zA-Z][\w-]*$/.test(id);` | C-F04, C-F05, C-F08 |
| 725:26 | Callback in `validateForm` | `const validOptions = options => Array.isArray(options) && options.length > …` | C-F04, C-F05, C-F08 |
| 725:99 | Callback in `validateForm` | `const validOptions = options => Array.isArray(options) && options.length > …` | C-F04, C-F05, C-F08 |
| 727:24 | Callback in `validateForm` | `const validField = field => {` | C-F04, C-F05, C-F08 |
| 732:33 | Callback in `validateForm` | `!field.options.some(option => String(option.value) === String(field.default…` | C-F04, C-F05, C-F08 |
| 745:71 | Callback in `validateForm` | `if (!Array.isArray(template.sections) &#124;&#124; !template.sections.every…` | C-F04, C-F05, C-F08 |
| 760:80 | Callback in `validateForm` | `Array.isArray(template.margin) &#124;&#124; Object.entries(template.margin)…` | C-F04, C-F05, C-F08 |
| 764:44 | Callback in `validateForm` | `const sections = template.sections.map(section => section.id);` | C-F04, C-F05, C-F08 |
| 765:43 | Callback in `validateForm` | `const ids = template.sections.flatMap(section => section.fields.map(field =…` | C-F04, C-F05, C-F08 |
| 765:73 | Callback in `validateForm` | `const ids = template.sections.flatMap(section => section.fields.map(field =…` | C-F04, C-F05, C-F08 |
| 767:18 | Callback in `validateForm` | `ids.some(key => /^(?:item&#124;card&#124;opt&#124;custom)-/.test(key) &#124…` | C-F04, C-F05, C-F08 |
| 778:35 | Callback in `validateForm` | `new Set(table.columns.map(column => column.id)).size !== table.columns.leng…` | C-F04, C-F05, C-F08 |
| 779:73 | Callback in `validateForm` | `table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => tabl…` | C-F04, C-F05, C-F08 |
| 779:99 | Callback in `validateForm` | `table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => tabl…` | C-F04, C-F05, C-F08 |
| 781:39 | Callback in `validateForm` | `!table.defaultItems.every(item => item && typeof item === 'object' && !Arra…` | C-F04, C-F05, C-F08 |
| 785:73 | Callback in `validateForm` | `Array.isArray(table.labels) &#124;&#124; Object.values(table.labels).some(l…` | C-F04, C-F05, C-F08 |
| 792:42 | Callback in `validateForm` | `!column.options.some(option => String(option.value) === String(row[column.i…` | C-F04, C-F05, C-F08 |
| 800:55 | Callback in `validateForm` | `const column = originalTable.columns.find(column => column.id === id);` | C-F04, C-F05, C-F08 |
| 801:75 | Callback in `validateForm` | `const values = [column.default, ...(column.options ?? []).map(option => opt…` | C-F04, C-F05, C-F08 |
| 802:51 | Callback in `validateForm` | `...(originalTable.rows ?? []).map(row => row[id])];` | C-F04, C-F05, C-F08 |
| 803:29 | Callback in `validateForm` | `if (values.some(value => value != null && !Number.isFinite(exactDecimalNumb…` | C-F04, C-F05, C-F08 |
| 813:10 | registerConfiguration | Registers validated templates for the current tab and disambiguates duplicate names. | C-F01, C-F02, C-F03, C-F04, C-F05, C-F06 |
| 814:68 | Callback in `registerConfiguration` | `const usedLabels = new Set(Array.from(loadedPatterns.values(), entry => ent…` | C-F01, C-F02, C-F03, C-F04, C-F05, C-F06 |
| 820:10 | activeTemplate | Gets the selected in-memory template. | C-F02, C-F06 |
| 824:10 | generateForm | Builds the form and restores compatible values, visibility, and rows. | C-F05, C-F06, C-F07 |
| 832:19 | Callback in `generateForm` | `sections.sort(function(a, b) { return (a.order &#124;&#124; 0) - (b.order &…` | C-F05, C-F06, C-F07 |
| 834:22 | Callback in `generateForm` | `sections.forEach(function(section) {` | C-F05, C-F06, C-F07 |
| 840:31 | Callback in `generateForm` | `section.fields.filter(function(f) { return f.required; }).forEach(function(…` | C-F05, C-F06, C-F07 |
| 840:75 | Callback in `generateForm` | `section.fields.filter(function(f) { return f.required; }).forEach(function(…` | C-F05, C-F06, C-F07 |
| 845:52 | Callback in `generateForm` | `var optionalFields = section.fields.filter(function(f) { return !f.required…` | C-F05, C-F06, C-F07 |
| 849:36 | Callback in `generateForm` | `optionalFields.forEach(function(field) {` | C-F05, C-F06, C-F07 |
| 862:46 | Callback in `generateForm` | `addBtn.addEventListener('click', () => addCustomField(customContainer.id));` | C-F05, C-F06, C-F07 |
| 879:25 | Callback in `generateForm` | `columns.forEach(function(col) {` | C-F05, C-F06, C-F07 |
| 894:26 | Callback in `generateForm` | `defaults.forEach(item => addLineItem(item));` | C-F05, C-F06, C-F07 |
| 898:33 | Callback in `generateForm` | `draft.items.forEach(item => addLineItem(item));` | C-F05, C-F06, C-F07 |
| 922:10 | createCard | Creates a section card with its configured heading. | C-F05 |
| 935:10 | createField | Creates a correctly typed field with its label, value, and constraints. | C-F07, C-F09 |
| 951:41 | Callback in `createField` | `fieldConfig.options.forEach(function(opt) {` | C-F07, C-F09 |
| 991:10 | createOptionalToggle | Creates a disclosure button with an accessible panel association. | C-F07, C-N03 |
| 994:40 | Callback in `createOptionalToggle` | `btn.addEventListener('click', safe(() => toggleOptional(btn), 'toggleOption…` | C-F07, C-N03 |
| 1012:10 | toggleOptional | Updates panel visibility, label, and `aria-expanded`. | C-F07, C-N03 |
| 1028:10 | addLineItem | Builds a row from configuration with initial values or inherited VAT. | C-F08, C-F09 |
| 1046:49 | Callback in `addLineItem` | `if (!Array.from(input.options).some(option => option.value === '')) {` | C-F08, C-F09 |
| 1062:38 | Callback in `addLineItem` | `remove.addEventListener('click', () => removeItem(remove));` | C-F08, C-F09 |
| 1068:10 | removeItem | Removes a row and updates the preview. | C-F08, C-F11 |
| 1070:65 | Callback in `removeItem` | `Array.from(document.querySelectorAll('.line-item')).forEach((row, index) => {` | C-F08, C-F11 |
| 1080:10 | addCustomField | Adds a name/value pair to an allowed section after checking its limit. | C-F10 |
| 1111:46 | Callback in `addCustomField` | `removeBtn.addEventListener('click', safe(() => removeCustomField(removeBtn)…` | C-F10 |
| 1127:10 | removeCustomField | Removes a pair and updates the preview. | C-F10, C-F11 |
| 1133:10 | getCustomFields | Collects the filled pairs in the selected section. | C-F10 |
| 1136:18 | Callback in `getCustomFields` | `rows.forEach(function(row) {` | C-F10 |
| 1150:10 | collectFormData | Collects a normalized snapshot of the active template for preview or export. | C-F09, C-F11, C-F07 |
| 1155:52 | Callback in `collectFormData` | `const customFields = template.sections.flatMap(section => getCustomFields('…` | C-F09, C-F11, C-F07 |
| 1157:62 | Callback in `collectFormData` | `const items = template.lineItems.invoice ? inputRows.map(item => ({` | C-F09, C-F11, C-F07 |
| 1170:10 | readLineItems | Reads the current DOM table rows in form order. | C-F08, C-F09 |
| 1171:64 | Callback in `readLineItems` | `return Array.from(document.querySelectorAll('.line-item'), row => Object.fr…` | C-F08, C-F09 |
| 1172:59 | Callback in `readLineItems` | `Array.from(row.querySelectorAll('[data-column]'), input => [input.dataset.c…` | C-F08, C-F09 |
| 1175:10 | rememberDraft | Saves edited fields, rows, pairs, and expanded sections for the current template. | C-F05, C-F06 |
| 1179:17 | Callback in `rememberDraft` | `.filter(input => input.value !== input.dataset.initial)` | C-F05, C-F06 |
| 1180:14 | Callback in `rememberDraft` | `.map(input => [input.id, input.value]));` | C-F05, C-F06 |
| 1181:73 | Callback in `rememberDraft` | `const custom = Array.from(form.querySelectorAll('[id^="custom-"]'), contain…` | C-F05, C-F06 |
| 1182:54 | Callback in `rememberDraft` | `container.id, Array.from(container.children, row => Array.from(row.querySel…` | C-F05, C-F06 |
| 1182:103 | Callback in `rememberDraft` | `container.id, Array.from(container.children, row => Array.from(row.querySel…` | C-F05, C-F06 |
| 1184:88 | Callback in `rememberDraft` | `const openSections = Array.from(form.querySelectorAll('.optional-fields.vis…` | C-F05, C-F06 |
| 1194:10 | onPatternChange | Saves the old draft, opens the selected draft, and updates the preview. | C-F05, C-F11 |
| 1209:10 | populatePatternSelector | Populates the selector and chooses a valid initial template. | C-F01, C-F05 |
| 1224:10 | showPreview | Refreshes the preview immediately and focuses it on a narrow screen. | C-F11, C-N03 |
| 1231:10 | schedulePreview | Coalesces repeated preview updates for the next frame. | C-F11, C-N05 |
| 1236:10 | updatePreview | Prepares the sandboxed iframe and renders current data, style, and dimensions. | C-F11, C-F09 |
| 1278:10 | invoiceTable | Builds ordered columns, rows, and a total column shared by HTML and PDF. | C-F08, C-F09, C-F13, C-F11 |
| 1279:63 | Callback in `invoiceTable` | `const headers = [labels.position ?? 'No.', ...columns.map(column => column.…` | C-F08, C-F09, C-F13, C-F11 |
| 1280:28 | Callback in `invoiceTable` | `const rows = items.map((item, index) => {` | C-F08, C-F09, C-F13, C-F11 |
| 1282:35 | Callback in `invoiceTable` | `const cells = columns.map(column => {` | C-F08, C-F09, C-F13, C-F11 |
| 1292:10 | decimalRateKey | Normalizes a decimal spelling to significant digits and a power of ten for exact comparison. | C-F13 |
| 1301:10 | exactDecimalNumber | `function exactDecimalNumber(value) {` | C-F01, C-F10 |
| 1306:10 | roundDecimalProduct | Multiplies decimal values exactly and rounds at the requested scale. | C-F08 |
| 1318:10 | hasCentPrecision | Checks whether a price can be represented in cents. | C-F08 |
| 1323:10 | calcTotals | Rounds rows to cents, validates the range, and computes the total. | C-F13, C-F07 |
| 1328:29 | Callback in `calcTotals` | `const lines = items.map((item, index) => {` | C-F13, C-F07 |
| 1349:34 | Callback in `calcTotals` | `taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a],…` | C-F13, C-F07 |
| 1349:79 | Callback in `calcTotals` | `taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a],…` | C-F13, C-F07 |
| 1355:10 | loadPDFFonts | Loads both fonts and reuses their shared result. | C-F12, C-N01, C-N05 |
| 1356:76 | Callback in `loadPDFFonts` | `pdfFonts &#124;&#124;= Promise.all(['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'…` | C-F12, C-N01, C-N05 |
| 1360:28 | Callback in `loadPDFFonts` | `return new Promise((resolve, reject) => {` | C-F12, C-N01, C-N05 |
| 1362:29 | Callback in `loadPDFFonts` | `reader.onload = () => resolve(reader.result.split(',')[1]);` | C-F12, C-N01, C-N05 |
| 1363:30 | Callback in `loadPDFFonts` | `reader.onerror = () => reject(reader.error);` | C-F12, C-N01, C-N05 |
| 1366:15 | Callback in `loadPDFFonts` | `})).catch(err => {` | C-F12, C-N01, C-N05 |
| 1373:16 | buildPDF | Validates the form and builds the PDF pages, table, and disclaimer for preview or download. | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1382:51 | Callback in `buildPDF` | `for (const field of template.sections.flatMap(section => section.fields)) {` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1399:46 | Callback in `buildPDF` | `const invalid = data.items.findIndex((item, index) => inputs[index].querySe…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1400:51 | Callback in `buildPDF` | `(!table.invoice && table.columns.some(col => col.required && !item[col.id])…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1403:32 | Callback in `buildPDF` | `table.columns.some(col => col.validation && item[col.id] && !new RegExp(col…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1432:14 | pdfText | Normalizes PDF text, checks supported characters, and reports missing glyphs. | C-F12 |
| 1461:10 | compileDocument | Builds the form and table model from a portable document configuration. | C-F04, C-F05, C-F11 |
| 1479:10 | validateDocument | Validates field references, conditions, blocks, and layout bounds. | C-F04, C-F11 |
| 1480:54 | Callback in `validateDocument` | `const fields = new Set(template.sections.flatMap(section => section.fields.…` | C-F04, C-F11 |
| 1480:84 | Callback in `validateDocument` | `const fields = new Set(template.sections.flatMap(section => section.fields.…` | C-F04, C-F11 |
| 1489:14 | checkNodes | Visits nested sections and validates each position by its path. | C-F04, C-F11 |
| 1491:23 | Callback in `checkNodes` | `nodes.forEach((value, index) => {` | C-F04, C-F11 |
| 1496:42 | Callback in `checkNodes` | `const type = variants.filter(key => node && Object.hasOwn(node, key));` | C-F04, C-F11 |
| 1545:16 | importConfig | Reads the selected file, validates YAML or JSON, and selects the imported template. | C-F02, C-F03, C-N01 |
| 1559:36 | Callback in `importConfig` | `yaml.visit(document, { Scalar(_, scalar) {` | C-F02, C-F03, C-N01 |
| 1589:10 | buildDocumentToggles | Builds named checkboxes and restores the active draft. | C-F06, C-F07 |
| 1614:10 | readDocumentToggles | Collects the current states of document switches. | C-F06, C-F07 |
| 1616:9 | Callback in `readDocumentToggles` | `input => [input.dataset.documentToggle, input.checked]));` | C-F06, C-F07 |
| 1619:10 | documentValues | Formats configured values for placement in the document. | C-F05, C-F11 |
| 1624:33 | Callback in `documentValues` | `field.options?.find(option => String(option.value) === value)?.label ?? val…` | C-F05, C-F11 |
| 1629:10 | interpolate | Resolves field placeholders against the active form values. | C-F04, C-F11 |
| 1630:52 | Callback in `interpolate` | `return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, id) => values[id] ?? '');` | C-F04, C-F11 |
| 1633:10 | resolveDocumentLayout | Substitutes field values and resolves visible conditions, tables, and text into a document model. | C-F09, C-F11 |
| 1640:14 | resolve | Resolves a layout node, omits hidden blocks, and passes `singleLine` to child blocks. | C-F09, C-F11 |
| 1646:44 | Callback in `resolve` | `const cells = node.columns.map(cell => resolve(cell, singleLine));` | C-F09, C-F11 |
| 1650:48 | Callback in `resolve` | `const sections = node.sections.map(section => resolve(section, singleLine)).filter(Boolean);` | C-F09, C-F11 |
| 1655:38 | Callback in `resolve` | `headers: columns.map(column => column.heading ?? column.label),` | C-F11 |
| 1656:33 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 1656:53 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 1656:84 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 1663:33 | Callback in `resolve` | `...totals.taxes.map(([rate, amount]) => ({ text: (labels.tax ?? 'VAT') + ' …` | C-F11 |
| 1666:100 | Callback in `resolve` | `if (node.customFields) return data.customFields.length ? { sections: data.c…` | C-F11 |
| 1672:51 | Callback in `resolveDocumentLayout` | `return Object.fromEntries(documentRegions.map(region => [region, resolve({ …` | C-F09, C-F11 |
| 1675:10 | usesDocumentItems | Checks whether visible layout blocks depend on editable rows. | C-F07 |
| 1676:14 | contains | Looks for a table or totals in nested sections and columns. | C-F07, C-F11 |
| 1682:10 | renderDocumentDraft | Builds responsive HTML from the data used for the PDF. | C-F11, C-N02 |
| 1683:14 | render | Escapes content and renders a draft block. | C-F11, C-N02 |
| 1689:36 | Callback in `render` | `node.table.headers.map(label => '<th>' + esc(label) + '</th>').join('') + '…` | C-F11, C-N02 |
| 1690:33 | Callback in `render` | `node.table.rows.map(row => '<tr>' + row.map(value => '<td>' + esc(value) + …` | C-F11, C-N02 |
| 1690:57 | Callback in `render` | `node.table.rows.map(row => '<tr>' + row.map(value => '<td>' + esc(value) + …` | C-F11, C-N02 |
| 1700:10 | drawDocumentLayout | Paginates document blocks and places the footer. | C-F11, C-F12 |
| 1707:46 | Callback in `drawDocumentLayout` | `doc.internal.events.subscribe('putPage', ({ pageNumber }) => {` | C-F11, C-F12 |
| 1709:75 | Callback in `drawDocumentLayout` | `if (bounds) doc.internal.write('/PDFCreatorBanner [' + bounds.map(value => …` | C-F11, C-F12 |
| 1711:14 | selectPage | Selects an existing page or adds the next page. | C-F11 |
| 1715:14 | tableOptions | Provides consistent table styles and geometry for measuring and drawing. | C-F08, C-F11 |
| 1721:37 | Callback in `tableOptions` | `head: [grid.headers.map(label => pdfText(label, 'bold'))],` | C-F08, C-F11 |
| 1722:33 | Callback in `tableOptions` | `body: grid.rows.map(row => row.map(value => pdfText(value))),` | C-F08, C-F11 |
| 1722:48 | Callback in `tableOptions` | `body: grid.rows.map(row => row.map(value => pdfText(value))),` | C-F08, C-F11 |
| 1730:14 | measure | Measures the nested footer blocks. | C-F11 |
| 1733:56 | Callback in `measure` | `if (node.sections) return node.sections.reduce((sum, child) => sum + measur…` | C-F11 |
| 1736:49 | Callback in `measure` | `return Math.max(...node.columns.map((child, index) => measure(child, x + in…` | C-F11 |
| 1743:43 | Callback in `measure` | `return table.allRows().reduce((sum, row) => sum + row.height, 0);` | C-F11 |
| 1748:14 | textLines | Wraps text, or shrinks a `singleLine` block to fit, and checks that glyphs fit the available width. | C-F09, C-F11, C-F12 |
| 1760:67 | Callback in `textLines` | `size *= Math.min(1, available / Math.max(...lines.map(line => doc.getTextWi…` | C-F09, C-F11 |
| 1763:24 | Callback in `textLines` | `if (lines.some(line => doc.getTextWidth(line) > available + 0.0001)) {` | C-F11, C-F12 |
| 1768:14 | draw | Draws a block and returns the next position and page number. | C-F11 |
| 1780:37 | Callback in `draw` | `return node.columns.map((child, index) => draw(child, x + index * (cell + c…` | C-F11 |
| 1781:25 | Callback in `draw` | `.reduce((latest, end) => end.page > latest.page &#124;&#124; (end.page === …` | C-F11 |
| 1796:44 | Callback in `draw` | `body: options.body.map(row => row.slice(first, first + groupSize))` | C-F11 |
| 1852:10 | closePDFPreview | Cancels rendering, releases the document, and returns to the draft. | C-F11 |
| 1858:38 | Callback in `closePDFPreview` | `void state.task?.destroy().catch(error => logDebug('PREVIEW', error.message));` | C-F11 |
| 1867:16 | preparePDFRenderer | Loads PDF.js on demand and prepares the local worker. | C-F11, C-N01 |
| 1870:61 | Callback in `preparePDFRenderer` | `pdfWorker ??= fetch('./assets/pdf.worker.min.mjs').then(async response => {` | C-F11, C-N01 |
| 1873:14 | Callback in `preparePDFRenderer` | `}).catch(error => {` | C-F11, C-N01 |
| 1881:16 | renderExportPage | Renders the selected PDF page and updates the paging controls. | C-F11 |
| 1911:16 | togglePDFPreview | Builds a PDF from the form or returns to the draft. | C-F11, C-F07 |
| 1946:16 | generatePDF | Downloads the open preview bytes or builds a PDF from the current form. | C-F11, C-F12 |
| 1956:16 | Callback in `generatePDF` | `setTimeout(() => URL.revokeObjectURL(url), 30000);` | C-F11, C-F12 |
| 1964:10 | resetForm | Clears old drafts and restores the active defaults. | C-F06 |
| 1974:10 | toggleDebug | Synchronizes the debug toggle and log visibility. | C-F10 |
| 1990:11 | init | Initializes settings, document, preview, and UI handlers. | C-F01, C-F11, C-F10 |
| 1992:51 | Callback in `init` | `pdfPreviewPrev.addEventListener('click', safe(() => renderExportPage(previe…` | C-F01, C-F11, C-F10 |
| 1993:51 | Callback in `init` | `pdfPreviewNext.addEventListener('click', safe(() => renderExportPage(previe…` | C-F01, C-F11, C-F10 |
| 1998:68 | Callback in `init` | `document.getElementById(id).addEventListener('click', safe(() => action(), …` | C-F01, C-F11, C-F10 |
