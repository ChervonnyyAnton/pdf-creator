import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { stringify } from 'yaml';
import { createDocument } from '../local/create.mjs';
import { readValues } from '../local/inputs.mjs';
import { withLocalPage } from '../local/site.mjs';

const exec = promisify(execFile);
const field = (id, label, type, options = {}) => ({ id, label, type, ...options });
const template = {
    name: 'Lab record',
    filename: 'Record-{{serial}}',
    sections: [{
        id: 'details',
        label: 'Details',
        fields: [
            field('serial', 'Serial number', 'text', { required: true }),
            field('notes', 'Notes', 'textarea'),
            field('count', 'Count', 'number'),
            field('recordDate', 'Date', 'date'),
            field('status', 'Status', 'select', { options: [{ value: 'ready', label: 'Ready to file' }] }),
            field('email', 'Email', 'email'),
            field('phone', 'Phone', 'phone'),
            field('mobile', 'Mobile', 'tel')
        ]
    }],
    toggles: {
        showNotes: { label: 'Show notes', checked: false },
        showTable: { label: 'Show samples', checked: true }
    },
    customFields: { enabled: true, sectionIds: ['details'], maxFields: 1 },
    table: {
        label: 'Samples',
        columns: [
            field('sample', 'Sample', 'text', { required: true }),
            field('amount', 'Amount', 'number'),
            field('quality', 'Quality', 'select', { options: [{ value: 'high', label: 'High' }] })
        ],
        rows: [{ sample: 'Starter row', amount: '1' }]
    },
    layout: {
        header: [{ text: 'Laboratory record', style: 'heading' }],
        body: [
            'Serial {{serial}}',
            { text: '{{notes}}', when: 'showNotes' },
            'Count {{count}} | Date {{recordDate}} | {{status}}',
            '{{email}} | {{phone}} | {{mobile}}',
            { table: true, when: 'showTable' },
            { customFields: true }
        ],
        footer: ['End of record']
    }
};
const values = {
    fields: {
        serial: '00152020260240000001',
        notes: 'Optional multiline note\nSecond line',
        count: '15',
        recordDate: '2026-10-24',
        status: 'ready',
        email: 'lab@example.com',
        phone: '+43123456789',
        mobile: '+436501234567'
    },
    toggles: { showNotes: true },
    rows: [
        { sample: 'Specimen A', amount: '1', quality: 'high' },
        { sample: 'Specimen B', amount: '2', quality: 'high' }
    ],
    customFields: { details: [{ name: 'Origin', value: 'North lab' }] }
};

test('JSON and YAML value readers preserve text and reject inexact numbers', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-input-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const json = join(dir, 'values.json');
    const yaml = join(dir, 'values.yaml');
    await writeFile(json, '{"fields":{"n":1.20,"note":"00152020260240000001"}}');
    await writeFile(yaml, 'fields: { n: 1.20, note: "00152020260240000001" }');
    assert.deepEqual(await readValues({ valuesPath: json }), await readValues({ valuesPath: yaml }));
    for (const raw of ['9007199254740993', '1.0000000000000001', '1e500']) {
        await writeFile(json, '{"fields":{"n":' + raw + '}}');
        await writeFile(yaml, 'fields: { n: ' + raw + ' }');
        await assert.rejects(readValues({ valuesPath: json }), /Unrepresentable number/);
        await assert.rejects(readValues({ valuesPath: yaml }), /Unrepresentable number/);
    }
    await assert.rejects(readValues({ values: { fields: { n: 3 } } }), /Invalid values at fields.n/);
    await assert.rejects(readValues({ values: {}, valuesPath: json }), /either values or valuesPath/);
});

