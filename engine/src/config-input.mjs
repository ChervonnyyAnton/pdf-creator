import { parseDocument, visit } from 'yaml';

export function decimalRateKey(value) {
    const [mantissa, exponent = 0] = String(value).trim().toLowerCase().split('e');
    const [whole, fraction = ''] = mantissa.split('.');
    const digits = (whole + fraction).replace(/^[+-]?0*/, '');
    const significant = digits.replace(/0+$/, '');
    // Omit insignificant zeros so equivalent spellings such as 0.500 and 5e-1 agree.
    return significant ? significant + 'e' + (Number(exponent) - fraction.length + digits.length - significant.length) : '0';
}

export function exactDecimalNumber(value) {
    const rate = Number(value);
    return decimalRateKey(value) === decimalRateKey(rate) ? rate : NaN;
}

export function serializationFormat(format, fallback) {
    const variant = format?.toLowerCase().replace(/^\./, '') ?? fallback;
    if (variant === 'yml') return 'yaml';
    if (variant !== 'json' && variant !== 'yaml') throw new Error('Use YAML or JSON.');
    return variant;
}

function readNumber(source, kind) {
    const numeric = exactDecimalNumber(source);
    if (!Number.isFinite(numeric) ||
        (Number.isInteger(numeric) && !Number.isSafeInteger(numeric))) {
        const description = kind === 'values' ? 'Unrepresentable number in values.' :
            'The value ' + source + ' exceeds supported numeric precision.';
        throw new Error(description + ' Quote exact decimals and identifiers as strings.');
    }
    return kind === 'values' ? source : numeric;
}

function parseJsonInput(raw, kind) {
    JSON.parse(raw);
    const scopes = [];
    // Walk the tokens after strict syntax validation. Decode keys so escaped and
    // literal spellings use the same duplicate check, while preserving numeric spelling.
    const normalized = raw.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|[{}\[\]]/gi, (token, offset) => {
        switch (token) {
            case '{': scopes.push(new Set()); return token;
            case '[': scopes.push(null); return token;
            case '}':
            case ']': scopes.pop(); return token;
        }
        if (!token.startsWith('"')) return JSON.stringify(readNumber(token, kind));
        const keys = scopes.at(-1);
        if (!keys) return token;
        let next = offset + token.length;
        while (/\s/.test(raw[next] ?? '')) next++;
        if (raw[next] === ':') {
            const key = JSON.parse(token);
            if (keys.has(key)) throw new Error('Duplicate JSON key: ' + JSON.stringify(key));
            keys.add(key);
        }
        return token;
    });
    return JSON.parse(normalized);
}

function yamlNumberSource(scalar) {
    const source = scalar.source.replaceAll('_', '');
    if (scalar.format !== 'TIME') return source;
    // YAML 1.1 resolves base-60 numbers. Keep the fractional digits intact
    // so the normal decimal precision check can compare the exact value.
    const [whole, fraction] = source.replace(/^[+-]/, '').split('.');
    const integer = whole.split(':').reduce((total, part) => total * 60n + BigInt(part), 0n);
    return (source.startsWith('-') ? '-' : '') + integer + (fraction ? '.' + fraction : '');
}

export function parseConfigInput(text, format, kind = 'settings') {
    if (typeof text !== 'string') throw new TypeError('Expected YAML or JSON text.');
    const raw = text.replace(/^\uFEFF/, '');
    const selected = serializationFormat(format, /^\s*(?:\{|\[)/.test(raw) ? 'json' : 'yaml');
    if (selected === 'json') return parseJsonInput(raw, kind);

    const document = parseDocument(raw, { version: '1.2', intAsBigInt: true });
    if (document.errors.length) throw document.errors[0];
    visit(document, {
        Scalar(_key, scalar) {
            const { value } = scalar;
            if (typeof value === 'bigint') scalar.value = readNumber(String(value), kind);
            else if (typeof value === 'number') scalar.value = readNumber(yamlNumberSource(scalar), kind);
        }
    });
    return document.toJS({ maxAliasCount: 0 });
}
