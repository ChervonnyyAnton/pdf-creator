import assert from 'node:assert/strict';
import test from 'node:test';
import { fmtDate, fmtMoney, prepareDocument, starterTemplate, validateTemplate } from '../src/templates.mjs';
import { supportedCurrencies } from '../src/templates-locale.mjs';

const amount = (number, locale, currency = 'EUR') => fmtMoney(number, { source: { locale }, lineItems: { currency } });

test('document date and currency patterns are pinned across runtime versions', () => {
    const date = '2026-03-07';
    assert.equal(fmtDate(date), '07.03.2026');
    assert.equal(amount(12789.37), '€\u00A012.789,37');
    assert.equal(amount(12789.37, 'de-AT', ''), '12.789,37');
    assert.equal(amount(-12789.37, 'de-AT', ''), '-12.789,37');
    assert.equal(amount(-0, 'de-AT', ''), '0,00');
    assert.equal(fmtDate(date, 'en-US'), '03/07/2026');
    assert.equal(amount(12789.37, 'en-US', 'USD'), '$12,789.37');
    assert.equal(amount(-12789.37, 'en-US', ''), '-12,789.37');
    assert.equal(amount(12789.37, 'fr-CH'), "12'789.37\u00A0€");
    assert.equal(amount(12789.37, 'fr-CH', ''), "12'789.37");
    assert.equal(fmtDate(date, 'az-Latn-AZ'), '07.03.2026');
    assert.equal(amount(12789.37, 'sq'), '12\u00A0789,37\u00A0€');
    assert.equal(fmtDate(date, 'sq-XZ'), '07.03.2026');
    assert.equal(amount(123456.78, 'hi-IN', 'INR'), '₹1,23,456.78');
    assert.equal(amount(-1.005, 'en-US', 'USD'), '-$1.01');
});

test('locale and currency validation share the same pinned data', () => {
    assert.ok(supportedCurrencies().slice(0, 3).includes('EUR'));
    assert.ok(supportedCurrencies().includes('USD'));
    assert.equal(validateTemplate({ ...starterTemplate, table: { ...starterTemplate.table, currency: '' } }).table.currency, '');
    assert.equal(validateTemplate({ ...starterTemplate, table: { ...starterTemplate.table, currency: null } }).table.currency, null);
    const configured = locale => ({ ...starterTemplate, locale });
    assert.equal(validateTemplate(configured('sq')).locale, 'sq');
    const template = prepareDocument(configured('az-Latn-AZ'), { fields: { invDate: '2026-03-07' } });
    assert.equal(template.data.fields.invDate, '2026-03-07');
    assert.throws(() => validateTemplate(configured('de-DE-u-ca-islamic')), /Unsupported document locale/);
    assert.throws(() => validateTemplate(configured('zz-ZZ')), /Unsupported document locale/);
    assert.throws(() => validateTemplate({
        ...starterTemplate, table: { ...starterTemplate.table, currency: 'JPY' }
    }), /two decimal places/);
});
