import { expect, test, type Page } from './test-fixtures';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { stringify } from 'yaml';
import { attachReleaseSample } from './sample-evidence';

const document = (name: string) => ({
  name,
  fields: [{ id: 'name', label: 'Name', type: 'text', required: true, default: 'Example name' }],
  toggles: { extras: { label: 'Hinweis anzeigen', checked: false } },
  layout: {
    header: [{ text: 'HEADER-MARK', style: 'heading' }],
    body: [{ columns: ['LEFT-MARK', { sections: ['CENTER-MARK', '{{name}}'] }, 'RIGHT-MARK'] }],
    footer: [{ text: 'FOOTER-MARK' }, { text: 'OPTIONAL-MARK', when: 'extras' }, { columns: [{ text: 'OPTIONAL-COLUMN', when: 'extras' }, null] }],
  },
});

async function upload(page: Page, name: string, value: unknown, asYaml = false) {
  const contents = asYaml ? stringify(value) : JSON.stringify(value);
  await page.getByLabel('Load template (YAML or JSON)').setInputFiles({
    name, mimeType: asYaml ? 'application/yaml' : 'application/json', buffer: Buffer.from(contents)
  });
}

async function download(page: Page, testInfo?: Parameters<typeof attachReleaseSample>[1]) {
  const pending = page.waitForEvent('download');
  await page.locator('#generatePDFButton').click();
  const file = await pending;
  if (testInfo) await attachReleaseSample(file, testInfo);
  const path = (await file.path())!;
  return {
    path,
    filename: file.suggestedFilename(),
    text: execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' }),
    bbox: execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' })
  };
}

function word(bbox: string, marker: string) {
  const match = new RegExp('<word xMin="([\\d.]+)" yMin="([\\d.]+)" xMax="([\\d.]+)" yMax="([\\d.]+)">' + marker + '</word>').exec(bbox);
  expect(match, marker).not.toBeNull();
  return { x: Number(match![1]), y: Number(match![2]), right: Number(match![3]) };
}

test('the starter is the only preloaded layout and its invoice switches control the PDF', async ({ page }, testInfo) => {
  await page.goto('./');
  const choices = page.locator('#patternSelect option');
  await expect(choices).toHaveCount(1);
  await expect(choices).toHaveText('Austrian invoice');
  await expect(page.getByRole('link', { name: 'Invoice example (YAML)' })).toHaveAttribute('href', './config.yaml');
  await expect(page.getByRole('link', { name: 'Invoice example (JSON)' })).toHaveAttribute('href', './config.json');
  const draft = page.frameLocator('#previewFrame');
  await expect(draft.locator('header')).toContainText('Rechnung');
  await expect(draft.locator('footer')).toContainText('GitHub');
  const first = await download(page, testInfo);
  expect(first.filename).toBe('MUSTER-001.pdf');
  expect(first.text).toContain('Beispiel-Leistung');
  expect(first.text).toContain('120,00');
  expect((await readFile(first.path)).toString('latin1')).toMatch(/\/PDFCreatorBanner \[[\d. ]+\]/);
  const sender = word(first.bbox, 'Absender');
  const buyer = word(first.bbox, 'Empfänger');
  expect(sender.x).toBeGreaterThan(buyer.x + 250);
  expect(sender.y).toBeLessThan(buyer.y);
  const github = word(first.bbox, 'GitHub');
  const bank = word(first.bbox, 'Bankverbindung:');
  expect(bank.x).toBeGreaterThan(github.x + 200);
  expect(bank.y).toBeGreaterThan(720);
  expect(execFileSync('pdfinfo', ['-url', first.path], { encoding: 'utf8' }))
    .toContain('https://github.com/ChervonnyyAnton/pdf-creator');

  await page.getByRole('checkbox', { name: 'Show disclaimer' }).uncheck();
  await page.getByRole('checkbox', { name: 'Show author credit' }).uncheck();
  const switched = await download(page);
  expect(switched.text).not.toContain('Keine Zahlung');
  expect(switched.text).not.toContain('GitHub');
  expect(switched.text).toContain('Bankverbindung');
  expect((await readFile(switched.path)).toString('latin1')).not.toContain('/PDFCreatorBanner');
});

