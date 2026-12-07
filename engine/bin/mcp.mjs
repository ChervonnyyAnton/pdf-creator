import { constants, copyFileSync, linkSync } from 'node:fs';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { stringify as stringifyYaml } from 'yaml';
import { parseConfigInput } from '../src/config-input.mjs';
import { validatePdfSize } from '../src/pdf-input.mjs';

async function readInput(filename, pdf = false) {
    // O_NONBLOCK allows the descriptor check to reject FIFOs without waiting for a writer.
    // Opening before fstat also keeps symlinks to regular files usable without a path race.
    const handle = await open(filename, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
    try {
        const info = await handle.stat();
        if (!info.isFile()) throw new Error('Expected a regular file: ' + filename);
        if (!pdf) {
            // Templates, values, plans and settings are small; refuse oversized files before parsing them.
            if (info.size > 8 * 1024 ** 2) throw new Error('Text input files must not exceed 8 MiB.');
            return await handle.readFile('utf8');
        }
        validatePdfSize(info.size);
        const bytes = Buffer.allocUnsafe(info.size);
        let offset = 0;
        while (offset < bytes.length) {
            const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
            if (!bytesRead) break;
            offset += bytesRead;
        }
        // Never allocate or read beyond the checked size, including a file growing during I/O.
        if (offset !== bytes.length || (await handle.stat()).size !== bytes.length) {
            throw new Error('The input PDF changed while being read. Retry: ' + filename);
        }
        return bytes;
    } finally {
        await handle.close();
    }
}

function extension(filename) {
    const suffix = extname(filename).toLowerCase();
    if (suffix === '.yml' || suffix === '.yaml') return 'yaml';
    if (suffix === '.json') return 'json';
    throw new Error('Use a .json, .yaml or .yml input file: ' + filename);
}

async function readOption(args, key, parser) {
    const filename = args[key + 'Path'];
    if (filename === undefined) return args[key];
    if (args[key] !== undefined) throw new Error('Supply either ' + key + ' or ' + key + 'Path.');
    const format = extension(filename);
    try {
        return parser(await readInput(filename), format);
    } catch (error) {
        throw new Error(filename + ': ' + error.message);
    }
}

async function compute(action, args) {
    const engine = await import('../src/index.mjs');
    if (action === 'schema') return args.target === 'editor' ? engine.editorConfigSchema : engine.templateSchema;
    if (action === 'example') {
        const target = args.target ?? 'template';
        const format = args.format ?? 'yaml';
        let text;
        if (target === 'template') text = engine.exportTemplate(engine.starterTemplate, format);
        else text = format === 'yaml' ? stringifyYaml(engine.editorConfig) : JSON.stringify(engine.editorConfig, null, 2) + '\n';
        return { target, format, text };
    }
    if (action === 'generate' || action === 'validate') {
        const template = await readOption(args, 'template', engine.parseTemplate);
        const values = await readOption(args, 'values', engine.parseValues);
        const { filename, bytes } = await engine.generatePdf({ template, values });
        const info = { filename, byteLength: bytes.byteLength };
        return action === 'validate' ? { valid: true, ...info } : { ...info, bytes };
    }
    const input = resolve(args.input);
    const bytes = await readInput(input, true);
    if (action === 'inspect') return { input, ...await engine.inspectPdf(bytes) };
    const operations = await readOption(args, 'operations', parseConfigInput);
    const config = await readOption(args, 'config', parseConfigInput);
    const result = await engine.editPdf({ input: bytes, operations, config,
        disclaimer: args.disclaimer, allowRemoveSignatures: args.allowRemoveSignatures === true });
    return { ...result, byteLength: result.bytes.byteLength };
}

if (!isMainThread && workerData?.pdfEngineTask) {
    const { action, args } = workerData.pdfEngineTask;
    try {
        const result = await compute(action, args);
        // A no-op edit can return a pooled Node Buffer. Transfer only an owned byte array.
        if (result.bytes) result.bytes = Uint8Array.from(result.bytes);
        parentPort.postMessage({ result }, result.bytes ? [result.bytes.buffer] : []);
    } catch (error) {
        parentPort.postMessage({ error: error.message });
    }
}

// Tool calls run one at a time, so a hostile input must not hold the queue or the host's memory.
const workerTimeout = Number(process.env.PDF_ENGINE_TASK_TIMEOUT_MS) || 120_000;

async function runWorker(action, args, signal) {
    signal?.throwIfAborted();
    const worker = new Worker(new URL(import.meta.url), {
        workerData: { pdfEngineTask: { action, args } }, stdout: true, resourceLimits: { maxOldGenerationSizeMb: 2048 },
    });
    // Library diagnostics must never be written to the MCP protocol stream.
    worker.stdout.pipe(process.stderr, { end: false });
    const abort = () => { void worker.terminate(); };
    signal?.addEventListener('abort', abort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; abort(); }, workerTimeout);
    try {
        return await new Promise((resolve, reject) => {
            worker.once('message', message => message.error !== undefined ? reject(new Error(message.error)) : resolve(message.result));
            worker.once('error', reject);
            worker.once('exit', code => reject(new Error(signal?.aborted ? 'Operation cancelled.'
                : timedOut ? `The operation exceeded ${workerTimeout / 1000} seconds and was stopped.`
                    : 'PDF worker exited before completing (' + code + ').')));
        });
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
    }
}

