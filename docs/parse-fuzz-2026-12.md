# Teksta parsēšanas robežtesti (2026-12)

Zars `cursor/parse-fuzz-6e68`, balstīts uz PR #1551 (`cursor/lib-parse-labojumi`).

## Moduļi

| Modulis | Fuzz tests |
|---------|------------|
| `lib/auto-records-date-odometer-parse.ts` | datumi, fragmenti, `scanAutoRecordsDateOdometerPairs` |
| `lib/auto-records-paste-parse.ts` | ODOMETER CHECK, dīlera narratīvs |
| `lib/autodna-mileage-paste-parse.ts` | LV/DE/RU fragmenti |
| `lib/mileage-history-odometer-paste-parse.ts` | EN Mileage history |
| `lib/carvertical-odometer-paste-parse.ts` | MM.YYYY. žurnāls |
| `lib/csdd-paste-parse.ts` | LV / ārvalstu nobraukums, VIN |
| `lib/dealer-report-extract.ts` | mini outvin teksts |
| `lib/iriss-price-format.ts` | `parsePriceLike` |
| `lib/odometer-entry-errors.ts` | nākotnes datums |
| `lib/order-field-validation.ts` + `extractVinsFromText` | VIN |
| `lib/vin-scan/parse-extra.ts` | `parseAuctionArchive` (Openlane, Autobid, AUTO1) |

Galvenais fails: `lib/parse-fuzz-2026-12.test.ts`.

## Labojumi fuzz laikā

1. **Mileage history (EN):** `parseMileageHistoryOdometerPaste` tagad pieņem odometru ar punktu kā tūkstošu atdalītāju (`98.000 km`), ne tikai komatu.

## Atvērtie punkti (`it.todo`)

- AutoDNA: `tkm` / `mi` bez `km`.
- `extractOdometerFromFragment`: ļoti mazi km (2-3 cipari) bez paplašināta konteksta.
- AutoDNA: vairāki ieraksti vienā tabulās rindā.
- CSDD ārvalstu bloks: `km - datums` (šobrīd strādā LV blokā).

## Sintētiskie VIN

Fuzz testos izmantots `TESTVN00000000001` (17 zīmes, bez `I`/`O`/`Q`), lai `extractVinsFromText` un CSDD regex atpazītu to pašu kā īstam VIN formātam.

## Invarianti (automātiski)

- Nobraukums parsētajās rindās <= 2 000 000 km.
- Nav dublikātu pēc `datums|odometrs`.
- Četrciparu gads netiek uztverts kā nobraukums izvadē.