import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { PDFDocument, PDFName } from 'pdf-lib';
import { parse as yaml } from 'yaml';

const bin = fileURLToPath(new URL('../bin/pdf-engine.mjs', import.meta.url));
const execute = promisify(execFile);
const cli = (...args) => execute(process.execPath, [bin, ...args]);
const json = async (...args) => JSON.parse((await cli(...args)).stdout);
const testTemplate = { name: 'Receipt', filename: '{{customer}}',
    fields: [{ id: 'customer', label: 'Customer', type: 'text', required: true }],
    layout: { header: ['Receipt'], body: ['{{customer}}'], footer: [] } };
const testValues = { fields: { customer: 'Sample customer' } };

async function temporary(t) {
    const directory = await mkdtemp(join(tmpdir(), 'pdf-engine-cli-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    return name => join(directory, name);
}

test('CLI validates, generates, inspects and edits with portable YAML/JSON inputs', async t => {
    const file = await temporary(t);
    await writeFile(file('template.json'), JSON.stringify(testTemplate));
    await writeFile(file('values.yml'), 'fields:\n  customer: Sample customer\n');
    const inputs = ['--template', file('template.json'), '--values', file('values.yml')];
    const valid = await json('validate', ...inputs);
    assert.equal(valid.valid, true);
    assert.equal(valid.filename, 'Sample customer.pdf');
    assert.equal((await readdir(file(''))).length, 2);
    const pdf = file('receipt.pdf');
    const pos = await json('generate', ...inputs, '--output', pdf);
    assert.equal(pos.output, pdf);
    assert.equal(pos.byteLength, valid.byteLength);
    const bytes = await readFile(pdf);
    assert.equal(bytes.length, pos.byteLength);
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    const source = await json('inspect', pdf);
    assert.equal(source.pages, 1);
    assert.equal(source.signed, false);
    await writeFile(file('plan.yaml'), '- type: rotate\n  page: 1\n  degrees: 90\n');
    await writeFile(file('config.json'), '{"schemaVersion":1,"editor":{},"disclaimer":{"text":"Sample banner","enabled":false}}');
    const output = file('edited.pdf');
    const changed = await json('edit', pdf, output, '--operations', file('plan.yaml'), '--config', file('config.json'));
    assert.equal(changed.operations, 1);
    assert.equal(changed.signaturesRemoved, false);
    const result = await json('inspect', output);
    assert.equal(result.pageSizes[0].rotation, 90);
    assert.equal(result.pageSizes[0].widthPoints, source.pageSizes[0].heightPoints);
    assert.deepEqual(await readFile(pdf), bytes);
    const noEdits = file('unaltered.pdf');
    await json('edit', pdf, noEdits, '--disclaimer', 'off');
    assert.deepEqual(await readFile(noEdits), bytes);
});

test('CLI exposes examples and schemas, rejects bad inputs and protects existing destinations', async t => {
    const file = await temporary(t);
    assert.match((await cli('--version')).stdout, /^\d+\.\d+\.\d+\n$/);
    assert.match((await cli('--help')).stdout, /pdf-engine mcp/);
    const example = yaml((await cli('example')).stdout);
    assert.equal(example.name, (await json('example', 'template', '--format', 'json')).name);
    assert.equal((await json('schema')).type, 'object');
    assert.equal((await json('schema', 'editor')).properties.editor.type, 'object');
    assert.equal((await json('example', 'editor', '--format', 'json')).editor.text.enabled, true);
    await assert.rejects(cli('does-not-exist'), error => error.code === 2 && !error.stdout && /Unknown command/.test(error.stderr));
    await assert.rejects(cli('generate'), error => error.code === 2 && !error.stdout);
    await writeFile(file('bad.json'), '{"name":"Missing layout"}');
    await assert.rejects(cli('generate', '--template', file('bad.json'), '--output', file('bad.pdf')),
        error => error.code === 1 && !error.stdout && /layout/i.test(error.stderr));
    assert.deepEqual(await readdir(file('')), ['bad.json']);
    const output = file('new.pdf');
    const raced = await Promise.allSettled([cli('generate', '--output', output), cli('generate', '--output', output)]);
    assert.equal(raced.filter(item => item.status === 'fulfilled').length, 1);
    assert.match(raced.find(item => item.status === 'rejected').reason.stderr, /already exists/i);
    assert.deepEqual((await readdir(file(''))).sort(), ['bad.json', 'new.pdf']);
    const bytes = await readFile(output);
    await assert.rejects(cli('edit', output, output, '--disclaimer', 'off'), /already exists/i);
    assert.deepEqual(await readFile(output), bytes);
    const config = file('duplicate-settings.json');
    await writeFile(config, '{"schemaVersion":1,"disclaimer":{"text":"Notice"},"editor":{},"ed\\u0069tor":{}}');
    const plan = file('duplicate-plan.json');
    await writeFile(plan, '[{"type":"rotate","page":2,"page":1,"degrees":90}]');
    const edited = file('edited.pdf');
    for (const [option, path] of [['--config', config], ['--operations', plan]]) {
        await assert.rejects(cli('edit', output, edited, option, path, '--disclaimer', 'off'), /Duplicate JSON key/);
        await assert.rejects(readFile(edited), { code: 'ENOENT' });
    }
    const yaml11 = file('yaml11-plan.yaml');
    await writeFile(yaml11, '%YAML 1.1\n---\n- {type: rectangle, from: [0.2_5, 0.4], to: [0:00.5, 0.8]}\n');
    assert.equal((await json('edit', output, edited, '--operations', yaml11, '--disclaimer', 'off')).operations, 1);
});

test('signed input remains intact and an edited copy requires explicit signature consent', async t => {
    const file = await temporary(t);
    const doc = await PDFDocument.create();
    doc.addPage([300, 240]);
    const cert = doc.context.register(doc.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] }));
    doc.catalog.set(PDFName.of('Perms'), doc.context.obj({ DocMDP: cert }));
    const original = Buffer.from(await doc.save());
    const input = file('signed.pdf');
    await writeFile(input, original);
    assert.equal((await json('inspect', input)).signed, true);
    await json('edit', input, file('signed-copy.pdf'), '--disclaimer', 'off');
    assert.deepEqual(await readFile(file('signed-copy.pdf')), original);
    const unsigned = file('unsigned.pdf');
    await assert.rejects(cli('edit', input, unsigned, '--disclaimer', 'on'), /signature/i);
    await assert.rejects(readFile(unsigned), { code: 'ENOENT' });
    assert.equal((await json('edit', input, unsigned, '--disclaimer', 'on', '--allow-remove-signatures')).signaturesRemoved, true);
    assert.equal((await json('inspect', unsigned)).signed, false);
    assert.deepEqual(await readFile(input), original);
});

