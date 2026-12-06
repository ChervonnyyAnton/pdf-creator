import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { validator } from '@exodus/schemasafe';
import {
    decodePDFRawStream, degrees, fill, PDFArray, PDFDocument, PDFName, PDFRawStream,
    rectangle, rgb, setFillingRgbColor, stroke,
} from 'pdf-lib';
import { editPdf, inspectPdf } from '../src/edit.mjs';
import { editorConfig, editorConfigSchema } from '../src/edit-config.mjs';

const sourcePdf = () => PDFDocument.create({ updateMetadata: false });
const overlay = (input, operations) => editPdf({ input, operations, disclaimer: 'off' });
const pageStreams = (document, index) => {
    const contents = document.getPage(index).node.Contents();
    const streams = contents instanceof PDFArray ? Array.from({ length: contents.size() }, (_, i) => contents.lookup(i)) : [contents];
    return streams.filter(stream => stream instanceof PDFRawStream)
        .map(stream => new TextDecoder().decode(decodePDFRawStream(stream).decode()));
};

function addedTextMatrix(source) {
    const match = /([-+.\d]+) ([-+.\d]+) ([-+.\d]+) ([-+.\d]+) ([-+.\d]+) ([-+.\d]+) Tm/.exec(source);
    assert.ok(match, 'text matrix present in exported bytes');
    return match.slice(1).map(Number);
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, `${a} equals ${b}`);

test('inspect uses the clipped page box, rotation, and physical units, and leaves no-op bytes unchanged', async () => {
    const original = await sourcePdf();
    const first = original.addPage([600, 800]);
    first.setCropBox(-40, 100, 440, 500);
    first.node.set(PDFName.of('UserUnit'), original.context.obj(2));
    first.setRotation(degrees(-90));
    original.addPage([345, 432]).setCropBox(1000, 1000, 40, 30);
    const input = await original.save();
    assert.deepEqual(await inspectPdf(input), { pages: 2, signed: false, pageSizes: [
        { page: 1, widthPoints: 1000, heightPoints: 800, rotation: 270 },
        { page: 2, widthPoints: 345, heightPoints: 432, rotation: 0 },
    ] });
    const copied = await overlay(input, []);
    assert.deepEqual(copied.bytes, input);
    assert.notEqual(copied.bytes, input);
    const reverted = await overlay(input, [
        { type: 'text', page: 2, at: [0.2, 0.2], text: 'Remove this' }, { type: 'undo' },
        { type: 'rotate', degrees: 90 }, { type: 'rotate', degrees: 270 },
    ]);
    assert.deepEqual(reverted.bytes, input);
});

test('text anchors transform across four rotations with an offset crop and non-default UserUnit', async () => {
    const original = await sourcePdf();
    for (const angle of [0, 90, 180, 270]) {
        const page = original.addPage([300, 400]);
        page.setCropBox(20, 40, 250, 300);
        page.setRotation(degrees(angle));
        page.node.set(PDFName.of('UserUnit'), original.context.obj(2));
    }
    const input = await original.save();
    const operations = Array.from({ length: 4 }, (_, n) => ({
        type: 'text', page: n + 1, at: [0.2, 0.3], text: 'Shared coordinates', size: 12,
    }));
    const { bytes } = await overlay(input, operations);
    const edited = await PDFDocument.load(bytes);
    const points = [[70, 250], [95, 100], [220, 130], [195, 280]];
    for (const [index, [x, y]] of points.entries()) {
        const stream = pageStreams(edited, index).at(-1);
        assert.match(stream, / 6 Tf\n/);
        const matrix = addedTextMatrix(stream);
        near(matrix[4], x);
        near(matrix[5], y);
    }
    const afterRotate = await overlay(input, [{ type: 'rotate', degrees: 90 }, operations[0]]);
    const matrix = addedTextMatrix(pageStreams(await PDFDocument.load(afterRotate.bytes), 0).at(-1));
    near(matrix[4], 95);
    near(matrix[5], 100);
});

