import { expect, test } from './test-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { uploadDocument } from './document-fixture';
import { observeDocumentRequests } from './request-observer';

test('a keyboard user or browser agent can upload, fill, preview and download at phone width', async ({ page, baseURL }, testInfo) => {
  const requests = observeDocumentRequests(page, baseURL!);
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('./');
  await expect(page).toHaveTitle('PDF Creator');
  await expect(page.getByRole('heading', { name: 'PDF Creator', exact: true })).toBeVisible();
  const help = await page.request.get(new URL('llms.txt', baseURL!).href);
  expect(await help.text()).toContain('Select PDF template');
  const file = page.getByLabel('Load template (YAML or JSON)');
  await expect(file).toHaveAccessibleDescription(/until you reload/);
  const chooser = page.waitForEvent('filechooser');
  await file.focus();
  await page.keyboard.press('Enter');
  await (await chooser).setFiles({
    name: 'letter.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      name: 'Schreiben',
      fields: [{ id: 'customer', label: 'Name', type: 'text', required: true }],
      layout: { header: ['Mitteilung'], body: ['Hallo {{customer}}'], footer: [] },
    })),
  });
  await expect(page.getByRole('combobox', { name: 'Select PDF template' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Name', exact: true }).pressSequentially('Wien');
  await expect(page.frameLocator('#previewFrame').locator('main')).toContainText('Hallo Wien');
  await page.getByRole('button', { name: 'Open PDF preview' }).press('Enter');
  await expect(page.locator('#pdfPreviewStatus')).toHaveText('Page 1 / 1');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).press('Enter');
  const filePath = (await (await pending).path())!;
  expect(execFileSync('pdftotext', [filePath, '-'], { encoding: 'utf8' })).toContain('Hallo Wien');
  expect(requests.violations(['Hallo Wien', 'letter.json'])).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('mobile-workflow.png'), fullPage: true });
});

test('labels, table rows, draft and exact preview meet tested accessibility rules', async ({ page, browserName }) => {
  test.setTimeout(60_000);
  await page.goto('./');
  await page.locator('#addLineItemButton').click();
  const second = page.getByRole('group', { name: 'Row 2', exact: true });
  await expect(second.getByRole('textbox', { name: 'Service' })).toBeVisible();
  await second.getByRole('textbox', { name: 'Service' }).fill('Accessibility check');
  await second.getByRole('spinbutton', { name: 'Net unit price' }).fill('20');
  await page.getByRole('group', { name: 'Row 1', exact: true }).getByRole('button', { name: 'Remove row' }).click();
  await expect(page.getByRole('group', { name: 'Row 1', exact: true }).getByRole('textbox', { name: 'Service' })).toHaveValue('Accessibility check');
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    if (browserName === 'chromium') expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => v.id)).toEqual([]);
    await page.getByRole('button', { name: 'Open PDF preview' }).click();
    await expect(page.locator('#pdfPreviewStatus')).toHaveText('Page 1 / 1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    if (browserName === 'chromium') expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(v => v.id)).toEqual([]);
    await page.getByRole('button', { name: 'Back to draft' }).click();
  }
});

test('can retry the download after a font request fails', async ({ page }) => {
  const font = '**/DejaVuSans.ttf';
  await page.route(font, route => route.fulfill({ status: 503 }));
  await page.goto('./');
  const download = page.getByRole('button', { name: 'Download PDF' });
  await download.click();
  await expect(page.locator('.toast.error')).toContainText('Could not load the PDF font.');
  await page.unroute(font);
  const pending = page.waitForEvent('download');
  await download.click();
  expect((await pending).suggestedFilename()).toBe('MUSTER-001.pdf');
});

test('the current document still exports when all browser storage APIs throw', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied', 'SecurityError'); } });
    // Istanbul's fixture keeps its own history under a dedicated key.
    const storage = window.sessionStorage;
    Object.defineProperty(window, 'sessionStorage', { value: new Proxy(storage, {
      get(target, key) {
        if (key === '__pdfTestCoverageHistory') return target[key];
        throw new DOMException('Denied', 'SecurityError');
      },
      set(target, key, value) {
        if (key === '__pdfTestCoverageHistory') {
          target[key] = value;
          return true;
        }
        throw new DOMException('Denied', 'SecurityError');
      },
    }) });
  });
  await page.goto('./');
  await uploadDocument(page, { name: 'Local note', filename: 'local-note', layout: { header: [], body: ['LOCAL NOTE'], footer: [] } });
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  expect((await pending).suggestedFilename()).toBe('local-note.pdf');
  await page.reload();
  await expect(page.locator('#patternSelect option')).toHaveText('Austrian invoice');
});
