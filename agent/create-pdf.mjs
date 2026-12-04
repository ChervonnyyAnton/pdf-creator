import { constants } from 'node:fs';
import { copyFile, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [templatePath, valuesPath, outputPath] = process.argv.slice(2);
if (!templatePath || !valuesPath || !outputPath || process.argv.length !== 5) {
    console.error('Usage: node agent/create-pdf.mjs <template.yaml|json> <values.json> <output.pdf>');
    process.exit(1);
}

const appUrl = new URL(process.env.APP_URL ?? 'http://127.0.0.1:4173/pdf-creator/');
if (!['http:', 'https:'].includes(appUrl.protocol)) throw new Error('APP_URL must use HTTP or HTTPS.');

const { fields = {}, toggles = {} } = JSON.parse(await readFile(valuesPath, 'utf8'));
const idPattern = /^[a-zA-Z][\w-]*$/;
for (const [id, value] of Object.entries(fields)) {
    if (!idPattern.test(id) || (typeof value !== 'string' && !Number.isFinite(value))) {
        throw new Error('Invalid field value for ' + id);
    }
}
for (const [id, checked] of Object.entries(toggles)) {
    if (!idPattern.test(id) || typeof checked !== 'boolean') throw new Error('Invalid checkbox value for ' + id);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(15_000);
    await page.goto(appUrl.href);
    if (new URL(page.url()).origin !== appUrl.origin) {
        throw new Error('The app address redirected to a different origin.');
    }
    const feedback = page.locator('#toast-container');
    const readFailure = async () => {
        const failure = feedback.locator('.toast.error, .toast.warning').first();
        await failure.waitFor();
        throw new Error(await failure.innerText());
    };

    await Promise.all([
        page.getByLabel('Load template (YAML or JSON)', { exact: true }).setInputFiles(templatePath),
        Promise.race([feedback.getByText(/^Template loaded:/).waitFor(), readFailure()])
    ]);

    for (const [id, value] of Object.entries(fields)) {
        const control = page.locator('#formContainer [id="' + id + '"]');
        if (await control.count() !== 1) throw new Error('Unknown field ' + id);
        const panel = await control.evaluate(element => element.closest('.optional-fields')?.id);
        if (panel && !await control.isVisible()) {
            await page.locator('button[aria-controls="' + panel + '"]').click();
        }
        if (await control.evaluate(element => element.tagName) === 'SELECT') {
            await control.selectOption(String(value));
        } else {
            await control.fill(String(value));
        }
    }
    for (const [id, checked] of Object.entries(toggles)) {
        await page.locator('[data-document-toggle="' + id + '"]').setChecked(checked);
    }

    await Promise.all([
        page.getByRole('button', { name: 'Open PDF preview', exact: true }).click(),
        Promise.race([page.getByRole('status').filter({ hasText: /^Page 1 \/ \d+$/ }).waitFor(), readFailure()])
    ]);
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download PDF', exact: true }).click()
    ]);
    const failure = await file.failure();
    if (failure) throw new Error(failure);
    await copyFile(await file.path(), outputPath, constants.COPYFILE_EXCL);
    console.log(outputPath);
} finally {
    await browser.close();
}
