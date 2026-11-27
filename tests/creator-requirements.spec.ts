import { test, expect } from './test-fixtures';
import type { Page } from './test-fixtures';
import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';

const button = (page: Page) => page.getByRole('button', { name: /PDF herunterladen/ });
const preview = (page: Page) => page.frameLocator('#previewFrame').locator('body');
const configButton = (page: Page) => page.getByRole('button', { name: 'Konfiguration bearbeiten' });

async function config(page: Page) {
  const panel = page.locator('#configTextarea');
  if (!await panel.isVisible()) await configButton(page).click();
  return JSON.parse(await panel.inputValue());
}

async function save(page: Page, data: unknown, valid = true) {
  await page.locator('#configTextarea').fill(JSON.stringify(data));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
  await expect(page.locator('.toast').last()).toHaveClass(valid ? /success/ : /error/);
}

async function pdf(page: Page) {
  const event = page.waitForEvent('download');
  await button(page).click();
  const download = await event;
  const path = (await download.path())!;
  const text = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' });
  return { path, text, name: download.suggestedFilename(), pages: text.trimEnd().split('\f') };
}

async function openOptional(page: Page) {
  await page.locator('.toggle-optional[aria-expanded="false"]').evaluateAll(buttons => buttons.forEach(button => (button as HTMLElement).click()));
}

test.beforeEach(async ({ page }) => { await page.goto('./'); });

test('configuration survives reload, storage failures and an unavailable default pattern', async ({ page }) => {
  const original = await config(page);
  const onlyReport = { ...original, patterns: { overview: original.patterns.report } };
  await page.locator('#configTextarea').fill(JSON.stringify(onlyReport));
  await expect(preview(page)).toContainText('RECHNUNG');
  expect(await page.evaluate(() => localStorage.getItem('pdfCreatorConfig'))).toBeNull();
  await configButton(page).click();
  await expect(page.locator('#configTextarea')).toBeHidden();
  expect(await config(page)).toEqual(original);
  await save(page, onlyReport);
  await page.reload();
  await expect(page.locator('#patternSelect')).toHaveValue('overview');
  await expect(preview(page)).toContainText('BERICHT');
  await config(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('storage write unavailable'); }; });
  await save(page, original, false);
  await expect(page.locator('.toast').last()).toContainText('storage write unavailable');
  expect((await pdf(page)).text).toContain('BERICHT');
  await page.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('storage read unavailable'); }; });
  await page.reload();
  await expect(page.locator('#patternSelect')).toHaveValue('invoice');
  expect((await pdf(page)).text).toContain('RECHNUNG');
});

test('malformed configuration variants preserve the last valid form', async ({ page }) => {
  test.slow(); // Exercises one rejected JSON submission per malformed property.
  await page.evaluate(() => localStorage.setItem('pdfCreatorConfig', '{broken'));
  await page.reload();
  await expect(page.locator('#patternSelect')).toHaveValue('invoice');
  const base = await config(page);
  await save(page, base);
  for (const mutate of [
    (c: any) => { delete c.app; }, (c: any) => { c.patterns = {}; },
    (c: any) => { c.patterns.invoice.templateId = 'missing'; },
    (c: any) => { c.patterns.invoice.sections = ['absent']; },
    (c: any) => { c.templates.invoice.sections[0].id = 'bad id'; },
    (c: any) => { c.templates.invoice.sections[1].id = 'from'; },
    (c: any) => { c.templates.invoice.sections[0].fields[0].id = 'sidebar'; },
    (c: any) => { c.templates.invoice.sections[0].fields[0].type = 'image'; },
    (c: any) => { c.templates.invoice.sections[0].fields[3].options = [null]; },
    (c: any) => { c.templates.invoice.sections[0].fields[0].validation = '['; },
    (c: any) => { c.templates.invoice.page.size = 'unknown'; },
    (c: any) => { c.templates.invoice.header.titleFontSize = -1; },
    (c: any) => { c.templates.invoice.lineItems.columns.pop(); },
    (c: any) => { c.templates.invoice.lineItems.columns.push(c.templates.invoice.lineItems.columns[0]); },
    (c: any) => { c.templates.invoice.lineItems.defaultItems = {}; },
    (c: any) => { c.disclaimer.text.report = 3; },
    (c: any) => { c.customFields.sectionIds = 'from'; }
  ]) {
    const bad = structuredClone(base);
    mutate(bad);
    await save(page, bad, false);
  }
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pdfCreatorConfig')!))).toEqual(base);
  await expect(page.locator('#fromName')).toHaveValue('Musterfirma GmbH');
  expect((await pdf(page)).text).toContain('2.736,00');
});

