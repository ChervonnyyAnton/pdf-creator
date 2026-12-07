import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { appName } from './coverage-source.mjs';

export const sha256 = content => createHash("sha256").update(content).digest("hex");
export const projects = ['chromium', 'firefox', 'webkit'];
export const creator = appName === 'pdf-creator';
export const releaseTitle = 'serves the exact static release and its required assets under the project path';
export const releaseUrl = `https://chervonnyyanton.github.io/${appName}/`;
export const criticalTitle = creator
  ? 'the starter is the only preloaded layout and its invoice switches control the PDF'
  : 'exports Unicode text and the enabled disclaimer, and lets users undo the text';
export const sampleName = creator ? 'sample-invoice.pdf' : 'sample-edited.pdf';
export const releaseFiles = creator ? [
  'index.html', 'pdf-creator.html', 'config.yaml', 'config.json', 'config-schema.json', 'llms.txt', 'assets/LICENSE-YAML',
  ...readdirSync('node_modules/yaml/browser/dist', { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => 'assets/yaml/dist/' + relative('node_modules/yaml/browser/dist', join(entry.parentPath, entry.name)).split(sep).join('/')),
  'assets/DejaVuSans.ttf', 'assets/DejaVuSans-Bold.ttf',
  'assets/jspdf.umd.min.js', 'assets/jspdf.plugin.autotable.min.js',
  'assets/pdf.min.mjs', 'assets/pdf.worker.min.mjs', 'assets/LICENSE-PDF.js',
  'assets/pdf-lib.min.js', 'assets/fontkit.umd.min.js',
  'assets/LICENSE-AutoTable', 'assets/LICENSE-DejaVu', 'assets/LICENSE-fontkit', 'assets/LICENSE-jsPDF', 'assets/LICENSE-pdf-lib',
] : [
  'index.html', 'editor.mjs', 'assets/DejaVuSans.ttf', 'assets/pdf-lib.min.js',
  'assets/fontkit.umd.min.js', 'assets/pdf.min.mjs', 'assets/pdf.worker.min.mjs',
  'assets/LICENSE-DejaVu', 'assets/LICENSE-PDF.js', 'assets/LICENSE-fontkit', 'assets/LICENSE-pdf-lib',
];
export const pdfjsFolders = creator ? [] : ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

export function releaseManifest() {
  const folder = `.pages/${appName}`;
  // A plain walk: recursive readdirSync with file types has dropped entries on CI.
  const walk = dir => readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : entry.isFile() ? [join(dir, entry.name)] : []);
  const files = walk(folder).map(file => relative(folder, file).split(sep).join('/')).sort();
  const mainFiles = files.filter(file => !pdfjsFolders.some(dir => file.startsWith(`assets/${dir}/`)));
  assert.deepEqual(mainFiles, [...releaseFiles, '.nojekyll'].sort());
  for (const dir of pdfjsFolders) {
    const vendor = readdirSync(`node_modules/pdfjs-dist/${dir}`).sort();
    assert(vendor.length > 0);
    assert.deepEqual(files.filter(file => file.startsWith(`assets/${dir}/`)),
      vendor.map(file => `assets/${dir}/${file}`));
  }
  return Object.fromEntries(files.map(file => [file, sha256(readFileSync(join(folder, file)))]));
}
