import { createRequire } from 'node:module';
import iso3166 from 'iso-3166-2';
import { iso6393 } from 'iso-639-3';
import { unicodeName } from 'unicode-name';

const require = createRequire(import.meta.url);
const countries = require('i18n-iso-countries') as typeof import('i18n-iso-countries');
const currencyCodes = require('currency-codes') as typeof import('currency-codes');
countries.registerLocale(require('i18n-iso-countries/langs/en.json'));

export interface Decoding {
	standard: string;
	detail: string;
}

export interface DecodedSpan {
	start: number;
	end: number;
	value: string;
	decodings: Decoding[];
}

const languages = new Map<string, Decoding[]>();
for (const language of iso6393) {
	const addLanguageCode = (code: string | undefined, standard: string): void => {
		if (!code) {
			return;
		}
		const entries = languages.get(code) ?? [];
		entries.push({ standard, detail: `Language: ${language.name}` });
		languages.set(code, entries);
	};

	addLanguageCode(language.iso6391, 'ISO 639-1');
	addLanguageCode(language.iso6392B, 'ISO 639-2/B');
	addLanguageCode(language.iso6392T, 'ISO 639-2/T');
	addLanguageCode(language.iso6393, 'ISO 639-3');
}

function decodeCode(value: string): Decoding[] {
	const code = value.toUpperCase();
	const results: Decoding[] = [];

	const subdivision = iso3166.subdivision(code);
	if (subdivision?.code === code) {
		results.push({
			standard: 'ISO 3166-2',
			detail: `Subdivision: ${subdivision.name}, ${subdivision.countryName}`,
		});
	}

	if (/^[A-Z]{2,3}$/.test(code)) {
		const countryName = countries.getName(code, 'en');
		if (countryName) {
			const codeType = code.length === 2 ? 'alpha-2' : 'alpha-3';
			results.push({
				standard: `ISO 3166-1 ${codeType}`,
				detail: `Country: ${countryName}`,
			});
		}
		for (const language of languages.get(code.toLowerCase()) ?? []) {
			results.push(language);
		}
		if (code.length === 3) {
			const currency = currencyCodes.code(code);
			if (currency) {
				results.push({
					standard: 'ISO 4217',
					detail: `Currency: ${currency.currency} (${currency.code}; ${currency.digits} decimal places)`,
				});
			}
		}
	}

	if (/^\d{3}$/.test(code)) {
		const countryName = countries.getName(code, 'en');
		if (countryName) {
			results.push({ standard: 'ISO 3166-1 numeric', detail: `Country: ${countryName}` });
		}
		const currency = currencyCodes.number(code);
		if (currency) {
			results.push({
				standard: 'ISO 4217 numeric',
				detail: `Currency: ${currency.currency} (${currency.code}; ${currency.digits} decimal places)`,
			});
		}
	}

	return results;
}

export function getCurrencyCode(value: string): string | undefined {
	if (/^\d{3}$/.test(value)) {
		return currencyCodes.number(value)?.code;
	}
	return currencyCodes.code(value.toUpperCase())?.code;
}

function unicodeDescription(codePoint: number, name: string): string {
	const glyph = renderableCharacter(String.fromCodePoint(codePoint));
	const renderedGlyph = glyph ? ` ${glyph}` : '';
	return `Character: ${name} (U+${codePoint.toString(16).toUpperCase().padStart(4, '0')})${renderedGlyph}`;
}

function renderableCharacter(character: string): string | undefined {
	return /[\p{C}\p{M}\p{Z}]/u.test(character) ? undefined : character;
}

export function renderUnicodeCharacter(value: string): string | undefined {
	const hex = value.match(/^(?:U\+|\\u\{?)([0-9a-f]{1,6})\}?$/i)?.[1];
	if (!hex) {
		return undefined;
	}
	const codePoint = Number.parseInt(hex, 16);
	if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
		return undefined;
	}
	return renderableCharacter(String.fromCodePoint(codePoint));
}

function decodeUnicode(value: string): Decoding[] {
	const hex = value.match(/^(?:U\+|\\u\{?)([0-9a-f]{1,6})\}?$/i)?.[1];
	if (!hex) {
		return [];
	}
	const codePoint = Number.parseInt(hex, 16);
	if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
		return [];
	}
	const name = unicodeName(codePoint);
	return name ? [{ standard: 'ISO/IEC 10646 / Unicode', detail: unicodeDescription(codePoint, name) }] : [];
}

