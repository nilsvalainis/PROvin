# Audits: cirkulārie importi un moduļu robežas

Datums: 2026-12-04. Apjoms: `app/`, `components/`, `lib/` (4483 TypeScript faili).

Rīki: `scripts/audit-circular-imports.ts`, `lib/circular-imports-audit.ts`, `lib/circular-imports-audit.test.ts`.

## Kopsavilkums

| Kategorija | Skaits |
|---|---:|
| B2B -> PROVIN admin | 24 |
| Barrel / smags eksports | 1 |
| Zīmolu robeža | 6 |
| Importu cikls | 14 |
| Serveris klienta ķēdē | 10 |
| **Kopā** | **55** |

API `route.ts` failos **nav** tiešu `use client` importu (labi). Publiskais PROVIN UI šajā skenējumā **neimportē** tiešus `lib/iriss-*` (izņemot koplietošanas slāni).

## Metodika

- Statiska `import` / `export from` parsēšana; alias `@/` no `tsconfig` paths.
- Cikli: Tarjan SCC (vairāk nekā 1 mezgls).
- Serveris klientā: **tiešs** `use client` -> `server-only` vai `process.env` (ne `NEXT_PUBLIC_`).
- B2B noplūde: `lib/b2b*`, `app/api/partner` -> `lib/admin-*` veikali.

## Atradumi

