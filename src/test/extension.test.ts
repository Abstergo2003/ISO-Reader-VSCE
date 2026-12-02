import * as assert from 'assert';
import { currencyConversionText } from '../currencyConversion.js';
import { decodeCharacter, findDecodings, getCurrencyCode, parseIso6709Coordinates, renderUnicodeCharacter } from '../decoders.js';
import { filterDecodings } from '../featureSettings.js';

suite('ISO decoding', () => {
	test('decodes ISO 3166-1, ISO 639, and ISO 4217 values', () => {
		const spans = findDecodings('"US" "eng" "CAD"');
		const unitedStates = spans.find(({ value }) => value === 'US');
		const english = spans.find(({ value }) => value === 'eng');
		const canadianDollar = spans.find(({ value }) => value === 'CAD');

		assert.ok(unitedStates?.decodings.some(({ standard, detail }) => standard === 'ISO 3166-1 alpha-2' && detail.includes('United States')));
		assert.ok(english?.decodings.some(({ standard, detail }) => standard === 'ISO 639-3' && detail === 'Language: English'));
		assert.ok(canadianDollar?.decodings.some(({ standard, detail }) => standard === 'ISO 4217' && detail.includes('Currency: Canadian Dollar')));
		assert.strictEqual(getCurrencyCode('978'), 'EUR');
	});

	test('decodes subdivisions and ISO 3166-1 numeric codes', () => {
		const spans = findDecodings('"US-CA" "840"');
		assert.ok(spans.find(({ value }) => value === 'US-CA')?.decodings.some(({ standard, detail }) => standard === 'ISO 3166-2' && detail.includes('California')));
		assert.ok(spans.find(({ value }) => value === '840')?.decodings.some(({ standard, detail }) => standard === 'ISO 3166-1 numeric' && detail.includes('United States')));
	});

	test('validates ISO 8601 dates and parses ISO 6709 coordinates', () => {
		const spans = findDecodings('2024-02-29 2023-02-29 +40.6894-074.0447/', false, new Date(2026, 11, 2, 12));
		assert.ok(spans.some(({ value, decodings }) => value === '2024-02-29' && decodings[0].standard === 'ISO 8601'));
		assert.ok(!spans.some(({ value }) => value === '2023-02-29'));
		assert.ok(spans.some(({ value, decodings }) => value === '+40.6894-074.0447/' && decodings[0].detail.includes('40.6894° N')));
		assert.deepStrictEqual(parseIso6709Coordinates('+40.6894-074.0447+0010.5/'), { latitude: 40.6894, longitude: -74.0447, altitude: 10.5 });
		assert.strictEqual(parseIso6709Coordinates('+91.0000+181.0000/'), undefined);
	});

	test('shows dates as relative time and other values in plain language', () => {
		const now = new Date(2026, 11, 2, 12);
		const spans = findDecodings('"ger" 2026-12-01 2026-12-04 14:30Z P1Y2M', false, now, 'UTC');
		assert.strictEqual(spans.find(({ value }) => value === 'ger')?.decodings[0].detail, 'Language: German');
		assert.strictEqual(spans.find(({ value }) => value === '2026-12-01')?.decodings[0].detail, '1 day ago');
		assert.strictEqual(spans.find(({ value }) => value === '2026-12-04')?.decodings[0].detail, 'in 2 days');
		assert.strictEqual(spans.find(({ value }) => value === '14:30Z')?.decodings[0].detail, '2:30 PM UTC');
		assert.strictEqual(spans.find(({ value }) => value === 'P1Y2M')?.decodings[0].detail, '1 year, 2 months');
	});

	test('converts ISO times to the configured time zone', () => {
		const now = new Date('2026-12-02T10:55:00+01:00');
		const spans = findDecodings('14:30Z 2026-12-01T10:55:00+01:00', false, now, 'America/New_York');
		assert.ok(spans.find(({ value }) => value === '14:30Z')?.decodings[0].detail.includes('9:30 AM EST'));
		assert.ok(spans.find(({ value }) => value === '2026-12-01T10:55:00+01:00')?.decodings[0].detail.includes('1 day ago at 4:55 AM EST'));
		assert.ok(findDecodings('14:30Z', false, now, 'Invalid/Zone')[0].decodings[0].detail.includes('Invalid time zone setting'));
	});

	test('converts one currency unit using the selected target currency', async () => {
		let requestUrl = '';
		const conversion = await currencyConversionText('TST', 'XYZ', async (input) => {
			requestUrl = String(input);
			return new Response(JSON.stringify({ date: '2026-12-01', rates: { XYZ: 1.23456789 } }), { status: 200 });
		});
		assert.ok(requestUrl.includes('base=TST'));
		assert.ok(requestUrl.includes('symbols=XYZ'));
		assert.strictEqual(conversion, '1 TST = 1.234568 XYZ (ECB rate as of 2026-12-01)');
		assert.strictEqual(await currencyConversionText('USD', 'USD'), '1 USD = 1 USD');
	});

	test('filters CodeLens and hover decodings by selected standard', () => {
		const us = findDecodings('"US"')[0].decodings;
		assert.ok(filterDecodings(us, ['iso3166-1']).every(({ standard }) => standard.startsWith('ISO 3166-1')));
		assert.deepStrictEqual(filterDecodings(us, ['iso4217']), []);

		const german = findDecodings('"ger"')[0].decodings;
		assert.ok(filterDecodings(german, ['iso639-2-b']).every(({ standard }) => standard === 'ISO 639-2/B'));
		assert.strictEqual(filterDecodings([{ standard: 'Currency conversion', detail: '1 EUR = 1 USD' }], ['iso4217']).length, 1);
	});

	test('decodes Unicode code points and literal characters', () => {
		const spans = findDecodings('U+1F600');
		assert.ok(spans.some(({ decodings }) => decodings.some(({ standard, detail }) => standard === 'ISO/IEC 10646 / Unicode' && detail === 'Character: GRINNING FACE (U+1F600) 😀')));
		const control = findDecodings('U+0009').find(({ value }) => value === 'U+0009');
		assert.ok(control);
		assert.ok(control.decodings.every(({ detail }) => !detail.includes('\t')));
		assert.ok(decodeCharacter('é')?.detail === 'Character: LATIN SMALL LETTER E WITH ACUTE (U+00E9) é');
		assert.strictEqual(renderUnicodeCharacter('U+1F600'), '😀');
		assert.strictEqual(renderUnicodeCharacter('\\u00E9'), 'é');
		assert.strictEqual(renderUnicodeCharacter('U+0009'), undefined);
		assert.strictEqual(renderUnicodeCharacter('U+110000'), undefined);
		assert.strictEqual(decodeCharacter('a'), undefined);
	});

	test('CodeLens candidates are contextual to avoid ordinary lowercase prose', () => {
		const spans = findDecodings('the "US" country: CA', true);
		assert.ok(!spans.some(({ value }) => value === 'the'));
		assert.ok(spans.some(({ value }) => value === 'US'));
		assert.ok(spans.some(({ value }) => value === 'CA'));
	});
});