function utcDate(year: number, month: number, day: number): Date {
	const date = new Date(0);
	date.setUTCHours(0, 0, 0, 0);
	date.setUTCFullYear(year, month - 1, day);
	return date;
}

function relativeTime(deltaMs: number): string {
	const absoluteMs = Math.abs(deltaMs);
	if (absoluteMs < 60_000) {
		return deltaMs <= 0 ? 'just now' : 'in less than a minute';
	}

	const units = [
		{ name: 'minute', size: 60_000 },
		{ name: 'hour', size: 3_600_000 },
		{ name: 'day', size: 86_400_000 },
		{ name: 'month', size: 2_629_746_000 },
		{ name: 'year', size: 31_556_952_000 },
	] as const;
	const index = units.findIndex(({ size }, i) => absoluteMs < (units[i + 1]?.size ?? Number.POSITIVE_INFINITY) && absoluteMs >= size);
	const unit = units[Math.max(0, index)];
	const value = Math.round(deltaMs / unit.size);
	return new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(value, unit.name);
}

function calendarDate(date: Date, now: Date): string {
	const today = utcDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
	const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
	return days === 0 ? 'today' : new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(days, 'day');
}

function timeZoneOptions(timeZone: string): Intl.DateTimeFormatOptions {
	return timeZone.toLowerCase() === 'local' ? {} : { timeZone };
}

function datePartsInTimeZone(date: Date, timeZone: string): { year: number; month: number; day: number } | undefined {
	try {
		const parts = new Intl.DateTimeFormat('en-US', {
			...timeZoneOptions(timeZone),
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
		}).formatToParts(date);
		const part = (type: 'year' | 'month' | 'day'): number | undefined => {
			const value = parts.find((item) => item.type === type)?.value;
			return value ? Number(value) : undefined;
		};
		const year = part('year');
		const month = part('month');
		const day = part('day');
		return year && month && day ? { year, month, day } : undefined;
	} catch (error) {
		if (error instanceof RangeError) {
			return undefined;
		}
		throw error;
	}
}

function formattedClock(date: Date, timeZone: string): string | undefined {
	try {
		return new Intl.DateTimeFormat('en-US', {
			...timeZoneOptions(timeZone),
			hour: 'numeric',
			minute: '2-digit',
			timeZoneName: 'short',
		}).format(date);
	} catch (error) {
		if (error instanceof RangeError) {
			return undefined;
		}
		throw error;
	}
}

function zoneLabel(date: Date, timeZone: string): string | undefined {
	try {
		return new Intl.DateTimeFormat('en-US', {
			...timeZoneOptions(timeZone),
			timeZoneName: 'short',
		}).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value;
	} catch (error) {
		if (error instanceof RangeError) {
			return undefined;
		}
		throw error;
	}
}

function formatTimeOnly(time: RegExpMatchArray, now: Date, timeZone: string): string {
	const hour = Number(time[1]);
	const minute = time[2];
	const periodHour = hour % 12 || 12;
	const period = hour < 12 || hour === 24 ? 'AM' : 'PM';
	const offset = time[4];

	if (!offset) {
		const zone = zoneLabel(now, timeZone);
		return zone ? `${periodHour}:${minute} ${period} (${zone}; source zone unspecified)` : `Invalid time zone setting: ${timeZone}`;
	}

	const date = datePartsInTimeZone(now, timeZone);
	if (!date) {
		return `Invalid time zone setting: ${timeZone}`;
	}
	let offsetMinutes = 0;
	if (offset !== 'Z') {
		const [offsetHours, offsetRemainder] = offset.slice(1).replace(':', '').match(/.{2}/g)!.map(Number);
		offsetMinutes = (offsetHours * 60 + offsetRemainder) * (offset[0] === '-' ? -1 : 1);
	}
	const instant = Date.UTC(date.year, date.month - 1, date.day, hour, Number(minute), Number(time[3] ?? 0)) - offsetMinutes * 60_000;
	return formattedClock(new Date(instant), timeZone) ?? `Invalid time zone setting: ${timeZone}`;
}

