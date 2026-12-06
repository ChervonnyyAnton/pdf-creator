import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from './test-fixtures';
import { uploadDocument } from './document-fixture';

const notice = { name: 'Notice', layout: { header: ['Title'], body: [], footer: [] } };
const assertExport = async (page: Page) => {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const result = await pending;
  return { file: result.suggestedFilename(), text: execFileSync('pdftotext', ['-layout', (await result.path())!, '-'], { encoding: 'utf8' }) };
};
const rejectExport = async (page: Page, text: string) => {
  await page.getByRole('button', { name: 'Download PDF' }).click();
  await expect(page.locator('.toast.error').last()).toContainText(text);
};
const rawUpload = (page: Page, name: string, value: string) => page.locator('#configFile').setInputFiles({
  name, mimeType: 'application/json', buffer: Buffer.from(value)
});

test('legacy input, invalid fields, paper and table constraints fail before registration', async ({ page }) => {
  await page.goto('./');
  const field = { id: 'value', label: 'Value', type: 'text' };
  const faults: [unknown, string][] = [
    [{ templates: {}, patterns: {} }, 'needs a layout'],
    [{ ...notice, fields: [null] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, id: 'x x' }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, label: false }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, type: 'image' }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, required: 'true' }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, default: {} }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, placeholder: false }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, heading: false }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, validation: 1 }] }, 'Invalid form fields'],
    [{ ...notice, fields: [{ ...field, type: 'select', options: [{ value: 'yes', label: 'Yes' }], default: 'no' }] }, 'Unknown choice'],
    [{ ...notice, page: { orientation: 'sideways' } }, 'Invalid paper format'],
    [{ ...notice, page: { size: 33 } }, 'Invalid paper format'],
    [{ ...notice, margin: null }, 'Invalid page margins'],
    [{ ...notice, margin: '5mm' }, 'Invalid page margins'],
    [{ ...notice, margin: [] }, 'Invalid page margins'],
    [{ ...notice, margin: { sideways: 1 } }, 'Invalid page margins'],
    [{ ...notice, margin: { top: '5' } }, 'Invalid page margins'],
    [{ ...notice, fields: [field, field] }, 'IDs must be unique'],
    [{ ...notice, fields: [{ ...field, id: 'formContainer' }] }, 'IDs must be unique'],
    [{ ...notice, fields: [{ ...field, id: 'item-reserved' }] }, 'IDs must be unique'],
    [{ ...notice, table: { columns: [field, field] } }, 'Invalid table columns'],
    [{ ...notice, table: { invoice: true, columns: [field] } }, 'Invalid table columns'],
    [{ ...notice, table: { columns: [field], rows: {} } }, 'Invalid table columns'],
    [{ ...notice, table: { columns: [field], rows: [[]] } }, 'Invalid table columns'],
    [{ ...notice, fields: [{ ...field, type: 'select', options: [{ value: 1, label: 'One' }, { value: '1', label: 'Also one' }] }] }, 'Duplicate choice value'],
    [{ ...notice, table: { columns: [field], rows: [{ misspelled: 'x' }] } }, 'Unknown column in starting row 1'],
    [{ ...notice, table: { columns: [field], rows: [{ value: null }, { value: { nested: 1 } }] } }, 'Invalid value for value in starting row 2'],
    [{ ...notice, table: { columns: [field], labels: { total: false } } }, 'Invalid invoice labels'],
    [{ ...notice, table: { columns: [field], currency: 'JPY' } }, 'two decimal places'],
    [{ ...notice, table: { columns: [field], currency: 'ZZZ' } }, 'two decimal places'],
    [{ ...notice, table: { columns: [field], currency: 1 } }, 'two decimal places'],
    [{ ...notice, locale: 1 }, 'Unsupported document locale'],
    [{ ...notice, locale: 'zz' }, 'Unsupported document locale'],
    [{ ...notice, customFields: { enabled: true, sectionIds: 'documentFields' } }, 'Invalid custom fields']
  ];
  for (const [value, message] of faults) {
    await rawUpload(page, 'invalid.json', JSON.stringify(value));
    await expect(page.locator('.toast.error').last()).toContainText(message, { ignoreCase: true });
    await expect(page.locator('#patternSelect option')).toHaveCount(1);
  }
  const starter = await readFile(new URL('../config.json', import.meta.url), 'utf8');
  await rawUpload(page, 'unknown-vat.json', starter.replace('"vat": "20"', '"vat": "19"'));
  await expect(page.locator('.toast.error').last()).toContainText('Unknown choice');
  await rawUpload(page, 'precise.json', starter.replace('"vat": "20"', '"vat": 0.49999999999999999')
    .replace('"value": "13"', '"value": "0.5"'));
  await expect(page.locator('.toast.error').last()).toContainText('precision');
  expect((await assertExport(page)).file).toBe('MUSTER-001.pdf');
});

