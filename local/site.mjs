import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const mount = '/pdf-creator/';
const siteDirectory = new URL('../.pages/pdf-creator/', import.meta.url);
const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.yaml': 'application/yaml; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.ttf': 'font/ttf'
};

export async function readSiteFile(name) {
    try {
        return await readFile(new URL(name, siteDirectory), 'utf8');
    } catch (error) {
        if (error.code === 'ENOENT') throw new Error('The browser bundle is missing. Run npm run build in a source checkout, or reinstall the release package.', { cause: error });
        throw error;
    }
}

function insideDirectory(root, candidate) {
    const path = relative(root, candidate);
    return path && path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
}

async function serveAsset(root, request, response) {
    try {
        if (!['GET', 'HEAD'].includes(request.method)) {
            response.writeHead(405, { Allow: 'GET, HEAD' }).end();
            return;
        }
        const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
        if (!pathname.startsWith(mount)) {
            response.writeHead(404).end();
            return;
        }
        const file = resolve(root, pathname.slice(mount.length) || 'index.html');
        if (!insideDirectory(root, file)) {
            response.writeHead(404).end();
            return;
        }
        const physicalFile = await realpath(file);
        if (!insideDirectory(root, physicalFile) || !(await stat(physicalFile)).isFile()) {
            response.writeHead(404).end();
            return;
        }
        const bytes = await readFile(physicalFile);
        response.writeHead(200, {
            'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
            'Content-Length': bytes.length,
            'X-Content-Type-Options': 'nosniff'
        }).end(request.method === 'HEAD' ? undefined : bytes);
    } catch {
        response.writeHead(404).end();
    }
}

export async function withLocalPage(callback, signal) {
    const directory = fileURLToPath(siteDirectory);
    await readSiteFile('index.html');
    const root = await realpath(directory);
    const server = createServer((request, response) => void serveAsset(root, request, response));
    let browser;
    try {
        signal?.throwIfAborted();
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const origin = 'http://127.0.0.1:' + server.address().port;
        try {
            browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
        } catch (error) {
            if (error.message.includes("Executable doesn't exist")) {
                throw new Error('Install Chromium first with pdf-creator install-browser.', { cause: error });
            }
            throw error;
        }
        const stopBrowser = () => void browser.close().catch(() => undefined);
        signal?.addEventListener('abort', stopBrowser, { once: true });
        try {
            signal?.throwIfAborted();
            const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
            await context.route('**/*', route =>
                new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient')
            );
            const page = await context.newPage();
            page.setDefaultTimeout(30_000);
            await page.goto(origin + mount);
            return await callback(page);
        } finally {
            signal?.removeEventListener('abort', stopBrowser);
        }
    } finally {
        try {
            if (browser) await browser.close();
        } finally {
            if (server.listening) await new Promise(resolve => server.close(resolve));
        }
    }
}
