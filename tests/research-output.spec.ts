import { test, expect, type Page } from './test-fixtures';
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
    items.columns.push({ id: 'batch', type: 'textarea', label: 'Charge', required: true, default: 'B-019', validation: '^B-[0-9]{3}$' });
  });
  const batch = page.getByLabel('Charge').first();
  await expect(batch).toHaveValue('B-019');
  await batch.fill('');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast.error')).toContainText('Position');
  await batch.fill('invalid-batch');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast').last()).toHaveClass(/error/);
  await batch.fill('B-347');
  const preview = page.frameLocator('#previewFrame').locator('table');
  await expect(preview.locator('th')).toHaveText(['Pos.', 'Beschreibung', 'Menge', 'ME', 'Einzelpreis', 'USt', 'Charge', 'Gesamt']);
  await expect(preview).toContainText('B-347');
  const text = await downloadText(page);
  expect(text).toMatch(/Pos\.\s+Beschreibung\s+Menge\s+ME\s+Einzelpreis\s+USt\s+Charge\s+Gesamt/);
  for (const content of ['B-347', 'B-019']) expect(text).toContain(content);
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

test('disclaimer background, opacity and physical padding reach the preview and PDF', async ({ page }) => {
  await editConfig(page, config => {
    Object.assign(config.disclaimer.pdf, { bgColor: '#0066cc', opacity: 0.5, padding: '6mm' });
  });
  const banner = page.frameLocator('#previewFrame').locator('.disclaimer-banner');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  const pdf = (await (await pending).path())!;
  // At 72 dpi, y=46 lies inside the 6mm-padded box but below the original box.
  const pixel = (y: number) => [...execFileSync('pdftoppm', [
    '-f', '1', '-l', '1', '-singlefile', '-r', '72', '-x', '60', '-y', String(y), '-W', '1', '-H', '1', pdf
  ]).subarray(-3)];
  const observed = pixel(46);
  [128, 179, 230].forEach((value, i) => expect.soft(Math.abs(observed[i] - value)).toBeLessThanOrEqual(2));
  expect(pixel(64)).toEqual([255, 255, 255]);
  await expect.soft(banner).toHaveCSS('background-color', 'rgba(0, 102, 204, 0.5)');
  const padding = await banner.evaluate(el => parseFloat(getComputedStyle(el).paddingTop));
  expect(padding).toBeCloseTo(6 * 96 / 25.4, 1);
});

test('invalid disclaimer styles leave the saved configuration and export usable', async ({ page }) => {
  await page.getByRole('button', { name: 'Konfiguration bearbeiten' }).click();
  const textarea = page.locator('#configTextarea');
  const original = JSON.parse(await textarea.inputValue());
  for (const invalid of [{ bgColor: 'unknown-paint' }, { opacity: 1.5 }, { padding: '-3mm' }]) {
    const config = structuredClone(original);
    Object.assign(config.disclaimer.pdf, invalid);
    await textarea.fill(JSON.stringify(config));
    await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
    await expect(page.locator('.toast').last()).toHaveClass(/error/);
  }
  expect(await page.evaluate(() => localStorage.getItem('pdfCreatorConfig'))).toBeNull();
  expect(await downloadText(page)).toContain('NICHTS EINZAHLEN!');
});

test('fractional VAT rounds half a cent up on each row of preview and PDF', async ({ page }) => {
  const cases = [
    ['409.99', '6.35', '436,02'], ['410.00', '6.35', '436,04'],
    ['410.01', '6.35', '436,05'], ['500.00', '1.001', '505,01'],
    ['1.00', '0.0000001', '1,00'], ['0.00', '1e21', '0,00']
  ];
  await editConfig(page, config => {
    const table = config.templates.invoice.lineItems;
    table.columns.find((col: any) => col.id === 'vat').options =
      [...new Set(cases.map(([, rate]) => rate))].map(value => ({ value, label: value + '%' }));
    table.defaultItems = cases.map(([price, vat], i) => ({ desc: 'Probe-' + i, qty: 1, unit: 'Stk', price, vat }));
  });
  const lines = page.frameLocator('#previewFrame').locator('tbody tr');
  const pdf = await downloadText(page);
  for (const [i, [, , gross]] of cases.entries()) {
    await expect(lines.nth(i).locator('td').last()).toContainText(gross);
    expect(pdf.split('\n').find(line => line.includes('Probe-' + i))).toContain(gross);
  }
  expect(pdf).toMatch(/Gesamtbetrag:\s*€\s*1\.814,12/);
});

