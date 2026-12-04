import fontkit from '@pdf-lib/fontkit';
import bidiFactory from 'bidi-js';
import {
    PDFHexString, PDFOperator, PDFName, beginText, breakTextIntoLines, concatTransformationMatrix, degrees,
    endMarkedContent, endText, isStandardFont, popGraphicsState, pushGraphicsState, setFillingRgbColor,
    setFontAndSize, setTextMatrix, showText,
} from 'pdf-lib';
import { editorFontBytes } from './assets.mjs';
import { fonts, pdfColor } from './edit-config.mjs';
import { creatorBannerRectangle, pdfPoint } from './edit-geometry.mjs';

const bidi = bidiFactory();
const bidiText = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Nko}\p{Bidi_Control}]/u;
const bidiControls = /\p{Bidi_Control}/gu;
const bidiScripts = /\p{Script_Extensions=Arabic}[\p{Script_Extensions=Arabic}\p{Join_Control}]*|\p{Script_Extensions=Hebrew}+|\p{Script_Extensions=Nko}[\p{Script_Extensions=Nko}\p{Join_Control}]*|[^\p{Script_Extensions=Arabic}\p{Script_Extensions=Hebrew}\p{Script_Extensions=Nko}]+/gu;
const unicodeFonts = new WeakMap();

async function fontFor(document, cache, face, text) {
    let font = cache.get(face);
    if (!font) {
        font = await document.embedFont(fonts[face]);
        cache.set(face, font);
    }
    const supported = (font, content) => {
        const codepoints = new Set(font.getCharacterSet());
        return Array.from(content).every(char => char === '\n' || codepoints.has(char.codePointAt(0)));
    };
    if (supported(font, text)) return font;

    let unicode = cache.get('unicode');
    if (!unicode) {
        const bytes = editorFontBytes();
        const source = fontkit.create(bytes);
        const adapted = Object.create(source);
        let glyphRun;
        // Use pdf-lib's normal subset encoder for runs we shaped with an explicit direction.
        adapted.layout = (text, features) => glyphRun || source.layout(text, features);
        document.registerFontkit({ create: () => adapted });
        unicode = await document.embedFont(bytes, { subset: true });
        unicodeFonts.set(unicode, {
            source,
            encode(run) {
                glyphRun = run;
                try {
                    return unicode.encodeText('').asString();
                } finally {
                    glyphRun = undefined;
                }
            }
        });
        cache.set('unicode', unicode);
    }
    if (!supported(unicode, text.replace(bidiControls, ''))) throw new Error('The PDF font does not contain some of the characters.');
    return unicode;
}

function drawnTextWidth(font, text, size) {
    if (!isStandardFont(font.name)) return font.widthOfTextAtSize(text, size);
    // Standard-font Tj output uses glyph advances without pair kerning.
    let width = 0;
    for (const glyph of text) width += font.widthOfTextAtSize(glyph, size);
    return width;
}

function shapeBidiLine(font, paragraph, embedding, start, length) {
    const end = start + length - 1;
    const visual = Array.from({ length }, (_, index) => start + index);
    for (const [first, last] of bidi.getReorderSegments(paragraph, embedding, start, end)) {
        let left = first - start;
        let right = last - start;
        while (left < right) {
            [visual[left], visual[right]] = [visual[right], visual[left]];
            left++;
            right--;
        }
    }
    const mirrored = bidi.getMirroredCharactersMap(paragraph, embedding.levels, start, end);
    const glyphs = [];
    const positions = [];
    for (let cursor = 0; cursor < visual.length;) {
        const first = visual[cursor++];
        const rtl = embedding.levels[first] % 2;
        const step = 1 - 2 * rtl;
        let last = first;
        while (visual[cursor] === last + step && embedding.levels[visual[cursor]] % 2 === rtl) {
            last = visual[cursor++];
        }
        const offset = Math.min(first, last);
        const text = paragraph.slice(offset, Math.max(first, last) + 1)
            .replace(/\p{Bidi_Mirrored}/gu, (char, index) => mirrored.get(offset + index) ?? char)
            .replace(bidiControls, '');
        // A direction run can contain multiple scripts, each with its own OpenType rules.
        const parts = Array.from(text.matchAll(bidiScripts), ([part]) => part);
        if (rtl) parts.reverse();
        for (const part of parts) {
            const run = font.layout(part, undefined, undefined, undefined, rtl ? 'rtl' : 'ltr');
            for (const glyph of run.glyphs) glyphs.push(glyph);
            for (const position of run.positions) positions.push(position);
        }
    }
    return { glyphs, positions };
}

function bidiLineWidth(font, paragraph, embedding, start, length, size) {
    const { source } = unicodeFonts.get(font);
    const run = shapeBidiLine(source, paragraph, embedding, start, length);
    return run.positions.reduce((width, position) => width + position.xAdvance, 0) * size / source.unitsPerEm;
}

