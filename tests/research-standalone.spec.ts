import { expect, test } from './test-fixtures';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const standalone = pathToFileURL(new URL('../.pages/pdf-creator/pdf-creator.html', import.meta.url).pathname).href;

test('the single-file creator imports YAML, previews and downloads a PDF from disk with no network', async ({ page }) => {
  const requests: string[] = [];
  await page.context().route(/^https?:/, route => { requests.push(route.request().url()); return route.abort(); });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(standalone);
  await page.getByLabel('Load template (YAML or JSON)').setInputFiles({
    name: 'letter.yaml', mimeType: 'application/yaml',
    buffer: Buffer.from('name: Offline letter\nfields:\n  - { id: who, label: Name, type: text, default: Ünïcode Ж }\nlayout:\n  header: []\n  body: ["Hello {{who}}"]\n  footer: []\n'),
  });
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Offline letter');
  await page.locator('#pdfPreviewToggle').click();
  await expect(page.locator('#exportPreviewCanvas')).toHaveAttribute('data-page', '1');
  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  const file = (await (await pending).path())!;
  expect((await readFile(file)).subarray(0, 5).toString()).toBe('%PDF-');
  expect(execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' })).toContain('Hello Ünïcode Ж');
  const example = await page.getByRole('link', { name: 'Invoice example (YAML)' }).getAttribute('href');
  expect(Buffer.from(example!.split(',')[1], 'base64').toString()).toBe(await readFile(new URL('../config.yaml', import.meta.url), 'utf8'));
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
