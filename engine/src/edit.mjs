import { validatePdfSize } from './pdf-input.mjs';
import { PDFArray, PDFDict, PDFDocument, PDFName, degrees } from 'pdf-lib';
import { z } from 'zod/mini';
import { clamp, colorValue, disclaimerSettings, normalizedConfig } from './edit-config.mjs';
import {
    arrowHead, bidi, bidiControls, bidiLineWidth, drawDisclaimer, drawEdit, drawnTextWidth,
    fitAnnotationText, fontAscent, fontFor,
} from './edit-drawing.mjs';
import { obscured, pageOpaqueAreas, pageViewport, pdfPoint } from './edit-geometry.mjs';

const color = z.string().check(z.regex(/^#[0-9a-f]{6}$/i));
const coordinate = z.number().check(z.minimum(0), z.maximum(1));
const point = z.tuple([coordinate, coordinate]);
const page = z._default(z.int().check(z.positive()), 1);
const mark = { page, from: point, to: point, color: z.optional(color) };
const closedShape = { ...mark, fillColor: z.optional(z.union([color, z.literal('same')])) };

const operation = z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('text'), page, at: point, text: z.string().check(z.refine(value => value.trim().length > 0)),
        font: z.optional(z.enum(['helvetica', 'times', 'courier'])),
        size: z.optional(z.int().check(z.minimum(1), z.maximum(99))), color: z.optional(color) }),
    z.strictObject({ type: z.literal('highlight'), ...mark }),
    z.strictObject({ type: z.literal('underline'), ...mark }),
    z.strictObject({ type: z.literal('rectangle'), ...closedShape }),
    z.strictObject({ type: z.literal('ellipse'), ...closedShape }),
    z.strictObject({ type: z.literal('arrow'), ...mark }),
    z.strictObject({ type: z.literal('rotate'), page, degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]) }),
    z.strictObject({ type: z.literal('undo') }),
]);


const editInput = z.strictObject({
    input: z.instanceof(Uint8Array),
    operations: z._default(z.array(operation), []),
    config: z.optional(z.record(z.string(), z.unknown())),
    disclaimer: z._default(z.enum(['default', 'on', 'off']), 'default'),
    allowRemoveSignatures: z._default(z.boolean(), false),
});

const signatureValue = PDFName.of('V');
const byteRange = PDFName.of('ByteRange');
const signaturePermissions = ['DocMDP', 'UR', 'UR3'].map(name => PDFName.of(name));

function documentSignatures(document) {
    // /V is inheritable. Locate its actual owner, including a nonterminal form
    // field, without requiring every unrelated field in an imported PDF to parse.
    const fields = document.context.enumerateIndirectObjects().flatMap(([, object]) => {
        const value = object instanceof PDFDict ? object.lookup(signatureValue) : undefined;
        return value instanceof PDFDict && value.has(byteRange) ? [object] : [];
    });
    const permissions = document.catalog.lookup(PDFName.of('Perms'));
    const keys = permissions instanceof PDFDict ? signaturePermissions.filter(key => permissions.has(key)) : [];
    return { fields, permissions, keys };
}

function clearSignatures(document) {
    const { fields, permissions, keys } = documentSignatures(document);
    for (const field of fields) {
        document.context.delete(field.get(signatureValue));
        field.delete(signatureValue);
    }
    const widgets = new Set(fields);
    for (const widget of widgets) {
        widget.delete(PDFName.of('AP'));
        const kids = widget.lookup(PDFName.of('Kids'));
        if (kids instanceof PDFArray) for (const [index] of kids.asArray().entries()) {
            const child = kids.lookup(index);
            if (child instanceof PDFDict) widgets.add(child);
        }
    }
    for (const key of keys) {
        document.context.delete(permissions.get(key));
        permissions.delete(key);
    }
}

const shapes = { rectangle: 'rect', ellipse: 'circle', arrow: 'arrow' };
const covered = 'This placement is covered by an existing PDF annotation. Choose another position.';
const signatureNotice = 'Editing invalidates the digital signature. Signature removal requires allowRemoveSignatures.';

async function openPdf(input) {
    if (!(input instanceof Uint8Array)) throw new TypeError('Expected PDF data as Uint8Array.');
    validatePdfSize(input.length);
    let document;
    let pages;
    try {
        document = await PDFDocument.load(input, { updateMetadata: false });
        pages = document.getPages();
    }
    catch (error) {
        if (/encrypt|password/i.test(error.message)) throw new Error('Password-protected PDFs are unsupported.', { cause: error });
        throw new Error('Could not open the PDF because it is malformed or incomplete.', { cause: error });
    }
    if (!pages.length) throw new Error('The PDF has no pages.');
    const { fields, keys } = documentSignatures(document);
    return { document, pages, signed: Boolean(fields.length + keys.length) };
}