test('YAML and JSON imports join the selector and keep independent drafts until reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 });
  await page.goto('./');
  const choices = page.locator('#patternSelect option');
  await upload(page, 'alpha.yaml', document('Alpha'), true);
  await expect(choices).toHaveText(['Austrian invoice', 'Alpha']);
  await page.locator('#name').fill('Alpha edited');
  await page.getByRole('checkbox', { name: 'Hinweis anzeigen' }).check();
  await upload(page, 'beta.json', document('Beta'));
  await expect(choices).toHaveText(['Austrian invoice', 'Alpha', 'Beta']);
  await expect(page.locator('#name')).toHaveValue('Example name');
  await expect(page.getByRole('checkbox', { name: 'Hinweis anzeigen' })).not.toBeChecked();
  await expect(page.frameLocator('#previewFrame').locator('main')).toContainText('CENTER-MARK');

  await page.locator('#patternSelect').selectOption({ label: 'Alpha' });
  await expect(page.locator('#name')).toHaveValue('Alpha edited');
  await expect(page.getByRole('checkbox', { name: 'Hinweis anzeigen' })).toBeChecked();
  await page.locator('#pdfPreviewToggle').click();
  const canvas = page.locator('#exportPreviewCanvas');
  await expect(canvas).toHaveAttribute('data-page', '1');
  const result = await download(page);
  expect(result.text).toContain('OPTIONAL-MARK');
  expect(result.text).toContain('Alpha edited');
  const left = word(result.bbox, 'LEFT-MARK');
  const center = word(result.bbox, 'CENTER-MARK');
  const right = word(result.bbox, 'RIGHT-MARK');
  expect(left.x).toBeLessThan(center.x);
  expect(center.x).toBeLessThan(right.x);
  expect(left.y).toBeCloseTo(right.y);
  expect(word(result.bbox, 'FOOTER-MARK').y).toBeGreaterThan(720);

  const encoded = (await readFile(result.path)).toString('base64');
  const same = await canvas.evaluate(async (screen: HTMLCanvasElement, bytes) => {
    const pdfjs = await import(new URL('./assets/pdf.min.mjs', location.href).href);
    const task = pdfjs.getDocument({ data: Uint8Array.from(atob(bytes), char => char.charCodeAt(0)) });
    try {
      const first = await (await task.promise).getPage(1);
      const base = first.getViewport({ scale: 1 });
      const viewport = first.getViewport({ scale: Math.min(2, 1600 / Math.max(base.width, base.height)) });
      const copy = window.document.createElement('canvas');
      copy.width = screen.width;
      copy.height = screen.height;
      await first.render({ canvas: copy, viewport }).promise;
      return copy.toDataURL() === screen.toDataURL();
    } finally { await task.destroy(); }
  }, encoded);
  expect(same).toBe(true);
  page.once('dialog', dialog => dialog.dismiss());
  await page.locator('#resetFormButton').click();
  await expect(choices).toHaveCount(3);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#resetFormButton').click();
  await expect(page.locator('#name')).toHaveValue('Example name');
  await expect(choices).toHaveCount(3);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.getItem('pdfCreatorConfig')])).toEqual([0, null]);
  await page.reload();
  await expect(choices).toHaveText(['Austrian invoice']);
});

test('invalid layouts leave the selected template usable and accept a corrected file', async ({ page }) => {
  await page.goto('./');
  const invalid = document('Bad');
  invalid.layout.body[0].columns.push('EXTRA-COLUMN');
  await upload(page, 'layout.json', invalid);
  await expect(page.locator('.toast.error')).toContainText('to three columns');
  await expect(page.locator('#patternSelect option')).toHaveCount(1);
  await upload(page, 'bad.yml', { ...document('Bad'), layout: { header: ['{{missing}}'], body: [], footer: [] } }, true);
  await expect(page.locator('.toast.error').last()).toContainText('Unknown field');
  await upload(page, 'layout.json', document('Corrected'));
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Corrected');
  expect((await download(page)).text).toContain('RIGHT-MARK');
});

test('nested columns flow across pages and arbitrary tables follow the last column', async ({ page }) => {
  await page.goto('./');
  const content = Array.from({ length: 85 }, (_, i) => 'PARALLEL-' + (i + 1)).join('\n');
  await upload(page, 'long.yaml', {
    name: 'Long layout',
    table: {
      columns: [{ id: 'task', label: 'Aufgabe', type: 'text', required: true }],
      rows: [{ task: 'LAST-TABLE-ROW' }]
    },
    layout: {
      header: ['FIRST-HEADER'],
      body: [{ columns: [{ sections: ['LEFT-START', content] }, null, 'RIGHT-TOP'] }, { table: true }],
      footer: ['LAST-FOOTER']
    }
  }, true);
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Long layout');
  const result = await download(page);
  const pages = result.text.trimEnd().split('\f');
  expect(pages.length).toBeGreaterThan(1);
  expect(pages[0]).toContain('RIGHT-TOP');
  expect(pages.at(-1)).toMatch(/PARALLEL-85[\s\S]*LAST-TABLE-ROW[\s\S]*LAST-FOOTER/);
  expect(word(result.bbox, 'LAST-FOOTER').y).toBeGreaterThan(720);
});

