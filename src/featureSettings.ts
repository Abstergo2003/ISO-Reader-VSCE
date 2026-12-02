import type { Decoding } from './decoders.js';

export const supportedFeatures = [
	'iso8601',
	'iso3166-1',
	'iso3166-2',
	'iso639-1',
	'iso639-2-b',
	'iso639-2-t',
	'iso639-3',
	'iso4217',
	'iso6709',
	'unicode',
] as const;

export type SupportedFeature = typeof supportedFeatures[number];

function featureForStandard(standard: string): SupportedFeature | undefined {
	if (standard.startsWith('ISO 3166-1')) {
		return 'iso3166-1';
	}
	if (standard === 'ISO 3166-2') {
		return 'iso3166-2';
	}
	if (standard === 'ISO 639-1') {
		return 'iso639-1';
	}
	if (standard === 'ISO 639-2/B') {
		return 'iso639-2-b';
	}
	if (standard === 'ISO 639-2/T') {
		return 'iso639-2-t';
	}
	if (standard === 'ISO 639-3') {
		return 'iso639-3';
	}
	if (standard.startsWith('ISO 4217') || standard === 'Currency conversion') {
		return 'iso4217';
	}
	if (standard === 'ISO 6709') {
		return 'iso6709';
	}
	if (standard === 'ISO 8601') {
		return 'iso8601';
	}
	if (standard === 'ISO/IEC 10646 / Unicode') {
		return 'unicode';
	}
	return undefined;
}

export function filterDecodings(decodings: Decoding[], enabledFeatures: readonly string[]): Decoding[] {
	return decodings.filter(({ standard }) => {
		const feature = featureForStandard(standard);
		return feature !== undefined && enabledFeatures.includes(feature);
	});
}
