import { jsPDF } from 'jspdf';
import { __createTable, autoTable } from 'jspdf-autotable';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { creatorFonts } from './assets.mjs';
import {
    calcTotals, documentValues, fmtDate, fmtMoney, interpolate, invoiceDownloadName,
    prepareDocument, starterTemplate
} from './templates.mjs';

const documentRegions = ['header', 'body', 'footer'];

const layoutStyles = {
    heading: { size: 19, bold: true, color: '#22663f' },
    label: { size: 11, bold: true, color: '#22663f' },
    small: { size: 8, bold: false, color: '#47554c' },
    notice: { size: 8, bold: true, color: '#a23030' },
    normal: { size: 10, bold: false, color: '#202020' }
};

function invoiceTable(template, items, totals, columns, labels, currency) {
    const headers = [labels.position ?? 'No.', ...columns.map(column => column.heading ?? column.label), labels.lineTotal ?? 'Total'];
    const rows = items.map((item, index) => {
        const line = totals.lines[index];
        const cells = columns.map(column => {
            if (column.id === 'price') return fmtMoney(item.price, template, currency);
            if (column.id === 'vat') return Number.isFinite(line.rate) ? line.rate + '%' : '—';
            return item[column.id] ?? '';
        });
        return [index + 1, ...cells, line.gross === null ? '—' : fmtMoney(line.gross, template, currency)];
    });
    // Numbers line up on the right, as in the draft.
    const right = [0, ...columns.flatMap((column, index) => ['qty', 'price'].includes(column.id) ? [index + 1] : []), headers.length - 1];
    return { headers, rows, right };
}

function resolveDocumentLayout(template, data, toggles) {
    const values = documentValues(template, data);
    const items = data.items;
    const columns = template.lineItems.columns;
    const labels = template.lineItems.labels ?? {};
    const totals = template.lineItems.invoice ? calcTotals(items) : undefined;
    function resolve(value, inherited = false) {
        if (value === null) return null;
        const node = typeof value === 'string' ? { text: value } : value;
        const singleLine = inherited || node.singleLine === true;
        if (node.when && !(toggles.get(node.when) ?? data.fields[node.when])) return null;
        if (node.columns) {
            const cells = node.columns.map(cell => resolve(cell, singleLine));
            return cells.some(Boolean) ? { columns: cells } : null;
        }
        if (node.sections) {
            const sections = node.sections.map(section => resolve(section, singleLine)).filter(Boolean);
            return sections.length ? { sections } : null;
        }
        if (node.table) {
            const grid = totals ? invoiceTable(template, items, totals, columns, labels, data.currency) : {
                headers: columns.map(column => column.heading ?? column.label),
                rows: items.map(item => columns.map(column => column.options?.find(option =>
                    String(option.value) === item[column.id])?.label ?? item[column.id]))
            };
            return { table: grid };
        }
        if (node.totals) {
            const manual = data.totals;
            const taxLines = manual?.tax !== undefined
                ? [{ text: (labels.tax ?? 'VAT') + ': ' + fmtMoney(manual.tax, template, data.currency), align: node.align, singleLine }]
                : totals.taxes.map(([rate, amount]) => ({ text: (labels.tax ?? 'VAT') + ' (' + rate + '%): ' + fmtMoney(amount, template, data.currency), align: node.align, singleLine }));
            return { invoiceTotals: true, sections: [
                { text: (labels.subtotal ?? 'Subtotal') + ': ' + fmtMoney(manual?.subtotal ?? totals.subtotal, template, data.currency), align: node.align, singleLine },
                ...taxLines,
                { text: (labels.total ?? 'Grand total') + ': ' + fmtMoney(manual?.total ?? totals.total, template, data.currency), style: 'label', align: node.align, singleLine }
            ] };
        }
        if (node.customFields) return data.customFields.length ? { sections: data.customFields.map(field => ({
            text: field.name + ': ' + field.value, style: 'small', singleLine
        })) } : null;
        const text = interpolate(node.text, values).trim();
        return text ? { ...node, text, singleLine } : null;
    }
    return Object.fromEntries(documentRegions.map(region => [region, resolve({ sections: template.source.layout[region] })]));
}

