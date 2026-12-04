import { expect, test } from './test-fixtures';

test('a late PDF page error cannot replace the draft after the preview is closed', async ({ page }) => {
  await page.route('**/assets/pdf.min.mjs', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      export const GlobalWorkerOptions = {};
      export function getDocument() {
        return {
          promise: Promise.resolve({
            getPage: () => new Promise((resolve, reject) => {
              window.failPendingPDFPage = () => reject(new Error('Superseded page error'));
              document.body.dataset.pendingPdfPage = 'true';
            })
          }),
          destroy: async () => {}
        };
      }
    `,
  }));
  await page.goto('./?debug=true');
  const toggle = page.locator('#pdfPreviewToggle');
  await toggle.click();
  await expect(page.locator('body')).toHaveAttribute('data-pending-pdf-page', 'true');
  await toggle.click();
  await expect(page.locator('#previewFrame')).toBeVisible();
  await page.evaluate(async () => {
    (window as any).failPendingPDFPage();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await expect(page.locator('#debugPanel')).not.toContainText('Superseded page error');
  await expect(page.locator('.toast.error')).toHaveCount(0);
});