function fontAscent(font, size) {
    const source = unicodeFonts.get(font)?.source;
    // pdf-lib 1.17.1 subtracts the custom font's raw descent from a scaled height.
    return source ? source.ascent * size / source.unitsPerEm : font.heightAtSize(size, { descender: false });
}

function drawBidiText(document, page, font, edit, color) {
    const { source, encode } = unicodeFonts.get(font);
    const fontKey = page.node.newFontDictionary(font.name, font.ref);
    const angle = edit.angle * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const em = edit.size / source.unitsPerEm;
    const { x: originX, y: originY } = edit.position;
    for (const [index, line] of edit.lines.entries()) {
        const y = -index * edit.size * 1.2;
        if (!line.embedding) {
            page.drawText(line.text, {
                x: originX - sin * y, y: originY + cos * y,
                size: edit.size, font, color, rotate: degrees(edit.angle)
            });
            continue;
        }
        const run = shapeBidiLine(source, line.paragraph, line.embedding, line.start, line.text.length);
        const encoded = encode(run);
        // Keep the logical Unicode text available to PDF readers alongside its visual glyphs.
        const properties = document.context.obj({ ActualText: PDFHexString.fromText(line.text) });
        const operators = [pushGraphicsState(),
            concatTransformationMatrix(cos, sin, -sin, cos, originX, originY),
            PDFOperator.of('BDC', [PDFName.of('Span'), properties]), beginText(),
            setFillingRgbColor(color.red, color.green, color.blue), setFontAndSize(fontKey, edit.size)];
        let x = 0;
        for (const [i, position] of run.positions.entries()) {
            operators.push(setTextMatrix(1, 0, 0, 1, (x + position.xOffset) * em, y + position.yOffset * em),
                showText(PDFHexString.of(encoded.slice(i * 4, i * 4 + 4))));
            x += position.xAdvance;
        }
        page.pushOperators(...operators, endText(), endMarkedContent(), popGraphicsState());
    }
}

function arrowHead(start, end, maximumLength) {
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const length = Math.min(maximumLength, Math.hypot(end.x - start.x, end.y - start.y) / 3);
    return [angle - Math.PI / 6, angle + Math.PI / 6].map(direction => ({
        x: end.x - length * Math.cos(direction), y: end.y - length * Math.sin(direction)
    }));
}

async function drawEdit(document, page, cache, edit) {
    const color = pdfColor(edit.color);
    if (edit.type === 'text') {
        const font = await fontFor(document, cache, edit.face, edit.text);
        if (edit.lines.some(line => line.embedding)) {
            drawBidiText(document, page, font, edit, color);
            return;
        }
        page.drawText(edit.text, {
            ...edit.position,
            size: edit.size,
            lineHeight: edit.size * 1.2,
            font,
            color,
            rotate: degrees(edit.angle)
        });
        return;
    }

    const { start, end } = edit;
    if (edit.type === 'underline') {
        page.drawLine({ start, end, color, thickness: 1.5 / edit.unit });
        return;
    }
    if (edit.type === 'shape' && edit.shape === 'arrow') {
        const line = (from, to) => page.drawLine({ start: from, end: to, color, thickness: 2 / edit.unit });
        line(start, end);
        for (const tail of arrowHead(start, end, 10 / edit.unit)) line(tail, end);
        return;
    }

    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(start.x - end.x);
    const height = Math.abs(start.y - end.y);
    if (edit.type === 'highlight') {
        page.drawRectangle({ x, y, width, height, color, opacity: edit.opacity });
        return;
    }

    const paint = {
        color: edit.fillColor ? pdfColor(edit.fillColor) : undefined,
        borderColor: color, borderWidth: 2 / edit.unit,
    };
    if (edit.shape === 'circle') {
        page.drawEllipse({ x: x + width / 2, y: y + height / 2, xScale: width / 2, yScale: height / 2, ...paint });
    } else {
        page.drawRectangle({ x, y, width, height, ...paint });
    }
}

