import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { pointsPerUnit } from './edit-config.mjs';

const name = PDFName.of;
const normalized = ([x1, y1, x2, y2]) => [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)];
const boundsOf = ({ x, y, width, height }) => normalized([x, y, x + width, y + height]);
const intersection = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const hasArea = ([x1, y1, x2, y2]) => x2 > x1 && y2 > y1;
const contains = (outer, inner) => outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
const numeric = value => value instanceof PDFNumber ? value.asNumber() : undefined;
const tuple = (object, length) => {
    if (!(object instanceof PDFArray) || object.size() !== length) return;
    const values = Array.from({ length }, (_, index) => numeric(object.lookup(index)));
    if (values.every(Number.isFinite)) return values;
};

export function pageViewport(page, turns = 0) {
    const media = boundsOf(page.getMediaBox());
    const clipped = intersection(media, boundsOf(page.getCropBox()));
    const [left, bottom, right, top] = hasArea(clipped) ? clipped : media;
    const unitValue = numeric(page.node.lookup(name('UserUnit')));
    const unit = Number.isFinite(unitValue) && unitValue > 0 ? unitValue : 1;
    const nativeRotation = page.getRotation().angle;
    const rotation = (((nativeRotation % 90 === 0 ? nativeRotation : 0) + turns) % 360 + 360) % 360;
    const w = right - left;
    const h = top - bottom;
    const swapped = rotation % 180 !== 0;
    const toViewport = [
        (x, y) => [x - left, top - y],
        (x, y) => [y - bottom, x - left],
        (x, y) => [right - x, y - bottom],
        (x, y) => [top - y, right - x],
    ][rotation / 90];
    const toPage = [
        (x, y) => [x + left, top - y],
        (x, y) => [y + left, x + bottom],
        (x, y) => [right - x, y + bottom],
        (x, y) => [right - y, top - x],
    ][rotation / 90];
    return {
        unit, rotation, width: (swapped ? h : w) * unit, height: (swapped ? w : h) * unit,
        convertToViewportPoint: (x, y) => toViewport(x, y).map(coordinate => coordinate * unit),
        convertToPdfPoint: (x, y) => toPage(x / unit, y / unit),
    };
}

export function pdfPoint(viewport, x, y) {
    const [pdfX, pdfY] = viewport.convertToPdfPoint(x, y);
    return { x: pdfX, y: pdfY };
}

function streamText(stream) {
    if (!(stream instanceof PDFRawStream)) return '';
    try { return new TextDecoder().decode(decodePDFRawStream(stream).decode()); }
    catch { return ''; }
}

function originalStreams(page) {
    const contents = page.node.Contents();
    return contents instanceof PDFArray ? Array.from({ length: contents.size() }, (_, index) => contents.lookup(index)) : [contents];
}

const rectangleStroke = /([-+.\d]+)\s+([-+.\d]+)\s+([-+.\d]+)\s+([-+.\d]+)\s+re\s+S\b/g;

export function creatorBannerRectangle(page, legacyCreator) {
    const marked = tuple(page.node.lookup(name('PDFCreatorBanner')), 4);
    if (marked) return marked;
    if (!legacyCreator) return;
    const { x, y, width, height } = page.getMediaBox();
    const side = 5 * pointsPerUnit.mm;
    const edge = 2 * pointsPerUnit.mm;
    const near = (a, b) => Math.abs(a - b) < 0.05;
    for (const stream of originalStreams(page)) {
        for (const match of streamText(stream).matchAll(rectangleStroke)) {
            const [px, py, w, h] = match.slice(1).map(Number);
            const rectangle = normalized([px, py, px + w, py + h]);
            const [left, bottom, right, top] = rectangle;
            if (near(left, x + side) && near(right, x + width - side) && top - bottom <= height / 3 &&
                (near(top, y + height - edge) || near(bottom, y + edge))) return rectangle;
        }
    }
}

