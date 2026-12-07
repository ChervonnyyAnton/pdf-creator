import { expect, test } from './test-fixtures';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { uploadDocument } from './document-fixture';

const standalone = pathToFileURL(new URL('../.pages/pdf-creator/pdf-creator.html', import.meta.url).pathname).href;

async function downloadPdf(page: import('@playwright/test').Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#generatePDFButton').click(),
  ]);
  return (await download.path())!;
}

test('allows negative net unit prices for Gutschrift while keeping quantities positive', async ({ page }) => {
  await page.goto('./');
  await page.locator('#invNumber').fill('GS-2026-01');
  await page.locator('[data-column="desc"]').first().fill('Gutschrift Rücksendung');
  await page.locator('[data-column="qty"]').first().fill('1.5');
  await page.locator('[data-column="price"]').first().fill('-10.01');
  await page.locator('[data-column="vat"]').first().selectOption('20');

  const frame = page.frameLocator('#previewFrame');
  await expect(frame.locator('main')).toContainText('-€ 15,02');
  await expect(frame.locator('main')).toContainText('-€ 3,00');
  await expect(frame.locator('main')).toContainText('-€ 18,02');

  await page.getByRole('button', { name: 'Add row' }).click();
  const row2 = page.locator('.line-item').nth(1);
  await row2.locator('[data-column="desc"]').fill('Ausgleich');
  await row2.locator('[data-column="qty"]').fill('1');
  await row2.locator('[data-column="price"]').fill('15.02');
  await row2.locator('[data-column="vat"]').selectOption('20');

  await expect(frame.locator('main')).not.toContainText('-€ 0,00');
  const zeroText = await frame.locator('main').textContent();
  expect(zeroText).toMatch(/€\s*0,00/);

  await row2.locator('[data-column="price"]').fill('10.00');
  const file = await downloadPdf(page);
  const text = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });
  expect(text).toContain('-€ 18,02');
  expect(text).toContain('-€ 5,02');
  expect(text).toContain('-€ 6,02');

  await page.locator('[data-column="price"]').first().fill('-0.01');
  await page.locator('[data-column="qty"]').first().fill('1');
  await row2.locator('[data-column="price"]').fill('0');
  await expect(frame.locator('main')).toContainText('-€ 0,01');

  await page.locator('[data-column="qty"]').first().fill('');
  await expect(frame.locator('main')).toContainText('Gesamtbetrag: € 0,00');

  await page.locator('[data-column="qty"]').first().fill('-1');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Check row 1');
  await page.locator('[data-column="qty"]').first().fill('1');

  await page.locator('[data-column="price"]').first().fill('-12.345');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Check row 1');

  await page.locator('[data-column="price"]').first().fill('-1e15');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Invalid amount in row 1');
});

test('toggles manual invoice totals, validates overrides, and preserves drafts across templates', async ({ page }) => {
  await page.goto('./');
  const autoBox = page.locator('#autoTotalsCheckbox');
  const manualFields = page.locator('#manualTotalsFields');
  const subtotalInput = page.locator('#manualSubtotal');
  const taxInput = page.locator('#manualTax');
  const totalInput = page.locator('#manualTotal');

  await expect(autoBox).toBeChecked();
  await expect(manualFields).toBeHidden();

  await autoBox.uncheck();
  await expect(manualFields).toBeVisible();
  await expect(subtotalInput).toHaveValue('100.00');
  await expect(taxInput).toHaveValue('20.00');
  await expect(totalInput).toHaveValue('120.00');

  await subtotalInput.fill('-50.00');
  await taxInput.fill('-10.00');
  await totalInput.fill('');
  const frame = page.frameLocator('#previewFrame');
  await expect(frame.locator('main')).toContainText('-€ 50,00');
  await expect(frame.locator('main')).toContainText('-€ 10,00');
  await expect(frame.locator('main')).toContainText('€ 120,00');

  await totalInput.fill('-60.00');
  const customFile = await downloadPdf(page);
  const customText = execFileSync('pdftotext', ['-layout', customFile, '-'], { encoding: 'utf8' });
  expect(customText).toContain('USt:');
  expect(customText).toContain('-€ 50,00');
  expect(customText).toContain('-€ 10,00');
  expect(customText).toContain('-€ 60,00');
  expect(customText).not.toContain('USt (20%)');

  await uploadDocument(page, {
    name: 'Plain note',
    filename: 'PlainNote',
    fields: [{ id: 'title', label: 'Title', type: 'text', default: 'Hello' }],
    layout: { header: ['{{title}}'], body: [], footer: [] },
  });
  await expect(page.locator('#invoiceTotalsControl')).toBeHidden();

  await page.locator('#patternSelect').selectOption({ index: 0 });
  await expect(autoBox).not.toBeChecked();
  await expect(subtotalInput).toHaveValue('-50.00');
  await expect(taxInput).toHaveValue('-10.00');
  await expect(totalInput).toHaveValue('-60.00');

  await autoBox.check();
  await expect(manualFields).toBeHidden();
  await expect(frame.locator('main')).toContainText('USt (20%)');
  await expect(frame.locator('main')).toContainText('120,00');

  await page.locator('[data-column="price"]').first().fill('1.234');
  await autoBox.uncheck();
  await expect(subtotalInput).toHaveValue('');
  await expect(taxInput).toHaveValue('');
  await expect(totalInput).toHaveValue('');
  await page.locator('[data-column="price"]').first().fill('100.00');

  await subtotalInput.click();
  await subtotalInput.pressSequentially('--');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Invalid manual total');
  await expect(subtotalInput).toBeFocused();

  await subtotalInput.fill('1e400');
  await expect(frame.locator('main')).toContainText('—');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Invalid manual total');

  await subtotalInput.fill('12.345');
  await expect(frame.locator('main')).toContainText('—');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Invalid manual total');

  await subtotalInput.fill('1e16');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Invalid manual total');

  await subtotalInput.fill('-0.00');
  await expect(frame.locator('main')).not.toContainText('-€ 0,00');
  await expect(frame.locator('main')).toContainText('0,00');

  await subtotalInput.fill('100.00');
  await taxInput.fill('20.001');
  await expect(frame.locator('main')).toContainText('USt: —');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Invalid manual total');
  await expect(taxInput).toBeFocused();

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset form' }).click();
  await expect(autoBox).toBeChecked();
  await expect(manualFields).toBeHidden();
});

