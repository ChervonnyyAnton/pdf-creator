import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const exec = promisify(execFile);
const repo = fileURLToPath(new URL('../', import.meta.url));

async function assertPdf(path) {
    const file = await readFile(path);
    assert.ok(file.length > 1000);
    assert.match(file.subarray(0, 10).toString('ascii'), /^%PDF-/);
    assert.match(file.subarray(-32).toString('ascii'), /%%EOF\s*$/);
}

test('standalone npm tarball provides an installed CLI and MCP server', { timeout: 600_000 }, async () => {
    const npm = process.env.npm_execpath;
    assert.ok(npm, 'Run this test with npm run test:package.');
    const directory = await mkdtemp(join(tmpdir(), 'pdf-creator-package-'));
    const run = (args, cwd = directory) => exec(process.execPath, args, { cwd, timeout: 240_000 });
    try {
        const { stdout } = await run([npm, 'pack', '--json', '--pack-destination', directory], repo);
        const [{ filename, files, version }] = JSON.parse(stdout);
        const packaged = new Set(files.map(file => file.path));
        for (const file of [
            'local/cli.mjs',
            '.pages/pdf-creator/index.html',
            '.pages/pdf-creator/config-schema.json',
            '.pages/pdf-creator/assets/DejaVuSans.ttf'
        ]) assert.ok(packaged.has(file), 'Missing tarball entry: ' + file);
        assert.equal(packaged.has('index.html'), false);
        assert.equal(packaged.has('.pages/pdf-creator/pdf-creator.html'), false, 'the single-file page is a release asset, not package content');
        assert.equal(packaged.has('tests/local-package.test.mjs'), false);

        await writeFile(join(directory, 'package.json'), '{"private":true}');
        await run([npm, 'install', '--ignore-scripts', '--omit=optional', '--no-audit', '--no-fund', join(directory, filename)]);
        await access(join(directory, 'node_modules', '.bin', process.platform === 'win32' ? 'pdf-creator.cmd' : 'pdf-creator'));
        const installed = join(directory, 'node_modules', 'pdf-creator-local', 'local', 'cli.mjs');
        const cli = (...args) => run([installed, ...args]);
        assert.equal((await run([npm, 'exec', '--offline', '--', 'pdf-creator', '--version'])).stdout.trim(), version);
        await cli('install-browser');

        const starter = join(directory, 'starter-invoice.pdf');
        const starterResult = JSON.parse((await cli('create', '--output', starter, '--json')).stdout);
        assert.equal(starterResult.outputPath, starter);
        assert.match(starterResult.filename, /\.pdf$/);
        await assertPdf(starter);

        const schema = JSON.parse((await cli('schema')).stdout);
        assert.ok(schema.properties.layout);
        const template = join(directory, 'certificate.yaml');
        const values = join(directory, 'certificate-values.json');
        await copyFile(join(repo, 'agent/certificate.yaml'), template);
        await copyFile(join(repo, 'agent/values.json'), values);
        assert.match((await cli('validate', '--template', template, '--values', values)).stdout, /Valid PDF/);
        const valid = JSON.parse((await cli('validate', '--template', template, '--values', values, '--json')).stdout);
        assert.equal(valid.filename, 'Attendance-Ada Example.pdf');
        assert.equal(valid.outputPath, undefined);
        const cliOutput = join(directory, 'certificate-cli.pdf');
        await cli('create', '--template', template, '--values', values, '--output', cliOutput);
        await assertPdf(cliOutput);
        const cliPdf = await readFile(cliOutput);
        await assert.rejects(cli('create', '--template', template, '--values', values, '--output', cliOutput), /Output already exists/);
        assert.deepEqual(await readFile(cliOutput), cliPdf);

        const transport = new StdioClientTransport({
            command: process.execPath,
            args: [installed, 'mcp'],
            cwd: directory,
            env: process.env
        });
        const client = new Client({ name: 'pdf-creator-package-test', version: '1.0.0' });
        try {
            await client.connect(transport);
            assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), [
                'pdf_creator_create', 'pdf_creator_example', 'pdf_creator_schema', 'pdf_creator_validate'
            ]);
            const call = (name, args = {}) => client.callTool({ name: 'pdf_creator_' + name, arguments: args });
            assert.deepEqual(JSON.parse((await call('schema')).content[0].text), schema);
            const example = await call('example', { format: 'json' });
            assert.ok(JSON.parse(example.content[0].text).layout);
            const inline = { fields: { person: 'MCP Example', course: 'yaml', date: '2026-09-10' }, toggles: { showDate: true } };
            const validated = await call('validate', { templatePath: template, values: inline });
            assert.equal(validated.isError, undefined);
            assert.match(validated.structuredContent.filename, /\.pdf$/);
            const mcpOutput = join(directory, 'certificate-mcp.pdf');
            const written = await call('create', { templatePath: template, values: inline, outputPath: mcpOutput });
            assert.equal(written.isError, undefined);
            assert.equal(written.structuredContent.outputPath, mcpOutput);
            await assertPdf(mcpOutput);
            const bad = await call('create', { templatePath: template, outputPath: join(directory, 'invalid.pdf') });
            assert.equal(bad.isError, true);
            await assert.rejects(access(join(directory, 'invalid.pdf')), { code: 'ENOENT' });
        } finally {
            await client.close();
        }
        const packageDestination = process.env.PDF_CREATOR_PACKAGE_DESTINATION;
        if (packageDestination) {
            await mkdir(packageDestination, { recursive: true });
            await copyFile(join(directory, filename), join(packageDestination, filename));
        }
    } finally {
        await rm(directory, { force: true, recursive: true, maxRetries: 3 });
    }
});