test('local output matches a manually completed browser form, including custom values and rows', { timeout: 60_000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-parity-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const templatePath = join(dir, 'record.json');
    const valuesPath = join(dir, 'values.yaml');
    const outputPath = join(dir, 'local.pdf');
    const browserPath = join(dir, 'browser.pdf');
    await writeFile(templatePath, JSON.stringify(template));
    await writeFile(valuesPath, stringify(values));

    const output = await createDocument({ templatePath, valuesPath, outputPath });
    assert.equal(output.filename, 'Record-00152020260240000001.pdf');
    await withLocalPage(async page => {
        await page.locator('#patternSelect option').first().waitFor({ state: 'attached' });
        await page.getByLabel('Load template (YAML or JSON)', { exact: true }).setInputFiles(templatePath);
        await page.locator('#patternSelect option:checked').filter({ hasText: 'Lab record' }).waitFor({ state: 'attached' });
        await page.getByRole('button', { name: 'Show optional fields' }).click();
        for (const definition of template.sections[0].fields) {
            const control = page.getByLabel(definition.label, { exact: true });
            if (definition.type === 'select') await control.selectOption(values.fields[definition.id]);
            else await control.fill(values.fields[definition.id]);
        }
        await page.getByRole('checkbox', { name: 'Show notes' }).check();
        await page.getByRole('button', { name: 'Remove row' }).click();
        for (const [index, row] of values.rows.entries()) {
            await page.getByRole('button', { name: 'Add row' }).click();
            const editor = page.getByRole('group', { name: 'Row ' + (index + 1), exact: true });
            await editor.getByLabel('Sample', { exact: true }).fill(row.sample);
            await editor.getByLabel('Amount', { exact: true }).fill(row.amount);
            await editor.getByLabel('Quality', { exact: true }).selectOption(row.quality);
        }
        await page.getByRole('button', { name: 'Add field' }).click();
        await page.getByLabel('Field name', { exact: true }).fill('Origin');
        await page.getByLabel('Field value', { exact: true }).fill('North lab');
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Download PDF', exact: true }).click()
        ]);
        assert.equal(download.suggestedFilename(), output.filename);
        await download.saveAs(browserPath);
    });

    const text = async path => (await exec('pdftotext', ['-layout', path, '-'])).stdout;
    const rendered = await text(outputPath);
    assert.equal(rendered, await text(browserPath));
    const raster = async path => (await exec('pdftoppm', [
        '-r', '90', '-png', '-singlefile', path
    ], { encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 })).stdout;
    const pixels = await raster(outputPath);
    assert.ok(pixels.length > 1000);
    assert.deepEqual(pixels, await raster(browserPath));
    for (const visible of [
        values.fields.serial, 'Optional multiline note', 'Second line', 'Ready to file',
        values.fields.email, values.fields.phone, values.fields.mobile, 'Specimen A', 'Specimen B', 'North lab'
    ]) assert.ok(rendered.includes(visible), 'Missing PDF text: ' + visible);
    assert.doesNotMatch(rendered, /Starter row/);
    const hidden = join(dir, 'hidden.pdf');
    const hiddenValues = { ...values, rows: [], toggles: { showNotes: false, showTable: false } };
    await createDocument({ templatePath, values: hiddenValues, outputPath: hidden });
    assert.doesNotMatch(await text(hidden), /Optional multiline note|Starter row|Specimen A|Specimen B/);
});

test('a test signature from the values file matches the browser form byte for byte', { timeout: 60_000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-signature-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const outputPath = join(dir, 'local.pdf');
    const testSignature = { signer: 'Max Mustermann', signedAt: '2026-12-07T10:15:00Z', style: 'realistic' };
    await createDocument({ values: { testSignature }, outputPath });
    const browser = await withLocalPage(async page => {
        await page.locator('#patternSelect option').first().waitFor({ state: 'attached' });
        await page.getByLabel('Add an invalid test signature').check();
        await page.getByLabel('Signer', { exact: true }).fill(testSignature.signer);
        await page.getByLabel('Signing time (UTC)').fill(testSignature.signedAt);
        await page.getByLabel('Style', { exact: true }).selectOption('realistic');
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Download PDF', exact: true }).click()
        ]);
        return readFile(await download.path());
    });
    assert.deepEqual(await readFile(outputPath), browser);
    const report = (await exec('pdfsig', [outputPath])).stdout;
    assert.match(report, /Signature is Valid/);
    assert.match(report, /Certificate issuer is unknown/);
    await assert.rejects(createDocument({ values: { testSignature: { signer: 'Max', signedAt: 'tomorrow' } }, outputPath: join(dir, 'bad.pdf') }),
        /Invalid values at testSignature\.signedAt/);
    await assert.rejects(createDocument({ values: { testSignature: { signer: 'Max', style: 'real' } }, outputPath: join(dir, 'bad.pdf') }),
        /Invalid values at testSignature\.style/);
});

