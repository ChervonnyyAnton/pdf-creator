#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const usage = `pdf-engine ${version}

  pdf-engine generate --output FILE.pdf [--template FILE] [--values FILE]
  pdf-engine validate [--template FILE] [--values FILE]
  pdf-engine inspect INPUT.pdf
  pdf-engine edit INPUT.pdf OUTPUT.pdf [--operations FILE] [--config FILE]
                  [--disclaimer default|on|off] [--allow-remove-signatures]
  pdf-engine schema [template|editor]
  pdf-engine example [template|editor] [--format yaml|json]
  pdf-engine gui [--path]
  pdf-engine mcp
  pdf-engine --version

Template, value, operation and settings files can be YAML or JSON.
Generate and validate use the built-in invoice when no template is supplied.
Validate builds the PDF in memory. Edit plans are ordered arrays of operations.
New PDF outputs require an existing directory and a fresh filename.
Work commands print JSON. The MCP server uses standard input and output.
The GUI opens the bundled offline HTML. Use --path to print its location.`;

const string = { type: 'string' };
const flag = { type: 'boolean' };
const documentFlags = { template: string, values: string };
const commands = {
    generate: { options: { ...documentFlags, output: string }, count: [0] },
    validate: { options: documentFlags, count: [0] },
    inspect: { count: [1] },
    edit: { options: { operations: string, config: string, disclaimer: string, 'allow-remove-signatures': flag }, count: [2] },
    schema: { count: [0, 1] }, example: { options: { format: string }, count: [0, 1] },
    gui: { options: { path: flag }, count: [0] }, mcp: { count: [0] }
};

function argumentsFor(command, args) {
    if (!Object.hasOwn(commands, command)) throw new Error('Unknown command: ' + command);
    const { options, count } = commands[command];
    const { positionals, values } = parseArgs({
        args, allowPositionals: true, options: { ...options, help: { type: 'boolean', short: 'h' } }
    });
    if (values.help) return;
    if (!count.includes(positionals.length)) throw new Error('Incorrect number of arguments for ' + command);
    const [first, second] = positionals;
    switch (command) {
        case 'generate':
        case 'validate':
            if (command === 'generate' && !values.output) throw new Error('Supply --output FILE.pdf');
            return { output: values.output, templatePath: values.template, valuesPath: values.values };
        case 'inspect': return { input: first };
        case 'edit':
            if (values.disclaimer !== undefined && !['default', 'on', 'off'].includes(values.disclaimer)) throw new Error('Use --disclaimer default, on or off');
            return { input: first, output: second, operationsPath: values.operations, configPath: values.config,
                disclaimer: values.disclaimer, allowRemoveSignatures: values['allow-remove-signatures'] === true };
        case 'schema':
        case 'example':
            if (first !== undefined && !['template', 'editor'].includes(first)) throw new Error('Choose template or editor');
            if (values.format !== undefined && !['yaml', 'json'].includes(values.format)) throw new Error('Use --format yaml or json');
            return { target: first ?? 'template', format: values.format ?? 'yaml' };
        case 'gui': return { printPath: values.path };
        case 'mcp': return {};
    }
}

async function main([command, ...args]) {
    if ((!command || ['help', '--help', '-h'].includes(command)) && !args.length) {
        console.log(usage);
        return;
    }
    if (['--version', '-v'].includes(command) && !args.length) {
        console.log(version);
        return;
    }
    let input;
    try {
        input = argumentsFor(command, args);
    } catch (error) {
        console.error('pdf-engine: ' + error.message + '. Run pdf-engine --help.');
        process.exitCode = 2;
        return;
    }
    if (!input) {
        console.log(usage);
        return;
    }
    if (command === 'gui') {
        const { launchGui } = await import('./gui.mjs');
        return launchGui(input);
    }
    const { runAction, serveMcp } = await import('./mcp.mjs');
    if (command === 'mcp') return serveMcp(version);
    const controller = new AbortController();
    const interrupt = () => controller.abort(new Error('Interrupted'));
    const terminate = () => controller.abort(new Error('Terminated'));
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
    try {
        const result = await runAction(command, input, controller.signal);
        if (command === 'example') process.stdout.write(result.text);
        else console.log(JSON.stringify(result, null, 2));
    } catch (error) {
        console.error('pdf-engine: ' + error.message);
        process.exitCode = controller.signal.aborted ? (controller.signal.reason.message === 'Interrupted' ? 130 : 143) : 1;
    } finally {
        process.off('SIGINT', interrupt);
        process.off('SIGTERM', terminate);
    }
}

try { await main(process.argv.slice(2)); }
catch (error) {
    console.error('pdf-engine: ' + error.message);
    process.exitCode = 1;
}
