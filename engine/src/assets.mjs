import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const regular = readFileSync(require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'));
const bold = readFileSync(require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'));

export function creatorFonts() {
    return [regular.toString('base64'), bold.toString('base64')];
}

export function editorFontBytes() {
    return Uint8Array.from(regular);
}