test('retiring options in a saved invoice draft uses the current column defaults', async ({ page }) => {
  const row = page.locator('.line-item').first();
  await row.getByLabel('Beschreibung').fill('Gerettete Position');
  await row.getByLabel('USt %').selectOption('19');
  await editConfig(page, config => {
    const [unit, vat] = ['unit', 'vat'].map(id => config.templates.invoice.lineItems.columns.find((col: any) => col.id === id));
    Object.assign(vat, { default: '10', options: [{ value: '5', label: '5%' }, { value: '10', label: '10%' }] });
    Object.assign(unit, { default: 'archived', options: [{ value: 'box', label: 'Karton' }, { value: 'pcs', label: 'Stück' }] });
  });
  await expect(row.getByLabel('Beschreibung')).toHaveValue('Gerettete Position');
  await expect(row.getByLabel('USt %')).toHaveValue('10');
  await expect(row.getByLabel('Einheit')).toHaveValue('box');
  await expect(page.frameLocator('#previewFrame').locator('body')).toContainText('2.508,00');
  const pdf = await downloadText(page);
  expect(pdf).toContain('Gerettete Position');
  expect(pdf).toMatch(/USt \(10%\):\s*€\s*228,00/);
  expect(pdf).toMatch(/Gesamtbetrag:\s*€\s*2\.508,00/);
});

test('individually valid amounts report the first row that exceeds the invoice total limit', async ({ page }) => {
  await editConfig(page, config => {
    const table = config.templates.invoice.lineItems;
    table.columns.find((col: any) => col.id === 'vat').options = [{ value: '100', label: '100%' }];
    table.defaultItems = Array.from({ length: 40 }, (_, i) => ({ desc: 'Posten ' + (i + 1), qty: 1, price: 900000000000, vat: '100', unit: 'Stk' }));
  });
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast.error').last()).toContainText('Position 40');
  await expect(page.frameLocator('#previewFrame').locator('body')).toContainText('außerhalb');
  const row = page.locator('.line-item').last();
  await row.getByLabel('Netto-€').fill('-1');
  await expect(page.frameLocator('#previewFrame').locator('tbody tr').last().locator('td').last()).toHaveText('—');
  await row.getByLabel('Netto-€').fill('0');
  expect(await downloadText(page)).toMatch(/Gesamtbetrag:\s*€\s*70\.200\.000\.000\.000,00/);
});

test('a large zero-padding disclaimer keeps its entire text inside both physical banners', async ({ page }) => {
  for (const position of ['top', 'bottom']) {
    await editConfig(page, config => {
      Object.assign(config.disclaimer.pdf, { fontSize: '24pt', padding: '0', position });
      config.disclaimer.text.invoice = 'ÜBERPRÜFUNG';
    });
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: /PDF herunterladen/ }).click();
    const path = (await (await pending).path())!;
    const xml = execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' });
    const pageHeight = Number(xml.match(/<page width="[^"]+" height="([^"]+)"/)![1]);
    const word = xml.match(/<word [^>]*yMin="([^"]+)"[^>]*yMax="([^"]+)">ÜBERPRÜFUNG<\/word>/)!;
    const ptPerMM = 72 / 25.4;
    const height = (2 + 24 * 0.43) * ptPerMM;
    const top = position === 'top' ? 2 * ptPerMM : pageHeight - 2 * ptPerMM - height;
    expect.soft(Number(word[1])).toBeGreaterThanOrEqual(top);
    expect.soft(Number(word[2])).toBeLessThanOrEqual(top + height);
    await page.getByRole('button', { name: 'Konfiguration bearbeiten' }).click();
  }
});

