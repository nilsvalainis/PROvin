# Lib moduļu testu pārklājums (2026-12)

Mērķis: kritiskās `lib/` zonas bez vitest testiem (cenas, PDF datu sagatavošana, ne renderējums, parseri, VIN/numurzīmes, rēķini/PVN, km, datumi).

Leģenda: **tests pievienots** = jauns `*.test.ts` šajā darbā; **jau bija** = kolokēts vai saistīts tests pirms tam; **nav** = tikai dokumentācija.

## Kopsavilkums

| Modulis | Risks | Tests |
|---------|-------|-------|
| `lib/b2b-demo-order-pricing.ts` | B2B demo PDF rindas, subtotal, PVN 21%, total | **pievienots** `b2b-demo-order-pricing.test.ts` |
| `lib/test-pricing-checkout-guard.ts` | Publisko plānu / avota / piekrišanas robeža checkout API | **pievienots** `test-pricing-checkout-guard.test.ts` |
| `lib/test-pricing-checkout-pages.ts` | Atļautie checkout avoti, cancel URL | **pievienots** `test-pricing-checkout-pages.test.ts` |
| `lib/test-pricing-5-inline-checkout.ts` | TP5 inline VIN/saite validācija | **jau bija** `test-pricing-5-inline-checkout.test.ts` |
| `lib/test-pricing-plans.ts` | Plāni, step2 validācija | **jau bija** `test-pricing-plans.test.ts` |
| `lib/order-field-validation.ts` | VIN, numurzīme, e-pasts, tālrunis, sludinājuma URL | **jau bija** `order-field-validation.test.ts` |
| `lib/format-money.ts` | Rēķinu/stripe centu formatējums klientam | **pievienots** `format-money.test.ts` |
| `lib/invoice-number-format.ts` | PRV-YYYY-XXXX numurs | **jau bija** `invoice-sequence-repair.test.ts` |
| `lib/b2b-topup-invoice.ts` | IRS numurs, fallback | **jau bija** `b2b-topup-invoice.test.ts` |
| `lib/iriss-autoparks-v2-vat.ts` | PVN režīms no izsoles rēķina teksta | **jau bija** `iriss-autoparks-v2-vat.test.ts` |
| `lib/iriss-listings-vat.ts` | Sludinājuma PVN noteikšana | **jau bija** `iriss-listings-vat.test.ts` |
| `lib/invoice-counter.ts` | Gada secības skaitītājs (Blob/FS) | **nav** (server-only, I/O) |
| `lib/b2b-topup-invoice-number.ts` | Piešķir IRS numuru | **nav** (server-only, Blob) |
| `lib/generate-invoice-html.ts` | Rēķina HTML | **nav** (HTML, smaga atkarība) |
| `lib/mileage-future-date.ts` | Nākotnes LV datums vs servisa termiņš | **pievienots** `mileage-future-date.test.ts` |
| `lib/production-date-guard.ts` | Ražošanas datums vs reģistrācija/dīleris | **pievienots** `production-date-guard.test.ts` |
| `lib/date-ymd-lv.ts` | YMD formatēšana LV | **jau bija** `date-ymd-lv.test.ts` |
| `lib/clean-date-str.ts` | Datumu tīrīšana | **jau bija** `clean-date-str.test.ts` |
| `lib/future-date-guard.ts` | Neiespējami nākotnes datumi | **jau bija** `future-date-guard.test.ts` |
| `lib/currency-eur-convert.ts` | Valūtas uz EUR (ECB/USD) | **jau bija** `currency-eur-convert.test.ts` |
| `lib/dealer-odometer-checks.ts` | Dīlera km kritumi, izlecēji, mēneši | **pievienots** `dealer-odometer-checks.test.ts` |
| `lib/pdf-odometer-entry-errors.ts` | PDF nobraukuma ievades kļūdas (ne rollback) | **pievienots** `pdf-odometer-entry-errors.test.ts` (+ daļēji `pdf-mileage-history.test.ts`) |
| `lib/odometer-entry-errors.ts` | Admin km ievades kļūdas | **jau bija** `odometer-entry-errors.test.ts` |
| `lib/unified-mileage.ts` | Apvienotā nobraukuma loģika | **jau bija** vairāki `unified-mileage*.test.ts` |
| `lib/pdf-text-sanitize-for-parse.ts` | PDF teksts pirms parseriem | **pievienots** `pdf-text-sanitize-for-parse.test.ts` |
| `lib/csdd-paste-parse.ts` | CSDD ielīmējums, datumi, tehniskie lauki | **pievienots** `csdd-paste-parse.test.ts` (daļa; pilns parse nav) |
| `lib/csdd-extended-parse.ts` | CSDD paplašinātie lauki | **jau bija** `csdd-extended-parse.test.ts` |
| `lib/csdd-pdf-ingest.ts` | CSDD PDF ievade | **jau bija** `csdd-pdf-ingest.test.ts` |
| `lib/csdd-pdf-inbox-logic.ts` | CSDD PDF inbox | **jau bija** `csdd-pdf-inbox-logic.test.ts` |
| `lib/autodna-mileage-paste-parse.ts` | AutoDNA iekopēts nobraukums | **pievienots** `autodna-mileage-paste-parse.test.ts` |
| `lib/carvertical-odometer-paste-parse.ts` | CarVertical odometra paste | **pievienots** `carvertical-odometer-paste-parse.test.ts` |
| `lib/auto-records-date-odometer-parse.ts` | AUTO RECORDS datums/km tokeni | **pievienots** `auto-records-date-odometer-parse.test.ts` |
| `lib/auto-records-odometer-table-parse.ts` | ODOMETER CHECK tabula | **pievienots** `auto-records-odometer-table-parse.test.ts` |
| `lib/auto-records-paste-parse.ts` | AUTO RECORDS paste | **nav** |
| `lib/auto-records-pdf-parse.ts` | AUTO RECORDS PDF | **nav** |
| `lib/vendor-pdf-parse-core.ts` | Vendor PDF kodols | **nav** |
| `lib/carfax-report-parse.ts` | Carfax parse | **nav** |
| `lib/bmw-dealer-report-parse.ts` | BMW dīlera parse | **nav** |