test('locale, currency and an explicit zero VAT rate carry through to the PDF', async ({ page }) => {
  await page.goto('./');
  const starter = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  const table = {
    ...starter.table, currency: 'USD', labels: undefined,
    columns: starter.table.columns.map((column: Record<string, unknown>) => column.id === 'vat'
      ? { id: 'vat', label: 'Tax rate', type: 'number' }
      : { ...column, heading: undefined }),
    rows: [
      { desc: 'Design', qty: 1, unit: 'h', price: 99.95, vat: 5 },
      { desc: 'Review', qty: 1, unit: 'h', price: 9.99 }
    ]
  };
  await uploadDocument(page, {
    name: 'Statement', locale: 'en-US', filename: '{{reference}}', margin: { left: 22 },
    fields: [
      { id: 'reference', label: 'Reference', type: 'text' },
      { id: 'statementDate', label: 'Statement date', type: 'date', default: '2025-02-13' }
    ],
    layout: { ...notice.layout, body: ['Due {{statementDate}}', { table: true }, { totals: true }] }, table
  });
  await expect(page.frameLocator('#previewFrame').locator('main')).toContainText('—');
  await expect(page.frameLocator('#previewFrame').locator('main')).not.toContainText('NaN%');
  await rejectExport(page, 'Check row 2');
  await page.getByRole('group', { name: 'Row 2' }).getByLabel('Tax rate').fill('0');
  const result = await assertExport(page);
  expect(result.file).toBe('Statement.pdf');
  expect(result.text).toContain('02/13/2025');
  expect(result.text).toContain('Grand total: $114.94');
  expect(result.text).toContain('VAT (0%): $0.00');
  // File names follow the PDF Engine rules: no Windows device names and no name made only of dots.
  await page.locator('#reference').evaluate((input: HTMLInputElement, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }, 'CON');
  expect((await assertExport(page)).file).toBe('_CON.pdf');
  await page.locator('#reference').evaluate((input: HTMLInputElement, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }, '...');
  expect((await assertExport(page)).file).toBe('document.pdf');
});

test('invoice import rejects decimals that would change the original amount', async ({ page }) => {
  await page.goto('./');
  await page.locator('#invNumber').fill('KEPT-DRAFT');
  const starter = await readFile(new URL('../config.json', import.meta.url), 'utf8');
  for (const [file, contents, field] of [
    ['numeric-quantity.json', starter.replace('"qty": 1', '"qty": 0.49999999999999999'), 'quantity'],
    ['quoted-quantity.json', starter.replace('"qty": 1', '"qty": "0.49999999999999999"'), 'quantity'],
    ['numeric-price.json', starter.replace('"price": 100', '"price": 100.0000000000000000000001'), 'unit price'],
    ['quoted-price.json', starter.replace('"price": 100', '"price": "100.0000000000000000000001"'), 'unit price']
  ]) {
    await rawUpload(page, file, contents);
    await expect(page.locator('.toast.error').last()).toContainText('The ' + field + ' must be a decimal with supported precision.');
    await expect(page.locator('#patternSelect option')).toHaveCount(1);
  }
  const yaml = await readFile(new URL('../config.yaml', import.meta.url), 'utf8');
  await rawUpload(page, 'numeric-quantity.yaml', yaml.replace('qty: 1', 'qty: 0.49999999999999999'));
  await expect(page.locator('.toast.error').last()).toContainText('exceeds supported numeric precision');
  await rawUpload(page, 'quoted-price.yaml', yaml.replace('price: 100', 'price: "100.0000000000000000000001"'));
  await expect(page.locator('.toast.error').last()).toContainText('The unit price must be a decimal with supported precision.');
  expect((await assertExport(page)).file).toBe('KEPT-DRAFT.pdf');
});

