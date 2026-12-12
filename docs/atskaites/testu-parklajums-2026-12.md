# Lib moduļu testu pārklājums (2026-12)

Mērķis: kritiskās `lib/` zonas bez vitest testiem (cenas, PDF datu sagatavošana, ne renderējums, parseri, VIN/numurzīmes, rēķini/PVN, km, datumi).

Šis dokuments ir #1573 pārklājuma saraksts, pielāgots kanoniskajam nobraukuma lasītājam `lib/odometer-parse.ts`. Statuss ir pret šo zaru (`cursor/odometer-parse-unify`), nevis pret veco melnrakstu, kurā daļa testu failu bija tikai iecerēti.

Leģenda: **tests pievienots** = jauns `*.test.ts` šajā darbā; **jau bija** = kolokēts vai saistīts tests pirms tam; **nav** = testa faila šajā zarā nav.

## Kanoniskais nobraukums

Visi km nāk no `readOdometerKm` (`lib/odometer-parse.ts`). PROVIN glabā tikai km.

| Modulis | Kas mainījās | Tests |
|---------|--------------|-------|
| `lib/odometer-parse.ts` | Vienīgais ciparu, gada, jūdžu un robežu lasītājs | **pievienots** `odometer-parse.test.ts` |
| `lib/auto-records-date-odometer-parse.ts` | `extractOdometerFromFragment` un skenēšana sauc lasītāju. Lokālais `ODOMETER_TOKEN` vairs nav | **pievienots** `odometer-parse.test.ts` |
| `lib/auto-records-paste-parse.ts` | `normalizeAutoRecordsOdometer` un atstarpes tabula lieto to pašu ciparu avotu | **pievienots** `odometer-parse.test.ts` |
| `lib/mileage-history-odometer-paste-parse.ts` | Rinda `98.000 km` un `0 km` iet caur lasītāju | **jau bija** `mileage-history-odometer-paste-parse.test.ts`, papildināts `odometer-parse.test.ts` |
| `lib/carvertical-pdf-parse.ts` | Rinda ar valsti un jūdzēm (parsēšana, ne PDF renderēšana) | **jau bija** `carvertical-pdf-parse.test.ts`, papildināts `odometer-parse.test.ts` |
| `lib/carvertical-report-extract.ts` | Odometra rindas iet caur `parseCarverticalOdometerLine` | **jau bija** `vendor-pdf-agent.test.ts` |
| `lib/pdf-text-sanitize-for-parse.ts` | Garš skaitlis pirms `km` vairs netiek pārgriezts | **daļēji** `odometer-parse.test.ts` |
| `lib/miles-to-km.ts` | Jūdžu pārrēķins, ko lasītājs izsauc CarVertical režīmā | **jau bija** (lieto `odometer-parse.test.ts`) |

Robežas, ko tests pārbauda: `123456` paliek vesels, gads `2023` bez km ir tukšs, `2023 km` paliek `2023`, tūkstoši (atstarpe, komats, punkts, nbsp), jūdzes AUTO RECORDS netiek glabātas kā km, CarVertical jūdzes pārrēķina, tukšs un negatīvs ir tukšs, `0 km` paliek, virs `9999999` ir tukšs.

## Kopsavilkums