test('a short multi-line footer and table stay at the bottom of one page', async ({ page }) => {
  await page.goto('./');
  const template = {
    name: 'Page footer',
    table: { columns: [{ id: 'value', label: 'Value', type: 'text' }], rows: [{ value: 'FOOTER-TABLE' }] },
    layout: { header: [], body: ['BODY-ONLY'], footer: ['FOOT-ONE', 'FOOT-TWO', 'FOOT-THREE', { table: true }] }
  };
  await upload(page, 'footer.json', template);
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Page footer');
  const result = await download(page);
  expect(result.text.trimEnd().split('\f')).toHaveLength(1);
  expect(word(result.bbox, 'FOOT-ONE').y).toBeGreaterThan(690);
  const table = word(result.bbox, 'FOOTER-TABLE');
  expect(table.y).toBeGreaterThan(760);
  expect(table.y).toBeGreaterThan(word(result.bbox, 'FOOT-THREE').y);
});

test('missing PDF library preserves the startup form and an invalid field does not register', async ({ page }) => {
  await page.route('**/assets/jspdf.umd.min.js', route => route.abort());
  await page.goto('./');
  await expect(page.locator('#invNumber')).toHaveValue('MUSTER-001');
  const invalid = document('Bad options');
  Object.assign(invalid.fields[0], { options: {} });
  await upload(page, 'field.json', invalid);
  await expect(page.locator('.toast.error')).toContainText('Invalid form fields');
  await expect(page.locator('#patternSelect option')).toHaveCount(1);
  await expect(page.locator('#invNumber')).toHaveValue('MUSTER-001');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('jsPDF');
});

test('a disabled table does not require rows and can be enabled in the same form', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'optional-table.yaml', {
    name: 'Letter',
    toggles: { details: { label: 'Details anzeigen', checked: false } },
    table: { columns: [{ id: 'item', label: 'Item', type: 'text', required: true }] },
    layout: { header: ['LETTER-HEAD'], body: [{ table: true, when: 'details' }], footer: [] },
  }, true);
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Letter');
  await expect(page.locator('#cardLineItems')).toBeHidden();
  expect((await download(page)).text).toContain('LETTER-HEAD');
  await page.getByRole('checkbox', { name: 'Details anzeigen' }).check();
  await expect(page.locator('#cardLineItems')).toBeVisible();
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error')).toContainText('Add at least one row');
  await page.locator('#addLineItemButton').click();
  await page.getByRole('textbox', { name: 'Item', exact: true }).fill('DETAILS-ROW');
  expect((await download(page)).text).toContain('DETAILS-ROW');
});

test('invoice quantity precision follows configuration and prices stay in cents', async ({ page }) => {
  await page.goto('./');
  const template = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  template.name = 'Precise invoice';
  template.table.columns.find((field: { id: string }) => field.id === 'qty').step = 0.001;
  template.table.columns.find((field: { id: string }) => field.id === 'price').step = 'any';
  template.table.rows = [{ desc: 'Measured quantity', qty: 0.001, price: 1000, unit: 'Stk', vat: '0' }];
  await upload(page, 'precision.json', template);
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Precise invoice');
  expect((await download(page)).text).toMatch(/Gesamtbetrag:\s*€\s*1,00/);
  await page.getByLabel('Net unit price').fill('0.009');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error')).toContainText(/row 1/i);
});

test('impossible text widths and nonfinite YAML values fail visibly', async ({ page }) => {
  await page.goto('./');
  await page.locator('#configFile').setInputFiles({
    name: 'non-finite.yaml', mimeType: 'application/yaml',
    buffer: Buffer.from('name: Invalid\nlayout: {header: [Title], body: [], footer: []}\nmargin: {left: .nan}\n')
  });
  await expect(page.locator('.toast.error')).toContainText('.nan');
  await expect(page.locator('#patternSelect option')).toHaveCount(1);

  await upload(page, 'tiny.json', {
    name: 'Tiny',
    page: { size: 'a10' },
    layout: { header: [], body: [{ columns: [{ text: 'WWWW', style: 'heading' }, null, 'Narrow'] }], footer: [] }
  });
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Tiny');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error').last()).toContainText('too wide');
});

