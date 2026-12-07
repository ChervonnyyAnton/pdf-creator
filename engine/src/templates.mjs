import { jsPDF } from 'jspdf';
import { stringify } from 'yaml';
import { decimalRateKey, exactDecimalNumber, parseConfigInput, serializationFormat } from './config-input.mjs';
import initialTemplate from './templates/starter.json' with { type: 'json' };
import schema from './templates/schema.json' with { type: 'json' };
import { formatCurrency, formatDate, supportsCurrency, supportsLocale } from './templates-locale.mjs';

const fieldId = /^[a-zA-Z][\w-]*$/;
const htmlNumber = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i;
const emailAddress = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const placeholders = /\{\{\s*([\w-]+)\s*\}\}/g;
// Element IDs on the PDF Creator page: a field with one of them could not be shown there.
export const creatorPageIds = new Set(['addLineItemButton', 'autoTotalsCheckbox', 'cardLineItems', 'configFile', 'configHelp', 'debugPanel',
    'debugToggle', 'deliveryNoteAddress', 'deliveryNoteCheckbox', 'deliveryNoteDate', 'deliveryNoteNumber', 'deliveryNoteRemark',
    'documentToggles', 'exportPreviewCanvas', 'formContainer', 'generatePDFButton', 'invoiceCurrency', 'invoiceTotalsControl', 'lineItemsContainer',
    'lineItemsHeader', 'lineItemsTitle', 'main-preview', 'manualSubtotal', 'manualTax', 'manualTotal', 'manualTotalsFields',
    'patternSelect', 'pdfPreview', 'pdfPreviewNext', 'pdfPreviewPrev',
    'pdfPreviewStatus', 'pdfPreviewToggle', 'pdfPreviewZoom', 'previewFrame', 'previewWrapper', 'resetFormButton',
    'showPreviewButton', 'sidebar', 'sidebarResizer', 'signatureCheckbox', 'signatureSigner', 'signatureStyle', 'signatureTime', 'signatureWarning', 'toast-container']);
export const templateVersion = 1;

