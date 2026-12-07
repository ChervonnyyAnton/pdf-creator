# Browser function map

Istanbul identifies 229 functions in `index.html`. This table records their source coordinates. The [specification](specification.md) describes the user-visible contract. The evidence command creates `reports/function-coverage.json` with execution witnesses.

| Coordinate | Definition | Responsibility | Requirements |
| --- | --- | --- | --- |
| 745:13 | Callback in `browser events` | `const esc = function(s) {` | C-F01, C-F10 |
| 752:10 | isTwoDecimalCurrency | Checks whether a currency code is an ISO currency with two decimal places. | C-F08 |
| 757:18 | Callback in `browser events` | `const fmtMoney = function(n, { source }, currency) {` | C-F01, C-F08, C-F10 |
| 762:52 | Callback in `fmtMoney` | Filters formatted currency parts to numeric components when no currency is selected. | C-F08 |
| 763:18 | Callback in `fmtMoney` | Extracts formatted part strings for currency-free numbers. | C-F08 |
| 768:17 | Callback in `browser events` | `const fmtDate = function(dateStr, locale) {` | C-F01, C-F10 |
| 775:21 | Callback in `browser events` | `const getTodayISO = function() {` | C-F01, C-F10 |
| 783:10 | logDebug | Appends a timestamped event and bounds the normal log. | C-F10 |
| 797:10 | logError | Logs exception context and shows an error message. | C-F10 |
| 817:10 | showToast | Creates a notification of the requested type in the live region. | C-F10, C-N03 |
| 823:27 | Callback in `showToast` | `requestAnimationFrame(function() { el.classList.add('show'); });` | C-F10, C-N03 |
| 824:16 | Callback in `showToast` | `setTimeout(function() {` | C-F10, C-N03 |
| 826:20 | Callback in `showToast` | `setTimeout(function() { el.remove(); }, 300);` | C-F10, C-N03 |
| 833:10 | safe | Wraps a handler to catch synchronous and asynchronous failures. | C-F10 |
| 834:12 | Callback in `safe` | `return function() {` | C-F10 |
| 837:64 | Callback in `safe` | `if (result instanceof Promise) return result.catch(err => logError(err, nam…` | C-F10 |
| 847:34 | Callback in `browser events` | `window.addEventListener('error', function(e) {` | C-F01, C-F10 |
| 852:47 | Callback in `browser events` | `window.addEventListener('unhandledrejection', function(e) {` | C-F01, C-F10 |
| 860:10 | parseConfig | Parses JSON and passes original decimal literals to VAT validation. | C-F03, C-F04, C-F13 |
| 869:9 | Callback in `parseConfig` | `token => {` | C-F03, C-F04, C-F13 |
| 882:10 | validateForm | Checks field definitions, reserved IDs, page settings, and table input. | C-F04, C-F05, C-F08 |
| 883:21 | Callback in `validateForm` | `const validId = id => typeof id === 'string' && /^[a-zA-Z][\w-]*$/.test(id);` | C-F04, C-F05, C-F08 |
| 884:26 | Callback in `validateForm` | `const validOptions = options => Array.isArray(options) && options.length > …` | C-F04, C-F05, C-F08 |
| 884:99 | Callback in `validateForm` | `const validOptions = options => Array.isArray(options) && options.length > …` | C-F04, C-F05, C-F08 |
| 886:24 | Callback in `validateForm` | `const validField = field => {` | C-F04, C-F05, C-F08 |
| 890:70 | Callback in `validateForm` | Rejects duplicate choice values, as PDF Engine does. | C-F04, C-F05, C-F08, C-N09 |
| 894:33 | Callback in `validateForm` | `!field.options.some(option => String(option.value) === String(field.default…` | C-F04, C-F05, C-F08 |
| 907:71 | Callback in `validateForm` | `if (!Array.isArray(template.sections) &#124;&#124; !template.sections.every…` | C-F04, C-F05, C-F08 |
| 922:80 | Callback in `validateForm` | `Array.isArray(template.margin) &#124;&#124; Object.entries(template.margin)…` | C-F04, C-F05, C-F08 |
| 926:44 | Callback in `validateForm` | `const sections = template.sections.map(section => section.id);` | C-F04, C-F05, C-F08 |
| 927:43 | Callback in `validateForm` | `const ids = template.sections.flatMap(section => section.fields.map(field =…` | C-F04, C-F05, C-F08 |
| 927:73 | Callback in `validateForm` | `const ids = template.sections.flatMap(section => section.fields.map(field =…` | C-F04, C-F05, C-F08 |
| 929:18 | Callback in `validateForm` | `ids.some(key => /^(?:item&#124;card&#124;opt&#124;custom)-/.test(key) &#124…` | C-F04, C-F05, C-F08 |
| 939:35 | Callback in `validateForm` | `new Set(table.columns.map(column => column.id)).size !== table.columns.leng…` | C-F04, C-F05, C-F08 |
| 940:73 | Callback in `validateForm` | `table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => tabl…` | C-F04, C-F05, C-F08 |
| 940:99 | Callback in `validateForm` | `table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => tabl…` | C-F04, C-F05, C-F08 |
| 942:39 | Callback in `validateForm` | `!table.defaultItems.every(item => item && typeof item === 'object' && !Arra…` | C-F04, C-F05, C-F08 |
| 946:73 | Callback in `validateForm` | `Array.isArray(table.labels) &#124;&#124; Object.values(table.labels).some(l…` | C-F04, C-F05, C-F08 |
| 951:51 | Callback in `validateForm` | Indexes table columns by ID to check starting rows as PDF Engine does. | C-F04, C-F05, C-F08, C-N09 |
| 960:70 | Callback in `validateForm` | Checks that a starting-row choice is one of the column's options. | C-F04, C-F05, C-F08, C-N09 |
| 968:55 | Callback in `validateForm` | `const column = originalTable.columns.find(column => column.id === id);` | C-F04, C-F05, C-F08 |
| 969:75 | Callback in `validateForm` | `const values = [column.default, ...(column.options ?? []).map(option => opt…` | C-F04, C-F05, C-F08 |
| 970:51 | Callback in `validateForm` | `...(originalTable.rows ?? []).map(row => row[id])];` | C-F04, C-F05, C-F08 |
| 971:29 | Callback in `validateForm` | `if (values.some(value => value != null && !Number.isFinite(exactDecimalNumb…` | C-F04, C-F05, C-F08 |
| 981:10 | registerConfiguration | Registers validated templates for the current tab and disambiguates duplicate names. | C-F01, C-F02, C-F03, C-F04, C-F05, C-F06 |
| 982:68 | Callback in `registerConfiguration` | `const usedLabels = new Set(Array.from(loadedPatterns.values(), entry => ent…` | C-F01, C-F02, C-F03, C-F04, C-F05, C-F06 |
| 988:10 | activeTemplate | Gets the selected in-memory template. | C-F02, C-F06 |
| 992:10 | generateForm | Builds the form and restores compatible values, visibility, and rows. | C-F05, C-F06, C-F07 |
| 1000:19 | Callback in `generateForm` | `sections.sort(function(a, b) { return (a.order &#124;&#124; 0) - (b.order &…` | C-F05, C-F06, C-F07 |
| 1002:22 | Callback in `generateForm` | `sections.forEach(function(section) {` | C-F05, C-F06, C-F07 |
| 1008:31 | Callback in `generateForm` | `section.fields.filter(function(f) { return f.required; }).forEach(function(…` | C-F05, C-F06, C-F07 |
| 1008:75 | Callback in `generateForm` | `section.fields.filter(function(f) { return f.required; }).forEach(function(…` | C-F05, C-F06, C-F07 |
| 1013:52 | Callback in `generateForm` | `var optionalFields = section.fields.filter(function(f) { return !f.required…` | C-F05, C-F06, C-F07 |
| 1017:36 | Callback in `generateForm` | `optionalFields.forEach(function(field) {` | C-F05, C-F06, C-F07 |
| 1030:46 | Callback in `generateForm` | `addBtn.addEventListener('click', () => addCustomField(customContainer.id));` | C-F05, C-F06, C-F07 |
| 1047:25 | Callback in `generateForm` | `columns.forEach(function(col) {` | C-F05, C-F06, C-F07 |
| 1062:26 | Callback in `generateForm` | `defaults.forEach(item => addLineItem(item));` | C-F05, C-F06, C-F07 |
| 1066:33 | Callback in `generateForm` | `draft.items.forEach(item => addLineItem(item));` | C-F05, C-F06, C-F07 |
| 1077:60 | Callback in `generateForm` | Restores manual invoice total fields from the active draft or clears them. | C-F06, C-F08 |
| 1098:10 | createCard | Creates a section card with its configured heading. | C-F05 |
| 1111:10 | createField | Creates a correctly typed field with its label, value, and constraints. | C-F07, C-F09 |
| 1127:41 | Callback in `createField` | `fieldConfig.options.forEach(function(opt) {` | C-F07, C-F09 |
| 1167:10 | createOptionalToggle | Creates a disclosure button with an accessible panel association. | C-F07, C-N03 |
| 1170:40 | Callback in `createOptionalToggle` | `btn.addEventListener('click', safe(() => toggleOptional(btn), 'toggleOption…` | C-F07, C-N03 |
| 1189:10 | focusInvalid | Opens a collapsed optional panel, marks the control invalid and focuses it. | C-F10, C-N03 |
| 1196:10 | toggleOptional | Updates panel visibility, label, and `aria-expanded`. | C-F07, C-N03 |
| 1212:10 | addLineItem | Builds a row from configuration with initial values or inherited VAT. | C-F08, C-F09 |
| 1230:49 | Callback in `addLineItem` | `if (!Array.from(input.options).some(option => option.value === '')) {` | C-F08, C-F09 |
| 1244:38 | Callback in `addLineItem` | `remove.addEventListener('click', () => removeItem(remove));` | C-F08, C-F09 |
| 1250:10 | removeItem | Removes a row and updates the preview. | C-F08, C-F11 |
| 1255:65 | Callback in `removeItem` | `Array.from(document.querySelectorAll('.line-item')).forEach((row, index) => {` | C-F08, C-F11 |
| 1265:10 | addCustomField | Adds a name/value pair to an allowed section after checking its limit. | C-F10 |
| 1296:46 | Callback in `addCustomField` | `removeBtn.addEventListener('click', safe(() => removeCustomField(removeBtn)…` | C-F10 |
| 1312:10 | removeCustomField | Removes a pair and updates the preview. | C-F10, C-F11 |
| 1318:10 | getCustomFields | Collects the filled pairs in the selected section. | C-F10 |
| 1321:18 | Callback in `getCustomFields` | `rows.forEach(function(row) {` | C-F10 |
| 1335:10 | collectFormData | Collects a normalized snapshot of the active template for preview or export. | C-F09, C-F11, C-F07 |
| 1340:52 | Callback in `collectFormData` | `const customFields = template.sections.flatMap(section => getCustomFields('…` | C-F09, C-F11, C-F07 |
| 1342:62 | Callback in `collectFormData` | `const items = template.lineItems.invoice ? inputRows.map(item => ({` | C-F09, C-F11, C-F07 |
| 1352:10 | parseManualAmount | Parses and validates an optional manual invoice total input to cent precision. | C-F08 |
| 1361:10 | readManualTotals | Reads manual invoice totals when auto-calculation is off. | C-F08 |
| 1370:10 | toggleAutoTotals | Toggles manual total inputs, pre-filling calculated totals when unchecked. | C-F08, C-F10 |
| 1375:44 | Callback in `toggleAutoTotals` | Sums calculated VAT amounts across tax rates for the manual VAT default. | C-F08 |
| 1377:64 | Callback in `toggleAutoTotals` | Populates `#manualSubtotal`, `#manualTax`, and `#manualTotal` inputs. | C-F08 |
| 1387:10 | readLineItems | Reads the current DOM table rows in form order. | C-F08, C-F09 |
| 1388:64 | Callback in `readLineItems` | `return Array.from(document.querySelectorAll('.line-item'), row => Object.fr…` | C-F08, C-F09 |
| 1389:59 | Callback in `readLineItems` | `Array.from(row.querySelectorAll('[data-column]'), input => [input.dataset.c…` | C-F08, C-F09 |
| 1392:10 | rememberDraft | Saves edited fields, rows, pairs, and expanded sections for the current template. | C-F05, C-F06 |
| 1396:17 | Callback in `rememberDraft` | `.filter(input => input.value !== input.dataset.initial)` | C-F05, C-F06 |
| 1397:14 | Callback in `rememberDraft` | `.map(input => [input.id, input.value]));` | C-F05, C-F06 |
| 1398:73 | Callback in `rememberDraft` | `const custom = Array.from(form.querySelectorAll('[id^="custom-"]'), contain…` | C-F05, C-F06 |
| 1399:54 | Callback in `rememberDraft` | `container.id, Array.from(container.children, row => Array.from(row.querySel…` | C-F05, C-F06 |
| 1399:103 | Callback in `rememberDraft` | `container.id, Array.from(container.children, row => Array.from(row.querySel…` | C-F05, C-F06 |
| 1401:88 | Callback in `rememberDraft` | `const openSections = Array.from(form.querySelectorAll('.optional-fields.vis…` | C-F05, C-F06 |
| 1409:74 | Callback in `rememberDraft` | Reads current manual invoice total inputs into the draft. | C-F06, C-F08 |
| 1414:10 | onPatternChange | Saves the old draft, opens the selected draft, and updates the preview. | C-F05, C-F11 |
| 1429:10 | populatePatternSelector | Populates the selector and chooses a valid initial template. | C-F01, C-F05 |
| 1444:10 | showPreview | Refreshes the preview immediately and focuses it on a narrow screen. | C-F11, C-N03 |
| 1451:10 | schedulePreview | Coalesces repeated preview updates for the next frame. | C-F11, C-N05 |
| 1456:10 | updatePreview | Prepares the sandboxed iframe and renders current data, style, and dimensions. | C-F11, C-F09 |
| 1512:10 | numeric | Marks numeric draft table columns for right alignment. | C-F08, C-F11 |
| 1516:10 | invoiceTable | Builds ordered columns, rows, and a total column shared by HTML and PDF. | C-F08, C-F09, C-F13, C-F11 |
| 1517:63 | Callback in `invoiceTable` | `const headers = [labels.position ?? 'No.', ...columns.map(column => column.…` | C-F08, C-F09, C-F13, C-F11 |
| 1518:28 | Callback in `invoiceTable` | `const rows = items.map((item, index) => {` | C-F08, C-F09, C-F13, C-F11 |
| 1520:35 | Callback in `invoiceTable` | `const cells = columns.map(column => {` | C-F08, C-F09, C-F13, C-F11 |
| 1528:42 | Callback in `invoiceTable` | `const right = [0, ...columns.flatMap((column, index) => ['qty', 'price'].in…` | C-F08, C-F09, C-F13, C-F11 |
| 1532:10 | decimalRateKey | Normalizes a decimal spelling to significant digits and a power of ten for exact comparison. | C-F13 |
| 1541:10 | exactDecimalNumber | `function exactDecimalNumber(value) {` | C-F01, C-F10 |
| 1546:10 | roundDecimalProduct | Multiplies decimal values exactly and rounds at the requested scale. | C-F08 |
| 1560:10 | hasCentPrecision | Checks whether a price can be represented in cents. | C-F08 |
| 1565:10 | calcTotals | Rounds rows to cents, validates the range, and computes the total. | C-F13, C-F07 |
| 1570:29 | Callback in `calcTotals` | `const lines = items.map((item, index) => {` | C-F13, C-F07 |
| 1591:34 | Callback in `calcTotals` | `taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a],…` | C-F13, C-F07 |
| 1591:79 | Callback in `calcTotals` | `taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a],…` | C-F13, C-F07 |
| 1597:10 | loadPDFFonts | Loads both fonts and reuses their shared result. | C-F12, C-N01, C-N05 |
| 1598:76 | Callback in `loadPDFFonts` | `pdfFonts &#124;&#124;= Promise.all(['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'…` | C-F12, C-N01, C-N05 |
| 1602:28 | Callback in `loadPDFFonts` | `return new Promise((resolve, reject) => {` | C-F12, C-N01, C-N05 |
| 1604:29 | Callback in `loadPDFFonts` | `reader.onload = () => resolve(reader.result.split(',')[1]);` | C-F12, C-N01, C-N05 |
| 1605:30 | Callback in `loadPDFFonts` | `reader.onerror = () => reject(reader.error);` | C-F12, C-N01, C-N05 |
| 1608:15 | Callback in `loadPDFFonts` | `})).catch(err => {` | C-F12, C-N01, C-N05 |
| 1617:10 | downloadName | Makes the download name and PDF title with the PDF Engine rules: reserved characters, 100 characters, 250 bytes, trailing dots and spaces, Windows device names. | C-F10, C-N09 |
| 1627:10 | sha256 | Computes SHA-256 in plain JavaScript for the file ID, so downloads also work where `crypto.subtle` is missing. | C-F10, C-N01, C-N09 |
| 1630:26 | Callback in `sha256` | Keeps a number that no smaller prime divides. | C-F10, C-N01, C-N09 |
| 1633:26 | Callback in `sha256` | Derives a round constant from the cube root of a prime. | C-F10, C-N01, C-N09 |
| 1634:36 | Callback in `sha256` | Derives an initial hash word from the square root of a prime. | C-F10, C-N01, C-N09 |
| 1640:20 | Callback in `sha256` | Rotates a 32-bit word right. | C-F10, C-N01, C-N09 |
| 1653:45 | Callback in `sha256` | Adds a block's result to the running hash. | C-F10, C-N01, C-N09 |
| 1655:18 | Callback in `sha256` | Formats a hash word as eight hex digits. | C-F10, C-N01, C-N09 |
| 1689:10 | testSignatureSettings | Normalizes the signer, checks a UTC signing time, defaulting to now, and keeps the chosen style. | C-F14 |
| 1700:10 | drawTestSignature | Adds a signature page and draws the PDF-AS-style block, marked invalid, with its signature field. | C-F14 |
| 1710:18 | Signature text wrap | Wraps a cell's text at word breaks and then at characters. | C-F14 |
| 1711:9 | Signature text width | Measures text for word wrapping. | C-F14 |
| 1711:65 | Signature line split | Splits a line that is still wider than its cell. | C-F14 |
| 1726:11 | Signature row | Wraps a label and value and sizes the row. | C-F14 |
| 1732:48 | Signature height | Adds the row heights. | C-F14 |
| 1785:10 | signTestSignature | Fills in the byte range and writes the CMS signature made with the published test key. | C-F14 |
| 1791:19 | ASCII patch | Writes ASCII text into the saved bytes. | C-F14 |
| 1791:62 | Character code | Converts a character to its byte. | C-F14 |
| 1797:17 | Hex encoder | Formats bytes as hexadecimal. | C-F14 |
| 1797:42 | Hex byte | Formats one byte. | C-F14 |
| 1798:19 | Hex decoder | Parses hexadecimal into bytes. | C-F14 |
| 1798:64 | Hex pair | Parses one byte. | C-F14 |
| 1800:17 | DER encoder | Encodes a tag, its length, and its contents. | C-F14 |
| 1806:71 | Certificate byte | Decodes the test certificate. | C-F14 |
| 1829:16 | addTestSignature | Loads the jsPDF output with pdf-lib, adds the signature page and signs it. | C-F14 |
| 1838:10 | readDeliveryNote | Reads the Lieferschein checkbox and input fields when enabled. | C-F15 |
| 1848:10 | resolveDeliveryNoteLayout | Resolves the Austrian Lieferschein layout without prices, VAT, or bank details. | C-F15 |
| 1895:49 | Callback in `resolveDeliveryNoteLayout` | Filters out price and VAT columns for invoice tables. | C-F15 |
| 1897:68 | Callback in `resolveDeliveryNoteLayout` | Maps Lieferschein table headings. | C-F15 |
| 1898:37 | Callback in `resolveDeliveryNoteLayout` | Maps Lieferschein table rows. | C-F15 |
| 1900:28 | Callback in `resolveDeliveryNoteLayout` | Formats row cell values for invoice or generic tables. | C-F15 |
| 1902:40 | Callback in `resolveDeliveryNoteLayout` | Resolves select option labels in non-invoice Lieferschein tables. | C-F15 |
| 1904:46 | Callback in `resolveDeliveryNoteLayout` | Marks position and quantity columns for right alignment. | C-F15 |
| 1942:16 | buildPDF | Validates the form and builds the PDF pages, table, and disclaimer for preview or download. | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1951:51 | Callback in `buildPDF` | `for (const field of template.sections.flatMap(section => section.fields)) {` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1970:46 | Callback in `buildPDF` | `const invalid = data.items.findIndex((item, index) => inputs[index].querySe…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1971:51 | Callback in `buildPDF` | `(!table.invoice && table.columns.some(col => col.required && !item[col.id])…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1974:32 | Callback in `buildPDF` | `table.columns.some(col => col.validation && item[col.id] && !new RegExp(col…` | C-F07, C-F05, C-F09, C-F11, C-F12 |
| 1988:23 | Callback in `buildPDF` | Finds the first invalid manual invoice total field before export. | C-F08, C-F10 |
| 2023:14 | pdfText | Normalizes PDF text, checks supported characters, and reports missing glyphs. | C-F12 |
| 2045:157 | Callback in `buildPDF` | Serializes the resolved layout (and optional Lieferschein) with sorted keys for the deterministic file ID. | C-F10, C-F15, C-N01 |
| 2047:65 | Callback in `buildPDF` | `return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[k…` | C-F10, C-N01 |
| 2063:10 | compileDocument | Builds the form and table model from a portable document configuration. | C-F04, C-F05, C-F11 |
| 2087:10 | validateDocument | Validates field references, conditions, blocks, and layout bounds. | C-F04, C-F11 |
| 2088:54 | Callback in `validateDocument` | `const fields = new Set(template.sections.flatMap(section => section.fields.…` | C-F04, C-F11 |
| 2088:84 | Callback in `validateDocument` | `const fields = new Set(template.sections.flatMap(section => section.fields.…` | C-F04, C-F11 |
| 2097:14 | checkNodes | Visits nested sections and validates each position by its path. | C-F04, C-F11 |
| 2099:23 | Callback in `checkNodes` | `nodes.forEach((value, index) => {` | C-F04, C-F11 |
| 2104:42 | Callback in `checkNodes` | `const type = variants.filter(key => node && Object.hasOwn(node, key));` | C-F04, C-F11 |
| 2153:16 | importConfig | Reads the selected file, validates YAML or JSON, and selects the imported template. | C-F02, C-F03, C-N01 |
| 2167:36 | Callback in `importConfig` | `yaml.visit(document, { Scalar(_, scalar) {` | C-F02, C-F03, C-N01 |
| 2197:10 | buildDocumentToggles | Builds named checkboxes and restores the active draft. | C-F06, C-F07 |
| 2222:10 | readDocumentToggles | Collects the current states of document switches. | C-F06, C-F07 |
| 2224:9 | Callback in `readDocumentToggles` | `input => [input.dataset.documentToggle, input.checked]));` | C-F06, C-F07 |
| 2227:10 | documentValues | Formats configured values for placement in the document. | C-F05, C-F11 |
| 2232:33 | Callback in `documentValues` | `field.options?.find(option => String(option.value) === value)?.label ?? val…` | C-F05, C-F11 |
| 2237:10 | interpolate | Resolves field placeholders against the active form values. | C-F04, C-F11 |
| 2238:52 | Callback in `interpolate` | `return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, id) => values[id] ?? '');` | C-F04, C-F11 |
| 2241:10 | resolveDocumentLayout | Substitutes field values and resolves visible conditions, tables, and text into a document model. | C-F09, C-F11 |
| 2248:14 | resolve | Resolves a layout node, omits hidden blocks, and passes `singleLine` to child blocks. | C-F09, C-F11 |
| 2254:44 | Callback in `resolve` | `const cells = node.columns.map(cell => resolve(cell, singleLine));` | C-F09, C-F11 |
| 2258:48 | Callback in `resolve` | `const sections = node.sections.map(section => resolve(section, singleLine)).filter(Boolean);` | C-F09, C-F11 |
| 2263:38 | Callback in `resolve` | `headers: columns.map(column => column.heading ?? column.label),` | C-F11 |
| 2264:33 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 2264:53 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 2264:84 | Callback in `resolve` | `rows: items.map(item => columns.map(column => column.options?.find(option =>` | C-F11 |
| 2272:28 | Callback in `resolve` | Formats a manual or fallback invoice total amount (or em dash when invalid). | C-F08, C-F11 |
| 2275:36 | Callback in `resolve` | Maps auto-calculated VAT rates to rendered summary lines. | C-F08, C-F11 |
| 2282:100 | Callback in `resolve` | `if (node.customFields) return data.customFields.length ? { sections: data.c…` | C-F11 |
| 2288:51 | Callback in `resolveDocumentLayout` | `return Object.fromEntries(documentRegions.map(region => [region, resolve({ …` | C-F09, C-F11 |
| 2291:10 | usesDocumentItems | Checks whether visible layout blocks depend on editable rows. | C-F07 |
| 2292:14 | contains | Looks for a table or totals in nested sections and columns. | C-F07, C-F11 |
| 2298:10 | renderDocumentDraft | Builds responsive HTML from the data used for the PDF, including the optional Lieferschein section. | C-F11, C-F15, C-N02 |
| 2299:14 | render | Escapes content and renders a draft block. | C-F11, C-N02 |
| 2305:36 | Callback in `render` | `node.table.headers.map((label, index) => '<th' + numeric(node.table, index)…` | C-F11, C-N02 |
| 2306:33 | Callback in `render` | `node.table.rows.map(row => '<tr>' + row.map((value, index) => '<td' + numer…` | C-F11, C-N02 |
| 2306:57 | Callback in `render` | `node.table.rows.map(row => '<tr>' + row.map((value, index) => '<td' + numer…` | C-F11, C-N02 |
| 2312:22 | pageHtml | Renders header, body, and footer markup for a draft page. | C-F11, C-F15, C-N02 |
| 2317:10 | drawDocumentLayout | Paginates document blocks from `startPage` and places the footer. | C-F11, C-F12, C-F15 |
| 2324:46 | Callback in `drawDocumentLayout` | `doc.internal.events.subscribe('putPage', ({ pageNumber }) => {` | C-F11, C-F12 |
| 2326:75 | Callback in `drawDocumentLayout` | `if (bounds) doc.internal.write('/PDFCreatorBanner [' + bounds.map(value => …` | C-F11, C-F12 |
| 2328:14 | selectPage | Selects an existing page or adds the next page. | C-F11 |
| 2332:14 | tableOptions | Provides consistent table styles and geometry for measuring and drawing. | C-F08, C-F11 |
| 2338:37 | Callback in `tableOptions` | `head: [grid.headers.map(label => pdfText(label, 'bold'))],` | C-F08, C-F11 |
| 2339:33 | Callback in `tableOptions` | `body: grid.rows.map(row => row.map(value => pdfText(value))),` | C-F08, C-F11 |
| 2339:48 | Callback in `tableOptions` | `body: grid.rows.map(row => row.map(value => pdfText(value))),` | C-F08, C-F11 |
| 2344:27 | Callback in `tableOptions` | Right-aligns numeric PDF table cells and their headings. | C-F08, C-F11 |
| 2349:14 | measure | Measures the nested footer blocks. | C-F11 |
| 2352:56 | Callback in `measure` | `if (node.sections) return node.sections.reduce((sum, child) => sum + measur…` | C-F11 |
| 2355:49 | Callback in `measure` | `return Math.max(...node.columns.map((child, index) => measure(child, x + in…` | C-F11 |
| 2362:43 | Callback in `measure` | `return table.allRows().reduce((sum, row) => sum + row.height, 0);` | C-F11 |
| 2367:14 | textLines | Wraps text, or shrinks a `singleLine` block to fit, and checks that glyphs fit the available width. | C-F09, C-F11, C-F12 |
| 2379:67 | Callback in `textLines` | `size *= Math.min(1, available / Math.max(...lines.map(line => doc.getTextWi…` | C-F09, C-F11 |
| 2382:24 | Callback in `textLines` | `if (lines.some(line => doc.getTextWidth(line) > available + 0.0001)) {` | C-F11, C-F12 |
| 2387:14 | draw | Draws a block and returns the next position and page number. | C-F11 |
| 2399:37 | Callback in `draw` | `return node.columns.map((child, index) => draw(child, x + index * (cell + c…` | C-F11 |
| 2400:25 | Callback in `draw` | `.reduce((latest, end) => end.page > latest.page &#124;&#124; (end.page === …` | C-F11 |
| 2415:44 | Callback in `draw` | `body: options.body.map(row => row.slice(first, first + groupSize))` | C-F11 |
| 2471:10 | closePDFPreview | Cancels rendering, releases the document, and returns to the draft. | C-F11 |
| 2477:38 | Callback in `closePDFPreview` | `void state.task?.destroy().catch(error => logDebug('PREVIEW', error.message));` | C-F11 |
| 2486:16 | preparePDFRenderer | Loads PDF.js on demand and prepares the local worker. | C-F11, C-N01 |
| 2489:61 | Callback in `preparePDFRenderer` | `pdfWorker ??= fetch('./assets/pdf.worker.min.mjs').then(async response => {` | C-F11, C-N01 |
| 2492:14 | Callback in `preparePDFRenderer` | `}).catch(error => {` | C-F11, C-N01 |
| 2500:16 | renderExportPage | Renders the selected PDF page and updates the paging controls. | C-F11 |
| 2525:69 | Callback in `renderExportPage` | Returns keyboard focus to an enabled page button after paging. | C-F10, C-N03 |
| 2533:16 | togglePDFPreview | Builds a PDF from the form or returns to the draft. | C-F11, C-F07 |
| 2568:16 | generatePDF | Downloads the open preview bytes or builds a PDF from the current form. | C-F11, C-F12 |
| 2578:16 | Callback in `generatePDF` | `setTimeout(() => URL.revokeObjectURL(url), 30000);` | C-F11, C-F12 |
| 2586:10 | resetForm | Clears old drafts and restores the active defaults. | C-F06 |
| 2597:10 | toggleDebug | Synchronizes the debug toggle and log visibility. | C-F10 |
| 2613:11 | init | Initializes settings, document, preview, and UI handlers. | C-F01, C-F11, C-F10 |
| 2615:51 | Callback in `init` | `pdfPreviewPrev.addEventListener('click', safe(() => renderExportPage(previe…` | C-F01, C-F11, C-F10 |
| 2616:51 | Callback in `init` | `pdfPreviewNext.addEventListener('click', safe(() => renderExportPage(previe…` | C-F01, C-F11, C-F10 |
| 2621:68 | Callback in `init` | `document.getElementById(id).addEventListener('click', safe(() => action(), …` | C-F01, C-F11, C-F10 |
| 2629:37 | Callback in `init` | Filters preferred currencies to two-decimal currencies supported by Intl. | C-F08 |
| 2629:85 | Callback in `init` | Maps preferred currency codes to select option pairs. | C-F08 |
| 2630:39 | Callback in `init` | Filters remaining currencies not in the preferred list. | C-F08 |
| 2630:86 | Callback in `init` | Maps remaining currency codes to select option pairs. | C-F08 |
| 2648:14 | setSidebarWidth | Clamps sidebar width and updates CSS and ARIA separator state. | C-N03 |
| 2656:14 | stopSidebarResize | Ends sidebar pointer dragging and clears resizing state. | C-N03 |
| 2660:52 | Sidebar resize start | Begins sidebar drag on primary pointer press and captures pointer events. | C-N03 |
| 2666:52 | Sidebar resize move | Updates sidebar width while dragging the splitter. | C-N03 |
| 2672:48 | Sidebar resize keys | Adjusts sidebar width with ArrowLeft, ArrowRight, Home, and End keys. | C-N03 |
| 2680:49 | Sidebar resize reset | Restores default sidebar width on splitter double-click. | C-N03 |
| 2683:40 | Callback in `init` | `document.addEventListener('input', event => event.target.removeAttribute('a…` | C-F01, C-F11, C-F10 |
