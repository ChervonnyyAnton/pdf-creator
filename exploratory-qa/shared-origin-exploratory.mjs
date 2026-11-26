import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(process.env.PDF_REPO_ROOT ?? '/workspace');
const output = resolve(process.env.EXPLORATION_OUT ?? new URL('./shared-origin', import.meta.url).pathname);
const { chromium, firefox, webkit, expect } = createRequire(join(root, 'pdf-creator/package.json'))('@playwright/test');
const { PDFDocument } = createRequire(join(root, 'pdf-editor/package.json'))('pdf-lib');
const creator = new URL(process.env.CREATOR_URL ?? 'http://127.0.0.1:4346/pdf-creator/');
const editor = new URL(process.env.EDITOR_URL ?? 'http://127.0.0.1:4346/pdf-editor/');
assert.equal(creator.origin, editor.origin, 'This charter requires a shared HTTP origin');
const hash = data => createHash('sha256').update(data).digest('hex');
const contents = path => execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8', timeout: 15000 });
const capture = page => {
  const traffic = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    const u = new URL(r.url());
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      traffic.push({ url: u.href, method: r.method(), body: r.postData() !== null });
    }
  });
  return { traffic, errors };
};
async function config(page) {
  await page.getByRole('button', { name: /Konfiguration bearbeiten/ }).click();
  const field = page.locator('#configTextarea');
  return { field, draft: JSON.parse(await field.inputValue()) };
}
async function save(page, field, json) {
  await field.fill(typeof json === 'string' ? json : JSON.stringify(json));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
}
async function fetchPdf(page, button, path) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 16000 }), page.locator(button).click()]);
  await file.saveAs(path);
  const bytes = await readFile(path);
  return { path, sha256: hash(bytes), size: bytes.length, bytes };
}
const evidence = { endpoints: [creator.href, editor.href], cases: [] };
await mkdir(output, { recursive: true });
for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  if (process.env.EXPLORATION_MATCH && !new RegExp(process.env.EXPLORATION_MATCH).test(engine)) continue;
  const browser = await type.launch(engine === 'chromium' && process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const shared = await browser.newContext({ viewport: { width: 390, height: 770 }, locale: 'de-AT' });
  const directory = join(output, engine);
  await mkdir(directory, { recursive: true });
  const row = { engine, version: browser.version(), status: 'failed', checkpoints: [], files: [] };
  const checked = label => row.checkpoints.push(label);
  try {
    const c = await shared.newPage();
    const e = await shared.newPage();
    c.setDefaultTimeout(12000);
    e.setDefaultTimeout(12000);
    const cr = capture(c), er = capture(e);
    const keys = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).sort()));
    await Promise.all([c.goto(creator.href), e.goto(editor.href)]);
    assert.deepEqual(await keys(c), {});
    checked('two app tabs share an initially empty storage profile');

    const ca = await config(c);
    const cMarker = 'CREATOR SETTINGS ' + engine.toUpperCase();
    const eMarker = 'EDITOR SETTINGS ' + engine.toUpperCase();
    ca.draft.disclaimer.text.blank = cMarker;
    await save(c, ca.field, ca.draft);
    const creatorSaved = await keys(e);
    assert.deepEqual(Object.keys(creatorSaved), ['pdfCreatorConfig']);
    assert.equal(JSON.parse(creatorSaved.pdfCreatorConfig).disclaimer.text.blank, cMarker);
    const ea = await config(e);
    ea.draft.disclaimer.text = eMarker;
    ea.draft.disclaimer.pdf.position = 'bottom';
    await save(e, ea.field, ea.draft);
    const both = await keys(c);
    assert.deepEqual(Object.keys(both), ['pdfCreatorConfig', 'pdfEditorConfig']);
    assert.equal(both.pdfCreatorConfig, creatorSaved.pdfCreatorConfig);
    assert.equal(JSON.parse(both.pdfEditorConfig).disclaimer.text, eMarker);
    checked('supported configuration writes are isolated across two same-origin tabs');

    await save(e, ea.field, '{"app":');
    await expect(e.locator('.toast.error').last()).toBeVisible();
    assert.deepEqual(await keys(c), both);
    await e.reload();
    await expect(e.locator('#disclaimerText')).toHaveValue(eMarker);
    await c.reload();
    await c.locator('#patternSelect').selectOption('blank');
    await c.locator('.toggle-optional').first().click();
    await c.locator('#docTitle').fill('Private title QACreator' + engine);
    await expect(c.frameLocator('#previewFrame').locator('body')).toContainText(cMarker);
    const first = await fetchPdf(c, '#generatePDFButton', join(directory, 'creator.pdf'));
    assert.ok(contents(first.path).includes(cMarker));
    assert.ok(contents(first.path).includes('QACreator' + engine));
    await e.locator('#fileInput').setInputFiles({ name: 'Private-Test-' + engine + '.pdf', mimeType: 'application/pdf', buffer: first.bytes });
    await expect(e.locator('#pdfCanvas')).toHaveAttribute('data-page', '1', { timeout: 15000 });
    const annotated = await fetchPdf(e, '#exportBtn', join(directory, 'editor-annotated.pdf'));
    const decoded = contents(annotated.path);
    for (const text of [cMarker, eMarker, 'QACreator' + engine]) assert.ok(decoded.includes(text), text);
    assert.deepEqual(await keys(e), both);
    checked('reload and malformed settings preserve both preferences; the actual PDFs show both intended banners and no payload is written to storage');

    await shared.setOffline(true);
    const copied = await fetchPdf(c, '#generatePDFButton', join(directory, 'creator-warm-offline.pdf'));
    assert.equal(contents(copied.path), contents(first.path));
    const redownload = await fetchPdf(e, '#exportBtn', join(directory, 'editor-warm-offline.pdf'));
    assert.equal(redownload.sha256, annotated.sha256);
    await shared.setOffline(false);
    checked('a loaded session exports again from both tabs with the network disabled');

    await e.locator('#resetBtn').click();
    await expect(e.locator('#fileInfo')).toBeHidden();
    await expect(e.locator('#exportBtn')).toBeDisabled();
    await expect(c.locator('#docTitle')).toHaveValue('Private title QACreator' + engine);
    assert.deepEqual(await keys(c), both);
    const newContext = await browser.newContext();
    try {
      const independent = await newContext.newPage();
      await independent.goto(editor.href);
      assert.deepEqual(await keys(independent), {});
      await expect(independent.locator('#disclaimerText')).not.toHaveValue(eMarker);
      await expect(independent.locator('#exportBtn')).toBeDisabled();
    } finally {
      await newContext.close();
    }
    checked('reset clears only the Editor session and a second profile starts with defaults');

    for (const result of [cr, er]) {
      assert.deepEqual(result.errors, []);
      assert.ok(result.traffic.every(event => new URL(event.url).origin === creator.origin && event.method === 'GET'
        && !event.body && !/QACreator|Private[-%]/.test(event.url)));
    }
    row.httpRequests = { creator: cr.traffic, editor: er.traffic };
    row.files = [first, annotated, copied, redownload].map(({ path, sha256, size }) => ({ path: path.split('/').at(-1), sha256, size }));
    checked('observed HTTP restrictions and JavaScript error checks passed');
    row.status = 'passed';
  } catch (error) {
    row.error = error?.stack ?? String(error);
    for (const [i, page] of shared.pages().entries()) {
      await page.screenshot({ path: join(directory, 'failure-' + i + '.png'), timeout: 4500 }).catch(() => {});
    }
  } finally {
    await browser.close();
    evidence.cases.push(row);
    await writeFile(join(output, 'shared-origin-results.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log(engine, row.status, row.checkpoints.length, row.error?.split('\n')[0] ?? '');
  }
}
if (evidence.cases.some(item => item.status !== 'passed')) process.exitCode = 1;
