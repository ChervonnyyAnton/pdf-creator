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

const streamTextLimit = 4 * 1024 ** 2;

function streamText(stream) {
    if (!(stream instanceof PDFRawStream)) return '';
    try {
        // Decode lazily and give up on oversized streams: a small compressed stream can expand without bound.
        const bytes = decodePDFRawStream(stream).getBytes(streamTextLimit + 1);
        return bytes.length > streamTextLimit ? '' : new TextDecoder().decode(bytes);
    } catch { return ''; }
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
const pointsBounds = points => points.reduce(([x1, y1, x2, y2], [x, y]) =>
    [Math.min(x1, x), Math.min(y1, y), Math.max(x2, x), Math.max(y2, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const transformBounds = (matrix, [x1, y1, x2, y2]) => pointsBounds([
    transform(matrix, x1, y1), transform(matrix, x2, y1), transform(matrix, x1, y2), transform(matrix, x2, y2),
]);
const product = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [
    a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f,
];
function inverse([a, b, c, d, e, f]) {
    const determinant = a * d - b * c;
    if (!Number.isFinite(determinant) || determinant === 0) return;
    const values = [d, -b, -c, a, c * f - d * e, b * e - a * f].map(value => value / determinant);
    if (values.every(Number.isFinite)) return values;
}

const fontsOrMarkedContent = /%[^\r\n]*|<[^<>]*>|\((?:\\.|[^\\()])*\)|\[[^\]]*\]/gs;
const fillOperators = new Set(['f', 'F', 'f*', 'B', 'B*', 'b', 'b*']);
const pathOperators = new Set(['S', 's', 'n', ...fillOperators]);
const normalBlend = new Set(['/Normal', '/Compatible']);
const pointEquals = ([x, y], [a, b]) => x === a && y === b;
const maximumSubdivision = 18;

function lineRectangle(points) {
    if (points.length !== 4) return;
    const [a, b, c, d] = points;
    const verticalFirst = a[0] === b[0] && b[1] === c[1] && c[0] === d[0] && d[1] === a[1];
    const horizontalFirst = a[1] === b[1] && b[0] === c[0] && c[1] === d[1] && d[0] === a[0];
    if (verticalFirst || horizontalFirst) return normalized([...a, ...c]);
}

function rectanglePath(bounds) {
    return { bounds, rectangle: true, covers: target => contains(bounds, target) };
}

function transformedArea(area, matrix, clip) {
    const reverse = inverse(matrix);
    if (!reverse) return;
    const bounds = intersection(clip, transformBounds(matrix, area.bounds));
    if (!hasArea(bounds)) return;
    if (area.rectangle && axisAligned(matrix)) return rectanglePath(bounds);
    // For skewed transforms, checking the enclosing box of the inverse image is conservative.
    return { bounds, covers: target => contains(bounds, target) && area.covers(transformBounds(reverse, target)) };
}

function splitSegment(segment) {
    const first = [segment[0]];
    const last = [segment.at(-1)];
    for (let level = segment; level.length > 1;) {
        level = level.slice(1).map(([x, y], index) => [(level[index][0] + x) / 2, (level[index][1] + y) / 2]);
        first.push(level[0]);
        last.push(level.at(-1));
    }
    return [first, last.reverse()];
}

function touches(segment, [x1, y1, x2, y2], depth = 0) {
    const [left, bottom, right, top] = pointsBounds(segment);
    if (right < x1 || top < y1 || left > x2 || bottom > y2) return false;
    if ([segment[0], segment.at(-1)].some(([x, y]) => x >= x1 && x <= x2 && y >= y1 && y <= y2)) return true;
    // A Bézier stays inside the convex hull of its control points. If subdivision
    // cannot exclude the boundary, do not claim that every point is painted.
    if (depth === maximumSubdivision) return true;
    return splitSegment(segment).some(half => touches(half, [x1, y1, x2, y2], depth + 1));
}

function rayCrossing(segment, x, y, depth = 0) {
    const [left, bottom, right, top] = pointsBounds(segment);
    if (right < x || y < bottom || y >= top) return 0;
    if (left > x) return Number(segment[0][1] <= y) - Number(segment.at(-1)[1] <= y);
    if (depth === maximumSubdivision) return NaN;
    const [first, last] = splitSegment(segment);
    return rayCrossing(first, x, y, depth + 1) + rayCrossing(last, x, y, depth + 1);
}

function filledPath(subpaths, evenOdd) {
    // Filling also closes open subpaths, unlike painting a stroke.
    for (const path of subpaths) closePath(path);
    const segments = subpaths.flatMap(path => path.segments);
    if (!segments.length) return;
    const bounds = pointsBounds(segments.flat());
    if (!hasArea(bounds)) return;
    return { bounds, covers(target) {
        if (!contains(bounds, target) || segments.some(segment => touches(segment, target))) return false;
        const [x1, y1, x2, y2] = target;
        const winding = segments.reduce((count, segment) => count + rayCrossing(segment, (x1 + x2) / 2, (y1 + y2) / 2), 0);
        return Number.isFinite(winding) && (evenOdd ? Math.abs(winding) % 2 === 1 : winding !== 0);
    } };
}

function pathRectangle(subpaths) {
    if (subpaths.length !== 1) return;
    const [{ start, segments }] = subpaths;
    if (segments.length < 3 || segments.length > 4 || segments.some(segment => segment.length !== 2)) return;
    if (segments.length === 4 && !pointEquals(segments[3][1], start)) return;
    return lineRectangle([start, ...segments.slice(0, 3).map(segment => segment[1])]);
}

function resource(resources, type, key) {
    const category = resources?.lookup(name(type));
    return category instanceof PDFDict && key ? category.lookup(key) : undefined;
}

function usesPattern(resources, key) {
    const colorSpace = resource(resources, 'ColorSpace', key) ?? key;
    return String(colorSpace instanceof PDFArray ? colorSpace.lookup(0) : colorSpace) === '/Pattern';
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
    return Boolean(state.clip && hasArea(state.clip) && state.alpha && state.blend && state.mask);
}

function closePath(path) {
    if (path && !pointEquals(path.start, path.end)) {
        path.segments.push([path.end, path.start]);
        path.end = path.start;
    }
}

async function flateMatchesSize(data, expected) {
    if (typeof DecompressionStream !== 'function') return false;
    let offset = 0;
    const source = new ReadableStream({ pull(controller) {
        if (offset >= data.length) controller.close();
        else {
            const chunk = data.subarray(offset, offset + 4096);
            offset += chunk.length;
            controller.enqueue(chunk);
        }
    } });
    const reader = source.pipeThrough(new DecompressionStream('deflate')).getReader();
    let size = 0;
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) return size === expected;
            size += value.byteLength;
            if (size > expected) {
                await reader.cancel();
                return false;
            }
        }
    } catch { return false; }
    finally { reader.releaseLock(); }
}

