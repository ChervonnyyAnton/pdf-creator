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

test('appends an Austrian Lieferschein page without prices or payment details', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Add Lieferschein page').check();
  await expect(page.frameLocator('#previewFrame').locator('.delivery-note-page')).toContainText('Lieferschein');
  await expect(page.frameLocator('#previewFrame').locator('.delivery-note-page')).toContainText('LS-MUSTER-001');

  await page.getByRole('button', { name: 'Open PDF preview' }).click();
  await expect(page.locator('#pdfPreviewStatus')).toHaveText('Page 1 / 2');
  await page.getByRole('button', { name: 'Next PDF page' }).click();
  await expect(page.locator('#pdfPreviewStatus')).toHaveText('Page 2 / 2');
  await page.getByRole('button', { name: 'Back to draft' }).click();

  const file = await downloadPdf(page);
  expect(execFileSync('pdfinfo', [file], { encoding: 'utf8' })).toMatch(/^Pages:\s+2$/m);
  const page2 = execFileSync('pdftotext', ['-f', '2', '-l', '2', '-layout', file, '-'], { encoding: 'utf8' });
  for (const expected of [
    'TEST — Muster-Lieferschein',
    'Lieferschein',
    'Absender',
    'Musterfirma GmbH',
    'Lieferanschrift',
    'Musterkunde GmbH',
    'Lieferscheindaten',
    'Lieferscheinnummer: LS-MUSTER-001',
    'Lieferdatum:',
    'Rechnungsnummer: MUSTER-001',
    'Beispiel-Leistung',
    'Stk',
    'Empfangsbestätigung',
    'Ware vollständig und unbeschädigt erhalten.',
    'Unterschrift Empfänger / Stempel:',
    'Firmenbuchdaten: FN 000000 A (Muster)',
  ]) {
    expect(page2).toContain(expected);
  }
  for (const forbidden of ['Einzelpreis', 'Gesamtbetrag', 'Zwischensumme', '100,00', 'Bankverbindung', 'IBAN']) {
    expect(page2).not.toContain(forbidden);
  }
});

test('places Lieferschein before the test signature page and validates delivery note number length', async ({ page }) => {
  await page.goto('./');
  await page.locator('#card-sender .toggle-optional').click();
  await page.locator('#fromTax').fill('ATU12345678');
  await page.locator('#card-details .toggle-optional').click();
  await page.locator('#reference').fill('BEST-2026-42');
  await page.getByLabel('Show disclaimer').uncheck();
  await page.getByLabel('Show author credit').uncheck();

  await page.getByLabel('Add Lieferschein page').check();
  await page.getByLabel('Delivery note number').fill('LS-2026-99');
  await page.getByLabel('Delivery date').fill('2026-12-09');
  await page.getByLabel('Delivery address (if different)').fill('Baustelle Nord, 4020 Linz');
  await page.getByLabel('Delivery remarks').fill('Teillieferung 1 von 2');

  await page.getByLabel('Add an invalid test signature').check();
  await page.getByLabel('Signing time (UTC)').fill('2026-12-07T10:15:00Z');

  const file = await downloadPdf(page);
  expect(execFileSync('pdfinfo', [file], { encoding: 'utf8' })).toMatch(/^Pages:\s+3$/m);
  expect(execFileSync('pdfsig', [file], { encoding: 'utf8' })).toContain('Signature is Valid');

  const page2 = execFileSync('pdftotext', ['-f', '2', '-l', '2', '-layout', file, '-'], { encoding: 'utf8' });
  for (const expected of [
    'UID: ATU12345678',
    'Empfänger',
    'Lieferanschrift',
    'Baustelle Nord, 4020 Linz',
    'Lieferscheinnummer: LS-2026-99',
    'Lieferdatum: 09.12.2026',
    'Referenz: BEST-2026-42',
    'Lieferhinweis',
    'Teillieferung 1 von 2',
  ]) {
    expect(page2).toContain(expected);
  }
  expect(page2).not.toContain('TEST — Muster-Lieferschein');
  expect(page2).not.toContain('© Anton Chervonnyy');

  await page.getByLabel('Delivery note number').evaluate((el: HTMLInputElement) => { el.value = 'x'.repeat(101); });
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('Check field: Delivery note number');
});