test('invalid template bytes and form input fail before the output file is created', { timeout: 60_000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-invalid-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const templatePath = join(dir, 'record.json');
    const invalidTemplate = join(dir, 'invalid.json');
    const outputPath = join(dir, 'invalid.pdf');
    await writeFile(templatePath, JSON.stringify(template));
    await writeFile(invalidTemplate, JSON.stringify(template).replace('"maxFields":1', '"maxFields":9007199254740993'));
    await assert.rejects(createDocument({ templatePath: invalidTemplate, values, outputPath }), /supported numeric precision/);

    const fail = (patch, pattern) => assert.rejects(createDocument({ templatePath, values: { ...values, ...patch }, outputPath }), pattern);
    await fail({ fields: { ...values.fields, serial: null } }, /Check field: Serial number/);
    await fail({ fields: { ...values.fields, email: 'invalid' } }, /Check field: Email/);
    await fail({ fields: { ...values.fields, status: 'unknown' } }, /Invalid value for field status/);
    await fail({ fields: { unknown: 'unknown' } }, /Unknown field: unknown/);
    await fail({ toggles: { unknown: false } }, /Unknown toggle: unknown/);
    await fail({ rows: [{ unknown: 'unknown' }] }, /Unknown column unknown in row 1/);
    await fail({ rows: [] }, /Add at least one row/);
    await fail({ customFields: { details: [values.customFields.details[0], {}] } }, /Custom field limit reached/);
    await assert.rejects(access(outputPath), { code: 'ENOENT' });
});

test('an output path is checked before the browser starts', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'pdf-creator-output-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const existing = join(directory, 'taken.pdf');
    await writeFile(existing, 'x');
    await assert.rejects(createDocument({ outputPath: join(directory, 'invoice.txt') }), /\.pdf extension/);
    await assert.rejects(createDocument({ outputPath: existing }), /Output already exists/);
});

test('the CLI produces the same bytes as PDF Engine for the starter invoice', { timeout: 60_000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-engine-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const fixtures = new URL('../engine/tests/fixtures/', import.meta.url);
    const outputPath = join(dir, 'invoice.pdf');
    await createDocument({ valuesPath: new URL('v2.1.0/invoice-values.yaml', fixtures).pathname, outputPath });
    // engine/tests/parity.mjs checks that the engine reproduces this reference byte for byte.
    assert.deepEqual(await readFile(outputPath), await readFile(new URL('v3.0.0/invoice.pdf', fixtures)));
});

test('a delivery note from the values file matches the browser form and PDF Engine byte for byte', { timeout: 60_000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-delivery-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const outputPath = join(dir, 'delivery.pdf');
    const fields = { invDate: '2026-12-10' };
    const deliveryNote = {
        number: 'LS-2026-77',
        date: '2026-12-10',
        address: 'Baustelle West, 5020 Salzburg',
        remark: 'Bitte vor Anlieferung anrufen'
    };
    await createDocument({ values: { fields, deliveryNote }, outputPath });
    const browser = await withLocalPage(async page => {
        await page.locator('#patternSelect option').first().waitFor({ state: 'attached' });
        await page.locator('#invDate').fill(fields.invDate);
        await page.getByLabel('Add Lieferschein page').check();
        await page.getByLabel('Delivery note number').fill(deliveryNote.number);
        await page.getByLabel('Delivery date').fill(deliveryNote.date);
        await page.getByLabel('Delivery address (if different)').fill(deliveryNote.address);
        await page.getByLabel('Delivery remarks').fill(deliveryNote.remark);
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Download PDF', exact: true }).click()
        ]);
        return readFile(await download.path());
    });
    const reference = await readFile(new URL('../engine/tests/fixtures/v3.3.0/delivery-note.pdf', import.meta.url));
    assert.deepEqual(await readFile(outputPath), browser);
    assert.deepEqual(browser, reference);
    await assert.rejects(createDocument({ values: { deliveryNote: { date: 'invalid' } }, outputPath: join(dir, 'bad.pdf') }),
        /Invalid value for delivery note date/);
});

