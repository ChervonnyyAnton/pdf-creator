import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { editPdf, generatePdf, inspectPdf, parseTemplate, parseValues } from '../src/index.mjs';
import { starterTemplate } from '../src/templates.mjs';


const fixture = (name, version = 'v2.1.0') => fileURLToPath(new URL(`./fixtures/${version}/${name}`, import.meta.url));
const read = name => readFile(fixture(name));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function poppler(command, args) {
    return execFileSync(command, args, { maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

async function temporaryPdf(t, bytes) {
    const directory = await mkdtemp(join(tmpdir(), 'pdf-engine-parity-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const output = join(directory, 'actual.pdf');
    await writeFile(output, bytes);
    return output;
}

function pageStructure(path) {
    const bbox = poppler('pdftotext', ['-bbox', path, '-']).toString();
    return Array.from(bbox.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g), page => ({
        width: Number(page[1]), height: Number(page[2]),
        words: Array.from(page[3].matchAll(/<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">([^<]+)<\/word>/g),
            match => ({ text: match[5], box: match.slice(1, 5).map(Number) }))
    }));
}

function comparePages(reference, actual, pageCount, { edited = false } = {}) {
    const expected = pageStructure(reference);
    const observed = pageStructure(actual);
    assert.equal(expected.length, pageCount);
    assert.equal(observed.length, pageCount);
    assert.equal(poppler('pdfinfo', ['-url', actual]).toString(), poppler('pdfinfo', ['-url', reference]).toString(), 'link annotations');
    assert.equal(poppler('pdftotext', ['-layout', actual, '-']).toString(), poppler('pdftotext', ['-layout', reference, '-']).toString(), 'text and reading order');
    for (const [index, page] of expected.entries()) {
        const other = observed[index];
        assert.ok(page.words.length > 0);
        assert.deepEqual([other.width, other.height], [page.width, page.height]);
        assert.deepEqual(other.words.map(word => word.text), page.words.map(word => word.text));
        for (const [i, word] of page.words.entries()) {
            for (const [axis, bound] of word.box.entries()) {
                assert.ok(Math.abs(other.words[i].box[axis] - bound) <= (edited ? 0.01 : 0), `page ${index + 1}, ${word.text}, coordinate ${axis}`);
            }
        }
        const raster = file => poppler('pdftoppm', ['-r', '72', '-f', String(index + 1), '-singlefile', file]);
        const before = raster(reference);
        const after = raster(actual);
        if (!edited) {
            assert.equal(sha256(after), sha256(before), `page ${index + 1} raster`);
            continue;
        }
        // 2.1 used a browser canvas for normalized positions. Its subpixel rounding can
        // change antialiasing at shape edges. Compare every channel of every pixel.
        assert.equal(after.length, before.length);
        let changed = 0;
        let maxDifference = 0;
        for (let i = 0; i < before.length; i++) {
            const difference = Math.abs(before[i] - after[i]);
            if (difference) changed++;
            maxDifference = Math.max(maxDifference, difference);
        }
        assert.ok(changed <= 200 && maxDifference <= 32, `page ${index + 1} raster: ${changed} changed components, max difference ${maxDifference}`);
    }
}

for (const [name, pdf, count, filename] of [
    ['the Austrian invoice', 'invoice', 1, 'LOCAL-CLI-001.pdf'],
    ['a custom multipage dispatch sheet', 'dispatch', 2, 'Dispatch-West.pdf']
]) {
    test(`generate ${name} with reference text, geometry, links and pixels`, async t => {
        const template = pdf === 'dispatch' ? parseTemplate((await read('dispatch.yaml')).toString(), 'yaml') : starterTemplate;
        const values = parseValues((await read(`${pdf}-values.yaml`)).toString(), 'yaml');
        t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 4) });
        const output = await generatePdf({ template, values });
        t.mock.timers.setTime(Date.UTC(2027, 0, 7));
        assert.equal(output.filename, filename);
        const fromJson = parseValues(JSON.stringify(values), 'json');
        const repeated = await generatePdf({ template, values: fromJson });
        assert.equal(sha256(repeated.bytes), sha256(output.bytes), 'fixed input produces identical bytes from JSON and YAML');
        // The 3.0 starter invoice changed its layout; its reference comes from the 3.0 browser app through the
        // local CLI, and the engine must reproduce it byte for byte.
        if (pdf === 'invoice') assert.equal(sha256(output.bytes), sha256(await readFile(fixture('invoice.pdf', 'v3.0.0'))));
        comparePages(fixture(`${pdf}.pdf`, pdf === 'invoice' ? 'v3.0.0' : 'v2.1.0'), await temporaryPdf(t, output.bytes), count);
    });
}

test('generate the Austrian invoice with Lieferschein with reference text, geometry, links and pixels', async t => {
    const values = parseValues((await readFile(fixture('delivery-note-values.yaml', 'v3.3.0'))).toString(), 'yaml');
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 4) });
    const output = await generatePdf({ template: starterTemplate, values });
    t.mock.timers.setTime(Date.UTC(2027, 0, 7));
    assert.equal(sha256(output.bytes), sha256(await readFile(fixture('delivery-note.pdf', 'v3.3.0'))));
    comparePages(fixture('delivery-note.pdf', 'v3.3.0'), await temporaryPdf(t, output.bytes), 2);
});