test('standard MCP client discovers and calls tools, cancels work and receives structured errors', async t => {
    const file = await temporary(t);
    const transport = new StdioClientTransport({ command: process.execPath, args: [bin, 'mcp'], stderr: 'pipe' });
    const client = new Client({ name: 'independent-test-client', version: '1.0.0' });
    t.after(() => client.close());
    await client.connect(transport);
    const list = (await client.listTools()).tools;
    assert.deepEqual(list.map(tool => tool.name).sort(), ['pdf_edit', 'pdf_example', 'pdf_generate', 'pdf_inspect', 'pdf_schema', 'pdf_validate']);
    assert.ok(list.every(tool => tool.inputSchema.type === 'object' && tool.outputSchema.type === 'object'));
    assert.match(JSON.stringify(list.find(tool => tool.name === 'pdf_edit').inputSchema), /"rotation"|"rotate"/);
    const call = (name, args, options) => client.callTool({ name, arguments: args }, undefined, options);
    const aborted = new AbortController();
    const revoked = file('cancelled.pdf');
    const pending = call('pdf_generate', { output: revoked }, { signal: aborted.signal });
    setTimeout(() => aborted.abort(), 20);
    await assert.rejects(pending);
    const example = (await call('pdf_example', { format: 'json' })).structuredContent;
    assert.ok(JSON.parse(example.text).layout.body.length);
    assert.ok((await call('pdf_schema', {})).structuredContent.properties.layout);
    await assert.rejects(readFile(revoked), { code: 'ENOENT' });
    const validated = await call('pdf_validate', { template: testTemplate, values: testValues });
    assert.equal(validated.structuredContent.valid, true);
    const pdf = file('mcp.pdf');
    const generated = await call('pdf_generate', { output: pdf, template: testTemplate, values: testValues });
    assert.equal(generated.structuredContent.output, pdf);
    assert.equal(generated.structuredContent.byteLength, (await readFile(pdf)).length);
    assert.equal((await call('pdf_inspect', { input: pdf })).structuredContent.pages, 1);
    const args = { input: pdf, output: file('mcp-rotated.pdf'), operations: [{ type: 'rotate', degrees: 90 }], disclaimer: 'off' };
    const edited = await call('pdf_edit', args);
    assert.equal(edited.structuredContent.operations, 1);
    const failed = await call('pdf_edit', args);
    assert.equal(failed.isError, true);
    assert.match(failed.content[0].text, /already exists/);
    const ambiguous = await call('pdf_validate', { values: {}, valuesPath: file('values.yaml') });
    assert.equal(ambiguous.isError, true);
    assert.match(ambiguous.content[0].text, /either values or valuesPath/);
    const delivery = file('mcp-delivery.pdf');
    const withDelivery = await call('pdf_generate', {
        output: delivery,
        values: { deliveryNote: { number: 'LS-MCP-1', date: '2026-12-11', remark: 'Abstellgenehmigung' } }
    });
    assert.equal(withDelivery.structuredContent.output, delivery);
    assert.equal((await call('pdf_inspect', { input: delivery })).structuredContent.pages, 2);
    const credit = file('mcp-credit.pdf');
    const withCredit = await call('pdf_generate', {
        output: credit,
        values: {
            fields: { invNumber: 'GS-MCP-1', invDate: '2026-12-10' },
            rows: [{ desc: 'Gutschrift', qty: '2', unit: 'Stk', price: '-50.00', vat: '20' }],
            totals: { subtotal: '-95.00', tax: '-19.00', total: '-114.00' }
        }
    });
    assert.equal(withCredit.structuredContent.output, credit);
    assert.equal((await call('pdf_inspect', { input: credit })).structuredContent.pages, 1);
    const badTotals = await call('pdf_validate', { values: { totals: { subtotal: '12.345' } } });
    assert.equal(badTotals.isError, true);
    assert.match(badTotals.content[0].text, /Invalid manual total/);
    const noCurrency = file('mcp-no-currency.pdf');
    const withNoCurrency = await call('pdf_generate', {
        output: noCurrency,
        values: { fields: { invNumber: 'GS-NC-MCP', invDate: '2026-12-10' }, currency: '' }
    });
    assert.equal(withNoCurrency.structuredContent.output, noCurrency);
    const badCurrency = await call('pdf_validate', { values: { currency: 'JPY' } });
    assert.equal(badCurrency.isError, true);
    assert.match(badCurrency.content[0].text, /two decimal places/);
});