async function imageArea(image) {
    const dict = image.dict;
    const filter = dict.lookup(name('Filter'));
    if ((filter && String(filter) !== '/FlateDecode') || dict.has(name('DecodeParms')) || dict.has(name('Mask')) ||
        dict.has(name('SMask')) || String(dict.lookup(name('ImageMask'))) === 'true' || numeric(dict.lookup(name('SMaskInData')))) return;
    const width = numeric(dict.lookup(name('Width')));
    const height = numeric(dict.lookup(name('Height')));
    const bits = numeric(dict.lookup(name('BitsPerComponent')));
    const channels = { '/DeviceGray': 1, '/DeviceRGB': 3, '/DeviceCMYK': 4 }[String(dict.lookup(name('ColorSpace')))];
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
        ![1, 2, 4, 8, 16].includes(bits) || !channels) return;
    const length = Math.ceil(width * channels * bits / 8) * height;
    // Unknown, malformed, or oversized image samples cannot prove occlusion.
    if (length > 16 * 1024 ** 2) return;
    const data = image.getContents();
    if (filter ? await flateMatchesSize(data, length) : data.length === length) return rectanglePath([0, 0, 1, 1]);
}

// Prove coverage for appearances whose paint, transform, and clipping are known.
// Form XObjects can call each other many times per level; the budget bounds the total work per appearance.
async function appearanceFills(stream, sourceBounds, inheritedResources, active = new Set(), budget = { forms: 256 }) {
    if (active.has(stream) || active.size >= 48 || budget.forms-- <= 0 || stream.dict.has(name('Group'))) return [];
    active.add(stream);
    const ownResources = stream.dict.lookup(name('Resources'));
    const resources = ownResources instanceof PDFDict ? ownResources : inheritedResources;
    const result = [];
    const stack = [];
    let state = { matrix: identity, clip: sourceBounds, alpha: true, blend: true, mask: true, pattern: false };
    let subpaths = [];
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
        else if (op === 'Q') {
            const restored = stack.pop() ?? { ...state, clip: undefined };
            if (subpaths.length && restored.matrix !== state.matrix) unsuitable = true;
            state = restored;
        }
        else if (op === 'cm' && args.length === 6) {
            if (subpaths.length) unsuitable = true;
            state = { ...state, matrix: product(state.matrix, args) };
        } else if (op === 'gs') state = graphicsState(state, resource(resources, 'ExtGState', key));
        else if (op === 'cs') state = { ...state, pattern: usesPattern(resources, key) };
        else if (op === 'g' || op === 'rg' || op === 'k') state = { ...state, pattern: false };
        else if (op === 'W' || op === 'W*') clipping = true;
        else if (op === 'Do' && canPaint(state)) {
            const child = resource(resources, 'XObject', key);
            if (child instanceof PDFRawStream) {
                const subtype = String(child.dict.lookup(name('Subtype')));
                if (subtype === '/Form') {
                    const box = tuple(child.dict.lookup(name('BBox')), 4);
                    const matrix = product(state.matrix, tuple(child.dict.lookup(name('Matrix')), 6) ?? identity);
                    if (box) for (const fill of await appearanceFills(child, normalized(box), resources, active, budget)) {
                        const painted = transformedArea(fill, matrix, state.clip);
                        if (painted) result.push(painted);
                    }
                } else if (subtype === '/Image') {
                    const pixels = await imageArea(child);
                    const painted = pixels && transformedArea(pixels, state.matrix, state.clip);
                    if (painted) result.push(painted);
                }
            }
        } else if (op === 'BI') break;
        else if (op === 're' && args.length === 4 && args.every(Number.isFinite)) {
            const [x, y, w, h] = args;
            const start = [x, y];
            const vertices = [start, [x + w, y], [x + w, y + h], [x, y + h], start];
            subpaths.push({ start, end: start, segments: vertices.slice(1).map((vertex, index) => [vertices[index], vertex]) });
        } else if (op === 'm' && args.length === 2 && args.every(Number.isFinite)) {
            subpaths.push({ start: args, end: args, segments: [] });
        } else if (op === 'h') closePath(subpaths.at(-1));
        else if (['l', 'c', 'v', 'y'].includes(op)) {
            const path = subpaths.at(-1);
            const length = { l: 2, c: 6, v: 4, y: 4 }[op];
            if (!path || args.length !== length || !args.every(Number.isFinite)) unsuitable = true;
            else {
                const end = args.slice(-2);
                const segment = op === 'l' ? [path.end, end] : [path.end,
                    op === 'v' ? path.end : args.slice(0, 2), op === 'y' ? end : args.slice(-4, -2), end];
                path.segments.push(segment);
                path.end = end;
            }
        } else if (op === 'm' || op === 're') unsuitable = true;
        else if (pathOperators.has(op)) {
            if (op === 'b' || op === 'b*') closePath(subpaths.at(-1));
            const rectangle = !unsuitable ? pathRectangle(subpaths) : undefined;
            if (!unsuitable && !state.pattern && canPaint(state) && fillOperators.has(op)) {
                const fill = rectangle ? rectanglePath(rectangle) : filledPath(subpaths, op.endsWith('*'));
                const painted = fill && transformedArea(fill, state.matrix, state.clip);
                if (painted) result.push(painted);
            }
            if (clipping) {
                const bounded = rectangle && state.clip && axisAligned(state.matrix)
                    ? intersection(state.clip, transformBounds(state.matrix, rectangle)) : undefined;
                state = { ...state, clip: bounded };
                clipping = false;
            }
            subpaths = [];
            unsuitable = false;
        }
        args = [];
        key = undefined;
    }
    active.delete(stream);
    return result;
}

