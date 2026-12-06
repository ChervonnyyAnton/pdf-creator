import { openEmptyDocument } from './document-fixture';
import { expect, test } from './test-fixtures';
import { readFile } from 'node:fs/promises';

test('PDF preview pages match the downloaded document, and edits invalidate the preview', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 812 });
  await openEmptyDocument(page);
  await page.locator('.toggle-optional').click();
  await page.locator('#docTitle').fill('Layout verification');
  const body = page.locator('#docContent');
  await body.fill(Array.from({ length: 95 }, (_, i) => 'Document line ' + (i + 1)).join('\n'));

  const toggle = page.locator('#pdfPreviewToggle');
  await toggle.click();
  const canvas = page.locator('#exportPreviewCanvas');
  await expect(canvas).toHaveAttribute('data-page', '1');
  await expect(page.locator('#pdfPreviewPrev')).toBeDisabled();
  await page.locator('#pdfPreviewNext').click();
  await expect(canvas).toHaveAttribute('data-page', '2');
  // Next is disabled on the last page, so keyboard focus moves to Previous.
  await expect(page.locator('#pdfPreviewPrev')).toBeFocused();
  await expect(page.locator('#previewFrame')).toBeHidden();
  expect(await canvas.evaluate(node => node.getBoundingClientRect().right)).toBeLessThanOrEqual(390);

  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  const base64 = (await readFile((await (await pending).path())!)).toString('base64');
  const matches = await canvas.evaluate(async (screen: HTMLCanvasElement, encoded) => {
    const pdfjs = await import(new URL('./assets/pdf.min.mjs', location.href).href);
    const task = pdfjs.getDocument({ data: Uint8Array.from(atob(encoded), char => char.charCodeAt(0)) });
    try {
      const pdf = await task.promise;
      const sheet = await pdf.getPage(2);
      const base = sheet.getViewport({ scale: 1 });
      const scale = Math.min(2, 1600 / Math.max(base.width, base.height));
      const viewport = sheet.getViewport({ scale });
      const copy = document.createElement('canvas');
      copy.width = Math.ceil(viewport.width);
      copy.height = Math.ceil(viewport.height);
      await sheet.render({ canvas: copy, viewport }).promise;
      return copy.toDataURL() === screen.toDataURL() && pdf.numPages === 2;
    } finally {
      await task.destroy();
    }
  }, base64);
  expect(matches).toBe(true);
  await expect(page.locator('#pdfPreviewNext')).toBeDisabled();
  await page.locator('#pdfPreviewPrev').click();
  await expect(canvas).toHaveAttribute('data-page', '1');
  await body.fill('Updated layout');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.frameLocator('#previewFrame').locator('body')).toContainText('Updated layout');
});

test('PDF preview recovers after a missing worker and leaves invalid forms editable', async ({ page }) => {
  await openEmptyDocument(page);
  const toggle = page.locator('#pdfPreviewToggle');
  await toggle.click();
  await expect(page.locator('.toast.warning')).toContainText('Add content');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.locator('.toggle-optional').click();
  await page.locator('#docTitle').fill('Retry layout');

  const worker = '**/pdf.worker.min.mjs';
  await page.route(worker, route => route.fulfill({ status: 503 }));
  await toggle.click();
  await expect(page.locator('.toast.error')).toContainText('Could not load the PDF viewer.');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.unroute(worker);
  await toggle.click();
  await expect(page.locator('#exportPreviewCanvas')).toHaveAttribute('data-page', '1');
  await toggle.click();
  await expect(page.locator('#previewFrame')).toBeVisible();
});

test('a download requested while the exact preview builds uses its exact PDF bytes', async ({ page }) => {
  await page.goto('./');
  let releaseFont!: () => void;
  const fontReady = new Promise<void>(resolve => { releaseFont = resolve; });
  await page.route('**/DejaVuSans.ttf', async route => {
    await fontReady;
    await route.continue();
  });
  const requested = page.waitForRequest('**/DejaVuSans.ttf');
  await page.locator('#pdfPreviewToggle').click();
  await requested;
  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  releaseFont();
  const download = await pending;
  await expect(page.locator('#exportPreviewCanvas')).toHaveAttribute('data-page', '1');
  const preview: number[] = await page.evaluate('Array.from(new Uint8Array(previewPDF.output.bytes))');
  expect(await readFile((await download.path())!)).toEqual(Buffer.from(preview));
});