test('singleLine invoice blocks keep a long value on one line in the draft and the PDF', async ({ page }) => {
  await page.goto('./');
  const number = 'RE-2026-000123-LONG-REFERENCE-FOR-A-VERY-LONG-CUSTOMER-ORDER-WITH-A-PURCHASE-ORDER-AND-COST-CENTRE-REFERENCE';
  await page.locator('#invNumber').fill(number);
  const draft = page.frameLocator('#previewFrame');
  const line = draft.locator('.document-text.single-line', { hasText: number });
  await expect(line).toHaveCSS('white-space', 'pre');
  // The draft shrinks the line to its column like the PDF does, instead of overflowing it.
  await expect.poll(() => line.evaluate(element => [element.scrollWidth <= element.clientWidth, parseFloat(element.style.fontSize) < 10]))
    .toEqual([true, true]);
  await expect(draft.locator('td.number')).toHaveCount(4);
  await expect(draft.locator('header .document-text').last()).not.toHaveClass(/single-line/);
  const pdf = await download(page);
  expect(pdf.text).toMatch(new RegExp('Rechnungsnummer: ' + number));
  expect(pdf.text).toMatch(/Zwischensumme: € 100,00/);
});

test('one invalid property at a time leaves the usable template and its draft intact', async ({ page }) => {
  await page.goto('./');
  await page.locator('#invNumber').fill('CASE-KEPT');
  const basic = document('Bad input');
  const cases: { input: unknown; error: string }[] = [
    { input: { ...basic, name: '' }, error: 'a name' },
    { input: { ...basic, sections: [] }, error: 'either fields or sections' },
    { input: { ...basic, table: true }, error: 'Invalid table' },
    { input: { ...basic, table: { invoice: 'true' } }, error: 'Invalid table' },
    { input: { ...basic, toggles: [] }, error: 'toggles must be an object' },
    { input: { ...basic, toggles: { name: { label: 'Duplicate ID' } } }, error: 'Invalid toggle' },
    { input: { ...basic, toggles: { extra: { label: 'Invalid default', checked: 'false' } } }, error: 'Invalid toggle' },
    { input: { ...basic, layout: { ...basic.layout, footer: null } }, error: 'list of sections' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 10 }] } }, error: 'Invalid text' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 'X', align: 'middle' }] } }, error: 'Invalid alignment' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 'X', style: 'huge' }] } }, error: 'Invalid text style' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 'X', singleLine: 'yes' }] } }, error: 'Invalid singleLine' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 'X', when: 'unknown' }] } }, error: 'Unknown condition' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 'X', link: 'javascript:alert(1)' }] } }, error: 'Invalid link' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ sections: 'X' }] } }, error: 'list of sections' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ columns: [] }] } }, error: 'three columns' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ text: 'X', table: true }] } }, error: 'Invalid section' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ table: true }] } }, error: 'Table is missing' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ totals: true }] } }, error: 'Invoice table is missing' },
    { input: { ...basic, layout: { ...basic.layout, body: [{ customFields: true }] } }, error: 'Custom fields are disabled' },
    { input: { ...basic, fields: [{ id: 'selection', label: 'Auswahl', type: 'select', required: true, options: [] }] }, error: 'Invalid form fields' },
  ];
  for (const { input, error } of cases) {
    await upload(page, 'invalid.json', input);
    await expect(page.locator('.toast.error').last()).toContainText(error);
    await expect(page.locator('#patternSelect option')).toHaveCount(1);
    await expect(page.locator('#invNumber')).toHaveValue('CASE-KEPT');
  }
  for (const invalid of ['name: [', 'name: &doc Test\nlayout: {header: [*doc], body: [], footer: []}']) {
    // Clear earlier notices so this file's own error must appear.
    await page.locator('.toast').evaluateAll(toasts => toasts.forEach(toast => toast.remove()));
    await page.locator('#configFile').setInputFiles({
      name: 'invalid.yml', mimeType: 'application/yaml', buffer: Buffer.from(invalid)
    });
    await expect(page.locator('.toast.error').last()).toContainText('Could not load template');
    await expect(page.locator('#patternSelect option')).toHaveCount(1);
  }
  expect((await download(page)).filename).toBe('CASE-KEPT.pdf');
});

test('same file names and same template names still create distinct session choices', async ({ page }) => {
  await page.goto('./');
  await upload(page, 'notice.json', document('Notice'));
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Notice');
  await page.locator('#name').fill('Original value');
  await upload(page, 'notice.json', document('Notice'));
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Notice (2)');
  await page.locator('#name').fill('Second value');
  await upload(page, 'notice.json', document('Notice'));
  const options = page.locator('#patternSelect option');
  await expect(options).toHaveText(['Austrian invoice', 'Notice', 'Notice (2)', 'Notice (3)']);
  await page.locator('#patternSelect').selectOption({ label: 'Notice (2)' });
  await expect(page.locator('#name')).toHaveValue('Second value');
  await page.locator('#patternSelect').selectOption({ label: 'Notice' });
  await expect(page.locator('#name')).toHaveValue('Original value');
});

