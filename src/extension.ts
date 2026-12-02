import * as vscode from 'vscode';
import { currencyConversionText } from './currencyConversion.js';
import { decodeCharacter, findDecodings, getCurrencyCode, parseIso6709Coordinates, renderUnicodeCharacter, type Decoding } from './decoders.js';
import { filterDecodings, supportedFeatures } from './featureSettings.js';

const selector: vscode.DocumentSelector = [{ language: '*' }];

function readableDetails(decodings: Decoding[]): string[] {
	return [...new Set(decodings.map(({ detail }) => detail))];
}

async function addCurrencyConversion(value: string, decodings: Decoding[], reversedCurrencies: Set<string>): Promise<Decoding[]> {
	if (!decodings.some(({ standard }) => standard.startsWith('ISO 4217'))) {
		return decodings;
	}
	const sourceCurrency = getCurrencyCode(value);
	if (!sourceCurrency) {
		return decodings;
	}
	const configuredTarget = vscode.workspace.getConfiguration('isoReader.currency').get<string>('targetCurrency', 'USD');
	const base = reversedCurrencies.has(sourceCurrency) ? configuredTarget : sourceCurrency;
	const target = reversedCurrencies.has(sourceCurrency) ? sourceCurrency : configuredTarget;
	const detail = await currencyConversionText(base, target);
	return [...decodings, { standard: 'Currency conversion', detail }];
}

export function activate(context: vscode.ExtensionContext): void {
	const refreshCodeLenses = new vscode.EventEmitter<void>();
	const reversedCurrencies = new Set<string>();
	context.subscriptions.push(refreshCodeLenses);
	context.subscriptions.push(vscode.workspace.onDidChangeConfiguration((event) => {
		if (
			event.affectsConfiguration('isoReader.codeLens.enabled')
			|| event.affectsConfiguration('isoReader.codeLens.standards')
			|| event.affectsConfiguration('isoReader.currency.targetCurrency')
			|| event.affectsConfiguration('isoReader.time.timeZone')
		) {
			refreshCodeLenses.fire();
		}
	}));

	context.subscriptions.push(vscode.languages.registerCodeLensProvider(selector, {
		onDidChangeCodeLenses: refreshCodeLenses.event,
		async provideCodeLenses(document) {
			if (!vscode.workspace.getConfiguration('isoReader').get<boolean>('codeLens.enabled', true)) {
				return [];
			}
			const settings = vscode.workspace.getConfiguration('isoReader.codeLens');
			const enabledFeatures = supportedFeatures.filter((feature) => settings.get<boolean>(`standards.${feature}`, true));
			const timeZone = vscode.workspace.getConfiguration('isoReader.time').get<string>('timeZone', 'local');
			const spans = findDecodings(document.getText(), true, new Date(), timeZone);
			return Promise.all(spans.map(async ({ start, end, value, decodings }) => {
				const selectedDecodings = filterDecodings(decodings, enabledFeatures);
				if (selectedDecodings.length === 0) {
					return undefined;
				}
				const details = await addCurrencyConversion(value, selectedDecodings, reversedCurrencies);
				const lens = new vscode.CodeLens(new vscode.Range(document.positionAt(start), document.positionAt(end)));
				lens.command = {
					title: readableDetails(details).join(' | '),
					command: 'iso-reader.showDetails',
					arguments: [value, details],
				};
				return lens;
			})).then((lenses) => lenses.filter((lens): lens is vscode.CodeLens => lens !== undefined));
		},
	}));

	context.subscriptions.push(vscode.languages.registerHoverProvider(selector, {
		async provideHover(document, position) {
			if (!vscode.workspace.getConfiguration('isoReader').get<boolean>('hover.enabled', true)) {
				return undefined;
			}

			const offset = document.offsetAt(position);
			const hoverSettings = vscode.workspace.getConfiguration('isoReader.hover');
			const enabledFeatures = supportedFeatures.filter((feature) => hoverSettings.get<boolean>(`standards.${feature}`, true));
			const timeZone = vscode.workspace.getConfiguration('isoReader.time').get<string>('timeZone', 'local');
			const span = findDecodings(document.getText(), false, new Date(), timeZone).find(({ start, end }) => offset >= start && offset <= end);
			let decodings: Decoding[] = span ? filterDecodings(span.decodings, enabledFeatures) : [];
			let range: vscode.Range | undefined;

			if (span) {
				range = new vscode.Range(document.positionAt(span.start), document.positionAt(span.end));
			} else {
				const text = document.getText();
				const codePointOffset = offset > 0 && text.charCodeAt(offset) >= 0xdc00 && text.charCodeAt(offset) <= 0xdfff ? offset - 1 : offset;
				const codePoint = text.codePointAt(codePointOffset);
				if (codePoint !== undefined) {
					const character = String.fromCodePoint(codePoint);
					const decoding = decodeCharacter(character);
					if (decoding) {
						decodings = filterDecodings([decoding], enabledFeatures);
						range = new vscode.Range(document.positionAt(codePointOffset), document.positionAt(codePointOffset + character.length));
					}
				}
			}

			if (decodings.length === 0) {
				return undefined;
			}
			if (span) {
				decodings = await addCurrencyConversion(span.value, decodings, reversedCurrencies);
			}
			const markdown = new vscode.MarkdownString();
			for (const detail of readableDetails(decodings)) {
				markdown.appendMarkdown(`**${detail}**\n\n`);
			}
			return new vscode.Hover(markdown, range);
		},
	}));

	context.subscriptions.push(vscode.commands.registerCommand(
		'iso-reader.showDetails',
		async (value: string, decodings: Decoding[]) => {
			if (decodings.some(({ standard }) => standard.startsWith('ISO 4217'))) {
				const currency = getCurrencyCode(value);
				if (!currency) {
					return vscode.window.showErrorMessage('Could not identify the currency for this value.');
				}
				if (reversedCurrencies.has(currency)) {
					reversedCurrencies.delete(currency);
				} else {
					reversedCurrencies.add(currency);
				}
				refreshCodeLenses.fire();
				return;
			}
			if (decodings.some(({ standard }) => standard === 'ISO 6709')) {
				const coordinates = parseIso6709Coordinates(value);
				if (!coordinates) {
					return vscode.window.showErrorMessage('Could not read the coordinates from this value.');
				}
				const query = `${coordinates.latitude},${coordinates.longitude}`;
				const mapUrl = vscode.Uri.parse(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`);
				const opened = await vscode.env.openExternal(mapUrl);
				if (!opened) {
					return vscode.window.showErrorMessage('Could not open Google Maps.');
				}
				return;
			}
			if (decodings.some(({ standard }) => standard === 'ISO/IEC 10646 / Unicode')) {
				const character = renderUnicodeCharacter(value);
				if (!character) {
					return vscode.window.showInformationMessage('This Unicode value has no visible character to copy.');
				}
				await vscode.env.clipboard.writeText(character);
				return vscode.window.showInformationMessage(`Copied ${character}`);
			}
			const details = readableDetails(decodings).join('\n');
			return vscode.window.showInformationMessage(`${value}\n${details}`);
		},
	));
}

export function deactivate(): void {}