test('closing a pending PDF preview discards the old result and preserves the updated draft', async ({ page }) => {
  await page.goto('./');
  let releaseFont!: () => void;
  const fontReady = new Promise<void>(resolve => { releaseFont = resolve; });
  await page.route('**/DejaVuSans.ttf', async route => {
    await fontReady;
    await route.continue();
  });
  const requested = page.waitForRequest('**/DejaVuSans.ttf');
  const toggle = page.locator('#pdfPreviewToggle');
  await toggle.click();
  await requested;
  const downloaded: string[] = [];
  page.on('download', file => downloaded.push(file.suggestedFilename()));
  await page.locator('#generatePDFButton').click();
  await page.locator('#invNumber').fill('NEW-LAYOUT');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  releaseFont();
  await toggle.click();
  await expect(page.locator('#exportPreviewCanvas')).toHaveAttribute('data-page', '1');
  await expect(page.locator('.toast.error')).toHaveCount(0);
  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  expect((await pending).suggestedFilename()).toBe('NEW-LAYOUT.pdf');
  expect(downloaded).toEqual(['NEW-LAYOUT.pdf']);
});

test('preview reports a page loading error and can reopen after cleanup', async ({ page }) => {
  await page.route('**/assets/pdf.min.mjs', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import * as renderer from './pdf.min.mjs?real';
      export const { GlobalWorkerOptions } = renderer;
      let first = true;
      export function getDocument(options) {
        const task = renderer.getDocument(options);
        if (!first) return task;
        first = false;
        return {
          promise: task.promise.then(() => ({
            getPage: async () => { throw new Error('Controlled page error'); }
          })),
          async destroy() {
            await task.destroy();
            throw new Error('Controlled cleanup error');
          }
        };
      }
    `,
  }));
  await page.goto('./?debug=true');
  const toggle = page.locator('#pdfPreviewToggle');
  await toggle.click();
  await expect(page.locator('.toast.error')).toContainText('Controlled page error');
  await expect(page.locator('#debugPanel')).toContainText('Controlled cleanup error');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(page.locator('#exportPreviewCanvas')).toHaveAttribute('data-page', '1');
});

test('download object URLs are released after the browser receives the file', async ({ page }) => {
  await page.clock.install();
  await page.goto('./');
  await page.evaluate(() => {
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => {
      revoke(url);
      document.body.dataset.revokedUrl = url;
    };
  });
  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  expect((await pending).suggestedFilename()).toBe('MUSTER-001.pdf');
  await page.clock.fastForward(30_100);
  await expect(page.locator('body')).toHaveAttribute('data-revoked-url', /^blob:/);
});

test('phone invoice controls fit and the PDF can zoom without scrolling the whole page', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('./');
    const item = page.locator('.line-item').first();
    const [description, quantity, unit] = await Promise.all(['desc', 'qty', 'unit'].map(id =>
      item.locator('[data-column="' + id + '"]').boundingBox()));
    expect(description!.width).toBeGreaterThan(quantity!.width * 1.8);
    const commonHeight = Math.min(quantity!.y + quantity!.height, unit!.y + unit!.height) -
      Math.max(quantity!.y, unit!.y);
    expect(commonHeight).toBeGreaterThan(Math.min(quantity!.height, unit!.height) * 0.75);
    expect(unit!.x).toBeGreaterThan(quantity!.x);
    await expect(item.locator('[data-column="qty"]')).toHaveCSS('font-size', '16px');

    await page.locator('#pdfPreviewToggle').click();
    const canvas = page.locator('#exportPreviewCanvas');
    await expect(canvas).toHaveAttribute('data-page', '1');
    const viewport = page.getByRole('region', { name: 'PDF page area' });
    const dimensions = () => viewport.evaluate(el => [el.clientWidth, el.scrollWidth]);
    const [fittedWidth, fittedScrollWidth] = await dimensions();
    expect(fittedScrollWidth).toBeLessThanOrEqual(fittedWidth + 1);
    const zoom = page.getByRole('checkbox', { name: 'Zoom PDF' });
    await zoom.focus();
    await zoom.press('Space');
    await expect(zoom).toBeChecked();
    const [zoomWidth, zoomScrollWidth] = await dimensions();
    expect(zoomScrollWidth).toBeGreaterThan(zoomWidth);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await zoom.uncheck();
    const [restoredWidth, restoredScrollWidth] = await dimensions();
    expect(restoredScrollWidth).toBeLessThanOrEqual(restoredWidth + 1);
  }
});
