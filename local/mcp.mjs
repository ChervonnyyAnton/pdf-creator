import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createDocument } from './create.mjs';
import { valuesSchema } from './inputs.mjs';
import { readSiteFile } from './site.mjs';

const path = z.string().min(1);
const inputs = {
    templatePath: path.optional().describe('Path to a local YAML or JSON template. Omit for the starter invoice.'),
    valuesPath: path.optional().describe('Path to a local YAML or JSON document with form values.'),
    values: valuesSchema.optional().describe('Inline values instead of valuesPath. Use strings for exact numbers and IDs.')
};

function text(content) {
    return { content: [{ type: 'text', text: content }] };
}

function handle(callback) {
    return async (input, extra) => {
        try {
            return await callback(input, extra.signal);
        } catch (error) {
            return { ...text(error.message), isError: true };
        }
    };
}

export async function serveMcp(version) {
    const server = new McpServer({ name: 'pdf-creator', version });
    server.registerTool('pdf_creator_create', {
        description: 'Generate a PDF locally using the same template, validation, and rendering as the browser. Output must be a new local file.',
        inputSchema: { ...inputs, outputPath: path.describe('New local PDF output path.') }
    }, handle(async (input, signal) => {
        const result = await createDocument(input, signal);
        return { ...text('Created ' + result.outputPath), structuredContent: result };
    }));
    server.registerTool('pdf_creator_validate', {
        description: 'Build the PDF to validate the template and all active form values without writing an output file.',
        inputSchema: inputs,
        annotations: { readOnlyHint: true, openWorldHint: false }
    }, handle(async (input, signal) => {
        const result = await createDocument(input, signal);
        return { ...text('Valid PDF: ' + result.filename), structuredContent: result };
    }));
    server.registerTool('pdf_creator_schema', {
        description: 'Read the JSON Schema for YAML and JSON document templates.',
        inputSchema: {},
        annotations: { readOnlyHint: true, openWorldHint: false }
    }, handle(async () => text(await readSiteFile('config-schema.json'))));
    server.registerTool('pdf_creator_example', {
        description: 'Read the built-in invoice template as YAML or JSON.',
        inputSchema: { format: z.enum(['yaml', 'json']).default('yaml') },
        annotations: { readOnlyHint: true, openWorldHint: false }
    }, handle(async ({ format }) => text(await readSiteFile('config.' + format))));
    await server.connect(new StdioServerTransport());
}