async function saveNew(output, bytes, signal) {
    signal?.throwIfAborted();
    const directory = await mkdtemp(join(dirname(output), '.pdf-engine-'));
    const staged = join(directory, 'document.pdf');
    try {
        await writeFile(staged, bytes, { mode: 0o600, signal });
        signal?.throwIfAborted();
        // Installing the completed file with a hard link is atomic. Some removable
        // and network filesystems support only an exclusive copy.
        try {
            try { linkSync(staged, output); }
            catch (error) {
                if (!['EPERM', 'ENOTSUP', 'ENOSYS', 'EOPNOTSUPP'].includes(error.code)) throw error;
                copyFileSync(staged, output, constants.COPYFILE_EXCL);
            }
        } catch (error) {
            if (error.code === 'EEXIST') throw new Error('Output already exists: ' + output);
            throw error;
        }
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
}

export async function runAction(action, args, signal) {
    let output;
    if (action === 'generate' || action === 'edit') {
        if (typeof args.output !== 'string' || !args.output.trim()) throw new Error('Supply a new PDF output path.');
        output = resolve(args.output);
        if (extname(output).toLowerCase() !== '.pdf') throw new Error('Use a .pdf extension for the output.');
    }
    const result = await runWorker(action, args, signal);
    signal?.throwIfAborted();
    if (!output) return result;
    const { bytes, ...info } = result;
    await saveNew(output, bytes, signal);
    return { output, ...info };
}

export async function serveMcp(version) {
    const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js');
    const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
    const { z } = await import('zod');
    const { editOperationSchema } = await import('../src/edit.mjs');
    const path = z.string().min(1).describe('Local file path; prefer absolute paths.');
    const object = z.record(z.string(), z.unknown());
    const target = z.enum(['template', 'editor']).default('template');
    const documentInputs = {
        templatePath: path.optional(), template: object.optional().describe('Inline document template instead of templatePath.'),
        valuesPath: path.optional(), values: object.optional().describe('Inline fields, toggles, rows, customFields, deliveryNote, totals, or currency instead of valuesPath; use strings for exact amounts and identifiers.')
    };
    const server = new McpServer({ name: 'pdf-engine', version },
        { instructions: 'Generate, validate, inspect and edit PDFs locally. Use a fresh output filename. Enable signature removal only with the document owner’s explicit consent.' });
    const generated = { filename: z.string(), byteLength: z.number().int() };
    const outputs = {
        generate: z.object({ output: z.string(), ...generated }),
        validate: z.object({ valid: z.literal(true), ...generated }),
        inspect: z.object({ input: z.string(), pages: z.number().int(), signed: z.boolean(),
            pageSizes: z.array(z.object({ page: z.number().int(), widthPoints: z.number(),
                heightPoints: z.number(), rotation: z.number() })) }),
        edit: z.object({ output: z.string(), byteLength: z.number().int(), pages: z.number().int(),
            operations: z.number().int(), signaturesRemoved: z.boolean() }),
        schema: z.looseObject({}), example: z.object({ target: z.enum(['template', 'editor']),
            format: z.enum(['yaml', 'json']), text: z.string() })
    };
    const shutdown = new AbortController();
    const stop = () => {
        shutdown.abort();
        void server.close().catch(error => console.error(error.message));
    };
    process.stdin.once('end', stop);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    let pending = Promise.resolve();
    function register(action, description, shape, writes = false) {
        server.registerTool('pdf_' + action, {
            description, inputSchema: z.strictObject(shape), outputSchema: outputs[action],
            annotations: { readOnlyHint: !writes, destructiveHint: false, openWorldHint: false }
        }, (args, { signal }) => {
            const cancelled = AbortSignal.any([signal, shutdown.signal]);
            const task = pending.then(() => runAction(action, args, cancelled));
            pending = task.catch(() => undefined);
            return task.then(result => ({
                content: [{ type: 'text', text: action === 'example' ? result.text : JSON.stringify(result) }],
                structuredContent: result
            }), error => ({ isError: true, content: [{ type: 'text', text: error.message }] }));
        });
    }
    register('generate', 'Generate a new PDF from a YAML or JSON template and values. Omit the template for the starter invoice.',
        { ...documentInputs, output: path }, true);
    register('validate', 'Build the PDF in memory to validate its template, values and layout.', documentInputs);
    register('inspect', 'Read page count, rotated page dimensions in points, rotations and signature presence.', { input: path });
    register('edit', 'Apply ordered edits and save a new PDF. Coordinates are fractions from the visible page’s upper-left in its current rotation. Omit operations for a copy with the configured disclaimer.',
        { input: path, output: path, operationsPath: path.optional(),
          operations: z.array(editOperationSchema).optional().describe('Ordered text, highlight, underline, rectangle, ellipse, arrow, rotate or undo operations. Rectangles and ellipses accept an optional hex fillColor. Use page numbers starting at one.'),
          configPath: path.optional(), config: object.optional(), disclaimer: z.enum(['default','on','off']).default('default'),
          allowRemoveSignatures: z.boolean().default(false).describe('Approve signature removal only with explicit consent.') }, true);
    register('schema', 'Read the JSON Schema for generation templates or editor settings.', { target });
    register('example', 'Read the starter invoice template or built-in editor configuration.', { target, format: z.enum(['yaml', 'json']).default('yaml') });
    await server.connect(new StdioServerTransport());
}
