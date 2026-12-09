# lib/ unit testu aptvere 2 (2026-12)

## Metode

- `@vitest/coverage-v8` nav projekta atkarībās, tāpēc **coverage v8 netika instalēts**.
- Sākuma kartējums (skripts `node scripts/tmp-coverage-map.mjs`, pēc tam dzēsts): kritiskie `lib/**/*.ts` bez kolokēta `*.test.ts` un bez importa nevienā `lib/**/*.test.ts` - apmēram **71** moduļi (PDF izlaisti).
- **PR #1549** (`cursor/lib-testu-aptvere-a361`, `docs/lib-testu-aptvere-2026-12.md`) **18 moduļi nav atkārtoti** šajā zarā.
- Šajā darbā: **23** jauni testu faili, **23** biznesa loģikas moduļi (bez PDF).

## Moduļi: aptuve pirms / pēc

| Modulis | Pirms | Pēc |
| --- | --- | --- |
| `lib/format-money.ts` | Tikai `format-order-datetime.test.ts` | Kolokēts `format-money.test.ts` (4 testi) |
| `lib/invoice-number-format.ts` | Nav tieša testa | Kolokēts `*.test.ts` (3 testi) |
| `lib/outvin-source-catalog.ts` | Nav testu | Kolokēts `*.test.ts` (6 + 1 `it.todo`) |
| `lib/outvin-data-bundle.ts` | Nav testu | Kolokēts `*.test.ts` (5 + 1 `it.todo`) |
| `lib/outvin-precheck.ts` | Nav testu | Kolokēts `*.test.ts` (3 testi) |
| `lib/outvin-history-map.ts` | Nav testu | Kolokēts `*.test.ts` (4 testi) |
| `lib/outvin-official-types.ts` | Nav testu | Kolokēts `*.test.ts` (3 testi) |
| `lib/outvin-dealer-map.ts` | Nav testu | Kolokēts `*.test.ts` (4 testi) |
| `lib/vehicle-ai-extraction-parse.ts` | Nav testu | Kolokēts `*.test.ts` (7 testi) |
| `lib/auto-records-vehicle-info-parse.ts` | Nav testu | Kolokēts `*.test.ts` (3 testi) |
| `lib/auto-records-odometer-table-parse.ts` | Nav testu | Kolokēts `*.test.ts` (4 testi) |
| `lib/iriss-pasutijumi-status-filter.ts` | Nav testu | Kolokēts `*.test.ts` (6 testi) |
| `lib/vin-scan/row-country.ts` | Nav testu | Kolokēts `row-country.test.ts` (4 testi) |
| `lib/test-pricing-5-mini-confirm.ts` | Nav testu | Kolokēts `*.test.ts` (2 testi) |
| `lib/client-report-lv-parse.ts` (util) | Daļēji citos testos | `client-report-lv-parse-util.test.ts` (3 + 1 `it.todo`) |
| `lib/vin-scan/joj-labels.ts` | Nav testu | Kolokēts `joj-labels.test.ts` (4 testi) |
| `lib/stripe-existing-refund.ts` | Nav testu | Kolokēts `*.test.ts` (3 testi, mock Stripe) |
| `lib/email/notify-attachments-parse.ts` | Nav tieša testa | Kolokēts `*.test.ts` (3 + 1 `it.todo`) |
| `lib/currency-eur-convert.ts` (bounds) | Daļēji `currency-eur-convert.test.ts` | `currency-eur-convert-amount-bounds.test.ts` (5 testi) |
| `lib/order-upsell-i18n.ts` | Daļēji `client-lang-paths` | `order-upsell-i18n-normalize.test.ts` (3 testi) |
| `lib/messages/render-template.ts` | Daļēji subject testi | `render-template-placeholders.test.ts` (6 testi) |
| `lib/vin-sources/html-extract.ts` | Daļēji reģistru testi | `html-extract-decode.test.ts` (3 testi) |
| `lib/manual-order-payment.ts` (summa) | Pamata `manual-order-payment.test.ts` | `manual-order-payment-amount-edge.test.ts` (3 testi) |

**Kopsavilkums:** 23 moduļi ar jauniem unit testiem; **95** testa gadījumi (91 zaļi, **4** `it.todo`).

## Atrastās kļūdas / trūkumi (kods nav labots)

| Modulis | Apraksts | Tests |
| --- | --- | --- |
| `outvin-source-catalog.ts` | `vinFactoryRegion("")` atgriež `europe`, jo `"WVSZTRUY".includes("")` | `it.todo` |
| `outvin-data-bundle.ts` | `parseOutvinDataBundleRaw({ vin: "" }, fallback)` neizmanto `fallbackVin` | `it.todo` |
| `client-report-lv-parse.ts` | `extractRegistryStructuredFields` `road_tax` neapstrādā ar `normalizeRoadTaxDisplay` (paliek teksts iekavās) | `it.todo` |
| `email/notify-attachments-parse.ts` | `sanitizeAttachmentFilename("%%%")` atgriež `"_"`, ne `fallback` | `it.todo` |

## Testu dati

- VIN piemēri: `TESTVIN00000000001`, `1HGCM82633A004352` (izdomāti, standarta alfabēts).
- Nav īstu numurzīmju, persondatu, Stripe/CSDD/AI izsaukumu testos.

## Pārbaude

```bash
npx vitest run \
  lib/format-money.test.ts lib/invoice-number-format.test.ts lib/outvin-source-catalog.test.ts \
  lib/outvin-data-bundle.test.ts lib/outvin-precheck.test.ts lib/outvin-history-map.test.ts \
  lib/outvin-official-types.test.ts lib/outvin-dealer-map.test.ts lib/vehicle-ai-extraction-parse.test.ts \
  lib/auto-records-vehicle-info-parse.test.ts lib/auto-records-odometer-table-parse.test.ts \
  lib/iriss-pasutijumi-status-filter.test.ts lib/vin-scan/row-country.test.ts \
  lib/test-pricing-5-mini-confirm.test.ts lib/client-report-lv-parse-util.test.ts \
  lib/vin-scan/joj-labels.test.ts lib/stripe-existing-refund.test.ts \
  lib/email/notify-attachments-parse.test.ts lib/currency-eur-convert-amount-bounds.test.ts \
  lib/order-upsell-i18n-normalize.test.ts lib/messages/render-template-placeholders.test.ts \
  lib/vin-sources/html-extract-decode.test.ts lib/manual-order-payment-amount-edge.test.ts

NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit
```