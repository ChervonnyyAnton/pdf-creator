import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { exportTemplate, generatePdf, parseTemplate, parseValues, starterTemplate } from '../src/index.mjs';

const artifacts = process.env.PDF_E2E_OUTPUT ?? await mkdtemp(join(tmpdir(), 'pdf-creator-e2e-'));
await mkdir(artifacts, { recursive: true });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const extract = (name, args) => execFileSync(name, args, { encoding: 'utf8' });
const sampleLink = 'https://example.test/dispatch?id=QA-42';

async function render(label, template, values) {
    const original = generatePdf({ template, values });
    const output = join(artifacts, label + '.pdf');
    await writeFile(output, original.bytes);
    const explicit = generatePdf({ template: parseTemplate(exportTemplate(template, 'json')), values: parseValues(JSON.stringify(values), 'json') });
    const yaml = generatePdf({ template: parseTemplate(exportTemplate(template, 'yaml'), 'yaml'), values });
    assert.equal(sha(original.bytes), sha(explicit.bytes));
    assert.equal(sha(original.bytes), sha(yaml.bytes));
    return {
        ...original, output,
        text: extract('pdftotext', ['-layout', output, '-']),
        info: extract('pdfinfo', [output]),
        links: extract('pdfinfo', ['-url', output]),
        pages: +extract('pdfinfo', [output]).match(/^Pages:\s+(\d+)/m)[1],
    };
}

const dispatch = {
    schemaVersion: 1,
    name: 'Equipment dispatch',
    filename: 'Dispatch:{{serial}}.pdf',
    locale: 'de-AT',
    page: { size: 'a4', orientation: 'landscape' },
    margin: { left: 18, right: 12, top: 10, bottom: 17 },
    sections: [
        { id: 'dispatch', label: 'Dispatch', fields: [
            { id: 'serial', type: 'text', label: 'Serial', required: true, validation: '^00[0-9]+$' },
            { id: 'remarks', type: 'textarea', label: 'Remarks' },
            { id: 'count', type: 'number', label: 'Quantity', min: 0.25, max: 10, step: 0.5 },
            { id: 'delivery', type: 'date', label: 'Delivery date' },
        ] },
        { id: 'recipient', label: 'Recipient', fields: [
            { id: 'email', type: 'email', label: 'Email' },
            { id: 'office', type: 'phone', label: 'Office' },
            { id: 'mobile', type: 'tel', label: 'Mobile' },
            { id: 'status', type: 'select', label: 'Status', options: [{ label: 'Ready for collection', value: 'ready' }, { label: 'Hold', value: 'hold' }] },
        ] },
    ],
    toggles: { showNotice: { label: 'Show notice', checked: false }, showTable: { label: 'Show stock', checked: true } },
    table: {
        label: 'Stock',
        columns: [
            { id: 'equipment', label: 'Equipment', heading: 'Inventory asset', type: 'text', required: true },
            { id: 'handling', label: 'Handling', type: 'select', options: [{ value: 'dry', label: 'Keep dry' }, { value: 'cold', label: 'Keep cool' }] },
        ],
        rows: [{ equipment: 'DEFAULT-STOCK' }],
    },
    customFields: { enabled: true, sectionIds: ['dispatch'], maxFields: 2 },
    layout: {
        header: [{ text: 'Equipment dispatch', align: 'center', style: 'heading' }],
        body: [
            { columns: [
                { sections: [{ text: 'Serial {{serial}}', style: 'label' }, '{{delivery}}', 'Count {{count}}'] },
                { sections: ['{{email}}', '{{office}}', '{{mobile}}'] },
                { sections: [{ text: '{{status}}', align: 'right' }, { text: 'Keep upright', style: 'notice', when: 'showNotice' }] },
            ] },
            { text: '{{remarks}}', style: 'small', when: 'remarks' },
            { table: true, when: 'showTable' },
            { customFields: true },
        ],
        footer: [{ columns: [null, { text: 'Dispatch details', align: 'center', link: sampleLink }, 'Warehouse receiving'] }],
    },
};
const values = {
    fields: {
        serial: '0009007199254740993', remarks: 'Fragile equipment.\r\nCheck seals after receipt.',
        count: '9.75', delivery: '2024-02-29', email: 'receiving+local@example.test',
        office: '+43 1 555 0180', mobile: '+43 660 555 0200', status: 'ready',
    },
    toggles: { showNotice: true },
    rows: [{ equipment: 'QA-CRATE-42', handling: 'cold' }, { equipment: 'QA-CRATE-43' }],
    customFields: { dispatch: [{ name: 'Handover', value: 'Loading bay C' }] },
};

