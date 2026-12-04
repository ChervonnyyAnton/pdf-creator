import { validateCatalogTemplate } from '../src/catalog-template.mjs';

const maxBodyBytes = 512 * 1024;
const authenticated = new Set(['signOut', 'list', 'save', 'load', 'remove']);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function connection(env) {
    const key = env.PDF_ENGINE_SUPABASE_PUBLISHABLE_KEY;
    if (!env.PDF_ENGINE_SUPABASE_URL && !key) return;
    const url = new URL(env.PDF_ENGINE_SUPABASE_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
        url.search || url.hash || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
        throw new Error('Invalid catalog configuration.');
    }
    return { origin: url.origin, key };
}

function required(value, maxLength) {
    if (typeof value !== 'string' || !value.trim() || value.length > maxLength) throw new Error('Invalid account input.');
    return value;
}

function operation(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid catalog request.');
    const { action, email, token, refresh_token, id } = data;
    switch (action) {
        case 'requestCode':
            return ['/auth/v1/otp', 'POST', { email: required(email, 320), create_user: true }];
        case 'signIn':
            return ['/auth/v1/verify', 'POST', { type: 'email', email: required(email, 320), token: required(token, 64) }];
        case 'refresh':
            return ['/auth/v1/token?grant_type=refresh_token', 'POST', { refresh_token: required(refresh_token, 4096) }];
        case 'signOut':
            return ['/auth/v1/logout?scope=local', 'POST'];
        case 'list':
            return ['/rest/v1/saved_templates?select=id,name&order=name.asc,id.asc', 'GET'];
        case 'save':
            return ['/rest/v1/rpc/save_template', 'POST', { template_config: validateCatalogTemplate(data.template_config) }];
        case 'load':
        case 'remove': {
            if (typeof id !== 'string' || !uuid.test(id)) throw new Error('Invalid template ID.');
            const record = '/rest/v1/saved_templates?id=eq.' + id;
            return action === 'load' ? [record + '&select=config', 'GET'] : [record, 'DELETE'];
        }
        default:
            throw new Error('Unknown catalog action.');
    }
}

async function bodyText(req) {
    // Vercel may expose a parsed request body. Plain Node supplies a stream.
    if (req.body !== undefined) return typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    let bytes = 0;
    const chunks = [];
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length;
        if (bytes > maxBodyBytes) return;
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

export function createCatalogHandler({ env = process.env, fetch: upstream = globalThis.fetch } = {}) {
    return async function catalog(req, res) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const reply = (status, data) => {
            res.statusCode = status;
            res.end(data === undefined ? undefined : JSON.stringify(data));
        };
        let settings;
        try { settings = connection(env); }
        catch { return reply(503, { message: 'The private catalog is not configured.' }); }
        if (!settings) return reply(404, { message: 'The private catalog is unavailable.' });
        if (req.method === 'GET') return reply(200, { catalog: 1 });
        if (req.method !== 'POST') {
            res.setHeader('Allow', 'GET, POST');
            return reply(405, { message: 'Use GET or POST.' });
        }
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
            return reply(415, { message: 'Send a JSON request.' });
        }
        const fetchSite = req.headers['sec-fetch-site'];
        if (fetchSite && fetchSite !== 'same-origin') return reply(403, { message: 'Use the same-origin catalog.' });
        if (Number(req.headers['content-length']) > maxBodyBytes) return reply(413, { message: 'Catalog request is too large.' });
        let data;
        let target;
        try {
            const text = await bodyText(req);
            if (text === undefined || Buffer.byteLength(text) > maxBodyBytes) {
                return reply(413, { message: 'Catalog request is too large.' });
            }
            data = JSON.parse(text);
            target = operation(data);
        } catch (error) {
            return reply(400, { message: error instanceof SyntaxError ? 'Invalid catalog JSON.' : error.message });
        }
        const headers = { apikey: settings.key };
        if (authenticated.has(data.action)) {
            const bearer = req.headers.authorization;
            if (!/^Bearer [A-Za-z0-9_.-]+$/i.test(bearer ?? '')) return reply(401, { message: 'Sign in to use your private templates.' });
            headers.Authorization = bearer;
        }
        const [path, method, body] = target;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        try {
            const response = await upstream(new URL(path, settings.origin), {
                method, headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10000)
            });
            if (response.status === 204) return reply(204);
            const text = await response.text();
            return reply(response.status, text ? JSON.parse(text) : null);
        } catch {
            return reply(502, { message: 'The private catalog could not reach its sign-in or storage service.' });
        }
    };
}

export default createCatalogHandler();