const identity = [1, 0, 0, 1, 0, 0];
const axisAligned = ([a, b, c, d]) => (b === 0 && c === 0) || (a === 0 && d === 0);
const transform = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
const transformBounds = (matrix, [x1, y1, x2, y2]) => normalized([...transform(matrix, x1, y1), ...transform(matrix, x2, y2)]);
const product = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [
    a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f,
];
const fontsOrMarkedContent = /%[^\r\n]*|<[^<>]*>|\((?:\\.|[^\\()])*\)|\[[^\]]*\]/gs;
const rectangleOperators = new Set(['f', 'F', 'f*', 'B', 'B*', 'b', 'b*']);
const pathOperators = new Set(['S', 's', 'n', ...rectangleOperators]);
const normalBlend = new Set(['/Normal', '/Compatible']);

function lineRectangle(points) {
    if (points.length !== 4) return;
    const [a, b, c, d] = points;
    const verticalFirst = a[0] === b[0] && b[1] === c[1] && c[0] === d[0] && d[1] === a[1];
    const horizontalFirst = a[1] === b[1] && b[0] === c[0] && c[1] === d[1] && d[0] === a[0];
    if (verticalFirst || horizontalFirst) return normalized([...a, ...c]);
}

function resource(resources, type, key) {
    const category = resources?.lookup(name(type));
    return category instanceof PDFDict && key ? category.lookup(key) : undefined;
}

function graphicsState(state, definition) {
    if (!(definition instanceof PDFDict)) return { ...state, alpha: false, blend: false, mask: false };
    const opacity = definition.lookup(name('ca'));
    const blend = definition.lookup(name('BM'));
    const mask = definition.lookup(name('SMask'));
    return {
        ...state,
        alpha: opacity === undefined ? state.alpha : numeric(opacity) === 1,
        blend: blend === undefined ? state.blend : normalBlend.has(String(blend instanceof PDFArray ? blend.lookup(0) : blend)),
        mask: mask === undefined ? state.mask : String(mask) === '/None',
    };
}

function canPaint(state) {
    return Boolean(state.clip && hasArea(state.clip) && state.alpha && state.blend && state.mask && axisAligned(state.matrix));
}