function usesDocumentItems(layout) {
    function contains(node) {
        return Boolean(node && (node.table || node.invoiceTotals || (node.columns ?? node.sections ?? []).some(contains)));
    }
    return Object.values(layout).some(contains);
}

function resolveDeliveryNoteLayout(template, data, toggles, deliveryNote, today) {
    const values = documentValues(template, data);
    const rawDate = deliveryNote.date || (/^\d{4}-\d{2}-\d{2}$/.test(data.fields.invDate ?? '') ? data.fields.invDate : today);
    const dateText = fmtDate(rawDate, template.source.locale);
    const numberText = deliveryNote.number || (values.invNumber ? 'LS-' + values.invNumber : 'LS-001');
    const headerSections = [
        ...(toggles.get('disclaimer') ? [{ text: 'TEST — Muster-Lieferschein', style: 'notice', align: 'center', singleLine: false }] : []),
        { text: 'Lieferschein', style: 'heading', singleLine: false }
    ];
    const bodySections = [];
    const senderSections = [
        values.fromName && { text: values.fromName, singleLine: true },
        values.fromAddress && { text: values.fromAddress, singleLine: true },
        values.fromTax && { text: 'UID: ' + values.fromTax, singleLine: true }
    ].filter(Boolean);
    if (senderSections.length) {
        bodySections.push({ columns: [null, { sections: [{ text: 'Absender', style: 'label', singleLine: true }, ...senderSections] }] });
    }
    const recipientSections = [
        values.toName && { text: values.toName, singleLine: true },
        values.toAddress && { text: values.toAddress, singleLine: true }
    ].filter(Boolean);
    if (deliveryNote.address) {
        bodySections.push({
            columns: [
                recipientSections.length ? { sections: [{ text: 'Empfänger', style: 'label', singleLine: true }, ...recipientSections] } : null,
                { sections: [{ text: 'Lieferanschrift', style: 'label', singleLine: true }, { text: deliveryNote.address, singleLine: true }] }
            ]
        });
    } else if (recipientSections.length) {
        bodySections.push({
            columns: [{ sections: [{ text: 'Lieferanschrift', style: 'label', singleLine: true }, ...recipientSections] }]
        });
    }
    const detailSections = [
        { text: 'Lieferscheindaten', style: 'label', singleLine: true },
        { text: 'Lieferscheinnummer: ' + numberText, singleLine: true },
        { text: 'Lieferdatum: ' + dateText, singleLine: true },
        values.invNumber && { text: 'Rechnungsnummer: ' + values.invNumber, singleLine: true },
        values.invDate && { text: 'Rechnungsdatum: ' + values.invDate, singleLine: true },
        values.reference && { text: 'Referenz: ' + values.reference, singleLine: true }
    ].filter(Boolean);
    bodySections.push({ columns: [{ sections: detailSections }] });
    if (template.lineItems.enabled && data.items.length) {
        const labels = template.lineItems.labels ?? {};
        const columns = template.lineItems.invoice
            ? template.lineItems.columns.filter(column => !['price', 'vat'].includes(column.id))
            : template.lineItems.columns;
        const headers = [labels.position ?? 'Pos.', ...columns.map(column => column.heading ?? column.label)];
        const rows = data.items.map((item, index) => [
            index + 1,
            ...columns.map(column => template.lineItems.invoice
                ? item[column.id] ?? ''
                : column.options?.find(option => String(option.value) === item[column.id])?.label ?? item[column.id] ?? '')
        ]);
        const right = [0, ...columns.flatMap((column, index) => column.id === 'qty' ? [index + 1] : [])];
        bodySections.push({ table: { headers, rows, right } });
    }
    if (deliveryNote.remark) {
        bodySections.push({
            sections: [
                { text: 'Lieferhinweis', style: 'label', singleLine: false },
                { text: deliveryNote.remark, singleLine: false }
            ]
        });
    }
    bodySections.push({
        sections: [
            { text: 'Empfangsbestätigung', style: 'label', singleLine: false },
            { text: 'Ware vollständig und unbeschädigt erhalten.', style: 'small', singleLine: false },
            {
                columns: [
                    { text: 'Datum: ________________________', style: 'small', singleLine: true },
                    { text: 'Unterschrift Empfänger / Stempel: ________________________', style: 'small', singleLine: true }
                ]
            }
        ]
    });
    const footerColumns = [
        toggles.get('copyright') ? {
            sections: [
                { text: '© Anton Chervonnyy · PDF Creator', style: 'small', singleLine: false },
                { text: 'GitHub', link: 'https://github.com/ChervonnyyAnton/pdf-creator', style: 'small', singleLine: false }
            ]
        } : null,
        values.fromRegistration ? {
            sections: [{ text: 'Firmenbuchdaten: ' + values.fromRegistration, style: 'small', singleLine: false }]
        } : null
    ];
    const footer = footerColumns.some(Boolean) ? { sections: [{ columns: footerColumns }] } : null;
    return { header: { sections: headerSections }, body: { sections: bodySections }, footer };
}

