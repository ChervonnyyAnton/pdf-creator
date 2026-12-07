import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from './test-fixtures';

async function sign(page: Page, signer: string, time: string) {
  await page.getByLabel('Add an invalid test signature').check();
  await page.getByLabel('Signer', { exact: true }).fill(signer);
  await page.getByLabel('Signing time (UTC)').fill(time);
}

async function download(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#generatePDFButton').click()]);
  return (await file.path())!;
}

test('appends a PDF-AS-style signature page that verifies but is marked invalid and untrusted', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-06T12:00:00Z'));
  await page.goto('./');
  await expect(page.locator('#signatureWarning')).toContainText('Fake and invalid');
  const unsigned = await readFile(await download(page));
  await sign(page, 'Max Mustermann', '2026-12-07T10:15:00Z');
  const path = await download(page);
  const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [path], { encoding: 'utf8' }))![1]);
  expect(Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', ['-'], { input: unsigned, encoding: 'utf8' }))![1])).toBe(pages - 1);
  const report = execFileSync('pdfsig', [path], { encoding: 'utf8' });
  for (const expected of ['Signature Field Name: Testsignatur 1', 'Signer Certificate Common Name: MUSTER Testsignatur – UNGÜLTIG',
    'Signing Time: Dec 07 2026 10:15:00', 'Signature Type: ETSI.CAdES.detached', 'Total document signed',
    'Signature is Valid', 'Certificate issuer is unknown']) expect(report).toContain(expected);
  const text = execFileSync('pdftotext', ['-f', String(pages), '-l', String(pages), path, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
  for (const expected of ['MUSTER – UNGÜLTIGE TESTSIGNATUR', 'SAMPLE – INVALID TEST SIGNATURE', 'Unterzeichner', 'Max Mustermann',
    '2026-12-07T10:15:00Z', 'Prüfinformation', 'for test data and testing only', 'no legal effect']) expect(text).toContain(expected);
  // The same signing time gives the same bytes; an empty time signs at the current time.
  expect((await readFile(await download(page))).equals(await readFile(path))).toBe(true);
  await page.getByLabel('Signing time (UTC)').fill('');
  expect(execFileSync('pdfsig', [await download(page)], { encoding: 'utf8' })).toContain('Signing Time: Dec 06 2026 12:00:00');
});

test('draws the close-to-real style without the MUSTER banner, still marked as a test without legal effect', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Style', { exact: true }).selectOption('realistic');
  await sign(page, 'Max Mustermann', '2026-12-07T10:15:00Z');
  const path = await download(page);
  const report = execFileSync('pdfsig', [path], { encoding: 'utf8' });
  for (const expected of ['Signer Certificate Common Name: MUSTER Testsignatur – UNGÜLTIG', 'Signature is Valid',
    'Certificate issuer is unknown']) expect(report).toContain(expected);
  const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [path], { encoding: 'utf8' }))![1]);
  const text = execFileSync('pdftotext', ['-f', String(pages), '-l', String(pages), path, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
  for (const expected of ['SIGNATUR', 'Unterzeichner', 'Max Mustermann', 'Methode', 'ETSI.CAdES.detached, RSA-SHA256', 'Hinweis',
    'Testsignatur ohne Rechtswirkung.', 'MUSTER Testsignatur – UNGÜLTIG']) expect(text).toContain(expected);
  // The URL wraps at its slashes.
  expect(text.replace(/ /g, '')).toContain('https://www.signaturpruefung.gv.at');
  for (const banner of ['MUSTER – UNGÜLTIGE TESTSIGNATUR', 'SAMPLE – INVALID', 'TEST ']) expect(text).not.toContain(banner);
  expect((await readFile(path)).toString('latin1')).toMatch(/\/Reason <FEFF0054006500730074007300690067006E0061007400750072/i);
});

test('wraps a long Unicode signer and refuses invalid signers and signing times', async ({ page }) => {
  await page.goto('./');
  await sign(page, 'Антон Червонный ' + 'W'.repeat(80), '2026-12-07T10:15:00Z');
  const path = await download(page);
  expect(execFileSync('pdfsig', [path], { encoding: 'utf8' })).toContain('Signature is Valid');
  const text = execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' });
  expect(text).toContain('Антон Червонный');
  expect(text.replace(/\s/g, '')).toContain('W'.repeat(80));
  for (const [signer, time, message] of [
    [' ', '', 'Enter a signer name'],
    ['x'.repeat(101), '', 'Enter a signer name'],
    ['Max Mustermann', 'tomorrow', 'Enter the signing time in UTC'],
    ['Max Mustermann', '2026-13-01T00:00:00Z', 'Enter the signing time in UTC'],
    ['Max Mustermann', '2026-02-30T00:00:00Z', 'Enter the signing time in UTC'],
  ]) {
    await page.getByLabel('Signer', { exact: true }).evaluate((input: HTMLInputElement, value) => { input.value = value; }, signer);
    await page.getByLabel('Signing time (UTC)').fill(time);
    await page.locator('#generatePDFButton').click();
    await expect(page.locator('.toast.error').last()).toContainText(message);
  }
});

test('changing the test signature closes an open exact PDF preview', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Open PDF preview' }).click();
  await expect(page.locator('#exportPreviewCanvas')).toBeVisible();
  await page.getByLabel('Add an invalid test signature').check();
  await expect(page.locator('#exportPreviewCanvas')).toBeHidden();
});
