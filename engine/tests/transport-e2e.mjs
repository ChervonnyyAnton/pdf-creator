import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium, firefox, webkit } from 'playwright';

const workspace = new URL('../', import.meta.url);
const local = relative => fileURLToPath(new URL(relative, workspace));
const entry = process.env.PDF_E2E_CLI ?? local('bin/pdf-engine.mjs');
const artifact = process.env.PDF_E2E_HTML ? pathToFileURL(process.env.PDF_E2E_HTML) : new URL('dist/offline/index.html', workspace);
const directory = process.env.PDF_E2E_OUTPUT ?? await mkdtemp(join(tmpdir(), 'pdf-engine-transport-'));
await mkdir(directory, { recursive: true });

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cli = (...args) => JSON.parse(execFileSync(process.execPath, [entry, ...args], { encoding: 'utf8' }));
const absolute = filename => join(directory, filename);
const templatePath = local('agent/certificate.yaml');
const valuesPath = local('agent/values.json');
const values = JSON.parse(await readFile(valuesPath, 'utf8'));
const plan = [
    { type: 'text', page: 1, at: [0.2, 0.6], text: 'Approved at the registrar', size: 12, font: 'times', color: '#155724' },
    { type: 'rectangle', page: 1, from: [0.1, 0.48], to: [0.35, 0.56], color: '#155724', fillColor: '#c2efd1' },
    { type: 'ellipse', page: 1, from: [0.6, 0.73], to: [0.85, 0.85], color: '#90254a', fillColor: '#ffc0d9' },
    { type: 'rotate', page: 1, degrees: 90 },
];

const rgb = hex => [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
const center = ({ from, to }) => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];

function assertColor(actual, expected) {
    assert.ok(actual.every((channel, index) => Math.abs(channel - expected[index]) <= 1),
        `Expected color ${expected.join(', ')}, received ${actual.join(', ')}`);
}

function verifyExportedFills(path) {
    const image = execFileSync('pdftoppm', ['-r', '72', '-singlefile', path], { maxBuffer: 8 * 1024 * 1024 });
    const header = /^P6\n(\d+) (\d+)\n255\n/.exec(image.subarray(0, 100).toString('ascii'));
    assert.ok(header);
    const width = Number(header[1]), height = Number(header[2]);
    for (const shape of plan.slice(1, 3)) {
        const [x, y] = center(shape);
        const offset = header[0].length + 3 * (width * Math.floor(x * height) + Math.floor((1 - y) * width));
        assertColor([...image.subarray(offset, offset + 3)], rgb(shape.fillColor));
    }
}

async function download(page) {
    const incoming = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const file = await incoming;
    return readFile(await file.path());
}