async function pageAppearance(annotation) {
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
    if (!sourceBounds || !inverse(matrix)) return [];
    const box = normalized(sourceBounds);
    const full = transformBounds(matrix, box);
    const rect = normalized(rectValues);
    if (!hasArea(full) || !hasArea(rect)) return [];
    const xScale = (rect[2] - rect[0]) / (full[2] - full[0]);
    const yScale = (rect[3] - rect[1]) / (full[3] - full[1]);
    const placement = product([xScale, 0, 0, yScale, rect[0] - full[0] * xScale, rect[1] - full[1] * yScale], matrix);
    return (await appearanceFills(appearance, box)).map(fill => transformedArea(fill, placement, rect)).filter(Boolean);
}

export async function pageOpaqueAreas(page) {
    const annotations = page.node.Annots();
    if (!(annotations instanceof PDFArray)) return [];
    const areas = [];
    for (const [index] of annotations.asArray().entries()) {
        for (const area of await pageAppearance(annotations.lookup(index))) areas.push(area);
    }
    return areas;
}

function rectanglesCover(areas, [left, bottom, right, top]) {
    const rectangles = areas.filter(area => area.rectangle)
        .map(area => intersection(area.bounds, [left, bottom, right, top])).filter(hasArea);
    if (rectangles.length < 2) return false;
    const edges = [...new Set([left, right, ...rectangles.flatMap(rectangle => [rectangle[0], rectangle[2]])])].sort((a, b) => a - b);
    rectangles.sort((a, b) => a[1] - b[1]);
    // Inside each horizontal interval the participating rectangles stay constant.
    for (let index = 1; index < edges.length; index++) {
        let filledTo = bottom;
        for (const [x1, y1, x2, y2] of rectangles) {
            if (y1 > filledTo) break;
            if (x1 <= edges[index - 1] && x2 >= edges[index]) filledTo = Math.max(filledTo, y2);
            if (filledTo >= top) break;
        }
        if (filledTo < top) return false;
    }
    return true;
}

export function obscured(viewport, areas, [left, top, right, bottom]) {
    const clipped = intersection([0, 0, viewport.width, viewport.height], normalized([left, top, right, bottom]));
    if (!hasArea(clipped)) return false;
    const [x, y, x2, y2] = clipped;
    const target = normalized([...viewport.convertToPdfPoint(x, y), ...viewport.convertToPdfPoint(x2, y2)]);
    return areas.some(area => area.covers(target)) || rectanglesCover(areas, target);
}