test('a credit note with negative price and manual totals matches the browser and PDF Engine byte for byte', { timeout: 60_000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'pdf-creator-credit-note-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const fixtures = new URL('../engine/tests/fixtures/credit-note/', import.meta.url);
    const outputPath = join(dir, 'credit-note.pdf');
    await createDocument({ valuesPath: new URL('values.yaml', fixtures).pathname, outputPath });

    const browser = await withLocalPage(async page => {
        await page.locator('#patternSelect option').first().waitFor({ state: 'attached' });
        await page.locator('#invNumber').fill('GS-2026-01');
        await page.locator('#invDate').fill('2026-12-10');
        await page.locator('[data-column="desc"]').first().fill('Gutschrift Rücksendung');
        await page.locator('[data-column="qty"]').first().fill('2');
        await page.locator('[data-column="price"]').first().fill('-50.00');
        await page.locator('[data-column="vat"]').first().selectOption('20');
        await page.locator('#autoTotalsCheckbox').uncheck();
        await page.locator('#manualSubtotal').fill('-95.00');
        await page.locator('#manualTax').fill('-19.00');
        await page.locator('#manualTotal').fill('-114.00');
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Download PDF', exact: true }).click()
        ]);
        return readFile(await download.path());
    });
    const reference = await readFile(new URL('credit-note.pdf', fixtures));
    assert.deepEqual(await readFile(outputPath), browser);
    assert.deepEqual(browser, reference);

    const autoOnlyPath = join(dir, 'credit-auto.pdf');
    await createDocument({
        values: {
            fields: { invDate: '2026-12-10' },
            rows: [{ desc: 'Gutschrift auto', qty: '1', unit: 'Stk', price: '-30.00', vat: '20' }]
        },
        outputPath: autoOnlyPath
    });
    assert.ok((await readFile(autoOnlyPath)).length > 0);
    await assert.rejects(createDocument({
        values: { totals: { subtotal: '12.345' } },
        outputPath: join(dir, 'bad-total.pdf')
    }), /Invalid manual total|Check/);

    const noCurrencyPath = join(dir, 'no-currency.pdf');
    await createDocument({ valuesPath: new URL('no-currency-values.yaml', fixtures).pathname, outputPath: noCurrencyPath });
    const noCurrencyBrowser = await withLocalPage(async page => {
        await page.locator('#patternSelect option').first().waitFor({ state: 'attached' });
        await page.locator('#invNumber').fill('GS-NC-01');
        await page.locator('#invDate').fill('2026-12-10');
        await page.locator('#invoiceCurrency').selectOption('');
        await page.locator('[data-column="desc"]').first().fill('Gutschrift ohne Währung');
        await page.locator('[data-column="qty"]').first().fill('2');
        await page.locator('[data-column="price"]').first().fill('-50.00');
        await page.locator('[data-column="vat"]').first().selectOption('20');
        await page.locator('#addLineItemButton').click();
        const row2 = page.locator('.line-item').nth(1);
        await row2.locator('[data-column="desc"]').fill('Zuschlag');
        await row2.locator('[data-column="qty"]').fill('1');
        await row2.locator('[data-column="unit"]').selectOption('Stk');
        await row2.locator('[data-column="price"]').fill('10.00');
        await row2.locator('[data-column="vat"]').selectOption('20');
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: 'Download PDF', exact: true }).click()
        ]);
        return readFile(await download.path());
    });
    const noCurrencyReference = await readFile(new URL('no-currency.pdf', fixtures));
    assert.deepEqual(await readFile(noCurrencyPath), noCurrencyBrowser);
    assert.deepEqual(noCurrencyBrowser, noCurrencyReference);

    await assert.rejects(createDocument({
        values: { currency: 'JPY' },
        outputPath: join(dir, 'bad-currency.pdf')
    }), /two decimal places/);
});
