# lib/ unit testu aptvere (2026-12)

## Metode

- `@vitest/coverage-v8` nav projekta atkarībās, tāpēc **coverage v8 netika instalēts**.
- Sākuma kartējums: `lib/**/*.ts` bez kolokēta `*.test.ts` (izņemot `*pdf*`, `ai-eval`, fixture/integration failus). Aptuveni **669** moduļi bez kolokēta testa, **60** ar kritiskiem atslēgvārdiem (cenas, PVN, VIN, statusi, termiņi, atmaksa u.c.).
- Šajā darbā pievienoti **18** jauni testu faili **18** biznesa loģikas moduļiem (PDF moduļi izlaisti).

## Moduļi: aptuve pirms / pēc

| Modulis | Pirms | Pēc |
| --- | --- | --- |
| `lib/auto-records-date-odometer-parse.ts` | Tikai netieši caur citiem parseriem | Kolokēts `*.test.ts` (8 apstiprināti + 2 `it.todo`) |
| `lib/consultation-tab-status.ts` | Nav testu | Kolokēts `*.test.ts` (5 testi) |
| `lib/test-pricing-checkout-guard.ts` | Tikai `publicTestPricingPlanIds` route testā | Kolokēts `*.test.ts` (6 testi, `guardTestPricingCheckout`) |
| `lib/b2b-demo-order-pricing.ts` | Tikai caur PDF testu `resolveB2bDemoOfferPricing` | Kolokēts `*.test.ts` (PVN, nauda, noapaļošana) |
| `lib/registry-country-reconcile.ts` | Nav vienību testu | Kolokēts `*.test.ts` (importa datums, ārvalsts valsts) |
| `lib/dealer-gap-format.ts` | Daļēji citā datuma testā | Kolokēts `*.test.ts` (3 testi) |
| `lib/vin-scan/lien-flag.ts` | Nav testu | Kolokēts `*.test.ts` (2 testi) |
| `lib/mileage-future-date.ts` | Tikai `bmw-dealer-cbs-terms.test.ts` | Kolokēts `*.test.ts` (+ 1 `it.todo`) |
| `lib/production-date-guard.ts` | Tikai citos kontradikciju testos | Kolokēts `*.test.ts` (4 testi) |
| `lib/messages/template-vars.ts` (refund/VIN) | Daļēji `template-parity` | `template-vars-refund.test.ts` (3 testi) |
| `lib/checkout-session-site-lang.ts` | Daļēji e-pasta testā | Kolokēts `*.test.ts` (3 testi) |
| `lib/order-upsell.ts` (cenas/termiņi) | Daļēji `order-upsell.test.ts` | `order-upsell-pricing.test.ts` (7 testi) |
| `lib/order-field-validation.ts` (robežas) | Pamata `order-field-validation.test.ts` | `order-field-validation-edge.test.ts` (5 testi) |
| `lib/vin-scan/plates.ts` | Daļēji `vin-check.test.ts` | `plates-validation.test.ts` (5 testi) |
| `lib/autodna-mileage-paste-parse.ts` | Tikai `country-names-lv.test.ts` | Kolokēts `*.test.ts` (3 testi) |
| `lib/dealer-data-job-types.ts` (`decideDealerRefundLock`) | Nav tieša testa | `dealer-data-job-refund-lock.test.ts` (3 testi) |
| `lib/test-pricing-5-checkout-routing.ts` | Nav testu | Kolokēts `*.test.ts` (2 testi) |
| `lib/test-pricing-checkout-pages.ts` | Nav testu | Kolokēts `*.test.ts` (3 testi) |

**Kopsavilkums:** 18 moduļi ar jauniem vai paplašinātiem unit testiem; **76** testa gadījumi (72 zaļi, **4** `it.todo`).

## Atrastās kļūdas / trūkumi (kods nav labots)

| Modulis | Apraksts | Tests |
| --- | --- | --- |
| `auto-records-date-odometer-parse.ts` | `parseFlexibleDateToken("nav datuma")` atgriež tekstu kā datumu | `it.todo` |
| `auto-records-date-odometer-parse.ts` | `extractOdometerFromFragment("2023")` atgriež `202` | `it.todo` |
| `auto-records-date-odometer-parse.ts` | `2023-05-01 145000 km` normalizējas uz `1145000`, ne `145000` | `it.todo` |
| `mileage-future-date.ts` | `isFutureLvDate` neatbalsta `MM.YYYY` | `it.todo` |

## Testu dati

- VIN piemēri testos: `1HGCM82633A004352` (izdomāts, standarta alfabēts bez I/O/Q).
- Nav īstu numurzīmju, persondatu vai API izsaukumu.

## Pārbaude

```bash
npx vitest run lib/auto-records-date-odometer-parse.test.ts lib/consultation-tab-status.test.ts \
  lib/test-pricing-checkout-guard.test.ts lib/b2b-demo-order-pricing.test.ts lib/registry-country-reconcile.test.ts \
  lib/dealer-gap-format.test.ts lib/vin-scan/lien-flag.test.ts lib/mileage-future-date.test.ts \
  lib/production-date-guard.test.ts lib/messages/template-vars-refund.test.ts lib/checkout-session-site-lang.test.ts \
  lib/order-upsell-pricing.test.ts lib/order-field-validation-edge.test.ts lib/vin-scan/plates-validation.test.ts \
  lib/autodna-mileage-paste-parse.test.ts lib/dealer-data-job-refund-lock.test.ts \
  lib/test-pricing-5-checkout-routing.test.ts lib/test-pricing-checkout-pages.test.ts

NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
```