test('invoice input rejects values that cannot be printed with the same precision used for calculation', async ({ page }) => {
  await page.goto('./');
  const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  config.name = 'Precise invoice row';
  for (const column of config.table.columns) {
    if (['qty', 'price'].includes(column.id)) column.step = 'any';
  }
  config.table.rows = [{ desc: 'HalfBoundary', qty: 1, unit: 'h', price: 0.01, vat: '0' }];
  await uploadDocument(page, config);
  const quantity = page.getByLabel('Quantity');
  const price = page.getByLabel('Net unit price');
  await quantity.fill('0.49999999999999999');
  await rejectExport(page, 'Check row 1');
  await quantity.fill('0.5');
  await price.fill('0.01000000000000000001');
  await rejectExport(page, 'Check row 1');
  await price.fill('0.01');
  expect((await assertExport(page)).text).toMatch(/HalfBoundary\s+0\.5\s+h\s+€\s*0,01\s+0%\s+€\s*0,01/);
  await quantity.fill('1e-300');
  expect((await assertExport(page)).text).toMatch(/HalfBoundary\s+1e-300\s+h\s+€\s*0,01\s+0%\s+€\s*0,00/);
});

test('numeric identifiers are checked on import while quoted identifiers stay exact', async ({ page }) => {
  await page.goto('./');
  const yaml = (value: string) => `name: Reference\nfields:\n  - { id: ref, label: Order, type: text, default: ${value} }\nlayout: { header: ["Order {{ref}}"], body: [], footer: [] }\n`;
  for (const value of ['9007199254740993', '0x20000000000001', '0o400000000000000001']) {
    await rawUpload(page, 'reference.yaml', yaml(value));
    await expect(page.locator('.toast.error').last()).toContainText('The value ' + value + ' exceeds supported numeric precision');
    await expect(page.locator('#patternSelect option')).toHaveCount(1);
  }
  await rawUpload(page, 'reference.yaml', yaml('"9007199254740993"'));
  await expect(page.getByLabel('Order')).toHaveValue('9007199254740993');
  expect((await assertExport(page)).text).toContain('Order 9007199254740993');
  await rawUpload(page, 'reference.yaml', yaml('0x1f'));
  await expect(page.getByLabel('Order')).toHaveValue('31');
  expect((await assertExport(page)).text).toContain('Order 31');

  const json = (value: string) => `{"name":"JSON reference","fields":[{"id":"ref","label":"Order","type":"text","default":${value}}],"layout":{"header":["Order {{ref}}"],"body":[],"footer":[]}}`;
  await rawUpload(page, 'reference.json', json('9007199254740993'));
  await expect(page.locator('.toast.error').last()).toContainText('The value 9007199254740993 exceeds supported numeric precision');
  await expect(page.getByLabel('Order')).toHaveValue('31');
  await rawUpload(page, 'reference.json', json('"9007199254740993"'));
  await expect(page.getByLabel('Order')).toHaveValue('9007199254740993');
  expect((await assertExport(page)).text).toContain('Order 9007199254740993');
});

