import { validateCatalogTemplate } from '../src/catalog-template.mjs';

const catalogLimit = 5;

/** Tokens live in this tab's memory and requests follow explicit account actions. */
export function createAccountCatalog({ endpoint, fetch: request = globalThis.fetch }) {
    let session;
    let pendingRefresh;

    async function send(action, { body = {}, token } = {}) {
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = 'Bearer ' + token;
        const response = await request(endpoint, {
            method: 'POST', headers, body: JSON.stringify({ action, ...body }), credentials: 'omit',
            cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'
        });
        if (!response.ok) {
            const detail = await response.json().catch(() => ({}));
            const error = new Error(detail?.msg || detail?.message || detail?.error_description || 'Account request failed (' + response.status + ').');
            error.status = response.status;
            throw error;
        }
        const text = await response.text();
        return text ? JSON.parse(text) : null;
    }

    function acceptSession(data) {
        const expiry = data?.expires_in;
        const decimal = typeof expiry === 'string' && /^\d+(?:\.\d+)?$/.test(expiry.trim());
        const lifetime = (typeof expiry === 'number' || decimal ? Number(expiry) : NaN) * 1000;
        if (typeof data?.access_token !== 'string' || !/^[A-Za-z0-9._~+\/-]+=*$/.test(data.access_token) ||
            typeof data.refresh_token !== 'string' || !data.refresh_token.trim() ||
            !Number.isFinite(lifetime) || lifetime <= 0) {
            throw new Error('The sign-in service returned an incomplete session.');
        }
        session = {
            access: data.access_token, refresh: data.refresh_token,
            expires: Date.now() + lifetime
        };
    }

    async function accessToken() {
        const previous = session;
        if (!previous) throw new Error('Sign in to use your private templates.');
        if (previous.expires > Date.now() + 30000) return previous.access;
        pendingRefresh ??= send('refresh', {
            body: { refresh_token: previous.refresh }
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

    return {
        get signedIn() { return Boolean(session); },
        requestCode(email) {
            return send('requestCode', { body: { email } });
        },
        async signIn(email, token) {
            acceptSession(await send('signIn', { body: { email, token } }));
        },
        async signOut() {
            if (!session) return;
            try {
                const token = await accessToken();
                await send('signOut', { token });
            } finally { session = undefined; }
        },
        async list() {
            return send('list', { token: await accessToken() });
        },
        async save(source) {
            const config = validateCatalogTemplate(source);
            return send('save', {
                token: await accessToken(), body: { template_config: config }
            });
        },
        async load(id) {
            const rows = await send('load', { token: await accessToken(), body: { id } });
            if (!rows.length) throw new Error('That template is no longer in your catalog.');
            return validateCatalogTemplate(rows[0].config);
        },
        async remove(id) {
            await send('remove', { token: await accessToken(), body: { id } });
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
