# Nobraukuma regex audits (2026-12)

Mērķis: atrast tādu pašu kļūdu kā PR #1573 (`\d{1,3}(?:[,.\s]\d{3})*` ar opcionālu `km` bez `(?!\d)` nogriež garus skaitļus un gadus). Tikai kilometri; PDF renderēšana nemainīta.

## Kopsavilkums

| Kļūda apstiprināta | Labota |
|--------------------|--------|
| 1 vieta            | 1 vieta |

## Audita tabula

| Fails:rinda | Piemērs | Kļūda? | Labots? | Piezīme |
|-------------|---------|--------|---------|---------|
| `lib/auto-records-date-odometer-parse.ts:18-21,52-53,90-92` | `"123456"` → `"123"`, `"2023 x"` → `"202"` | jā | jā | `ODOMETER_KM_NUMERIC` + gada filtrs; tests `lib/auto-records-date-odometer-parse.test.ts` |
| `lib/odometer-km-regex.ts:7-15` | kopīga kārtula | n/a | jauns | `ODOMETER_KM_NUMERIC`, `isLikelyYearNotOdometerKm`; tests `lib/odometer-km-regex.test.ts` |
| `lib/auto-records-odometer-table-parse.ts:23-31` | `2024-01-01 123456 km` | nē | nē | Obligāts `km`; alternatīva `\d{1,7}` atgriež pilnu skaitli; tests `lib/auto-records-odometer-table-parse.test.ts` |
| `lib/auto-records-pdf-parse.ts:51` | `123456 km` pēc datuma | nē | nē | Prasa `(\d{1,3}(?:,\d{3})+)` un `km` - var neatpazīt bez komata, bet negriež |
| `lib/auto-records-paste-parse.ts:37-39` | normalizācija | nē | nē | Tikai noņem atdalītājus |
| `lib/autodna-mileage-paste-parse.ts:72-82` | `123456 km` | nē | nē | `^[\d\s]+ km$`; tests `lib/nobraukuma-regex-audit-2026-12.test.ts` |
| `lib/carvertical-odometer-paste-parse.ts` | `123 456 km` | nē | nē | Delegē uz `carvertical-pdf-parse` ar `\bkm\b` |
| `lib/carvertical-pdf-parse.ts:241-308` | PDF km rindas | nē | nē | `[\d\s]+` līdz `km\b` |
| `lib/mileage-history-odometer-paste-parse.ts:16` | `281,122 km` | nē | nē | Pilna rinda `^([\d,]+)\s*km$` |
| `lib/csdd-mileage-dense-parse.ts:13` | `123456 - 01.01.2024` | nē | nē | `\d{4,7}` pirms domuzīmes |
| `lib/csdd-extended-parse.ts:421` | CSDD bloks | nē | nē | `\d{4,7}` pirms datuma |
| `lib/csdd-paste-parse.ts:436` | tabula | nē | nē | `(\d+)` pirms avota |
| `lib/traficom-report-parse.ts:271,298` | `123456 km` | nē | nē | `+` uz tūkstošu grupām vai `\d{4,7}`; obligāts `km` |
| `lib/traficom-fi-auto-logic.ts:261` | `Odometer reading 123456` | nē | nē | `+` uz grupām; tikai odometra rindā |
| `lib/checkcar-full-report.ts:187` | `123456 km` | nē | nē | `+` un obligāts `km\b` |
| `lib/listing-seller-claims.ts:52-54` | `123456 km` | nē | nē | `+` vai `\d{3,7}` |
| `lib/listing-odometer.ts:34-39` | formatēšana | nē | nē | Visi cipari no virknes |
| `lib/vin-sources/carinfo-parse.ts:115` | `123 456 km` | nē | nē | `+` pirms `(km|mil)` |
| `lib/vin-sources/carinfo-parse.ts:363-364` | `15,990 EUR / 0 km` | nē | nē | Cena, ne nobraukums |
| `lib/iriss-logistics-listing-parse.ts:152` | `128000 km` | nē | nē | `+` un `km\b` |
| `lib/admin-portfolio-pdf-analysis.ts:78-82` | km izvilkšana | nē | nē | `+` un obligāts `km` |
| `lib/dealer-quality-gate.ts:259` | km tekstā | nē | nē | `+` un `km` |
| `lib/source-consistency.ts:1246` | km meklēšana | nē | nē | Jau `(?<![\d.,])` un `(?!\d)` |
| `lib/comment-contradiction-check.ts:250` | km teikumos | nē | nē | `\bkm\b` obligāts |
| `lib/pdf-text-sanitize-for-parse.ts:12-15` | sanitizācija | nē | nē | Nav parseris |
| `lib/unified-mileage.ts:301` | `parseOdometerKm` | nē | nē | Visi cipari `\D` noņemšana |
| `lib/checkthisreg-pdf-parse.ts:167` | šūnu km | nē | nē | `[\d,.\s]+` līdz `km\b` |
| `lib/raw-odometer-paste-parse.test.ts` | AUTO RECORDS tabula | nē | nē | Integrācijas fragments |
| `app/api/**` | - | nē | nē | Nav km regex parseru |

## Testi

- `lib/auto-records-date-odometer-parse.test.ts` - galvenais labojums
- `lib/odometer-km-regex.test.ts` - kopīgā kārtula
- `lib/auto-records-odometer-table-parse.test.ts` - AUTO RECORDS tabula
- `lib/nobraukuma-regex-audit-2026-12.test.ts` - pārējie avoti

## Palaists pirms PR

```bash
NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
npx eslint lib/odometer-km-regex.ts lib/auto-records-date-odometer-parse.ts lib/auto-records-date-odometer-parse.test.ts lib/odometer-km-regex.test.ts lib/auto-records-odometer-table-parse.test.ts lib/nobraukuma-regex-audit-2026-12.test.ts
npx vitest run lib/odometer-km-regex.test.ts lib/auto-records-date-odometer-parse.test.ts lib/auto-records-odometer-table-parse.test.ts lib/nobraukuma-regex-audit-2026-12.test.ts
```

Ziņai: Andris