function bannerLayout(viewport, unit, font, settings, textWidth, sourceBanner) {
    const width = viewport.width / unit;
    const height = viewport.height / unit;
    const inset = Math.min(4 / unit, width / 12, height / 12);
    const full = { left: inset, right: width - inset, top: inset, bottom: height - inset };
    function fit(slot, atBottom) {
        const available = slot.right - slot.left;
        const capacity = slot.bottom - slot.top;
        const bannerWidth = Math.min(available, settings.widthPoints > 0
            ? settings.widthPoints / unit
            : available * settings.widthFraction);
        const padding = Math.min(settings.padding / unit, bannerWidth / 4, height / 12, capacity / 4);
        const size = Math.min(settings.size / unit, height / 5,
            (bannerWidth - 2 * padding) / Math.max(1, textWidth),
            (capacity - 2 * padding) / font.heightAtSize(1));
        const ascent = fontAscent(font, size);
        const textOffset = Math.max(padding, font.heightAtSize(size) - ascent);
        const bannerHeight = ascent + padding + textOffset;
        const bottom = atBottom ? slot.bottom : slot.top + bannerHeight;
        const center = (slot.left + slot.right) / 2;
        return { left: center - bannerWidth / 2, center, bottom, bannerWidth, bannerHeight, textOffset, size };
    }
    const preferred = fit(full, settings.bottom);
    if (!sourceBanner) return preferred;
    const [x1, y1] = viewport.convertToViewportPoint(sourceBanner[0], sourceBanner[1]);
    const [x2, y2] = viewport.convertToViewportPoint(sourceBanner[2], sourceBanner[3]);
    const occupied = { left: Math.min(x1, x2) / unit, right: Math.max(x1, x2) / unit,
        top: Math.min(y1, y2) / unit, bottom: Math.max(y1, y2) / unit };
    const gap = 1 / unit;
    const overlaps = layout => layout.left < occupied.right + gap && layout.left + layout.bannerWidth > occupied.left - gap &&
        layout.bottom - layout.bannerHeight < occupied.bottom + gap && layout.bottom > occupied.top - gap;
    if (!overlaps(preferred)) return preferred;
    const opposite = fit(full, !settings.bottom);
    if (!overlaps(opposite)) return opposite;

    const free = [
        { ...full, right: occupied.left - gap },
        { ...full, left: occupied.right + gap },
        { ...full, bottom: occupied.top - gap },
        { ...full, top: occupied.bottom + gap }
    ].filter(slot => slot.left < slot.right && slot.top < slot.bottom)
        .map(slot => fit(slot, settings.bottom)).sort((a, b) => b.size - a.size);
    if (!free.length) throw new Error('There is no room for another disclaimer on this page');
    return free[0];
}

function fitAnnotationText(text, font, size, width, above, below) {
    const measure = line => drawnTextWidth(font, line, size);
    const noSpace = () => new Error('There is not enough room for the text. Choose another position or a smaller font.');
    const lines = [];
    for (const paragraph of text.split('\n')) {
        if (!paragraph) {
            lines.push({ text: '' });
            continue;
        }
        const embedding = bidiText.test(paragraph) && bidi.getEmbeddingLevels(paragraph);
        let start = 0;
        const append = text => {
            lines.push({ text, paragraph, embedding, start });
            start += text.length;
        };
        const measureAt = (text, offset = start) => {
            if (!embedding) return measure(text);
            return bidiLineWidth(font, paragraph, embedding, offset, text.length, size);
        };
        for (const line of breakTextIntoLines(paragraph, [' '], width, measure)) {
            if (measureAt(line) <= width) {
                append(line);
                continue;
            }
            // pdf-lib leaves unbroken URLs and identifiers on one overflowing line.
            let chunk = '';
            for (const { segment } of new Intl.Segmenter().segment(line)) {
                if (measureAt(segment, start + chunk.length) > width) throw noSpace();
                if (chunk && measureAt(chunk + segment) > width) {
                    append(chunk);
                    chunk = '';
                }
                chunk += segment;
            }
            append(chunk);
        }
    }
    const ascent = fontAscent(font, size);
    const descent = font.heightAtSize(size) - ascent;
    if (ascent > above || (lines.length - 1) * size * 1.2 + descent > below) throw noSpace();
    return lines;
}


export async function drawDisclaimer(document, pages, viewports, cache, settings, legacyCreator) {
    const text = settings.text.replaceAll('🚫', '⊘').replace(/[\u0000\uFE0F]/g, '');
    const font = await fontFor(document, cache, 'helvetica', text);
    const color = pdfColor(settings.color);
    const embedding = bidiText.test(text) && bidi.getEmbeddingLevels(text);
    const textWidth = embedding ? bidiLineWidth(font, text, embedding, 0, text.length, 1) : drawnTextWidth(font, text, 1);
    for (const [index, page] of pages.entries()) {
        const viewport = viewports[index];
        const { unit, rotation: angle } = viewport;
        const sourceBanner = creatorBannerRectangle(page, legacyCreator);
        const { left, center, bottom, bannerWidth, bannerHeight, textOffset, size } =
            bannerLayout(viewport, unit, font, settings, textWidth, sourceBanner);
        const rotate = degrees(angle);
        page.drawRectangle({
            ...pdfPoint(viewport, left * unit, bottom * unit),
            width: bannerWidth, height: bannerHeight, color: settings.background, borderColor: color,
            borderWidth: 0.8 / unit, opacity: settings.opacity, rotate,
        });
        const position = pdfPoint(viewport, (center - textWidth * size / 2) * unit, (bottom - textOffset) * unit);
        if (embedding) {
            drawBidiText(document, page, font, {
                lines: [{ text, paragraph: text, embedding, start: 0 }], position, size, angle,
            }, color);
        } else {
            page.drawText(text, { ...position, size, color, font, rotate });
        }
    }
}

export { arrowHead, bidi, bidiControls, bidiLineWidth, drawEdit, drawnTextWidth, fitAnnotationText, fontAscent, fontFor };