test('shared-template patterns preserve independent edits and reset every draft', async ({ page }) => {
  const c = await config(page);
  c.patterns.second = { ...c.patterns.invoice, sections: ['from', 'invoice'], showLineItems: false };
  c.templates.invoice.sections[2].order = 0;
  await save(page, c);
  await page.locator('#fromName').fill('First sender');
  await openOptional(page);
  await page.locator('#paymentMethod').selectOption('cash');
  await page.getByLabel('Beschreibung').first().fill('First line');
  await page.locator('#patternSelect').selectOption('second');
  await expect(page.locator('#formContainer .card').first()).toHaveAttribute('id', 'card-invoice');
  await expect(page.locator('#toName')).toHaveCount(0);
  await expect(page.locator('#cardLineItems')).toBeHidden();
  await page.locator('#fromName').fill('Second sender');
  const other = await pdf(page);
  expect(other.text).toContain('Second sender');
  expect(other.text).not.toContain('Gesamtbetrag');
  await page.locator('#patternSelect').selectOption('invoice');
  await expect(page.locator('#fromName')).toHaveValue('First sender');
  await expect(page.locator('#paymentMethod')).toBeVisible();
  await expect(page.getByLabel('Beschreibung').first()).toHaveValue('First line');
  const method = c.templates.invoice.sections[2].fields.find((f: any) => f.id === 'paymentMethod');
  method.options = method.options.filter((o: any) => o.value !== 'cash');
  await save(page, c);
  await expect(page.locator('#paymentMethod')).toHaveValue('bank');
  await page.getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(page.locator('#fromName')).toHaveValue('Musterfirma GmbH');
  await page.locator('#patternSelect').selectOption('second');
  await expect(page.locator('#fromName')).toHaveValue('Musterfirma GmbH');
});

test('configured field types, selected labels and section-local custom pairs round-trip', async ({ page }) => {
  const c = await config(page);
  c.customFields.maxFields = 1;
  c.customFields.sectionIds = ['from', 'to'];
  c.customFields.nameLabel = 'Merkmal';
  c.customFields.valueLabel = 'Angabe';
  c.templates.invoice.sections[0].fields.push(
    { id: 'kind', label: 'Kind', type: 'select', options: [{ value: 1, label: 'Partner' }], default: 1 },
    { id: 'tel1', label: 'Tel1', type: 'phone', placeholder: '+43' },
    { id: 'tel2', label: 'Tel2', type: 'tel' },
    { id: 'meter', label: 'Meter', type: 'number', min: 2, max: 8, step: 2, default: 4 },
    { id: 'contact', label: 'Kontakt', type: 'email', validation: '^.+@example[.]org$' }
  );
  await save(page, c);
  await openOptional(page);
  for (const id of ['tel1', 'tel2']) await expect(page.locator('#' + id)).toHaveAttribute('type', 'tel');
  await expect(page.locator('#tel1')).toHaveAttribute('placeholder', '+43');
  for (const [attr, value] of [['min', '2'], ['max', '8'], ['step', '2']]) await expect(page.locator('#meter')).toHaveAttribute(attr, value);
  await expect(page.locator('#meter')).toHaveValue('4');
  await expect(page.locator('#contact')).toHaveAttribute('type', 'email');
  await expect(page.locator('.add-custom-btn')).toHaveCount(2);
  const pairs = page.locator('.custom-field-row');
  await page.locator('#card-from .add-custom-btn').click();
  await expect(page.getByPlaceholder('Merkmal')).toHaveCount(1);
  await expect(page.getByPlaceholder('Angabe')).toHaveCount(1);
  await expect(preview(page)).not.toContainText('—: —');
  await page.locator('#card-from .add-custom-btn').click();
  await expect(page.locator('.toast').last()).toContainText('Maximale Anzahl');
  await page.locator('#tel1').fill('+43 123456');
  const optional = page.locator('#card-from .toggle-optional');
  await optional.click();
  await expect(page.locator('#tel1')).toBeHidden();
  await optional.click();
  await expect(page.locator('#tel1')).toHaveValue('+43 123456');
  await page.locator('#card-to .add-custom-btn').click();
  await expect(pairs).toHaveCount(2);
  await page.getByPlaceholder('Merkmal').first().fill('Code');
  await page.getByPlaceholder('Angabe').nth(1).fill('Linz');
  for (const [id, invalid, expected] of [['#contact', 'bad', 'Kontakt'], ['#contact', 'a@other.org', 'Kontakt'], ['#meter', '1', 'Meter']]) {
    await page.locator(id).fill(invalid);
    await button(page).click();
    await expect(page.locator('.toast').last()).toContainText(expected);
    await page.locator(id).fill(id === '#meter' ? '4' : 'a@example.org');
  }
  for (const text of ['Kind: Partner', 'Code: —', '—: Linz']) await expect(preview(page)).toContainText(text);
  const result = await pdf(page);
  for (const text of ['Kind: Partner', 'Code: —', '—: Linz', 'a@example.org']) expect(result.text).toContain(text);
  await page.locator('.remove-custom').first().click();
  await expect(preview(page)).not.toContainText('Code:');
  c.customFields.enabled = false;
  await save(page, c);
  await expect(page.locator('.add-custom-btn')).toHaveCount(0);
  await expect(preview(page)).not.toContainText('—: Linz');
});

