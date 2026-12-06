import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePdf } from '../src/create.mjs';
import { validateTemplate } from '../src/templates.mjs';

const line = 'Rechnungsnummer: A-VERY-LONG-INVOICE-NUMBER-2026-000001';
const template = block => ({
    name: 'Single line',
    sections: [{ id: 'main', label: 'Main', fields: [{ id: 'note', label: 'Note', type: 'text' }] }],
    layout: { header: [], body: [{ columns: [block, null, null] }], footer: [] }
});
const textObjects = async block => {
    const { bytes } = await generatePdf({ template: template(block) });
    const pdf = Buffer.from(bytes).toString('latin1');
    return { count: pdf.match(/\bBT\b/g).length, sizes: [...pdf.matchAll(/\/F\d+ ([\d.]+) Tf/g)].map(match => Number(match[1])) };
};

test('singleLine keeps a long block on one line, inherits to children, and shrinks instead of wrapping', async () => {
    const wrapped = await textObjects({ sections: [line] });
    const single = await textObjects({ sections: [line], singleLine: true });
    const own = await textObjects({ text: line, singleLine: true });
    assert.ok(wrapped.count > single.count, 'without the flag the text wraps onto more lines');
    assert.equal(single.count, own.count, 'child blocks inherit the flag');
    assert.ok(Math.min(...single.sizes) < Math.min(...wrapped.sizes), 'the line shrinks to fit the column');
});

test('singleLine must be a boolean', () => {
    assert.throws(() => validateTemplate(template({ text: line, singleLine: 'yes' })), /singleLine/);
});