test('undo rolls back the last staged operation, including an interleaved rotation', async () => {
    const original = await sourcePdf();
    original.addPage([600, 800]);
    const input = await original.save();
    const text = { type: 'text', at: [0.2, 0.3], text: 'Keep my position' };
    const rotate = { type: 'rotate', degrees: 90 };
    const undo = { type: 'undo' };
    assert.deepEqual((await overlay(input, [rotate, undo])).bytes, input);
    assert.deepEqual((await overlay(input, [text, rotate, undo])).bytes, (await overlay(input, [text])).bytes);
    assert.deepEqual((await overlay(input, [rotate, text, undo])).bytes, (await overlay(input, [rotate])).bytes);
    assert.deepEqual((await overlay(input, [rotate, { type: 'rotate', degrees: 270 }, undo])).bytes,
        (await overlay(input, [rotate])).bytes);
    await assert.rejects(overlay(input, [rotate, undo, undo]), /There is no edit to undo/);
});

test('all annotation operations preserve source data and deterministic PDF output', async () => {
    const original = await sourcePdf();
    const first = original.addPage([600, 760]);
    first.drawText('Existing source');
    const second = original.addPage([400, 600]);
    const fixture = await original.save();
    const shared = await PDFDocument.load(fixture, { updateMetadata: false });
    const sharedContents = shared.getPage(0).node.Contents();
    const sharedReference = shared.context.register(sharedContents);
    shared.getPage(0).node.set(PDFName.Contents, sharedReference);
    shared.getPage(1).node.set(PDFName.Contents, sharedReference);
    assert.ok(second);
    const input = await shared.save();
    const operations = [
        { type: 'text', at: [0.1, 0.20], text: 'Grüße\nשלום\nمرحبا', size: 14 },
        { type: 'highlight', from: [0.1, 0.40], to: [0.36, 0.43] },
        { type: 'underline', from: [0.1, 0.5], to: [0.36, 0.5] },
        { type: 'rectangle', from: [0.05, 0.55], to: [0.30, 0.67] },
        { type: 'ellipse', from: [0.4, 0.45], to: [0.65, 0.70] },
        { type: 'arrow', from: [0.85, 0.9], to: [0.6, 0.76] },
        { type: 'text', at: [0.1, 0.9], text: 'This will be undone' }, { type: 'undo' },
        { type: 'rotate', degrees: 180, page: 2 },
    ];
    const firstResult = await overlay(input, operations);
    assert.deepEqual((await overlay(input, operations)).bytes, firstResult.bytes);
    const output = await PDFDocument.load(firstResult.bytes);
    const changed = pageStreams(output, 0).at(-1);
    assert.match(changed, /\/ActualText <FEFF05E905DC05D505DD>/i);
    assert.match(changed, /\/ActualText <FEFF06450631062D06280627>/i);
    assert.match(changed, / l\nh\nS\n/);
    assert.match(changed, / c\n/);
    assert.ok([...changed.matchAll(/\nS\n/g)].length >= 5);
    assert.deepEqual(pageStreams(output, 1), pageStreams(shared, 1));
    assert.equal(output.getPage(1).getRotation().angle, 180);
});

test('only closed shapes accept a six-digit fill color or the outline color', async () => {
    const document = await sourcePdf();
    document.addPage([300, 240]);
    const input = await document.save();
    const mark = { from: [0.2, 0.3], to: [0.8, 0.7] };
    for (const type of ['rectangle', 'ellipse']) {
        await assert.rejects(overlay(input, [{ type, ...mark, fillColor: 'red' }]), /fillColor/);
    }
    await assert.rejects(overlay(input, [{ type: 'arrow', ...mark, fillColor: '#ff0000' }]), /fillColor/);
    // "same" fills with the outline color, exactly like naming that color.
    assert.deepEqual((await overlay(input, [{ type: 'rectangle', ...mark, color: '#336699', fillColor: 'same' }])).bytes,
        (await overlay(input, [{ type: 'rectangle', ...mark, color: '#336699', fillColor: '#336699' }])).bytes);
});