test('invoice rows inherit VAT and reconcile against an independent cent calculation', async ({ page }) => {
  test.slow(); // Builds the mixed-rate invoice using individual form controls.
  await openOptional(page);
  await page.locator('#fromVat').selectOption('19');
  const add = page.getByRole('button', { name: '+ Position hinzufügen' });
  const rows = page.locator('.line-item');
  while (await rows.count()) await page.locator('.remove-item').last().click();
  const inputs = [[50, 5, 20], [125, 85, 19], [350, 1299, 10], [100, 0, 0], [100, 140, 10]];
  let netSum = 0n, taxSum = 0n;
  const byRate = new Map<number, bigint>();
  const money = (cents: bigint) => (Number(cents) / 100).toFixed(2).replace('.', ',');
  const grossRows: string[] = [];
  for (const [i, [quantity, price, rate]] of inputs.entries()) {
    await add.click();
    const row = rows.last();
    await expect(row.getByLabel('USt %')).toHaveValue('19');
    await row.getByLabel('Beschreibung').fill('Dienst-' + (i + 1));
    await row.getByLabel('Menge').fill(String(quantity / 100));
    await row.getByLabel('Netto-€').fill(String(price / 100));
    await row.getByLabel('USt %').selectOption(String(rate));
    const net = (BigInt(quantity * price) + 50n) / 100n;
    const tax = (net * BigInt(rate) + 50n) / 100n;
    netSum += net;
    taxSum += tax;
    byRate.set(rate, (byRate.get(rate) || 0n) + tax);
    grossRows.push(money(net + tax));
  }
  await add.click();
  await rows.last().getByLabel('Beschreibung').fill('Discard me');
  await rows.last().getByRole('button', { name: 'Position entfernen' }).click();
  const body = page.frameLocator('#previewFrame');
  const text = (await pdf(page)).text;
  for (const [index, gross] of grossRows.entries()) {
    await expect(body.locator('tbody tr').nth(index).locator('td').last()).toContainText(gross);
    expect(text.split('\n').find(line => line.includes('Dienst-' + (index + 1)))?.trimEnd()).toMatch(new RegExp(gross + '$'));
  }
  expect(text).not.toContain('Discard me');
  const ordered = [...byRate].sort(([a], [b]) => a - b);
  for (const [i, [rate, cents]] of ordered.entries()) {
    const expected = 'USt (' + rate + '%): € ' + money(cents);
    await expect(body.locator('.totals-row').nth(i + 1)).toContainText('USt (' + rate + '%):');
    expect(text.replace(/\s+/g, ' ')).toContain(expected);
  }
  for (const [label, amount] of [['Zwischensumme', money(netSum)], ['Gesamtbetrag', money(netSum + taxSum)]]) {
    await expect(body.locator('.totals-row').filter({ hasText: label })).toContainText(amount);
    expect(text.replace(/\s+/g, ' ')).toContain(label + ': € ' + amount);
  }
});

for (const [zone, today] of [['America/Los_Angeles', '2024-02-28'], ['Asia/Tokyo', '2024-02-29']]) {
  test.describe('calendar ' + zone, () => {
    test.use({ timezoneId: zone });
    test('dates and due days follow local defaults and calendar arithmetic in ' + zone, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2024-02-29T06:00:00Z'));
      await page.reload();
      await expect(page.locator('#invDate')).toHaveValue(today);
      await page.locator('#patternSelect').selectOption('report');
      await expect(page.locator('#reportDate')).toHaveValue(today);
      await page.locator('#patternSelect').selectOption('invoice');
      await openOptional(page);
      for (const [date, days, expected] of [['2024-02-29', '0', '29.02.2024'], ['2024-02-29', '1', '01.03.2024'], ['2024-12-31', '', '14.01.2025']]) {
        await page.locator('#invDate').fill(date);
        await page.locator('#dueDays').fill(days);
        await expect(preview(page)).toContainText('Fällig: ' + expected);
        expect((await pdf(page)).text).toContain('Fällig: ' + expected);
      }
    });
  });
}

test('invoice rejects invalid dates, quantities, descriptions and VAT until corrected', async ({ page }) => {
  const c = await config(page);
  c.templates.invoice.lineItems.columns.find((col: any) => col.id === 'vat').options.push({ value: '-2', label: '-2%' });
  await save(page, c);
  const files: string[] = [];
  page.on('download', file => files.push(file.suggestedFilename()));
  const first = page.locator('.line-item').first();
  for (const [field, invalid, valid, label] of [
    [page.locator('#invDate'), '', '2024-01-01', 'Rechnungsdatum'],
    [first.getByLabel('Beschreibung'), '  ', 'Artikel', 'Position'],
    [first.getByLabel('Menge'), '0', '1', 'Position'],
    [first.getByLabel('Netto-€'), '-1', '2', 'Position']
  ] as const) {
    await field.fill(invalid);
    await button(page).click();
    await expect(page.locator('.toast').last()).toContainText(label);
    await field.fill(valid);
  }
  await first.getByLabel('USt %').selectOption('-2');
  await button(page).click();
  await expect(page.locator('.toast').last()).toContainText('Position');
  await first.getByLabel('USt %').selectOption('0');
  expect((await pdf(page)).text).toContain('Artikel');
  expect(files).toHaveLength(1);
});