// Prove rectangular coverage for forms whose paint, transform, and clipping are known.
function appearanceFills(stream, sourceBounds, inheritedResources, active = new Set()) {
    if (active.has(stream) || active.size >= 48 || stream.dict.has(name('Group'))) return [];
    active.add(stream);
    const ownResources = stream.dict.lookup(name('Resources'));
    const resources = ownResources instanceof PDFDict ? ownResources : inheritedResources;
    const result = [];
    const stack = [];
    let state = { matrix: identity, clip: sourceBounds, alpha: true, blend: true, mask: true };
    let points = [];
    let rectangle;
    let unsuitable = false;
    let clipping = false;
    let key;
    let args = [];
    const tokens = streamText(stream).replace(fontsOrMarkedContent, ' ').trim().split(/\s+/);
    for (const op of tokens) {
        if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(op)) {
            args.push(Number(op));
            continue;
        }
        if (op.startsWith('/')) {
            key = name(op.slice(1).replace(/#([\da-f]{2})/gi, (_, code) => String.fromCharCode(parseInt(code, 16))));
            continue;
        }
        if (op === 'q') stack.push(state);
        else if (op === 'Q') state = stack.pop() ?? { ...state, clip: undefined };
        else if (op === 'cm' && args.length === 6) {
            if (rectangle || points.length) unsuitable = true;
            state = { ...state, matrix: product(state.matrix, args) };
        } else if (op === 'gs') state = graphicsState(state, resource(resources, 'ExtGState', key));
        else if (op === 'W' || op === 'W*') clipping = true;
        else if (op === 'Do' && canPaint(state)) {
            const child = resource(resources, 'XObject', key);
            if (child instanceof PDFRawStream && String(child.dict.lookup(name('Subtype'))) === '/Form') {
                const box = tuple(child.dict.lookup(name('BBox')), 4);
                const matrix = product(state.matrix, tuple(child.dict.lookup(name('Matrix')), 6) ?? identity);
                if (box && axisAligned(matrix)) {
                    for (const fill of appearanceFills(child, normalized(box), resources, active)) {
                        const painted = intersection(state.clip, transformBounds(matrix, fill));
                        if (hasArea(painted)) result.push(painted);
                    }
                }
            }
        }
        else if (op === 'BI') break;
        else if (op === 're' && args.length === 4) {
            if (rectangle || points.length) unsuitable = true;
            const [x, y, w, h] = args;
            rectangle = normalized([x, y, x + w, y + h]);
        } else if ((op === 'm' || op === 'l') && args.length === 2) {
            if (rectangle || (op === 'm' && points.length)) unsuitable = true;
            points.push(args);
        } else if (['c', 'v', 'y'].includes(op)) unsuitable = true;
        else if (pathOperators.has(op)) {
            const region = !unsuitable && axisAligned(state.matrix) ? rectangle ?? lineRectangle(points) : undefined;
            const bounded = region && state.clip ? intersection(state.clip, transformBounds(state.matrix, region)) : undefined;
            if (bounded && canPaint(state) && rectangleOperators.has(op) && hasArea(bounded)) result.push(bounded);
            if (clipping) {
                state = { ...state, clip: bounded };
                clipping = false;
            }
            points = [];
            rectangle = undefined;
            unsuitable = false;
        }
        args = [];
        key = undefined;
    }
    active.delete(stream);
    return result;
}

function pageAppearance(annotation) {
    if (!(annotation instanceof PDFDict)) return [];
    const flags = numeric(annotation.lookup(name('F'))) ?? 0;
    const opacity = numeric(annotation.lookup(name('CA'))) ?? 1;
    if ((flags & (1 | 2 | 32)) || opacity !== 1) return [];
    const rectValues = tuple(annotation.lookup(name('Rect')), 4);
    const normal = annotation.lookup(name('AP'));
    const appearance = normal instanceof PDFDict ? normal.lookup(name('N')) : undefined;
    if (!rectValues || !(appearance instanceof PDFRawStream) || appearance.dict.has(name('Group'))) return [];
    const sourceBounds = tuple(appearance.dict.lookup(name('BBox')), 4);
    const matrix = tuple(appearance.dict.lookup(name('Matrix')), 6) ?? identity;
    if (!sourceBounds || !axisAligned(matrix)) return [];
    const box = normalized(sourceBounds);
    const full = transformBounds(matrix, box);
    const rect = normalized(rectValues);
    if (!hasArea(full) || !hasArea(rect)) return [];
    const xScale = (rect[2] - rect[0]) / (full[2] - full[0]);
    const yScale = (rect[3] - rect[1]) / (full[3] - full[1]);
    return appearanceFills(appearance, box).map(fill => {
        const [left, bottom, right, top] = transformBounds(matrix, fill);
        return [rect[0] + (left - full[0]) * xScale, rect[1] + (bottom - full[1]) * yScale,
            rect[0] + (right - full[0]) * xScale, rect[1] + (top - full[1]) * yScale];
    });
}

export function pageOpaqueAreas(page) {
    const annotations = page.node.Annots();
    if (!(annotations instanceof PDFArray)) return [];
    return Array.from({ length: annotations.size() }, (_, index) => annotations.lookup(index)).flatMap(pageAppearance);
}

export function obscured(viewport, areas, [left, top, right, bottom]) {
    const clipped = intersection([0, 0, viewport.width, viewport.height], normalized([left, top, right, bottom]));
    if (!hasArea(clipped)) return false;
    const [x, y, x2, y2] = clipped;
    const target = normalized([...viewport.convertToPdfPoint(x, y), ...viewport.convertToPdfPoint(x2, y2)]);
    return areas.some(area => contains(area, target));
}
