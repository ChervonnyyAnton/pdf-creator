#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { createDocument } from './create.mjs';
import { readSiteFile } from './site.mjs';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const usage = `PDF Creator ${version}

  pdf-creator create --output file.pdf [--template template.yaml] [--values values.yaml] [--json]
  pdf-creator validate [--template template.yaml] [--values values.yaml] [--json]
  pdf-creator example [--format yaml|json]
  pdf-creator schema
  pdf-creator install-browser [--with-deps]
  pdf-creator mcp

Templates and values can be YAML or JSON. Omit the template to use the starter
Austrian invoice. Run install-browser once to install the bundled-version
Chromium, or set CHROMIUM_PATH to an existing Chromium executable.`;

const documentOptions = { template: { type: 'string' }, values: { type: 'string' }, json: { type: 'boolean' } };
const commands = {
    create: { ...documentOptions, output: { type: 'string' } },
    validate: documentOptions,
    example: { format: { type: 'string', default: 'yaml' } },
    schema: {},
    'install-browser': { 'with-deps': { type: 'boolean' } },
    mcp: {}
};

async function main() {
    const [command, ...args] = process.argv.slice(2);
    if (!command || command === '--help' || command === '-h' || command === 'help') {
        console.log(usage);
        return;
    }
    if (command === '--version' || command === '-v') {
        console.log(version);
        return;
    }
    if (!Object.hasOwn(commands, command)) throw new Error('Unknown command. Run pdf-creator --help.');

    const { values } = parseArgs({ args, options: { ...commands[command], help: { type: 'boolean', short: 'h' } } });
    if (values.help) {
        console.log(usage);
        return;
    }

    switch (command) {
        case 'create':
        case 'validate': {
            if (command === 'create' && !values.output) throw new Error('Supply a new PDF file path with --output.');
            const output = await createDocument({
                templatePath: values.template,
                valuesPath: values.values,
                outputPath: values.output
            });
            if (values.json) console.log(JSON.stringify(output));
            else console.log(output.outputPath ?? ('Valid PDF: ' + output.filename));
            break;
        }
        case 'example':
            if (!['yaml', 'json'].includes(values.format)) throw new Error('Use --format yaml or --format json.');
            process.stdout.write(await readSiteFile('config.' + values.format));
            break;
        case 'schema':
            process.stdout.write(await readSiteFile('config-schema.json'));
            break;
        case 'install-browser': {
            const require = createRequire(import.meta.url);
            const cli = join(dirname(require.resolve('playwright/package.json')), 'cli.js');
            const browserArgs = ['install', '--only-shell', 'chromium'];
            if (values['with-deps']) browserArgs.push('--with-deps');
            const result = spawnSync(process.execPath, [cli, ...browserArgs], { stdio: 'inherit' });
            if (result.error) throw result.error;
            if (result.status !== 0) process.exitCode = result.status ?? 1;
            break;
        }
        case 'mcp': {
            const { serveMcp } = await import('./mcp.mjs');
            await serveMcp(version);
            break;
        }
    }
}

try {
    await main();
} catch (error) {
    console.error('pdf-creator: ' + error.message);
    process.exitCode = 1;
}
