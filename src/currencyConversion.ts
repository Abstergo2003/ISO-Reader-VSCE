interface ExchangeRate {
	rate: number;
	date: string;
}

interface CachedRate extends ExchangeRate {
	expiresAt: number;
}

const rateCache = new Map<string, CachedRate>();
const inFlightRates = new Map<string, Promise<ExchangeRate>>();
const cacheDurationMs = 6 * 60 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

async function fetchExchangeRate(base: string, target: string, fetcher: typeof fetch): Promise<ExchangeRate> {
	const query = new URLSearchParams({ base, symbols: target });
	const response = await fetcher(`https://api.frankfurter.dev/v1/latest?${query}`, {
		signal: AbortSignal.timeout(5000),
	});
	if (!response.ok) {
		throw new Error(`rate service returned HTTP ${response.status}`);
	}

	const result: unknown = await response.json();
	if (!isRecord(result) || !isRecord(result.rates) || typeof result.date !== 'string') {
		throw new Error('rate service returned invalid data');
	}
	const rate = result.rates[target];
	if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
		throw new Error(`no rate is available for ${base} to ${target}`);
	}
	return { rate, date: result.date };
}

async function getExchangeRate(base: string, target: string, fetcher: typeof fetch): Promise<ExchangeRate> {
	const key = `${base}:${target}`;
	const cached = rateCache.get(key);
	if (cached && cached.expiresAt > Date.now()) {
		return cached;
	}

	let request = inFlightRates.get(key);
	if (!request) {
		request = fetchExchangeRate(base, target, fetcher);
		inFlightRates.set(key, request);
	}

	try {
		const result = await request;
		rateCache.set(key, { ...result, expiresAt: Date.now() + cacheDurationMs });
		return result;
	} finally {
		if (inFlightRates.get(key) === request) {
			inFlightRates.delete(key);
		}
	}
}

export async function currencyConversionText(base: string, target: string, fetcher: typeof fetch = fetch): Promise<string> {
	const sourceCode = base.toUpperCase();
	const targetCode = target.toUpperCase();
	if (!/^[A-Z]{3}$/.test(sourceCode) || !/^[A-Z]{3}$/.test(targetCode)) {
		return 'Conversion unavailable: set the target currency to a three-letter code.';
	}
	if (sourceCode === targetCode) {
		return `1 ${sourceCode} = 1 ${targetCode}`;
	}

	try {
		const { rate, date } = await getExchangeRate(sourceCode, targetCode, fetcher);
		const formattedRate = new Intl.NumberFormat('en', { maximumSignificantDigits: 7 }).format(rate);
		return `1 ${sourceCode} = ${formattedRate} ${targetCode} (ECB rate as of ${date})`;
	} catch (error) {
		if (error instanceof Error) {
			return `Conversion unavailable: ${error.message}`;
		}
		throw error;
	}
}
