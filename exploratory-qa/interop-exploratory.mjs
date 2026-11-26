import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const root = resolve(process.env.PDF_REPO_ROOT ?? '/workspace');
const output = resolve(process.env.EXPLORATION_OUT ?? new URL('./interop', import.meta.url).pathname);
const { chromium, firefox, webkit, expect } = createRequire(join(root, 'pdf-creator/package.json'))('@playwright/test');
const { PDFDocument } = createRequire(join(root, 'pdf-editor/package.json'))('pdf-lib');
const creator = new URL(process.env.CREATOR_URL ?? 'http://127.0.0.1:4326/pdf-creator/');
const editor = new URL(process.env.EDITOR_URL ?? 'http://127.0.0.1:4326/pdf-editor/');
const types = { chromium, firefox, webkit };
const engines = Object.keys(types);
const layouts = ['invoice', 'report', 'blank'];
const variants = [
  { viewport: { width: 320, height: 740 }, locale: 'de-AT', timezoneId: 'Europe/Vienna', colorScheme: 'dark' },
  { viewport: { width: 840, height: 520 }, locale: 'en-US', timezoneId: 'Pacific/Honolulu', reducedMotion: 'reduce' },
  { viewport: { width: 1340, height: 900 }, locale: 'ru-RU', timezoneId: 'Pacific/Kiritimati', deviceScaleFactor: 2 },
];
const hash = data => createHash('sha256').update(data).digest('hex');
const poppler = (command, args, options) => execFileSync(command, args, {
  maxBuffer: 32 * 1024 * 1024, timeout: 20000, ...options,
});
const plain = file => poppler('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).normalize('NFC');
const pageText = (file, page) => poppler('pdftotext',
  ['-f', String(page), '-l', String(page), '-raw', file, '-'], { encoding: 'utf8' }).normalize('NFC');
const raster = (file, page) => poppler('pdftoppm',
  ['-f', String(page), '-l', String(page), '-singlefile', '-scale-to', '450', file]);
function purplePixels(picture) {
  const start = picture.indexOf(Buffer.from('\n255\n')) + 5;
  assert.ok(start > 5 && picture.subarray(0, 2).toString() === 'P6');
  let purple = 0;
  for (let p = start; p < picture.length; p += 3) {
    const [r, g, b] = picture.subarray(p, p + 3);
    if (b > 130 && r > 90 && g < 90 && b > r) purple++;
  }
  return purple;
}
const docInfo = async bytes => {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map(page => ({
    media: page.getMediaBox(), crop: page.getCropBox(), rotate: page.getRotation().angle,
  }));
};

function observe(page, base, listed) {
  const events = [];
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const previous = request.redirectedFrom();
    events.push({
      path: url.pathname, query: url.search, origin: url.origin, method: request.method(),
      body: request.postData() !== null, from: previous?.url() ?? null,
    });
  });
  return () => {
    assert.deepEqual(errors, [], 'uncaught JavaScript errors');
    for (const event of events) {
      assert.equal(event.origin, base.origin, 'HTTP request left application origin');
      assert.equal(event.method, 'GET');
      assert.equal(event.body, false);
      assert.ok(event.path === base.pathname || event.path === base.pathname + 'index.html'
        || listed.has(event.path), 'unexpected path ' + event.path);
      assert.ok(event.query === '' || event.query === '?debug=true' && event.path === base.pathname,
        'unexpected query ' + event.query);
    }
    return events;
  };
}

async function saveDownload(page, button, path) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 18000 }), page.locator(button).click()]);
  await download.saveAs(path);
  const bytes = await readFile(path);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  const name = download.suggestedFilename();
  assert.ok(name.endsWith('.pdf'), name);
  return { bytes, name, sha256: hash(bytes), size: bytes.length };
}

async function openConfig(page) {
  await page.getByRole('button', { name: /Konfiguration bearbeiten/ }).click();
  const box = page.locator('#configTextarea');
  return { box, config: JSON.parse(await box.inputValue()) };
}

async function saveConfig(page, box, config) {
  await box.fill(JSON.stringify(config));
  await page.getByRole('button', { name: 'Konfiguration speichern' }).click();
}

