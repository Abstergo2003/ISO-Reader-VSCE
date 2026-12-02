# ISO Reader — Technical Sheet

## Summary

| Item | Value |
| --- | --- |
| Extension ID | `iso-reader` |
| Display name | ISO Reader |
| Current package version | `0.0.1` |
| Minimum VS Code version | `^1.146.0` |
| Runtime | VS Code extension host; TypeScript compiled to `out/` |
| Activation | `onStartupFinished` |

## User-facing behavior

- Registers CodeLens and hover providers for all document languages.
- Allows CodeLens and hover to be enabled independently per standard through documented boolean settings; each standard defaults to enabled.
- Detects ISO 8601 date/time/duration forms, ISO 6709 signed decimal coordinates, and `U+...` / `\u...` Unicode notation.
- Converts offset ISO 8601 times into the configured time zone. Unzoned times are labeled as having no source zone; complete date-times also retain relative-time context.
- Recognizes ISO 3166-1 country codes, ISO 3166-2 subdivisions, ISO 639-1 / 639-2 / 639-3 language codes, and ISO 4217 currencies.
- Restricts CodeLens for short country/language/currency codes to quoted values or values following recognized field names. Hover lookups are not restricted to those contexts.
- Presents interpretations in plain language. Ambiguous codes may have multiple meanings.
- Clicking a currency CodeLens toggles conversion direction for that source currency in the current extension session. This affects matching occurrences and is not persisted.
- Clicking a Unicode CodeLens copies only the rendered character. Control, separator, mark, and other non-renderable code points have no glyph to copy.
- Clicking an ISO 6709 CodeLens opens Google Maps with the decoded latitude and longitude. Altitude is not included in the map query.

## Currency conversion

- The extension converts **one unit** of the detected currency to the configured target.
- Target setting: `isoReader.currency.targetCurrency`, default `USD`; it expects a three-letter currency code.
- Rates are fetched from `https://api.frankfurter.dev/v1/latest` using the `base` and `symbols` query parameters. Frankfurter provides European Central Bank reference rates.
- Successful rates are cached in memory per source/target pair for six hours. Simultaneous lookups for the same pair share one request.
- Requests have a five-second timeout. Unsupported pairs, network failures, invalid responses, and HTTP errors appear as an explicit “Conversion unavailable” explanation.
- A setting change refreshes CodeLens annotations. Hover uses the configured target on the next lookup.

## Data sources

| Data | Source bundled or queried |
| --- | --- |
| ISO 3166-1 names and code mappings | `i18n-iso-countries` English locale |
| ISO 3166-2 subdivisions | `iso-3166-2` |
| ISO 639 language names and mappings | `iso-639-3` |
| ISO 4217 currency names and codes | `currency-codes` |
| Unicode names | `unicode-name` (Unicode 18.0.0) |
| Exchange rates | Frankfurter API, based on ECB reference rates |

Bundled datasets are updated with extension releases. Currency conversion is the only feature that makes a network request; it sends currency codes, not editor text.

## Settings

| Setting | Type | Default |
| --- | --- | --- |
| `isoReader.codeLens.enabled` | Boolean | `true` |
| `isoReader.codeLens.standards.<id>` | Boolean | `true` per standard |
| `isoReader.hover.enabled` | Boolean | `true` |
| `isoReader.hover.standards.<id>` | Boolean | `true` per standard |
| `isoReader.currency.targetCurrency` | String, three letters | `USD` |
| `isoReader.time.timeZone` | `local` or IANA time-zone identifier | `local` |

## Project layout

- `src/extension.ts` — provider registration, settings, and CodeLens click actions.
- `src/decoders.ts` — local standard-data lookups and value parsing.
- `src/featureSettings.ts` — maps decodings to independently configurable CodeLens/hover feature IDs.
- `src/currencyConversion.ts` — exchange-rate requests, validation, and in-memory caching.
- `src/test/extension.test.ts` — decoder and currency conversion tests.
- `examples/iso-decoding-samples.txt` — sample values for manual testing in the Extension Development Host.

## Build and verification

```text
npm install
npm run compile
npm run lint
npm test
```

`npm test` compiles and lints the extension before running the VS Code extension-host tests.
