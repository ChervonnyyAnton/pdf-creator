import { accountCatalog } from './app.mjs';
import { mountAccountCatalog } from './account.mjs';

async function connectCatalog() {
    if (!['http:', 'https:'].includes(location.protocol)) return;
    const endpoint = new URL('./api/catalog', location.href);
    try {
        const response = await fetch(endpoint, {
            credentials: 'omit', cache: 'no-store', redirect: 'error',
            referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(3000)
        });
        if (response.ok && response.headers.get('Content-Type')?.startsWith('application/json') &&
            (await response.json())?.catalog === 1) mountAccountCatalog(accountCatalog, { endpoint });
    } catch {
        // The local workspace is available regardless of catalog discovery.
    }
}

void connectCatalog();