test('a missing VAT choice leaves the row blank until an explicit rate is selected', async ({ page }) => {
  await page.goto('./');
  const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  config.name = 'Choose VAT';
  const column = config.table.columns.find((entry: { id: string }) => entry.id === 'vat');
  delete column.default;
  delete config.table.rows[0].vat;
  await uploadDocument(page, config);
  const vat = page.locator('[data-column="vat"]');
  await expect(vat).toHaveValue('');
  await expect(vat.locator('option:checked')).toHaveText('Choose a VAT rate');
  await rejectExport(page, 'Check row 1');
  await vat.selectOption('0');
  expect((await assertExport(page)).text).toMatch(/Gesamtbetrag:\s*€\s*100,00/);
  await vat.selectOption('');
  await page.locator('#patternSelect').selectOption({ label: 'Austrian invoice' });
  await page.locator('#patternSelect').selectOption({ label: 'Choose VAT' });
  await expect(vat).toHaveValue('');
  await rejectExport(page, 'Check row 1');

  config.name = 'Custom VAT prompt';
  column.options.unshift({ value: '', label: 'Select a rate' });
  await uploadDocument(page, config);
  await expect(vat.locator('option[value=""]')).toHaveCount(1);
  await expect(vat.locator('option:checked')).toHaveText('Select a rate');
  await vat.selectOption('20');
  expect((await assertExport(page)).text).toMatch(/Gesamtbetrag:\s*€\s*120,00/);
});

test('optional controls, restored table rows and custom pair limits follow the selected draft', async ({ page }) => {
  await page.goto('./');
  await uploadDocument(page, {
    name: 'Form',
    filename: '{{customer}}',
    sections: [
      { id: 'overview', label: 'Übersicht', order: 2, fields: [
        { id: 'customer', label: 'Customer', type: 'text', required: true, validation: '^Valid', placeholder: 'Valid name' },
        { id: 'phone', label: 'Phone', type: 'phone' },
        { id: 'email', label: 'Email', type: 'email' },
        { id: 'level', label: 'Level', type: 'number', min: 2, max: 4, step: 1, default: 3 },
        { id: 'category', label: 'Category', type: 'select', default: 1,
          options: [{ label: 'First', value: 1 }, { label: 'Second', value: 2 }] },
      ] },
      { id: 'emptyGroup', label: 'Unmodified group', order: 1, icon: '∗', fields: [] },
    ],
    customFields: { enabled: true, sectionIds: ['overview'], maxFields: 1, nameLabel: 'Key', valueLabel: 'Value' },
    table: { columns: [{ id: 'code', label: 'Code', type: 'text', required: true, validation: '^ID-' },
      { id: 'state', label: 'State', type: 'select', options: [{ label: 'New', value: 'new' }, { label: 'Ready', value: 'ready' }] }] },
    layout: { header: ['FORM'], body: ['{{customer}} {{phone}} {{category}}', { table: true }, { customFields: true }], footer: [] },
  });
  const required = page.getByRole('textbox', { name: 'Customer' });
  await rejectExport(page, 'Customer');
  await required.fill('Invalid');
  await rejectExport(page, 'Customer');
  await required.fill('Valid name');
  await page.getByRole('button', { name: /Show optional fields/ }).click();
  await expect(page.getByRole('textbox', { name: 'Phone' })).toHaveAttribute('type', 'tel');
  await page.getByRole('textbox', { name: 'Email' }).fill('invalid-email');
  await rejectExport(page, 'Email');
  await page.getByRole('textbox', { name: 'Email' }).fill('valid@example.test');
  await page.locator('#category').selectOption('2');
  await page.getByRole('button', { name: 'Add field' }).click();
  await page.getByRole('button', { name: 'Add field' }).click();
  await expect(page.locator('.toast.warning').last()).toContainText('Custom field limit reached');
  await page.getByPlaceholder('Key').fill('Review');
  await page.getByPlaceholder('Value').fill('Complete');

  await page.locator('#addLineItemButton').click();
  await page.getByRole('textbox', { name: 'Code' }).fill('    ');
  await rejectExport(page, 'row 1');
  await page.getByRole('textbox', { name: 'Code' }).fill('no-prefix');
  await rejectExport(page, 'row 1');
  await page.getByRole('textbox', { name: 'Code' }).fill('ID-1');
  await page.getByRole('combobox', { name: 'State' }).selectOption('ready');
  await page.locator('#patternSelect').selectOption({ label: 'Austrian invoice' });
  await page.locator('#patternSelect').selectOption({ label: 'Form' });
  await expect(page.locator('#category')).toHaveValue('2');
  await expect(page.getByPlaceholder('Value')).toHaveValue('Complete');
  await expect(page.getByRole('group', { name: 'Row 1', exact: true }).getByRole('textbox', { name: 'Code' })).toHaveValue('ID-1');
  await page.getByRole('button', { name: 'Remove field' }).click();
  const result = await assertExport(page);
  expect(result.text).toContain('Ready');
  expect(result.text).not.toContain('Complete');
});