test('literal user text and private form data stay in the local document', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const requests: { url: string; method: string; body: string }[] = [];
  page.on('request', r => {
    if (/^https?:/.test(r.url())) requests.push({ url: r.url(), method: r.method(), body: r.postData() || '' });
  });
  await page.reload();
  const c = await config(page);
  const marker = 'Privat <b>Wien</b> & "Ö"';
  c.disclaimer.text.invoice = marker + '-B';
  await save(page, c);
  await page.locator('#fromName').fill(marker + '-S');
  await page.getByLabel('Beschreibung').first().fill(marker + '-P');
  await page.locator('#card-from .add-custom-btn').click();
  await page.getByRole('textbox', { name: 'Feldname', exact: true }).fill('Projekt');
  await page.getByRole('textbox', { name: 'Feldwert', exact: true }).fill(marker + '-F');
  for (const suffix of ['B', 'S', 'P', 'F']) await expect(preview(page)).toContainText(marker + '-' + suffix);
  await expect(page.frameLocator('#previewFrame').locator('b')).toHaveCount(0);
  await expect(page.locator('#previewFrame')).toHaveAttribute('sandbox', 'allow-same-origin');
  const text = (await pdf(page)).text.replace(/\s+/g, ' ');
  for (const suffix of ['B', 'S', 'P', 'F']) expect(text).toContain(marker + '-' + suffix);
  for (const req of requests) {
    expect(new URL(req.url).origin).toBe(origin);
    expect(req.method).toBe('GET');
    expect(decodeURI(req.url) + req.body).not.toContain('Privat');
  }
  for (const font of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf']) expect(requests.filter(r => r.url.endsWith('/' + font))).toHaveLength(1);
});

test('template detail switches independently control the invoice preview and PDF', async ({ page }) => {
  test.slow(); // Each independent visibility flag is checked in its own downloaded document.
  const c = await config(page);
  c.templates.invoice.sections[2].fields.find((f: any) => f.id === 'note').default = 'Sondernotiz';
  await save(page, c);
  const h = c.templates.invoice.header, f = c.templates.invoice.footer;
  const flags: [any, string, string][] = [
    [h, 'showFrom', 'Musterfirma GmbH'], [h, 'showTo', 'Kundenfirma AG'], [h, 'showTitle', 'RECHNUNG'],
    [f, 'showBank', 'IBAN:'], [f, 'showNote', 'Sondernotiz'], [f, 'showTotals', 'Gesamtbetrag']
  ];
  for (const [obj, key, token] of flags) {
    obj[key] = false;
    await save(page, c);
    const text = (await pdf(page)).text;
    expect(text).not.toContain(token);
    await expect(preview(page)).not.toContainText(token);
    for (const [, other, present] of flags.filter(([, other]) => other !== key)) {
      expect(text, other).toContain(present);
      await expect(preview(page)).toContainText(present);
    }
    obj[key] = true;
  }
  await openOptional(page);
  await page.locator('#toTax').fill('ATU-KUNDE');
  await page.locator('#toRef').fill('Ref-009');
  await page.locator('#paymentMethod').selectOption('cash');
  await page.locator('#card-from .add-custom-btn').click();
  await page.getByRole('textbox', { name: 'Feldname', exact: true }).fill('Projekt');
  await page.getByRole('textbox', { name: 'Feldwert', exact: true }).fill('Eigenwert');
  const text = (await pdf(page)).text;
  for (const content of ['Barzahlung', 'ATU-KUNDE', 'Ref-009', 'Projekt: Eigenwert']) {
    expect(text).toContain(content);
    await expect(preview(page)).toContainText(content);
  }
  f.showCustomFields = false;
  await save(page, c);
  await expect(preview(page)).not.toContainText('Eigenwert');
  expect((await pdf(page)).text).not.toContain('Eigenwert');
});

test('blank and report exports preserve supported Unicode, fields and safe names', async ({ page }) => {
  await page.locator('#patternSelect').selectOption('blank');
  await page.locator('.add-custom-btn').first().click();
  await page.getByRole('textbox', { name: 'Feldwert', exact: true }).fill('Single custom');
  const pairOnly = await pdf(page);
  expect(pairOnly.name).toBe('blank_doc.pdf');
  expect(pairOnly.text).toContain('—: Single custom');
  await page.locator('.remove-custom').click();
  await openOptional(page);
  await page.locator('#docContent').fill('Cafe\u0301\tΕλλάδα\nКиїв');
  const onlyBody = await pdf(page);
  expect(onlyBody.text).toMatch(/Café\s+Ελλάδα\s+Київ/);
  await expect(preview(page)).toContainText('Київ');
  const title = 'A/:?*' + 'z'.repeat(110);
  await page.locator('#docTitle').fill(title);
  expect((await pdf(page)).name).toBe('blank_' + ('A____' + 'z'.repeat(110)).slice(0, 100) + '.pdf');
  await page.locator('#patternSelect').selectOption('report');
  await openOptional(page);
  await page.locator('#version').fill('v7.5');
  await page.locator('#executiveSummary').fill('Resumen');
  const report = await pdf(page);
  expect(report.text).toContain('Version: v7.5');
  expect(report.text).toContain('Resumen');
  expect(report.text).not.toContain('Hauptinhalt');
  await expect(preview(page)).toContainText('Version: v7.5');
});

