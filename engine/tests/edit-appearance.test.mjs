import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { editPdf, inspectPdf } from '../src/edit.mjs';

const hidden = /covered by an existing PDF annotation/;
const form = { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 120, 120] };
const makeDocument = () => PDFDocument.create({ updateMetadata: false });

function circle(radius) {
    const near = 60 - radius * 0.5522847498;
    const far = 60 + radius * 0.5522847498;
    const low = 60 - radius;
    const high = 60 + radius;
    return `60 ${low} m ${far} ${low} ${high} ${near} ${high} 60 c ` +
        `${high} ${far} ${far} ${high} 60 ${high} c ${near} ${high} ${low} ${far} ${low} 60 c ` +
        `${low} ${near} ${near} ${low} 60 ${low} c h`;
}

async function stamp(drawing) {
    const document = await makeDocument();
    const page = document.addPage([300, 200]);
    const appearance = document.context.register(drawing(document));
    page.node.addAnnot(document.context.register(document.context.obj({
        Type: 'Annot', Subtype: 'Stamp', Rect: [90, 40, 210, 160], F: 4, AP: { N: appearance },
    })));
    return document.save();
}

function place(input, x = 126, y = 100) {
    return editPdf({ input, disclaimer: 'off', operations: [
        { type: 'text', text: 'Ink', at: [x / 300, 1 - y / 200], size: 12 },
    ] });
}

function vector(content) {
    return stamp(document => document.context.flateStream(content, form));
}

test('opaque Bézier seals reject covered edits and accept partially visible placements', async () => {
    const sealed = await vector(`q 0.9 0.9 0.9 rg ${circle(60)} f Q`);
    await assert.rejects(place(sealed), hidden);
    await assert.doesNotReject(place(sealed, 92, 151));
    // The edit crosses the arc and remains visible on the outside.
    await assert.doesNotReject(place(sealed, 91, 135));
    const fillWithoutClose = await vector('5 10 m 115 10 l 105 85 l 50 115 l 8 85 l f');
    await assert.rejects(place(fillWithoutClose), hidden);
    const stroke = await vector(`${circle(60).replace(/ h$/, '')} S`);
    await assert.doesNotReject(place(stroke));
});

test('even-odd holes remain editable, and rectangular clipping survives nested transformed seals', async () => {
    const hollow = await vector(`${circle(60)} ${circle(25)} f*`);
    await assert.doesNotReject(place(hollow, 143, 100));
    await assert.rejects(place(hollow, 142, 135), hidden);

    const clipped = await stamp(document => {
        const seal = document.context.register(document.context.flateStream(`${circle(60)} f`, {
            ...form, Matrix: [1, 0, 0.2, 1, 0, 0],
        }));
        return document.context.flateStream('q 0 0 73 120 re W n /Seal Do Q', {
            ...form, Resources: { XObject: { Seal: seal } },
        });
    });
    await assert.rejects(place(clipped, 135, 100), hidden);
    await assert.doesNotReject(place(clipped, 170, 100));
});

test('multiple opaque rectangles cover together, while a visible gap allows the edit', async () => {
    const joined = await vector('0.9 g 0 0 57 120 re f 0.6 g 52 0 68 120 re f');
    await assert.rejects(place(joined, 135, 100), hidden);
    const gap = await vector('0.9 g 0 0 47 120 re f 0.6 g 58 0 62 120 re f');
    await assert.doesNotReject(place(gap, 135, 100));
});

function imageStamp({ translucent = false, corrupted = false } = {}) {
    return stamp(document => {
        const meta = { Type: 'XObject', Subtype: 'Image', Width: 2, Height: 2, BitsPerComponent: 8 };
        const mask = translucent ? document.context.register(document.context.flateStream(new Uint8Array(4), {
            ...meta, ColorSpace: 'DeviceGray',
        })) : undefined;
        const rgba = new Uint8Array(corrupted ? 48000 : 12).fill(230);
        const image = document.context.register(document.context.flateStream(rgba, {
            ...meta, ColorSpace: 'DeviceRGB', ...(mask ? { SMask: mask } : {}),
        }));
        return document.context.flateStream('q 120 0 0 120 0 0 cm /Seal Do Q', {
            ...form, Resources: { XObject: { Seal: image } },
        });
    });
}

test('validated opaque image stamps reject hidden text, while soft masks and malformed samples remain unclassified', async () => {
    const opaque = await imageStamp();
    await assert.rejects(place(opaque), hidden);
    await assert.doesNotReject(place(opaque, 81, 100));
    await assert.doesNotReject(place(await imageStamp({ translucent: true })));
    await assert.doesNotReject(place(await imageStamp({ corrupted: true })));
});

test('incomplete input reports a readable PDF error and an empty catalog stays a no-pages error', async () => {
    const truncated = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
    const message = { message: 'Could not open the PDF because it is malformed or incomplete.' };
    await assert.rejects(inspectPdf(truncated), message);
    await assert.rejects(editPdf({ input: truncated, disclaimer: 'off' }), message);
    const empty = await makeDocument();
    await assert.rejects(inspectPdf(await empty.save({ addDefaultPage: false })), /The PDF has no pages/);
});