function validateForm(template) {
    const validId = id => typeof id === 'string' && fieldId.test(id);
    const validOptions = options => Array.isArray(options) && options.length > 0 && options.every(option =>
        typeof option?.label === 'string' && (typeof option.value === 'string' || Number.isFinite(option.value)));
    const validField = field => {
        if (!field || !validId(field.id) || typeof field.label !== 'string' ||
            !['text', 'textarea', 'number', 'date', 'select', 'email', 'phone', 'tel'].includes(field.type)) return false;
        if (field.type === 'select' || field.options !== undefined) {
            if (!validOptions(field.options)) return false;
            if (new Set(field.options.map(option => String(option.value))).size !== field.options.length) {
                throw new Error('Duplicate choice value for ' + field.label + '.');
            }
        }
        if (field.type === 'select' && field.default !== undefined &&
            !field.options.some(option => String(option.value) === String(field.default))) {
            throw new Error('Unknown choice for ' + field.label + '.');
        }
        if (field.required !== undefined && typeof field.required !== 'boolean') return false;
        if (field.default !== undefined && typeof field.default !== 'string' && !Number.isFinite(field.default)) return false;
        if (field.placeholder !== undefined && typeof field.placeholder !== 'string') return false;
        if (field.heading !== undefined && typeof field.heading !== 'string') return false;
        if (field.min !== undefined && !Number.isFinite(field.min) ||
            field.max !== undefined && !Number.isFinite(field.max) ||
            field.min !== undefined && field.max !== undefined && field.min > field.max) {
            throw new Error('Invalid numeric range for ' + field.label + '.');
        }
        if (field.step !== undefined && field.step !== 'any' &&
            (!(Number.isFinite(field.step) || typeof field.step === 'string' && htmlNumber.test(field.step)) ||
                !Number.isFinite(Number(field.step)) || Number(field.step) <= 0)) {
            throw new Error('Invalid numeric step for ' + field.label + '.');
        }
        if (field.validation !== undefined) {
            if (typeof field.validation !== 'string') return false;
            new RegExp(field.validation);
        }
        return true;
    };
    if (!Array.isArray(template.sections) || !template.sections.every(section => section && validId(section.id) &&
        typeof section.label === 'string' && Array.isArray(section.fields) && section.fields.every(validField))) {
        throw new Error('Invalid form fields or form sections.');
    }
    const locale = template.source.locale;
    if (locale !== undefined && !supportsLocale(locale)) {
        throw new Error('Unsupported document locale.');
    }
    const page = template.page || {};
    if (page.orientation !== undefined && !['landscape', 'portrait'].includes(page.orientation)) {
        throw new Error('Invalid paper orientation.');
    }
    if (page.size !== undefined) {
        try {
            if (typeof page.size !== 'string' || !Number.isFinite(jsPDF.getPageSize('portrait', 'mm', page.size).width)) {
                throw new Error('Unknown page format.');
            }
        } catch (error) {
            throw new Error('Invalid paper format.', { cause: error });
        }
    }
    if (template.margin !== undefined && (!template.margin || typeof template.margin !== 'object' ||
        Array.isArray(template.margin) || Object.entries(template.margin).some(([side, amount]) =>
            !['top', 'left', 'bottom', 'right'].includes(side) || !Number.isFinite(amount)))) {
        throw new Error('Invalid page margins.');
    }
    const sections = template.sections.map(section => section.id);
    const ids = template.sections.flatMap(section => section.fields.map(field => field.id));
    if (new Set(sections).size !== sections.length || new Set(ids).size !== ids.length ||
        ids.some(key => /^(?:item|card|opt|custom)-/.test(key) || creatorPageIds.has(key))) {
        throw new Error('Field and section IDs must be unique.');
    }
    const table = template.lineItems;
    if (table.currency !== undefined && table.currency !== null && table.currency !== '' && !supportsCurrency(table.currency)) {
        throw new Error('Use an ISO currency with two decimal places.');
    }
    if (table.enabled && (!Array.isArray(table.columns) || !table.columns.length || !table.columns.every(validField) ||
        new Set(table.columns.map(column => column.id)).size !== table.columns.length ||
        table.invoice && !['desc', 'qty', 'unit', 'price', 'vat'].every(key => table.columns.some(column => column.id === key)) ||
        table.defaultItems !== undefined && (!Array.isArray(table.defaultItems) ||
            !table.defaultItems.every(isRecord)))) {
        throw new Error('Invalid table columns or rows.');
    }
    if (table.labels !== undefined && (!table.labels || typeof table.labels !== 'object' ||
        Array.isArray(table.labels) || Object.values(table.labels).some(label => typeof label !== 'string'))) {
        throw new Error('Invalid invoice labels.');
    }
    if (table.enabled) {
        const columns = new Map(table.columns.map(column => [column.id, column]));
        for (const [index, row] of (table.defaultItems ?? []).entries()) {
            for (const [id, value] of Object.entries(row)) {
                const column = columns.get(id);
                if (!column) throw new Error('Unknown column in starting row ' + (index + 1) + ': ' + id);
                if (value === null) continue;
                if (typeof value !== 'string' && !Number.isFinite(value)) {
                    throw new Error('Invalid value for ' + id + ' in starting row ' + (index + 1) + '.');
                }
                if (column.type === 'select' && !column.options.some(option => String(option.value) === String(value))) {
                    throw new Error('Unknown choice for ' + column.label + ' in row ' + (index + 1) + '.');
                }
            }
        }
    }
    if (table.invoice) {
        for (const [id, label] of [['qty', 'quantity'], ['price', 'unit price'], ['vat', 'VAT rate']]) {
            const column = table.columns.find(column => column.id === id);
            const values = [column.default, ...(column.options ?? []).map(option => option.value),
                ...(table.defaultItems ?? []).map(row => row[id])];
            if (values.some(value => value != null && !Number.isFinite(exactDecimalNumber(value)))) {
                throw new Error('The ' + label + ' must be a decimal with supported precision.');
            }
        }
    }
    if (template.source.customFields?.sectionIds !== undefined && !Array.isArray(template.source.customFields.sectionIds)) {
        throw new Error('Invalid custom fields.');
    }
}