test('configured fields and user-added pairs stay escaped and local', async ({ page }) => {
  const requests: { method: string; url: string; body: string | null }[] = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push({ method: request.method(), url: request.url(), body: request.postData() });
  });
  const special = '<bogus> & "ä"';
  await page.goto('./');
  await upload(page, 'contract.yaml', {
    name: 'Contract',
    fields: [
      { id: 'date', label: 'Datum', type: 'date', default: '2026-12-04' },
      { id: 'choice', label: 'Option', type: 'select', options: [{ value: 'special', label: special }] },
      { id: 'empty', label: 'Optional', type: 'text' },
    ],
    customFields: { enabled: true },
    layout: {
      header: ['CONTRACT'],
      body: [{ text: '{{empty}}', when: 'empty' }, { style: 'label', text: '{{date}} {{choice}}' }, { customFields: true }],
      footer: []
    }
  }, true);
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Contract');
  await page.getByRole('button', { name: 'Add field' }).click();
  await page.getByPlaceholder('Field name').fill('A private pair');
  await page.getByPlaceholder('Field value').fill('{{choice}}');
  const draft = page.frameLocator('#previewFrame');
  await expect(draft.locator('main')).toContainText(special);
  await expect(draft.locator('bogus')).toHaveCount(0);
  const pdf = await download(page);
  expect(pdf.text).toContain('04.12.2026');
  expect(pdf.text).toContain('A private pair: {{choice}}');
  const origin = new URL(page.url()).origin;
  for (const request of requests) {
    expect(request.method).toBe('GET');
    expect(new URL(request.url).origin).toBe(origin);
    expect(request.body).toBeNull();
    expect(decodeURI(request.url)).not.toContain('private pair');
  }
});

test('a later file may finish first without losing the prior upload or moving the selection', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const read = Blob.prototype.text;
    Blob.prototype.text = async function () {
      if (this instanceof File && this.name === 'slow.json') {
        document.body.dataset.slowImport = 'waiting';
        await new Promise<void>(resolve => window.addEventListener('qa-release-file', () => resolve(), { once: true }));
      }
      return read.call(this);
    };
  });
  await upload(page, 'slow.json', document('Slow'));
  await expect(page.locator('body')).toHaveAttribute('data-slow-import', 'waiting');
  await upload(page, 'fast.json', document('Fast'));
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Fast');
  await page.evaluate(() => window.dispatchEvent(new Event('qa-release-file')));
  await expect(page.locator('#patternSelect option')).toHaveText(['Austrian invoice', 'Fast', 'Slow']);
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Fast');
});

test('underflowing quantities leave the preview responsive and are rejected before export', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Quantity', { exact: true }).fill('1e-9999999999');
  await expect(page.frameLocator('#previewFrame').locator('main')).toContainText('0,00');
  await page.locator('#generatePDFButton').click();
  await expect(page.locator('.toast.error')).toContainText(/row 1/i);
  await page.getByLabel('Quantity', { exact: true }).fill('1');
  expect((await download(page)).text).toContain('120,00');
});

test('wide tables preserve every cell line across horizontal and vertical page breaks', async ({ page }) => {
  await page.goto('./');
  const columns = Array.from({ length: 10 }, (_, index) => ({
    id: 'c' + index, type: 'textarea', label: 'Column ' + index
  }));
  const lines = columns.map((_, column) =>
    Array.from({ length: 55 }, (_, line) => 'C' + column + 'R' + line));
  const row = Object.fromEntries(columns.map(({ id }, index) => [id, lines[index].join('\n')]));
  await upload(page, 'wide.json', {
    name: 'Tall wide table', page: { size: 'a6' }, table: { columns, rows: [row] },
    layout: { header: [], body: [{ table: true }, 'AFTER-TABLE'], footer: ['LAST-FOOTER'] }
  });
  await expect(page.locator('#patternSelect option:checked')).toHaveText('Tall wide table');
  const result = await download(page);
  const pages = result.text.trimEnd().split('\f');
  expect(pages.length).toBeGreaterThan(2);
  expect(result.text.match(/\bC\d+R\d+\b/g)?.sort()).toEqual(lines.flat().sort());
  expect(result.text).toMatch(/C9R54[\s\S]*AFTER-TABLE[\s\S]*LAST-FOOTER/);
  expect(pages.at(-1)).toContain('LAST-FOOTER');
});