test('dispatch workflow renders every document field, layout switch and link from equivalent JSON and YAML templates', async () => {
    const result = await render('dispatch-complete', dispatch, values);
    for (const phrase of [
        values.fields.serial, '29.02.2024', 'Count 9.75', values.fields.email, values.fields.office,
        values.fields.mobile, 'Ready for collection', 'Keep upright', 'Check seals after receipt.',
        'QA-CRATE-42', 'QA-CRATE-43', 'Keep cool', 'Keep dry', 'Handover: Loading bay C', 'Dispatch details',
    ]) assert.ok(result.text.includes(phrase), phrase);
    assert.ok(!result.text.includes('DEFAULT-STOCK'));
    assert.ok(result.links.includes(sampleLink));
    assert.equal(result.filename, 'Dispatch_0009007199254740993.pdf');
    assert.match(result.info, /841\.89 x 595\.28 pts/);
    const hidden = await render('dispatch-hidden', dispatch, {
        fields: { ...values.fields, email: null, remarks: null }, toggles: { showTable: false }, rows: [],
    });
    for (const phrase of ['Keep upright', 'Dispatch details', 'receiving+local', 'Fragile equipment', 'Inventory asset']) {
        assert.equal(hidden.text.includes(phrase), phrase === 'Dispatch details', phrase);
    }
    const defaults = await render('dispatch-defaults', dispatch, { fields: { serial: '002222' } });
    assert.match(defaults.text, /DEFAULT-STOCK/);
    assert.match(defaults.text, /Ready for collection/);
});

test('a condition uses the selected value even when its display label is empty', async () => {
    const template = {
        name: 'Conditional table',
        fields: [{ id: 'choice', type: 'select', label: 'Choice', options: [
            { value: 'ready', label: '' },
            { value: '', label: 'No table' },
        ] }],
        table: { columns: [{ id: 'item', type: 'text', label: 'Item' }] },
        layout: {
            header: [], body: ['Report', { text: 'Selected section', when: 'choice' }, { table: true, when: 'choice' }], footer: []
        }
    };
    assert.throws(() => generatePdf({ template, values: { rows: [] } }), /Add at least one row/);
    const visible = await render('conditional-value', template, { rows: [{ item: 'Visible item' }] });
    assert.match(visible.text, /Selected section/);
    assert.match(visible.text, /Visible item/);
    const hidden = await render('conditional-empty', template, { fields: { choice: '' }, rows: [] });
    assert.doesNotMatch(hidden.text, /Selected section|Item/);
});

test('visible form errors reject requests before emitting a PDF', () => {
    for (const [field, invalid, label] of [
        ['serial', null, 'Serial'], ['serial', '100', 'Serial'], ['count', '0', 'Quantity'],
        ['count', '10.25', 'Quantity'], ['count', '0.5', 'Quantity'], ['count', 'Infinity', 'Quantity'],
        ['delivery', '2023-02-29', 'Delivery date'], ['email', 'example @test', 'Email'],
        ['status', 'manufactured-value', 'Status'],
    ]) assert.throws(() => generatePdf({ template: dispatch, values: { ...values, fields: { ...values.fields, [field]: invalid } } }),
        { message: 'Check field: ' + label });
    const invalidRequests = [
        [{ ...values, rows: [] }, /Add at least one row/],
        [{ ...values, rows: [{ equipment: null }] }, /Check row 1/],
        [{ ...values, rows: [{ equipment: 'box', handling: 'unsupported' }] }, /Check row 1/],
        [{ ...values, fields: { ...values.fields, undefinedField: 'x' } }, /Unknown field/],
        [{ ...values, toggles: { undefinedToggle: true } }, /Unknown toggle/],
        [{ ...values, rows: [{ equipment: 'box', price: '12' }] }, /Unknown column/],
        [{ ...values, customFields: { recipient: [{}] } }, /unavailable/],
        [{ ...values, customFields: { dispatch: [{}, {}, {}] } }, /Custom field limit/],
    ];
    for (const [input, error] of invalidRequests) {
        assert.throws(() => generatePdf({ template: dispatch, values: input }), error);
    }
});