const documentRegions = ['header', 'body', 'footer'];

function compileDocument(source) {
    if (typeof source.name !== 'string' || !source.name.trim()) throw new Error('A document needs a name.');
    if (source.fields !== undefined && source.sections !== undefined) throw new Error('Use either fields or sections.');
    const sections = source.sections ?? [{ id: 'documentFields', label: source.name, fields: source.fields ?? [] }];
    const table = source.table;
    if (table !== undefined && (!table || typeof table !== 'object' || Array.isArray(table) ||
        (table.invoice !== undefined && typeof table.invoice !== 'boolean'))) {
        throw new Error('Invalid table.');
    }
    return {
        source,
        sections,
        page: source.page,
        margin: source.margin,
        lineItems: table ? {
            ...table,
            enabled: true,
            invoice: table.invoice === true,
            currency: table.currency === null ? '' : table.currency,
            defaultItems: table.rows
        } : {}
    };
}

function validateDocument(source, template) {
    const fields = new Set(template.sections.flatMap(section => section.fields.map(field => field.id)));
    const toggles = source.toggles ?? {};
    if (typeof toggles !== 'object' || Array.isArray(toggles)) throw new Error('toggles must be an object.');
    for (const [id, toggle] of Object.entries(toggles)) {
        if (!fieldId.test(id) || fields.has(id) || typeof toggle?.label !== 'string' ||
            (toggle.checked !== undefined && typeof toggle.checked !== 'boolean')) {
            throw new Error('Invalid toggle: ' + id);
        }
    }
    function checkNodes(nodes, path) {
        if (!Array.isArray(nodes)) throw new Error(path + ' must be a list of sections.');
        nodes.forEach((value, index) => {
            const position = path + '[' + index + ']';
            if (value === null) return;
            const node = typeof value === 'string' ? { text: value } : value;
            const variants = ['text', 'sections', 'columns', 'table', 'totals', 'customFields'];
            const type = variants.filter(key => node && Object.hasOwn(node, key));
            if (type.length !== 1) throw new Error('Invalid section: ' + position);
            if (node.when !== undefined && !fields.has(node.when) && !Object.hasOwn(toggles, node.when)) {
                throw new Error('Unknown condition ' + node.when + ': ' + position);
            }
            if (node.align !== undefined && !['left', 'center', 'right'].includes(node.align)) {
                throw new Error('Invalid alignment: ' + position);
            }
            if (node.style !== undefined && !['heading', 'label', 'small', 'notice'].includes(node.style)) {
                throw new Error('Invalid text style: ' + position);
            }
            if (node.singleLine !== undefined && typeof node.singleLine !== 'boolean') {
                throw new Error('Invalid singleLine: ' + position);
            }
            switch (type[0]) {
                case 'text':
                    if (typeof node.text !== 'string') throw new Error('Invalid text: ' + position);
                    for (const match of node.text.matchAll(placeholders)) {
                        if (!fields.has(match[1])) throw new Error('Unknown field ' + match[1] + ': ' + position);
                    }
                    if (node.link !== undefined && (typeof node.link !== 'string' || !/^https?:\/\/[^\s]+$/i.test(node.link))) {
                        throw new Error('Invalid link: ' + position);
                    }
                    break;
                case 'columns':
                    if (!Array.isArray(node.columns) || node.columns.length < 1 || node.columns.length > 3) {
                        throw new Error('A section supports one to three columns: ' + position);
                    }
                    checkNodes(node.columns, position + '.columns');
                    break;
                case 'sections':
                    checkNodes(node.sections, position + '.sections');
                    break;
                case 'table':
                    if (node.table !== true || !template.lineItems?.enabled) throw new Error('Table is missing: ' + position);
                    break;
                case 'totals':
                    if (node.totals !== true || !template.lineItems?.invoice) throw new Error('Invoice table is missing: ' + position);
                    break;
                case 'customFields':
                    if (node.customFields !== true || !source.customFields?.enabled) throw new Error('Custom fields are disabled: ' + position);
                    break;
            }
        });
    }
    if (source.filename !== undefined) checkNodes([{ text: source.filename }], 'filename');
    for (const region of documentRegions) checkNodes(source.layout?.[region], 'layout.' + region);
}

