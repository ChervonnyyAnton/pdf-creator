import { expect, test } from './test-fixtures';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const standalone = pathToFileURL(new URL('../.pages/pdf-creator/pdf-creator.html', import.meta.url).pathname).href;

test('the single-file creator imports YAML, previews and downloads a PDF from disk with no network', async ({ page }) => {
  const requests: string[] = [];
  await page.context().route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(standalone);
  await page.getByLabel('Load template (YAML or JSON)').setInputFiles({
    name: 'letter.yaml', mimeType: 'application/yaml',
    buffer: Buffer.from('name: Offline letter\nfields:\n  - { id: who, label: Name, type: text, default: Ünïcode Ж }\nlayout:\n  header: []\n  body: ["Hello {{who}}"]\n  footer: []\n'),
  });
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Offline letter');
  await page.locator('#pdfPreviewToggle').click();
  await expect(page.locator('#exportPreviewCanvas')).toHaveAttribute('data-page', '1');
  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  const file = (await (await pending).path())!;
  expect((await readFile(file)).subarray(0, 5).toString()).toBe('%PDF-');
  expect(execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })).toContain('Hello Ünïcode Ж');
  const example = await page.getByRole('link', { name: 'Invoice example (YAML)' }).getAttribute('href');
  expect(Buffer.from(example!.split(',')[1], 'base64').toString()).toBe(await readFile(new URL('../config.yaml', import.meta.url), 'utf8'));
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('the single file and the served creator download identical bytes for the same input and test signature', async ({ browser }) => {
  const exportFrom = async (url: string) => {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2026-12-06T12:00:00Z'));
    await page.goto(url);
    await page.locator('#fromName').fill('Österreichische Musterfirma für Softwareentwicklung und Beratung GmbH');
    await page.locator('#invNumber').fill('RE-2026-000123-ЖЖ');
    await page.getByRole('button', { name: 'Add row' }).click();
    const row = page.getByRole('group', { name: 'Row 2', exact: true });
    await row.getByLabel('Service', { exact: true }).fill('Beratung');
    await row.getByLabel('Quantity', { exact: true }).fill('12.5');
    await row.getByLabel('Net unit price', { exact: true }).fill('1234.56');
    await page.getByLabel('Add an invalid test signature').check();
    await page.getByLabel('Signing time (UTC)').fill('2026-12-07T10:15:00Z');
    const pending = page.waitForEvent('download');
    await page.locator('#generatePDFButton').click();
    const download = await pending;
    const bytes = await readFile((await download.path())!);
    await context.close();
    return { name: download.suggestedFilename(), bytes };
  };
  const served = await exportFrom('./');
  const single = await exportFrom(standalone);
  expect(single.name).toBe(served.name);
  expect(single.bytes.equals(served.bytes)).toBe(true);
});
