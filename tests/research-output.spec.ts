import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

async function downloadText(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  const pdfPath = await (await pending).path();
  return execFileSync('pdftotext', ['-layout', pdfPath!, '-'], { encoding: 'utf8' });
}

async function editConfig(page: Page, edit: (config: any) => void) {
  await page.getByRole('button', { name: 'Konfiguration bearbeiten' }).click();
  const editor = page.locator('#configTextarea');
  const config = JSON.parse(await editor.inputValue());
  edit(config);
  await editor.fill(JSON.stringify(config));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
}

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('invoice rejects fractional cents and totals outside the safe calculation range', async ({ page }) => {
  const price = page.getByLabel('Netto-€').first();
  const output = page.getByRole('button', { name: /PDF herunterladen/ });
  const files: string[] = [];
  page.on('download', download => files.push(download.suggestedFilename()));
  for (const amount of ['0.005', '1e306']) {
    await price.fill(amount);
    await output.click();
    await expect(page.locator('.toast.error').last()).toContainText('Position');
    await expect(page.frameLocator('#previewFrame').locator('body')).not.toContainText('∞');
  }
  await price.fill('0.05');
  await page.getByLabel('Menge', { exact: true }).first().fill('0.5');
  const text = await downloadText(page);
  expect(text).toMatch(/Gesamtbetrag:\s*€\s*1\.716,04/);
  expect(files).toHaveLength(1);
});

test('configured pattern exports only its sections and includes newly configured fields', async ({ page }) => {
  await editConfig(page, config => {
    config.patterns.invoice.sections = ['to'];
    config.patterns.invoice.showLineItems = false;
    config.templates.invoice.header.titleText = 'GUTSCHRIFT';
    config.templates.invoice.sections[1].fields.push({
      id: 'supportEmail', type: 'email', label: 'Kontaktadresse', default: 'probe@example.test'
    });
  });
  await expect(page.locator('#fromName')).toHaveCount(0);
  await expect(page.locator('#cardLineItems')).toBeHidden();
  const preview = page.frameLocator('#previewFrame').locator('body');
  const text = await downloadText(page);
  for (const content of ['GUTSCHRIFT', 'Kundenfirma AG', 'probe@example.test']) {
    await expect(preview).toContainText(content);
    expect(text).toContain(content);
  }
  for (const content of ['Zwischensumme', 'Rechnungs-Nr.', 'Musterfirma']) {
    await expect(preview).not.toContainText(content);
    expect(text).not.toContain(content);
  }
});

test('configured invoice visibility controls apply to both preview and download', async ({ page }) => {
  await editConfig(page, config => {
    config.templates.invoice.header = { showFrom: false, showTo: false, showTitle: false };
    config.templates.invoice.footer = { showTotals: false, showBank: false, showNote: false, showCustomFields: false };
    config.templates.invoice.sections[2].fields.find((field: any) => field.id === 'note').default = 'PRIVATE-NOTE';
  });
  const preview = page.frameLocator('#previewFrame').locator('body');
  const text = await downloadText(page);
  for (const content of ['RECHNUNG', 'Musterfirma', 'Kundenfirma', 'IBAN', 'Gesamtbetrag', 'PRIVATE-NOTE']) {
    await expect(preview).not.toContainText(content);
    expect(text).not.toContain(content);
  }
  expect(text).toContain('QA-Audit');
});

test('invalid config is rejected before it can replace a working form', async ({ page }) => {
  await editConfig(page, config => {
    config.templates.invoice.sections[1].fields[0].id = 'fromName';
  });
  await expect(page.locator('.toast.error')).toContainText('Konfiguration');
  await expect(page.locator('#toName')).toHaveValue('Kundenfirma AG');
  await page.reload();
  await expect(page.locator('#toName')).toHaveValue('Kundenfirma AG');
});

test('unsupported glyphs are identified before saving and supported Unicode survives a retry', async ({ page }) => {
  await page.locator('#patternSelect').selectOption('blank');
  await page.locator('.toggle-optional').click();
  await page.locator('#docContent').fill('Latin älé Ελληνικά Україна 東京 😀 END');
  const files: string[] = [];
  page.on('download', download => files.push(download.suggestedFilename()));
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast.error')).toContainText('東');
  await page.locator('#docContent').fill('Latin älé Ελληνικά Україна END');
  expect(await downloadText(page)).toContain('Latin älé Ελληνικά Україна END');
  expect(files).toHaveLength(1);
});