test('the single file and served creator download identical bytes for Gutschrift with manual totals', async ({ browser }) => {
  const exportCreditNote = async (url: string) => {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const page = await context.newPage();
    await page.goto(url);
    await page.locator('#invDate').fill('2026-12-10');
    await page.locator('[data-column="desc"]').first().fill('Gutschrift');
    await page.locator('[data-column="qty"]').first().fill('2');
    await page.locator('[data-column="price"]').first().fill('-50.00');
    await page.locator('#autoTotalsCheckbox').uncheck();
    await page.locator('#manualSubtotal').fill('-100.00');
    await page.locator('#manualTax').fill('-20.00');
    await page.locator('#manualTotal').fill('-120.00');
    const path = await downloadPdf(page);
    const bytes = await readFile(path);
    await context.close();
    return bytes;
  };
  const served = await exportCreditNote('./');
  const single = await exportCreditNote(standalone);
  expect(single.equals(served)).toBe(true);
});

test('switches invoice currency, formats without currency, and preserves selection across templates and standalone HTML', async ({ page, browser }) => {
  await page.goto('./');
  const currencySelect = page.locator('#invoiceCurrency');
  await expect(currencySelect).toHaveValue('EUR');
  const frame = page.frameLocator('#previewFrame');

  await currencySelect.selectOption('USD');
  await expect(frame.locator('main')).toContainText('$');
  const usdFile = await downloadPdf(page);
  const usdText = execFileSync('pdftotext', ['-layout', usdFile, '-'], { encoding: 'utf8' });
  expect(usdText).toContain('$ 100,00');

  await currencySelect.selectOption('');
  await expect(frame.locator('main')).not.toContainText('€');
  await expect(frame.locator('main')).not.toContainText('$');
  await expect(frame.locator('main')).toContainText('100,00');
  await expect(frame.locator('main')).toContainText('120,00');

  await page.getByRole('button', { name: 'Add row' }).click();
  const row2 = page.locator('.line-item').nth(1);
  await row2.locator('[data-column="desc"]').fill('Abzug');
  await row2.locator('[data-column="qty"]').fill('1');
  await row2.locator('[data-column="price"]').fill('-50.00');
  await row2.locator('[data-column="vat"]').selectOption('20');
  await expect(frame.locator('main')).toContainText('-50,00');
  await expect(frame.locator('main')).toContainText('60,00');

  const noCurrencyFile = await downloadPdf(page);
  const noCurrencyText = execFileSync('pdftotext', ['-layout', noCurrencyFile, '-'], { encoding: 'utf8' });
  expect(noCurrencyText).toContain('-50,00');
  expect(noCurrencyText).toContain('60,00');
  expect(noCurrencyText).not.toContain('€');

  await uploadDocument(page, {
    name: 'Plain note',
    filename: 'PlainNote',
    fields: [{ id: 'title', label: 'Title', type: 'text', default: 'Hello' }],
    layout: { header: ['{{title}}'], body: [], footer: [] },
  });
  await page.locator('#patternSelect').selectOption({ index: 0 });
  await expect(currencySelect).toHaveValue('');

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset form' }).click();
  await expect(currencySelect).toHaveValue('EUR');

  const baseColumns = [
    { id: 'desc', label: 'Description', type: 'text', required: true },
    { id: 'qty', label: 'Qty', type: 'number', required: true, min: 0.001, step: 'any' },
    { id: 'unit', label: 'Unit', type: 'text', required: true },
    { id: 'price', label: 'Price', type: 'number', required: true, step: '0.01' },
    { id: 'vat', label: 'VAT', type: 'select', options: [{ value: '20', label: '20%' }] },
  ];
  for (const [name, templateCurrency] of [['Empty currency template', ''], ['Null currency template', null]] as const) {
    await uploadDocument(page, {
      name,
      filename: 'NoCurr',
      table: {
        invoice: true,
        currency: templateCurrency,
        columns: baseColumns,
        rows: [{ desc: 'Service', qty: 1, unit: 'Stk', price: 25, vat: '20' }],
      },
      layout: { header: ['Invoice'], body: [{ table: true }, { totals: true }], footer: [] },
    });
    await expect(currencySelect).toHaveValue('');
    await expect(frame.locator('main')).toContainText('25,00');
    await expect(frame.locator('main')).not.toContainText('€');
  }

  const exportWithCurrency = async (url: string, code: string) => {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const tab = await context.newPage();
    await tab.goto(url);
    await tab.locator('#invDate').fill('2026-12-10');
    await tab.locator('#invoiceCurrency').selectOption(code);
    const path = await downloadPdf(tab);
    const bytes = await readFile(path);
    await context.close();
    return bytes;
  };
  for (const code of ['', 'CHF']) {
    const served = await exportWithCurrency('./', code);
    const single = await exportWithCurrency(standalone, code);
    expect(single.equals(served)).toBe(true);
  }
});