test('malformed field state and resource failures allow a successful retry', async ({ page }) => {
  await page.goto('./?debug=true');
  await page.getByRole('button', { name: 'Toggle debug mode' }).click();
  await page.getByRole('button', { name: 'Toggle debug mode' }).click();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: 'Refresh draft preview' }).click();
  await expect(page.locator('#main-preview')).toBeFocused();
  await page.setViewportSize({ width: 1200, height: 880 });
  await page.getByRole('button', { name: 'Refresh draft preview' }).click();
  await page.locator('#configFile').dispatchEvent('change');
  await page.evaluate(() => {
    const fileRead = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) {
      FileReader.prototype.readAsDataURL = fileRead;
      Object.defineProperty(this, 'error', { value: new DOMException('Font reader unavailable') });
      this.dispatchEvent(new Event('error'));
    };
  });
  await rejectExport(page, 'Font reader unavailable');
  const title = page.locator('#invNumber');
  await title.fill('Glyph 😀');
  await rejectExport(page, 'U+1F600');
  await title.fill('No glyph problem');
  expect((await assertExport(page)).file).toMatch(/^No[ _]glyph[ _]problem\.pdf$/);
});

test('keyboard feedback and diagnostics still work after recoverable browser failures', async ({ page }) => {
  await page.clock.install();
  await page.goto('./?debug=true');
  const results = await page.evaluate(async () => {
    const app = window as any;
    for (let index = 0; index < 205; index++) app.logDebug('TEST', 'Entry ' + index);
    const bounded = document.querySelector('#debugPanel')!.textContent!.split('\n').length;
    app.safe(() => { throw Error('Synchronous failure'); }, 'test')();
    await app.safe(() => Promise.reject('Asynchronous failure'), 'test')();
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('Captured error'), cancelable: true }));
    window.dispatchEvent(new ErrorEvent('error', { message: 'Fallback error', cancelable: true }));
    for (const reason of [undefined, 'Captured rejection']) {
      const evt = Object.assign(new Event('unhandledrejection', { cancelable: true }), { reason });
      window.dispatchEvent(evt);
    }
    const originalConsole = { log: console.log, error: console.error };
    const panel = document.getElementById('debugPanel')!;
    const container = panel.parentElement!;
    panel.remove();
    Object.assign(console, { log: undefined, error: undefined });
    try {
      app.logDebug('TEST', 'No console or panel');
      app.logError('Unlabelled error');
      app.showToast('Plain status');
    } finally {
      Object.assign(console, originalConsole);
      container.append(panel);
    }
    const messages = Array.from(document.querySelectorAll('.toast'), item => item.textContent);
    return { bounded, messages };
  });
  expect(results.bounded).toBe(200);
  expect(results.messages).toEqual(expect.arrayContaining([
    'Error: Synchronous failure', 'Error: Asynchronous failure', 'Error: Captured error',
    'Error: Fallback error', 'Error: Unhandled promise rejection', 'Error: Captured rejection',
    'Error: Unlabelled error', 'Plain status'
  ]));
  await page.clock.fastForward(3400);
  await expect(page.locator('.toast')).toHaveCount(0);
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  expect((await event).suggestedFilename()).toBe('MUSTER-001.pdf');
});