function roundDecimalProduct(left, right, places) {
    const [leftDigits, leftExponent = 0] = decimalRateKey(left).split('e');
    const [rightDigits, rightExponent = 0] = decimalRateKey(right).split('e');
    const exponent = Number(leftExponent) + Number(rightExponent) + places;
    // Very small input can underflow to zero before field validation. Avoid expanding a huge power for it.
    if (leftDigits === '0' || rightDigits === '0' || exponent < -(leftDigits.length + rightDigits.length)) return 0;
    const negative = String(left).trim().startsWith('-') !== String(right).trim().startsWith('-');
    const coefficient = BigInt(leftDigits) * BigInt(rightDigits);
    const numerator = coefficient * 10n ** BigInt(Math.max(0, exponent));
    const denominator = 10n ** BigInt(Math.max(0, -exponent));
    const rounded = Number((2n * numerator + denominator) / (2n * denominator));
    return negative && rounded ? -rounded : rounded;
}

function hasCentPrecision(price) {
    const [, exponent = 0] = decimalRateKey(price).split('e');
    return Number(exponent) >= -2;
}

export function calcTotals(items) {
    const taxes = new Map();
    let netCents = 0;
    let taxCents = 0;
    let invalidRow = -1;
    const lines = items.map((item, index) => {
        const rate = item.vat?.trim() ? exactDecimalNumber(item.vat) : NaN;
        const grossScale = Math.abs(item.qty * item.price) * 10000;
        const price = item.priceDecimal;
        if (item.qty >= 0 && Number.isFinite(item.price) && hasCentPrecision(price) && grossScale <= Number.MAX_SAFE_INTEGER && rate >= 0) {
            // Quantities may have more decimal places than currency, for example 0.001 kg.
            const net = roundDecimalProduct(item.quantityDecimal, price, 2);
            const tax = Math.abs(net) * rate <= Number.MAX_SAFE_INTEGER ? roundDecimalProduct(net, rate, -2) : Infinity;
            if (Math.abs(netCents + taxCents + net + tax) < 2 ** 46 * 100) {
                taxes.set(rate, (taxes.get(rate) || 0) + tax);
                netCents += net;
                taxCents += tax;
                return { rate, gross: (net + tax) / 100 };
            }
        }
        if (invalidRow < 0) invalidRow = index;
        return { rate, gross: null };
    });
    return {
        lines, invalidRow,
        subtotal: netCents / 100,
        taxes: Array.from(taxes, ([rate, cents]) => [rate, cents / 100]).sort(([a], [b]) => a - b),
        total: (netCents + taxCents) / 100
    };
}

export function fmtMoney(n, { source, lineItems }, currency = lineItems.currency ?? 'EUR') {
    return formatCurrency(n, source.locale, currency);
}

export function fmtDate(dateStr, locale) {
    return formatDate(dateStr, locale);
}

