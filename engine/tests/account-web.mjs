import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium, firefox, webkit } from 'playwright';
import { createCatalogHandler } from '../api/catalog.mjs';

const standalone = new URL('../dist/offline/index.html', import.meta.url);
const fixture = new URL('./fixtures/v2.1.0/invoice.pdf', import.meta.url);
const key = 'sb_publishable_test_only';
const id = '00000000-0000-4000-8000-000000000001';

async function download(page) {
    await page.locator('#canvas-wrap').waitFor();
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    return readFile(await (await event).path());
}

function catalogFixture() {
    const calls = [];
    const docs = new Map();
    const handler = createCatalogHandler({
        env: { PDF_ENGINE_SUPABASE_URL: 'https://catalog.example', PDF_ENGINE_SUPABASE_PUBLISHABLE_KEY: key },
        async fetch(url, { method, headers, body }) {
            assert.equal(url.origin, 'https://catalog.example');
            assert.equal(headers.apikey, key);
            const payload = body && JSON.parse(body);
            calls.push({ path: url.pathname, method, payload });
            if (url.pathname === '/auth/v1/otp') return Response.json({});
            if (url.pathname === '/auth/v1/verify') return Response.json({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 });
            assert.equal(headers.Authorization, 'Bearer access');
            if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 });
            if (url.pathname === '/rest/v1/rpc/save_template') {
                docs.set(id, payload.template_config);
                return Response.json(id);
            }
            if (method === 'DELETE') {
                docs.delete(id);
                return new Response(null, { status: 204 });
            }
            if (url.searchParams.get('select') === 'config') return Response.json([{ config: docs.get(id) }]);
            return Response.json([...docs.entries()].map(([id, config]) => ({ id, name: config.name })));
        }
    });
    return { handler, calls, docs };
}

test('the same GUI runs from a file, static hosting, and an actual same-origin BFF', { timeout: 180_000 }, async () => {
    const html = await readFile(standalone);
    assert.deepEqual(html, await readFile(new URL('../dist/hosted/index.html', import.meta.url)));
    for (const marker of [key, 'https://catalog.example', '/auth/v1/otp', '/rest/v1/saved_templates']) {
        assert.equal(html.includes(marker), false, marker);
    }
    const source = await readFile(fixture);
    const { handler, calls, docs } = catalogFixture();
    const server = createServer((req, res) => {
        if (req.url === '/api/catalog') return handler(req, res);
        if (req.url === '/static/api/catalog') {
            res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Static host fallback</title>');
            return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = 'http://127.0.0.1:' + server.address().port;
    try {
        for (const engine of [chromium, firefox, webkit]) {
            calls.length = 0;
            const outputs = [];
            const browser = await engine.launch();
            try {
                for (const mode of ['file', 'static', 'backend', 'unreachable']) {
                    const page = await browser.newPage({ offline: mode === 'file' });
                    const network = [];
                    const errors = [];
                    page.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
                    page.on('pageerror', error => errors.push(error.message));
                    if (mode === 'unreachable') await page.route('**/api/catalog', route => route.abort());
                    await page.goto(mode === 'file' ? standalone.href : address + (mode === 'static' ? '/static/' : '/'));
                    await page.getByLabel('Invoice number', { exact: true }).fill('PRIVATE-LIVE-DRAFT');
                    const generated = await download(page);
                    const account = page.getByText('Private templates', { exact: true });
                    if (mode === 'backend') {
                        assert.equal(calls.length, 0, 'discovery and generation never access Supabase');
                        await account.click();
                        await page.getByLabel('Email', { exact: true }).fill('account@example.test');
                        await page.getByRole('button', { name: 'Email sign-in code' }).click();
                        await page.getByLabel('Email code').fill('01234567');
                        await page.getByRole('button', { name: 'Verify code' }).click();
                        await page.getByRole('button', { name: 'Save current template' }).click();
                        const load = page.getByRole('button', { name: 'Load Austrian invoice' });
                        await load.waitFor();
                        assert.equal(docs.get(id).name, 'Austrian invoice');
                        assert.equal(JSON.stringify(calls).includes('PRIVATE-LIVE-DRAFT'), false);
                        await load.click();
                        await page.locator('#account [data-status]').getByText('Loaded Austrian invoice.', { exact: true }).waitFor();
                        page.once('dialog', dialog => dialog.accept());
                        await page.getByRole('button', { name: 'Delete Austrian invoice' }).click();
                        await page.locator('#account [data-status]').getByText('0 of 5 templates saved.', { exact: true }).waitFor();
                        await page.getByRole('button', { name: 'Sign out' }).click();
                        await page.getByText('Signed out.', { exact: true }).waitFor();
                        assert.equal(docs.size, 0);
                        assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
                    } else {
                        assert.equal(await account.isVisible(), false, mode);
                    }
                    await page.getByRole('link', { name: 'Edit', exact: true }).click();
                    await page.locator('#source-file').setInputFiles({ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: source });
                    await page.locator('#disclaimer').selectOption('off');
                    await page.getByRole('button', { name: 'Rotate 90°' }).click();
                    await page.getByText('1 staged change', { exact: true }).waitFor();
                    const edited = await download(page);
                    assert.deepEqual(errors, [], mode);
                    if (mode === 'file') assert.deepEqual(network, []);
                    else assert.ok(network.every(target => new URL(target).origin === address), network);
                    outputs.push({ generated, edited });
                    await page.close();
                }
                for (const output of outputs.slice(1)) assert.deepEqual(output, outputs[0], engine.name());
            } finally { await browser.close(); }
        }
    } finally { await new Promise(resolve => server.close(resolve)); }
});
