import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { chromium, firefox, webkit } from 'playwright';
import { PDFDocument, PDFName } from 'pdf-lib';
import { editPdf, generatePdf, inspectPdf, parseTemplate, starterTemplate } from '../src/index.mjs';

const html = new URL('../dist/offline/index.html', import.meta.url);
const fixture = fileURLToPath(new URL('./fixtures/v2.1.0/invoice.pdf', import.meta.url));
const localizedInvoice = structuredClone(starterTemplate);
localizedInvoice.name = 'Swiss formatting';
localizedInvoice.locale = 'fr-CH';
localizedInvoice.sections.find(section => section.id === 'details').fields.find(field => field.id === 'invDate').default = '2026-03-07';
localizedInvoice.table.rows[0].price = 12789.37;
const templateValue = {
    schemaVersion: 1,
    name: 'Release proof',
    filename: 'Proof-{{recipient}}',
    fields: [
        { id: 'recipient', label: 'Recipient', type: 'text', required: true },
        { id: 'remark', label: 'Remark', type: 'text' }
    ],
    toggles: { showRemark: { label: 'Show remark', checked: false } },
    customFields: { enabled: true },
    layout: {
        header: [{ text: 'Portable PDF', style: 'heading' }],
        body: ['For {{recipient}}', { text: '{{remark}}', when: 'showRemark' }, { customFields: true }],
        footer: ['PDF Engine proof']
    }
};
const rawTemplate = Buffer.from(JSON.stringify(templateValue));
const values = {
    fields: { recipient: 'Wien, Österreich', remark: 'A visible optional remark' },
    toggles: { showRemark: true },
    customFields: { documentFields: [{ name: 'Project', value: 'Offline' }] }
};

async function signedSource() {
    const document = await PDFDocument.create({ updateMetadata: false });
    document.addPage([320, 480]);
    const { context } = document;
    const signature = context.register(context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] }));
    const field = context.register(context.obj({ FT: 'Sig', V: signature }));
    document.catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [field] }));
    return Buffer.from(await document.save());
}