test('banner toggles, fallback text and page positions agree with the exported pages', async ({ page }) => {
  test.slow(); // Verifies multiple physical pages after each switch.
  const c = await config(page);
  const banners = page.frameLocator('#previewFrame').locator('.disclaimer-banner');
  for (const [pattern, expected] of [['invoice', 'NICHTS EINZAHLEN'], ['report', 'Kein echter Bericht'], ['blank', 'Keine echten Zahlungsdaten']]) {
    await page.locator('#patternSelect').selectOption(pattern);
    await expect(banners).toContainText(expected);
  }
  await openOptional(page);
  await page.locator('#docContent').fill(Array.from({ length: 120 }, (_, i) => 'Absatz ' + i).join('\n'));
  delete c.disclaimer.text.blank;
  for (const pos of ['top', 'bottom']) {
    c.disclaimer.pdf.position = pos;
    await save(page, c);
    await expect(banners).toHaveText('TEST — Testdokument!');
    expect(await banners.evaluate((e, pos) => pos === 'top' ? !e.previousElementSibling : !e.nextElementSibling, pos)).toBe(true);
    const document = await pdf(page);
    expect(document.pages.length).toBeGreaterThan(1);
    for (const text of document.pages) {
      const lines = text.trim().split(/\n+/).map(line => line.trim());
      expect(pos === 'top' ? lines[0] : lines.at(-1)).toBe('TEST — Testdokument!');
    }
  }
  await page.locator('#disclaimerCheckbox').uncheck();
  await expect(banners).toHaveCount(0);
  expect((await pdf(page)).text).not.toContain('Testdokument');
  await page.locator('#disclaimerCheckbox').check();
  c.disclaimer.text.blank = '';
  await save(page, c);
  await expect(banners).toHaveCount(0);
  expect((await pdf(page)).text).not.toContain('Testdokument');
  c.disclaimer.text.blank = 'HiddenByConfig';
  c.disclaimer.enabled = false;
  await save(page, c);
  await expect(page.locator('#disclaimerCheckbox')).toBeDisabled();
  await expect(banners).toHaveCount(0);
  expect((await pdf(page)).text).not.toContain('HiddenByConfig');
});

test('banner style unit conversions, paper bounds and background alpha have physical effects', async ({ page }) => {
  test.slow(); // Each opacity case includes an independent PDF rasterization.
  const c = await config(page);
  Object.assign(c.disclaimer.pdf, { fontSize: '12pt', color: '#123456', bgColor: '#010203' });
  const banner = page.frameLocator('#previewFrame').locator('.disclaimer-banner');
  for (const [unit, mm] of [['0', 0], ['2mm', 2], ['0.2cm', 2], ['12pt', 25.4 / 6], ['12px', 25.4 / 8], ['.2in', 5.08]] as const) {
    c.disclaimer.pdf.padding = unit;
    await save(page, c);
    expect(await banner.evaluate(el => parseFloat(getComputedStyle(el).paddingLeft))).toBeCloseTo(mm * 96 / 25.4, 1);
    await expect(banner).toHaveCSS('color', 'rgb(18, 52, 86)');
    await expect(banner).toHaveCSS('font-size', '16px');
  }
  for (const [background, opacity, expected] of [['red', 0, [255, 255, 255]], ['red', 1, [255, 0, 0]], ['rgba(255,0,0,0.5)', 0.5, [255, 191, 191]]] as const) {
    Object.assign(c.disclaimer.pdf, { bgColor: background, opacity, padding: '3mm' });
    await save(page, c);
    const document = await pdf(page);
    const rgb = execFileSync('pdftoppm', ['-singlefile', '-r', '72', '-x', '60', '-y', '12', '-W', '1', '-H', '1', document.path]).subarray(-3);
    expected.forEach((v, i) => expect(Math.abs(rgb[i] - v)).toBeLessThanOrEqual(2));
    expect(document.text).toContain('TEST');
  }
  const files: string[] = [];
  page.on('download', d => files.push(d.suggestedFilename()));
  for (const [padding, text] of [['200mm', 'NOTE'], ['2mm', 'LONG DISCLAIMER '.repeat(900)]]) {
    c.disclaimer.pdf.padding = padding;
    c.disclaimer.text.invoice = text;
    await save(page, c);
    await button(page).click();
    await expect(page.locator('.toast').last()).toHaveClass(/error/);
  }
  c.disclaimer.text.invoice = 'Recovered banner';
  await save(page, c);
  expect((await pdf(page)).text).toContain('Recovered banner');
  expect(files).toHaveLength(1);
});

