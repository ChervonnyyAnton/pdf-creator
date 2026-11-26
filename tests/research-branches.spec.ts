import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from './test-fixtures';

const defaults = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));

async function start(page: Page, edit: (config: any) => void) {
  const config = structuredClone(defaults);
  edit(config);
  await page.addInitScript(data => localStorage.setItem('pdfCreatorConfig', JSON.stringify(data)), config);
  await page.goto('./');
}

async function exportText(page: Page) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  const path = (await (await event).path())!;
  return execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' });
}

declare function dueDateFor(date: string, days: string): string;
declare function fmtMoney(value: unknown): string;
declare function logDebug(type: string, message: string): void;
declare function safe(fn: () => unknown, name?: string): () => unknown;
declare function showToast(message: string, type?: string): void;
declare function toggleOptional(button: HTMLElement): void;
declare function getCustomFields(container: string): Array<{ name: string; value: string }>;

test('sparse saved templates use paper, banner, table and display defaults', async ({ page }) => {
  await start(page, c => {
    delete c.disclaimer.pdf;
    c.customFields = { enabled: true };
    for (const t of [c.templates.invoice, c.templates.report]) {
      delete t.page;
      delete t.margin;
      delete t.header;
      delete t.footer;
      for (const s of t.sections) {
        delete s.order;
        delete s.icon;
      }
    }
    c.templates.report.sections = [{ id: 'extra', label: 'Details', fields: [{ id: 'summary', label: 'Text', type: 'text', required: true, default: 'Ohne Metadaten' }] }];
    c.patterns.report.sections = ['extra'];
    const payment = c.templates.invoice.sections[2].fields.find((f: any) => f.id === 'paymentMethod');
    Object.assign(payment, { type: 'text', default: 'Zahlungsvereinbarung' });
    delete payment.options;
    const table = c.templates.invoice.lineItems;
    delete table.label;
    delete table.defaultItems;
    table.columns.find((col: any) => col.id === 'qty').label = '';
    table.columns.find((col: any) => col.id === 'vat').options = [{ label: 'Standard', value: '' }];
  });
  const preview = page.frameLocator('#previewFrame').locator('body');
  await expect(preview).toContainText('RECHNUNG');
  await expect(page.locator('#lineItemsTitle')).toContainText('Positionen');
  await expect(page.locator('#lineItemsHeader')).toContainText('qty');
  await expect(page.locator('.line-item')).toHaveCount(0);
  await page.locator('#addLineItemButton').click();
  const row = page.locator('.line-item');
  await row.getByLabel('Beschreibung').fill('Ersatzwerte');
  await row.locator('[data-column=qty]').fill('');
  await row.locator('[data-column=price]').fill('');
  await expect(preview.locator('tbody tr td').nth(2)).toBeEmpty();
  await expect(preview.locator('tbody tr td').nth(4)).toContainText('0,00');
  await buttonRejects(page, 'Position');
  await row.locator('[data-column=qty]').fill('2');
  await row.locator('[data-column=price]').fill('4');
  await page.locator('#card-from .add-custom-btn').click();
  await page.getByPlaceholder('Feldname').fill('Bestellung');
  await page.getByPlaceholder('Feldwert').fill('A001');
  const text = await exportText(page);
  for (const value of ['Zahlungsvereinbarung', 'Ersatzwerte', 'Bestellung: A001', '9,60', '20%']) expect(text).toContain(value);
  await page.locator('#patternSelect').selectOption('report');
  await expect(page.locator('.toggle-optional')).toHaveCount(0);
  await expect(preview).toContainText('BERICHT');
  await expect(preview).toContainText('Datum: —');
  const report = await exportText(page);
  for (const value of ['BERICHT', 'Datum: —', 'Ohne Metadaten']) expect(report).toContain(value);
});

async function buttonRejects(page: Page, reason: string) {
  await page.getByRole('button', { name: /PDF herunterladen/ }).click();
  await expect(page.locator('.toast').last()).toContainText(reason);
}

test('removed draft sections and disabled commands leave the new template intact', async ({ page }) => {
  await page.goto('./');
  await page.locator('#card-from .toggle-optional').click();
  await page.locator('#card-from .add-custom-btn').click();
  await page.evaluate(() => {
    (window as any).oldPairButton = document.querySelector('#card-from .add-custom-btn');
  });
  await page.getByRole('button', { name: 'Konfiguration bearbeiten' }).click();
  const editor = page.locator('#configTextarea');
  const config = JSON.parse(await editor.inputValue());
  config.patterns.invoice.sections = ['to'];
  delete config.templates.invoice.lineItems;
  config.templates.report.header.showTitle = false;
  await editor.fill(JSON.stringify(config));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
  await page.evaluate(() => (window as any).oldPairButton.click());
  await expect(page.locator('#card-from')).toHaveCount(0);
  await expect(page.locator('.custom-field-row')).toHaveCount(0);
  config.customFields.enabled = false;
  await editor.fill(JSON.stringify(config));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
  await page.evaluate(() => (window as any).oldPairButton.click());
  await page.locator('#patternSelect').selectOption('report');
  await page.locator('#addLineItemButton').dispatchEvent('click');
  await expect(page.locator('.line-item')).toHaveCount(0);
  await expect(page.frameLocator('#previewFrame').locator('body')).not.toContainText('BERICHT');
  const text = await exportText(page);
  expect(text).toContain('Testbericht');
  expect(text).not.toContain('BERICHT');
});

