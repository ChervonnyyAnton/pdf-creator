import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creatorFonts } from '../src/assets.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const vendor = resolve(root, 'node_modules');
const pdfjs = join(vendor, 'pdfjs-dist');
const template = await readFile(join(root, 'web/index.html'), 'utf8');
const css = await readFile(join(root, 'web/style.css'), 'utf8');
const [regular, bold] = creatorFonts();
const workerSource = await readFile(join(pdfjs, 'legacy/build/pdf.worker.min.mjs'), 'utf8');
const resources = {};
for (const [kind, directory] of [['cMapUrl', 'cmaps'], ['standardFontDataUrl', 'standard_fonts'], ['wasmUrl', 'wasm']]) {
    const source = join(pdfjs, directory);
    for (const filename of (await readdir(source)).sort()) {
        if (/^(LICENSE|COPYING)/i.test(filename)) continue;
        resources[kind + '/' + filename] = (await readFile(join(source, filename))).toString('base64');
    }
}

const virtual = {
    'fonts': 'const regular = ' + JSON.stringify(regular) + '; const bold = ' + JSON.stringify(bold) +
        ';export const creatorFonts = () => [regular, bold];' +
        'export const editorFontBytes = () => Uint8Array.from(atob(regular), character => character.charCodeAt(0));'
};
function portableAssets() {
    const setup = `
        import { WorkerMessageHandler } from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
        let workerUrl;
        export function initializeWorker(options) {
            if (location.protocol === 'file:') {
                globalThis.pdfjsWorker = { WorkerMessageHandler };
                return;
            }
            workerUrl ||= URL.createObjectURL(new Blob([${JSON.stringify(workerSource)}], { type: 'text/javascript' }));
            options.workerSrc = workerUrl;
        }
    `;
    const preview = setup + 'export const resources = ' + JSON.stringify(resources) + ';';
    return {
        name: 'portable-pdf-assets',
        setup(builder) {
            builder.onResolve({ filter: /^pdf-engine:preview$/ }, () => ({ path: 'preview', namespace: 'embedded' }));
            builder.onResolve({ filter: /^\.\/assets\.mjs$/ }, () => ({ path: 'fonts', namespace: 'embedded' }));
            builder.onLoad({ filter: /.*/, namespace: 'embedded' }, args => ({ contents: args.path === 'preview' ? preview : virtual[args.path], loader: 'js', resolveDir: root }));
        }
    };
}

function escapeHtml(text) {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const pdfResourceNotices = [];
for (const directory of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    const source = join(pdfjs, directory);
    for (const filename of (await readdir(source)).sort()) {
        if (/^(LICENSE|COPYING)/i.test(filename)) {
            pdfResourceNotices.push(directory + '/' + filename + '\n' + await readFile(join(source, filename), 'utf8'));
        }
    }
}

const directNotices = [
    ['jsPDF', 'jspdf/LICENSE'], ['jsPDF-AutoTable', 'jspdf-autotable/LICENSE.txt'],
    ['PDF.js', 'pdfjs-dist/LICENSE'], ['DejaVu Fonts', 'dejavu-fonts-ttf/LICENSE'],
    ['pdf-lib', 'pdf-lib/LICENSE.md'],
    ['YAML', 'yaml/LICENSE'], ['noble-hashes', '@noble/hashes/LICENSE'],
    ['schemasafe', '@exodus/schemasafe/LICENSE'], ['bidi-js', 'bidi-js/LICENSE.txt'],
    ['Culori', 'culori/LICENSE']
];

async function thirdPartyNotices() {
    const notices = [];
    for (const [name, path] of directNotices) {
        try {
            notices.push(name + '\n' + await readFile(join(vendor, path), 'utf8'));
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
            const dependency = join(vendor, dirname(path));
            const license = (await readdir(dependency)).find(file => /^(LICENSE|COPYING)(\.|$)/i.test(file));
            if (!license) throw error;
            notices.push(name + '\n' + await readFile(join(dependency, license), 'utf8'));
        }
    }
    const fontkit = await readFile(join(root, 'third-party/LICENSE-fontkit'), 'utf8');
    const unicode = await readFile(join(root, 'third-party/LICENSE-Unicode'), 'utf8');
    return [...notices, 'fontkit\n' + fontkit, 'Unicode CLDR\n' + unicode, ...pdfResourceNotices].join('\n\n');
}

const targets = process.argv[2] ? [process.argv[2]] : ['offline', 'hosted'];
if (targets.some(target => !['offline', 'hosted'].includes(target))) throw new Error('Build target must be offline or hosted.');
const script = await build({
    entryPoints: [join(root, 'web/main.mjs')],
    bundle: true,
    write: false,
    minify: true,
    legalComments: 'eof',
    format: 'esm',
    target: ['es2022'],
    logLevel: 'silent',
    plugins: [portableAssets()]
});
const policy = `default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; worker-src blob:; connect-src 'self'; base-uri 'none'; form-action 'none'`;
const headers = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">\n<style>' + css + '</style>';
const javascript = script.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const notices = '<details class="third-party"><summary>Third-party notices</summary><pre>' +
    escapeHtml(await thirdPartyNotices()) + '</pre></details>';
const replaceOnce = (text, from, to) => {
    if (text.split(from).length !== 2) throw new Error('web/index.html: expected one ' + from);
    return text.replace(from, () => to);
};
const html = replaceOnce(replaceOnce(template, '<link rel="stylesheet" href="./style.css">', headers),
    '<script type="module" src="./app.mjs"></script>', notices + '\n<script type="module">' + javascript + '</script>');
for (const target of targets) {
    const output = resolve(root, 'dist', target, 'index.html');
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, html);
    process.stdout.write(relative(root, output) + '\n');
}