test('supports Lieferschein on custom non-invoice templates with optional sender, recipient and table', async ({ page }) => {
  await page.goto('./');
  await uploadDocument(page, {
    name: 'Dispatch without invoice',
    filename: 'Dispatch',
    fields: [{ id: 'note', label: 'Note', type: 'text', default: 'Ready' }],
    table: {
      label: 'Items',
      columns: [
        { id: 'item', label: 'Article', type: 'text', required: true },
        { id: 'state', label: 'State', type: 'select', options: [{ value: 'ok', label: 'Checked' }] },
      ],
      rows: [{ item: 'Cable 5m', state: 'ok' }],
    },
    layout: { header: ['Dispatch'], body: ['{{note}}', { table: true }], footer: [] },
  });
  await page.getByLabel('Add Lieferschein page').check();
  await page.getByLabel('Delivery address (if different)').fill('Lager Süd, 8010 Graz');
  const first = await downloadPdf(page);
  expect(execFileSync('pdfinfo', [first], { encoding: 'utf8' })).toMatch(/^Pages:\s+2$/m);
  const firstPage2 = execFileSync('pdftotext', ['-f', '2', '-l', '2', '-layout', first, '-'], { encoding: 'utf8' });
  expect(firstPage2).toContain('Lieferscheinnummer: LS-001');
  expect(firstPage2).toContain('Lager Süd, 8010 Graz');
  expect(firstPage2).toContain('Cable 5m');
  expect(firstPage2).toContain('Checked');
  expect(firstPage2).not.toContain('Absender');
  expect(firstPage2).not.toMatch(/^\s*Empfänger\s*$/m);

  await uploadDocument(page, {
    name: 'Minimal recipient only',
    filename: 'Minimal',
    fields: [
      { id: 'fromName', label: 'Sender', type: 'text', default: 'Solo GmbH' },
      { id: 'toName', label: 'Recipient', type: 'text', default: 'Kunde Eins' },
    ],
    layout: { header: ['Brief'], body: ['{{fromName}} -> {{toName}}'], footer: [] },
  });
  await page.getByLabel('Add Lieferschein page').check();
  await page.getByLabel('Delivery address (if different)').fill('');
  const second = await downloadPdf(page);
  const secondPage2 = execFileSync('pdftotext', ['-f', '2', '-l', '2', '-layout', second, '-'], { encoding: 'utf8' });
  expect(secondPage2).toContain('Solo GmbH');
  expect(secondPage2).toContain('Kunde Eins');

  await uploadDocument(page, {
    name: 'Empty table without recipient',
    filename: 'EmptyTable',
    fields: [{ id: 'docNote', label: 'Doc note', type: 'text', default: 'Only note' }],
    toggles: { showTable: { label: 'Show table', checked: false } },
    table: {
      label: 'Items',
      columns: [{ id: 'item', label: 'Item', type: 'text', required: true }],
      rows: [],
    },
    layout: { header: ['Doc'], body: ['{{docNote}}', { table: true, when: 'showTable' }], footer: [] },
  });
  await page.getByLabel('Add Lieferschein page').check();
  const third = await downloadPdf(page);
  const thirdPage2 = execFileSync('pdftotext', ['-f', '2', '-l', '2', '-layout', third, '-'], { encoding: 'utf8' });
  expect(thirdPage2).toContain('Lieferscheinnummer: LS-001');
  expect(thirdPage2).not.toContain('Lieferanschrift');
});

test('the single file and the served creator download identical bytes with Lieferschein', async ({ browser }) => {
  const exportWithDeliveryNote = async (url: string) => {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const page = await context.newPage();
    await page.goto(url);
    await page.getByLabel('Add Lieferschein page').check();
    await page.getByLabel('Delivery note number').fill('LS-PARITY-1');
    await page.getByLabel('Delivery date').fill('2026-12-08');
    await page.getByLabel('Delivery remarks').fill('Palette komplett');
    const path = await downloadPdf(page);
    const bytes = await readFile(path);
    await context.close();
    return bytes;
  };
  const served = await exportWithDeliveryNote('./');
  const single = await exportWithDeliveryNote(standalone);
  expect(single.equals(served)).toBe(true);
});

test('sidebar resizer adjusts width by pointer and keyboard without browser storage', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.goto('./');
  const sidebar = page.locator('#sidebar');
  const resizer = page.locator('#sidebarResizer');
  await expect(sidebar).toHaveCSS('width', '460px');
  await expect(resizer).toHaveAttribute('aria-valuenow', '460');

  const box = (await resizer.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(cx + 80, cy);
  await page.mouse.up({ button: 'right' });
  await expect(sidebar).toHaveCSS('width', '460px');

  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: 'left' });
  await page.mouse.move(cx + 120, cy);
  await page.mouse.up({ button: 'left' });
  await expect(sidebar).toHaveCSS('width', '585px');
  await expect(resizer).toHaveAttribute('aria-valuenow', '585');

  const box2 = (await resizer.boundingBox())!;
  await resizer.dispatchEvent('pointerdown', { button: 0, pointerId: 1, clientX: box2.x + 5, clientY: cy });
  await resizer.dispatchEvent('pointermove', { pointerId: 1, clientX: box2.x - 40, clientY: cy });
  await resizer.dispatchEvent('pointercancel', { pointerId: 1 });
  const afterCancel = Math.round((await sidebar.boundingBox())!.width);
  expect(afterCancel).toBeLessThan(585);

  await resizer.focus();
  await resizer.press('a');
  await resizer.press('ArrowRight');
  await expect(resizer).toHaveAttribute('aria-valuenow', String(afterCancel + 20));
  await resizer.press('Shift+ArrowLeft');
  await expect(resizer).toHaveAttribute('aria-valuenow', String(afterCancel + 20 - 50));
  await resizer.press('Home');
  await expect(sidebar).toHaveCSS('width', '300px');
  await resizer.press('End');
  await expect(sidebar).toHaveCSS('width', '720px');
  await resizer.dblclick();
  await expect(sidebar).toHaveCSS('width', '460px');

  await page.setViewportSize({ width: 900, height: 760 });
  await expect(resizer).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.emulateMedia({ media: 'print' });
  await expect(resizer).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