test('a late form activation failure rolls back the new option and keeps the old draft', async ({ page }) => {
  await page.goto('./');
  await page.locator('#invNumber').fill('ROLLBACK-KEPT');
  await page.evaluate(() => {
    const create = document.createElement;
    document.createElement = function (tag, options) {
      if (tag === 'textarea') {
        document.createElement = create;
        throw new Error('Controlled form creation failure');
      }
      return create.call(this, tag, options);
    };
  });
  await rawUpload(page, 'fails-after-validation.json', JSON.stringify({
    ...notice, fields: [{ id: 'notes', label: 'Notes', type: 'textarea', required: true }]
  }));
  await expect(page.locator('.toast.error')).toContainText('Controlled form creation failure');
  await expect(page.locator('#patternSelect option')).toHaveText('Austrian invoice');
  // The text controls from the old template were recreated from its saved draft.
  await expect(page.locator('#invNumber')).toHaveValue('ROLLBACK-KEPT');
});

test('very narrow nested columns and a blocked table dependency fail visibly', async ({ page }) => {
  await page.goto('./');
  const columns = { columns: [{ columns: ['X', null, null] }, null, null] };
  await uploadDocument(page, { ...notice, name: 'Narrow body', page: { size: 'a10' }, layout: { ...notice.layout, body: [columns] } });
  await rejectExport(page, 'columns are too narrow');
  await uploadDocument(page, { ...notice, name: 'Narrow footer', page: { size: 'a10' }, layout: { ...notice.layout, footer: [columns] } });
  await rejectExport(page, 'columns are too narrow');
  await page.route('**/assets/jspdf.plugin.autotable.min.js', route => route.abort());
  await page.reload();
  await rejectExport(page, 'Could not load the PDF table renderer');
  await page.unroute('**/assets/jspdf.plugin.autotable.min.js');
  await page.reload();
  expect((await assertExport(page)).file).toBe('MUSTER-001.pdf');
});

test('malformed draft controls do not leave stale fields in the exported document', async ({ page }) => {
  await page.goto('./');
  await uploadDocument(page, {
    ...notice, name: 'Recover draft',
    fields: [{ id: 'notes', label: 'Notes', type: 'text' }],
    customFields: { enabled: true },
    layout: { ...notice.layout, body: ['For {{notes}}', { customFields: true }] }
  });
  await page.locator('#patternSelect').dispatchEvent('change');
  await page.locator('#addLineItemButton').dispatchEvent('click');
  await page.getByRole('button', { name: 'Show optional fields' }).click();
  await page.getByRole('button', { name: 'Add field' }).click();
  await page.getByRole('button', { name: 'Add field' }).click();
  await page.getByRole('textbox', { name: 'Field name' }).nth(0).fill('Label only');
  await page.getByRole('textbox', { name: 'Field value' }).nth(1).fill('Value only');
  expect((await assertExport(page)).text).toMatch(/Label only: —[\s\S]*—: Value only/);
  await page.evaluate(() => {
    const optional = document.querySelector('.optional-fields.visible')!;
    optional.id = 'missing-panel';
    optional.querySelector('input')!.remove();
    const custom = document.querySelector('#custom-documentFields')!;
    custom.children[0].querySelectorAll('input')[1].remove();
    custom.children[1].querySelectorAll('input').forEach(input => input.remove());
    (window as any).updatePreview();
    custom.id = 'custom-missing';
  });
  await page.locator('#patternSelect').selectOption({ label: 'Austrian invoice' });
  await page.locator('#patternSelect').selectOption({ label: 'Recover draft' });
  await expect(page.getByRole('button', { name: 'Show optional fields' })).toBeVisible();
  expect((await assertExport(page)).text).not.toContain('Value only');
  await page.locator('#custom-documentFields').evaluate(container => container.remove());
  await page.getByRole('button', { name: 'Add field' }).click();
  await page.evaluate(() => {
    const button = document.querySelector('.toggle-optional')!;
    button.querySelectorAll('span').forEach(span => span.remove());
    (button as HTMLButtonElement).click();
    button.nextElementSibling!.remove();
    (button as HTMLButtonElement).click();
  });
  await expect(page.locator('.toast.error')).toHaveCount(0);
});