test('oversized invoice rows retain every word across physical pages', async ({ page }) => {
  const words = Array.from({ length: 800 }, (_, i) => 'WORD' + String(i).padStart(4, '0'));
  await page.getByLabel('Beschreibung').first().fill(words.join(' '));
  const text = await downloadText(page);
  expect(text.split('\f').length - 1).toBeGreaterThan(2);
  expect(text.match(/WORD\d{4}/g)).toEqual(words);
  expect(text).toMatch(/Gesamtbetrag:\s*€\s*2\.736,00/);
});

test('report section headings stay on the same page as their first line', async ({ page }) => {
  await page.locator('#patternSelect').selectOption('report');
  await page.locator('.toggle-optional').nth(1).click();
  const summary = Array.from({ length: 49 }, (_, i) => 'Summary line ' + (i + 1));
  await page.locator('#executiveSummary').fill(summary.join('\n'));
  await page.locator('#body').fill('BEGIN BODY');
  const pages = (await downloadText(page)).split('\f');
  expect(pages.find(text => text.includes('BEGIN BODY'))).toContain('Hauptinhalt');
});

test('landscape report uses the configured paper shape and header in preview and PDF', async ({ page }) => {
  await editConfig(page, config => {
    config.templates.report.page = { size: 'a5', orientation: 'landscape' };
    config.templates.report.header.titleText = 'JAHRESÜBERSICHT';
  });
  await page.locator('#patternSelect').selectOption('report');
  const preview = page.frameLocator('#previewFrame').locator('body');
  await expect(preview).toContainText('JAHRESÜBERSICHT');
  const rect = await page.locator('#previewFrame').boundingBox();
  expect(rect!.width / rect!.height).toBeCloseTo(210 / 148, 1);
  expect(await downloadText(page)).toContain('JAHRESÜBERSICHT');
});

test('saving configuration keeps edited drafts while updating untouched defaults', async ({ page }) => {
  await page.locator('#fromName').fill('Edited sender');
  await page.getByLabel('Beschreibung').first().fill('Edited row');
  await page.locator('.remove-item').last().click();
  await page.locator('.add-custom-btn').first().click();
  await page.getByLabel('Feldname', { exact: true }).fill('Projekt');
  await page.getByLabel('Feldwert', { exact: true }).fill('Edited custom');
  await page.locator('#patternSelect').selectOption('report');
  await page.locator('#reportTitle').fill('Edited report');
  await editConfig(page, config => {
    config.templates.invoice.sections[1].fields[0].default = 'Updated default';
    config.disclaimer.text.report = 'Updated banner';
  });
  await expect(page.locator('#reportTitle')).toHaveValue('Edited report');
  await expect(page.frameLocator('#previewFrame').locator('body')).toContainText('Updated banner');
  await page.locator('#patternSelect').selectOption('invoice');
  await expect(page.locator('#fromName')).toHaveValue('Edited sender');
  await expect(page.locator('#toName')).toHaveValue('Updated default');
  await expect(page.locator('.line-item')).toHaveCount(2);
  const text = await downloadText(page);
  for (const value of ['Edited sender', 'Updated default', 'Edited row', 'Edited custom']) expect(text).toContain(value);
});

test('configured invoice columns survive preview, validation and PDF export', async ({ page }) => {
  await editConfig(page, config => {
    const items = config.templates.invoice.lineItems;
    items.columns.push({ id: 'batch', type: 'textarea', label: 'Charge', required: true, default: 'B-019' });
  });
  const batch = page.getByLabel('Charge').first();
  await expect(batch).toHaveValue('B-019');
  await batch.fill('');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast.error')).toContainText('Position');
  await batch.fill('B-347');
  const preview = page.frameLocator('#previewFrame').locator('table');
  await expect(preview).toContainText('Charge');
  await expect(preview).toContainText('B-347');
  const text = await downloadText(page);
  for (const content of ['Charge', 'B-347', 'B-019']) expect(text).toContain(content);
});

test('invalid page settings are rejected before a broken configuration can be persisted', async ({ page }) => {
  await editConfig(page, config => { config.templates.invoice.page.orientation = 'diagonal'; });
  await expect(page.locator('.toast.error')).toContainText('Konfiguration');
  expect(await downloadText(page)).toContain('RECHNUNG');
});

test('the invoice title fits on one line at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 });
  const title = page.frameLocator('#previewFrame').getByText('RECHNUNG', { exact: true });
  await expect(title).toBeVisible();
  const lines = await title.evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getClientRects().length;
  });
  expect(lines).toBe(1);
});