test('configuration uses the published schema and honors disabled controls and selective styles', async () => {
    const compiled = await readFile(new URL('../src/edit-validator.mjs', import.meta.url), 'utf8');
    assert.ok(compiled.replaceAll('\r\n', '\n').includes(validator(editorConfigSchema, { includeErrors: true }).toModule()));
    const original = await sourcePdf();
    original.addPage([600, 760]);
    original.addPage([600, 760]);
    const input = await original.save();
    const config = structuredClone(editorConfig);
    config.editor.page.navigation = false;
    config.editor.page.rotation = false;
    config.editor.annotations.highlight.enabled = false;
    config.editor.annotations.shape.types = ['arrow'];
    config.editor.text.fonts = ['courier'];
    config.disclaimer.enabled = false;
    config.disclaimer.pdf.bgColor = 'rebeccapurple';
    const edit = operation => editPdf({ input, config, operations: [operation] });
    await assert.rejects(edit({ type: 'rotate', page: 2, degrees: 90 }), /Page navigation is disabled/);
    await assert.rejects(edit({ type: 'rotate', degrees: 90 }), /Page rotation is disabled/);
    await assert.rejects(edit({ type: 'highlight', from: [0, 0], to: [0.2, 0.2] }), /tool is disabled/);
    await assert.rejects(edit({ type: 'rectangle', from: [0.1, 0.1], to: [0.5, 0.5] }), /unavailable/);
    await assert.rejects(edit({ type: 'text', at: [0.3, 0.3], text: 'Text', font: 'times' }), /unavailable/);
    await assert.rejects(editPdf({ input, config: { foo: 1 } }), /Invalid setting at/);
    await assert.rejects(editPdf({ input, config: { ...config, schemaVersion: 99 } }), /schemaVersion/);
    await assert.rejects(overlay(input, [{ type: 'text', at: [1, 0.8], text: 'Outside' }]), /not enough room/);
    await assert.rejects(overlay(input, [{ type: 'text', at: [0.3, 0.3], text: '漢字' }]), /PDF font does not contain/);
    assert.deepEqual((await editPdf({ input, config })).bytes, input);
    const withBanner = await editPdf({ input, config, disclaimer: 'on' });
    assert.notDeepEqual(withBanner.bytes, input);
    assert.match(pageStreams(await PDFDocument.load(withBanner.bytes), 0).at(-1), /0\.4 0\.2 0\.6 rg/);
});

test('signature removal needs explicit approval and an exact copy preserves the signature', async () => {
    const original = await sourcePdf();
    original.addPage();
    const signature = original.context.register(original.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] }));
    const field = original.context.register(original.context.obj({ FT: 'Sig', V: signature }));
    original.catalog.set(PDFName.of('AcroForm'), original.context.obj({ Fields: [field] }));
    original.catalog.set(PDFName.of('Perms'), original.context.obj({ DocMDP: signature, Other: 42 }));
    const input = await original.save();
    assert.equal((await inspectPdf(input)).signed, true);
    assert.deepEqual((await overlay(input, [])).bytes, input);
    await assert.rejects(editPdf({ input }), /Signature removal requires/);
    const edited = await editPdf({ input, allowRemoveSignatures: true });
    assert.equal(edited.signaturesRemoved, true);
    assert.equal((await inspectPdf(edited.bytes)).signed, false);
    const output = await PDFDocument.load(edited.bytes);
    assert.equal(output.catalog.lookup(PDFName.of('Perms')).has(PDFName.of('Other')), true);
});

