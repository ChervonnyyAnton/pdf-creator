import { readFile, writeFile } from 'node:fs/promises';

const availablePath = process.argv[2];
if (!availablePath || process.versions.cldr !== '48.0' || process.versions.icu !== '78.3') {
    throw new Error('Use Node with CLDR 48.0 and ICU 78.3 and supply cldr-core@48.0.0 availableLocales.json.');
}
const { availableLocales } = JSON.parse(await readFile(availablePath, 'utf8'));
const locales = new Set(availableLocales.full);
for (const locale of availableLocales.full) {
    // Intl also accepts tags such as zh-TW when the CLDR bundle includes zh-Hant-TW.
    const short = locale.replace(/^([a-z]{2,3})-[a-z]{4}-([a-z]{2}|\d{3})$/i, '$1-$2');
    locales.add(short);
}
const currencies = Intl.supportedValuesOf('currency').filter(currency =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits === 2);
const numberTypes = new Set(['integer', 'fraction', 'decimal', 'group']);
const digitSymbols = [];
const dateFormats = [];
const numberFormats = [];
const localeFormats = [];
const localeIds = Object.create(null);

function intern(items) {
    const indices = new Map();
    return item => {
        const key = JSON.stringify(item);
        if (!indices.has(key)) {
            indices.set(key, items.length);
            items.push(item);
        }
        return indices.get(key);
    };
}
const digitId = intern(digitSymbols);
const dateId = intern(dateFormats);
const numberId = intern(numberFormats);
const localeId = intern(localeFormats);

function currencyAffixes(parts) {
    const first = parts.findIndex(part => numberTypes.has(part.type));
    const last = parts.findLastIndex(part => numberTypes.has(part.type));
    function affix(part) {
        return part.type === 'currency' ? '¤' : part.value;
    }
    return [parts.slice(0, first).map(affix).join(''), parts.slice(last + 1).map(affix).join('')];
}

function currencyPattern(format, positive) {
    const group = positive.find(part => part.type === 'group')?.value ?? '';
    const decimal = positive.find(part => part.type === 'decimal').value;
    const groups = positive.filter(part => part.type === 'integer').map(part => [...part.value].length);
    const primary = group ? groups.at(-1) : 0;
    const secondary = group ? groups.at(-2) : 0;
    let minimum = primary + 1;
    if (group) {
        while (!format.formatToParts(10 ** (minimum - 1)).some(part => part.type === 'group')) minimum++;
    }
    return [decimal, group, primary, secondary, minimum, ...currencyAffixes(positive),
        ...currencyAffixes(format.formatToParts(-123456789012345.67))];
}

function makeDate(locale) {
    const format = new Intl.DateTimeFormat(locale, {
        calendar: 'gregory', timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric'
    });
    const date = Date.UTC(2026, 2, 7);
    const display = format.format(date);
    const parts = format.formatToParts(date);
    if (display.length !== parts.map(part => part.value).join('').length) {
        throw new Error('Date formatting changed part lengths for ' + locale);
    }
    let offset = 0;
    return parts.map(part => {
        const renderedPart = display.slice(offset, offset + part.value.length);
        offset += part.value.length;
        switch (part.type) {
            case 'year': return 1;
            case 'month': return [...part.value].length === 2 ? 3 : 2;
            case 'day': return [...part.value].length === 2 ? 5 : 4;
            case 'literal': return renderedPart;
            default: throw new Error('Unexpected Gregorian date part: ' + JSON.stringify(part));
        }
    });
}

for (const locale of Intl.NumberFormat.supportedLocalesOf([...locales].sort())) {
    const digits = new Intl.NumberFormat(locale, { useGrouping: false });
    const symbols = Object.create(null);
    const money = [];
    const frequencies = new Map();
    for (const [index, currency] of currencies.entries()) {
        const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
        const positive = formatter.formatToParts(123456789012345.67);
        const symbol = positive.find(part => part.type === 'currency').value;
        if (symbol !== currency) symbols[index] = symbol;
        const id = numberId(currencyPattern(formatter, positive));
        frequencies.set(id, (frequencies.get(id) ?? 0) + 1);
        money.push(id);
    }
    const defaultMoney = [...frequencies].sort((a, b) => b[1] - a[1])[0][0];
    const patterns = Object.fromEntries(money.flatMap((id, index) => id === defaultMoney ? [] : [[index, id]]));
    const localeDigits = [...Array(10).keys()].map(digit => digits.format(digit));
    localeIds[locale.toLowerCase()] = localeId([digitId(localeDigits), dateId(makeDate(locale)),
        defaultMoney, patterns, symbols]);
}

const snapshot = { currencies, digitSymbols, dateFormats, numberFormats, localeFormats, localeIds };
await writeFile(new URL('../src/templates/locales.json', import.meta.url), JSON.stringify(snapshot) + '\n');
