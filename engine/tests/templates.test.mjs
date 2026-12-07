import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { parseConfigInput } from '../src/config-input.mjs';
import {
    calcTotals, createTemplateCatalog, creatorPageIds, defaultDocumentValues, documentValues, exportTemplate, invoiceDownloadName,
    parseTemplate, parseValues, prepareDocument, starterTemplate, templateSchema, validateTemplate
} from '../src/templates.mjs';

const record = {
    name: 'Course record',
    filename: 'Record-{{serial}}',
    sections: [{
        id: 'course',
        label: 'Course',
        fields: [
            { id: 'serial', label: 'Serial', type: 'text', required: true },
            { id: 'date', label: 'Date', type: 'date', default: 'today' },
            { id: 'email', label: 'Email', type: 'email' },
            { id: 'score', label: 'Score', type: 'number', min: 0.1, max: 10, step: 0.5 },
            { id: 'state', label: 'Status', type: 'select', options: [{ value: 'ready', label: 'Ready' }] }
        ]
    }],
    toggles: { showRows: { label: 'Show rows', checked: false } },
    table: {
        label: 'Participants',
        columns: [{ id: 'person', type: 'text', label: 'Person', required: true }]
    },
    customFields: { enabled: true, sectionIds: ['course'], maxFields: 1 },
    layout: {
        header: ['Course record'],
        body: ['Serial {{serial}}', { table: true, when: 'showRows' }, { customFields: true }],
        footer: [{ columns: [null, 'End', null] }]
    }
};

test('JSON and YAML versioned template exports round-trip and retain the starter', () => {
    assert.equal(starterTemplate.schemaVersion, templateSchema.properties.schemaVersion.const);
    assert.deepEqual(parseTemplate(exportTemplate(starterTemplate)), starterTemplate);
    assert.deepEqual(parseTemplate(exportTemplate(starterTemplate, 'yaml'), 'yml'), starterTemplate);
    assert.deepEqual(parseTemplate(exportTemplate(record)), { ...record, schemaVersion: 1 });
    assert.throws(() => validateTemplate({ ...record, schemaVersion: 2 }), /Unsupported template schema version/);
    assert.throws(() => validateTemplate({ ...record, layout: { ...record.layout, body: [{ columns: ['A', 'B', 'C', 'D'] }] } }), /one to three columns/);
    assert.throws(() => validateTemplate({ ...record, layout: { ...record.layout, body: ['{{missing}}'] } }), /Unknown field missing/);
    assert.throws(() => validateTemplate({ ...record, page: { size: 'inexistent' } }), /Invalid paper format/);
});

test('YAML and JSON reject lossy numbers and preserve quoted identifiers', () => {
    for (const unsafe of ['9007199254740993', '0.10000000000000001', '1e500']) {
        assert.throws(() => parseValues('fields: { serial: ' + unsafe + ' }'), /Unrepresentable number/);
        assert.throws(() => parseValues('{"fields":{"serial":' + unsafe + '}}'), /Unrepresentable number/);
        assert.throws(() => parseTemplate(JSON.stringify(record).replace('"maxFields":1', '"maxFields":' + unsafe)), /supported numeric precision/);
    }
    const quoted = '0009007199254740993';
    assert.deepEqual(parseValues(`fields: { serial: "${quoted}", score: 0.50 }`), {
        fields: { serial: quoted, score: '0.50' }
    });
    assert.throws(() => parseValues('fields: { serial: false }'), /Invalid values at fields.serial/);
    assert.throws(() => parseValues('toggles: { showRows: "true" }'), /Invalid values at toggles.showRows/);
    assert.throws(() => parseValues('fields: &values { serial: Hello }\nrows: [*values]'), /alias/i);
    assert.equal(parseConfigInput('%YAML 1.1\n---\n1:01.000000001', 'yaml'), Number('61.000000001'));
    assert.equal(parseConfigInput('%YAML 1.1\n---\n0.2_5', 'yaml'), 0.25);
    assert.throws(() => parseConfigInput('%YAML 1.1\n---\n0:00.50000000000000001', 'yaml'), /supported numeric precision/);
});

