import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

test('creates a PDF at phone width using only the app origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const externalRequests: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) {
      externalRequests.push(url.origin);
    }
  });
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('./');
  await page.locator('#patternSelect').selectOption('blank');
  await page.locator('.toggle-optional').click();
  await page.locator('#docTitle').fill('Wien — Тест');
  await page.locator('#docContent').fill('Schmaler Bildschirm\nПроверка экспорта');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF herunterladen' }).click();
  expect((await readFile((await (await download).path())!)).subarray(0, 5).toString()).toBe('%PDF-');
  const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(widths[0]).toBeLessThanOrEqual(widths[1]);
  expect(externalRequests).toEqual([]);
});

test('can retry the download after a font request fails', async ({ page }) => {
  const font = '**/DejaVuSans.ttf';
  await page.route(font, route => route.abort());
  await page.goto('./');
  const downloadButton = page.getByRole('button', { name: 'PDF herunterladen' });
  await downloadButton.click();
  await expect(page.locator('.toast.error')).toBeVisible();
  await page.unroute(font);
  const download = page.waitForEvent('download');
  await downloadButton.click();
  expect((await readFile((await (await download).path())!)).subarray(0, 5).toString()).toBe('%PDF-');
});

test('expanded fields and configuration meet the tested accessibility rules', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Run the accessibility scanner in Chromium');
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto('./');
  await page.locator('.toggle-optional').evaluateAll(buttons => buttons.forEach(button => button.click()));
  const config = page.getByRole('button', { name: 'Konfiguration bearbeiten' });
  await config.click();
  await config.hover();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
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
