import { expect, test } from './test-fixtures';
import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { observeDocumentRequests } from './request-observer';

test('creates a PDF at phone width using only the app origin', async ({ page, baseURL }) => {
  const requests = observeDocumentRequests(page, baseURL!);
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('./');
  await page.locator('#patternSelect').selectOption('blank');
  await page.locator('.toggle-optional').focus();
  await page.keyboard.press('Space');
  await page.locator('#docTitle').focus();
  await page.keyboard.insertText('Wien — Тест');
  await page.locator('#docContent').focus();
  await page.keyboard.insertText('Schmaler Bildschirm\nПроверка экспорта');
  await expect(page.frameLocator('#previewFrame').locator('body')).toContainText('Wien — Тест');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF herunterladen' }).focus();
  await page.keyboard.press('Enter');
  const path = (await (await download).path())!;
  const text = execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });
  expect(text).toContain('Wien — Тест');
  expect(text).toContain('Проверка экспорта');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 812 });
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);
    await expect(page.getByRole('button', { name: 'PDF herunterladen' })).toBeVisible();
  }
  expect(requests.violations(['Wien — Тест', 'Проверка экспорта'])).toEqual([]);
  expect(requests.paths()).toEqual(expect.arrayContaining([
    '/pdf-creator/assets/DejaVuSans.ttf', '/pdf-creator/assets/DejaVuSans-Bold.ttf',
  ]));
});

test('can retry the download after a font request fails', async ({ page }) => {
  const font = '**/DejaVuSans.ttf';
  await page.route(font, route => route.abort());
  await page.goto('./');
  await page.locator('#fromName').fill('Retry Wien');
  const downloadButton = page.getByRole('button', { name: 'PDF herunterladen' });
  await downloadButton.click();
  await expect(page.locator('.toast.error')).toBeVisible();
  await page.unroute(font);
  const download = page.waitForEvent('download');
  await downloadButton.click();
  const path = (await (await download).path())!;
  expect(execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' })).toContain('Retry Wien');
});

test('expanded fields and configuration meet the tested accessibility rules', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto('./');
  await page.locator('.toggle-optional').evaluateAll(buttons => buttons.forEach(button => button.click()));
  const config = page.getByRole('button', { name: 'Konfiguration bearbeiten' });
  await config.click();
  await config.hover();
  const audit = new AxeBuilder({ page });
  if (browserName === 'firefox') audit.withRules(['color-contrast']);
  else audit.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  const { violations } = await audit.analyze();
  expect(violations.map(v => [v.id, v.nodes.map(node => node.target)])).toEqual([]);
});

test('preview initializes and follows field changes when animation frames are deferred', async ({ page }) => {
  // Background browser tabs may defer animation frames while form state changes.
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1;
  });
  await page.goto('./');
  const preview = page.frameLocator('#previewFrame');
  await expect(preview.locator('tbody tr')).toHaveCount(3);
  await page.locator('.line-item').first().getByLabel('USt %').selectOption('0');
  await expect(preview.locator('tbody tr').first().locator('td').nth(5)).toHaveText('0%');
  await expect(preview.locator('.totals-row').last()).toContainText('2.566,00');
});
