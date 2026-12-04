import { templateSchema, validateTemplate } from '../src/templates.mjs';

const catalogLimit = 5;

function templateConfig(source) {
    const config = validateTemplate(source);
    if (Object.keys(config).some(key => !Object.hasOwn(templateSchema.properties, key))) {
        throw new Error('Save only a template configuration using the documented template keys.');
    }
    return config;
}

/** Hosted-only client. Tokens live in this tab's memory and requests follow explicit account actions. */
export function createAccountCatalog({ url, publishableKey, fetch: request = globalThis.fetch }) {
    const project = new URL(url);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(project.hostname);
    if ((project.protocol !== 'https:' && !(local && project.protocol === 'http:')) ||
        project.username || project.password || project.pathname !== '/' || project.search || project.hash ||
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
        throw new Error('Configure a Supabase project URL and its public publishable key.');
    }
    let session;
    let pendingRefresh;

    async function send(path, { method = 'GET', body, token } = {}) {
        const headers = { apikey: publishableKey };
        if (token) headers.Authorization = 'Bearer ' + token;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const response = await request(new URL(path, project.origin), {
            method, headers, body: JSON.stringify(body), credentials: 'omit',
            cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'
        });
        if (!response.ok) {
            const detail = await response.json().catch(() => ({}));
            const error = new Error(detail.msg || detail.message || detail.error_description || 'Account request failed (' + response.status + ').');
            error.status = response.status;
            throw error;
        }
        const text = await response.text();
        return text ? JSON.parse(text) : null;
    }

    function acceptSession(data) {
        if (!data?.access_token || !data.refresh_token || !Number(data.expires_in)) {
            throw new Error('The sign-in service returned an incomplete session.');
        }
        session = {
            access: data.access_token, refresh: data.refresh_token,
            expires: Date.now() + Number(data.expires_in) * 1000
        };
    }

    async function accessToken() {
        const previous = session;
        if (!previous) throw new Error('Sign in to use your private templates.');
        if (previous.expires > Date.now() + 30000) return previous.access;
        pendingRefresh ??= send('/auth/v1/token?grant_type=refresh_token', {
            method: 'POST', body: { refresh_token: previous.refresh }
        }).then(data => {
            if (session !== previous) throw new Error('Sign in again to continue.');
            acceptSession(data);
            return session.access;
        }).catch(error => {
            if (session === previous && [400, 401, 403].includes(error.status)) session = undefined;
            throw error;
        }).finally(() => { pendingRefresh = undefined; });
        return pendingRefresh;
    }

    const record = id => '/rest/v1/saved_templates?' + new URLSearchParams({ id: 'eq.' + id });
    return {
        get signedIn() { return Boolean(session); },
        requestCode(email) {
            return send('/auth/v1/otp', { method: 'POST', body: { email, create_user: true } });
        },
        async signIn(email, token) {
            acceptSession(await send('/auth/v1/verify', { method: 'POST', body: { type: 'email', email, token } }));
        },
        async signOut() {
            if (!session) return;
            try {
                const token = await accessToken();
                await send('/auth/v1/logout?scope=local', { method: 'POST', token });
            } finally { session = undefined; }
        },
        async list() {
            return send('/rest/v1/saved_templates?select=id,name&order=name.asc,id.asc', { token: await accessToken() });
        },
        async save(source) {
            const config = templateConfig(source);
            return send('/rest/v1/rpc/save_template', {
                method: 'POST', token: await accessToken(), body: { template_config: config }
            });
        },
        async load(id) {
            const rows = await send(record(id) + '&select=config', { token: await accessToken() });
            if (!rows.length) throw new Error('That template is no longer in your catalog.');
            return templateConfig(rows[0].config);
        },
        async remove(id) {
            await send(record(id), { method: 'DELETE', token: await accessToken() });
        }
    };
}

export function mountAccountCatalog({ container, getTemplate, loadTemplate }, connection) {
    const catalog = createAccountCatalog(connection);
    container.hidden = false;
    container.innerHTML = `
      <details><summary>Private templates</summary>
        <form data-login>
          <label>Email <input data-email type="email" required autocomplete="email"></label>
          <button type="submit">Email sign-in code</button>
        </form>
        <form data-verify hidden>
          <label>Email code <input data-code inputmode="numeric" required autocomplete="one-time-code"></label>
          <button type="submit">Verify code</button>
          <button type="button" data-back>Change email</button>
        </form>
        <div data-library hidden>
          <p>Save up to five template configurations, including their defaults. Saving the same name replaces that copy.</p>
          <button type="button" data-save>Save current template</button>
          <button type="button" data-refresh>Refresh private templates</button>
          <ul data-list></ul>
          <button type="button" data-signout>Sign out</button>
        </div>
        <p data-status role="status" aria-live="polite"></p>
      </details>`;
    const el = key => container.querySelector('[data-' + key + ']');
    const status = el('status');
    let waitingForCode = false;
    let recipient;
    let busy = false;

    function sync() {
        el('login').hidden = catalog.signedIn || waitingForCode;
        el('verify').hidden = catalog.signedIn || !waitingForCode;
        el('library').hidden = !catalog.signedIn;
        for (const control of container.querySelectorAll('input, button')) control.disabled = busy;
    }

    function action(control, event, task) {
        control.addEventListener(event, async e => {
            e.preventDefault();
            if (busy) return;
            busy = true;
            sync();
            try { status.textContent = await task(); }
            catch (error) { status.textContent = error.message; }
            finally {
                busy = false;
                if (!catalog.signedIn) el('list').replaceChildren();
                sync();
            }
        });
    }

    async function refresh() {
        const rows = await catalog.list();
        const list = el('list');
        list.replaceChildren();
        for (const row of rows) {
            const item = document.createElement('li');
            item.append(document.createTextNode(row.name + ' '));
            for (const label of ['Load', 'Delete']) {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = label;
                button.setAttribute('aria-label', label + ' ' + row.name);
                item.append(button);
                action(button, 'click', async () => {
                    if (label === 'Load') {
                        await loadTemplate(await catalog.load(row.id));
                        return 'Loaded ' + row.name + '.';
                    }
                    if (!window.confirm('Delete the saved template “' + row.name + '”?')) return 'Deletion canceled.';
                    await catalog.remove(row.id);
                    return refresh();
                });
            }
            list.append(item);
        }
        return rows.length + ' of ' + catalogLimit + ' templates saved.';
    }

    action(el('login'), 'submit', async () => {
        recipient = el('email').value.trim();
        await catalog.requestCode(recipient);
        waitingForCode = true;
        return 'Check your email for a sign-in code.';
    });
    action(el('verify'), 'submit', async () => {
        await catalog.signIn(recipient, el('code').value.trim());
        el('code').value = '';
        waitingForCode = false;
        return refresh();
    });
    action(el('back'), 'click', () => {
        el('code').value = '';
        waitingForCode = false;
        return 'Enter your email address.';
    });
    action(el('save'), 'click', async () => {
        await catalog.save(await getTemplate());
        return 'Template saved. ' + await refresh();
    });
    action(el('refresh'), 'click', refresh);
    action(el('signout'), 'click', async () => {
        el('email').value = '';
        await catalog.signOut();
        return 'Signed out.';
    });
    sync();
}
