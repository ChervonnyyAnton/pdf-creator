import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createCatalogHandler } from '../api/catalog.mjs';
import { createAccountCatalog } from '../web/account.mjs';

const endpoint = new URL('https://app.example/api/catalog');
const template = { name: 'Blank report', layout: { header: [], body: ['Example'], footer: [] } };
const signedIn = { access_token: 'access-one', refresh_token: 'refresh-one', expires_in: 3600 };

function fixture(answers) {
    const calls = [];
    const catalog = createAccountCatalog({ endpoint, fetch: async (target, options) => {
        assert.equal(target, endpoint);
        const { method, headers, body, credentials, redirect, cache } = options;
        calls.push({ method, headers, body: JSON.parse(body) });
        assert.equal(credentials, 'omit');
        assert.equal(redirect, 'error');
        assert.equal(cache, 'no-store');
        assert.equal(headers.apikey, undefined);
        assert.equal(method, 'POST');
        assert.ok(answers.length, 'Unexpected network request');
        const [status, response] = answers.shift();
        return new Response(response === undefined ? null : JSON.stringify(response), { status });
    } });
    return { calls, catalog };
}

test('hosted account sends only explicit template operations to the same-origin backend', async () => {
    const { catalog, calls } = fixture([[200, {}], [200, signedIn], [200, 'id-1'], [200, [{ id: 'id-1', name: template.name }]],
        [200, [{ config: template }]], [204], [204]]);
    assert.equal(calls.length, 0);
    await assert.rejects(catalog.list(), /Sign in/);
    await catalog.requestCode('a@example.test');
    await catalog.signIn('a@example.test', '12345678');
    assert.equal(catalog.signedIn, true);
    await assert.rejects(catalog.save({ ...template, values: { recipient: 'private' } }));
    assert.equal(calls.length, 2);
    assert.equal(await catalog.save(template), 'id-1');
    assert.deepEqual(await catalog.list(), [{ id: 'id-1', name: template.name }]);
    assert.deepEqual(await catalog.load('id-1'), { ...template, schemaVersion: 1 });
    await catalog.remove('id-1');
    await catalog.signOut();
    await assert.rejects(catalog.load('id-1'), /Sign in/);
    assert.equal(catalog.signedIn, false);
    assert.deepEqual(calls.map(call => call.body.action),
        ['requestCode', 'signIn', 'save', 'list', 'load', 'remove', 'signOut']);
    assert.deepEqual(calls[0].body, { action: 'requestCode', email: 'a@example.test' });
    assert.deepEqual(calls[1].body, { action: 'signIn', email: 'a@example.test', token: '12345678' });
    assert.deepEqual(calls[2].body, { action: 'save', template_config: { ...template, schemaVersion: 1 } });
    for (const call of calls.slice(2)) assert.equal(call.headers.Authorization, 'Bearer access-one');
});

test('near-expiry concurrent requests share one token refresh and rejected refresh clears the session', async () => {
    const soon = { ...signedIn, expires_in: 1 };
    const { catalog, calls } = fixture([[200, soon], [200, { ...signedIn, access_token: 'access-two' }], [200, []], [200, []]]);
    await catalog.signIn('a@example.test', '12345678');
    await Promise.all([catalog.list(), catalog.list()]);
    assert.equal(calls.filter(call => call.body.action === 'refresh').length, 1);
    assert.ok(calls.slice(2).every(call => call.headers.Authorization === 'Bearer access-two'));
    const expired = fixture([[200, soon], [400, { msg: 'Expired refresh token' }]]).catalog;
    await expired.signIn('a@example.test', '12345678');
    await assert.rejects(expired.list(), /Expired refresh token/);
    assert.equal(expired.signedIn, false);
    const emptyError = fixture([[200, soon], [401, null]]).catalog;
    await emptyError.signIn('a@example.test', '12345678');
    await assert.rejects(emptyError.list(), /Account request failed \(401\)/);
    assert.equal(emptyError.signedIn, false);
    for (const expires_in of [-1, 0, 'Infinity', true, [3600]]) {
        const invalid = fixture([[200, { ...signedIn, expires_in }]]).catalog;
        await assert.rejects(invalid.signIn('a@example.test', '12345678'), /incomplete session/);
        assert.equal(invalid.signedIn, false);
    }
    for (const access_token of [' ', 'broken\naccess', 'access\n', 'access two']) {
        const invalid = fixture([[200, { ...signedIn, access_token }]]).catalog;
        await assert.rejects(invalid.signIn('a@example.test', '12345678'), /incomplete session/);
        assert.equal(invalid.signedIn, false);
    }
});

test('account errors preserve useful recovery paths', async () => {
    const { catalog } = fixture([[200, signedIn], [400, { message: 'Your catalog holds five templates.' }],
        [200, []], [500, { message: 'Logout unavailable' }]]);
    await catalog.signIn('a@example.test', '12345678');
    await assert.rejects(catalog.save(template), /five templates/);
    await assert.rejects(catalog.load('missing-id'), /no longer/);
    await assert.rejects(catalog.signOut(), /Logout unavailable/);
    assert.equal(catalog.signedIn, false);
});

test('catalog BFF rejects unsupported actions and inputs before contacting the provider', async () => {
    let forwarded = 0;
    const handler = createCatalogHandler({
        env: {
            PDF_ENGINE_SUPABASE_URL: 'https://catalog.example',
            PDF_ENGINE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test'
        },
        fetch: async () => { forwarded++; return Response.json([]); }
    });
    const server = createServer((req, res) => {
        if (req.url === '/disabled') return createCatalogHandler({ env: {} })(req, res);
        return handler(req, res);
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = 'http://127.0.0.1:' + server.address().port;
    const send = (payload, headers) => fetch(address, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(payload)
    });
    try {
        const probe = await fetch(address);
        assert.deepEqual(await probe.json(), { catalog: 1 });
        assert.equal(probe.headers.get('Cache-Control'), 'no-store');
        assert.equal((await fetch(address + '/disabled')).status, 404);
        assert.equal((await send({ action: 'list' })).status, 401);
        assert.equal((await send({ action: 'list' }, { 'Sec-Fetch-Site': 'same-site' })).status, 403);
        assert.equal((await send({ action: 'proxy', path: '/other' })).status, 400);
        assert.equal((await send({ action: 'load', id: 'template&owner_id=other' })).status, 400);
        assert.equal((await send({ action: 'save', template_config: { ...template, values: { recipient: 'private' } } })).status, 400);
        assert.equal((await send({ action: 'save', template_config: 'x'.repeat(512 * 1024) })).status, 413);
        assert.equal((await fetch(address, { method: 'POST', body: 'not JSON' })).status, 415);
        assert.equal(forwarded, 0);
    } finally { await new Promise(resolve => server.close(resolve)); }
});
