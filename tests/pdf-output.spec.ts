import { expect, test } from './test-fixtures';
import { attachReleaseSample } from './sample-evidence';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

test('invoice retains configured units and prices and calculates zero and mixed VAT', async ({ page }) => {
  await page.goto('./');
  const rows = page.locator('.line-item');
  await expect(rows.nth(0).getByLabel('Einheit')).toHaveValue('Stk');
  await expect(rows.nth(1).getByLabel('Einheit')).toHaveValue('h');
  await expect(rows.nth(0).getByLabel('Netto-€')).toHaveValue('850');
  await rows.nth(0).getByLabel('USt %').selectOption('0');
  const preview = page.frameLocator('#previewFrame');
  await expect(preview.locator('tbody tr').first().locator('td').nth(5)).toHaveText('0%');
  await expect(preview.locator('.totals-row').last()).toContainText('2.566,00');
});

test('report and blank templates download real PDFs without a disabled disclaimer', async ({ page }) => {
  await page.goto('./');
  for (const pattern of ['report', 'blank']) {
    await page.locator('#patternSelect').selectOption(pattern);
    if (pattern === 'blank') {
      await page.locator('.toggle-optional').first().click();
      await page.locator('#docTitle').fill('Ein leerer Bericht');
    }
    await page.locator('#disclaimerCheckbox').uncheck();
    await expect(page.frameLocator('#previewFrame').locator('body')).not.toContainText('TEST —');
    const download = page.waitForEvent('download', { timeout: 5000 });
    await page.getByRole('button', { name: /PDF herunterladen/ }).click();
    const file = await download;
    const bytes = await readFile((await file.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.toString('latin1')).not.toContain('/PDFCreatorBanner');
  }
});

test('invoice keeps wrapped rows together after switching templates and paginating', async ({ page }, testInfo) => {
  test.slow();
  await page.goto('./');
  await page.locator('#fromName').fill('Компания & Co');
  await page.locator('#patternSelect').selectOption('blank');
  await page.locator('#patternSelect').selectOption('invoice');
  await expect(page.locator('#fromName')).toHaveValue('Компания & Co');
  const addPosition = page.getByRole('button', { name: '+ Position hinzufügen' });
  const rows = page.locator('.line-item');
  for (let index = 0; index < 30; index++) {
    await addPosition.click();
    await rows.last().getByLabel('Beschreibung').fill('Позиция ' + index + ' — Beratung und Qualitätsprüfung');
    await rows.last().getByLabel('Netto-€').fill(String(index + 1));
  }
  const download = page.waitForEvent('download', { timeout: 10000 });
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  const file = await download;
  const pdfPath = (await file.path())!;
  const pages = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' })
    .split('\f').filter(text => text.trim());
  expect(pages.length).toBeGreaterThan(1);
  const rawPdf = (await readFile(pdfPath)).toString('latin1');
  const markers = [...rawPdf.matchAll(/\/PDFCreatorBanner \[([^\]]+)\]/g)];
  expect(markers).toHaveLength(pages.length);
  for (const [, coordinates] of markers) {
    const [left, bottom, right, top] = coordinates.split(/\s+/).map(Number);
    expect(left).toBeCloseTo(14.1732, 3);
    expect(top).toBeCloseTo(836.2207, 3);
    expect(right - left).toBeCloseTo(566.9335, 3);
    expect(top - bottom).toBeGreaterThan(15);
  }
  let countedRows = 0;
  for (const page of pages) {
    const starts = (page.match(/ — Beratung und/g) || []).length;
    const ends = (page.match(/Qualitätsprüfung/g) || []).length;
    expect(starts).toBe(ends);
    countedRows += starts;
  }
  expect(countedRows).toBe(30);
  expect(pages.at(-1)).toContain('Gesamtbetrag');
  await attachReleaseSample(file, testInfo);
});