function drawDocumentLayout(doc, layout, pdfText, margin, width, height, startPage = 1) {
    const pageBottom = height - margin.bottom;
    let bottom = pageBottom;
    const usable = width - margin.left - margin.right;
    const gap = 2;
    const columnGap = 3;
    const noticeBounds = new Map();
    doc.internal.events.subscribe('putPage', ({ pageNumber }) => {
        const bounds = noticeBounds.get(pageNumber);
        if (bounds) doc.internal.write('/PDFCreatorBanner [' + bounds.map(value => doc.internal.getCoordinateString(value)).join(' ') + ']');
    });
    function selectPage(page) {
        if (page > doc.getNumberOfPages()) doc.addPage();
        doc.setPage(page);
    }
    function tableOptions(grid, x, available, startY) {
        const wide = grid.headers.length * 12 > available;
        return {
            margin: { ...margin, left: x, right: width - x - available, bottom: height - bottom },
            startY,
            tableWidth: wide ? 'wrap' : available,
            head: [grid.headers.map(label => pdfText(label, 'bold'))],
            body: grid.rows.map(row => row.map(value => pdfText(value))),
            styles: { font: 'DejaVu', fontSize: 8, cellPadding: Math.min(1.7, available / 15),
                overflow: 'linebreak', cellWidth: wide ? Math.min(23, available) : 'auto' },
            headStyles: { fillColor: '#22663f', fontStyle: 'bold' },
            // Right-align numeric columns, headings included, as in the draft.
            didParseCell: cell => { if (grid.right?.includes(cell.column.index)) cell.cell.styles.halign = 'right'; },
            showHead: 'everyPage',
            rowPageBreak: 'avoid'
        };
    }
    function measure(node, x, available) {
        if (!node) return 0;
        if (available < 1) throw new Error('The columns are too narrow for this paper size.');
        if (node.sections) return node.sections.reduce((sum, child) => sum + measure(child, x, available) + gap, 0) - gap;
        if (node.columns) {
            const cell = (available - (node.columns.length - 1) * columnGap) / node.columns.length;
            return Math.max(...node.columns.map((child, index) => measure(child, x + index * (cell + columnGap), cell)));
        }
        if (node.table) {
            const options = tableOptions(node.table, x, available, margin.top);
            if (options.tableWidth === 'wrap') return Infinity;
            // AutoTable's pinned build can measure its wrapped cells without drawing a page.
            const table = __createTable(doc, options);
            return table.allRows().reduce((sum, row) => sum + row.height, 0);
        }
        const { lines, step } = textLines(node, available);
        return lines.length * step;
    }
    function textLines(node, available) {
        const style = layoutStyles[node.style ?? 'normal'];
        const weight = style.bold ? 'bold' : 'normal';
        doc.setFont('DejaVu', weight);
        doc.setFontSize(style.size);
        doc.setTextColor(style.color);
        const text = pdfText(node.text, weight);
        let lines = doc.splitTextToSize(text, available);
        let size = style.size;
        if (node.singleLine) {
            // Keep each written line whole: shrink the text to the column instead of wrapping it.
            lines = text.split('\n');
            size *= Math.min(1, available / Math.max(...lines.map(line => doc.getTextWidth(line))));
            doc.setFontSize(size);
        }
        if (lines.some(line => doc.getTextWidth(line) > available + 0.0001)) {
            throw new Error('The text is too wide for this column. Use a wider column or smaller text style.');
        }
        return { lines, step: size * 0.43 };
    }
    function draw(node, x, available, cursor) {
        if (!node) return cursor;
        if (available < 1) throw new Error('The columns are too narrow for this paper size.');
        if (node.sections) {
            for (const section of node.sections) {
                cursor = draw(section, x, available, cursor);
                cursor = { ...cursor, y: cursor.y + gap };
            }
            return { ...cursor, y: cursor.y - gap };
        }
        if (node.columns) {
            const cell = (available - (node.columns.length - 1) * columnGap) / node.columns.length;
            return node.columns.map((child, index) => draw(child, x + index * (cell + columnGap), cell, cursor))
                .reduce((latest, end) => end.page > latest.page || (end.page === latest.page && end.y > latest.y) ? end : latest, cursor);
        }
        selectPage(cursor.page);
        if (node.table) {
            const options = tableOptions(node.table, x, available, cursor.y);
            const [headers] = options.head;
            const groupSize = options.styles.cellWidth === 'auto' ? headers.length : Math.floor(available / options.styles.cellWidth);
            // AutoTable mutates a row when splitting it vertically. Give each horizontal group its own rows.
            for (let first = 0; first < headers.length; first += groupSize) {
                if (first > 0 || cursor.y >= bottom) cursor = { page: cursor.page + 1, y: margin.top };
                selectPage(cursor.page);
                autoTable(doc, {
                    ...options, startY: cursor.y,
                    head: [headers.slice(first, first + groupSize)],
                    body: options.body.map(row => row.slice(first, first + groupSize))
                });
                cursor = { page: doc.internal.getCurrentPageInfo().pageNumber, y: doc.lastAutoTable.finalY };
            }
            return cursor;
        }
        const { lines, step } = textLines(node, available);
        if (step > bottom - margin.top) throw new Error('The text size exceeds the available page height.');
        const align = node.align ?? 'left';
        const textX = x + { left: 0, center: available / 2, right: available }[align];
        for (const line of lines) {
            if (cursor.y + step > bottom + 0.0001) {
                cursor = { page: cursor.page + 1, y: margin.top };
                selectPage(cursor.page);
            }
            doc.text(line, textX, cursor.y + step * 0.8, { align });
            if (node.link || node.style === 'notice') {
                const textWidth = doc.getTextWidth(line);
                const left = textX - { left: 0, center: textWidth / 2, right: textWidth }[align];
                if (node.link) doc.link(left, cursor.y, textWidth, step, { url: node.link });
                if (node.style === 'notice') {
                    // Store the occupied text area in bottom-origin PDF coordinates for PDF Editor.
                    const lineBounds = [left, height - cursor.y - step - 0.3, left + textWidth, height - cursor.y + 0.3];
                    const previous = noticeBounds.get(cursor.page);
                    noticeBounds.set(cursor.page, previous ? [
                        Math.min(previous[0], lineBounds[0]), Math.min(previous[1], lineBounds[1]),
                        Math.max(previous[2], lineBounds[2]), Math.max(previous[3], lineBounds[3])
                    ] : lineBounds);
                }
            }
            cursor = { ...cursor, y: cursor.y + step };
        }
        return cursor;
    }

    const footerHeight = measure(layout.footer, margin.left, usable);
    const fixedFooter = footerHeight > 0 && footerHeight <= (pageBottom - margin.top) / 3;
    if (fixedFooter) bottom -= footerHeight + 4;
    let cursor = draw(layout.header, margin.left, usable, { page: startPage, y: margin.top });
    if (layout.header) cursor = { ...cursor, y: cursor.y + 4 };
    cursor = draw(layout.body, margin.left, usable, cursor);
    if (!layout.footer) return;
    bottom = pageBottom;
    cursor = { ...cursor, y: fixedFooter ? bottom - footerHeight - 0.1 : cursor.y + 4 };
    draw(layout.footer, margin.left, usable, cursor);
}