test('PDF paper size and clamped margins match independent bounding boxes', async ({ page }) => {
  const c = await config(page);
  c.disclaimer.enabled = false;
  c.templates.report.header.titleText = 'HEADERMARK';
  await page.locator('#patternSelect').selectOption('report');
  await openOptional(page);
  await page.locator('#body').fill('MarginProbe '.repeat(750) + 'FINAL-MARKER');
  for (const [size, orientation, dims, left, top] of [
    ['a4', 'portrait', [595.28, 841.89], 5, 10],
    ['a5', 'landscape', [595.28, 419.53], 419.53 * 25.4 / 72 / 4, 11]
  ] as const) {
    c.templates.report.page = { size, orientation };
    const right = size === 'a4' ? 13 : 35;
    const bottom = size === 'a4' ? 15 : 30;
    c.templates.report.margin = { left: size === 'a4' ? -10 : 1000, top, right, bottom };
    await save(page, c);
    const result = await pdf(page);
    const bbox = execFileSync('pdftotext', ['-bbox', result.path, '-'], { encoding: 'utf8' });
    const pageBox = bbox.match(/<page width="([\d.]+)" height="([\d.]+)"/)!;
    const header = bbox.match(/<word xMin="([\d.]+)" yMin="([\d.]+)"[^>]*>HEADERMARK</)!;
    const words = [...bbox.matchAll(/<word xMin="[\d.]+" yMin="[\d.]+" xMax="([\d.]+)" yMax="([\d.]+)">MarginProbe<\/word>/g)];
    expect(words).toHaveLength(750);
    const maximumX = Math.max(...words.map(word => Number(word[1]))) * 25.4 / 72;
    const maximumY = Math.max(...words.map(word => Number(word[2]))) * 25.4 / 72;
    const rightEdge = dims[0] * 25.4 / 72 - right;
    const bottomEdge = dims[1] * 25.4 / 72 - bottom;
    expect(maximumX).toBeLessThanOrEqual(rightEdge + 0.5);
    expect(maximumX).toBeGreaterThan(rightEdge - 26);
    expect(maximumY).toBeLessThanOrEqual(bottomEdge + 1);
    expect(maximumY).toBeGreaterThan(bottomEdge - 6);
    expect(result.text).toContain('FINAL-MARKER');
    expect(Number(pageBox[1])).toBeCloseTo(dims[0], 1);
    expect(Number(pageBox[2])).toBeCloseTo(dims[1], 1);
    expect(Number(header[1]) * 25.4 / 72).toBeCloseTo(left, 1);
    expect(Math.abs(Number(header[2]) * 25.4 / 72 - top)).toBeLessThan(2);
    const frame = await page.locator('#previewFrame').boundingBox();
    expect(frame!.width / frame!.height).toBeCloseTo(dims[0] / dims[1], 2);
  }

  c.templates.blank.page = { size: 'a10', orientation: 'portrait' };
  delete c.templates.blank.margin;
  await save(page, c);
  await page.locator('#patternSelect').selectOption('blank');
  await openOptional(page);
  await page.locator('#docTitle').fill('A B C');
  const compact = await pdf(page);
  expect(compact.pages).toHaveLength(1);
  const compactText = execFileSync('pdftotext', ['-raw', compact.path, '-'], { encoding: 'utf8' });
  expect(compactText.trim().split(/\s+/)).toEqual(['A', 'B', 'C']);
});

test('HTTP and FileReader failures are recoverable and simultaneous exports share both fonts', async ({ page }) => {
  const fontUrl = '**/DejaVuSans.ttf';
  const requests: string[] = [];
  page.on('request', r => { if (r.url().endsWith('.ttf')) requests.push(r.url().split('/').at(-1)!); });
  await page.locator('#invNumber').fill('RECOVER-008');
  await page.route(fontUrl, route => route.fulfill({ status: 503, body: 'unavailable' }));
  await button(page).click();
  await expect(page.locator('.toast').last()).toContainText('PDF-Schrift');
  await page.unroute(fontUrl);
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob: Blob) {
      FileReader.prototype.readAsDataURL = read;
      Object.defineProperty(this, 'error', { value: new DOMException('Font reader unavailable') });
      this.dispatchEvent(new Event('error'));
    };
  });
  await button(page).click();
  await expect(page.locator('.toast').last()).toContainText('Font reader unavailable');
  requests.length = 0;
  const names: string[] = [];
  page.on('download', d => names.push(d.suggestedFilename()));
  await button(page).evaluate(b => { b.click(); b.click(); });
  await expect.poll(() => names.length).toBe(2);
  const recovered = await pdf(page);
  expect(names).toEqual(Array(3).fill('invoice_RECOVER-008.pdf'));
  expect(requests.sort()).toEqual(['DejaVuSans-Bold.ttf', 'DejaVuSans.ttf']);
  expect(recovered.text).toContain('RECOVER-008');
  const fonts = execFileSync('pdffonts', [recovered.path], { encoding: 'utf8' });
  expect(fonts.match(/DejaVu\s+CID TrueType\s+Identity-H\s+yes/g)).toHaveLength(2);
});

