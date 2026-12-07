import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

const output = '.pages/pdf-creator';
const assets = [
  ['yaml/dist', 'yaml/browser/dist'],
  ['LICENSE-YAML', 'yaml/LICENSE'],
  ['pdf.min.mjs', 'pdfjs-dist/legacy/build/pdf.min.mjs'],
  ['pdf.worker.min.mjs', 'pdfjs-dist/legacy/build/pdf.worker.min.mjs'],
  ['LICENSE-PDF.js', 'pdfjs-dist/LICENSE'],
  ['DejaVuSans.ttf', 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf'],
  ['LICENSE-DejaVu', 'dejavu-fonts-ttf/LICENSE'],
  ['jspdf.umd.min.js', 'jspdf/dist/jspdf.umd.min.js'],
  ['jspdf.plugin.autotable.min.js', 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js'],
  ['LICENSE-AutoTable', 'jspdf-autotable/LICENSE.txt'],
  ['LICENSE-jsPDF', 'jspdf/LICENSE'],
  ['DejaVuSans-Bold.ttf', 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'],
  ['pdf-lib.min.js', 'pdf-lib/dist/pdf-lib.min.js'],
  ['LICENSE-pdf-lib', 'pdf-lib/LICENSE.md'],
  ['fontkit.umd.min.js', '@pdf-lib/fontkit/dist/fontkit.umd.min.js'],
];

await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, 'assets'), { recursive: true });
for (const file of ['index.html', '.nojekyll', 'config.yaml', 'config.json', 'config-schema.json', 'llms.txt']) {
  await cp(file, path.join(output, file));
}
for (const [name, source] of assets) {
  await cp(path.join('node_modules', source), path.join(output, 'assets', name), { recursive: true });
}
// The fontkit package ships its MIT license only in its documentation.
await cp('LICENSE-fontkit', path.join(output, 'assets', 'LICENSE-fontkit'));

// Single-file build: the same page with every script and asset embedded, for use offline from disk.
{
  const { build } = await import('esbuild-wasm');
  const { readFile, writeFile } = await import('node:fs/promises');
  const read = file => readFile(path.join(output, file));
  const base64 = async file => (await read(file)).toString('base64');
  const inline = code => code.replace(/<\/(script)/gi, '<\\/$1');
  const moduleUrl = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  const [yaml] = (await build({
    entryPoints: [path.join(output, 'assets/yaml/dist/index.js')], bundle: true, format: 'esm', minify: true, write: false, legalComments: 'none',
  })).outputFiles;
  const imports = {
    './assets/yaml/dist/index.js': moduleUrl(yaml.text),
    './assets/pdf.min.mjs': moduleUrl(await read('assets/pdf.min.mjs')),
  };
  const embeddedAssets = {};
  for (const file of ['pdf.worker.min.mjs', 'DejaVuSans.ttf', 'DejaVuSans-Bold.ttf']) embeddedAssets[file] = await base64('assets/' + file);
  const shim = `(() => {
    const assets = ${JSON.stringify(embeddedAssets)};
    const base = new URL('./assets/', location.href).href;
    const fetchFromNetwork = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href).href;
      if (!url.startsWith(base)) return fetchFromNetwork(input, init);
      const data = assets[url.slice(base.length)];
      if (data === undefined) return Promise.resolve(new Response(null, { status: 404 }));
      return Promise.resolve(new Response(Uint8Array.from(atob(data), character => character.charCodeAt(0))));
    };
  })();`;
  const notices = [];
  for (const file of ['LICENSE-AutoTable', 'LICENSE-DejaVu', 'LICENSE-fontkit', 'LICENSE-jsPDF', 'LICENSE-PDF.js', 'LICENSE-pdf-lib', 'LICENSE-YAML']) {
    notices.push(file.slice('LICENSE-'.length) + '\n' + (await read('assets/' + file)).toString());
  }
  const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  let html = (await read('index.html')).toString();
  const replaceOnce = (from, to) => {
    if (html.split(from).length !== 2) throw new Error('index.html: expected one ' + from);
    html = html.replace(from, () => to);
  };
  for (const script of ['jspdf.umd.min.js', 'jspdf.plugin.autotable.min.js', 'pdf-lib.min.js', 'fontkit.umd.min.js']) {
    replaceOnce(`<script src="./assets/${script}"></script>`, '<script>' + inline((await read('assets/' + script)).toString()) + '</script>');
  }
  replaceOnce('<link rel="help" href="./llms.txt">', '<script>' + inline(shim) + '</script>\n<script type="importmap">' + inline(JSON.stringify({ imports })) + '</script>');
  for (const file of ['config.yaml', 'config.json']) {
    const type = file.endsWith('.json') ? 'application/json' : 'application/yaml';
    replaceOnce(`href="./${file}" download`, `href="data:${type};base64,${await base64(file)}" download="${file}"`);
  }
  const end = html.lastIndexOf('</body>');
  html = html.slice(0, end) + '<details class="notices"><summary>Third-party notices</summary><pre>' + escape(notices.join('\n\n')) + '</pre></details>\n' + html.slice(end);
  await writeFile(path.join(output, 'pdf-creator.html'), html);
}
