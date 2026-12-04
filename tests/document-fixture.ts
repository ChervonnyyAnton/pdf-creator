import { expect, type Page } from './test-fixtures';

export async function uploadDocument<T extends { name: string }>(page: Page, config: T, filename = 'document.json') {
  await page.getByLabel('Load template (YAML or JSON)').setInputFiles({
    name: filename, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(config)),
  });
  await expect(page.locator('#patternSelect option:checked')).toHaveText(config.name);
}

export async function openEmptyDocument(page: Page) {
  await page.goto('./');
  await uploadDocument(page, {
    name: 'Blank document',
    fields: [{ id: 'docTitle', label: 'Title', type: 'text' }, { id: 'docContent', label: 'Content', type: 'textarea' }],
    layout: { header: [{ text: '{{docTitle}}', style: 'heading' }], body: ['{{docContent}}'], footer: [] },
  });
}