test('diagnostics handle sync, async and global errors and dismiss notifications', async ({ page }) => {
  await page.evaluate(() => (window as any).logDebug('CHECK', 'OFF-MARKER'));
  await expect(page.locator('#debugPanel')).not.toContainText('OFF-MARKER');
  await page.locator('#debugToggle').click();
  await page.evaluate(() => {
    const app = window as any;
    for (let i = 0; i < 210; i++) app.logDebug('CHECK', 'MARK-' + String(i).padStart(3, '0'));
  });
  const panel = page.locator('#debugPanel');
  await expect(panel).toContainText(/\[\d\d:\d\d:\d\d\].*MARK-209/);
  await expect(panel).toBeVisible();
  expect((await panel.textContent())!.split('\n')).toHaveLength(200);
  await expect(panel).not.toContainText('MARK-000');
  const reported = await page.evaluate(async () => {
    (window as any).safe(() => { throw new Error('sync-failure'); }, 'sync-check')();
    await (window as any).safe(async () => { throw new Error('async-failure'); }, 'async-check')();
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('event-failure'), cancelable: true }));
    // Use a fulfilled promise so the synthetic event is the only error being tested.
    const evt = Object.assign(new Event('unhandledrejection', { cancelable: true }), {
      promise: Promise.resolve(), reason: new Error('rejection-failure')
    });
    window.dispatchEvent(evt);
    return Array.from(document.querySelectorAll('.toast.error'), element => element.textContent);
  });
  for (const message of ['sync-failure', 'async-failure', 'event-failure', 'rejection-failure']) {
    await expect(panel).toContainText(message);
    expect(reported.filter(text => text === 'Fehler: ' + message)).toHaveLength(1);
  }
  await expect(page.locator('.toast.error')).toHaveCount(0, { timeout: 6500 });
  await page.locator('#debugToggle').click();
  await expect(panel).toBeHidden();
  expect((await pdf(page)).text).toContain('RECHNUNG');
});

test('layout breakpoints, keyboard focus and print visibility preserve document access', async ({ page }) => {
  test.slow(); // Examine eight breakpoints, keyboard interaction and the print stylesheet.
  for (const width of [320, 375, 500, 501, 768, 900, 901, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const sidebar = document.querySelector('#sidebar')!.getBoundingClientRect();
      const main = document.querySelector('main')!.getBoundingClientRect();
      return {
        vertical: main.top >= sidebar.bottom - 1, overflow: document.documentElement.scrollWidth > innerWidth,
        labels: getComputedStyle(document.querySelector('.line-item label')!).display
      };
    });
    expect(layout).toEqual({ vertical: width <= 900, overflow: false, labels: width <= 500 ? 'block' : 'none' });
  }
  await page.setViewportSize({ width: 320, height: 812 });
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const control = page.locator('.toggle-optional').first();
  await control.focus();
  await page.keyboard.press('Space');
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  const target = await control.getAttribute('aria-controls');
  await expect(page.locator('#' + target)).toBeVisible();
  await page.getByRole('button', { name: 'Vorschau aktualisieren' }).click();
  await expect(page.locator('main')).toBeFocused();
  await configButton(page).click();
  await page.locator('#debugToggle').click();
  await page.emulateMedia({ media: 'print' });
  for (const id of ['#sidebar', '.app-header', '#debugPanel', '#configEditor', '#toast-container']) await expect(page.locator(id)).toBeHidden();
  await expect(page.locator('#previewFrame')).toBeVisible();
  await expect(preview(page)).toContainText('RECHNUNG');
});