test('opaque annotation rectangles block hidden edits but preserve transparent regions and widgets', async () => {
    const doc = await sourcePdf();
    const page = doc.addPage([300, 200]);
    const appearance = doc.context.formXObject([setFillingRgbColor(0.7, 0.9, 1), rectangle(65, 0, 195, 75), fill()],
        { BBox: [0, 0, 260, 75] });
    page.node.addAnnot(doc.context.register(doc.context.obj({
        Type: 'Annot', Subtype: 'Stamp', Rect: [20, 60, 280, 135], F: 4, AP: { N: doc.context.register(appearance) },
    })));
    const widgetPage = doc.addPage([300, 200]);
    const field = doc.getForm().createTextField('Original field');
    field.setText('Retain me');
    field.addToPage(widgetPage, { x: 20, y: 60, width: 260, height: 75, backgroundColor: rgb(1, 1, 1) });
    const input = await doc.save();
    const text = (page, x, y) => ({ type: 'text', page, at: [x / 300, y / 200], text: 'Ink' });
    await assert.rejects(overlay(input, [text(1, 130, 100)]), /covered by an existing PDF annotation/);
    await assert.rejects(overlay(input, [text(2, 130, 100)]), /covered by an existing PDF annotation/);
    const { bytes } = await overlay(input, [text(1, 35, 100), text(2, 35, 165)]);
    const edited = await PDFDocument.load(bytes);
    assert.equal(edited.getPage(0).node.Annots().size(), 1);
    assert.equal(edited.getForm().getTextField('Original field').getText(), 'Retain me');
});

test('disclaimer keeps space clear for both marked and legacy Creator notices', async () => {
    const doc = await sourcePdf();
    doc.setProducer('jsPDF 4.2.1');
    const side = 5 * 72 / 25.4;
    const edge = 2 * 72 / 25.4;
    const marked = doc.addPage([400, 600]);
    marked.node.set(PDFName.of('PDFCreatorBanner'), doc.context.obj([10, 560, 390, 600]));
    const legacy = doc.addPage([400, 600]);
    legacy.pushOperators(rectangle(side, 600 - edge - 24, 400 - 2 * side, 24), stroke());
    const { bytes } = await editPdf({ input: await doc.save() });
    const edited = await PDFDocument.load(bytes);
    for (const index of [0, 1]) {
        const stream = pageStreams(edited, index).at(-1);
        const transform = /([-+.\d]+) ([-+.\d]+) cm\n/.exec(stream);
        assert.ok(transform);
        assert.ok(Number(transform[2]) < 30, 'overlay relocated to bottom');
    }
});

test('each text operation starts from the configured style, even after an undone styled text', async () => {
    const original = await sourcePdf();
    original.addPage([300, 300]);
    const input = await original.save();
    const edited = await PDFDocument.load((await overlay(input, [
        { type: 'text', page: 1, at: [0.1, 0.2], text: 'Styled', color: '#ff0000', font: 'courier', size: 20 },
        { type: 'undo' },
        { type: 'text', page: 1, at: [0.1, 0.5], text: 'Plain' },
    ])).bytes);
    const added = pageStreams(edited, 0).at(-1);
    assert.doesNotMatch(added, /1 0 0 rg|Courier|20 Tf/);
    assert.match(added, /Helvetica\S* 10 Tf/);
});

test('hostile annotation appearances are skipped quickly instead of expanding without bound', async () => {
    const original = await sourcePdf();
    const page = original.addPage([200, 200]);
    const context = original.context;
    // Fan-out: each form calls the next four times, about 4^12 calls if expanded.
    let child = context.register(context.flateStream('0 0 1 1 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 200] }));
    for (let level = 0; level < 12; level++) {
        child = context.register(context.flateStream('/X Do '.repeat(4), {
            Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 200], Resources: context.obj({ XObject: { X: child } }),
        }));
    }
    const fanOut = context.register(context.flateStream('/X Do', { BBox: [0, 0, 200, 200], Resources: context.obj({ XObject: { X: child } }) }));
    // Decompression bomb: a few kilobytes that inflate to 64 MiB of content.
    const bomb = context.register(context.flateStream(new Uint8Array(64 * 1024 ** 2).fill(0x20), { BBox: [0, 0, 200, 200] }));
    const annotations = [fanOut, bomb].map(appearance => context.register(context.obj({
        Type: 'Annot', Subtype: 'Square', Rect: [0, 0, 200, 200], AP: { N: appearance },
    })));
    page.node.set(PDFName.of('Annots'), context.obj(annotations));
    const input = await original.save();
    const started = Date.now();
    const { bytes } = await overlay(input, [{ type: 'highlight', page: 1, from: [0.1, 0.1], to: [0.5, 0.5] }]);
    assert.ok(Date.now() - started < 10_000, 'analysis stays bounded');
    assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
});
