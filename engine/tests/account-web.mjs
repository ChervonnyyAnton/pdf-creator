import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));

test('packaged hosted GUI uses explicit account actions and the standalone build excludes the adapter', { timeout: 90000 }, async () => {
    const dir = await mkdtemp(join(tmpdir(), 'catalog-web-'));
    const key = 'sb_publishable_test_only';
    let browser;
    try {
        await mkdir(join(dir, 'scripts'));
        await cp(join(root, 'scripts/build.mjs'), join(dir, 'scripts/build.mjs'));
        for (const path of ['package.json', 'node_modules', 'src', 'web', 'third-party']) {
            await symlink(join(root, path), join(dir, path));
        }
        await run(process.execPath, ['scripts/build.mjs'], { cwd: dir, env: {
            ...process.env, PDF_ENGINE_SUPABASE_URL: 'https://catalog.example', PDF_ENGINE_SUPABASE_PUBLISHABLE_KEY: key
        } });
        const hosted = await readFile(join(dir, 'dist/hosted/index.html'), 'utf8');
        const offline = await readFile(join(dir, 'dist/offline/index.html'), 'utf8');
        assert.ok(hosted.includes(key));
        for (const marker of [key, 'https://catalog.example', '/auth/v1/otp', '/rest/v1/saved_templates', 'Email sign-in code']) {
            assert.equal(offline.includes(marker), false, marker);
        }
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
        const page = await browser.newPage();
        const calls = [];
        const docs = new Map();
        await page.route('https://catalog.example/**', async route => {
            const req = route.request();
            const path = new URL(req.url());
            const method = req.method();
            const body = req.postDataJSON();
            const headers = { 'Access-Control-Allow-Origin': 'https://app.example', 'Access-Control-Allow-Headers': '*',
                'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Content-Type': 'application/json' };
            if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
            calls.push({ path: path.pathname, body });
            let data;
            if (path.pathname === '/auth/v1/otp') data = {};
            else if (path.pathname === '/auth/v1/verify') data = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600 };
            else if (path.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers });
            else if (path.pathname === '/rest/v1/rpc/save_template') {
                docs.set('one', body.template_config);
                data = 'one';
            } else if (method === 'DELETE') {
                docs.delete('one');
                return route.fulfill({ status: 204, headers });
            } else if (path.searchParams.get('select') === 'config') {
                data = [{ config: docs.get('one') }];
            } else data = [...docs.entries()].map(([id, config]) => ({ id, name: config.name }));
            await route.fulfill({ status: 200, headers, body: JSON.stringify(data) });
        });
        await page.route('https://app.example/**', route => route.fulfill({ contentType: 'text/html', body: hosted }));
        await page.goto('https://app.example/');
        await page.getByLabel('Invoice number', { exact: true }).fill('PRIVATE-LIVE-DRAFT');
        await page.getByText('Private templates', { exact: true }).click();
        assert.equal(calls.length, 0);
        await page.getByLabel('Email', { exact: true }).fill('account@example.test');
        await page.getByRole('button', { name: 'Email sign-in code' }).click();
        await page.getByLabel('Email code').fill('01234567');
        await page.getByRole('button', { name: 'Verify code' }).click();
        await page.getByRole('button', { name: 'Save current template' }).click();
        const load = page.getByRole('button', { name: 'Load Austrian invoice' });
        await load.waitFor();
        assert.equal(docs.size, 1);
        assert.equal(JSON.stringify(calls).includes('PRIVATE-LIVE-DRAFT'), false);
        assert.equal(docs.get('one').name, 'Austrian invoice');
        await load.click();
        await page.locator('#account [data-status]').getByText('Loaded Austrian invoice.', { exact: true }).waitFor();
        page.once('dialog', dialog => dialog.accept());
        await page.getByRole('button', { name: 'Delete Austrian invoice' }).click();
        await page.locator('#account [data-status]').getByText('0 of 5 templates saved.', { exact: true }).waitFor();
        assert.equal(docs.size, 0);
        await page.getByRole('button', { name: 'Sign out' }).click();
        await page.getByText('Signed out.', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
    } finally {
        await browser?.close();
        await rm(dir, { recursive: true, force: true });
    }
});