test('file inputs reject special files promptly and preserve regular-file aliases', {
    skip: process.platform === 'win32' && 'POSIX named pipes'
}, async t => {
    const file = await temporary(t);
    const pdf = file('input.pdf');
    await json('generate', '--output', pdf);
    await symlink(pdf, file('alias.pdf'));
    assert.equal((await json('inspect', file('alias.pdf'))).pages, 1);
    const pipe = file('waiting.json');
    await execute('mkfifo', [pipe]);
    for (const args of [
        ['inspect', pipe], ['edit', pdf, file('edited.pdf'), '--operations', pipe],
        ['edit', pdf, file('edited.pdf'), '--config', pipe],
        ['validate', '--template', pipe], ['validate', '--values', pipe]
    ]) {
        await assert.rejects(execute(process.execPath, [bin, ...args], { timeout: 5000, killSignal: 'SIGKILL' }),
            error => error.code === 1 && /regular file/i.test(error.stderr));
    }
    await assert.rejects(readFile(file('edited.pdf')), { code: 'ENOENT' });
});

test('rejects oversized regular PDF inputs before editing', async t => {
    const file = await temporary(t);
    await writeFile(file('oversized.pdf'), '');
    await truncate(file('oversized.pdf'), 50 * 1024 ** 2 + 1);
    await assert.rejects(cli('edit', file('oversized.pdf'), file('edited.pdf')), /50 MiB/);
    await assert.rejects(readFile(file('edited.pdf')), { code: 'ENOENT' });
});

test('a PDF task that exceeds the time limit stops with a clear error', async () => {
    const error = await execute(process.execPath, [bin, 'validate'], { env: { ...process.env, PDF_ENGINE_TASK_TIMEOUT_MS: '1' } })
        .then(() => undefined, failure => failure);
    assert.ok(error, 'the command fails');
    assert.match(error.stderr, /exceeded 0\.001 seconds/);
});