function getTodayISO(now = new Date()) {
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function documentValues(template, data) {
    const values = Object.create(null);
    for (const section of template.sections) for (const field of section.fields) {
        const value = data.fields[field.id];
        values[field.id] = value && (field.type === 'date' && Number.isFinite(Date.parse(value)) ? fmtDate(value, template.source.locale) :
            field.options?.find(option => String(option.value) === value)?.label ?? value);
    }
    return values;
}

export function interpolate(text, values) {
    return text.replace(placeholders, (_, id) => values[id] ?? '');
}

function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
        [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function freeze(value) {
    if (value && typeof value === 'object') {
        for (const child of Object.values(value)) freeze(child);
        Object.freeze(value);
    }
    return value;
}

export const starterTemplate = freeze(initialTemplate);
export const templateSchema = freeze(schema);

export function parseTemplate(text, format) {
    return validateTemplate(parseConfigInput(text, format, 'template'));
}

export function parseValues(text, format) {
    return normalizeValues(parseConfigInput(text, format, 'values'));
}

export function validateTemplate(source) {
    if (!isRecord(source) || !isRecord(source.layout)) {
        throw new Error('A document needs a layout with header, body, and footer.');
    }
    if (source.schemaVersion !== undefined && source.schemaVersion !== templateVersion) {
        throw new Error('Unsupported template schema version: ' + source.schemaVersion);
    }
    if (source.page !== undefined && !isRecord(source.page)) throw new Error('Invalid paper format.');
    if (source.customFields !== undefined) {
        const custom = source.customFields;
        if (!isRecord(custom) || typeof custom.enabled !== 'boolean' ||
            custom.maxFields !== undefined && (!Number.isSafeInteger(custom.maxFields) || custom.maxFields < 1) ||
            ['nameLabel', 'valueLabel'].some(key => custom[key] !== undefined && typeof custom[key] !== 'string')) {
            throw new Error('Invalid custom fields.');
        }
    }
    const normalized = { ...source, schemaVersion: templateVersion };
    const compiled = compileDocument(normalized);
    validateForm(compiled);
    if (source.customFields?.sectionIds?.some(id => !compiled.sections.some(section => section.id === id))) {
        throw new Error('Unknown custom field section.');
    }
    validateDocument(normalized, compiled);
    return normalized;
}

export function exportTemplate(template, format = 'json') {
    const source = validateTemplate(template);
    return serializationFormat(format, 'json') === 'json' ? JSON.stringify(source, null, 2) + '\n' : stringify(source);
}

const valueKeys = new Set(['fields', 'toggles', 'rows', 'customFields', 'deliveryNote', 'totals', 'currency']);
const deliveryNoteKeys = new Set(['number', 'date', 'address', 'remark']);
const totalsKeys = new Set(['subtotal', 'tax', 'total']);
const isTextValue = value => value === null || typeof value === 'string';
const isBoolean = value => typeof value === 'boolean';

function validateEntries(value, path, predicate) {
    if (!isRecord(value)) throw new Error('Invalid values at ' + path + '.');
    for (const [id, entry] of Object.entries(value)) {
        if (!fieldId.test(id) || !predicate(entry)) throw new Error('Invalid values at ' + path + '.' + id + '.');
    }
}

function normalizeValues(values) {
    if (!isRecord(values) || Object.keys(values).some(key => !valueKeys.has(key))) {
        throw new Error('Invalid values. Use fields, toggles, rows, customFields, deliveryNote, totals, or currency.');
    }
    if (values.currency !== undefined && !isTextValue(values.currency)) throw new Error('Invalid values at currency.');
    if (values.fields !== undefined) validateEntries(values.fields, 'fields', isTextValue);
    if (values.toggles !== undefined) validateEntries(values.toggles, 'toggles', isBoolean);
    if (values.rows !== undefined) {
        if (!Array.isArray(values.rows)) throw new Error('Invalid values at rows.');
        for (const [index, row] of values.rows.entries()) validateEntries(row, 'rows.' + index, isTextValue);
    }
    if (values.customFields !== undefined) validateEntries(values.customFields, 'customFields', entries =>
        Array.isArray(entries) && entries.every(entry => isRecord(entry) && Object.entries(entry).every(([key, text]) =>
            (key === 'name' || key === 'value') && isTextValue(text))));
    if (values.deliveryNote !== undefined) {
        if (!isRecord(values.deliveryNote)) throw new Error('Invalid values at deliveryNote.');
        for (const [key, entry] of Object.entries(values.deliveryNote)) {
            if (!deliveryNoteKeys.has(key) || !isTextValue(entry)) throw new Error('Invalid values at deliveryNote.' + key + '.');
        }
    }
    if (values.totals !== undefined) {
        if (!isRecord(values.totals)) throw new Error('Invalid values at totals.');
        for (const [key, entry] of Object.entries(values.totals)) {
            if (!totalsKeys.has(key) || !isTextValue(entry)) throw new Error('Invalid values at totals.' + key + '.');
        }
    }
    return values;
}

function startingValue(field, value, today, useFirstOption = true) {
    const initial = value ?? field.default ?? (field.type === 'select' && useFirstOption ? field.options[0].value : '');
    if (field.type === 'date' && initial === 'today') return today;
    return String(initial);
}

function startingRow(table, row, today) {
    return Object.fromEntries(table.columns.map(column => [
        column.id,
        startingValue(column, Object.hasOwn(row, column.id) ? row[column.id] : undefined, today, !(table.invoice && column.id === 'vat'))
    ]));
}

function getDocumentDefaults(template, today) {
    return {
        fields: Object.fromEntries(template.sections.flatMap(section => section.fields.map(field =>
            [field.id, startingValue(field, undefined, today)]))),
        toggles: Object.fromEntries(Object.entries(template.source.toggles ?? {}).map(([id, toggle]) =>
            [id, toggle.checked !== false])),
        rows: (template.lineItems.defaultItems ?? []).map(row => startingRow(template.lineItems, row, today)),
        customFields: {}
    };
}

export function defaultDocumentValues(template = starterTemplate, { date = new Date() } = {}) {
    return getDocumentDefaults(compileDocument(validateTemplate(template)), getTodayISO(date));
}

function inputText(field, value) {
    const text = value ?? '';
    if (field.type === 'select') return text;
    return (field.type === 'textarea' ? text.replace(/\r\n?/g, '\n') : text.replace(/[\r\n]/g, '')).trim();
}

function checkFieldValue(field, value, { invoiceMoney = false, allowNegative = false } = {}) {
    if (!value) return !field.required;
    if (field.validation && !new RegExp(field.validation).test(value)) return false;
    switch (field.type) {
        case 'email':
            return emailAddress.test(value);
        case 'select':
            return field.options.some(option => String(option.value) === value);
        case 'date': {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
            const date = new Date(value);
            return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
        }
        case 'number': {
            if (!htmlNumber.test(value)) return false;
            const number = Number(value);
            const min = field.min ?? (invoiceMoney && !allowNegative ? 0 : undefined);
            const max = field.max;
            if (!Number.isFinite(number) || min !== undefined && number < Number(min) ||
                max !== undefined && number > Number(max)) return false;
            if (field.step === 'any') return true;
            const step = Number(field.step) || (invoiceMoney ? 0.01 : 1);
            const base = min ?? 0;
            const steps = (number - base) / step;
            // Relative floating-point error is expected for steps such as 0.01.
            return Math.abs(steps - Math.round(steps)) <= Math.max(1e-8, Math.abs(steps) * Number.EPSILON);
        }
        default:
            return true;
    }
}

function forKnownKeys(values, known, label) {
    for (const id of Object.keys(values)) {
        if (!Object.hasOwn(known, id)) throw new Error('Unknown ' + label + ': ' + id);
    }
}

function invoiceItem(row) {
    return {
        ...row,
        qty: row.qty === '' ? null : exactDecimalNumber(row.qty),
        price: row.price === '' ? null : exactDecimalNumber(row.price),
        quantityDecimal: row.qty ?? '',
        priceDecimal: row.price ?? ''
    };
}

export function rowHasInvalidMoney(item) {
    return !Number.isFinite(item.qty) || item.qty <= 0 || !Number.isFinite(item.price) ||
        !item.vat || calcTotals([item]).invalidRow >= 0;
}

export function invoiceDownloadName(template, data) {
    const name = template.source.name;
    const title = interpolate(template.source.filename ?? name, documentValues(template, data)).trim() || name;
    const safeTitle = title.replace(/(?:\.pdf)+$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
    const limit = [...safeTitle].slice(0, 100).join('');
    // Leave room for the extension and possible device-name prefix under the 255-byte limit.
    const buffer = new Uint8Array(250);
    const { written } = new TextEncoder().encodeInto(limit, buffer);
    const filename = new TextDecoder().decode(buffer.subarray(0, written)).replace(/[. ]+$/, '') || 'document';
    const deviceName = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9¹²³]) *(?:\.|$)/i;
    return (deviceName.test(filename) ? '_' : '') + filename + '.pdf';
}

function activeTableBlock(layout, fields, toggles) {
    return documentRegions.some(region => layout[region].some(function visible(node) {
        if (!isRecord(node) || node.when && !(toggles.get(node.when) ?? fields[node.when])) return false;
        return Boolean(node.table || node.totals || (node.columns ?? node.sections ?? []).some(visible));
    }));
}

function collectCustomFields(source, sections, groups) {
    const settings = source.customFields;
    const known = new Set(settings?.enabled ? settings.sectionIds ?? sections.map(section => section.id) : []);
    for (const id of Object.keys(groups)) {
        if (!known.has(id)) throw new Error('Custom fields are unavailable in section ' + id + '.');
        if (groups[id].length > (settings.maxFields ?? 10)) throw new Error('Custom field limit reached in section ' + id + '.');
    }
    return sections.flatMap(section =>
        (Object.hasOwn(groups, section.id) ? groups[section.id] : []).flatMap(entry => {
            const name = (entry.name ?? '').replace(/[\r\n]/g, '').trim();
            const value = (entry.value ?? '').replace(/[\r\n]/g, '').trim();
            return name || value ? [{ name: name || '—', value: value || '—' }] : [];
        }));
}

export function prepareDocument(rawTemplate = starterTemplate, input = {}, { date = new Date() } = {}) {
    const { fields = {}, toggles = {}, rows, customFields = {}, deliveryNote, totals, currency } = normalizeValues(input);
    const template = compileDocument(validateTemplate(rawTemplate));
    const today = getTodayISO(date);
    const defaults = getDocumentDefaults(template, today);
    forKnownKeys(fields, defaults.fields, 'field');
    forKnownKeys(toggles, defaults.toggles, 'toggle');

    let normalizedDeliveryNote;
    if (deliveryNote !== undefined) {
        const number = (deliveryNote.number ?? '').replace(/[\r\n]/g, '').trim();
        const noteDate = (deliveryNote.date ?? '').replace(/[\r\n]/g, '').trim();
        const address = (deliveryNote.address ?? '').replace(/\r\n?/g, '\n').trim();
        const remark = (deliveryNote.remark ?? '').replace(/\r\n?/g, '\n').trim();
        if (number.length > 100) throw new Error('Delivery note number must be at most 100 characters.');
        if (noteDate && !checkFieldValue({ type: 'date' }, noteDate)) throw new Error('Check field: Delivery date');
        normalizedDeliveryNote = { number, date: noteDate, address, remark };
    }

    const data = { fields: Object.create(null), items: [], customFields: collectCustomFields(template.source, template.sections, customFields) };
    for (const section of template.sections) {
        for (const field of section.fields) {
            const initial = defaults.fields[field.id];
            const value = inputText(field, Object.hasOwn(fields, field.id) ? fields[field.id] : initial);
            if (!checkFieldValue(field, value)) throw new Error('Check field: ' + field.label);
            data.fields[field.id] = value;
        }
    }

    const selectedToggles = new Map(Object.entries({ ...defaults.toggles, ...toggles }));
    const table = template.lineItems;
    if (currency !== undefined && !table.invoice) throw new Error('Currency requires an invoice table.');
    const resolvedCurrency = currency === undefined ? (table.currency ?? 'EUR') : (currency ?? '');
    if (table.invoice && resolvedCurrency !== '' && !supportsCurrency(resolvedCurrency)) {
        throw new Error('Use an ISO currency with two decimal places.');
    }
    if (table.invoice) data.currency = resolvedCurrency;
    if (rows !== undefined && !table.enabled) throw new Error('The template has no table for rows.');
    const requireRows = activeTableBlock(template.source.layout, data.fields, selectedToggles);
    const rawRows = rows ?? table.defaultItems ?? [];
    if (requireRows && !rawRows.length) throw new Error('Add at least one row.');
    if (table.enabled) {
        const columns = Object.fromEntries(table.columns.map(column => [column.id, column]));
        for (const [index, row] of rawRows.entries()) {
            if (rows !== undefined) forKnownKeys(row, columns, 'column in row ' + (index + 1));
            const initial = startingRow(table, rows === undefined ? row : {}, today);
            const values = Object.fromEntries(table.columns.map(column => [column.id, inputText(column,
                rows !== undefined && Object.hasOwn(row, column.id) ? row[column.id] : initial[column.id]
            )]));
            if (requireRows && table.columns.some(column => !checkFieldValue(column, values[column.id], {
                invoiceMoney: table.invoice && ['qty', 'price'].includes(column.id),
                allowNegative: table.invoice && column.id === 'price'
            }))) throw new Error('Check row ' + (index + 1) + '.');
            const item = table.invoice ? invoiceItem(values) : values;
            if (requireRows && table.invoice && (!item.desc || !Number.isFinite(item.qty) || item.qty <= 0 ||
                !Number.isFinite(item.price) || !item.vat || !Number.isFinite(Number(item.vat)))) {
                throw new Error('Check row ' + (index + 1) + '.');
            }
            data.items.push(item);
        }
        const invalidRow = requireRows && table.invoice ? calcTotals(data.items).invalidRow : -1;
        if (invalidRow >= 0) throw new Error('Invalid amount in row ' + (invalidRow + 1) + ' or amount exceeds the supported range.');
    }
    if (totals !== undefined) {
        if (!table.invoice) throw new Error('Manual totals require an invoice table.');
        const normalizedTotals = Object.create(null);
        for (const key of totalsKeys) {
            if (!Object.hasOwn(totals, key)) continue;
            const text = (totals[key] ?? '').trim();
            if (!text) continue;
            const value = exactDecimalNumber(text);
            if (!Number.isFinite(value) || !hasCentPrecision(text) || Math.abs(value) >= 2 ** 46) {
                throw new Error('Invalid manual total.');
            }
            normalizedTotals[key] = value || 0;
        }
        data.totals = normalizedTotals;
    }
    return { template, data, toggles: selectedToggles, ...(normalizedDeliveryNote ? { deliveryNote: normalizedDeliveryNote } : {}), today };
}

export function createTemplateCatalog() {
    const entries = new Map([['starter', { id: 'starter', label: starterTemplate.name, template: starterTemplate }]]);
    let nextId = 0;
    function clone(entry) {
        return entry ? structuredClone(entry) : undefined;
    }
    return {
        list: () => [...entries.values()].map(clone),
        get: id => clone(entries.get(id)),
        add(source, format) {
            const template = typeof source === 'string' ? parseTemplate(source, format) : validateTemplate(source);
            const used = new Set([...entries.values()].map(entry => entry.label));
            let label = template.name;
            for (let suffix = 2; used.has(label); suffix++) label = template.name + ' (' + suffix + ')';
            const id = 'upload-' + (++nextId);
            const entry = { id, label, template: structuredClone(template) };
            entries.set(id, entry);
            return clone(entry);
        },
        remove: id => id !== 'starter' && entries.delete(id)
    };
}