test('numeric boundaries, overflow and incomplete form fragments have explicit results', async ({ page }) => {
  await page.goto('./');
  const result = await page.evaluate(() => {
    const card = document.createElement('div');
    const toggle = document.createElement('button');
    card.append(toggle);
    toggleOptional(toggle);
    const orphanResult = toggle.getAttribute('aria-expanded');
    const panel = document.createElement('div');
    card.append(panel);
    toggleOptional(toggle);
    const partialResult = [toggle.getAttribute('aria-expanded'), panel.classList.contains('visible')];
    const custom = document.createElement('div');
    custom.id = 'partially-restored-pairs';
    custom.innerHTML = '<div class="custom-field-row"></div><div class="custom-field-row"><input value="Auftrag"></div>';
    document.body.append(custom);
    const pairs = getCustomFields(custom.id);
    custom.remove();
    return { orphanResult, partialResult, pairs, money: fmtMoney(null),
      dates: [dueDateFor('', '1'), dueDateFor('invalid-date', '1'), dueDateFor('2025-01-01', '1e306')] };
  });
  expect(result).toMatchObject({ orphanResult: null, partialResult: ['true', true], pairs: [{ name: 'Auftrag', value: '—' }], dates: ['', '', ''] });
  expect(result.money).toMatch(/0,00/);
  const prices = page.getByLabel('Netto-€');
  await prices.nth(0).fill('1e306');
  await prices.nth(1).fill('1e306');
  await buttonRejects(page, 'Position 1');
  await prices.nth(0).fill('10');
  await buttonRejects(page, 'Position 2');
  await prices.nth(1).fill('20');
  expect(await exportText(page)).toContain('Gesamtbetrag');
  // A partially restored form can lose a control. Collection must tolerate it
  // and export validation must still report its required field.
  await page.locator('#toName').evaluate(node => node.remove());
  await page.locator('#disclaimerCheckbox').evaluate(node => node.remove());
  await page.locator('#showPreviewButton').click();
  await expect(page.frameLocator('#previewFrame').locator('.disclaimer-banner')).toContainText('TEST');
  await buttonRejects(page, 'Kunde / Firma');
});

test('invalid banner types and unrepresentable dimensions preserve a working document', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Konfiguration bearbeiten' }).click();
  const editor = page.locator('#configTextarea');
  const cfg = JSON.parse(await editor.inputValue());
  for (const invalid of [{ bgColor: 14 }, { padding: '9'.repeat(340) + 'in' }]) {
    const copy = structuredClone(cfg);
    Object.assign(copy.disclaimer.pdf, invalid);
    await editor.fill(JSON.stringify(copy));
    await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
    await expect(page.locator('.toast').last()).toHaveClass(/error/);
  }
  expect(await page.evaluate(() => localStorage.getItem('pdfCreatorConfig'))).toBeNull();
  expect(await exportText(page)).toContain('NICHTS EINZAHLEN!');
});

test('diagnostics retain usable notifications with partial browser error details', async ({ page }) => {
  await page.goto('./?debug=true');
  const result = await page.evaluate(() => {
    const panel = document.querySelector('#debugPanel')!;
    panel.remove();
    const logger = console.log, error = console.error;
    try {
      Object.assign(console, { log: undefined, error: undefined });
      logDebug('TEST', 'No optional logging sinks');
      safe(() => { throw 'Storage unavailable'; })();
      safe(() => { throw null; }, 'nullable-failure')();
      window.dispatchEvent(new ErrorEvent('error', { message: 'Resource unavailable', cancelable: true }));
      window.dispatchEvent(new Event('unhandledrejection', { cancelable: true }));
      showToast('Notice');
      return Array.from(document.querySelectorAll('.toast'), el => [el.className.trim(), el.textContent]);
    } finally {
      Object.assign(console, { log: logger, error });
      document.querySelector('#sidebar')!.append(panel);
    }
  });
  for (const value of ['Storage unavailable', 'null', 'Resource unavailable', 'Unhandled promise rejection']) {
    expect(result).toContainEqual(['toast error', 'Fehler: ' + value]);
  }
  expect(result).toContainEqual(['toast', 'Notice']);
  expect(await exportText(page)).toContain('RECHNUNG');
});