export async function inspectPdf(input) {
    const { pages, signed } = await openPdf(input);
    return {
        pages: pages.length,
        pageSizes: pages.map((page, index) => {
            const { width, height, rotation } = pageViewport(page);
            return { page: index + 1, widthPoints: width, heightPoints: height, rotation };
        }),
        signed,
    };
}

const position = (viewport, [x, y]) => ({ x: x * viewport.width, y: y * viewport.height });
const normalizeSize = size => parseInt(size);

function selectTextOptions(settings) {
    const sizes = settings.sizes.map(normalizeSize);
    const preferredSize = normalizeSize(settings.defaultSize);
    return {
        fonts: settings.fonts,
        sizes,
        face: settings.fonts.includes(settings.defaultFont) ? settings.defaultFont : settings.fonts[0],
        size: sizes.includes(preferredSize) ? preferredSize : sizes[0],
        color: colorValue(settings.defaultColor, '#000000'),
    };
}

function linesCovered(lines, font, size, viewport, areas, anchor) {
    return lines.every((line, index) => {
        if (!line.text.trim()) return true;
        const visual = line.embedding ? bidi.getReorderedString(line.paragraph, line.embedding, line.start,
            line.start + line.text.length - 1).slice(line.start, line.start + line.text.length) : line.text;
        const leading = visual.slice(0, visual.length - visual.trimStart().length);
        const trailing = visual.slice(visual.trimEnd().length);
        const width = line.embedding
            ? bidiLineWidth(font, line.paragraph, line.embedding, line.start, line.text.length, size)
            : drawnTextWidth(font, line.text, size);
        const left = anchor.x + drawnTextWidth(font, leading, size) * viewport.unit;
        const right = anchor.x + (width - drawnTextWidth(font, trailing, size)) * viewport.unit;
        const top = anchor.y + (index * 1.2 * size - fontAscent(font, size)) * viewport.unit;
        return obscured(viewport, areas, [left, top, right, top + font.heightAtSize(size) * viewport.unit]);
    });
}

async function textEdit(op, viewport, areas, defaults, candidate, measuringFonts) {
    // Each operation starts from the configured defaults, so an earlier or undone operation never restyles it.
    const settings = { ...defaults };
    if (op.font !== undefined) {
        if (!settings.fonts.includes(op.font)) throw new Error(`Font ${op.font} is unavailable in this configuration.`);
        settings.face = op.font;
    }
    if (op.size !== undefined) {
        if (!settings.sizes.includes(op.size)) throw new Error(`Text size ${op.size} is unavailable in this configuration.`);
        settings.size = op.size;
    }
    if (op.color !== undefined) settings.color = op.color;
    const draft = op.text.replace(/\r\n?/g, '\n').replaceAll('\t', '    ');
    if (!draft.replace(bidiControls, '').trim()) throw new Error('Enter text.');
    const font = await fontFor(candidate, measuringFonts, settings.face, draft);
    const anchor = position(viewport, op.at);
    const unit = viewport.unit;
    const size = settings.size / unit;
    const lines = fitAnnotationText(draft, font, size,
        (viewport.width - anchor.x) / unit, anchor.y / unit, (viewport.height - anchor.y) / unit);
    if (areas.length && linesCovered(lines, font, size, viewport, areas, anchor)) throw new Error(covered);
    return {
        type: 'text', page: op.page - 1, text: lines.map(line => line.text).join('\n'), lines,
        color: settings.color, face: settings.face, size,
        angle: viewport.rotation, position: pdfPoint(viewport, anchor.x, anchor.y),
    };
}

function markEdit(op, viewport, areas, settings) {
    const shape = shapes[op.type];
    const tool = shape ? 'shape' : op.type;
    if (settings[tool].enabled === false) throw new Error(`The ${op.type} tool is disabled by the configuration.`);
    if (shape && !settings.shape.types.includes(shape)) throw new Error(`${op.type} is unavailable in this configuration.`);
    const start = position(viewport, op.from);
    const end = position(viewport, op.to);
    const dx = Math.abs(start.x - end.x);
    const dy = Math.abs(start.y - end.y);
    const tooSmall = op.type === 'underline' ? dx < 2
        : shape === 'arrow' ? Math.hypot(dx, dy) < 2 : Math.min(dx, dy) < 2;
    if (tooSmall) throw new Error('The annotation is too small. Choose points farther apart on the page.');
    if (op.type === 'underline') start.y = end.y = Math.max(start.y, end.y);
    if (areas.length) {
        const points = [start, end];
        if (shape === 'arrow') points.push(...arrowHead(start, end, 10));
        const halfStroke = op.type === 'highlight' ? 0 : op.type === 'underline' ? 0.75 : 1;
        const xs = points.map(item => item.x);
        const ys = points.map(item => item.y);
        if (obscured(viewport, areas, [Math.min(...xs) - halfStroke, Math.min(...ys) - halfStroke,
            Math.max(...xs) + halfStroke, Math.max(...ys) + halfStroke])) throw new Error(covered);
    }
    const outline = op.color ?? colorValue(settings[tool].defaultColor, '#000000');
    return {
        type: tool, shape, page: op.page - 1, unit: viewport.unit,
        color: outline,
        // "same" fills with the outline color, as in PDF Editor.
        fillColor: op.fillColor === 'same' ? outline : op.fillColor,
        opacity: typeof settings.highlight.opacity === 'number' ? clamp(settings.highlight.opacity) : 0.4,
        start: pdfPoint(viewport, start.x, start.y), end: pdfPoint(viewport, end.x, end.y),
    };
}