test('invalid configured ranges and steps are rejected before a document is rendered', () => {
    for (const [options, error] of [
        [{ min: 'unknown' }, /Invalid numeric range/],
        [{ max: 'unknown' }, /Invalid numeric range/],
        [{ min: 9, max: 2 }, /Invalid numeric range/],
        [{ step: 'unknown' }, /Invalid numeric step/],
        [{ step: -1 }, /Invalid numeric step/],
        [{ step: 0 }, /Invalid numeric step/],
        [{ step: '1e500' }, /Invalid numeric step/],
    ]) {
        const template = {
            name: 'Stock count',
            fields: [{ id: 'quantity', label: 'Quantity', type: 'number', ...options }],
            layout: { header: [], body: ['Count {{quantity}}'], footer: [] },
        };
        assert.throws(() => generatePdf({ template, values: { fields: { quantity: '4' } } }), error);
    }
});

test('multi-page tables retain each row, each horizontal column group and the document tail', async () => {
    const table = {
        label: 'Stock report',
        columns: Array.from({ length: 10 }, (_, n) => ({ id: 'cell' + n, type: 'text', label: 'C' + n })),
    };
    const rows = Array.from({ length: 34 }, (_, row) => Object.fromEntries(table.columns.map(({ id }, col) => [id, 'R' + row + 'C' + col])));
    const template = {
        name: 'Compact stock report', page: { size: 'a6', orientation: 'portrait' }, table,
        layout: {
            header: [{ text: 'Stock report', style: 'heading' }],
            body: [{ table: true }, 'End of stock report'],
            footer: [{ text: 'Receiving signature', style: 'small', align: 'right' }],
        },
    };
    const rendered = await render('stock-multipage', template, { rows });
    assert.ok(rendered.pages >= 4, 'expected pagination in both axes');
    for (const entry of rows.flatMap(row => Object.values(row))) {
        assert.equal([...rendered.text.matchAll(new RegExp('\\b' + entry + '\\b', 'g'))].length, 1, entry);
    }
    assert.equal(rendered.text.match(/End of stock report/g)?.length, 1);
    assert.equal(rendered.text.match(/Receiving signature/g)?.length, 1);
    for (const page of rendered.text.split('\f').filter((_, index) => index < rendered.pages)) {
        assert.ok(page.trim(), 'every output page contains text');
    }
});

test('invoice generated with 0/10/20 percent tax and half-cent rounding matches payable cents', async () => {
    const template = structuredClone(starterTemplate);
    template.locale = 'en-US';
    template.table.currency = 'USD';
    const rows = [
        { desc: 'Local delivery', qty: '5.01', unit: 'h', price: '12.30', vat: '20' },
        { desc: 'Handling', qty: '0.5', unit: 'h', price: '0.01', vat: '10' },
        { desc: 'Exempt', qty: '1', unit: 'h', price: '5.00', vat: '0' },
    ];
    const invoice = await render('invoice-tax-brackets', template, {
        fields: { invDate: '2026-03-16', invNumber: 'QA-FIN-01' },
        toggles: { disclaimer: false }, rows,
    });
    assert.match(invoice.text, /\$73\.94/);
    assert.match(invoice.text, /\$78\.95/);
    for (const bad of [{ qty: '-1' }, { price: '0.001' }, { vat: '99999999999' }, { qty: '9007199254740993' }]) {
        assert.throws(() => generatePdf({ template, values: { rows: [{ ...rows[0], ...bad }] } }), /Check row|Invalid amount/);
    }
});

test('empty documents, an unsupported glyph and malformed document templates fail explicitly', () => {
    const minimal = { name: 'Edge', layout: { header: [], body: ['Document'], footer: [] } };
    const cases = [
        [{ ...minimal, schemaVersion: 9 }, /Unsupported template schema/],
        [{ ...minimal, page: { orientation: 'diagonal' } }, /orientation/],
        [{ ...minimal, margin: { left: '12' } }, /margins/],
        [{ ...minimal, fields: [], sections: [] }, /either fields or sections/],
        [{ ...minimal, layout: { header: [], body: [{ text: 'Read', link: 'javascript:void(0)' }], footer: [] } }, /Invalid link/],
        [{ ...minimal, layout: { header: [], body: [{ text: 'Label', when: 'unknown' }], footer: [] } }, /Unknown condition/],
        [{ ...minimal, layout: { header: [], body: [{ totals: true }], footer: [] } }, /Invoice table is missing/],
        [{ ...minimal, layout: { header: [], body: [{ columns: ['A', 'B', 'C', 'D'] }], footer: [] } }, /three columns/],
        [{ ...minimal, layout: { header: [], body: ['    ', null], footer: [] } }, /Add content/],
        [{ ...minimal, layout: { header: [], body: ['Unsupported 🧪'], footer: [] } }, /PDF font does not support/],
    ];
    for (const [template, error] of cases) assert.throws(() => generatePdf({ template }), error);
});