test('VAT decimals that would collapse into another rate are rejected without replacing a working invoice', async ({ page }) => {
  await editConfig(page, config => {
    const t = config.templates.invoice.lineItems;
    t.columns.find((col: any) => col.id === 'vat').options = [{ value: '5e-1', label: '0.5%' }, { value: '0.5000', label: '0.5%' }];
    t.defaultItems = ['5e-1', '0.5000'].map((vat, i) => ({ desc: 'Tie-' + i, qty: 1, unit: 'Stk', price: 1, vat }));
  });
  const area = page.locator('#configTextarea');
  const saved = await area.inputValue();
  const c = JSON.parse(saved);
  const rates = c.templates.invoice.lineItems.columns.find((col: any) => col.id === 'vat').options;
  rates.push({ value: '0.49999999999999999', label: 'Just below half' });
  await area.fill(JSON.stringify(c));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
  await expect(page.locator('.toast').last()).toContainText('Genauigkeit');
  expect(await page.evaluate(() => localStorage.getItem('pdfCreatorConfig'))).toBe(saved);
  expect(await downloadText(page)).toMatch(/USt \(0\.5%\):\s*€\s*0,02/);

  const previous = JSON.parse(saved);
  const vat = previous.templates.invoice.lineItems.columns.find((col: any) => col.id === 'vat');
  vat.type = 'text';
  delete vat.options;
  await area.fill(JSON.stringify(previous));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
  const entry = page.locator('.line-item').first().getByLabel('USt %');
  await entry.fill('0.49999999999999999');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast').last()).toContainText('Position 1');
  await entry.fill('0.4999999999999999');
  const text = await downloadText(page);
  expect(text).toMatch(/USt \(0\.4999999999999999%\):\s*€\s*0,00/);
  expect(text).toMatch(/USt \(0\.5%\):\s*€\s*0,01/);
  expect(text).toMatch(/Gesamtbetrag:\s*€\s*2,01/);
});

test('raw JSON VAT numbers retain their original digits during configuration validation', async ({ page }) => {
  await page.getByRole('button', { name: 'Konfiguration bearbeiten' }).click();
  const area = page.locator('#configTextarea');
  const save = page.getByRole('button', { name: 'Konfiguration speichern' });
  const config = JSON.parse(await area.inputValue());
  const invoice = config.templates.invoice;
  const table = invoice.lineItems;
  const column = table.columns.find((field: any) => field.id === 'vat');
  const inherited = invoice.sections.flatMap((section: any) => section.fields).find((field: any) => field.id === 'fromVat');
  const literal = 'original VAT digits';
  column.options = [{ value: literal, label: 'Wörtlich "0.49999999999999999" und \\5' }];
  column.default = '0.5';
  table.defaultItems = [{ desc: 'Positive Probe', qty: 1, unit: 'Stk', price: 1, vat: '0.5' }];
  const json = () => JSON.stringify(config);
  const raw = (value: string) => json().replace(JSON.stringify(literal), value);

  const valid = raw('5.000e-1');
  await area.fill(valid);
  await save.click();
  await expect(page.locator('.toast').last()).toHaveClass(/success/);
  expect(await downloadText(page)).toMatch(/Gesamtbetrag:\s*€\s*1,01/);
  column.options[0].value = 0.5;

  for (const [object, key] of [
    [column.options[0], 'value'], [column, 'default'], [table.defaultItems[0], 'vat'],
    [inherited.options[0], 'value'], [inherited, 'default'],
  ] as const) {
    const previous = object[key];
    object[key] = literal;
    await area.fill(raw('0.49999999999999999'));
    await save.click();
    await expect(page.locator('.toast').last()).toContainText('Genauigkeit');
    expect(await page.evaluate(() => localStorage.getItem('pdfCreatorConfig'))).toBe(valid);
    object[key] = previous;
  }

  table.defaultItems[0].vat = literal;
  await page.evaluate(value => localStorage.setItem('pdfCreatorConfig', value), raw('0.49999999999999999'));
  await page.reload();
  await expect(page.locator('.line-item')).toHaveCount(3);
  expect(await downloadText(page)).toMatch(/Gesamtbetrag:\s*€\s*2\.736,00/);
});