function saveRotation(rotations, page, rotation) {
    if (rotation) rotations.set(page, rotation);
    else rotations.delete(page);
}

async function applyOperations(operations, pages, { text, annotations, page: pageSettings }) {
    const edits = [];
    const rotations = new Map();
    const history = [];
    const coverage = new Map();
    const settings = selectTextOptions(text);
    const measuringFonts = new Map();
    let candidate;
    let current = 1;
    for (const [index, op] of operations.entries()) {
        try {
            if (op.type === 'undo') {
                const previous = history.pop();
                if (!previous) throw new Error('There is no edit to undo.');
                if (previous.rotation !== undefined) saveRotation(rotations, previous.page, previous.rotation);
                else edits.pop();
                continue;
            }
            if (op.page > pages.length) throw new Error(`Page ${op.page} is outside the document (${pages.length} pages).`);
            if (current !== op.page && pageSettings.navigation === false) throw new Error('Page navigation is disabled by the configuration.');
            current = op.page;
            const pageIndex = current - 1;
            const turn = rotations.get(pageIndex) ?? 0;
            if (op.type === 'rotate') {
                if (pageSettings.rotation === false) throw new Error('Page rotation is disabled by the configuration.');
                history.push({ page: pageIndex, rotation: turn });
                saveRotation(rotations, pageIndex, (turn + op.degrees) % 360);
                continue;
            }
            const source = pages[pageIndex];
            const viewport = pageViewport(source, turn);
            if (!coverage.has(pageIndex)) coverage.set(pageIndex, await pageOpaqueAreas(source));
            const areas = coverage.get(pageIndex);
            if (op.type === 'text') {
                if (text.enabled === false) throw new Error('The text tool is disabled by the configuration.');
                candidate ??= await PDFDocument.create({ updateMetadata: false });
                edits.push(await textEdit(op, viewport, areas, settings, candidate, measuringFonts));
            } else {
                edits.push(markEdit(op, viewport, areas, annotations));
            }
            history.push({ page: pageIndex });
        } catch (error) {
            throw new Error(`Operation ${index + 1} (${op.type}): ${error.message}`, { cause: error });
        }
    }
    return { edits, rotations };
}

export async function editPdf(request) {
    const { input, operations, config, disclaimer, allowRemoveSignatures } = editInput.parse(request);
    const settings = normalizedConfig(config);
    const banner = disclaimerSettings(settings.disclaimer, disclaimer);
    const { document, pages, signed } = await openPdf(input);
    const { edits, rotations } = await applyOperations(operations, pages, settings.editor);
    const result = { pages: pages.length, operations: operations.length, signaturesRemoved: false };
    if (!edits.length && !rotations.size && !banner.text) return { ...result, bytes: Uint8Array.from(input) };
    if (signed && !allowRemoveSignatures) throw new Error(signatureNotice);
    const viewports = pages.map((page, index) => pageViewport(page, rotations.get(index)));
    const drawnPages = banner.text ? pages : new Set(edits.map(edit => pages[edit.page]));
    for (const page of drawnPages) {
        const contents = page.node.Contents();
        if (contents instanceof PDFArray) page.node.set(PDFName.Contents, contents.clone());
    }
    for (const index of rotations.keys()) pages[index].setRotation(degrees(viewports[index].rotation));
    const cache = new Map();
    for (const edit of edits) await drawEdit(document, pages[edit.page], cache, edit);
    if (banner.text) {
        const info = document.context.lookup(document.context.trailerInfo.Info);
        const producer = info instanceof PDFDict ? info.lookup(PDFName.of('Producer')) : undefined;
        const legacyCreator = producer?.decodeText?.().startsWith('jsPDF ') === true;
        await drawDisclaimer(document, pages, viewports, cache, banner, legacyCreator);
    }
    if (signed) clearSignatures(document);
    const bytes = await document.save({ updateFieldAppearances: false });
    return { ...result, bytes, signaturesRemoved: signed };
}

export { operation as editOperationSchema };