test('document preparation follows field and row defaults, visibility, and custom entries', () => {
    const date = new Date(2026, 8, 10);
    const defaults = defaultDocumentValues(record, { date });
    assert.equal(defaults.fields.date, '2026-09-10');
    assert.equal(defaults.fields.state, 'ready');
    assert.equal(defaults.toggles.showRows, false);

    const fields = { serial: ' 00152020260240000001 ', score: '2.6', email: 'course@example.com' };
    const customFields = { course: [{ name: ' Room ', value: 'Blue' }] };
    const hidden = prepareDocument(record, { fields, rows: [], customFields }, { date });
    assert.equal(hidden.data.fields.date, '2026-09-10');
    assert.equal(hidden.data.fields.serial, '00152020260240000001');
    assert.deepEqual(hidden.data.customFields, [{ name: 'Room', value: 'Blue' }]);
    assert.deepEqual(hidden.data.items, []);
    assert.equal(invoiceDownloadName(hidden.template, hidden.data), 'Record-00152020260240000001.pdf');

    const toggles = { showRows: true };
    const rows = [{ person: 'Ada' }, { person: 'Elliot' }];
    const visible = prepareDocument(record, { fields, toggles, rows, customFields }, { date });
    assert.deepEqual(visible.data.items, rows);
    assert.throws(() => prepareDocument(record, { fields, toggles, rows: [] }), /Add at least one row/);
    assert.throws(() => prepareDocument(record, { fields, toggles, rows: [{ person: null }] }), /Check row 1/);
    assert.throws(() => prepareDocument(record, { fields, rows: [{ other: 'Ada' }] }), /Unknown column in row 1: other/);
    assert.throws(() => prepareDocument(record, { fields: { ...fields, serial: null } }), /Check field: Serial/);
    assert.throws(() => prepareDocument(record, { fields: { ...fields, score: '2.5' } }), /Check field: Score/);
    assert.throws(() => prepareDocument(record, { fields: { ...fields, email: 'bad email' } }), /Check field: Email/);
    assert.throws(() => prepareDocument(record, { fields: { ...fields, date: '2026-02-31' } }), /Check field: Date/);
    assert.throws(() => prepareDocument(record, { fields, customFields: { course: [{}, {}] } }), /Custom field limit/);
    assert.throws(() => prepareDocument(record, { fields, customFields: { other: [{}] } }), /Custom fields are unavailable/);
});

test('download names remain valid across filesystems and preserve complete Unicode characters', t => {
    t.mock.method(String.prototype, 'toWellFormed', () => { throw new Error('Unsupported runtime method.'); });
    const template = { name: 'Report', layout: { header: [], body: ['Document'], footer: [] } };
    const filenameFor = filename => {
        const { template: compiled, data } = prepareDocument({ ...template, filename });
        return invoiceDownloadName(compiled, data);
    };
    assert.equal(filenameFor('CON.pdf'), '_CON.pdf');
    assert.equal(filenameFor('LPT¹.example.pdf'), '_LPT¹.example.pdf');
    assert.equal(filenameFor('AUX Draft.pdf'), 'AUX Draft.pdf');
    assert.equal(filenameFor('.pdf'), 'document.pdf');
    assert.equal(filenameFor('Report. .pdf'), 'Report.pdf');
    const unicode = filenameFor('a'.repeat(99) + '😀');
    assert.equal(unicode, 'a'.repeat(99) + '😀.pdf');
    const multibyte = filenameFor('😀'.repeat(100));
    assert.equal(multibyte, '😀'.repeat(62) + '.pdf');
    assert.ok(new TextEncoder().encode(multibyte).length <= 255);
});

