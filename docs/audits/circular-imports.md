# Audits: cirkulārie importi un moduļu robežas

Datums: 2026-12-04. Apjoms: `app/`, `components/`, `lib/` (4498 TypeScript faili).

## 2. solis (labojumi šajā PR)

- **Labots:** 10 tiešie `use client` -> server-only / `thanks-session` (jauni moduļi: `thanks-session-url`, `vin-history-types`, `quick-eval-match` tips, `admin-ai-listing-field-types`, `marketplace/cost-caps-public`, `iriss-autoparks-v2-iegade-types`).
- **Labots:** 8 vienkāršie importu cikli (tipu/konstanšu iznešana: `client-report-lang`, `damage-zone-id`, `pdf-equipment-types`, `invoice-order-payload`, `iriss-autoparks-registry-schema`, `iriss-waybill-dealer-plates` + `csdd-plates-doc`, `admin-workspace-persist-result`, `pdf-source-ingest-types`).
- **Atlikts (plāns zemāk):** 6 lieli cikli (80 / 32 moduļi u.c.), barrel `vin-sources/index`, zīmolu un B2B robežas (**lēmums Claude/Nils**).

### Lielo ciklu plāns (nav koda šajā solī)

| Apgabals | SCC | Ieteiktais virziens |
|---|---:|---|
| PRO avotu / AI parseri (`admin-ai-dealer-facts`…) | ~80 | Slāņot: `lib/report-parse/*` bez `admin-source-blocks` atpakaļimportiem; kopīgie tipi `lib/report-types`. |
| IRISS listing/piedāvājumi (`iriss-auction-detail`…) | ~32 | Sadalīt `iriss-listings-*` un `iriss-piedavajumi-*` ar tīriem `*-types` bez savstarpējiem biznesa importiem. |
| E-pasta / upsell (`dealer-data-client-email`) | 9 | `order-upsell-i18n` atdalīt no `dealer-data-client-email` kā kopīgs `messages/*` bez cikla. |
| Admin Stripe indekss | 6 | `admin-stripe-paid-index` lasīt datus caur portu, ne importēt `admin-dashboard-draft-index`. |
| VIN scan katalogs | 4 | `vin-scan/types` bez atpakaļ uz `catalog`. |
| Autoparks v2 UI | 7 | `panes.tsx` lazy / kopīgs `autoparks-v2-pane-types` bez ripas uz `Cabinet`. |

Rīki: `scripts/audit-circular-imports.ts`, `lib/circular-imports-audit.ts`, `lib/circular-imports-audit.test.ts`.

## Kopsavilkums

| Kategorija | Skaits |
|---|---:|
| B2B -> PROVIN admin | 24 |
| Barrel / smags eksports | 1 |
| Zīmolu robeža | 6 |
| Importu cikls | 6 |
| **Kopā** | **37** |

Regresijas griesti testos: serveris klientā <= 0, cikli <= 6.

## Metodika

- Statiska `import` / `export from` parsēšana; alias `@/` no `tsconfig` paths.
- Cikli: Tarjan SCC (vairāk nekā 1 mezgls).
- Serveris klientā: **tiešs** `use client` -> `server-only` vai `process.env` (ne `NEXT_PUBLIC_`).
- B2B noplūde: `lib/b2b*`, `app/api/partner` -> `lib/admin-*` veikali.

## Atradumi

### CIRC-001 - Importu cikls (80 moduļi)

