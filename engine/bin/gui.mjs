import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function launchGui({ printPath }) {
    const html = new URL('../dist/offline/index.html', import.meta.url);
    const path = fileURLToPath(html);
    try { await access(html); }
    catch { throw new Error('The GUI is missing. Run npm run build -- offline from a checkout or reinstall the release package.'); }
    if (printPath) {
        console.log(path);
        return;
    }
    const [command, ...args] = {
        darwin: ['open', html.href],
        win32: ['rundll32.exe', 'url.dll,FileProtocolHandler', html.href]
    }[process.platform] ?? ['xdg-open', html.href];
    try {
        await new Promise((resolve, reject) => {
            const child = spawn(command, args, { stdio: 'ignore' });
            child.once('error', reject);
            child.once('exit', code => code === 0 ? resolve() : reject(new Error('Browser launcher failed.')));
        });
    } catch {
        throw new Error('Could not open a browser. Open this file manually: ' + path);
    }
}