test('field IDs that PDF Creator reserves are rejected, and the list matches its page', async () => {
    const page = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    assert.deepEqual([...creatorPageIds].sort(), [...new Set([...page.matchAll(/ id="([^"$]+)"/g)].map(match => match[1]))].sort());
    for (const id of ['custom-x', 'item-1', 'card-a', 'opt-b', 'previewFrame']) {
        const template = structuredClone(record);
        template.sections[0].fields[0].id = id;
        assert.throws(() => validateTemplate(template), /IDs must be unique/, id);
    }
});

test('select values and starting rows reject ambiguous or invalid template data', () => {
    const template = structuredClone(record);
    const state = template.sections[0].fields.at(-1);
    state.options = [{ value: 1, label: 'Number' }, { value: '1', label: 'String' }];
    delete state.default;
    assert.throws(() => validateTemplate(template), /Duplicate choice value for Status/);
    for (const [row, message] of [
        [{ misspelled: 'Ada' }, /Unknown column in starting row 1/],
        [{ person: { name: 'Ada' } }, /Invalid value for person in starting row 1/],
    ]) {
        assert.throws(() => validateTemplate({ ...record, table: { ...record.table, rows: [row] } }), message);
    }
    const table = {
        ...record.table,
        columns: [{ ...record.table.columns[0], default: 'Ada' }, {
            id: 'attendance', type: 'select', label: 'Attendance', options: [{ value: 'ready', label: 'Ready' }]
        }],
        rows: [{ person: null, attendance: null }]
    };
    assert.deepEqual(defaultDocumentValues({ ...record, table }).rows, [{ person: 'Ada', attendance: 'ready' }]);
});

test('select values retain leading and trailing spaces in both fields and rows', () => {
    const choice = { id: 'choice', type: 'select', label: 'Choice', options: [
        { value: 'A', label: 'Plain' }, { value: ' A ', label: 'Padded' }
    ] };
    const template = {
        name: 'Choice', fields: [choice], table: { columns: [choice] },
        layout: { header: [], body: ['{{choice}}', { table: true }], footer: [] }
    };
    const document = prepareDocument(template, { fields: { choice: ' A ' }, rows: [{ choice: ' A ' }] });
    assert.equal(document.data.fields.choice, ' A ');
    assert.equal(document.data.items[0].choice, ' A ');
    assert.equal(documentValues(document.template, document.data).choice, 'Padded');
});

test('invoices preserve quantity and amount precision and reject invalid VAT', () => {
    const initial = prepareDocument();
    assert.equal(calcTotals(initial.data.items).total, 120);
    const row = { desc: 'Service', qty: '5.01', price: '12.30', vat: '20' };
    const prepared = prepareDocument(starterTemplate, { rows: [row] });
    assert.equal(prepared.data.items[0].priceDecimal, '12.30');
    assert.equal(prepared.data.items[0].quantityDecimal, '5.01');
    assert.equal(calcTotals(prepared.data.items).subtotal, 61.62);
    assert.equal(calcTotals(prepared.data.items).total, 73.94);
    assert.throws(() => prepareDocument(starterTemplate, { rows: [{ ...row, vat: null }] }), /Check row 1/);
    assert.throws(() => prepareDocument(starterTemplate, { rows: [{ ...row, price: '12.3001' }] }), /Check row 1|Invalid amount/);
    assert.throws(() => prepareDocument(starterTemplate, { rows: [{ ...row, qty: '1e-9999' }] }), /Check row 1/);
});

test('catalog retains distinct session entries and isolates caller mutations', () => {
    const catalog = createTemplateCatalog();
    assert.deepEqual(catalog.list().map(entry => entry.id), ['starter']);
    const first = catalog.add(record);
    const second = catalog.add(exportTemplate(record, 'yaml'), 'yaml');
    assert.equal(first.label, 'Course record');
    assert.equal(second.label, 'Course record (2)');
    first.template.sections[0].label = 'Changed outside storage';
    assert.equal(catalog.get(first.id).template.sections[0].label, 'Course');
    assert.equal(catalog.remove('starter'), false);
    assert.equal(catalog.remove(first.id), true);
    assert.equal(catalog.get(first.id), undefined);
    assert.deepEqual(createTemplateCatalog().list().map(entry => entry.id), ['starter']);
});

test('JSON import detects duplicate keys including escaped and nested keys', () => {
    const duplicateName = JSON.stringify(record).replace('"name":"Course record"', '"name":"first","name":"second"');
    assert.throws(() => parseTemplate(duplicateName), /Duplicate JSON key: "name"/);
    assert.throws(() => parseValues(String.raw`{"fields":{"serial":"1","\u0073erial":"2"}}`), /Duplicate JSON key: "serial"/);
    assert.throws(() => parseValues(String.raw`{"customFields":{"course":[{"na\u006de":"first","name":"second"}]}}`), /Duplicate JSON key: "name"/);
    assert.deepEqual(parseValues('{"rows":[{"serial":"1"},{"serial":"1"}]}'), {
        rows: [{ serial: '1' }, { serial: '1' }]
    });
});

test('catalog templates stay within the stored size limit', async () => {
    const { validateCatalogTemplate } = await import('../src/catalog-template.mjs');
    const large = structuredClone(starterTemplate);
    large.name = 'x'.repeat(200 * 1024);
    assert.throws(() => validateCatalogTemplate(large), /192 KiB/);
    assert.doesNotThrow(() => validateCatalogTemplate(structuredClone(starterTemplate)));
});

test('the starter template is the PDF Creator example in this repository', async () => {
    const example = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
    const { schemaVersion, ...starter } = starterTemplate;
    assert.equal(schemaVersion, templateSchema.properties.schemaVersion.const);
    assert.deepEqual(starter, example);
});

test('deliveryNote values normalize and reject invalid keys, dates and long numbers', () => {
    const prepared = prepareDocument(starterTemplate, {
        deliveryNote: { number: ' LS-500 ', date: '2026-12-10', address: 'Wien\r\n1010', remark: 'Fragile' }
    });
    assert.deepEqual(prepared.deliveryNote, {
        number: 'LS-500',
        date: '2026-12-10',
        address: 'Wien\n1010',
        remark: 'Fragile'
    });
    assert.throws(() => parseValues('deliveryNote: []'), /Invalid values at deliveryNote/);
    assert.throws(() => parseValues('deliveryNote: { extra: "x" }'), /Invalid values at deliveryNote\.extra/);
    assert.throws(() => parseValues('deliveryNote: { number: false }'), /Invalid values at deliveryNote\.number/);
    assert.throws(() => prepareDocument(starterTemplate, { deliveryNote: { number: 'x'.repeat(101) } }), /at most 100 characters/);
    assert.throws(() => prepareDocument(starterTemplate, { deliveryNote: { date: '2026-02-30' } }), /Check field: Delivery date/);
});

test('invoices allow negative unit prices for credit notes and validate manual totals overrides', () => {
    const halfCent = prepareDocument(starterTemplate, {
        rows: [{ desc: 'Gutschrift', qty: '1.5', unit: 'Stk', price: '-0.01', vat: '20' }]
    });
    assert.equal(calcTotals(halfCent.data.items).subtotal, -0.02);
    assert.equal(calcTotals(halfCent.data.items).total, -0.02);

    const zeroed = prepareDocument(starterTemplate, {
        rows: [
            { desc: 'Positiv', qty: '1', unit: 'Stk', price: '10.00', vat: '0' },
            { desc: 'Storno', qty: '1', unit: 'Stk', price: '-10.00', vat: '0' }
        ]
    });
    const zeroTotals = calcTotals(zeroed.data.items);
    assert.equal(Object.is(zeroTotals.subtotal, -0), false);
    assert.equal(Object.is(zeroTotals.taxes[0][1], -0), false);
    assert.equal(Object.is(zeroTotals.total, -0), false);

    assert.throws(() => prepareDocument(starterTemplate, { rows: [{ desc: 'Bad qty', qty: '-1', unit: 'Stk', price: '-10.00', vat: '20' }] }), /Check row 1/);
    assert.throws(() => prepareDocument(starterTemplate, { rows: [{ desc: 'Bad cent', qty: '1', unit: 'Stk', price: '-12.345', vat: '20' }] }), /Check row 1/);

    const withTotals = prepareDocument(starterTemplate, {
        rows: [{ desc: 'Gutschrift', qty: '2', unit: 'Stk', price: '-50.00', vat: '20' }],
        totals: { subtotal: '-95.00', tax: '-19.00', total: '-114.00' }
    });
    assert.deepEqual({ ...withTotals.data.totals }, { subtotal: -95, tax: -19, total: -114 });

    const partialTotals = prepareDocument(starterTemplate, { totals: { total: '119.00' } });
    assert.deepEqual({ ...partialTotals.data.totals }, { total: 119 });

    assert.throws(() => parseValues('totals: []'), /Invalid values at totals/);
    assert.throws(() => parseValues('totals: { extra: "1.00" }'), /Invalid values at totals\.extra/);
    assert.throws(() => parseValues('totals: { subtotal: true }'), /Invalid values at totals\.subtotal/);
    assert.throws(() => prepareDocument(starterTemplate, { totals: { subtotal: '12.345' } }), /Invalid manual total/);
    assert.throws(() => prepareDocument(starterTemplate, { totals: { tax: '1e16' } }), /Invalid manual total/);
    assert.throws(() => prepareDocument(record, { fields: { serial: 'SN-1' }, totals: { total: '10.00' } }), /Manual totals require an invoice table/);

    assert.equal(prepareDocument(starterTemplate).data.currency, 'EUR');
    assert.equal(prepareDocument(starterTemplate, { currency: 'USD' }).data.currency, 'USD');
    assert.equal(prepareDocument(starterTemplate, { currency: '' }).data.currency, '');
    assert.equal(prepareDocument(starterTemplate, { currency: null }).data.currency, '');
    assert.equal(prepareDocument({ ...starterTemplate, table: { ...starterTemplate.table, currency: null } }).data.currency, '');
    assert.throws(() => parseValues('currency: true'), /Invalid values at currency/);
    assert.throws(() => prepareDocument(starterTemplate, { currency: 1 }), /Invalid values at currency/);
    assert.throws(() => prepareDocument(starterTemplate, { currency: 'JPY' }), /two decimal places/);
    assert.throws(() => prepareDocument(record, { fields: { serial: 'SN-1' }, currency: 'USD' }), /Currency requires an invoice table/);
});