export function generatePdf({ template = starterTemplate, values } = {}) {
    const prepared = prepareDocument(template, values);
    return renderPdf(prepared);
}

// Render from an already validated document model. The same renderer runs in Node and the browser.
export function renderPdf({ template, data, toggles, deliveryNote, today }, loadFonts = creatorFonts) {
    const layout = resolveDocumentLayout(template, data, toggles);
    if (!Object.values(layout).some(Boolean)) throw new Error('Add content before creating a PDF.');
    const deliveryNoteLayout = deliveryNote ? resolveDeliveryNoteLayout(template, data, toggles, deliveryNote, today) : null;
    const doc = new jsPDF({
        orientation: template.page?.orientation ?? 'portrait',
        format: template.page?.size ?? 'a4',
        unit: 'mm',
        putOnlyUsedFonts: true
    });
    const [regular, bold] = loadFonts();
    for (const [name, bytes, weight] of [['DejaVuSans.ttf', regular, 'normal'], ['DejaVuSans-Bold.ttf', bold, 'bold']]) {
        doc.addFileToVFS(name, bytes);
        doc.addFont(name, 'DejaVu', weight);
    }

    function pdfText(value, style = 'normal') {
        const text = String(value).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
        const font = doc.getFont('DejaVu', style).metadata;
        for (const char of text) {
            if (char !== '\n' && (char.length !== 1 || !font.characterToGlyph(char.charCodeAt(0)))) {
                const codepoint = char.codePointAt(0).toString(16).toUpperCase();
                throw new Error('The PDF font does not support “' + char + '” (U+' + codepoint + ').');
            }
        }
        return text;
    }

    const width = doc.internal.pageSize.getWidth();
    const height = doc.internal.pageSize.getHeight();
    const margin = { top: 15, right: 15, bottom: 15, left: 15 };
    for (const side of Object.keys(margin)) {
        const value = template.margin?.[side];
        margin[side] = Math.max(5, Math.min(Number.isFinite(value) ? value : margin[side], Math.min(width, height) / 4));
    }
    const identity = JSON.stringify({ width, height, margin, layout, ...(deliveryNoteLayout ? { deliveryNote: deliveryNoteLayout } : {}) }, (_, value) => {
        if (!value || Array.isArray(value) || typeof value !== 'object') return value;
        return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
    });
    doc.setFileId(bytesToHex(sha256(utf8ToBytes(identity))).slice(0, 32));
    doc.setCreationDate("D:20000101000000+00'00'");
    drawDocumentLayout(doc, layout, pdfText, margin, width, height);
    if (deliveryNoteLayout) drawDocumentLayout(doc, deliveryNoteLayout, pdfText, margin, width, height, doc.getNumberOfPages() + 1);
    const filename = invoiceDownloadName(template, data);
    doc.setProperties({ title: filename.slice(0, -4) });
    return { bytes: new Uint8Array(doc.output('arraybuffer')), filename };
}