test('numeric safety limits and unusual paper sizes report actionable errors', async ({ page }) => {
  await page.goto('./');
  const starter = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  await uploadDocument(page, {
    ...starter, name: 'Manual invoice VAT',
    table: {
      ...starter.table, rows: undefined,
      columns: starter.table.columns.map((column: Record<string, unknown>) => column.id === 'vat'
        ? { id: 'vat', label: 'Tax rate', type: 'number', default: 90000000 }
        : column)
    }
  });
  for (let index = 1; index <= 2; index++) {
    await page.getByRole('button', { name: 'Add row' }).click();
    const row = page.getByRole('group', { name: 'Row ' + index });
    await row.getByLabel('Service').fill('Large amount');
    await row.getByLabel('Quantity').fill('');
    await row.getByLabel('Net unit price').fill('8000000000');
    await row.getByLabel('Quantity').fill('1');
  }
  await rejectExport(page, 'amount exceeds the supported range');
  await uploadDocument(page, {
    ...starter, name: 'Cumulative invoice amount',
    table: {
      ...starter.table,
      columns: starter.table.columns.map((column: Record<string, unknown>) => column.id === 'vat'
        ? { id: 'vat', label: 'Tax rate', type: 'number' }
        : column),
      rows: Array.from({ length: 40 }, () => ({ desc: 'Large amount', qty: 1, unit: 'h', price: 900000000000, vat: 100 }))
    }
  });
  await rejectExport(page, 'Invalid amount in row 40');
  await page.locator('#configFile').setInputFiles({
    name: 'loss.yml', mimeType: 'application/yaml',
    buffer: Buffer.from('name: Loss\nmargin: {left: 0.90000000000000009}\nlayout: {header: [Title], body: [], footer: []}\n')
  });
  await expect(page.locator('.toast.error').last()).toContainText('numeric precision');
  await uploadDocument(page, {
    ...notice, name: 'Short paper', page: { size: 'a10', orientation: 'landscape' },
    margin: { top: 6.5, bottom: 6.5 },
    layout: { header: [{ text: 'Title', style: 'heading' }], body: [], footer: ['Footer'] }
  });
  await rejectExport(page, 'exceeds the available page height');
});

test('wide footer tables and multiple notices flow through the PDF layout', async ({ page }) => {
  await page.goto('./');
  const columns = Array.from({ length: 10 }, (_, index) => ({
    id: 'cell' + index, label: index ? 'Column ' + index : '', type: 'text'
  }));
  await uploadDocument(page, {
    ...notice, name: 'Wide footer', page: { size: 'a6' },
    table: { columns, rows: [Object.fromEntries(columns.map((field, index) => [field.id, 'Value-' + index]))] },
    layout: {
      header: [{ text: 'First notice', style: 'notice' }, { text: 'Second notice', style: 'notice' }],
      body: ['Body'], footer: [{ table: true }]
    }
  });
  const { text } = await assertExport(page);
  expect(text).toContain('First notice');
  expect(text).toContain('Second notice');
  expect(text).toContain('Value-0');
  expect(text).toContain('Value-9');
});

test('a table after a full header starts on the next page and a footer table can recover', async ({ page }) => {
  await page.goto('./');
  const table = {
    columns: [{ id: 'item', label: 'Item', type: 'text' }],
    rows: [{ item: 'ROW-ON-NEXT-PAGE' }]
  };
  await uploadDocument(page, {
    ...notice, table, name: 'Table after header', page: { size: 'a6' },
    layout: { ...notice.layout, header: [Array(27).fill('Header line').join('\n')], body: [{ table: true }] }
  });
  const result = await assertExport(page);
  expect(result.text.split('\f')[0]).toContain('Header line');
  expect(result.text.split('\f')[0]).not.toContain('ROW-ON-NEXT-PAGE');
  expect(result.text.split('\f')[1]).toContain('ROW-ON-NEXT-PAGE');
  await page.route('**/assets/jspdf.plugin.autotable.min.js', route => route.abort());
  await page.reload();
  const footer = { ...notice, table, name: 'Table in footer', layout: { ...notice.layout, footer: [{ table: true }] } };
  await uploadDocument(page, footer);
  await rejectExport(page, 'Could not load the PDF table renderer');
  await page.unroute('**/assets/jspdf.plugin.autotable.min.js');
  await page.reload();
  await uploadDocument(page, footer);
  expect((await assertExport(page)).text).toContain('ROW-ON-NEXT-PAGE');
});