test('long labels and expanded invoice fields stay inside the form and preview', async ({ page }) => {
  const c = await config(page);
  const table = c.templates.invoice.lineItems;
  c.templates.invoice.page.size = 'a6';
  c.patterns.invoice.label = 'AusführlichesMuster'.repeat(20);
  table.label = 'Positionsübersicht'.repeat(20);
  table.columns.push(...Array.from({ length: 14 }, (_, index) => ({
    id: 'extra' + index, type: index ? 'text' : 'textarea', label: 'ZusätzlichePositionsangabe' + index,
  })));
  await save(page, c);
  await openOptional(page);
  await page.locator('#formContainer .add-custom-btn').first().click();
  await page.locator('.custom-field-row input').first().fill('Bezeichnung'.repeat(20));
  await page.locator('.custom-field-row input').last().fill('Wert'.repeat(40));
  for (const width of [280, 320, 501, 900, 901, 1440]) {
    await page.setViewportSize({ width, height: 725 });
    const layout = await page.evaluate(() => {
      const page = document.documentElement;
      const sidebar = document.querySelector('#sidebar')!;
      const frame = document.querySelector<HTMLIFrameElement>('#previewFrame')!.contentDocument!.documentElement;
      const centers = [...document.querySelectorAll('.custom-field-row > *')].map(element => {
        const rect = element.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
      return {
        overflow: [page, sidebar, frame].some(element => element.scrollWidth > element.clientWidth + 1),
        centers: Math.max(...centers) - Math.min(...centers),
      };
    });
    expect(layout.overflow, `${width}px`).toBe(false);
    expect(layout.centers, `${width}px`).toBeLessThanOrEqual(1);
  }
  const tableRegion = page.frameLocator('#previewFrame').getByRole('region', { name: 'Rechnungspositionen' });
  await expect(tableRegion).toHaveAttribute('tabindex', '0');

  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  for (const width of [280, 320, 901]) {
    await page.setViewportSize({ width, height: 725 });
    const clipped = await page.locator('#sidebar button:visible').evaluateAll(buttons => buttons.flatMap(button => {
      const text = document.createRange();
      text.selectNodeContents(button);
      const span = text.getBoundingClientRect();
      const bounds = button.getBoundingClientRect();
      return span.left < bounds.left - 1 || span.right > bounds.right + 1 ? [button.id || button.textContent] : [];
    }));
    expect(clipped, `${width}px with 200% text size`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test('wide invoice tables paginate without dropping or clipping configured columns', async ({ page }) => {
  const c = await config(page);
  const template = c.templates.invoice;
  template.page.size = 'a6';
  const table = template.lineItems;
  table.defaultItems = table.defaultItems.slice(0, 2);
  const markers: string[] = [];
  for (let index = 1; index <= 14; index++) {
    const id = 'extra' + index;
    table.columns.push({ id, label: 'Spalte-' + index, type: 'text' });
    table.defaultItems.forEach((row: any, position: number) => {
      const marker = `Probe${position + 1}x${index.toString().padStart(2, '0')}`;
      row[id] = marker;
      markers.push(marker);
    });
  }
  await save(page, c);
  const file = await pdf(page);
  expect(file.text.match(/Probe[12]x\d\d/g)?.sort()).toEqual(markers.sort());
  const bbox = execFileSync('pdftotext', ['-bbox', file.path, '-'], { encoding: 'utf8' });
  const pages = [...bbox.matchAll(/<page width="([\d.]+)" height="[\d.]+">([\s\S]*?)<\/page>/g)];
  expect(pages.length).toBeGreaterThan(2);
  expect(file.pages.filter(text => text.includes('Probe')).every(text => text.includes('Pos.'))).toBe(true);
  for (const [, width, contents] of pages) {
    for (const [, right] of contents.matchAll(/xMax="([\d.]+)"[^>]*>Probe[12]x\d\d</g)) {
      expect(Number(right)).toBeLessThan(Number(width) - 15 * 72 / 25.4 + 1);
    }
  }
  expect(file.text).toMatch(/Gesamtbetrag:\s*€\s*2\.160,00/);
});

test('all three default templates expose labelled controls and pass the Chromium accessibility scan', async ({ page, browserName }) => {
  test.slow(); // Axe scans each template in a separate document state.
  for (const pattern of ['invoice', 'report', 'blank']) {
    await page.locator('#patternSelect').selectOption(pattern);
    await expect(page.locator('#previewFrame')).toHaveAttribute('title', 'PDF-Vorschau');
    await expect(page.locator('#toast-container')).toHaveAttribute('role', 'status');
    if (browserName === 'chromium') {
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(result.violations.map(v => v.id)).toEqual([]);
    }
  }
});

test('default disclaimer geometry, glyph mapping and configured invoice title size match PDF output', async ({ page }) => {
  const c = await config(page);
  const result = await pdf(page);
  expect(result.text).toContain('⊘ TEST — NICHTS EINZAHLEN!');
  const bounds = (path: string, word: string) => {
    const xml = execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' });
    const m = xml.match(new RegExp('<word xMin="([\\d.]+)" yMin="([\\d.]+)" xMax="([\\d.]+)" yMax="([\\d.]+)">' + word + '</word>'))!;
    return m.slice(1).map(Number);
  };
  const baseline = bounds(result.path, 'RECHNUNG');
  expect(baseline[0]).toBeCloseTo(42.52, 1);
  expect(baseline[1]).toBeCloseTo(68.91, 1);
  expect(bounds(result.path, 'TEST')[1]).toBeCloseTo(10.51, 1);
  c.templates.invoice.header.titleFontSize = 27;
  await save(page, c);
  await expect(page.frameLocator('#previewFrame').getByText('RECHNUNG', { exact: true })).toHaveCSS('font-size', '36px');
  const enlarged = bounds((await pdf(page)).path, 'RECHNUNG');
  expect((enlarged[3] - enlarged[1]) / (baseline[3] - baseline[1])).toBeCloseTo(27 / 18, 2);
  await page.locator('#patternSelect').selectOption('report');
  expect((await pdf(page)).text).toContain('⚠ TEST — Kein echter Bericht!');
});
