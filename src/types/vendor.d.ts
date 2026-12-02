declare module 'iso-3166-2' {
	interface Subdivision {
		type: string;
		name: string;
		countryName: string;
		countryCode: string;
		regionCode: string;
		code: string;
	}

	interface Country {
		name: string;
		sub: Record<string, Subdivision>;
		code: string;
	}

	const iso3166: {
		subdivision(code: string): Subdivision | null;
		country(code: string): Country | null;
	};

	export default iso3166;
}

declare module 'unicode-name' {
	export function unicodeName(charOrCodePoint: string | number): string | undefined;
}
