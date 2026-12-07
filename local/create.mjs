import { constants } from 'node:fs';
import { access, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkDocumentExtension, readValues } from './inputs.mjs';
import { withLocalPage } from './site.mjs';

async function waitForFailure(page) {
    const error = page.locator('#toast-container .toast.error, #toast-container .toast.warning').first();
    await error.waitFor();
    throw new Error(await error.innerText());
}

// Use the application's own form controls and events. This leaves template
// parsing, validation, conditional layout, and PDF serialization to the app.
async function fillForm(page, values) {
    await page.evaluate(({ fields = {}, toggles = {}, rows, customFields = {}, testSignature, deliveryNote, totals, currency }) => {
        function setValue(control, value, label) {
            const text = value ?? '';
            control.value = text;
            if (text && (control instanceof HTMLSelectElement || ['number', 'date'].includes(control.type)) &&
                control.value !== text) {
                throw new Error('Invalid value for ' + label + '.');
            }
            control.dispatchEvent(new Event('input', { bubbles: true }));
        }

        const form = document.getElementById('formContainer');
        for (const [id, value] of Object.entries(fields)) {
            const control = document.getElementById(id);
            if (!control?.matches('input, select, textarea') || !form.contains(control)) {
                throw new Error('Unknown field: ' + id);
            }
            setValue(control, value, 'field ' + id);
        }

        const toggleControls = new Map(Array.from(document.querySelectorAll('[data-document-toggle]'),
            control => [control.dataset.documentToggle, control]));
        for (const [id, checked] of Object.entries(toggles)) {
            const control = toggleControls.get(id);
            if (!control) throw new Error('Unknown toggle: ' + id);
            control.checked = checked;
            control.dispatchEvent(new Event('change', { bubbles: true }));
        }

        if (rows !== undefined) {
            const container = document.getElementById('lineItemsContainer');
            const counter = document.getElementById('addLineItemButton');
            if (!activeTemplate().lineItems.enabled) throw new Error('The template has no table for rows.');
            for (const row of Array.from(container.children)) row.querySelector('.remove-item').click();
            for (const [index, values] of rows.entries()) {
                const count = container.childElementCount;
                counter.click();
                if (container.childElementCount === count) throw new Error('Could not add row ' + (index + 1) + '.');
                const row = container.lastElementChild;
                const controls = new Map(Array.from(row.querySelectorAll('[data-column]'),
                    control => [control.dataset.column, control]));
                for (const [id, value] of Object.entries(values)) {
                    const control = controls.get(id);
                    if (!control) throw new Error('Unknown column ' + id + ' in row ' + (index + 1) + '.');
                    setValue(control, value, 'column ' + id + ' in row ' + (index + 1));
                }
            }
        }

        for (const [section, entries] of Object.entries(customFields)) {
            const container = document.getElementById('custom-' + section);
            const add = document.getElementById('card-' + section)?.querySelector('.add-custom-btn');
            if (!container || !add) throw new Error('Custom fields are unavailable in section ' + section + '.');
            for (const entry of entries) {
                const count = container.childElementCount;
                add.click();
                if (container.childElementCount === count) throw new Error('Custom field limit reached in section ' + section + '.');
                const [name, value] = container.lastElementChild.querySelectorAll('input');
                setValue(name, entry.name, 'custom field name');
                setValue(value, entry.value, 'custom field value');
            }
        }

        if (testSignature) {
            document.getElementById('signatureCheckbox').checked = true;
            document.getElementById('signatureSigner').value = testSignature.signer;
            document.getElementById('signatureTime').value = testSignature.signedAt ?? '';
            document.getElementById('signatureStyle').value = testSignature.style;
        }

        if (deliveryNote) {
            const checkbox = document.getElementById('deliveryNoteCheckbox');
            checkbox.checked = true;
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
            setValue(document.getElementById('deliveryNoteNumber'), deliveryNote.number, 'delivery note number');
            setValue(document.getElementById('deliveryNoteDate'), deliveryNote.date, 'delivery note date');
            setValue(document.getElementById('deliveryNoteAddress'), deliveryNote.address, 'delivery note address');
            setValue(document.getElementById('deliveryNoteRemark'), deliveryNote.remark, 'delivery note remark');
        }

        if (totals !== undefined) {
            if (!activeTemplate().lineItems.invoice) throw new Error('Manual totals require an invoice table.');
            const checkbox = document.getElementById('autoTotalsCheckbox');
            checkbox.checked = false;
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
            for (const [key, id, label] of [
                ['subtotal', 'manualSubtotal', 'manual subtotal'],
                ['tax', 'manualTax', 'manual tax'],
                ['total', 'manualTotal', 'manual total']
            ]) {
                const control = document.getElementById(id);
                setValue(control, Object.hasOwn(totals, key) ? totals[key] : '', label);
            }
        }

        if (currency !== undefined) {
            if (!activeTemplate().lineItems.invoice) throw new Error('Currency requires an invoice table.');
            const select = document.getElementById('invoiceCurrency');
            const code = currency ?? '';
            if (!Array.from(select.options, option => option.value).includes(code)) {
                throw new Error('Use an ISO currency with two decimal places.');
            }
            select.value = code;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }, values);
}

export async function createDocument(input, signal) {
    const { templatePath, outputPath } = input;
    if (templatePath) checkDocumentExtension(templatePath);
    if (outputPath) {
        // Fail before starting Chromium; the exclusive copy below still guards against a race.
        if (!/\.pdf$/i.test(outputPath)) throw new Error('Use a .pdf extension for the output.');
        if (await access(resolve(outputPath)).then(() => true, () => false)) {
            throw new Error('Output already exists: ' + resolve(outputPath));
        }
    }
    const values = await readValues(input);
    return withLocalPage(async page => {
        await page.locator('#patternSelect option').first().waitFor({ state: 'attached' });
        if (templatePath) {
            await Promise.all([
                page.getByLabel('Load template (YAML or JSON)', { exact: true }).setInputFiles(resolve(templatePath)),
                Promise.race([
                    page.locator('#toast-container').getByText(/^Template loaded:/).waitFor(),
                    waitForFailure(page)
                ])
            ]);
        }
        await fillForm(page, values);
        const [download] = await Promise.all([
            Promise.race([page.waitForEvent('download'), waitForFailure(page)]),
            page.getByRole('button', { name: 'Download PDF', exact: true }).click()
        ]);
        const filename = download.suggestedFilename();
        const file = await download.path();
        signal?.throwIfAborted();
        if (!outputPath) return { filename };
        const target = resolve(outputPath);
        try {
            await copyFile(file, target, constants.COPYFILE_EXCL);
        } catch (error) {
            if (error.code === 'EEXIST') throw new Error('Output already exists: ' + target, { cause: error });
            throw error;
        }
        return { filename, outputPath: target };
    }, signal);
}
