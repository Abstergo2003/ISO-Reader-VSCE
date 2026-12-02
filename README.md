# ISO Reader

Make unfamiliar codes, dates, locations, and characters easier to understand—without leaving your editor. ISO Reader adds plain-language CodeLens annotations and hover explanations to VS Code.

## What it does

- **Recognize places and languages:** Turn country and subdivision codes into names (`US-CA` → *California, United States*) and language codes into language names (`ger` → *Language: German*).
- **Put dates in context:** Show dates as relative time (`2026-12-01` → *1 day ago*), convert offset times into your selected time zone, and expand ISO durations into words.
- **Understand currencies:** See the currency name and the current value of one unit in your chosen target currency. Click the currency CodeLens to reverse the conversion direction.
- **Make coordinates actionable:** Read signed coordinates as latitude and longitude, with optional altitude. Click a location CodeLens to open Google Maps.
- **See Unicode characters:** Identify characters by name and code point, with the rendered glyph when it can be displayed. Click a Unicode CodeLens to copy that glyph.

## Use it

Open a file, then hover over a recognized value or use its CodeLens. To avoid clutter, country, language, and currency CodeLens annotations appear for quoted codes or values assigned to a matching field, such as `country: "CA"` or `currency: "EUR"`. Date, coordinate, and Unicode notation is recognized directly. Hover explanations can also identify codes in other contexts.

Code values can be ambiguous—a three-letter code may identify a country, language, or currency. ISO Reader shows the applicable plain-language meanings.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `isoReader.codeLens.enabled` | `true` | Show or hide CodeLens annotations. |
| `isoReader.codeLens.standards.<id>` | `true` | Independently enable CodeLens for each standard. |
| `isoReader.hover.enabled` | `true` | Show or hide hover explanations. |
| `isoReader.hover.standards.<id>` | `true` | Independently enable hover explanations for each standard. |
| `isoReader.currency.targetCurrency` | `USD` | Three-letter code to convert currencies into, such as `EUR` or `PLN`. |
| `isoReader.time.timeZone` | `local` | Time zone for time explanations. Use `local` or an IANA zone such as `Europe/Warsaw`. |

The `<id>` segment in either setting is one of these feature IDs:

| ID | Covers |
| --- | --- |
| `iso8601` | Dates, times, and durations |
| `iso3166-1` | Country identifiers: alpha-2, alpha-3, and numeric codes |
| `iso3166-2` | Subdivisions such as states, provinces, and regions |
| `iso639-1` | Two-letter language identifiers |
| `iso639-2-b` | Bibliographic three-letter language identifiers |
| `iso639-2-t` | Terminologic three-letter language identifiers |
| `iso639-3` | Three-letter language identifiers |
| `iso4217` | Currency names and one-unit conversions |
| `iso6709` | Geographic latitude/longitude coordinates |
| `unicode` | Unicode character names, code points, and glyphs |

For example, set `isoReader.codeLens.standards.iso4217` to `false` to hide currency CodeLens while leaving currency hovers enabled. The global `enabled` settings still turn the whole provider on or off.

## Supported standards

ISO 8601 dates, times, and durations; ISO 3166-1 country and ISO 3166-2 subdivision codes; ISO 639-1, ISO 639-2/B, ISO 639-2/T, and ISO 639-3 language codes; ISO 4217 currency codes; ISO 6709 coordinates; and ISO/IEC 10646 / Unicode code points and character names.

## Data and privacy

Country, subdivision, language, currency, and Unicode names are bundled with the extension and looked up locally. Your document contents are not uploaded. Currency conversions require an internet connection and use Frankfurter's ECB reference rates; only the source and target currency codes are requested. Rates are cached for six hours during the VS Code session. If a rate is unavailable, the CodeLens and hover explain that rather than hiding the failure.