### CIRC-001 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/client-report-i18n.ts`
- **Detaļa:** lib/client-report-i18n.ts -> lib/dealer-data-source-note.ts -> (atpakaļ uz lib/client-report-i18n.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-002 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/oem-build-sheet-equipment.ts`
- **Detaļa:** lib/oem-build-sheet-equipment.ts -> lib/pdf-equipment-groups.ts -> (atpakaļ uz lib/oem-build-sheet-equipment.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-003 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/damage-silhouette-panels.ts`
- **Detaļa:** lib/damage-silhouette-panels.ts -> lib/damage-zones.ts -> (atpakaļ uz lib/damage-silhouette-panels.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-004 - Importu cikls (80 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/admin-ai-dealer-facts.ts`
- **Detaļa:** lib/admin-ai-dealer-facts.ts -> lib/admin-cc-vin-comment-presets.ts -> lib/admin-copilot-types.ts -> lib/admin-ltab-comment-presets.ts -> lib/admin-rich-comment-html.ts -> lib/admin-source-blocks.ts -> lib/admin-source-comment-presets.ts -> lib/admin-vehicle-report-fingerprint.ts -> lib/asv-report.ts -> lib/asv-source-types.ts -> lib/auto-records-date-odometer-parse.ts -> lib/auto-records-odometer-table-parse.ts -> lib/auto-records-paste-parse.ts -> lib/auto-records-pdf-parse.ts -> lib/auto-records-service-works.ts -> lib/autodna-damage-parse.ts -> lib/bmw-dealer-report-parse.ts -> lib/carfax-report-parse.ts -> lib/carfax-report.ts -> lib/carfax-us-report-parse.ts -> lib/carvertical-pdf-parse.ts -> lib/cc-vin-report.ts -> lib/comment-powertrain-guard.ts -> lib/contradiction-feedback.ts -> lib/country-names-lv.ts -> lib/csdd-field-lock.ts -> lib/csdd-mileage-dense-parse.ts -> lib/csdd-paste-parse.ts -> lib/csdd-registry-signals.ts -> lib/dealer-api-service-priority.ts -> lib/dealer-major-works-overrides.ts -> lib/dealer-major-works.ts -> lib/dealer-odometer-checks.ts -> lib/dealer-report-extract.ts -> lib/dealer-vehicle-info-en.ts -> lib/dealer-visit-kind.ts -> lib/event-location-city.ts -> lib/gearbox-kind-guard.ts -> lib/kfzgutachten/apply-citi.ts -> lib/latvia-registration-tenure.ts -> lib/listing-odometer.ts -> lib/loss-amount-format.ts -> lib/ltab-auto-logic.ts -> lib/ltab-auto-types.ts -> lib/ltab-query-target.ts -> lib/ltab-report-extract.ts -> lib/odometer-anomaly-classify.ts -> lib/oil-change-interval-chart.ts -> lib/oil-change-intervals.ts -> lib/oil-interval-dealer-notes.ts -> lib/oneauto-block.ts -> lib/oneauto-catalog.ts -> lib/oneauto-dealer.ts -> lib/oneauto-to-auto-records.ts -> lib/outvin-admin-sync.ts -> lib/outvin-data-bundle.ts -> lib/outvin-dealer-map.ts -> lib/outvin-history-map.ts -> lib/outvin-purchase-map.ts -> lib/owner-claims-check.ts -> lib/owner-count-synthesis.ts -> lib/pdf-dealer-service-visits.ts -> lib/pdf-dealer-timeline.ts -> lib/provin-alert-banners.ts -> lib/registry-country-reconcile.ts -> lib/registry-drivetrain.ts -> lib/service-term-meanings.ts -> lib/service-work-term-lv.ts -> lib/service-works-country.ts -> lib/service-works-lines.ts -> lib/source-consistency.ts -> lib/source-summary-comment-format.ts -> lib/toyota-lexus-service-oil.ts -> lib/unified-incidents.ts -> lib/unified-mileage.ts -> lib/vehicle-country-timeline.ts -> lib/vehicle-lifecycle-timeline.ts -> lib/vendor-damage-hydrate.ts -> lib/vendor-report-extract.ts -> lib/vendor-service-history.ts -> (atpakaļ uz lib/admin-ai-dealer-facts.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-005 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/b2b-topup-invoice.ts`
- **Detaļa:** lib/b2b-topup-invoice.ts -> lib/generate-invoice-html.ts -> (atpakaļ uz lib/b2b-topup-invoice.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-006 - Importu cikls (9 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/dealer-data-client-email.ts`
- **Detaļa:** lib/dealer-data-client-email.ts -> lib/email/html-templates.ts -> lib/email/mini-to-audits-recommendation.ts -> lib/email/report-ready-copy.ts -> lib/messages/email-html-from-template.ts -> lib/messages/resolve-message.ts -> lib/messages/template-vars.ts -> lib/order-upsell-i18n.ts -> lib/order-upsell.ts -> (atpakaļ uz lib/dealer-data-client-email.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-007 - Importu cikls (4 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/vin-scan/catalog.ts`
- **Detaļa:** lib/vin-scan/catalog.ts -> lib/vin-scan/cz-police.ts -> lib/vin-scan/parse-autoistorija.ts -> lib/vin-scan/types.ts -> (atpakaļ uz lib/vin-scan/catalog.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-008 - Importu cikls (6 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/admin-dashboard-draft-index.ts`
- **Detaļa:** lib/admin-dashboard-draft-index.ts -> lib/admin-manual-orders.ts -> lib/admin-order-draft-store.ts -> lib/admin-orders.ts -> lib/admin-stripe-cache.ts -> lib/admin-stripe-paid-index.ts -> (atpakaļ uz lib/admin-dashboard-draft-index.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-009 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/iriss-autoparks-registry.ts`
- **Detaļa:** lib/iriss-autoparks-registry.ts -> lib/iriss-autoparks.ts -> (atpakaļ uz lib/iriss-autoparks-registry.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-010 - Importu cikls (32 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/iriss-auction-detail.ts`
- **Detaļa:** lib/iriss-auction-detail.ts -> lib/iriss-auction-offer-photos.ts -> lib/iriss-communication-timeline.ts -> lib/iriss-criteria-listing-match.ts -> lib/iriss-criteria-shared/to-search-filter.ts -> lib/iriss-criteria-taxonomy.ts -> lib/iriss-criteria-types.ts -> lib/iriss-listing-order-gate.ts -> lib/iriss-listing-search-fields.ts -> lib/iriss-listings-card.ts -> lib/iriss-listings-ecarstrade-search.ts -> lib/iriss-listings-operator-prefs.ts -> lib/iriss-listings-orders.ts -> lib/iriss-listings-search-costs.ts -> lib/iriss-listings-search-filter.ts -> lib/iriss-offer-blocks.ts -> lib/iriss-offer-client-link.ts -> lib/iriss-order-photos.ts -> lib/iriss-order-room.ts -> lib/iriss-order-stage.ts -> lib/iriss-pasutijumi-list-row.ts -> lib/iriss-pasutijumi-types.ts -> lib/iriss-pasutijums-from-listing.ts -> lib/iriss-pd-equipment-summary.ts -> lib/iriss-piedavajumi-auto1.ts -> lib/iriss-piedavajumi-list-display.ts -> lib/iriss-piedavajumi-messages.ts -> lib/iriss-piedavajumi-photo-key.ts -> lib/iriss-piedavajumi-types.ts -> lib/iriss-piedavajumi.ts -> lib/iriss-scan-listings.ts -> lib/iriss-scan-types.ts -> (atpakaļ uz lib/iriss-auction-detail.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-011 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/iriss-waybill-csdd-plates.ts`
- **Detaļa:** lib/iriss-waybill-csdd-plates.ts -> lib/iriss-waybill-plates.ts -> (atpakaļ uz lib/iriss-waybill-csdd-plates.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-012 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/admin-workspace-persist-client.ts`
- **Detaļa:** lib/admin-workspace-persist-client.ts -> lib/admin-workspace-persist-queue.ts -> (atpakaļ uz lib/admin-workspace-persist-client.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-013 - Importu cikls (7 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx`
- **Detaļa:** components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2CenuLapa.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx -> components/admin/iriss-autoparks-v2/ServissPhone.tsx -> components/admin/iriss-autoparks-v2/panes.tsx -> (atpakaļ uz components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-014 - Importu cikls (2 moduļi)

- **Veids:** Importu cikls
- **Ceļš / fails:** `lib/pdf-source-ingest.ts`
- **Detaļa:** lib/pdf-source-ingest.ts -> lib/source-pdf-ai-extract.ts -> (atpakaļ uz lib/pdf-source-ingest.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-015 - Tiešs imports no use client faila uz moduli ar secret process.env

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/GoogleAdsPurchaseConversion.tsx`
- **Detaļa:** components/GoogleAdsPurchaseConversion.tsx->lib/thanks-session.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-016 - Tiešs imports no use client faila uz moduli ar secret process.env

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/MetaPurchaseConversion.tsx`
- **Detaļa:** components/MetaPurchaseConversion.tsx->lib/thanks-session.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-017 - Tiešs imports no use client faila uz moduli ar secret process.env

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/ThanksSessionUrlCleanup.tsx`
- **Detaļa:** components/ThanksSessionUrlCleanup.tsx->lib/thanks-session.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-018 - Tiešs server-only imports no use client faila

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/AdminListingAnalysisSourceBlock.tsx`
- **Detaļa:** components/admin/AdminListingAnalysisSourceBlock.tsx->lib/admin-ai-listing-field.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-019 - Tiešs server-only imports no use client faila

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/AdminOrderVinHistoryPanel.tsx`
- **Detaļa:** components/admin/AdminOrderVinHistoryPanel.tsx->lib/vin-history.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-020 - Tiešs server-only imports no use client faila

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/AdminQuickEvalDetail.tsx`
- **Detaļa:** components/admin/AdminQuickEvalDetail.tsx->lib/quick-eval-service.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-021 - Tiešs server-only imports no use client faila

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/AdminQuickEvalDetail.tsx`
- **Detaļa:** components/admin/AdminQuickEvalDetail.tsx->lib/vin-history.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-022 - Tiešs server-only imports no use client faila

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/AdminVinHistoryList.tsx`
- **Detaļa:** components/admin/AdminVinHistoryList.tsx->lib/vin-history.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-023 - Tiešs imports no use client faila uz moduli ar secret process.env

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/IrissMarketplaceLoadPanel.tsx`
- **Detaļa:** components/admin/IrissMarketplaceLoadPanel.tsx->lib/marketplace/cost-caps.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-024 - Tiešs server-only imports no use client faila

- **Veids:** Serveris klienta ķēdē
- **Ceļš / fails:** `components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx`
- **Detaļa:** components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx->lib/iriss-autoparks-v2-iegade.ts
- **Risks:** Build/lint kļūda vai nejauša servera koda noplūde klienta bundle (secrets, DB, env).
- **Ieteikums:** Sadali tīru `*-types` / `*-shared` moduli bez server-only; servera IO tikai Server Components vai route handleros.

### CIRC-025 - Barrel (index) velk smagu moduli

- **Veids:** Barrel / smags eksports
- **Ceļš / fails:** `lib/vin-sources/index.ts`
- **Detaļa:** Re-exporti: lib/vin-sources/browser.ts, lib/vin-sources/carinfo.ts, lib/vin-sources/estonia.ts, lib/vin-sources/mnt-relay.ts, lib/vin-sources/tjekbil.ts, lib/vin-sources/types.ts
- **Risks:** Viena smalka importa rinda ievelk visu smago kopu (lēnāks build, nejaušs server-only).
- **Ieteikums:** Tiešie importi uz konkrētu failu vai šārs barrel tikai tipiem/constants.

### CIRC-026 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Ceļš / fails:** `lib/iriss-advance.ts`
- **Detaļa:** lib/iriss-advance.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-027 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Ceļš / fails:** `lib/iriss-communication-timeline.ts`
- **Detaļa:** lib/iriss-communication-timeline.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-028 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Ceļš / fails:** `lib/iriss-contract-party.ts`
- **Detaļa:** lib/iriss-contract-party.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-029 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Ceļš / fails:** `lib/iriss-listing-price-chips.ts`
- **Detaļa:** lib/iriss-listing-price-chips.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-030 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Ceļš / fails:** `lib/iriss-offer-blocks.ts`
- **Detaļa:** lib/iriss-offer-blocks.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-031 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Ceļš / fails:** `lib/iriss-pasutijums-pdf.ts`
- **Detaļa:** lib/iriss-pasutijums-pdf.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-032 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/invoice/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/invoice/[sessionId]/route.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-033 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/invoice/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/invoice/[sessionId]/route.ts -> lib/admin-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-034 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/report/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/report/[sessionId]/route.ts -> lib/admin-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-035 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/report/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/report/[sessionId]/route.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-036 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/wallet/raw/[orderId]/route.ts`
- **Detaļa:** app/api/partner/wallet/raw/[orderId]/route.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-037 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/wallet/raw/[orderId]/route.ts`
- **Detaļa:** app/api/partner/wallet/raw/[orderId]/route.ts -> lib/admin-source-blocks.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-038 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `app/api/partner/wallet/raw/[orderId]/route.ts`
- **Detaļa:** app/api/partner/wallet/raw/[orderId]/route.ts -> lib/dealer-data-job-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-039 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-demo-admin-gate.ts`
- **Detaļa:** lib/b2b-demo-admin-gate.ts -> lib/admin-auth.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-040 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-order-notify-shared.ts`
- **Detaļa:** lib/b2b-order-notify-shared.ts -> lib/admin-push-shared.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-041 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-order-notify.ts`
- **Detaļa:** lib/b2b-order-notify.ts -> lib/admin-push.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-042 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/admin-manual-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-043 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/admin-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-044 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/admin-order-draft-summaries.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-045 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/dealer-data-job-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-046 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-dashboard.ts`
- **Detaļa:** lib/b2b-partner-dashboard.ts -> lib/admin-manual-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-047 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-dashboard.ts`
- **Detaļa:** lib/b2b-partner-dashboard.ts -> lib/admin-order-draft-summaries.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-048 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-place-vin-order.ts`
- **Detaļa:** lib/b2b-partner-place-vin-order.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-049 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-place-vin-order.ts`
- **Detaļa:** lib/b2b-partner-place-vin-order.ts -> lib/admin-paid-order-source-seed.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-050 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-place-vin-order.ts`
- **Detaļa:** lib/b2b-partner-place-vin-order.ts -> lib/dealer-data-job.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-051 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-vin-dedup.ts`
- **Detaļa:** lib/b2b-partner-vin-dedup.ts -> lib/admin-manual-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-052 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-partner-vin-dedup.ts`
- **Detaļa:** lib/b2b-partner-vin-dedup.ts -> lib/admin-order-draft-summaries.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-053 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-topup-invoice-number.ts`
- **Detaļa:** lib/b2b-topup-invoice-number.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-054 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-wallet-refund.ts`
- **Detaļa:** lib/b2b-wallet-refund.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-055 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Ceļš / fails:** `lib/b2b-wallet-refund.ts`
- **Detaļa:** lib/b2b-wallet-refund.ts -> lib/dealer-data-job-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

