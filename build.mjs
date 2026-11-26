import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

const output = '.pages/pdf-creator';
const assets = [
  ['DejaVuSans.ttf', 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf'],
  ['LICENSE-DejaVu', 'dejavu-fonts-ttf/LICENSE'],
  ['jspdf.umd.min.js', 'jspdf/dist/jspdf.umd.min.js'],
  ['jspdf.plugin.autotable.min.js', 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js'],
  ['LICENSE-AutoTable', 'jspdf-autotable/LICENSE.txt'],
  ['LICENSE-jsPDF', 'jspdf/LICENSE'],
  ['DejaVuSans-Bold.ttf', 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'],
];

await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, 'assets'), { recursive: true });
for (const file of ['index.html', '.nojekyll']) {
  await cp(file, path.join(output, file));
}
for (const [name, source] of assets) {
  await cp(path.join('node_modules', source), path.join(output, 'assets', name), { recursive: true });
}
