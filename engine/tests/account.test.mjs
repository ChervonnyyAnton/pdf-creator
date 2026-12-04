import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountCatalog } from '../web/account.mjs';

const settings = { url: 'https://catalog.example', publishableKey: 'sb_publishable_test' };
const template = { name: 'Blank report', layout: { header: [], body: ['Example'], footer: [] } };
const signedIn = { access_token: 'access-one', refresh_token: 'refresh-one', expires_in: 3600 };

function fixture(answers, overrides = {}) {
    const calls = [];
    const catalog = createAccountCatalog({ ...settings, ...overrides, fetch: async (target, options) => {
        assert.equal(target.origin, 'https://catalog.example');
        const { method, headers, body, credentials, redirect, cache } = options;
        calls.push({ path: target.pathname + target.search, method, headers, body: body && JSON.parse(body) });
        assert.equal(credentials, 'omit');
        assert.equal(redirect, 'error');
        assert.equal(cache, 'no-store');
        assert.equal(headers.apikey, settings.publishableKey);
        assert.ok(answers.length, 'Unexpected network request');
        const [status, response] = answers.shift();
        return new Response(response == null ? null : JSON.stringify(response), { status });
    } });
    return { calls, catalog };
}

test('hosted account sends only explicit template operations to its project origin', async () => {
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
    assert.deepEqual(calls.map(call => call.path), [
        '/auth/v1/otp', '/auth/v1/verify', '/rest/v1/rpc/save_template',
        '/rest/v1/saved_templates?select=id,name&order=name.asc,id.asc',
        '/rest/v1/saved_templates?id=eq.id-1&select=config', '/rest/v1/saved_templates?id=eq.id-1', '/auth/v1/logout?scope=local'
    ]);
    assert.deepEqual(calls[0].body, { email: 'a@example.test', create_user: true });
    assert.deepEqual(calls[1].body, { type: 'email', email: 'a@example.test', token: '12345678' });
    assert.deepEqual(calls[2].body, { template_config: { ...template, schemaVersion: 1 } });
    for (const call of calls.slice(2)) assert.equal(call.headers.Authorization, 'Bearer access-one');
});

test('near-expiry concurrent requests share one token refresh and rejected refresh clears the session', async () => {
    const soon = { ...signedIn, expires_in: 1 };
    const { catalog, calls } = fixture([[200, soon], [200, { ...signedIn, access_token: 'access-two' }], [200, []], [200, []]]);
    await catalog.signIn('a@example.test', '12345678');
    await Promise.all([catalog.list(), catalog.list()]);
    assert.equal(calls.filter(call => call.path.includes('grant_type=refresh_token')).length, 1);
    assert.ok(calls.slice(2).every(call => call.headers.Authorization === 'Bearer access-two'));
    const expired = fixture([[200, soon], [400, { msg: 'Expired refresh token' }]]).catalog;
    await expired.signIn('a@example.test', '12345678');
    await assert.rejects(expired.list(), /Expired refresh token/);
    assert.equal(expired.signedIn, false);
});

test('account errors preserve useful recovery paths and refuse private credentials', async () => {
    for (const options of [{ url: 'http://example.test' }, { url: 'https://a:b@example.test' },
        { url: 'https://example.test/path' }, { publishableKey: 'sb_secret_do_not_use' }]) {
        assert.throws(() => createAccountCatalog({ ...settings, ...options }), /public publishable key/);
    }
    const { catalog } = fixture([[200, signedIn], [400, { message: 'Your catalog holds five templates.' }],
        [200, []], [500, { message: 'Logout unavailable' }]]);
    await catalog.signIn('a@example.test', '12345678');
    await assert.rejects(catalog.save(template), /five templates/);
    await assert.rejects(catalog.load('missing-id'), /no longer/);
    await assert.rejects(catalog.signOut(), /Logout unavailable/);
    assert.equal(catalog.signedIn, false);
});