test('optional controls and draft formatting recover from stale or missing inputs', async ({ page }) => {
  await page.goto('./');
  await uploadDocument(page, {
    ...notice, name: 'Temporary controls',
    fields: [{ id: 'notes', label: 'Notes', type: 'text' }], customFields: { enabled: true }
  });
  await page.getByRole('button', { name: 'Show optional fields' }).click();
  await page.getByRole('button', { name: 'Hide optional fields' }).click();
  await expect(page.getByRole('button', { name: 'Show optional fields' })).toHaveAttribute('aria-expanded', 'false');
  const staleButton = await page.getByRole('button', { name: 'Add field' }).elementHandle();
  await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('.toggle-optional')!;
    while (button.nextElementSibling) button.nextElementSibling.remove();
    button.click();
  });
  await expect(page.getByRole('button', { name: 'Show optional fields' })).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#patternSelect').selectOption({ label: 'Austrian invoice' });
  await staleButton!.evaluate(button => (button as HTMLButtonElement).click());
  await expect(page.locator('.custom-field-row')).toHaveCount(0);
  await page.locator('[data-column="qty"], [data-column="price"]').evaluateAll(inputs => inputs.forEach(input => input.remove()));
  await rejectExport(page, 'Check row 1');
  expect(await page.evaluate('esc(undefined)')).toBe('');
  expect(await page.evaluate("interpolate('Reference {{missing}}', {})")).toBe('Reference ');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset form' }).click();
  expect((await assertExport(page)).file).toBe('MUSTER-001.pdf');
});

test('rejected downloads and row removal leave keyboard focus where the problem is', async ({ page }) => {
  await page.goto('./');
  const add = page.getByRole('button', { name: '+ Add row' });
  await page.getByRole('group', { name: 'Row 1', exact: true }).getByRole('button', { name: 'Remove row' }).click();
  await expect(add).toBeFocused();
  await rejectExport(page, 'Add at least one row');
  await expect(add).toBeFocused();

  await add.click();
  await add.click();
  await page.getByRole('group', { name: 'Row 1', exact: true }).getByRole('button', { name: 'Remove row' }).click();
  const row = page.getByRole('group', { name: 'Row 1', exact: true });
  await expect(row.getByLabel('Service', { exact: true })).toBeFocused();
  await row.getByLabel('Service', { exact: true }).fill('Huge');
  await row.getByLabel('Quantity', { exact: true }).fill('1e300');
  await row.getByLabel('Net unit price', { exact: true }).fill('1e300');
  await rejectExport(page, 'Invalid amount in row 1');
  await expect(row.getByLabel('Service', { exact: true })).toBeFocused();

  await uploadDocument(page, {
    name: 'Coded', fields: [{ id: 'code', label: 'Code', type: 'text', validation: '^[A-Z]+$', default: 'abc' }],
    layout: { header: [], body: ['{{code}}'], footer: [] },
  });
  const code = page.getByLabel('Code', { exact: true });
  await expect(code).toBeHidden();
  await rejectExport(page, 'Check field: Code');
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('button', { name: 'Hide optional fields' })).toHaveAttribute('aria-expanded', 'true');
  await code.fill('ABC');
  await expect(code).not.toHaveAttribute('aria-invalid');
  expect((await assertExport(page)).text).toContain('ABC');
});