test('generate the Austrian credit note with negative prices and manual totals matching reference text, geometry, links and pixels', async t => {
    const values = parseValues((await readFile(fixture('values.yaml', 'credit-note'))).toString(), 'yaml');
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 4) });
    const output = await generatePdf({ template: starterTemplate, values });
    t.mock.timers.setTime(Date.UTC(2027, 0, 7));
    assert.equal(sha256(output.bytes), sha256(await readFile(fixture('credit-note.pdf', 'credit-note'))));
    comparePages(fixture('credit-note.pdf', 'credit-note'), await temporaryPdf(t, output.bytes), 1);
});

test('generate the Austrian credit note without currency matching reference text, geometry, links and pixels', async t => {
    const values = parseValues((await readFile(fixture('no-currency-values.yaml', 'credit-note'))).toString(), 'yaml');
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 4) });
    const output = await generatePdf({ template: starterTemplate, values });
    t.mock.timers.setTime(Date.UTC(2027, 0, 7));
    assert.equal(sha256(output.bytes), sha256(await readFile(fixture('no-currency.pdf', 'credit-note'))));
    comparePages(fixture('no-currency.pdf', 'credit-note'), await temporaryPdf(t, output.bytes), 1);
});

test('seven edit operations match the 2.1.0 composite on the same source PDF', async t => {
    const input = await read('invoice.pdf');
    const operations = JSON.parse(await read('editor-plan.json'));
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 4) });
    const output = await editPdf({ input, operations, disclaimer: 'off' });
    t.mock.timers.setTime(Date.UTC(2027, 0, 7));
    assert.equal(output.operations, operations.length);
    assert.deepEqual(await inspectPdf(output.bytes), await inspectPdf(await read('edited.pdf')));
    assert.equal((await inspectPdf(output.bytes)).pageSizes[0].rotation, 90);
    const repeated = await editPdf({ input, operations, disclaimer: 'off' });
    assert.equal(sha256(repeated.bytes), sha256(output.bytes), 'repeated edit is deterministic');
    comparePages(fixture('edited.pdf'), await temporaryPdf(t, output.bytes), 1, { edited: true });
});

test('editing without changes returns the exact 2.1.0 source bytes', async () => {
    const input = await read('invoice.pdf');
    const { bytes } = await editPdf({ input, operations: [], disclaimer: 'off' });
    assert.equal(sha256(bytes), sha256(input));
});

test('an opaque stamp that draws a nested PDF Form blocks hidden text as in 2.1.0', async () => {
    const input = await read('form-stamp.pdf');
    const operations = JSON.parse(await read('covered-text.json'));
    await assert.rejects(() => editPdf({ input, operations, disclaimer: 'off' }), /covered by an existing PDF annotation/i);
});

test('stamp graphics states preserve the 2.1.0 placement decisions', async t => {
    const operations = JSON.parse(await read('covered-text.json'));
    for (const mode of ['normal', 'faded', 'multiply']) {
        const source = `stamp-${mode}.pdf`;
        const input = await read(source);
        const edit = () => editPdf({ input, operations, disclaimer: 'off' });
        if (mode === 'normal') {
            await assert.rejects(edit, /covered by an existing PDF annotation/i);
        } else {
            const { bytes } = await edit();
            const file = await temporaryPdf(t, bytes);
            const raster = path => sha256(poppler('pdftoppm', ['-r', '72', '-singlefile', path]));
            assert.notEqual(raster(file), raster(fixture(source)), `${mode} stamp leaves actual edited pixels visible`);
        }
    }
});