async function download(page) {
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const file = await event;
    return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

for (const [type, details] of [
    [chromium, { viewport: { width: 1440, height: 900 } }],
    [firefox, { viewport: { width: 1280, height: 850 } }],
    [webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]
]) {
    test(`standalone HTML works offline and matches Node in ${type.name()}`, { timeout: 90_000 }, async t => {
        const browser = await type.launch();
        try {
            const page = await browser.newPage({ offline: true, ...details });
            const network = [];
            const errors = [];
            page.on('request', request => { if (/^https?:/i.test(request.url())) network.push(request.url()); });
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(html.href, { waitUntil: 'load' });
            await page.getByRole('heading', { name: 'Create a PDF' }).waitFor();
            assert.equal(await page.locator('#template-select option').count(), 1);
            await page.locator('#template-file').setInputFiles({ name: 'proof.json', mimeType: 'application/json', buffer: rawTemplate });
            await page.getByLabel('Recipient', { exact: true }).waitFor();
            await page.locator('#refresh').click();
            await page.getByText('Check field: Recipient', { exact: true }).waitFor();
            await page.getByLabel('Recipient', { exact: true }).fill(values.fields.recipient);
            await page.getByLabel('Remark', { exact: true }).fill(values.fields.remark);
            await page.getByLabel('Show remark', { exact: true }).check();
            await page.getByRole('button', { name: 'Add field' }).click();
            await page.getByLabel('Name', { exact: true }).fill('Project');
            await page.getByLabel('Value', { exact: true }).fill('Offline');
            await page.locator('#refresh').click();
            await page.locator('#canvas-wrap').waitFor();
            const render = generatePdf({ template: parseTemplate(rawTemplate.toString(), 'json'), values });
            const exported = await download(page);
            assert.equal(exported.name.normalize('NFC').replaceAll(' ', '_'), render.filename.normalize('NFC').replaceAll(' ', '_'));
            assert.deepEqual(exported.bytes, Buffer.from(render.bytes));

            await page.getByLabel('Add Lieferschein page', { exact: true }).check();
            await page.getByLabel('Delivery note number', { exact: true }).fill('LS-WEB-1');
            await page.getByLabel('Delivery date', { exact: true }).fill('2026-12-12');
            await page.getByLabel('Delivery address (if different)', { exact: true }).fill('Salzburg Lager');
            await page.getByLabel('Delivery remarks', { exact: true }).fill('Frei Haus');
            const withDelivery = await download(page);
            const expectedDelivery = generatePdf({
                template: parseTemplate(rawTemplate.toString(), 'json'),
                values: {
                    ...values,
                    deliveryNote: { number: 'LS-WEB-1', date: '2026-12-12', address: 'Salzburg Lager', remark: 'Frei Haus' }
                }
            });
            assert.deepEqual(withDelivery.bytes, Buffer.from(expectedDelivery.bytes));

            for (const [locale, name] of [['fr-CH', 'Swiss formatting'], ['az', 'Azerbaijani formatting']]) {
                const template = { ...localizedInvoice, locale, name };
                await page.locator('#template-file').setInputFiles({
                    name: `invoice-${locale}.json`,
                    mimeType: 'application/json',
                    buffer: Buffer.from(JSON.stringify(template))
                });
                await page.getByText(`Loaded ${name}.`, { exact: true }).waitFor();
                const localized = await download(page);
                assert.deepEqual(localized.bytes, Buffer.from(generatePdf({ template }).bytes),
                    `${locale} dates and currency must match Node on every browser`);
            }
            const azTemplate = { ...localizedInvoice, locale: 'az', name: 'Azerbaijani formatting' };
            await page.locator('.table-rows').getByLabel('Net unit price', { exact: true }).first().fill('-100.00');
            await page.locator('#totals-auto').uncheck();
            assert.equal(await page.locator('#field-manual-subtotal').inputValue(), '-100.00');
            assert.equal(await page.locator('#field-manual-tax').inputValue(), '-20.00');
            assert.equal(await page.locator('#field-manual-total').inputValue(), '-120.00');
            await page.locator('#field-manual-subtotal').fill('-80.00');
            await page.locator('#field-manual-tax').fill('-16.00');
            await page.locator('#field-manual-total').fill('-96.00');
            const creditNote = await download(page);
            assert.deepEqual(creditNote.bytes, Buffer.from(generatePdf({
                template: azTemplate,
                values: {
                    rows: [{ ...azTemplate.table.rows[0], qty: String(azTemplate.table.rows[0].qty), price: '-100.00' }],
                    totals: { subtotal: '-80.00', tax: '-16.00', total: '-96.00' }
                }
            }).bytes));
            await page.locator('#field-invoice-currency').selectOption('');
            const noCurrency = await download(page);
            assert.deepEqual(noCurrency.bytes, Buffer.from(generatePdf({
                template: azTemplate,
                values: {
                    currency: '',
                    rows: [{ ...azTemplate.table.rows[0], qty: String(azTemplate.table.rows[0].qty), price: '-100.00' }],
                    totals: { subtotal: '-80.00', tax: '-16.00', total: '-96.00' }
                }
            }).bytes));
            await page.locator('#field-invoice-currency').selectOption('USD');
            const usdCurrency = await download(page);
            assert.deepEqual(usdCurrency.bytes, Buffer.from(generatePdf({
                template: azTemplate,
                values: {
                    currency: 'USD',
                    rows: [{ ...azTemplate.table.rows[0], qty: String(azTemplate.table.rows[0].qty), price: '-100.00' }],
                    totals: { subtotal: '-80.00', tax: '-16.00', total: '-96.00' }
                }
            }).bytes));

            await page.getByRole('link', { name: 'Edit', exact: true }).click();
            await page.locator('#source-file').setInputFiles(fixture);
            await page.getByRole('heading', { name: 'Page tools' }).waitFor();
            await page.locator('#canvas-wrap').waitFor();
            await page.locator('#disclaimer').selectOption('off');
            await page.getByRole('button', { name: 'Rotate 90°' }).click();
            await page.getByText('1 staged change', { exact: false }).waitFor();
            const edited = await download(page);
            const expected = await editPdf({
                input: await readFile(fixture),
                operations: [{ type: 'rotate', page: 1, degrees: 90 }],
                disclaimer: 'off'
            });
            assert.deepEqual(edited.bytes, Buffer.from(expected.bytes));
            await page.getByRole('button', { name: 'Undo', exact: true }).click();
            await page.getByText('No staged changes', { exact: false }).waitFor();
            const original = await download(page);
            assert.deepEqual(original.bytes, await readFile(fixture));

            const directory = await mkdtemp(join(tmpdir(), 'pdf-browser-limit-'));
            t.after(() => rm(directory, { recursive: true, force: true }));
            const tooLarge = join(directory, 'oversized.pdf');
            await writeFile(tooLarge, '');
            await truncate(tooLarge, 50 * 1024 ** 2 + 1);
            await page.evaluate(() => {
                window.sourceReads = [];
                const read = File.prototype.arrayBuffer;
                File.prototype.arrayBuffer = function () {
                    window.sourceReads.push(this.name);
                    return read.call(this);
                };
            });
            await page.locator('#source-file').setInputFiles(tooLarge);
            await page.locator('#source-status').getByText(/between 1 byte and 50 MiB/).waitFor();
            assert.deepEqual(await page.evaluate(() => window.sourceReads), []);
            assert.deepEqual((await download(page)).bytes, original.bytes);

            await page.evaluate(() => {
                const read = File.prototype.arrayBuffer;
                File.prototype.arrayBuffer = async function () {
                    if (this.name === 'pending.pdf') await new Promise(resolve => { window.resumeSourceRead = resolve; });
                    return read.call(this);
                };
            });
            await page.locator('#source-file').setInputFiles({
                name: 'pending.pdf', mimeType: 'application/pdf', buffer: await readFile(fixture)
            });
            await page.waitForFunction(() => typeof window.resumeSourceRead === 'function');
            await page.getByRole('link', { name: 'Create', exact: true }).click();
            assert.equal(await page.getByRole('button', { name: 'Download PDF' }).isEnabled(), true);
            await page.getByRole('link', { name: 'Edit', exact: true }).click();
            assert.equal(await page.getByRole('button', { name: 'Download PDF' }).isDisabled(), true);
            await page.evaluate(() => window.resumeSourceRead());
            await page.locator('#source-name').getByText(/pending\.pdf/).waitFor();
            await page.locator('#canvas-wrap').waitFor();
            assert.equal(await page.getByRole('button', { name: 'Download PDF' }).isEnabled(), true);
            await page.locator('#editor-config-file').setInputFiles({
                name: 'duplicate.json',
                mimeType: 'application/json',
                buffer: Buffer.from('{"schemaVersion":1,"disclaimer":{"text":"Notice"},"editor":{},"editor":{}}')
            });
            await page.locator('#editor-config-status').getByText(/Duplicate JSON key/).waitFor();
            await page.locator('#editor-config-name').getByText('Using default settings.').waitFor();

            await page.evaluate(() => {
                const read = File.prototype.text;
                File.prototype.text = async function () {
                    if (this.name === 'pending-settings.json') await new Promise(resolve => { window.resumeSettingsRead = resolve; });
                    return read.call(this);
                };
            });
            await page.locator('#editor-config-file').setInputFiles({
                name: 'pending-settings.json', mimeType: 'application/json',
                buffer: Buffer.from(JSON.stringify({ schemaVersion: 1, disclaimer: { text: '' }, editor: { page: { rotation: false } } }))
            });
            await page.waitForFunction(() => typeof window.resumeSettingsRead === 'function');
            await page.locator('#source-file').setInputFiles(fixture);
            await page.locator('#source-name').getByText(/^invoice\.pdf/).waitFor();
            await page.evaluate(() => window.resumeSettingsRead());
            await page.locator('#editor-config-name').getByText('Using pending-settings.json.').waitFor();
            assert.equal(await page.locator('#rotate').isDisabled(), true);
            await page.getByRole('button', { name: 'Restore defaults' }).click();
            await page.locator('#editor-config-name').getByText('Using default settings.').waitFor();

            const twoPages = await PDFDocument.create();
            twoPages.addPage([210, 420]);
            twoPages.addPage([210, 420]);
            await page.locator('#source-file').setInputFiles({
                name: 'committed.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPages.save())
            });
            await page.locator('#source-name').getByText('committed.pdf · 2 pages').waitFor();
            await page.locator('#disclaimer').selectOption('off');
            await page.getByRole('button', { name: 'Next page' }).click();
            await page.locator('#rotate').click();
            await page.getByText('1 staged change', { exact: true }).waitFor();
            const committed = await download(page);
            assert.equal((await inspectPdf(committed.bytes)).pageSizes[1].rotation, 90);

            await page.evaluate(() => {
                const preview = document.querySelector('#canvas-wrap');
                const observer = new MutationObserver(() => {
                    if (!preview.hidden) return;
                    observer.disconnect();
                    const input = document.querySelector('#source-file');
                    const transfer = new DataTransfer();
                    transfer.items.add(new File(['bad file'], 'invalid.pdf', { type: 'application/pdf' }));
                    input.files = transfer.files;
                    input.dispatchEvent(new Event('change'));
                });
                observer.observe(preview, { attributes: true, attributeFilter: ['hidden'] });
            });
            await page.locator('#source-file').setInputFiles(fixture);
            await page.locator('#source-status').getByText(/malformed or incomplete/).waitFor();
            assert.equal(await page.locator('#source-name').textContent(), 'committed.pdf · 2 pages');
            assert.equal(await page.locator('#page-count').textContent(), 'Page 2 of 2');
            assert.equal(await page.locator('#page-canvas').getAttribute('aria-label'), 'PDF preview, page 2 of 2');
            assert.deepEqual((await download(page)).bytes, committed.bytes);

            const viewerSelector = '#viewer';
            for (const width of [320, 740, 390]) {
                await page.setViewportSize({ width, height: 844 });
                await page.waitForFunction(selector => {
                    const viewer = document.querySelector(selector);
                    const canvas = viewer.querySelector('canvas');
                    const { paddingLeft, paddingRight } = getComputedStyle(viewer);
                    const expected = viewer.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - 2;
                    return !canvas.parentElement.hidden && Math.abs(canvas.getBoundingClientRect().width - expected) < 1;
                }, viewerSelector);
            }

            const signed = await signedSource();
            await page.locator('#source-file').setInputFiles({ name: 'signed.pdf', mimeType: 'application/pdf', buffer: signed });
            const consent = page.getByLabel('Allow signature removal for this document');
            await consent.waitFor();
            assert.equal(await consent.isChecked(), false);
            await page.locator('#disclaimer').selectOption('off');
            assert.deepEqual((await download(page)).bytes, signed);
            await consent.check();
            await page.getByRole('button', { name: 'Rotate 90°' }).click();
            await page.getByText('1 staged change', { exact: true }).waitFor();
            assert.equal((await inspectPdf((await download(page)).bytes)).signed, false);
            await consent.uncheck();
            await page.getByText('Showing the original signed PDF. Allow signature removal to preview staged changes.').waitFor();
            let forbiddenDownloads = 0;
            const countDownload = () => { forbiddenDownloads++; };
            page.on('download', countDownload);
            await page.getByRole('button', { name: 'Download PDF' }).click();
            await page.getByText(/Signature removal requires/).waitFor();
            page.off('download', countDownload);
            assert.equal(forbiddenDownloads, 0, 'revoking consent must prevent downloading the previous unsigned preview');

            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2));
            assert.deepEqual(network, [], 'document operations must not request network resources');
            assert.deepEqual(errors, [], 'application script must initialize without uncaught errors');
            await page.reload();
            await page.getByRole('link', { name: 'Create', exact: true }).click();
            assert.equal(await page.locator('#template-select option').count(), 1, 'user templates are session scoped');
        } finally {
            await browser.close();
        }
    });
}