function decodeIsoDate(value: string, now: Date, timeZone: string): string | undefined {
	if (/^P/i.test(value)) {
		const duration = /^P(?:(\d+(?:[.,]\d+)?Y)?(\d+(?:[.,]\d+)?M)?(\d+(?:[.,]\d+)?W)?(\d+(?:[.,]\d+)?D)?)(?:T(?:(\d+(?:[.,]\d+)?H)?(\d+(?:[.,]\d+)?M)?(\d+(?:[.,]\d+)?S)?))?$/i.exec(value);
		if (!duration || !duration.slice(1).some(Boolean)) {
			return undefined;
		}
		const units = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second'];
		return duration.slice(1).flatMap((part, index) => {
			if (!part) {
				return [];
			}
			const amount = part.slice(0, -1).replace(',', '.');
			const unit = units[index];
			return [`${amount} ${unit}${amount === '1' ? '' : 's'}`];
		}).join(', ');
	}

	const separator = Math.max(value.indexOf('T'), value.indexOf('t'));
	const dateText = separator >= 0 ? value.slice(0, separator) : value.includes(':') ? '' : value;
	const timeText = separator >= 0 ? value.slice(separator + 1) : dateText ? '' : value;
	const time = timeText.match(/^(\d{2}):?(\d{2})(?::?(\d{2})(?:[.,]\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i);
	if (timeText && !time) {
		return undefined;
	}
	if (time) {
		const hour = Number(time[1]);
		const minute = Number(time[2]);
		const second = Number(time[3] ?? 0);
		if (hour > 24 || minute > 59 || second > 60 || (hour === 24 && (minute !== 0 || second !== 0))) {
			return undefined;
		}
		if (time[4] && time[4] !== 'Z') {
			const [hours, minutes] = time[4].slice(1).replace(':', '').match(/.{2}/g)!.map(Number);
			if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) {
				return undefined;
			}
		}
	}
	if (!dateText && time) {
		return formatTimeOnly(time, now, timeZone);
	}

	let date: Date | undefined;
	const calendar = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(dateText);
	const yearMonth = /^(\d{4})-(\d{2})$/.exec(dateText);
	const week = /^(\d{4})-?W(\d{2})(?:-?(\d))?$/i.exec(dateText);
	const ordinal = /^(\d{4})-?(\d{3})$/.exec(dateText);
	if (calendar) {
		const [, year, month, day] = calendar.map(Number);
		date = utcDate(year, month, day);
		if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
			return undefined;
		}
	} else if (yearMonth) {
		const month = Number(yearMonth[2]);
		if (month < 1 || month > 12) {
			return undefined;
		}
		const monthName = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(utcDate(Number(yearMonth[1]), month, 1));
		return `${monthName} ${yearMonth[1]}`;
	} else if (week) {
		const year = Number(week[1]);
		const weekNumber = Number(week[2]);
		const weekday = Number(week[3] ?? 1);
		const jan4 = utcDate(year, 1, 4);
		const weekOneMonday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000);
		const nextJan4 = utcDate(year + 1, 1, 4);
		const nextWeekOneMonday = new Date(nextJan4.getTime() - ((nextJan4.getUTCDay() + 6) % 7) * 86_400_000);
		const weeksInYear = (nextWeekOneMonday.getTime() - weekOneMonday.getTime()) / (7 * 86_400_000);
		if (weekNumber < 1 || weekNumber > weeksInYear || weekday < 1 || weekday > 7) {
			return undefined;
		}
		date = new Date(weekOneMonday.getTime() + ((weekNumber - 1) * 7 + weekday - 1) * 86_400_000);
	} else if (ordinal) {
		const year = Number(ordinal[1]);
		const dayOfYear = Number(ordinal[2]);
		const daysInYear = (utcDate(year + 1, 1, 1).getTime() - utcDate(year, 1, 1).getTime()) / 86_400_000;
		if (dayOfYear < 1 || dayOfYear > daysInYear) {
			return undefined;
		}
		date = new Date(utcDate(year, 1, 1).getTime() + (dayOfYear - 1) * 86_400_000);
	} else {
		return undefined;
	}

	if (timeText) {
		const timestamp = Date.parse(value.replace(',', '.'));
		if (Number.isNaN(timestamp)) {
			return undefined;
		}
		const clock = formattedClock(new Date(timestamp), timeZone);
		return clock ? `${relativeTime(timestamp - now.getTime())} at ${clock}` : `Invalid time zone setting: ${timeZone}`;
	}
	return calendarDate(date, now);
}

export interface Iso6709Coordinates {
	latitude: number;
	longitude: number;
	altitude?: number;
}

export function parseIso6709Coordinates(value: string): Iso6709Coordinates | undefined {
	const match = /^([+-])(\d{2}(?:\.\d+)?)([+-])(\d{3}(?:\.\d+)?)(?:([+-])(\d+(?:\.\d+)?))?\/$/.exec(value);
	if (!match) {
		return undefined;
	}
	const latitude = Number(match[2]) * (match[1] === '-' ? -1 : 1);
	const longitude = Number(match[4]) * (match[3] === '-' ? -1 : 1);
	const altitude = match[5] ? Number(match[6]) * (match[5] === '-' ? -1 : 1) : undefined;
	if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
		return undefined;
	}
	return { latitude, longitude, altitude };
}