- **Veids:** Importu cikls
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `lib/admin-ai-dealer-facts.ts`
- **Detaļa:** lib/admin-ai-dealer-facts.ts -> lib/admin-cc-vin-comment-presets.ts -> lib/admin-copilot-types.ts -> lib/admin-ltab-comment-presets.ts -> lib/admin-rich-comment-html.ts -> lib/admin-source-blocks.ts -> lib/admin-source-comment-presets.ts -> lib/admin-vehicle-report-fingerprint.ts -> lib/asv-report.ts -> lib/asv-source-types.ts -> lib/auto-records-date-odometer-parse.ts -> lib/auto-records-odometer-table-parse.ts -> lib/auto-records-paste-parse.ts -> lib/auto-records-pdf-parse.ts -> lib/auto-records-service-works.ts -> lib/autodna-damage-parse.ts -> lib/bmw-dealer-report-parse.ts -> lib/carfax-report-parse.ts -> lib/carfax-report.ts -> lib/carfax-us-report-parse.ts -> lib/carvertical-pdf-parse.ts -> lib/cc-vin-report.ts -> lib/comment-powertrain-guard.ts -> lib/contradiction-feedback.ts -> lib/country-names-lv.ts -> lib/csdd-field-lock.ts -> lib/csdd-mileage-dense-parse.ts -> lib/csdd-paste-parse.ts -> lib/csdd-registry-signals.ts -> lib/dealer-api-service-priority.ts -> lib/dealer-major-works-overrides.ts -> lib/dealer-major-works.ts -> lib/dealer-odometer-checks.ts -> lib/dealer-report-extract.ts -> lib/dealer-vehicle-info-en.ts -> lib/dealer-visit-kind.ts -> lib/event-location-city.ts -> lib/gearbox-kind-guard.ts -> lib/kfzgutachten/apply-citi.ts -> lib/latvia-registration-tenure.ts -> lib/listing-odometer.ts -> lib/loss-amount-format.ts -> lib/ltab-auto-logic.ts -> lib/ltab-auto-types.ts -> lib/ltab-query-target.ts -> lib/ltab-report-extract.ts -> lib/odometer-anomaly-classify.ts -> lib/oil-change-interval-chart.ts -> lib/oil-change-intervals.ts -> lib/oil-interval-dealer-notes.ts -> lib/oneauto-block.ts -> lib/oneauto-catalog.ts -> lib/oneauto-dealer.ts -> lib/oneauto-to-auto-records.ts -> lib/outvin-admin-sync.ts -> lib/outvin-data-bundle.ts -> lib/outvin-dealer-map.ts -> lib/outvin-history-map.ts -> lib/outvin-purchase-map.ts -> lib/owner-claims-check.ts -> lib/owner-count-synthesis.ts -> lib/pdf-dealer-service-visits.ts -> lib/pdf-dealer-timeline.ts -> lib/provin-alert-banners.ts -> lib/registry-country-reconcile.ts -> lib/registry-drivetrain.ts -> lib/service-term-meanings.ts -> lib/service-work-term-lv.ts -> lib/service-works-country.ts -> lib/service-works-lines.ts -> lib/source-consistency.ts -> lib/source-summary-comment-format.ts -> lib/toyota-lexus-service-oil.ts -> lib/unified-incidents.ts -> lib/unified-mileage.ts -> lib/vehicle-country-timeline.ts -> lib/vehicle-lifecycle-timeline.ts -> lib/vendor-damage-hydrate.ts -> lib/vendor-report-extract.ts -> lib/vendor-service-history.ts -> (atpakaļ uz lib/admin-ai-dealer-facts.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-002 - Importu cikls (9 moduļi)

- **Veids:** Importu cikls
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `lib/dealer-data-client-email.ts`
- **Detaļa:** lib/dealer-data-client-email.ts -> lib/email/html-templates.ts -> lib/email/mini-to-audits-recommendation.ts -> lib/email/report-ready-copy.ts -> lib/messages/email-html-from-template.ts -> lib/messages/resolve-message.ts -> lib/messages/template-vars.ts -> lib/order-upsell-i18n.ts -> lib/order-upsell.ts -> (atpakaļ uz lib/dealer-data-client-email.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-003 - Importu cikls (4 moduļi)

- **Veids:** Importu cikls
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `lib/vin-scan/catalog.ts`
- **Detaļa:** lib/vin-scan/catalog.ts -> lib/vin-scan/cz-police.ts -> lib/vin-scan/parse-autoistorija.ts -> lib/vin-scan/types.ts -> (atpakaļ uz lib/vin-scan/catalog.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-004 - Importu cikls (6 moduļi)

- **Veids:** Importu cikls
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `lib/admin-dashboard-draft-index.ts`
- **Detaļa:** lib/admin-dashboard-draft-index.ts -> lib/admin-manual-orders.ts -> lib/admin-order-draft-store.ts -> lib/admin-orders.ts -> lib/admin-stripe-cache.ts -> lib/admin-stripe-paid-index.ts -> (atpakaļ uz lib/admin-dashboard-draft-index.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-005 - Importu cikls (32 moduļi)

- **Veids:** Importu cikls
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `lib/iriss-auction-detail.ts`
- **Detaļa:** lib/iriss-auction-detail.ts -> lib/iriss-auction-offer-photos.ts -> lib/iriss-communication-timeline.ts -> lib/iriss-criteria-listing-match.ts -> lib/iriss-criteria-shared/to-search-filter.ts -> lib/iriss-criteria-taxonomy.ts -> lib/iriss-criteria-types.ts -> lib/iriss-listing-order-gate.ts -> lib/iriss-listing-search-fields.ts -> lib/iriss-listings-card.ts -> lib/iriss-listings-ecarstrade-search.ts -> lib/iriss-listings-operator-prefs.ts -> lib/iriss-listings-orders.ts -> lib/iriss-listings-search-costs.ts -> lib/iriss-listings-search-filter.ts -> lib/iriss-offer-blocks.ts -> lib/iriss-offer-client-link.ts -> lib/iriss-order-photos.ts -> lib/iriss-order-room.ts -> lib/iriss-order-stage.ts -> lib/iriss-pasutijumi-list-row.ts -> lib/iriss-pasutijumi-types.ts -> lib/iriss-pasutijums-from-listing.ts -> lib/iriss-pd-equipment-summary.ts -> lib/iriss-piedavajumi-auto1.ts -> lib/iriss-piedavajumi-list-display.ts -> lib/iriss-piedavajumi-messages.ts -> lib/iriss-piedavajumi-photo-key.ts -> lib/iriss-piedavajumi-types.ts -> lib/iriss-piedavajumi.ts -> lib/iriss-scan-listings.ts -> lib/iriss-scan-types.ts -> (atpakaļ uz lib/iriss-auction-detail.ts)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-006 - Importu cikls (7 moduļi)

- **Veids:** Importu cikls
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx`
- **Detaļa:** components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2CenuLapa.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2Iegade.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2Izdevumi.tsx -> components/admin/iriss-autoparks-v2/AutoparksV2Serviss.tsx -> components/admin/iriss-autoparks-v2/ServissPhone.tsx -> components/admin/iriss-autoparks-v2/panes.tsx -> (atpakaļ uz components/admin/iriss-autoparks-v2/AutoparksV2Cabinet.tsx)
- **Risks:** Neprognozējama inicializācijas kārtība, grūtāks refaktors, lielāks bundle risks pie nejaušiem importiem.
- **Ieteikums:** Izņem kopīgo tipu/constantu moduli bez atkarībām atpakaļ uz augšējiem slāņiem vai invertē atkarību ar dependency injection / callback.

### CIRC-007 - Barrel (index) velk smagu moduli

- **Veids:** Barrel / smags eksports
- **Statuss:** Atlikts (plāns)
- **Ceļš / fails:** `lib/vin-sources/index.ts`
- **Detaļa:** Re-exporti: lib/vin-sources/browser.ts, lib/vin-sources/carinfo.ts, lib/vin-sources/estonia.ts, lib/vin-sources/mnt-relay.ts, lib/vin-sources/tjekbil.ts, lib/vin-sources/types.ts
- **Risks:** Viena smalka importa rinda ievelk visu smago kopu (lēnāks build, nejaušs server-only).
- **Ieteikums:** Tiešie importi uz konkrētu failu vai šārs barrel tikai tipiem/constants.

### CIRC-008 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/iriss-advance.ts`
- **Detaļa:** lib/iriss-advance.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-009 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/iriss-communication-timeline.ts`
- **Detaļa:** lib/iriss-communication-timeline.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-010 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/iriss-contract-party.ts`
- **Detaļa:** lib/iriss-contract-party.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-011 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/iriss-listing-price-chips.ts`
- **Detaļa:** lib/iriss-listing-price-chips.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-012 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/iriss-offer-blocks.ts`
- **Detaļa:** lib/iriss-offer-blocks.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-013 - IRISS lib importē PROVIN audit/komentāru kodu

- **Veids:** Zīmolu robeža
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/iriss-pasutijums-pdf.ts`
- **Detaļa:** lib/iriss-pasutijums-pdf.ts -> lib/source-summary-comment-format.ts
- **Risks:** IRISS funkcijas piesaistītas PROVIN AI/komentāru pipeline (grūti izdalīt produktus).
- **Ieteikums:** Kopīgos Prompt/helper moduļus pārvietot uz neitrālu `lib/platform-*` vai atļauto koplietošanas slāni.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-014 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/invoice/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/invoice/[sessionId]/route.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-015 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/invoice/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/invoice/[sessionId]/route.ts -> lib/admin-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-016 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/report/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/report/[sessionId]/route.ts -> lib/admin-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-017 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/report/[sessionId]/route.ts`
- **Detaļa:** app/api/partner/report/[sessionId]/route.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-018 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/wallet/raw/[orderId]/route.ts`
- **Detaļa:** app/api/partner/wallet/raw/[orderId]/route.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-019 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/wallet/raw/[orderId]/route.ts`
- **Detaļa:** app/api/partner/wallet/raw/[orderId]/route.ts -> lib/admin-source-blocks.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-020 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `app/api/partner/wallet/raw/[orderId]/route.ts`
- **Detaļa:** app/api/partner/wallet/raw/[orderId]/route.ts -> lib/dealer-data-job-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-021 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-demo-admin-gate.ts`
- **Detaļa:** lib/b2b-demo-admin-gate.ts -> lib/admin-auth.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-022 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-order-notify-shared.ts`
- **Detaļa:** lib/b2b-order-notify-shared.ts -> lib/admin-push-shared.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-023 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-order-notify.ts`
- **Detaļa:** lib/b2b-order-notify.ts -> lib/admin-push.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-024 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/admin-manual-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-025 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/admin-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-026 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/admin-order-draft-summaries.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-027 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-archive.ts`
- **Detaļa:** lib/b2b-partner-archive.ts -> lib/dealer-data-job-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-028 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-dashboard.ts`
- **Detaļa:** lib/b2b-partner-dashboard.ts -> lib/admin-manual-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-029 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-dashboard.ts`
- **Detaļa:** lib/b2b-partner-dashboard.ts -> lib/admin-order-draft-summaries.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-030 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-place-vin-order.ts`
- **Detaļa:** lib/b2b-partner-place-vin-order.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-031 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-place-vin-order.ts`
- **Detaļa:** lib/b2b-partner-place-vin-order.ts -> lib/admin-paid-order-source-seed.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-032 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-place-vin-order.ts`
- **Detaļa:** lib/b2b-partner-place-vin-order.ts -> lib/dealer-data-job.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-033 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-vin-dedup.ts`
- **Detaļa:** lib/b2b-partner-vin-dedup.ts -> lib/admin-manual-orders.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-034 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-partner-vin-dedup.ts`
- **Detaļa:** lib/b2b-partner-vin-dedup.ts -> lib/admin-order-draft-summaries.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-035 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-topup-invoice-number.ts`
- **Detaļa:** lib/b2b-topup-invoice-number.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-036 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-wallet-refund.ts`
- **Detaļa:** lib/b2b-wallet-refund.ts -> lib/admin-order-draft-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

### CIRC-037 - B2B kods importē PROVIN admin/store

- **Veids:** B2B -> PROVIN admin
- **Statuss:** Lēmums Claude/Nils
- **Ceļš / fails:** `lib/b2b-wallet-refund.ts`
- **Detaļa:** lib/b2b-wallet-refund.ts -> lib/dealer-data-job-store.ts
- **Risks:** Partneru plūsma saistīta ar admin order draft un iekšējiem veikaliem - grūtāk izolēt B2B API.
- **Ieteikums:** Definēt `lib/b2b-order-port.ts` (interface) un implementāciju servera slānī; B2B moduļi importē tikai portu un tipus.
- **Arhitektūra:** lēmums Claude/Nils