async function runBrowser(type, generated, edited) {
    const browser = await type.launch();
    try {
        const page = await browser.newPage({ offline: true });
        const network = [];
        const errors = [];
        page.on('request', request => { if (/^https?:/i.test(request.url())) network.push(request.url()); });
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(artifact.href);
        await page.locator('#template-file').setInputFiles(templatePath);
        await page.getByLabel('Name', { exact: true }).fill(values.fields.person);
        await page.getByLabel('Course', { exact: true }).selectOption(values.fields.course);
        await page.getByLabel('Date', { exact: true }).fill(values.fields.date);
        await page.getByLabel('Show date', { exact: true }).check();
        const fromGui = await download(page);
        assert.equal(hash(fromGui), hash(generated), 'generated PDF');
        await writeFile(absolute(type.name() + '-certificate.pdf'), fromGui);
        await page.getByRole('link', { name: 'Edit', exact: true }).click();
        await page.locator('#source-file').setInputFiles(absolute('cli-certificate.pdf'));
        await page.locator('#canvas-wrap').waitFor();
        await page.locator('#disclaimer').selectOption('off');
        await page.getByText('Enter position by percentage', { exact: true }).click();
        const first = plan[0];
        await page.locator('#edit-tool').selectOption('text');
        await page.locator('#edit-text').fill(first.text);
        await page.locator('#edit-font').selectOption(first.font);
        await page.locator('#edit-size').selectOption(String(first.size));
        await page.locator('#edit-color').fill(first.color);
        await page.locator('#position-x').fill('20');
        await page.locator('#position-y').fill('60');
        await page.getByRole('button', { name: 'Add at this position' }).click();
        await page.getByText('1 staged change', { exact: true }).waitFor();
        const fill = page.getByLabel('Fill shape', { exact: true });
        assert.equal(await fill.isVisible(), false);
        for (const [index, shape] of plan.slice(1, 3).entries()) {
            await page.locator('#edit-tool').selectOption(shape.type);
            await page.locator('#edit-color').fill(shape.color);
            if (index === 0) assert.equal(await fill.isChecked(), false);
            await fill.check();
            await page.getByLabel('Fill color', { exact: true }).fill(shape.fillColor);
            for (const [id, value] of [
                ['position-x', shape.from[0]], ['position-y', shape.from[1]],
                ['position-end-x', shape.to[0]], ['position-end-y', shape.to[1]],
            ]) await page.locator('#' + id).fill(String(Math.round(value * 100)));
            await page.getByRole('button', { name: 'Add at this position' }).click();
            await page.getByText(`${index + 2} staged changes`, { exact: true }).waitFor();
            const sampled = await page.locator('#page-canvas').evaluate((canvas, [x, y]) =>
                [...canvas.getContext('2d').getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data].slice(0, 3),
            center(shape));
            assertColor(sampled, rgb(shape.fillColor));
        }
        if (type.name() === 'chromium') {
            const width = await page.locator('#page-canvas').evaluate(canvas => canvas.clientWidth);
            await page.locator('#zoom').selectOption('0.5');
            await page.waitForFunction(previous =>
                document.querySelector('#page-canvas').clientWidth < previous &&
                !document.querySelector('#rotate').disabled, width);
            await page.screenshot({ path: absolute('filled-shapes-preview.png') });
        }
        await page.locator('#edit-tool').selectOption('arrow');
        assert.equal(await fill.isVisible(), false);
        await page.getByRole('button', { name: 'Rotate 90°' }).click();
        await page.getByText('4 staged changes', { exact: true }).waitFor();
        const editedGui = await download(page);
        assert.equal(hash(editedGui), hash(edited), 'edited PDF');
        await writeFile(absolute(type.name() + '-approved.pdf'), editedGui);
        assert.deepEqual(network, []);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

test('certificate round trip yields identical generated and edited bytes in three browsers, CLI and MCP', { timeout: 120_000 }, async () => {
    const generated = absolute('cli-certificate.pdf');
    const edited = absolute('cli-approved.pdf');
    const planFile = absolute('approval.json');
    await writeFile(planFile, JSON.stringify(plan));
    assert.equal(cli('generate', '--template', templatePath, '--values', valuesPath, '--output', generated).filename, 'Attendance-Ada Example.pdf');
    cli('edit', generated, edited, '--operations', planFile, '--disclaimer', 'off');
    verifyExportedFills(edited);
    const [generatedBytes, editedBytes] = await Promise.all([readFile(generated), readFile(edited)]);
    const client = new Client({ name: 'local-transport-e2e', version: '1' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry, 'mcp'], stderr: 'inherit' }));
    try {
        const output = absolute('mcp-certificate.pdf');
        const approval = absolute('mcp-approved.pdf');
        const result = await client.callTool({ name: 'pdf_generate', arguments: { templatePath, values, output } });
        assert.ok(!result.isError, JSON.stringify(result.content));
        assert.equal(hash(await readFile(output)), hash(generatedBytes));
        const edit = await client.callTool({ name: 'pdf_edit', arguments: { input: output, operations: plan, disclaimer: 'off', output: approval } });
        assert.ok(!edit.isError, JSON.stringify(edit.content));
        assert.equal(hash(await readFile(approval)), hash(editedBytes));
        const fromMcp = cli('inspect', approval);
        const fromCli = cli('inspect', edited);
        assert.deepEqual(fromMcp, { ...fromCli, input: approval });
        assert.equal(fromCli.pageSizes[0].rotation, 90);
    } finally {
        await client.close();
    }
    for (const browser of [chromium, firefox, webkit]) await runBrowser(browser, generatedBytes, editedBytes);
    await writeFile(absolute('sha256.json'), JSON.stringify({ generated: hash(generatedBytes), edited: hash(editedBytes) }, null, 2) + '\n');
});