function decodeCoordinates(value: string): string | undefined {
	const coordinates = parseIso6709Coordinates(value);
	if (!coordinates) {
		return undefined;
	}
	const { latitude, longitude, altitude } = coordinates;
	const latitudeLabel = `${Math.abs(latitude)}° ${latitude < 0 ? 'S' : 'N'}`;
	const longitudeLabel = `${Math.abs(longitude)}° ${longitude < 0 ? 'W' : 'E'}`;
	return `Location: ${latitudeLabel}, ${longitudeLabel}${altitude === undefined ? '' : `; altitude ${altitude} m`}`;
}

function isContextualCode(text: string, start: number, end: number, value: string): boolean {
	const before = text.slice(Math.max(0, start - 24), start);
	const after = text.slice(end, end + 2);
	const quoted = (before.endsWith('"') && after.startsWith('"')) || (before.endsWith("'") && after.startsWith("'")) || (before.endsWith('`') && after.startsWith('`'));
	const keyed = /\b(?:country|region|language|lang|locale|currency|subdivision|iso(?:3166|639|4217))\s*["']?\s*[:=]\s*$/i.test(before);
	return quoted || keyed;
}

function addMatch(spans: Map<string, DecodedSpan>, start: number, end: number, value: string, decodings: Decoding[]): void {
	if (decodings.length === 0) {
		return;
	}
	const key = `${start}:${end}`;
	const existing = spans.get(key);
	if (existing) {
		const seen = new Set(existing.decodings.map(({ standard, detail }) => `${standard}:${detail}`));
		existing.decodings.push(...decodings.filter(({ standard, detail }) => !seen.has(`${standard}:${detail}`)));
	} else {
		spans.set(key, { start, end, value, decodings });
	}
}

export function findDecodings(text: string, forCodeLens = false, now = new Date(), timeZone = 'local'): DecodedSpan[] {
	const spans = new Map<string, DecodedSpan>();
	const codePattern = /\b(?:[a-z]{2,3}(?:-[a-z0-9]{1,3})?|\d{3})\b/gi;
	for (const match of text.matchAll(codePattern)) {
		const value = match[0];
		const start = match.index!;
		const end = start + value.length;
		if (forCodeLens && !isContextualCode(text, start, end, value)) {
			continue;
		}
		addMatch(spans, start, end, value, decodeCode(value));
	}

	const unicodePattern = /\bU\+[0-9a-f]{1,6}\b|\\u(?:[0-9a-f]{4}|\{[0-9a-f]{1,6}\})/gi;
	for (const match of text.matchAll(unicodePattern)) {
		addMatch(spans, match.index!, match.index! + match[0].length, match[0], decodeUnicode(match[0]));
	}

	const datePattern = /(?<![\d.+-])(?:\d{4}-\d{3}|\d{4}-\d{2}(?:-\d{2})?|\d{8}|\d{4}-W\d{2}(?:-\d)?|\d{4}W\d{2}(?:\d)?|\d{7})(?:T\d{2}(?::?\d{2})(?::?\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?(?![\d-])|\b\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?\b|\bP(?=\d|T)(?:\d+(?:[.,]\d+)?[YMWD])*(?:T(?:\d+(?:[.,]\d+)?[HMS])*)?\b/gi;
	for (const match of text.matchAll(datePattern)) {
		const detail = decodeIsoDate(match[0], now, timeZone);
		if (detail) {
			addMatch(spans, match.index!, match.index! + match[0].length, match[0], [{ standard: 'ISO 8601', detail }]);
		}
	}

	const coordinatePattern = /[+-]\d{2}(?:\.\d+)?[+-]\d{3}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?\//g;
	for (const match of text.matchAll(coordinatePattern)) {
		const detail = decodeCoordinates(match[0]);
		if (detail) {
			addMatch(spans, match.index!, match.index! + match[0].length, match[0], [{ standard: 'ISO 6709', detail }]);
		}
	}

	return [...spans.values()].sort((a, b) => a.start - b.start);
}

export function decodeCharacter(character: string): Decoding | undefined {
	if (Array.from(character).length !== 1 || character.codePointAt(0)! < 0x80) {
		return undefined;
	}
	const name = unicodeName(character);
	return name ? { standard: 'ISO/IEC 10646 / Unicode', detail: unicodeDescription(character.codePointAt(0)!, name) } : undefined;
}