async function createPdf(page, layout, id, path) {
  await page.goto(creator.href);
  await expect(page.locator('#patternSelect')).toHaveValue('invoice');
  const { box, config } = await openConfig(page);
  config.templates[layout].page = { size: 'a5', orientation: layout === 'report' ? 'landscape' : 'portrait' };
  config.disclaimer.text[layout] = 'BANNER ' + id;
  config.disclaimer.pdf = { ...config.disclaimer.pdf, opacity: 1, bgColor: 'white', padding: '8mm',
    position: layout === 'blank' ? 'bottom' : 'top' };
  let total = 0;
  const tokens = Array.from({ length: layout === 'invoice' ? 58 : 74 }, (_, i) => 'PART' + String(i).padStart(3, '0'));
  if (layout === 'invoice') {
    config.templates.invoice.lineItems.defaultItems = tokens.map((token, i) => {
      const q = i % 3 + 1;
      const cents = 3 + 7 * (i % 17);
      const rate = [0, 10, 19, 20][i % 4];
      const net = Math.floor((q * cents + 1) / 2);
      total += net + Math.floor((net * rate + 50) / 100);
      return { desc: token + ' Prüfung am Übergang', qty: q / 2, price: cents / 100, unit: i % 2 ? 'Stk' : 'h', vat: String(rate) };
    });
  }
  await saveConfig(page, box, config);
  await expect(page.locator('.toast.error')).toHaveCount(0);
  await page.locator('#patternSelect').selectOption(layout);
  const authored = id + ' Ä Ω Ж café';
  if (layout === 'invoice') {
    await page.locator('#fromName').fill(authored);
    await page.locator('#invNumber').fill('INV-' + id);
  } else {
    const title = layout === 'report' ? '#reportTitle' : '#docTitle';
    const body = layout === 'report' ? '#body' : '#docContent';
    const field = page.locator(body);
    for (const toggle of await page.locator('.toggle-optional').all()) {
      if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
    }
    await page.locator(title).fill(authored);
    await field.fill(tokens.map(token => token + ' café Ω Ж <qa-probe> &').join('\n'));
    const frame = page.frameLocator('#previewFrame');
    await expect(frame.locator('body')).toContainText('<qa-probe>');
    assert.equal(await frame.locator('qa-probe').count(), 0);
  }
  const result = await saveDownload(page, '#generatePDFButton', path);
  const text = plain(path);
  assert.ok(text.includes(authored), 'original multilingual title absent');
  assert.deepEqual(text.match(/PART\d{3}/g), tokens, 'ordered document markers');
  if (layout === 'invoice') {
    const value = new Intl.NumberFormat('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(total / 100);
    assert.ok(text.split('\n').some(line => line.includes('Gesamtbetrag') && line.includes(value)),
      'independent tax sum must match ' + value);
  }
  const sheets = await docInfo(result.bytes);
  assert.ok(sheets.length >= 2, 'expected multiple physical pages');
  for (const sheet of sheets) {
    const actual = [sheet.media.width, sheet.media.height];
    const expected = layout === 'report' ? [595.28, 419.53] : [419.53, 595.28];
    assert.ok(actual.every((n, i) => Math.abs(n - expected[i]) < 1), 'A5 physical size: ' + actual);
  }
  for (let i = 1; i <= sheets.length; i++) {
    const page = pageText(path, i);
    assert.ok(page.includes('BANNER ' + id), 'banner missing on physical page ' + i);
  }
  return { ...result, sheets, tokenCount: tokens.length, totalCents: layout === 'invoice' ? total : null };
}

async function loadEditor(page, bytes, name, pages) {
  await page.locator('#fileInput').setInputFiles({ name, mimeType: 'application/pdf', buffer: bytes });
  await expect(page.locator('#fileName')).toHaveText(name);
  await expect(page.locator('#pdfCanvas')).toHaveAttribute('data-page', '1', { timeout: 15000 });
  await expect(page.locator('#pageInfo')).toHaveText('Seite 1 / ' + pages);
}

async function choosePage(page, number) {
  for (let i = 1; i < number; i++) await page.getByRole('button', { name: 'Nächste Seite' }).click();
  await expect(page.locator('#pdfCanvas')).toHaveAttribute('data-page', String(number), { timeout: 15000 });
}

async function placeNote(page, marker) {
  const canvas = page.locator('#pdfCanvas');
  await page.locator('[data-tool=text]').click();
  await page.locator('#textColor').fill('#a600dd');
  await page.locator('#textInput').fill(marker);
  const box = await canvas.boundingBox();
  await canvas.click({ position: { x: box.width * 0.21, y: box.height * 0.26 } });
  await page.getByRole('button', { name: 'Text auf PDF anwenden' }).click();
  await expect(page.locator('#undoBtn')).toBeEnabled();
}

const browsers = {};
const report = { endpoints: { creator: creator.href, editor: editor.href }, builds: {}, cases: [] };
const srcNames = { creator: 'index.html', editor: 'editor.mjs' };
const staticPaths = {};
await mkdir(output, { recursive: true });
for (const [app, url] of Object.entries({ creator, editor })) {
  const body = poppler('curl', ['--fail', '--silent', '--show-error', '--location', new URL(srcNames[app], url).href]);
  const manifest = process.env['MANIFEST_' + app.toUpperCase()];
  const expected = manifest && JSON.parse(await readFile(manifest, 'utf8'));
  const fingerprint = hash(body);
  if (expected) assert.equal(fingerprint, expected[srcNames[app]], 'served revision ' + app);
  const items = expected ? Object.keys(expected) : [
    'index.html', 'editor.mjs', 'assets/DejaVuSans.ttf', 'assets/DejaVuSans-Bold.ttf',
    'assets/jspdf.umd.min.js', 'assets/jspdf.plugin.autotable.min.js',
    'assets/pdf.min.mjs', 'assets/pdf.worker.min.mjs', 'assets/pdf-lib.min.js', 'assets/fontkit.umd.min.js',
  ];
  staticPaths[app] = new Set(items.map(file => new URL(file, url).pathname));
  report.builds[app] = { file: srcNames[app], sha256: fingerprint };
}
try {
  for (const [name, engine] of Object.entries(types)) {
    browsers[name] = await engine.launch(name === 'chromium' && process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH } : {});
  }
  for (let c = 0; c < 3; c++) for (let e = 0; e < 3; e++) {
    const from = engines[c], to = engines[e], layout = layouts[(c + e) % 3];
    const id = 'X' + c + e;
    const label = [id, from, to, layout].join('-');
    const selected = process.env.EXPLORATION_MATCH;
    if (selected && !new RegExp(selected).test(label)) continue;
    const variant = variants[(c + 2 * e) % 3];
    const entry = { id, from, to, fromVersion: browsers[from].version(), toVersion: browsers[to].version(),
      layout, variant, checkpoints: [] };
    const complete = name => entry.checkpoints.push(name);
    const source = await browsers[from].newContext(variant);
    const target = from === to ? source : await browsers[to].newContext(variant);
    const directory = join(output, label);
    await mkdir(directory, { recursive: true });
    try {
      const origin = await source.newPage();
      origin.setDefaultTimeout(10000);
      const sourceNetwork = observe(origin, creator, staticPaths.creator);
      const originalPath = join(directory, '01-creator.pdf');
      const original = await createPdf(origin, layout, id, originalPath);
      entry.source = { name: original.name, sha256: original.sha256, pages: original.sheets.length,
        size: original.size, orderedTokens: original.tokenCount, totalCents: original.totalCents };
      complete('Creator output opened independently, physical A5, ordered content and banner per sheet');

      const tab = await target.newPage();
      tab.setDefaultTimeout(10000);
      const targetNetwork = observe(tab, editor, staticPaths.editor);
      await tab.goto(editor.href);
      await tab.locator('#disclaimerCheckbox').uncheck();
      await loadEditor(tab, original.bytes, original.name, original.sheets.length);
      await tab.locator('#zoomSelect').selectOption('fit-width');
      await expect(tab.locator('#pdfCanvas')).toHaveAttribute('data-page', '1');
      const unchanged = await saveDownload(tab, '#exportBtn', join(directory, '02-editor-unmodified.pdf'));
      assert.equal(unchanged.sha256, original.sha256, 'opening then saving must preserve original bytes');
      complete('native Creator download imported and exported byte-for-byte by Editor');

      const selectedPage = original.sheets.length > 2 ? 2 : original.sheets.length;
      entry.editedPage = selectedPage;
      await choosePage(tab, selectedPage);
      const rotate = (c + e) % 2 === 0;
      if (rotate) {
        const canvas = tab.locator('#pdfCanvas');
        const before = await canvas.boundingBox();
        await tab.getByRole('button', { name: 'Seite drehen' }).click();
        await expect.poll(async () => (await canvas.boundingBox()).width / (await canvas.boundingBox()).height)
          .toBeCloseTo(before.height / before.width, 1);
        await expect(canvas).toHaveAttribute('data-page', String(selectedPage));
      }

      const marker = 'Annotation-' + id;
      await placeNote(tab, marker);
      const outputPath = join(directory, '03-editor-annotated.pdf');
      const edited = await saveDownload(tab, '#exportBtn', outputPath);
      const editedSheets = await docInfo(edited.bytes);
      assert.equal(editedSheets.length, original.sheets.length);
      assert.notEqual(edited.sha256, original.sha256);
      assert.equal(editedSheets[selectedPage - 1].rotate, rotate ? 90 : 0);
      assert.ok(pageText(outputPath, selectedPage).includes(marker), 'selected-page PDF text missing');
      const painted = raster(outputPath, selectedPage);
      assert.ok(purplePixels(painted) > 5, 'Poppler must render the applied text color');
      const unchangedRaster = [];
      for (let i = 1; i <= original.sheets.length; i++) {
        if (i === selectedPage) continue;
        assert.deepEqual(editedSheets[i - 1], original.sheets[i - 1]);
        assert.equal(pageText(outputPath, i), pageText(originalPath, i));
        const before = hash(raster(originalPath, i)), after = hash(raster(outputPath, i));
        assert.equal(after, before, 'untouched raster p' + i);
        unchangedRaster.push({ page: i, sha256: after });
      }
      entry.edit = { sha256: edited.sha256, size: edited.size, name: edited.name,
        rotated: rotate, purplePixels: purplePixels(painted), untouchedPageRasters: unchangedRaster };
      complete('selected page annotation, expected PDF color and rotation, unchanged rasters on every other page');

      const repeat = await saveDownload(tab, '#exportBtn', join(directory, '04-editor-repeat.pdf'));
      assert.equal(repeat.sha256, edited.sha256, 'repeat export changed bytes');
      await tab.locator('#undoBtn').click();
      await expect(tab.locator('#undoBtn')).toBeDisabled();
      const undone = await saveDownload(tab, '#exportBtn', join(directory, '05-editor-undone.pdf'));
      const undoPage = pageText(join(directory, '05-editor-undone.pdf'), selectedPage);
      assert.ok(!undoPage.includes(marker), 'undo did not remove note');
      assert.equal((await docInfo(undone.bytes))[selectedPage - 1].rotate, rotate ? 90 : 0);
      if (!rotate) assert.equal(undone.sha256, original.sha256);
      complete('repeated output is byte-stable and undo preserves independent page rotation');

      await loadEditor(tab, edited.bytes, 'Reopened ' + edited.name.replace(/\.pdf$/, '.PDF'), editedSheets.length);
      const reopened = await saveDownload(tab, '#exportBtn', join(directory, '06-editor-reopened.pdf'));
      assert.equal(reopened.sha256, edited.sha256, 'round-trip after reopening');
      await expect(tab.locator('#undoBtn')).toBeDisabled();
      entry.reopenedSha256 = reopened.sha256;
      complete('exported PDF reopened with upper-case extension and round-tripped with an empty undo stack');

      entry.requests = { creator: sourceNetwork(), editor: targetNetwork() };
      complete('no uncaught JS errors or observed document data / external network requests');
      entry.status = 'passed';
    } catch (error) {
      entry.status = 'failed';
      entry.error = error?.stack ?? String(error);
      for (const [i, page] of [...source.pages(), ...(target === source ? [] : target.pages())].entries()) {
        await page.screenshot({ path: join(directory, 'failure-' + i + '.png'), timeout: 5000 }).catch(() => {});
      }
    } finally {
      await source.close();
      if (target !== source) await target.close();
      report.cases.push(entry);
      await writeFile(join(output, 'interop-results.json'), JSON.stringify(report, null, 2) + '\n');
      console.log(label, entry.status, entry.checkpoints.length, entry.error?.split('\n')[0] ?? '');
    }
  }
} finally {
  for (const b of Object.values(browsers)) await b.close();
}
if (report.cases.some(entry => entry.status !== 'passed')) process.exitCode = 1;