## Zināmas atklātās problēmas (tests, kods nemainīts)

| Vieta | Tests | Piezīme |
|-------|-------|---------|
| `extractOdometerFromFragment` | `auto-records-date-odometer-parse.test.ts` → `it.todo` | Virkne `"2023 something"` atgriež `"202"` kā km, nevis tukšu (gada false positive). |

## Ieteicamie nākamie soļi

1. `lib/auto-records-paste-parse.ts` un `lib/auto-records-pdf-parse.ts` - kolokēti parse testi ar izdomātiem fragmentiem.
2. `lib/csdd-paste-parse.ts` - `parseCsddPaste` / `parseMileageHistoryLvBlock` ar īsiem fixture tekstiem (bez īstu VIN).
3. Server-only rēķinu numerācija - integrācijas tests ar mock Blob/FS, ja nepieciešams.

## Šajā darbā pievienotie testu faili (14)

- `lib/b2b-demo-order-pricing.test.ts`
- `lib/mileage-future-date.test.ts`
- `lib/production-date-guard.test.ts`
- `lib/dealer-odometer-checks.test.ts`
- `lib/pdf-odometer-entry-errors.test.ts`
- `lib/pdf-text-sanitize-for-parse.test.ts`
- `lib/csdd-paste-parse.test.ts`
- `lib/autodna-mileage-paste-parse.test.ts`
- `lib/carvertical-odometer-paste-parse.test.ts`
- `lib/auto-records-date-odometer-parse.test.ts`
- `lib/auto-records-odometer-table-parse.test.ts`
- `lib/format-money.test.ts`
- `lib/test-pricing-checkout-guard.test.ts`
- `lib/test-pricing-checkout-pages.test.ts`

Datums: 2026-12-04. Kods `lib/*.ts` (izņemot testus) nav mainīts.