| Modulis | Risks | Tests |
|---------|-------|-------|
| `lib/b2b-demo-order-pricing.ts` | B2B demo PDF rindas, subtotal, PVN 21%, total | **nav** |
| `lib/test-pricing-checkout-guard.ts` | Publisko plānu / avota / piekrišanas robeža checkout API | **nav** |
| `lib/test-pricing-checkout-pages.ts` | Atļautie checkout avoti, cancel URL | **nav** |
| `lib/test-pricing-5-inline-checkout.ts` | TP5 inline VIN/saite validācija | **jau bija** `test-pricing-5-inline-checkout.test.ts` |
| `lib/test-pricing-plans.ts` | Plāni, step2 validācija | **jau bija** `test-pricing-plans.test.ts` |
| `lib/order-field-validation.ts` | VIN, numurzīme, e-pasts, tālrunis, sludinājuma URL | **jau bija** `order-field-validation.test.ts` |
| `lib/format-money.ts` | Rēķinu/stripe centu formatējums klientam | **nav** |
| `lib/invoice-number-format.ts` | PRV-YYYY-XXXX numurs | **jau bija** `invoice-sequence-repair.test.ts` |
| `lib/b2b-topup-invoice.ts` | IRS numurs, fallback | **jau bija** `b2b-topup-invoice.test.ts` |
| `lib/iriss-autoparks-v2-vat.ts` | PVN režīms no izsoles rēķina teksta | **jau bija** `iriss-autoparks-v2-vat.test.ts` |
| `lib/iriss-listings-vat.ts` | Sludinājuma PVN noteikšana | **jau bija** `iriss-listings-vat.test.ts` |
| `lib/invoice-counter.ts` | Gada secības skaitītājs (Blob/FS) | **nav** (server-only, I/O) |
| `lib/b2b-topup-invoice-number.ts` | Piešķir IRS numuru | **nav** (server-only, Blob) |
| `lib/generate-invoice-html.ts` | Rēķina HTML | **nav** (HTML, smaga atkarība) |
| `lib/mileage-future-date.ts` | Nākotnes LV datums vs servisa termiņš | **nav** |
| `lib/production-date-guard.ts` | Ražošanas datums vs reģistrācija/dīleris | **nav** |
| `lib/date-ymd-lv.ts` | YMD formatēšana LV | **jau bija** `date-ymd-lv.test.ts` |
| `lib/clean-date-str.ts` | Datumu tīrīšana | **jau bija** `clean-date-str.test.ts` |
| `lib/future-date-guard.ts` | Neiespējami nākotnes datumi | **jau bija** `future-date-guard.test.ts` |
| `lib/currency-eur-convert.ts` | Valūtas uz EUR (ECB/USD) | **jau bija** `currency-eur-convert.test.ts` |
| `lib/dealer-odometer-checks.ts` | Dīlera km kritumi, izlecēji, mēneši | **nav** |
| `lib/pdf-odometer-entry-errors.ts` | PDF nobraukuma ievades kļūdas (ne rollback) | **nav** (saistīts `pdf-mileage-history.test.ts` jau bija) |
| `lib/odometer-entry-errors.ts` | Admin km ievades kļūdas | **jau bija** `odometer-entry-errors.test.ts` |
| `lib/unified-mileage.ts` | Apvienotā nobraukuma loģika | **jau bija** vairāki `unified-mileage*.test.ts` |
| `lib/pdf-text-sanitize-for-parse.ts` | PDF teksts pirms parseriem | **daļēji** `odometer-parse.test.ts` |
| `lib/csdd-paste-parse.ts` | CSDD ielīmējums, datumi, tehniskie lauki | **nav** |
| `lib/csdd-extended-parse.ts` | CSDD paplašinātie lauki | **jau bija** `csdd-extended-parse.test.ts` |
| `lib/csdd-pdf-ingest.ts` | CSDD PDF ievade | **jau bija** `csdd-pdf-ingest.test.ts` |
| `lib/csdd-pdf-inbox-logic.ts` | CSDD PDF inbox | **jau bija** `csdd-pdf-inbox-logic.test.ts` |
| `lib/autodna-mileage-paste-parse.ts` | AutoDNA iekopēts nobraukums | **nav** |
| `lib/carvertical-odometer-paste-parse.ts` | CarVertical odometra paste | **jau bija** caur `carvertical-pdf-parse.test.ts` |
| `lib/auto-records-date-odometer-parse.ts` | AUTO RECORDS datums/km tokeni | **pievienots** `odometer-parse.test.ts` |
| `lib/auto-records-odometer-table-parse.ts` | ODOMETER CHECK tabula | **nav** atsevišķa faila (paste ceļš ir `raw-odometer-paste-parse.test.ts`) |
| `lib/auto-records-paste-parse.ts` | AUTO RECORDS paste | **pievienots** `odometer-parse.test.ts` un **jau bija** `raw-odometer-paste-parse.test.ts` |
| `lib/auto-records-pdf-parse.ts` | AUTO RECORDS PDF | **nav** |
| `lib/vendor-pdf-parse-core.ts` | Vendor PDF kodols | **nav** |
| `lib/carfax-report-parse.ts` | Carfax parse | **nav** |
| `lib/bmw-dealer-report-parse.ts` | BMW dīlera parse | **nav** |

Vecajā melnrakstā kā pievienoti bija minēti cenu, checkout, AutoDNA, CSDD un atsevišķi datuma testi. To failu šajā zarā nav. Tie paliek #1551 un #1555, ja tos merģē atsevišķi. Nobraukuma regex dēļ tos merģēt nevajag.

## Ieteicamie nākamie soļi

1. `lib/auto-records-pdf-parse.ts` - kolokēts parse tests ar izdomātu fragmentu.
2. `lib/csdd-paste-parse.ts` - `parseCsddPaste` ar īsu fixture tekstu (bez īstu VIN).
3. Server-only rēķinu numerācija - integrācijas tests ar mock Blob/FS, ja nepieciešams.
4. Moduļi tabulā ar **nav** (cenas, checkout, AutoDNA paste, dīlera km pārbaudes) - atsevišķi testi, nevis jauns nobraukuma regex.

## Šajā darbā pievienotais testa fails

- `lib/odometer-parse.test.ts`

Datums: 2026-12-04. PDF renderēšanas kods nav mainīts. Parsēšanas `lib/` ir mainīts: nobraukums iet caur `readOdometerKm`.
