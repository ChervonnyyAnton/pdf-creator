import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parseDocument, visit } from 'yaml';
import { z } from 'zod';

const textValue = z.string().nullable();
const id = z.string().regex(/^[a-zA-Z][\w-]*$/);
const fields = z.record(id, textValue);
const customField = z.strictObject({ name: textValue.optional(), value: textValue.optional() });

export const valuesSchema = z.strictObject({
    fields: fields.optional(),
    toggles: z.record(id, z.boolean()).optional(),
    rows: z.array(fields).optional(),
    customFields: z.record(id, z.array(customField)).optional(),
    // A fake, invalid signature for test data only; see the README.
    testSignature: z.strictObject({
        signer: z.string().min(1).max(100),
        signedAt: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/).optional(),
        // sample: MUSTER banner and TEST mark. realistic: the neutral layout, for testing document classifiers.
        style: z.enum(['sample', 'realistic']).default('sample')
    }).optional(),
    deliveryNote: z.strictObject({
        number: textValue.optional(),
        date: textValue.optional(),
        address: textValue.optional(),
        remark: textValue.optional()
    }).optional(),
    totals: z.strictObject({
        subtotal: textValue.optional(),
        tax: textValue.optional(),
        total: textValue.optional()
    }).optional(),
    currency: textValue.optional()
});

export function checkDocumentExtension(filename) {
    const extension = extname(filename).toLowerCase();
    if (!['.json', '.yaml', '.yml'].includes(extension)) throw new Error('Use a .json, .yaml, or .yml file.');
    return extension;
}

function decimalKey(text) {
    const [mantissa, exponent = '0'] = text.toLowerCase().split('e');
    const [whole, fraction = ''] = mantissa.replace(/^[+-]/, '').split('.');
    const digits = (whole + fraction).replace(/^0+/, '');
    if (!digits) return '0';
    const significant = digits.replace(/0+$/, '');
    const power = Number(exponent) - fraction.length + digits.length - significant.length;
    return (mantissa.startsWith('-') ? '-' : '') + significant + 'e' + power;
}

function exactFormNumber(value, source) {
    const number = Number(value);
    if (!Number.isFinite(number) || Number.isInteger(number) && !Number.isSafeInteger(number) ||
        decimalKey(source) !== decimalKey(String(number))) {
        throw new Error('Unrepresentable number in values. Quote exact decimals and identifiers as strings.');
    }
    return source;
}

async function parseValuesFile(filename) {
    const extension = checkDocumentExtension(filename);
    const raw = await readFile(filename, 'utf8');
    if (extension === '.json') {
        return JSON.parse(raw, (_key, value, context) =>
            typeof value === 'number' ? exactFormNumber(value, context.source) : value
        );
    }

    const document = parseDocument(raw, { version: '1.2', intAsBigInt: true });
    if (document.errors.length) throw document.errors[0];
    visit(document, {
        Scalar(_key, scalar) {
            if (typeof scalar.value === 'number') scalar.value = exactFormNumber(scalar.value, scalar.source);
            else if (typeof scalar.value === 'bigint') scalar.value = exactFormNumber(scalar.value, String(scalar.value));
        }
    });
    return document.toJS({ maxAliasCount: 0 });
}

export async function readValues({ valuesPath, values }) {
    if (valuesPath && values !== undefined) throw new Error('Supply either values or valuesPath.');
    const input = valuesPath ? await parseValuesFile(valuesPath) : values ?? {};
    const result = valuesSchema.safeParse(input);
    if (!result.success) {
        const first = result.error.issues[0];
        const location = first.path.length ? ' at ' + first.path.join('.') : '';
        throw new Error('Invalid values' + location + '. Supply field values as strings and toggles as booleans.');
    }
    return result.data;
}
